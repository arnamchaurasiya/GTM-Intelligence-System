from __future__ import annotations

import csv
import io
from contextlib import asynccontextmanager
from typing import Any

from fastapi import BackgroundTasks, Depends, FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import Base, engine, get_db
from app.models import (
    AIResearch,
    AuditLog,
    AutomationJob,
    CRMSync,
    Company,
    ICPScore,
    ScoringConfig,
)
from app.schemas import (
    AIResearchOut,
    CompanyCreate,
    CompanyDetailOut,
    CompanyListItem,
    CompanyUpdate,
    ImportResult,
    JobOut,
    ScoringConfigOut,
    ScoringWeights,
)
from app.services.crm import sync_company_to_crm
from app.services.domain import ensure_website_url, is_valid_domain, normalize_domain
from app.services.enrichment import enrich_company
from app.services.jobs import create_job, run_job_by_type
from app.services.research import generate_research
from app.services.scoring import calculate_icp_score, get_active_scoring_config
from app.services.seed import seed_demo_data

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = next(get_db())
    try:
        get_active_scoring_config(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="GTM Intelligence Engine API",
    version="1.0.0",
    description="AI-powered B2B GTM account discovery, enrichment, ICP scoring, research, and CRM sync.",
    lifespan=lifespan,
)

cors_origins = settings.cors_origin_list
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials="*" not in cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _to_list_item(company: Company) -> CompanyListItem:
    latest_score = company.scores[0] if company.scores else None
    has_research = bool(company.research_reports)
    latest_sync = company.crm_syncs[0] if company.crm_syncs else None
    return CompanyListItem(
        id=company.id,
        name=company.name,
        domain=company.domain,
        country=company.country,
        industry=company.industry,
        employee_range=company.employee_range,
        enrichment_status=company.enrichment_status,
        icp_score=latest_score.total_score if latest_score else None,
        icp_classification=latest_score.classification if latest_score else None,
        research_status="complete" if has_research else "pending",
        crm_status=latest_sync.sync_status if latest_sync else "not_synced",
        updated_at=company.updated_at,
    )


def _get_company_or_404(db: Session, company_id: str) -> Company:
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    return company


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "database": settings.database_kind,
        "ai_provider": settings.active_ai_provider,
        "ai_model": settings.active_ai_model,
        "claude_mode": "live" if settings.is_claude_configured else "unconfigured",
        "gemini_mode": "live" if settings.is_gemini_configured else "unconfigured",
        "hubspot_mode": "live" if settings.is_hubspot_configured else "simulated",
    }


@app.get("/api/dashboard")
def dashboard(db: Session = Depends(get_db)) -> dict[str, Any]:
    companies = db.query(Company).all()
    total = len(companies)
    enriched = sum(1 for c in companies if c.enrichment_status in ("enriched", "partial"))
    high_fit = 0
    medium_fit = 0
    low_fit = 0
    unscored = 0
    research_completed = 0
    crm_synced = 0

    for c in companies:
        if c.scores:
            cls = c.scores[0].classification
            if cls == "High fit":
                high_fit += 1
            elif cls == "Medium fit":
                medium_fit += 1
            else:
                low_fit += 1
        else:
            unscored += 1
        if c.research_reports:
            research_completed += 1
        if c.crm_syncs and c.crm_syncs[0].sync_status == "synced":
            crm_synced += 1

    failed_jobs = db.query(AutomationJob).filter(AutomationJob.status == "failed").count()
    running_jobs = db.query(AutomationJob).filter(AutomationJob.status.in_(["queued", "running"])).count()
    recent_logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(10).all()

    return {
        "metrics": {
            "total_companies": total,
            "enriched_companies": enriched,
            "high_fit_accounts": high_fit,
            "research_completed": research_completed,
            "crm_synced": crm_synced,
            "failed_jobs": failed_jobs,
            "running_jobs": running_jobs,
        },
        "distribution": {
            "high_fit": high_fit,
            "medium_fit": medium_fit,
            "low_fit": low_fit,
            "unscored": unscored,
        },
        "recent_activity": [
            {
                "id": log.id,
                "entity_type": log.entity_type,
                "entity_id": log.entity_id,
                "action": log.action,
                "actor": log.actor,
                "changes": log.changes,
                "created_at": log.created_at,
            }
            for log in recent_logs
        ],
    }


@app.post("/api/seed")
def seed_endpoint(db: Session = Depends(get_db)) -> dict[str, Any]:
    return seed_demo_data(db)


@app.post("/api/companies", response_model=CompanyDetailOut, status_code=201)
def create_company(payload: CompanyCreate, db: Session = Depends(get_db)):
    domain = normalize_domain(payload.domain or payload.website)
    if not is_valid_domain(domain):
        raise HTTPException(status_code=400, detail=f"Invalid domain: '{payload.domain}'")

    existing = db.query(Company).filter(Company.domain == domain).first()
    if existing:
        raise HTTPException(status_code=409, detail=f"Company with domain '{domain}' already exists.")

    company = Company(
        name=payload.name.strip(),
        domain=domain,
        website=ensure_website_url(domain, payload.website),
        country=payload.country.strip() if payload.country else None,
        industry=payload.industry.strip() if payload.industry else None,
        employee_range=payload.employee_range.strip() if payload.employee_range else None,
        business_model=payload.business_model.strip() if payload.business_model else None,
        description=payload.description.strip() if payload.description else None,
    )
    db.add(company)
    db.commit()
    db.refresh(company)

    db.add(
        AuditLog(
            entity_type="company",
            entity_id=company.id,
            action="created",
            actor="user",
            changes={"domain": domain, "name": company.name},
        )
    )
    db.commit()
    return get_company_detail(company.id, db)


@app.post("/api/companies/import", response_model=ImportResult)
async def import_companies_csv(file: UploadFile = File(...), db: Session = Depends(get_db)):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a .csv file.")

    content = (await file.read()).decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(content))
    if not reader.fieldnames:
        raise HTTPException(status_code=400, detail="CSV file is empty or missing header row.")

    created = 0
    skipped = 0
    invalid = 0
    errors: list[str] = []
    imported_ids: list[str] = []
    seen_in_file: set[str] = set()

    for idx, row in enumerate(reader, start=2):
        norm_row = {k.strip().lower(): (v or "").strip() for k, v in row.items() if k}
        raw_domain = norm_row.get("domain") or norm_row.get("website") or ""
        name = norm_row.get("name") or norm_row.get("company") or norm_row.get("company_name") or ""
        domain = normalize_domain(raw_domain)

        if not is_valid_domain(domain):
            invalid += 1
            errors.append(f"Row {idx}: invalid or missing domain '{raw_domain}'")
            continue
        if not name:
            name = domain.split(".")[0].capitalize()

        if domain in seen_in_file or db.query(Company).filter(Company.domain == domain).first():
            skipped += 1
            continue

        seen_in_file.add(domain)
        company = Company(
            name=name,
            domain=domain,
            website=ensure_website_url(domain, norm_row.get("website")),
            country=norm_row.get("country") or None,
            industry=norm_row.get("industry") or None,
            employee_range=norm_row.get("employee_range") or norm_row.get("employees") or None,
            business_model=norm_row.get("business_model") or None,
            description=norm_row.get("description") or None,
        )
        db.add(company)
        db.commit()
        db.refresh(company)
        db.add(
            AuditLog(
                entity_type="company",
                entity_id=company.id,
                action="imported_csv",
                actor="user",
                changes={"domain": domain, "filename": file.filename},
            )
        )
        db.commit()
        imported_ids.append(company.id)
        created += 1

    return ImportResult(
        created=created,
        skipped_duplicates=skipped,
        invalid_rows=invalid,
        errors=errors[:20],
        imported_ids=imported_ids,
    )


@app.get("/api/companies", response_model=list[CompanyListItem])
def list_companies(
    search: str | None = Query(None),
    country: str | None = Query(None),
    industry: str | None = Query(None),
    classification: str | None = Query(None),
    research_status: str | None = Query(None),
    crm_status: str | None = Query(None),
    db: Session = Depends(get_db),
):
    query = db.query(Company)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Company.name.ilike(pattern),
                Company.domain.ilike(pattern),
                Company.industry.ilike(pattern),
            )
        )
    if country:
        query = query.filter(Company.country.ilike(country.strip()))
    if industry:
        query = query.filter(Company.industry.ilike(f"%{industry.strip()}%"))

    items = [_to_list_item(c) for c in query.order_by(Company.updated_at.desc()).all()]

    if classification:
        items = [i for i in items if (i.icp_classification or "").lower() == classification.lower()]
    if research_status:
        items = [i for i in items if i.research_status.lower() == research_status.lower()]
    if crm_status:
        items = [i for i in items if i.crm_status.lower() == crm_status.lower()]

    return items


@app.get("/api/companies/{company_id}", response_model=CompanyDetailOut)
def get_company_detail(company_id: str, db: Session = Depends(get_db)):
    company = _get_company_or_404(db, company_id)
    logs = (
        db.query(AuditLog)
        .filter(AuditLog.entity_type == "company", AuditLog.entity_id == company.id)
        .order_by(AuditLog.created_at.desc())
        .limit(25)
        .all()
    )
    return CompanyDetailOut(
        id=company.id,
        name=company.name,
        domain=company.domain,
        website=company.website,
        country=company.country,
        industry=company.industry,
        employee_range=company.employee_range,
        business_model=company.business_model,
        description=company.description,
        compliance_keywords=company.compliance_keywords or [],
        tech_stack=company.tech_stack or [],
        enrichment_status=company.enrichment_status,
        last_enriched_at=company.last_enriched_at,
        created_at=company.created_at,
        updated_at=company.updated_at,
        sources=company.sources,
        latest_score=company.scores[0] if company.scores else None,
        score_history=company.scores[:10],
        latest_research=company.research_reports[0] if company.research_reports else None,
        crm_sync=company.crm_syncs[0] if company.crm_syncs else None,
        audit_logs=logs,
    )


@app.patch("/api/companies/{company_id}", response_model=CompanyDetailOut)
def update_company(company_id: str, payload: CompanyUpdate, db: Session = Depends(get_db)):
    company = _get_company_or_404(db, company_id)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(company, field, value)
    db.add(
        AuditLog(
            entity_type="company",
            entity_id=company.id,
            action="updated",
            actor="user",
            changes=updates,
        )
    )
    db.commit()
    return get_company_detail(company_id, db)


@app.delete("/api/companies/{company_id}", status_code=204)
def delete_company(company_id: str, db: Session = Depends(get_db)):
    company = _get_company_or_404(db, company_id)
    db.delete(company)
    db.commit()
    return None


@app.post("/api/companies/{company_id}/enrich")
def trigger_enrich(company_id: str, db: Session = Depends(get_db)):
    company = _get_company_or_404(db, company_id)
    result = enrich_company(db, company)
    return {"company_id": company.id, **result}


@app.post("/api/companies/{company_id}/score")
def trigger_score(company_id: str, db: Session = Depends(get_db)):
    company = _get_company_or_404(db, company_id)
    score = calculate_icp_score(db, company)
    return {
        "id": score.id,
        "total_score": score.total_score,
        "classification": score.classification,
        "score_breakdown": score.score_breakdown,
        "scoring_version": score.scoring_version,
        "calculated_at": score.calculated_at,
    }


@app.post("/api/companies/{company_id}/research", response_model=AIResearchOut)
def trigger_research(company_id: str, db: Session = Depends(get_db)):
    company = _get_company_or_404(db, company_id)
    return generate_research(db, company)


@app.get("/api/companies/{company_id}/research", response_model=AIResearchOut)
def get_research(company_id: str, db: Session = Depends(get_db)):
    _get_company_or_404(db, company_id)
    report = (
        db.query(AIResearch)
        .filter(AIResearch.company_id == company_id)
        .order_by(AIResearch.created_at.desc())
        .first()
    )
    if not report:
        raise HTTPException(status_code=404, detail="No research report generated yet.")
    return report


@app.post("/api/companies/{company_id}/sync")
def trigger_crm_sync(company_id: str, db: Session = Depends(get_db)):
    company = _get_company_or_404(db, company_id)
    try:
        sync = sync_company_to_crm(db, company)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"CRM sync failed: {exc}")
    return {
        "id": sync.id,
        "provider": sync.provider,
        "external_record_id": sync.external_record_id,
        "sync_status": sync.sync_status,
        "is_simulated": sync.is_simulated,
        "last_synced_at": sync.last_synced_at,
    }


@app.post("/api/companies/{company_id}/pipeline", response_model=JobOut, status_code=202)
def trigger_full_pipeline(
    company_id: str,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    company = _get_company_or_404(db, company_id)
    job = create_job(
        db,
        job_type="full_pipeline",
        entity_id=company.id,
        entity_name=company.name,
        idempotency_key=f"full_pipeline:{company.id}",
        max_attempts=settings.max_job_retries,
    )
    if job.status == "queued":
        background_tasks.add_task(run_job_by_type, job.id, "full_pipeline")
    return job


@app.get("/api/jobs", response_model=list[JobOut])
def list_jobs(status: str | None = Query(None), db: Session = Depends(get_db)):
    query = db.query(AutomationJob)
    if status:
        query = query.filter(AutomationJob.status == status)
    return query.order_by(AutomationJob.created_at.desc()).limit(100).all()


@app.get("/api/jobs/{job_id}", response_model=JobOut)
def get_job(job_id: str, db: Session = Depends(get_db)):
    job = db.query(AutomationJob).filter(AutomationJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@app.post("/api/jobs/{job_id}/retry", response_model=JobOut, status_code=202)
def retry_job(job_id: str, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    job = db.query(AutomationJob).filter(AutomationJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    job.status = "queued"
    job.error_message = None
    job.attempts = 0
    job.completed_at = None
    db.commit()
    db.refresh(job)
    background_tasks.add_task(run_job_by_type, job.id, job.job_type)
    return job


@app.get("/api/settings/scoring", response_model=ScoringConfigOut)
def get_scoring_settings(db: Session = Depends(get_db)):
    cfg = get_active_scoring_config(db)
    return ScoringConfigOut(
        version=cfg.version,
        weights=ScoringWeights(**cfg.weights),
        updated_at=cfg.updated_at,
    )


@app.put("/api/settings/scoring", response_model=ScoringConfigOut)
def update_scoring_settings(
    weights: ScoringWeights,
    rescore_all: bool = Query(False),
    db: Session = Depends(get_db),
):
    cfg = get_active_scoring_config(db)
    cfg.is_active = 0
    db.commit()

    count = db.query(ScoringConfig).count()
    new_cfg = ScoringConfig(
        version=f"v1.{count}",
        weights=weights.model_dump(),
        is_active=1,
    )
    db.add(new_cfg)
    db.commit()
    db.refresh(new_cfg)

    if rescore_all:
        for company in db.query(Company).all():
            calculate_icp_score(db, company)

    return ScoringConfigOut(
        version=new_cfg.version,
        weights=ScoringWeights(**new_cfg.weights),
        updated_at=new_cfg.updated_at,
    )


@app.get("/api/settings/integrations")
def get_integrations_status() -> dict[str, Any]:
    return {
        "database": {"kind": settings.database_kind, "status": "connected"},
        "ai": {
            "active_provider": settings.active_ai_provider,
            "active_model": settings.active_ai_model,
        },
        "claude": {
            "configured": settings.is_claude_configured,
            "mode": "live" if settings.is_claude_configured else "unconfigured",
            "model": settings.anthropic_model,
        },
        "gemini": {
            "configured": settings.is_gemini_configured,
            "mode": "fallback" if settings.is_claude_configured and settings.is_gemini_configured else (
                "live" if settings.is_gemini_configured else "unconfigured"
            ),
            "model": settings.gemini_model,
        },
        "hubspot": {
            "configured": settings.is_hubspot_configured,
            "mode": "live" if settings.is_hubspot_configured else "simulated",
            "mapped_fields": ["name", "domain", "website", "country", "industry", "description"],
        },
    }


@app.post("/api/webhooks/crm")
def receive_crm_webhook(payload: dict[str, Any], db: Session = Depends(get_db)):
    db.add(
        AuditLog(
            entity_type="webhook",
            entity_id="crm",
            action="inbound_event",
            actor="hubspot_webhook",
            changes={"event_keys": list(payload.keys())},
        )
    )
    db.commit()
    return {"received": True}
