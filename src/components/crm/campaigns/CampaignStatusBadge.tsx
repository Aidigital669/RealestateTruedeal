'use client';

import React from 'react';

export function CampaignStatusBadge({ status }: { status: string | null | undefined }) {
  const s = String(status || 'Draft').trim();
  const lower = s.toLowerCase();

  let cls = 'bg-zinc-100 text-zinc-700 border-zinc-200';
  if (['active', 'running', 'approved', 'sent', 'delivered'].includes(lower)) {
    cls = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  } else if (['completed', 'read', 'replied'].includes(lower)) {
    cls = 'bg-sky-50 text-sky-700 border-sky-200';
  } else if (['scheduled', 'pending'].includes(lower)) {
    cls = 'bg-amber-50 text-amber-800 border-amber-200';
  } else if (['paused'].includes(lower)) {
    cls = 'bg-orange-50 text-orange-800 border-orange-200';
  } else if (['failed', 'rejected', 'cancelled', 'disabled'].includes(lower)) {
    cls = 'bg-rose-50 text-rose-700 border-rose-200';
  }

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${cls}`}>
      {s}
    </span>
  );
}
