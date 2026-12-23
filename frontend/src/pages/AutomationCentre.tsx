import React, { useEffect, useState } from 'react';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { api } from '../api';
import type { AutomationJob } from '../types';
import { Badge, statusTone } from '../components/Badge';

interface Props {
  onSelectCompany: (id: string) => void;
}

export const AutomationCentre: React.FC<Props> = ({ onSelectCompany }) => {
  const [jobs, setJobs] = useState<AutomationJob[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.listJobs(statusFilter || undefined);
      setJobs(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const handleRetry = async (id: string) => {
    setRetryingId(id);
    try {
      await api.retryJob(id);
      await load();
    } finally {
      setRetryingId(null);
    }
  };

  const counts = {
    total: jobs.length,
    completed: jobs.filter((j) => j.status === 'completed').length,
    running: jobs.filter((j) => j.status === 'queued' || j.status === 'running').length,
    failed: jobs.filter((j) => j.status === 'failed').length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Automation Centre</h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor background pipeline runs, retry attempts, and error details.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value="">All statuses</option>
            <option value="queued">Queued</option>
            <option value="running">Running</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
          </select>
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          ['Total Jobs', counts.total],
          ['Completed', counts.completed],
          ['Queued / Running', counts.running],
          ['Failed', counts.failed],
        ].map(([label, val]) => (
          <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</div>
            <div className="mt-2 text-2xl font-semibold text-slate-900">{val}</div>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Job Type</th>
                <th className="px-4 py-3.5">Account</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Attempts</th>
                <th className="px-4 py-3.5">Error</th>
                <th className="px-4 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">Loading jobs...</td>
                </tr>
              ) : jobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    No automation jobs yet. Open any company and click "Run Pipeline" to queue one.
                  </td>
                </tr>
              ) : (
                jobs.map((job) => (
                  <tr key={job.id}>
                    <td className="px-5 py-3.5 font-medium text-slate-900">{job.job_type.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3.5">
                      {job.entity_id ? (
                        <button
                          onClick={() => onSelectCompany(job.entity_id!)}
                          className="font-medium text-indigo-600 hover:underline"
                        >
                          {job.entity_name || job.entity_id}
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={statusTone(job.status)}>{job.status}</Badge>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {job.attempts} / {job.max_attempts}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3.5 text-xs text-rose-600">
                      {job.error_message || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {job.status === 'failed' && (
                        <button
                          disabled={retryingId === job.id}
                          onClick={() => handleRetry(job.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <RotateCcw className="h-3 w-3" /> Retry
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
