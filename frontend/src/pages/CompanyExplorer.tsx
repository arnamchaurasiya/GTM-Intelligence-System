import React, { useEffect, useState } from 'react';
import { Plus, Search, Upload, X } from 'lucide-react';
import { api } from '../api';
import type { CompanyListItem, ImportResult } from '../types';
import { Badge, fitTone, statusTone } from '../components/Badge';

interface Props {
  onSelectCompany: (id: string) => void;
}

export const CompanyExplorer: React.FC<Props> = ({ onSelectCompany }) => {
  const [companies, setCompanies] = useState<CompanyListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [classification, setClassification] = useState('');
  const [researchStatus, setResearchStatus] = useState('');
  const [crmStatus, setCrmStatus] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  const [form, setForm] = useState({
    name: '',
    domain: '',
    country: '',
    industry: '',
    employee_range: '',
    business_model: 'B2B SaaS',
    description: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const rows = await api.listCompanies({
        search,
        country,
        classification,
        research_status: researchStatus,
        crm_status: crmStatus,
      });
      setCompanies(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load companies');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(load, 180);
    return () => clearTimeout(timer);
  }, [search, country, classification, researchStatus, crmStatus]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const created = await api.createCompany(form);
      setShowAdd(false);
      setForm({ name: '', domain: '', country: '', industry: '', employee_range: '', business_model: 'B2B SaaS', description: '' });
      onSelectCompany(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create company');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitting(true);
    setError('');
    try {
      const result = await api.importCsv(file);
      setImportResult(result);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV import failed');
    } finally {
      setSubmitting(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Company Explorer</h1>
          <p className="mt-1 text-sm text-slate-500">
            Search, filter, import, and inspect target European B2B accounts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setImportResult(null); setShowImport(true); }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" />
            Import CSV
          </button>
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Add Company
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search company, domain, industry..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
        <input
          type="text"
          placeholder="Country (e.g. Germany)"
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
        <select
          value={classification}
          onChange={(e) => setClassification(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All ICP Fit</option>
          <option value="High fit">High fit (80–100)</option>
          <option value="Medium fit">Medium fit (60–79)</option>
          <option value="Low fit">Low fit (0–59)</option>
        </select>
        <div className="flex gap-2">
          <select
            value={researchStatus}
            onChange={(e) => setResearchStatus(e.target.value)}
            className="w-1/2 rounded-lg border border-slate-200 px-2 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="">Research</option>
            <option value="complete">Complete</option>
            <option value="pending">Pending</option>
          </select>
          <select
            value={crmStatus}
            onChange={(e) => setCrmStatus(e.target.value)}
            className="w-1/2 rounded-lg border border-slate-200 px-2 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="">CRM</option>
            <option value="synced">Synced</option>
            <option value="not_synced">Not synced</option>
            <option value="failed">Failed</option>
          </select>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Company</th>
                <th className="px-4 py-3.5">Country</th>
                <th className="px-4 py-3.5">Industry</th>
                <th className="px-4 py-3.5 text-right">ICP Score</th>
                <th className="px-4 py-3.5">Research</th>
                <th className="px-4 py-3.5">CRM Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">Loading companies...</td>
                </tr>
              ) : companies.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    No companies found. Add one manually, import a CSV, or load demo data from the Dashboard.
                  </td>
                </tr>
              ) : (
                companies.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => onSelectCompany(c.id)}
                    className="cursor-pointer transition hover:bg-indigo-50/40"
                  >
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900">{c.name}</div>
                      <div className="text-xs text-slate-500">{c.domain}</div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{c.country || '—'}</td>
                    <td className="px-4 py-3.5 text-slate-600">{c.industry || '—'}</td>
                    <td className="px-4 py-3.5 text-right">
                      {c.icp_score !== null ? (
                        <div className="inline-flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{c.icp_score}</span>
                          <Badge tone={fitTone(c.icp_classification)}>{c.icp_classification}</Badge>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Unscored</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={statusTone(c.research_status)}>{c.research_status}</Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={statusTone(c.crm_status)}>{c.crm_status.replace(/_/g, ' ')}</Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Add Company</h2>
              <button onClick={() => setShowAdd(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Company Name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    placeholder="Acme SaaS GmbH"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Domain *</label>
                  <input
                    required
                    value={form.domain}
                    onChange={(e) => setForm({ ...form, domain: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    placeholder="acmesaas.de"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Country</label>
                  <input
                    value={form.country}
                    onChange={(e) => setForm({ ...form, country: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    placeholder="Germany"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Industry</label>
                  <input
                    value={form.industry}
                    onChange={(e) => setForm({ ...form, industry: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    placeholder="B2B SaaS"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Employee Range</label>
                  <input
                    value={form.employee_range}
                    onChange={(e) => setForm({ ...form, employee_range: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    placeholder="50-200"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Business Model</label>
                  <input
                    value={form.business_model}
                    onChange={(e) => setForm({ ...form, business_model: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    placeholder="B2B SaaS"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Description</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  placeholder="Optional overview..."
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {submitting ? 'Creating...' : 'Create Company'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Import Companies CSV</h2>
              <button onClick={() => setShowImport(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-2 text-sm text-slate-500">
              Upload a CSV with headers like <code className="rounded bg-slate-100 px-1">name,domain,country,industry,employee_range,description</code>. Duplicates are automatically skipped by normalized domain.
            </p>
            <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-8 hover:border-indigo-400 hover:bg-indigo-50/40">
              <Upload className="h-7 w-7 text-slate-400" />
              <span className="mt-2 text-sm font-medium text-slate-700">
                {submitting ? 'Uploading...' : 'Click to choose CSV file'}
              </span>
              <input type="file" accept=".csv" onChange={handleFileChange} className="hidden" disabled={submitting} />
            </label>
            {importResult && (
              <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                <div>Created: <strong>{importResult.created}</strong></div>
                <div>Skipped duplicates: <strong>{importResult.skipped_duplicates}</strong></div>
                <div>Invalid rows: <strong>{importResult.invalid_rows}</strong></div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
