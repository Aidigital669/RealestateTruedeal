'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { X, Download, RotateCw, Copy, Loader2 } from 'lucide-react';
import { CampaignStatusBadge } from './CampaignStatusBadge';

export function CampaignDetailModal({
  campaignId,
  onClose,
  onRefreshAll,
  onToast
}: {
  campaignId: number | null;
  onClose: () => void;
  onRefreshAll: () => Promise<void>;
  onToast: (msg: string, type?: 'ok' | 'err') => void;
}) {
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<any>(null);
  const [recipients, setRecipients] = useState<any[]>([]);
  const [recFilter, setRecFilter] = useState('All');
  const [retrying, setRetrying] = useState(false);
  const [duplicating, setDuplicating] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!campaignId) return;
    setLoading(true);
    try {
      const [repRes, recRes] = await Promise.all([
        fetch(`/api/crm/campaigns/${campaignId}/report`),
        fetch(`/api/crm/campaigns/${campaignId}/recipients`)
      ]);
      const repJson = await repRes.json();
      const recJson = await recRes.json();
      if (repJson.success) setReport(repJson);
      if (recJson.success) setRecipients(recJson.recipients || []);
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const filteredRecipients = useMemo(() => {
    return recipients.filter((r) => {
      if (recFilter === 'All') return true;
      if (recFilter === 'Replied') return Boolean(r.replied);
      return String(r.status || '').toLowerCase() === recFilter.toLowerCase();
    });
  }, [recipients, recFilter]);

  if (!campaignId) return null;

  const handleRetry = async () => {
    setRetrying(true);
    try {
      const res = await fetch(`/api/crm/campaigns/${campaignId}/retry`, { method: 'POST' });
      const d = await res.json();
      onToast(d.success ? `Re-queued ${d.retriedCount} eligible failed messages` : d.error || 'Retry failed', d.success ? 'ok' : 'err');
      await loadDetail();
      await onRefreshAll();
    } finally {
      setRetrying(false);
    }
  };

  const handleDuplicate = async () => {
    setDuplicating(true);
    try {
      const res = await fetch(`/api/crm/campaigns/${campaignId}/duplicate`, { method: 'POST' });
      const d = await res.json();
      onToast(d.success ? `Duplicated as ${d.campaign?.name}` : d.error || 'Duplicate failed', d.success ? 'ok' : 'err');
      await onRefreshAll();
    } finally {
      setDuplicating(false);
    }
  };

  const exportRecipientCsv = () => {
    const rows = [
      ['Name', 'Phone', 'Status', 'Sent At', 'Delivered At', 'Read At', 'Replied', 'Error'],
      ...filteredRecipients.map((r) => [
        r.contact_name || '',
        r.whatsapp_number || '',
        r.status || '',
        r.sent_at || '',
        r.delivered_at || '',
        r.read_at || '',
        r.replied ? 'YES' : 'NO',
        r.error_details || r.exclusion_reason || ''
      ])
    ];
    const csv = rows.map((line) => line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campaign-${campaignId}-recipients.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const c = report?.campaign;
  const pm = report?.providerMetrics || {};
  const cm = report?.crmAttributionMetrics || {};

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-3xl border border-zinc-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between bg-zinc-50">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="text-base sm:text-lg font-black text-zinc-950">{c?.name || `Campaign #${campaignId}`}</h3>
              {c && <CampaignStatusBadge status={c.status} />}
            </div>
            {c && (
              <p className="text-xs text-zinc-500 mt-0.5">
                {c.code} • {c.campaign_type} • Template: {c.template_name || '—'} • Created {new Date(c.created_at).toLocaleString()}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleRetry} disabled={retrying} className="px-3 py-1.5 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
              <RotateCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} /> Retry Failed
            </button>
            <button type="button" onClick={handleDuplicate} disabled={duplicating} className="px-3 py-1.5 rounded-xl bg-zinc-100 text-zinc-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
              <Copy className="w-3.5 h-3.5" /> Duplicate
            </button>
            <button type="button" onClick={exportRecipientCsv} className="px-3 py-1.5 rounded-xl bg-zinc-900 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button type="button" onClick={onClose} className="p-2 rounded-xl hover:bg-zinc-200 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {loading ? (
            <div className="py-16 flex items-center justify-center gap-2 text-zinc-400">
              <Loader2 className="w-5 h-5 animate-spin" /> Loading campaign analytics...
            </div>
          ) : (
            <>
              {/* 9 KPI Cards */}
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2.5">
                {[
                  { label: 'Audience', val: c?.total_recipients ?? 0 },
                  { label: 'Eligible', val: c?.eligible_recipients ?? 0 },
                  { label: 'Sent', val: pm.submitted ?? 0 },
                  { label: 'Delivered', val: pm.delivered ?? 0 },
                  { label: 'Read', val: pm.read ?? 0 },
                  { label: 'Replied', val: pm.replied ?? 0 },
                  { label: 'Clicked', val: c?.clicked_count ?? 0 },
                  { label: 'Failed', val: pm.failed ?? 0 },
                  { label: 'Leads', val: cm.leadsGenerated ?? 0 }
                ].map((k) => (
                  <div key={k.label} className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50/70">
                    <div className="text-[10px] font-bold uppercase text-zinc-500">{k.label}</div>
                    <div className="text-lg font-black text-zinc-950 mt-0.5 tabular-nums">{k.val}</div>
                  </div>
                ))}
              </div>

              {/* Delivery Funnel */}
              {Array.isArray(report?.funnel) && (
                <div className="p-4 rounded-2xl border border-zinc-200 space-y-2">
                  <div className="font-black text-zinc-800 uppercase tracking-wider text-[11px]">Delivery & Attribution Funnel</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                    {report.funnel.map((f: any) => (
                      <div key={f.stage} className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                        <div className="text-[10px] text-zinc-500 truncate">{f.stage}</div>
                        <div className="text-sm font-black text-zinc-950 mt-0.5">{f.count}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recipient Table */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-black text-zinc-900">Recipients ({filteredRecipients.length})</div>
                  <div className="flex flex-wrap gap-1.5">
                    {['All', 'Sent', 'Delivered', 'Read', 'Replied', 'Failed', 'Pending', 'Skipped'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setRecFilter(st)}
                        className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                          recFilter === st ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-600'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border border-zinc-200 rounded-2xl overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-50 border-b border-zinc-200 text-[10px] uppercase text-zinc-500">
                      <tr>
                        <th className="px-3 py-2.5">Contact</th>
                        <th className="px-3 py-2.5">Phone</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-3 py-2.5">Sent / Deliv / Read</th>
                        <th className="px-3 py-2.5">Replied</th>
                        <th className="px-3 py-2.5">Failure / Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {filteredRecipients.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-3 py-8 text-center text-zinc-400">
                            No recipients match this status filter.
                          </td>
                        </tr>
                      ) : (
                        filteredRecipients.map((r) => (
                          <tr key={r.id}>
                            <td className="px-3 py-2 font-semibold text-zinc-900">{r.contact_name || '—'}</td>
                            <td className="px-3 py-2 font-mono">{r.whatsapp_number}</td>
                            <td className="px-3 py-2"><CampaignStatusBadge status={r.status} /></td>
                            <td className="px-3 py-2 text-[11px] text-zinc-500">
                              {r.sent_at ? new Date(r.sent_at).toLocaleTimeString() : '—'} /{' '}
                              {r.delivered_at ? new Date(r.delivered_at).toLocaleTimeString() : '—'} /{' '}
                              {r.read_at ? new Date(r.read_at).toLocaleTimeString() : '—'}
                            </td>
                            <td className="px-3 py-2">{r.replied ? 'Yes' : 'No'}</td>
                            <td className="px-3 py-2 text-rose-600">{r.error_details || r.exclusion_reason || '—'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
