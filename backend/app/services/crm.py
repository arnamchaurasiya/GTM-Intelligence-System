from __future__ import annotations

import hashlib
import logging
from datetime import datetime, timezone

import httpx
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import AuditLog, CRMSync, Company

logger = logging.getLogger(__name__)

HUBSPOT_BASE = "https://api.hubapi.com/crm/v3/objects/companies"


HUBSPOT_INDUSTRY_MAP = {
    "saas": "COMPUTER_SOFTWARE",
    "b2b saas": "COMPUTER_SOFTWARE",
    "software": "COMPUTER_SOFTWARE",
    "cloud software": "COMPUTER_SOFTWARE",
    "developer tools": "COMPUTER_SOFTWARE",
    "hr tech": "COMPUTER_SOFTWARE",
    "hr tech saas": "COMPUTER_SOFTWARE",
    "fintech": "FINANCIAL_SERVICES",
    "b2b fintech": "FINANCIAL_SERVICES",
    "insurtech": "INSURANCE",
    "healthtech": "HOSPITAL_HEALTH_CARE",
    "cybersecurity": "COMPUTER_NETWORK_SECURITY",
    "it services": "INFORMATION_TECHNOLOGY_AND_SERVICES",
    "logistics": "LOGISTICS_AND_SUPPLY_CHAIN",
    "e-commerce": "RETAIL",
    "consulting": "MANAGEMENT_CONSULTING",
    "ai": "COMPUTER_SOFTWARE",
}


def _map_hubspot_industry(raw: str | None) -> str | None:
    if not raw:
        return None
    low = raw.strip().lower()
    if low in HUBSPOT_INDUSTRY_MAP:
        return HUBSPOT_INDUSTRY_MAP[low]
    for key, enum_val in HUBSPOT_INDUSTRY_MAP.items():
        if key in low:
            return enum_val
    return None


def _permitted_hubspot_properties(company: Company) -> dict[str, str]:
    """Explicitly allow-listed fields synced to HubSpot. Never overwrites manual owner notes."""
    props: dict[str, str] = {
        "name": company.name,
        "domain": company.domain,
    }
    if company.website:
        props["website"] = company.website
    if company.country:
        props["country"] = company.country
    mapped_industry = _map_hubspot_industry(company.industry)
    if mapped_industry:
        props["industry"] = mapped_industry
    if company.description:
        props["description"] = company.description[:1000]
    return props


def _find_hubspot_company_by_domain(client: httpx.Client, domain: str) -> str | None:
    resp = client.post(
        f"{HUBSPOT_BASE}/search",
        json={
            "filterGroups": [
                {"filters": [{"propertyName": "domain", "operator": "EQ", "value": domain}]}
            ],
            "limit": 1,
        },
    )
    resp.raise_for_status()
    results = resp.json().get("results", [])
    return results[0]["id"] if results else None


def sync_company_to_crm(db: Session, company: Company) -> CRMSync:
    settings = get_settings()
    now = datetime.now(timezone.utc)

    sync_record = (
        db.query(CRMSync)
        .filter(CRMSync.company_id == company.id, CRMSync.provider == "hubspot")
        .first()
    )
    if not sync_record:
        sync_record = CRMSync(company_id=company.id, provider="hubspot", sync_status="not_synced")
        db.add(sync_record)
        db.flush()

    props = _permitted_hubspot_properties(company)

    if not settings.is_hubspot_configured:
        # Clean deterministic simulated ID based on domain (demonstrates dedup logic)
        digest = hashlib.sha256(company.domain.encode()).hexdigest()[:10]
        action = "updated" if sync_record.external_record_id else "created"
        sync_record.external_record_id = sync_record.external_record_id or f"sim-hs-{digest}"
        sync_record.sync_status = "synced"
        sync_record.is_simulated = 1
        sync_record.last_synced_at = now
        sync_record.error_message = None
        db.add(
            AuditLog(
                entity_type="company",
                entity_id=company.id,
                action=f"crm_sync_{action}_simulated",
                actor="crm_service",
                changes={"external_id": sync_record.external_record_id, "fields": list(props.keys())},
            )
        )
        db.commit()
        db.refresh(sync_record)
        return sync_record

    headers = {
        "Authorization": f"Bearer {settings.hubspot_access_token}",
        "Content-Type": "application/json",
    }

    try:
        with httpx.Client(timeout=settings.request_timeout_seconds, headers=headers) as client:
            stored_live_id = (
                sync_record.external_record_id
                if (sync_record.external_record_id and not sync_record.is_simulated and not sync_record.external_record_id.startswith("sim-hs-"))
                else None
            )
            existing_id = stored_live_id or _find_hubspot_company_by_domain(client, company.domain)
            if existing_id:
                resp = client.patch(f"{HUBSPOT_BASE}/{existing_id}", json={"properties": props})
                resp.raise_for_status()
                external_id = existing_id
                action = "updated"
            else:
                resp = client.post(HUBSPOT_BASE, json={"properties": props})
                resp.raise_for_status()
                external_id = resp.json()["id"]
                action = "created"

        sync_record.external_record_id = external_id
        sync_record.sync_status = "synced"
        sync_record.is_simulated = 0
        sync_record.last_synced_at = now
        sync_record.error_message = None
        db.add(
            AuditLog(
                entity_type="company",
                entity_id=company.id,
                action=f"crm_sync_{action}",
                actor="hubspot_api",
                changes={"external_id": external_id, "fields": list(props.keys())},
            )
        )
    except Exception as exc:
        logger.exception("HubSpot sync failed for %s", company.domain)
        sync_record.sync_status = "failed"
        sync_record.error_message = str(exc)[:500]
        db.add(
            AuditLog(
                entity_type="company",
                entity_id=company.id,
                action="crm_sync_failed",
                actor="hubspot_api",
                changes={"error": sync_record.error_message},
            )
        )
        db.commit()
        db.refresh(sync_record)
        raise

    db.commit()
    db.refresh(sync_record)
    return sync_record
