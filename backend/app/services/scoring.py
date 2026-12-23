from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import AuditLog, Company, ICPScore, ScoringConfig
from app.schemas import ScoringWeights

DEFAULT_VERSION = "v1.0"
DEFAULT_WEIGHTS = ScoringWeights().model_dump()

TARGET_EU_COUNTRIES = {
    "germany", "france", "netherlands", "united kingdom", "uk", "ireland",
    "sweden", "norway", "denmark", "finland", "belgium", "switzerland",
    "austria", "spain", "italy", "portugal", "poland", "czech republic",
    "luxembourg", "estonia", "eu", "europe",
}

HIGH_RELEVANCE_INDUSTRIES = {
    "saas": 1.0,
    "b2b saas": 1.0,
    "fintech": 1.0,
    "healthtech": 0.95,
    "cybersecurity": 0.95,
    "cloud": 0.95,
    "ai": 0.9,
    "hr tech": 0.9,
    "hrtech": 0.9,
    "it services": 0.85,
    "software": 0.9,
    "developer tools": 0.9,
    "data": 0.85,
    "analytics": 0.85,
    "edtech": 0.75,
    "insurtech": 0.95,
    "logistics": 0.65,
    "e-commerce": 0.6,
    "consulting": 0.6,
}


def get_active_scoring_config(db: Session) -> ScoringConfig:
    cfg = (
        db.query(ScoringConfig)
        .filter(ScoringConfig.is_active == 1)
        .order_by(ScoringConfig.updated_at.desc())
        .first()
    )
    if not cfg:
        cfg = ScoringConfig(version=DEFAULT_VERSION, weights=DEFAULT_WEIGHTS, is_active=1)
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


def _score_company_size(employee_range: str | None) -> tuple[float, str, bool]:
    if not employee_range:
        return 0.5, "Employee range unknown (treated neutrally)", True
    text = employee_range.lower().replace(",", "").strip()
    if any(tok in text for tok in ["50-200", "51-200", "50-250", "51-250", "20-200", "25-250", "100-250", "11-50", "10-50"]):
        return 0.95, f"Strong SMB fit ({employee_range})", False
    if any(tok in text for tok in ["201-500", "250-500", "200-500", "50-500"]):
        return 0.85, f"Upper SMB / mid-market fit ({employee_range})", False
    if any(tok in text for tok in ["1-10", "1-15"]):
        return 0.45, f"Very early stage ({employee_range})", False
    if any(tok in text for tok in ["1000+", "5000+", "10000+"]):
        return 0.5, f"Enterprise size outside core SMB target ({employee_range})", False
    return 0.65, f"Estimated range: {employee_range}", False


def _score_industry(industry: str | None) -> tuple[float, str, bool]:
    if not industry:
        return 0.5, "Industry unknown (treated neutrally)", True
    low = industry.lower().strip()
    best = 0.0
    for key, ratio in HIGH_RELEVANCE_INDUSTRIES.items():
        if key in low:
            best = max(best, ratio)
    if best > 0:
        return best, f"Relevant industry: {industry}", False
    return 0.45, f"Lower baseline compliance relevance: {industry}", False


def _score_geography(country: str | None) -> tuple[float, str, bool]:
    if not country:
        return 0.5, "Country unknown (treated neutrally)", True
    low = country.lower().strip()
    if low in TARGET_EU_COUNTRIES or any(c in low for c in TARGET_EU_COUNTRIES):
        return 1.0, f"Target European market ({country})", False
    return 0.35, f"Outside primary European target ({country})", False


def _score_compliance_signals(keywords: list[str] | None, description: str | None) -> tuple[float, str, bool]:
    signals = set((k.lower() for k in (keywords or [])))
    if not signals and not description:
        return 0.5, "No public compliance signal data yet (neutral)", True
    strong_hits = [k for k in ["iso 27001", "iso27001", "soc 2", "soc2", "gdpr", "trust center", "dpo", "dora", "tisax"] if k in signals]
    soft_hits = [k for k in ["security", "privacy policy", "encryption", "sso", "saml", "rbac", "audit log", "data protection"] if k in signals]
    if len(strong_hits) >= 2:
        return 0.95, f"Multiple compliance signals: {', '.join(strong_hits[:4])}", False
    if len(strong_hits) == 1:
        return 0.8, f"Explicit compliance reference: {strong_hits[0]}", False
    if soft_hits:
        return 0.7, f"Security/privacy posture signals: {', '.join(soft_hits[:4])}", False
    return 0.45, "No explicit public compliance keywords detected", False


def _score_tech_model(business_model: str | None, tech_stack: list[str] | None) -> tuple[float, str, bool]:
    if not business_model and not tech_stack:
        return 0.5, "Business model / tech stack unknown (neutral)", True
    text = f"{business_model or ''} {' '.join(tech_stack or [])}".lower()
    hits = [t for t in ["b2b", "saas", "api", "cloud", "enterprise", "webhook", "integrations", "ai"] if t in text]
    if len(hits) >= 3:
        return 0.95, f"Strong B2B cloud/SaaS signals ({', '.join(hits[:4])})", False
    if hits:
        return 0.75, f"Relevant model/tech indicators ({', '.join(hits[:3])})", False
    return 0.45, "Limited B2B cloud/API indicators found", False


def _score_growth_signals(company: Company) -> tuple[float, str, bool]:
    text = f"{company.description or ''} {' '.join(company.tech_stack or [])} {' '.join(company.compliance_keywords or [])}".lower()
    if not text.strip():
        return 0.5, "Growth/enterprise-readiness signals unknown (neutral)", True
    indicators = [w for w in ["enterprise", "sso", "saml", "api", "global", "trusted by", "scale", "series", "platform", "integrations"] if w in text]
    if len(indicators) >= 3:
        return 0.9, f"Strong enterprise-readiness indicators ({', '.join(indicators[:4])})", False
    if indicators:
        return 0.7, f"Moderate readiness signals ({', '.join(indicators[:3])})", False
    return 0.5, "No clear growth or enterprise-readiness signals detected", False


def classify_score(total: int) -> str:
    if total >= 80:
        return "High fit"
    if total >= 60:
        return "Medium fit"
    return "Low fit"


def calculate_icp_score(db: Session, company: Company) -> ICPScore:
    cfg = get_active_scoring_config(db)
    weights = cfg.weights

    factors = {
        "company_size": _score_company_size(company.employee_range),
        "industry_relevance": _score_industry(company.industry),
        "geography": _score_geography(company.country),
        "compliance_signals": _score_compliance_signals(company.compliance_keywords, company.description),
        "tech_business_model": _score_tech_model(company.business_model, company.tech_stack),
        "growth_signals": _score_growth_signals(company),
    }

    breakdown: dict[str, dict] = {}
    total = 0
    for key, (ratio, reason, is_unknown) in factors.items():
        max_pts = int(weights.get(key, 0))
        earned = round(max_pts * ratio)
        total += earned
        breakdown[key] = {
            "score": earned,
            "max": max_pts,
            "reason": reason,
            "is_unknown": is_unknown,
        }

    total = max(0, min(100, total))
    classification = classify_score(total)

    record = ICPScore(
        company_id=company.id,
        total_score=total,
        classification=classification,
        score_breakdown=breakdown,
        scoring_version=cfg.version,
    )
    db.add(record)
    db.add(
        AuditLog(
            entity_type="company",
            entity_id=company.id,
            action="scored",
            actor="scoring_engine",
            changes={"total_score": total, "classification": classification, "version": cfg.version},
        )
    )
    db.commit()
    db.refresh(record)
    return record
