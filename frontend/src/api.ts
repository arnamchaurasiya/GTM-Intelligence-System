import type {
  AIResearch,
  AutomationJob,
  CompanyDetail,
  CompanyListItem,
  DashboardData,
  ImportResult,
  IntegrationsStatus,
  ScoringConfig,
  ScoringWeights,
} from './types';

const RAW_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.trim().replace(/\/+$/, '');
const BASE = RAW_BASE ? (RAW_BASE.endsWith('/api') ? RAW_BASE : `${RAW_BASE}/api`) : '/api';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, init);
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
    } catch {
      // ignore non-json error bodies
    }
    throw new Error(detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  health: () => request<{ status: string; database: string; claude_mode: string; hubspot_mode: string }>('/health'),
  dashboard: () => request<DashboardData>('/dashboard'),
  seedDemo: () => request<{ created: number; total_demo_records: number }>('/seed', { method: 'POST' }),

  listCompanies: (params: Record<string, string>) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, v);
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<CompanyListItem[]>(`/companies${suffix}`);
  },
  getCompany: (id: string) => request<CompanyDetail>(`/companies/${id}`),
  createCompany: (payload: {
    name: string;
    domain: string;
    country?: string;
    industry?: string;
    employee_range?: string;
    business_model?: string;
    description?: string;
  }) =>
    request<CompanyDetail>('/companies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteCompany: (id: string) => request<void>(`/companies/${id}`, { method: 'DELETE' }),
  importCsv: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<ImportResult>('/companies/import', { method: 'POST', body: form });
  },

  enrichCompany: (id: string) => request<{ status: string; note: string }>(`/companies/${id}/enrich`, { method: 'POST' }),
  scoreCompany: (id: string) => request<unknown>(`/companies/${id}/score`, { method: 'POST' }),
  researchCompany: (id: string) => request<AIResearch>(`/companies/${id}/research`, { method: 'POST' }),
  syncCompany: (id: string) => request<{ sync_status: string; external_record_id: string }>(`/companies/${id}/sync`, { method: 'POST' }),
  runPipeline: (id: string) => request<AutomationJob>(`/companies/${id}/pipeline`, { method: 'POST' }),

  listJobs: (status?: string) => request<AutomationJob[]>(`/jobs${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  retryJob: (id: string) => request<AutomationJob>(`/jobs/${id}/retry`, { method: 'POST' }),

  getScoringSettings: () => request<ScoringConfig>('/settings/scoring'),
  updateScoringSettings: (weights: ScoringWeights, rescoreAll: boolean) =>
    request<ScoringConfig>(`/settings/scoring?rescore_all=${rescoreAll}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(weights),
    }),
  getIntegrations: () => request<IntegrationsStatus>('/settings/integrations'),
};
