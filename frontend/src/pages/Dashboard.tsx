import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Database,
  RefreshCw,
  Sparkles,
  Target,
} from 'lucide-react';
import { api } from '../api';
import type { DashboardData } from '../types';
import { Badge } from '../components/Badge';

interface Props {
  onOpenCompanies: () => void;
  onSelectCompany: (id: string) => void;
}

export const Dashboard: React.FC<Props> = ({ onOpenCompanies, onSelectCompany }) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.dashboard();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await api.seedDemo();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to seed demo data');
    } finally {
      setSeeding(false);
    }
  };

  if (loading && !data) {
    return <div className="p-8 text-sm text-slate-500">Loading pipeline metrics...</div>;
  }

  const m = data?.metrics ?? {
    total_companies: 0,
    enriched_companies: 0,
    high_fit_accounts: 0,
    research_completed: 0,
    crm_synced: 0,
    failed_jobs: 0,
    running_jobs: 0,
  };
  const d = data?.distribution ?? { high_fit: 0, medium_fit: 0, low_fit: 0, unscored: 0 };
  const totalForBar = Math.max(1, d.high_fit + d.medium_fit + d.low_fit + d.unscored);

  const cards = [
    { label: 'Total Companies', value: m.total_companies, icon: Building2, color: 'text-slate-700', bg: 'bg-slate-100' },
    { label: 'High-Fit Accounts', value: m.high_fit_accounts, icon: Target, color: 'text-emerald-700', bg: 'bg-emerald-50' },
    { label: 'Research Completed', value: m.research_completed, icon: Sparkles, color: 'text-indigo-700', bg: 'bg-indigo-50' },
    { label: 'CRM Synced', value: m.crm_synced, icon: CheckCircle2, color: 'text-sky-700', bg: 'bg-sky-50' },
    { label: 'Failed Jobs', value: m.failed_jobs, icon: AlertTriangle, color: 'text-rose-700', bg: 'bg-rose-50' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">GTM Pipeline Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">
            Account enrichment, ICP scoring, AI research, and HubSpot synchronization overview.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          <button
            onClick={handleSeed}
            disabled={seeding}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Database className="h-4 w-4" />
            {seeding ? 'Loading...' : 'Load Demo Dataset'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {m.total_companies === 0 && (
        <div className="rounded-xl border border-dashed border-indigo-200 bg-indigo-50/50 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-indigo-950">Start with sample European B2B accounts</h2>
              <p className="mt-1 text-sm text-indigo-800/80">
                Load 8 realistic European SMBs pre-enriched, scored, researched, and synced — or upload your own CSV in Company Explorer.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleSeed}
                disabled={seeding}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Load Demo Data
              </button>
              <button
                onClick={onOpenCompanies}
                className="rounded-lg border border-indigo-200 bg-white px-4 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-50"
              >
                Open Explorer
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</span>
              <div className={`rounded-lg p-2 ${bg}`}>
                <Icon className={`h-4 w-4 ${color}`} />
              </div>
            </div>
            <div className="mt-3 text-3xl font-semibold text-slate-900">{value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">ICP Fit Distribution</h2>
          <p className="mt-1 text-xs text-slate-500">Breakdown across active scoring rules</p>

          <div className="mt-5 flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div style={{ width: `${(d.high_fit / totalForBar) * 100}%` }} className="bg-emerald-500" />
            <div style={{ width: `${(d.medium_fit / totalForBar) * 100}%` }} className="bg-amber-400" />
            <div style={{ width: `${(d.low_fit / totalForBar) * 100}%` }} className="bg-rose-400" />
            <div style={{ width: `${(d.unscored / totalForBar) * 100}%` }} className="bg-slate-300" />
          </div>

          <div className="mt-5 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-600">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> High fit (80–100)
              </span>
              <span className="font-semibold text-slate-900">{d.high_fit}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-600">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Medium fit (60–79)
              </span>
              <span className="font-semibold text-slate-900">{d.medium_fit}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-600">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400" /> Low fit (0–59)
              </span>
              <span className="font-semibold text-slate-900">{d.low_fit}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-600">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" /> Unscored
              </span>
              <span className="font-semibold text-slate-900">{d.unscored}</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">Recent Pipeline Activity</h2>
            </div>
            <button onClick={onOpenCompanies} className="text-xs font-medium text-indigo-600 hover:text-indigo-800">
              View all companies →
            </button>
          </div>

          {!data?.recent_activity.length ? (
            <p className="mt-6 text-sm text-slate-500">No activity recorded yet.</p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {data.recent_activity.map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone="indigo">{log.action.replace(/_/g, ' ')}</Badge>
                      <span className="truncate text-xs text-slate-500">by {log.actor}</span>
                    </div>
                    {log.entity_type === 'company' && (
                      <button
                        onClick={() => onSelectCompany(log.entity_id)}
                        className="mt-1 text-xs font-medium text-slate-700 hover:text-indigo-600"
                      >
                        Inspect company →
                      </button>
                    )}
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">
                    {new Date(log.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
