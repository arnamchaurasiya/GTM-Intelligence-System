from __future__ import annotations

import logging
import time
from datetime import datetime, timezone
from typing import Callable

from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import AutomationJob, Company
from app.services.crm import sync_company_to_crm
from app.services.enrichment import enrich_company
from app.services.research import generate_research
from app.services.scoring import calculate_icp_score

logger = logging.getLogger(__name__)

PERMANENT_ERRORS = (ValueError, KeyError, TypeError)


def create_job(
    db: Session,
    job_type: str,
    entity_id: str | None = None,
    entity_name: str | None = None,
    idempotency_key: str | None = None,
    max_attempts: int = 3,
) -> AutomationJob:
    if idempotency_key:
        existing = (
            db.query(AutomationJob)
            .filter(
                AutomationJob.idempotency_key == idempotency_key,
                AutomationJob.status.in_(["queued", "running"]),
            )
            .first()
        )
        if existing:
            return existing

    job = AutomationJob(
        job_type=job_type,
        entity_id=entity_id,
        entity_name=entity_name,
        idempotency_key=idempotency_key,
        status="queued",
        attempts=0,
        max_attempts=max_attempts,
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return job


def _execute_with_retry(job_id: str, handler: Callable[[Session, Company], None]) -> None:
    db = SessionLocal()
    try:
        job = db.query(AutomationJob).filter(AutomationJob.id == job_id).first()
        if not job:
            return
        company = db.query(Company).filter(Company.id == job.entity_id).first() if job.entity_id else None
        if not company:
            job.status = "failed"
            job.error_message = "Target company not found"
            job.completed_at = datetime.now(timezone.utc)
            db.commit()
            return

        job.status = "running"
        job.started_at = datetime.now(timezone.utc)
        job.error_message = None
        db.commit()

        delays = [0.5, 1.5, 3.0]
        last_error = ""
        for attempt in range(1, job.max_attempts + 1):
            job.attempts = attempt
            db.commit()
            try:
                handler(db, company)
                job.status = "completed"
                job.completed_at = datetime.now(timezone.utc)
                job.error_message = None
                db.commit()
                return
            except PERMANENT_ERRORS as exc:
                last_error = f"Permanent error: {exc}"
                logger.warning("Job %s hit permanent error: %s", job_id, exc)
                break
            except Exception as exc:
                last_error = str(exc)[:500]
                logger.warning("Job %s attempt %d failed: %s", job_id, attempt, exc)
                if attempt < job.max_attempts:
                    time.sleep(delays[min(attempt - 1, len(delays) - 1)])

        job.status = "failed"
        job.error_message = last_error
        job.completed_at = datetime.now(timezone.utc)
        db.commit()
    finally:
        db.close()


def run_job_by_type(job_id: str, job_type: str) -> None:
    handlers: dict[str, Callable[[Session, Company], None]] = {
        "enrich": lambda db, c: enrich_company(db, c),
        "score": lambda db, c: calculate_icp_score(db, c),
        "research": lambda db, c: generate_research(db, c),
        "crm_sync": lambda db, c: sync_company_to_crm(db, c),
        "full_pipeline": _run_full_pipeline,
    }
    handler = handlers.get(job_type)
    if handler:
        _execute_with_retry(job_id, handler)


def _run_full_pipeline(db: Session, company: Company) -> None:
    enrich_company(db, company)
    calculate_icp_score(db, company)
    generate_research(db, company)
    sync_company_to_crm(db, company)
