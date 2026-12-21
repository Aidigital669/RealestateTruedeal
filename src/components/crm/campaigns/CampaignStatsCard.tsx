'use client';

import React from 'react';

interface CampaignStatsCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: React.ReactNode;
  accent?: 'default' | 'emerald' | 'amber' | 'sky' | 'rose';
}

export function CampaignStatsCard({
  label,
  value,
  sublabel,
  icon,
  accent = 'default'
}: CampaignStatsCardProps) {
  const borderCls =
    accent === 'emerald'
      ? 'border-emerald-200 bg-emerald-50/40'
      : accent === 'amber'
        ? 'border-amber-200 bg-amber-50/40'
        : accent === 'sky'
          ? 'border-sky-200 bg-sky-50/40'
          : accent === 'rose'
            ? 'border-rose-200 bg-rose-50/40'
            : 'border-zinc-200 bg-white';

  return (
    <div className={`p-4 rounded-2xl border shadow-2xs ${borderCls}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">{label}</span>
        {icon && <span className="text-zinc-400">{icon}</span>}
      </div>
      <div className="text-2xl font-black text-zinc-950 mt-1.5 tabular-nums">{value}</div>
      {sublabel && <div className="text-[11px] text-zinc-500 mt-0.5">{sublabel}</div>}
    </div>
  );
}
