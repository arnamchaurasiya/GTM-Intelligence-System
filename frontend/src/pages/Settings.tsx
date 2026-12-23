import React, { useEffect, useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { api } from '../api';
import type { IntegrationsStatus, ScoringWeights } from '../types';
import { Badge } from '../components/Badge';

const WEIGHT_FIELDS: Array<{ key: keyof ScoringWeights; label: string }> = [
  { key: 'company_size', label: 'Company size fits target SMB segment' },
  { key: 'industry_relevance', label: 'Operates in a relevant industry' },
  { key: 'geography', label: 'Operates in target European markets' },
  { key: 'compliance_signals', label: 'Security or compliance-related signals' },
  { key: 'tech_business_model', label: 'Relevant technology / business model' },
  { key: 'growth_signals', label: 'Growth or enterprise-readiness signals' },
];

export const Settings: React.FC = () => {
  const [weights, setWeights] = useState<ScoringWeights | null>(null);
  const [version, setVersion] = useState('');
  const [integrations, setIntegrations] = useState<IntegrationsStatus | null>(null);
  const [rescoreAll, setRescoreAll] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.getScoringSettings(), api.getIntegrations()]).then(([s, i]) => {
      setWeights(s.weights);
      setVersion(s.version);
      setIntegrations(i);
    });
  }, []);

  const total = weights
    ? Object.values(weights).reduce((acc, v) => acc + Number(v || 0), 0)
    : 0;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!weights || total !== 100) return;
    setSaving(true);
    setError('');
    setSavedMsg('');
    try {
      const updated = await api.updateScoringSettings(weights, rescoreAll);
      setVersion(updated.version);
      setSavedMsg(`Saved scoring rules ${updated.version}${rescoreAll ? ' and rescored all companies.' : '.'}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save weights');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Settings & Integrations</h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure ICP scoring weights and review connected AI/CRM integrations.
        </p>
      </div>

      {integrations && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Database</h2>
              <Badge tone="green">Connected</Badge>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Engine: <strong className="text-slate-700">{integrations.database.kind}</strong>
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">AI Research Provider</h2>
              <Badge tone={integrations.ai.active_provider === 'demo' ? 'amber' : 'green'}>
                {integrations.ai.active_provider === 'anthropic'
                  ? 'Claude live'
                  : integrations.ai.active_provider === 'gemini'
                    ? 'Gemini fallback live'
                    : 'demo'}
              </Badge>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Active model: <strong className="text-slate-700">{integrations.ai.active_model}</strong>
            </p>
            <div className="mt-1.5 space-y-0.5 text-[11px] text-slate-500">
              <div>Primary (Claude): {integrations.claude.configured ? 'Configured' : 'Not set'}</div>
              <div>Fallback (Gemini): {integrations.gemini.configured ? 'Configured' : 'Not set'}</div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">HubSpot CRM</h2>
              <Badge tone={integrations.hubspot.configured ? 'green' : 'amber'}>
                {integrations.hubspot.mode}
              </Badge>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Mapped fields: {integrations.hubspot.mapped_fields.join(', ')}
            </p>
            {!integrations.hubspot.configured && (
              <p className="mt-1 text-[11px] text-amber-700">Set HUBSPOT_ACCESS_TOKEN in .env for live CRM sync.</p>
            )}
          </div>
        </div>
      )}

      {weights && (
        <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">ICP Scoring Weights</h2>
              <p className="mt-0.5 text-xs text-slate-500">Active version: {version}. All weights must sum to 100.</p>
            </div>
            <Badge tone={total === 100 ? 'green' : 'red'}>Total: {total} / 100</Badge>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {WEIGHT_FIELDS.map(({ key, label }) => (
              <div key={key} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-700">{label}</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={weights[key]}
                    onChange={(e) => setWeights({ ...weights, [key]: Math.max(0, Number(e.target.value)) })}
                    className="w-20 rounded border border-slate-200 bg-white px-2 py-1 text-right text-sm font-semibold text-slate-900"
                  />
                </div>
              </div>
            ))}
          </div>

          <label className="mt-4 flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={rescoreAll}
              onChange={(e) => setRescoreAll(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            Recalculate ICP scores for all existing companies after saving
          </label>

          {savedMsg && (
            <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> {savedMsg}
            </div>
          )}
          {error && <div className="mt-4 text-xs text-rose-600">{error}</div>}

          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={saving || total !== 100}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Weights'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
