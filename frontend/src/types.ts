export interface DashboardData {
  metrics: {
    total_companies: number;
    enriched_companies: number;
    high_fit_accounts: number;
    research_completed: number;
    crm_synced: number;
    failed_jobs: number;
    running_jobs: number;
  };
  distribution: {
    high_fit: number;
    medium_fit: number;
    low_fit: number;
    unscored: number;
  };
  recent_activity: Array<{
    id: string;
    entity_type: string;
    entity_id: string;
    action: string;
    actor: string;
    changes: Record<string, unknown>;
    created_at: string;
  }>;
}

export interface CompanyListItem {
  id: string;
  name: string;
  domain: string;
  country: string | null;
  industry: string | null;
  employee_range: string | null;
  enrichment_status: string;
  icp_score: number | null;
  icp_classification: string | null;
  research_status: string;
  crm_status: string;
  updated_at: string;
}

export interface ScoreBreakdownItem {
  score: number;
  max: number;
  reason: string;
  is_unknown: boolean;
}

export interface ICPScore {
  id: string;
  total_score: number;
  classification: string;
  score_breakdown: Record<string, ScoreBreakdownItem>;
  scoring_version: string;
  calculated_at: string;
}

export interface AIResearch {
  id: string;
  research_summary: string;
  business_model_summary: string;
  industry_context: string;
  compliance_signals: { signals?: string[] };
  iso_27001_relevance: string;
  soc_2_relevance: string;
  gdpr_relevance: string;
  icp_fit_explanation: string;
  buying_triggers: string[];
  recommended_next_step: string;
  evidence: Array<{ claim?: string; source?: string }>;
  missing_information: string[];
  confidence: string;
  model_name: string;
  prompt_version: string;
  is_mock: number;
  created_at: string;
}

export interface CRMSync {
  id: string;
  provider: string;
  external_record_id: string | null;
  sync_status: string;
  is_simulated: number;
  last_synced_at: string | null;
  error_message: string | null;
  updated_at: string;
}

export interface CompanySource {
  id: string;
  field_name: string;
  source_url: string;
  source_type: string;
  verification_status: string;
  retrieved_at: string;
}

export interface AuditLog {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  actor: string;
  changes: Record<string, unknown>;
  created_at: string;
}

export interface CompanyDetail {
  id: string;
  name: string;
  domain: string;
  website: string | null;
  country: string | null;
  industry: string | null;
  employee_range: string | null;
  business_model: string | null;
  description: string | null;
  compliance_keywords: string[];
  tech_stack: string[];
  enrichment_status: string;
  last_enriched_at: string | null;
  created_at: string;
  updated_at: string;
  sources: CompanySource[];
  latest_score: ICPScore | null;
  score_history: ICPScore[];
  latest_research: AIResearch | null;
  crm_sync: CRMSync | null;
  audit_logs: AuditLog[];
}

export interface AutomationJob {
  id: string;
  job_type: string;
  entity_id: string | null;
  entity_name: string | null;
  status: string;
  attempts: number;
  max_attempts: number;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface ScoringWeights {
  company_size: number;
  industry_relevance: number;
  geography: number;
  compliance_signals: number;
  tech_business_model: number;
  growth_signals: number;
}

export interface ScoringConfig {
  version: string;
  weights: ScoringWeights;
  updated_at: string;
}

export interface IntegrationsStatus {
  database: { kind: string; status: string };
  ai: { active_provider: string; active_model: string };
  claude: { configured: boolean; mode: string; model: string };
  gemini: { configured: boolean; mode: string; model: string };
  hubspot: { configured: boolean; mode: string; mapped_fields: string[] };
}

export interface ImportResult {
  created: number;
  skipped_duplicates: number;
  invalid_rows: number;
  errors: string[];
  imported_ids: string[];
}
