from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models import AuditLog, Company, CompanySource
from app.services.crm import sync_company_to_crm
from app.services.research import generate_research
from app.services.scoring import calculate_icp_score

DEMO_COMPANIES = [
    {
        "name": "NordPay Systems",
        "domain": "nordpay.de",
        "website": "https://nordpay.de",
        "country": "Germany",
        "industry": "B2B Fintech",
        "employee_range": "51-200",
        "business_model": "B2B SaaS",
        "description": "Automated B2B treasury and SEPA payment infrastructure for European mid-market finance teams. Enterprise SSO and API-first platform.",
        "compliance_keywords": ["gdpr", "iso 27001", "sso", "encryption", "privacy policy"],
        "tech_stack": ["api", "cloud", "enterprise", "webhook", "saas"],
    },
    {
        "name": "Lumiere HR Cloud",
        "domain": "lumierehr.fr",
        "website": "https://lumierehr.fr",
        "country": "France",
        "industry": "HR Tech SaaS",
        "employee_range": "50-200",
        "business_model": "B2B SaaS",
        "description": "Employee onboarding, payroll connectors, and people analytics platform built for growing European businesses.",
        "compliance_keywords": ["gdpr", "dpo", "privacy policy", "data protection"],
        "tech_stack": ["saas", "cloud", "integrations", "api"],
    },
    {
        "name": "DataVault Labs",
        "domain": "datavaultlabs.nl",
        "website": "https://datavaultlabs.nl",
        "country": "Netherlands",
        "industry": "B2B SaaS",
        "employee_range": "100-250",
        "business_model": "B2B SaaS",
        "description": "Enterprise data observability and lineage platform helping engineering teams monitor pipelines and audit data access.",
        "compliance_keywords": ["soc 2", "iso 27001", "trust center", "audit log", "rbac"],
        "tech_stack": ["kubernetes", "aws", "api", "enterprise", "ai"],
    },
    {
        "name": "ClearMed AI",
        "domain": "clearmed.se",
        "website": "https://clearmed.se",
        "country": "Sweden",
        "industry": "Healthtech",
        "employee_range": "20-200",
        "business_model": "B2B SaaS",
        "description": "Clinical workflow triage and patient intake assistant for private European clinic networks.",
        "compliance_keywords": ["gdpr", "encryption", "privacy policy"],
        "tech_stack": ["ai", "cloud", "api", "saas"],
    },
    {
        "name": "Kestrel Logistics",
        "domain": "kestrellogistics.es",
        "website": "https://kestrellogistics.es",
        "country": "Spain",
        "industry": "Logistics",
        "employee_range": "201-500",
        "business_model": "B2B Services",
        "description": "Cross-border freight forwarding and warehouse coordination across Southern Europe.",
        "compliance_keywords": ["privacy policy"],
        "tech_stack": ["cloud", "integrations"],
    },
    {
        "name": "AlpenGrid Software",
        "domain": "alpengrid.ch",
        "website": "https://alpengrid.ch",
        "country": "Switzerland",
        "industry": "Cloud Software",
        "employee_range": "51-200",
        "business_model": "B2B SaaS",
        "description": "Energy forecasting and grid telemetry software for municipal utilities and industrial operators.",
        "compliance_keywords": ["iso 27001", "security", "sso"],
        "tech_stack": ["cloud", "api", "enterprise", "saas"],
    },
    {
        "name": "Verbena Retail",
        "domain": "verbenaretail.it",
        "website": "https://verbenaretail.it",
        "country": "Italy",
        "industry": "E-commerce",
        "employee_range": "11-50",
        "business_model": "B2C Retail",
        "description": "Direct-to-consumer home goods brand shipping across Italy and France.",
        "compliance_keywords": [],
        "tech_stack": [],
    },
    {
        "name": "BridgeStack Dev",
        "domain": "bridgestack.ie",
        "website": "https://bridgestack.ie",
        "country": "Ireland",
        "industry": "Developer Tools",
        "employee_range": "50-200",
        "business_model": "B2B SaaS",
        "description": "Managed webhook relay and API testing suite used by fintech and SaaS engineering teams across the EU and US.",
        "compliance_keywords": ["soc 2", "gdpr", "encryption", "trust center"],
        "tech_stack": ["api", "webhook", "cloud", "enterprise", "saas"],
    },
]


def seed_demo_data(db: Session) -> dict:
    created = 0
    now = datetime.now(timezone.utc)
    for item in DEMO_COMPANIES:
        existing = db.query(Company).filter(Company.domain == item["domain"]).first()
        if existing:
            continue
        company = Company(
            **item,
            enrichment_status="enriched",
            last_enriched_at=now,
        )
        db.add(company)
        db.commit()
        db.refresh(company)

        db.add(
            CompanySource(
                company_id=company.id,
                field_name="profile",
                source_url=item["website"],
                source_type="demo_seed",
                verification_status="extracted",
                retrieved_at=now,
            )
        )
        db.add(
            AuditLog(
                entity_type="company",
                entity_id=company.id,
                action="created",
                actor="demo_seed",
                changes={"domain": company.domain},
            )
        )
        db.commit()

        score = calculate_icp_score(db, company)
        if score.total_score >= 60:
            generate_research(db, company)
        if score.total_score >= 80:
            sync_company_to_crm(db, company)
        created += 1

    return {"created": created, "total_demo_records": len(DEMO_COMPANIES)}
