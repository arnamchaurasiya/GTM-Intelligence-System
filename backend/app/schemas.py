from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class CompanyCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    domain: str = Field(..., min_length=3, max_length=255)
    website: str | None = None
    country: str | None = None
    industry: str | None = None
    employee_range: str | None = None
    business_model: str | None = None
    description: str | None = None


class CompanyUpdate(BaseModel):
    name: str | None = None
    country: str | None = None
    industry: str | None = None
    employee_range: str | None = None
    business_model: str | None = None
    description: str | None = None


class CompanySourceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    field_name: str
    source_url: str
    source_type: str
    verification_status: str
    retrieved_at: datetime


class ICPScoreOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    total_score: int
    classification: str
    score_breakdown: dict[str, Any]
    scoring_version: str
    calculated_at: datetime


class ResearchOutputPayload(BaseModel):
    """Strict schema validated before saving any Claude API output."""

    company_overview: str
    business_model_summary: str
    industry_context: str
    potential_compliance_signals: list[str] = Field(default_factory=list)
    iso_27001_relevance: str
    soc_2_relevance: str
    gdpr_relevance: str
    icp_fit_explanation: str
    potential_buying_triggers: list[str] = Field(default_factory=list)
    recommended_next_step: str
    evidence_sources: list[dict[str, str]] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    confidence_level: Literal["high", "medium", "low"] = "medium"


class AIResearchOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    research_summary: str
    business_model_summary: str
    industry_context: str
    compliance_signals: dict[str, Any]
    iso_27001_relevance: str
    soc_2_relevance: str
    gdpr_relevance: str
    icp_fit_explanation: str
    buying_triggers: list[str]
    recommended_next_step: str
    evidence: list[dict[str, Any]]
    missing_information: list[str]
    confidence: str
    model_name: str
    prompt_version: str
    is_mock: int
    created_at: datetime


class CRMSyncOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    provider: str
    external_record_id: str | None
    sync_status: str
    is_simulated: int
    last_synced_at: datetime | None
    error_message: str | None
    updated_at: datetime


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    entity_type: str
    entity_id: str
    action: str
    actor: str
    changes: dict[str, Any]
    created_at: datetime


class CompanyListItem(BaseModel):
    id: str
    name: str
    domain: str
    country: str | None
    industry: str | None
    employee_range: str | None
    enrichment_status: str
    icp_score: int | None = None
    icp_classification: str | None = None
    research_status: str = "pending"
    crm_status: str = "not_synced"
    updated_at: datetime


class CompanyDetailOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    domain: str
    website: str | None
    country: str | None
    industry: str | None
    employee_range: str | None
    business_model: str | None
    description: str | None
    compliance_keywords: list[str]
    tech_stack: list[str]
    enrichment_status: str
    last_enriched_at: datetime | None
    created_at: datetime
    updated_at: datetime
    sources: list[CompanySourceOut] = Field(default_factory=list)
    latest_score: ICPScoreOut | None = None
    score_history: list[ICPScoreOut] = Field(default_factory=list)
    latest_research: AIResearchOut | None = None
    crm_sync: CRMSyncOut | None = None
    audit_logs: list[AuditLogOut] = Field(default_factory=list)


class JobOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    job_type: str
    entity_id: str | None
    entity_name: str | None
    status: str
    attempts: int
    max_attempts: int
    error_message: str | None
    started_at: datetime | None
    completed_at: datetime | None
    created_at: datetime


class ScoringWeights(BaseModel):
    company_size: int = Field(20, ge=0, le=100)
    industry_relevance: int = Field(20, ge=0, le=100)
    geography: int = Field(15, ge=0, le=100)
    compliance_signals: int = Field(20, ge=0, le=100)
    tech_business_model: int = Field(10, ge=0, le=100)
    growth_signals: int = Field(15, ge=0, le=100)

    @model_validator(mode="after")
    def validate_total(self) -> "ScoringWeights":
        total = (
            self.company_size
            + self.industry_relevance
            + self.geography
            + self.compliance_signals
            + self.tech_business_model
            + self.growth_signals
        )
        if total != 100:
            raise ValueError(f"Scoring weights must sum to 100 (currently {total}).")
        return self


class ScoringConfigOut(BaseModel):
    version: str
    weights: ScoringWeights
    updated_at: datetime


class ImportResult(BaseModel):
    created: int
    skipped_duplicates: int
    invalid_rows: int
    errors: list[str]
    imported_ids: list[str]
