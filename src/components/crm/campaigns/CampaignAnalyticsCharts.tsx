'use client';

import React from 'react';

export function CampaignAnalyticsCharts({
  stats,
  campaigns
}: {
  stats: any;
  campaigns: any[];
}) {
  const sent = Number(stats.totalSubmitted || 0);
  const delivered = Number(stats.totalDelivered || 0);
  const read = Number(stats.totalRead || 0);
  const replied = Number(stats.totalReplies || 0);
  const failed = Number(stats.totalFailed || 0);
  const clicks = Number(stats.totalClicks || 0);
  const leads = Number(stats.totalLeadsGenerated || 0);
  const unread = Math.max(0, delivered - read);

  const maxFunnel = Math.max(1, sent, delivered, read, replied, leads);

  const funnelBars = [
    { label: 'Sent', value: sent, color: 'bg-zinc-900' },
    { label: 'Delivered', value: delivered, color: 'bg-emerald-600' },
    { label: 'Read', value: read, color: 'bg-sky-600' },
    { label: 'Replied', value: replied, color: 'bg-amber-500' },
    { label: 'Leads', value: leads, color: 'bg-purple-600' }
  ];

  const topCampaigns = campaigns.slice(0, 6);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* 1. Delivery Performance Funnel */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-black uppercase tracking-wider text-zinc-700">Delivery & Conversion Funnel</h4>
          <span className="text-[11px] text-zinc-400">Live CRM + Provider</span>
        </div>
        <div className="space-y-2.5">
          {funnelBars.map((b) => (
            <div key={b.label} className="space-y-1">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-zinc-700">{b.label}</span>
                <span className="text-zinc-950 tabular-nums">{b.value}</span>
              </div>
              <div className="h-2.5 rounded-full bg-zinc-100 overflow-hidden">
                <div
                  className={`h-full rounded-full ${b.color} transition-all duration-300`}
                  style={{ width: `${Math.round((b.value / maxFunnel) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Read vs Unread + Click & Failure Split */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-black uppercase tracking-wider text-zinc-700">Read vs Unread & Engagement</h4>
          <span className="text-[11px] text-zinc-400">
            {delivered > 0 ? `${Math.round((read / delivered) * 100)}% Read Rate` : '0% Read Rate'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-sky-50 border border-sky-200">
            <div className="text-sky-700 font-semibold">Read</div>
            <div className="text-xl font-black text-sky-900 mt-0.5 tabular-nums">{read}</div>
          </div>
          <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
            <div className="text-zinc-600 font-semibold">Unread</div>
            <div className="text-xl font-black text-zinc-900 mt-0.5 tabular-nums">{unread}</div>
          </div>
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
            <div className="text-amber-700 font-semibold">CTA Clicks</div>
            <div className="text-xl font-black text-amber-900 mt-0.5 tabular-nums">{clicks}</div>
          </div>
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
            <div className="text-rose-700 font-semibold">Failed</div>
            <div className="text-xl font-black text-rose-900 mt-0.5 tabular-nums">{failed}</div>
          </div>
        </div>
      </div>

      {/* 3. Campaign Comparison */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-black uppercase tracking-wider text-zinc-700">Recent Campaign Comparison</h4>
          <span className="text-[11px] text-zinc-400">Sent vs Delivered</span>
        </div>
        {topCampaigns.length === 0 ? (
          <div className="py-8 text-center text-xs text-zinc-400">No campaigns recorded yet.</div>
        ) : (
          <div className="space-y-2.5">
            {topCampaigns.map((c) => {
              const target = Math.max(1, Number(c.eligible_recipients || 1));
              const cSent = Number(c.sent_count || 0);
              const cDel = Number(c.delivered_count || 0);
              return (
                <div key={c.id} className="space-y-1 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-zinc-800 truncate">{c.name}</span>
                    <span className="text-zinc-500 shrink-0 tabular-nums">
                      {cSent}/{target} sent • {cDel} deliv
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-100 overflow-hidden flex">
                    <div
                      className="bg-emerald-600 h-full"
                      style={{ width: `${Math.min(100, Math.round((cDel / target) * 100))}%` }}
                    />
                    <div
                      className="bg-zinc-900 h-full"
                      style={{ width: `${Math.min(100, Math.max(0, Math.round(((cSent - cDel) / target) * 100)))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
