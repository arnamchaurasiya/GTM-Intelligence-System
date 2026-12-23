import React from 'react';

type Tone = 'green' | 'amber' | 'red' | 'blue' | 'slate' | 'indigo';

const TONE_MAP: Record<Tone, string> = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200',
  red: 'bg-rose-50 text-rose-700 ring-rose-200',
  blue: 'bg-sky-50 text-sky-700 ring-sky-200',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  slate: 'bg-slate-100 text-slate-700 ring-slate-200',
};

export const Badge: React.FC<{ children: React.ReactNode; tone?: Tone }> = ({
  children,
  tone = 'slate',
}) => (
  <span
    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE_MAP[tone]}`}
  >
    {children}
  </span>
);

export function fitTone(classification: string | null | undefined): Tone {
  if (!classification) return 'slate';
  const low = classification.toLowerCase();
  if (low.includes('high')) return 'green';
  if (low.includes('medium')) return 'amber';
  return 'red';
}

export function statusTone(status: string | null | undefined): Tone {
  if (!status) return 'slate';
  const low = status.toLowerCase();
  if (['complete', 'completed', 'enriched', 'synced', 'ok', 'live', 'high'].includes(low)) return 'green';
  if (['partial', 'running', 'queued', 'pending', 'medium', 'simulated', 'demo'].includes(low)) return 'amber';
  if (['failed', 'error', 'low', 'unreachable'].includes(low)) return 'red';
  return 'slate';
}
