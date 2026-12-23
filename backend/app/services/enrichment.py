from __future__ import annotations

import logging
from datetime import datetime, timezone

import httpx
from bs4 import BeautifulSoup
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import AuditLog, Company, CompanySource
from app.services.domain import ensure_website_url

logger = logging.getLogger(__name__)

COMPLIANCE_KEYWORDS = [
    "iso 27001",
    "iso27001",
    "soc 2",
    "soc2",
    "gdpr",
    "dpo",
    "data protection",
    "privacy policy",
    "trust center",
    "security",
    "encryption",
    "sso",
    "saml",
    "rbac",
    "audit log",
    "hipaa",
    "tisax",
    "dora",
]

TECH_KEYWORDS = [
    "api",
    "saas",
    "cloud",
    "kubernetes",
    "aws",
    "gcp",
    "azure",
    "react",
    "python",
    "integrations",
    "webhook",
    "enterprise",
    "ai",
]


def _extract_matches(text: str, keywords: list[str]) -> list[str]:
    lowered = text.lower()
    return sorted({kw for kw in keywords if kw in lowered})


def enrich_company(db: Session, company: Company) -> dict:
    """
    Fetch public official website metadata safely and store provenance in company_sources.
    Gracefully marks company as 'partial' if the website cannot be reached.
    """
    settings = get_settings()
    url = ensure_website_url(company.domain, company.website)
    now = datetime.now(timezone.utc)
    fetched_fields: list[str] = []
    status = "partial"
    note = ""

    try:
        headers = {"User-Agent": "GTMIntelligenceEngine/1.0 (B2B research; public metadata only)"}
        with httpx.Client(
            timeout=settings.request_timeout_seconds,
            follow_redirects=True,
            headers=headers,
        ) as client:
            resp = client.get(url)
            resp.raise_for_status()
            soup = BeautifulSoup(resp.text[:250_000], "html.parser")

        title = (soup.title.string or "").strip() if soup.title and soup.title.string else ""
        meta_desc_tag = soup.find("meta", attrs={"name": "description"}) or soup.find(
            "meta", attrs={"property": "og:description"}
        )
        meta_desc = (meta_desc_tag.get("content") or "").strip() if meta_desc_tag else ""
        body_text = soup.get_text(" ", strip=True)[:20_000]
        combined_text = f"{title} {meta_desc} {body_text}"

        if meta_desc and not company.description:
            company.description = meta_desc[:1000]
            fetched_fields.append("description")
        elif title and not company.description:
            company.description = title[:500]
            fetched_fields.append("description")

        found_compliance = _extract_matches(combined_text, COMPLIANCE_KEYWORDS)
        if found_compliance:
            merged = sorted(set((company.compliance_keywords or []) + found_compliance))
            company.compliance_keywords = merged
            fetched_fields.append("compliance_keywords")

        found_tech = _extract_matches(combined_text, TECH_KEYWORDS)
        if found_tech:
            merged_tech = sorted(set((company.tech_stack or []) + found_tech))
            company.tech_stack = merged_tech
            fetched_fields.append("tech_stack")

        company.website = str(resp.url)
        status = "enriched" if fetched_fields else "partial"
        note = f"Fetched public metadata from {company.website}"

        for field in fetched_fields or ["website"]:
            db.add(
                CompanySource(
                    company_id=company.id,
                    field_name=field,
                    source_url=company.website,
                    source_type="official_website",
                    verification_status="extracted",
                    retrieved_at=now,
                )
            )
    except Exception as exc:
        logger.warning("Enrichment failed for %s (%s): %s", company.domain, url, exc)
        has_existing = bool(company.description or company.industry or company.compliance_keywords)
        status = "partial" if has_existing else "failed"
        note = f"Website fetch unavailable: {type(exc).__name__}"
        db.add(
            CompanySource(
                company_id=company.id,
                field_name="enrichment_attempt",
                source_url=url,
                source_type="official_website",
                verification_status="unreachable",
                retrieved_at=now,
            )
        )

    company.enrichment_status = status
    company.last_enriched_at = now
    db.add(
        AuditLog(
            entity_type="company",
            entity_id=company.id,
            action="enriched",
            actor="enrichment_service",
            changes={"status": status, "fields": fetched_fields, "note": note},
        )
    )
    db.commit()
    db.refresh(company)
    return {"status": status, "fields": fetched_fields, "note": note}
