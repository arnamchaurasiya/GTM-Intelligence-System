import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  Globe,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import type { CompanyDetail as CompanyDetailType } from '../types';
import { Badge, fitTone, statusTone } from '../components/Badge';

interface Props {
  companyId: string;
  onBack: () => void;
}

const FACTOR_LABELS: Record<string, string> = {
  company_size: 'Company size',
  industry_relevance: 'Industry relevance',
  geography: 'European geography',
  compliance_signals: 'Compliance signals',
  tech_business_model: 'Tech / business model',
  growth_signals: 'Growth / enterprise readiness',
};

export const CompanyDetail: React.FC<Props> = ({ companyId, onBack }) => {
  const [company, setCompany] = useState<CompanyDetailType | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getCompany(companyId);
      setCompany(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load company');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [companyId]);

  const runAction = async (key: string, fn: () => Promise<unknown>, okText: string) => {
    setBusy(key);
    setError('');
    setMessage('');
    try {
      await fn();
      setMessage(okText);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `${key} failed`);
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async () => {
    if (!company || !window.confirm(`Delete ${company.name}? This removes all associated records.`)) return;
    setBusy('delete');
    try {
      await api.deleteCompany(company.id);
      onBack();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
      setBusy(null);
    }
  };

  if (loading && !company) {
    return <div className="p-8 text-sm text-slate-500">Loading company intelligence...</div>;
  }

  if (!company) {
    return (
      <div className="space-y-4">
        <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" /> Back to Explorer
        </button>
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error || 'Company not found.'}</div>
      </div>
    );
  }

  const score = company.latest_score;
  const research = company.latest_research;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <button onClick={onBack} className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Company Explorer
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{company.name}</h1>
            <Badge tone={statusTone(company.enrichment_status)}>{company.enrichment_status}</Badge>
            {score && <Badge tone={fitTone(score.classification)}>{score.total_score}/100 · {score.classification}</Badge>}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-500">
            <a
              href={company.website || `https://${company.domain}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
            >
              <Globe className="h-3.5 w-3.5" /> {company.domain} <ExternalLink className="h-3 w-3" />
            </a>
            {company.country && <span>· {company.country}</span>}
            {company.industry && <span>· {company.industry}</span>}
            {company.employee_range && <span>· {company.employee_range} employees</span>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            disabled={!!busy}
            onClick={() => runAction('enrich', () => api.enrichCompany(company.id), 'Enrichment completed.')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> {busy === 'enrich' ? 'Enriching...' : 'Enrich'}
          </button>
          <button
            disabled={!!busy}
            onClick={() => runAction('score', () => api.scoreCompany(company.id), 'ICP score recalculated.')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Target className="h-3.5 w-3.5" /> {busy === 'score' ? 'Scoring...' : 'Score'}
          </button>
          <button
            disabled={!!busy}
            onClick={() => runAction('research', () => api.researchCompany(company.id), 'AI research generated.')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" /> {busy === 'research' ? 'Researching...' : 'Research'}
          </button>
          <button
            disabled={!!busy}
            onClick={() => runAction('sync', () => api.syncCompany(company.id), 'CRM sync completed.')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-medium text-sky-700 hover:bg-sky-100 disabled:opacity-50"
          >
            <ShieldCheck className="h-3.5 w-3.5" /> {busy === 'sync' ? 'Syncing...' : 'Sync CRM'}
          </button>
          <button
            disabled={!!busy}
            onClick={() => runAction('pipeline', () => api.runPipeline(company.id), 'Full automation pipeline queued in Automation Centre.')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" /> Run Pipeline
          </button>
          <button
            disabled={!!busy}
            onClick={handleDelete}
            title="Delete record (GDPR)"
            className="inline-flex items-center rounded-lg border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {message && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">{message}</div>}
      {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</div>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left column: Profile, Score, CRM */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Company Profile</h2>
            <p className="mt-2 text-sm text-slate-600">{company.description || 'No description enriched yet.'}</p>

            {company.compliance_keywords.length > 0 && (
              <div className="mt-4">
                <div className="text-xs font-medium text-slate-500">Detected Compliance Signals</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {company.compliance_keywords.map((kw) => (
                    <Badge key={kw} tone="indigo">{kw}</Badge>
                  ))}
                </div>
              </div>
            )}

            {company.tech_stack.length > 0 && (
              <div className="mt-4">
                <div className="text-xs font-medium text-slate-500">Tech & Business Signals</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {company.tech_stack.map((t) => (
                    <Badge key={t} tone="slate">{t}</Badge>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">ICP Score Breakdown</h2>
              {score && <span className="text-xs text-slate-400">{score.scoring_version}</span>}
            </div>
            {!score ? (
              <p className="mt-3 text-sm text-slate-500">Not scored yet. Click "Score" above.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {Object.entries(score.score_breakdown).map(([key, item]) => (
                  <div key={key}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{FACTOR_LABELS[key] || key}</span>
                      <span className="text-slate-500">
                        {item.score}/{item.max}
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${item.is_unknown ? 'bg-slate-300' : 'bg-indigo-500'}`}
                        style={{ width: `${item.max > 0 ? (item.score / item.max) * 100 : 0}%` }}
                      />
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">{item.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">CRM Synchronisation (HubSpot)</h2>
            {!company.crm_sync ? (
              <p className="mt-2 text-sm text-slate-500">Not synced yet.</p>
            ) : (
              <div className="mt-3 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Status</span>
                  <Badge tone={statusTone(company.crm_sync.sync_status)}>{company.crm_sync.sync_status}</Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">External ID</span>
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">
                    {company.crm_sync.external_record_id || '—'}
                  </code>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Mode</span>
                  <Badge tone={company.crm_sync.is_simulated ? 'amber' : 'green'}>
                    {company.crm_sync.is_simulated ? 'Simulated' : 'Live HubSpot'}
                  </Badge>
                </div>
                {company.crm_sync.error_message && (
                  <p className="rounded bg-rose-50 p-2 text-xs text-rose-700">{company.crm_sync.error_message}</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right column: Research + Sources + Audit */}
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                <h2 className="text-base font-semibold text-slate-900">AI Account Research</h2>
              </div>
              {research && (
                <div className="flex items-center gap-2">
                  <Badge tone={statusTone(research.confidence)}>Confidence: {research.confidence}</Badge>
                  {research.is_mock ? (
                    <Badge tone="amber">Demo mode</Badge>
                  ) : research.model_name.toLowerCase().includes('gemini') ? (
                    <Badge tone="green">Gemini live</Badge>
                  ) : (
                    <Badge tone="green">Claude live</Badge>
                  )}
                </div>
              )}
            </div>

            {!research ? (
              <p className="mt-4 text-sm text-slate-500">
                No research report generated yet. Click "Research" to analyze this account.
              </p>
            ) : (
              <div className="mt-4 space-y-5 text-sm">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Overview</h3>
                  <p className="mt-1 text-slate-700">{research.research_summary}</p>
                  <p className="mt-1 text-slate-600">{research.business_model_summary}</p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <div className="text-xs font-semibold text-slate-800">ISO 27001</div>
                    <p className="mt-1 text-xs text-slate-600">{research.iso_27001_relevance}</p>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <div className="text-xs font-semibold text-slate-800">SOC 2</div>
                    <p className="mt-1 text-xs text-slate-600">{research.soc_2_relevance}</p>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <div className="text-xs font-semibold text-slate-800">GDPR</div>
                    <p className="mt-1 text-xs text-slate-600">{research.gdpr_relevance}</p>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">ICP Fit Explanation</h3>
                  <p className="mt-1 text-slate-700">{research.icp_fit_explanation}</p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Potential Buying Triggers</h3>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
                      {research.buying_triggers.map((t, i) => <li key={i}>{t}</li>)}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Missing Information & Gaps</h3>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-amber-800">
                      {research.missing_information.map((m, i) => <li key={i}>{m}</li>)}
                    </ul>
                  </div>
                </div>

                <div className="rounded-lg border border-indigo-100 bg-indigo-50/70 p-3.5">
                  <div className="text-xs font-semibold text-indigo-900">Recommended Next Step</div>
                  <p className="mt-1 text-xs text-indigo-800">{research.recommended_next_step}</p>
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Evidence Sources</h3>
                  <div className="mt-2 space-y-1.5">
                    {research.evidence.map((ev, i) => (
                      <div key={i} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-100 px-3 py-2 text-xs">
                        <span className="text-slate-700">{ev.claim}</span>
                        {ev.source && <span className="text-slate-400">{ev.source}</span>}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="text-[11px] text-slate-400">
                  Model: {research.model_name} · Prompt {research.prompt_version} · Generated {new Date(research.created_at).toLocaleString()}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Data Provenance & Sources</h2>
            {company.sources.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No enrichment sources recorded yet.</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 text-xs">
                {company.sources.map((s) => (
                  <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div>
                      <span className="font-medium text-slate-700">{s.field_name}</span>
                      <span className="ml-2 text-slate-400">{s.source_url}</span>
                    </div>
                    <Badge tone={statusTone(s.verification_status)}>{s.verification_status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
