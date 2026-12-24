'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Megaphone,
  Plus,
  Play,
  Pause,
  XCircle,
  Download,
  RefreshCw,
  Copy,
  Eye,
  LayoutGrid,
  Users,
  Layers,
  FileText,
  BarChart3,
  Zap,
  Settings,
  CheckCircle2,
  AlertTriangle,
  Wallet,
  X
} from 'lucide-react';
import CrmContactsTab from './CrmContactsTab';
import { CampaignStatusBadge } from './campaigns/CampaignStatusBadge';
import { CampaignStatsCard } from './campaigns/CampaignStatsCard';
import { CampaignAnalyticsCharts } from './campaigns/CampaignAnalyticsCharts';
import { CampaignWizardModal } from './campaigns/CampaignWizardModal';
import { CampaignDetailModal } from './campaigns/CampaignDetailModal';
import {
  AudiencesSection,
  TemplatesSection,
  ReportsSection,
  AutomationsSection,
  SettingsSection
} from './campaigns/CampaignSubModules';

type CampaignNavTab =
  | 'overview'
  | 'campaigns'
  | 'contacts'
  | 'audiences'
  | 'templates'
  | 'reports'
  | 'automations'
  | 'settings';

const NAV_ITEMS: Array<{ id: CampaignNavTab; label: string; icon: any }> = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
  { id: 'contacts', label: 'Contacts', icon: Users },
  { id: 'audiences', label: 'Audiences', icon: Layers },
  { id: 'templates', label: 'Templates', icon: FileText },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'automations', label: 'Automations', icon: Zap },
  { id: 'settings', label: 'Settings', icon: Settings }
];

const LIST_TABS = [
  'All',
  'One-Time',
  'Ongoing',
  'API',
  'Draft',
  'Scheduled',
  'Running',
  'Completed',
  'Failed',
  'Cancelled'
];

export function CrmCampaignsTab() {
  const [navTab, setNavTab] = useState<CampaignNavTab>('overview');
  const [openCreateTemplate, setOpenCreateTemplate] = useState(false);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({});
  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [segments, setSegments] = useState<any[]>([]);
  const [properties, setProperties] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [metaCredits, setMetaCredits] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null);

  // Campaigns Table State
  const [listTab, setListTab] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'sent' | 'name'>('newest');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  // Modals
  const [wizardOpen, setWizardOpen] = useState(false);
  const [detailCampaignId, setDetailCampaignId] = useState<number | null>(null);

  const showToast = useCallback((msg: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4500);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, tRes, sRes, ctRes, pRes, crRes] = await Promise.all([
        fetch('/api/crm/campaigns'),
        fetch('/api/crm/whatsapp/templates'),
        fetch('/api/crm/contacts/segments'),
        fetch('/api/crm/contacts'),
        fetch('/api/properties?limit=40').catch(() => null),
        fetch('/api/crm/whatsapp/credits').catch(() => null)
      ]);

      const cData = await cRes.json().catch(() => null);
      if (cData?.success) {
        setCampaigns(cData.campaigns || []);
        setStats(cData.stats || {});
        setRecentActivity(cData.recentActivity || []);
      }
      const tData = await tRes.json().catch(() => null);
      if (tData?.success) setTemplates(tData.templates || []);
      const sData = await sRes.json().catch(() => null);
      if (sData?.success) setSegments(sData.segments || []);
      const ctData = await ctRes.json().catch(() => null);
      if (ctData?.success) setContacts(ctData.contacts || []);
      if (pRes && pRes.ok) {
        const pData = await pRes.json().catch(() => null);
        if (pData?.success) setProperties(pData.properties || []);
      }
      if (crRes && crRes.ok) {
        const crData = await crRes.json().catch(() => null);
        if (crData?.success) setMetaCredits(crData);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredCampaigns = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = campaigns.filter((c) => {
      const st = String(c.status || '').toLowerCase();
      const mode = String(c.campaign_mode || 'One-Time').toLowerCase();
      if (listTab === 'One-Time' && mode !== 'one-time') return false;
      else if (listTab === 'Ongoing' && mode !== 'ongoing') return false;
      else if (listTab === 'API' && mode !== 'api') return false;
      else if (listTab === 'Running' && st !== 'active' && st !== 'running') return false;
      else if (!['All', 'One-Time', 'Ongoing', 'API', 'Running'].includes(listTab) && st !== listTab.toLowerCase()) {
        return false;
      }

      if (q && !`${c.name} ${c.code} ${c.campaign_type}`.toLowerCase().includes(q)) return false;
      if (dateFilter && !String(c.created_at || '').startsWith(dateFilter)) return false;
      return true;
    });

    if (sortBy === 'name') list.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    else if (sortBy === 'sent') list.sort((a, b) => Number(b.sent_count || 0) - Number(a.sent_count || 0));
    else list.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

    return list;
  }, [campaigns, listTab, searchTerm, dateFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredCampaigns.length / pageSize));
  const pagedCampaigns = filteredCampaigns.slice((page - 1) * pageSize, page * pageSize);

  const handleAction = async (id: number, action: 'start' | 'pause' | 'resume' | 'cancel' | 'duplicate') => {
    const res = await fetch(`/api/crm/campaigns/${id}/${action}`, { method: 'POST' });
    const d = await res.json().catch(() => null);
    if (d?.success) {
      showToast(`Campaign ${action} succeeded`);
      await loadAll();
    } else {
      showToast(d?.error || `Failed to ${action}`, 'err');
    }
  };

  const exportCampaignsCsv = () => {
    const rows = [
      ['Code', 'Name', 'Mode', 'Type', 'Template', 'Eligible', 'Sent', 'Delivered', 'Read', 'Failed', 'Status', 'Created'],
      ...filteredCampaigns.map((c) => [
        c.code,
        c.name,
        c.campaign_mode || 'One-Time',
        c.campaign_type,
        c.template_name || '',
        c.eligible_recipients ?? 0,
        c.sent_count ?? 0,
        c.delivered_count ?? 0,
        c.read_count ?? 0,
        c.failed_count ?? 0,
        c.status,
        c.created_at
      ])
    ];
    const csv = rows.map((line) => line.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `truedeal-campaigns-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const upcomingScheduled = campaigns.filter((c) => String(c.status).toLowerCase() === 'scheduled');
  const failedCampaigns = campaigns.filter((c) => String(c.status).toLowerCase() === 'failed' || Number(c.failed_count || 0) > 0);

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-bold flex items-center justify-between ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {toast.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            {toast.msg}
          </span>
          <button type="button" onClick={() => setToast(null)} className="opacity-60 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Header + Interakt-Style Underline Navigation */}
      <div className="bg-white rounded-2xl border border-zinc-200 px-5 pt-4 pb-0 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-zinc-900 text-white flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-base sm:text-lg font-black text-zinc-950">WhatsApp Campaign Hub</h2>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Account Status: Healthy
                </span>
              </div>
              <p className="text-xs text-zinc-500">
                Meta Cloud API Broadcasts, Audiences, Templates, Automations &amp; Funnel Analytics
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setNavTab('settings')}
              title={metaCredits?.note || 'Live Meta WhatsApp Cloud API Quota & Monthly Spend'}
              className="px-3 py-1.5 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs inline-flex items-center gap-2 cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5 text-[#0F5A54]" />
              <span className="text-zinc-500 font-semibold">Meta Spend (Mo):</span>
              <strong className="text-zinc-950">
                {metaCredits?.monthSpend !== null && metaCredits?.monthSpend !== undefined
                  ? `${metaCredits.currencySymbol || '₹'}${metaCredits.monthSpend}`
                  : `${metaCredits?.monthConversations ?? 0} msgs`}
              </strong>
              <span className="text-zinc-300">|</span>
              <span className="text-zinc-500 font-semibold">Tier:</span>
              <strong className="text-[#0F5A54]">{metaCredits?.messagingLimitLabel || 'Checking...'}</strong>
            </button>
            <button
              type="button"
              onClick={loadAll}
              className="px-3 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setWizardOpen(true)}
              className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Create WhatsApp Campaign
            </button>
          </div>
        </div>

        <div className="flex items-center gap-5 overflow-x-auto border-t border-zinc-100 pt-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = navTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setNavTab(item.id)}
                className={`py-2.5 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer border-b-2 transition ${
                  active
                    ? 'border-[#0F5A54] text-[#0F5A54]'
                    : 'border-transparent text-zinc-500 hover:text-zinc-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. OVERVIEW */}
      {navTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <CampaignStatsCard label="Total Campaigns" value={stats.totalCampaigns ?? 0} />
            <CampaignStatsCard label="Active Campaigns" value={stats.activeCampaigns ?? 0} accent="emerald" />
            <CampaignStatsCard label="Scheduled" value={stats.scheduledCampaigns ?? 0} accent="amber" />
            <CampaignStatsCard label="Completed" value={stats.completedCampaigns ?? 0} accent="sky" />
            <CampaignStatsCard label="Total Contacts" value={stats.totalContacts ?? contacts.length} />
            <CampaignStatsCard label="Messages Sent" value={stats.totalSubmitted ?? 0} />
            <CampaignStatsCard label="Delivered" value={stats.totalDelivered ?? 0} accent="emerald" />
            <CampaignStatsCard label="Read" value={stats.totalRead ?? 0} accent="sky" />
            <CampaignStatsCard label="Failed" value={stats.totalFailed ?? 0} accent="rose" />
            <CampaignStatsCard label="Replies" value={stats.totalReplies ?? 0} accent="amber" />
          </div>

          <CampaignAnalyticsCharts stats={stats} campaigns={campaigns} />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
            <div className="lg:col-span-2 bg-white rounded-2xl border border-zinc-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="font-black uppercase tracking-wider text-zinc-700">Recent Campaigns</h4>
                <button type="button" onClick={() => setNavTab('campaigns')} className="text-emerald-700 font-bold hover:underline cursor-pointer">
                  View All
                </button>
              </div>
              {campaigns.length === 0 ? (
                <div className="py-8 text-center text-zinc-400">No campaigns created yet.</div>
              ) : (
                <div className="divide-y divide-zinc-100">
                  {campaigns.slice(0, 5).map((c) => (
                    <div key={c.id} onClick={() => setDetailCampaignId(c.id)} className="py-2.5 flex items-center justify-between gap-2 hover:bg-zinc-50 px-2 rounded-xl cursor-pointer">
                      <div>
                        <div className="font-bold text-zinc-900">{c.name}</div>
                        <div className="text-[11px] text-zinc-500">{c.code} • {c.sent_count ?? 0} sent • {c.delivered_count ?? 0} delivered</div>
                      </div>
                      <CampaignStatusBadge status={c.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-zinc-200 p-4 space-y-3">
              <h4 className="font-black uppercase tracking-wider text-zinc-700">Alerts & Recent Activity</h4>
              {upcomingScheduled.length > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                  <strong>{upcomingScheduled.length}</strong> upcoming scheduled campaign(s).
                </div>
              )}
              {failedCampaigns.length > 0 && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900">
                  <strong>{failedCampaigns.length}</strong> campaign(s) have failed deliveries to review.
                </div>
              )}
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {recentActivity.length === 0 ? (
                  <div className="text-zinc-400 text-center py-4">No recent activity logged.</div>
                ) : (
                  recentActivity.slice(0, 6).map((a) => (
                    <div key={a.id} className="p-2 rounded-xl bg-zinc-50 border border-zinc-100">
                      <div className="font-semibold text-zinc-800">{a.action}</div>
                      <div className="text-[10px] text-zinc-400">{a.actor} • {new Date(a.created_at).toLocaleString()}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. CAMPAIGNS MANAGEMENT */}
      {navTab === 'campaigns' && (
        <div className="space-y-3 text-xs">
          <div className="bg-white rounded-2xl border border-zinc-200 p-3 flex flex-wrap items-center gap-1.5">
            {LIST_TABS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => { setListTab(t); setPage(1); }}
                className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${listTab === t ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700'}`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-zinc-200 p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
                placeholder="Search campaign name or code..."
                className="px-3 py-2 rounded-xl border border-zinc-200 min-w-[220px]"
              />
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => { setDateFilter(e.target.value); setPage(1); }}
                className="px-3 py-2 rounded-xl border border-zinc-200"
              />
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value as any)} className="px-3 py-2 rounded-xl border border-zinc-200 bg-white">
                <option value="newest">Sort: Newest</option>
                <option value="sent">Sort: Most Sent</option>
                <option value="name">Sort: Name</option>
              </select>
            </div>
            <button type="button" onClick={exportCampaignsCsv} className="px-3.5 py-2 rounded-xl bg-zinc-900 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            {/* Interakt Underline Tabs: One Time Campaigns | Ongoing Campaigns | API Campaigns */}
            <div className="px-4 border-b border-zinc-200 flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-6">
                {[
                  { id: 'One-Time', label: 'One Time Campaigns' },
                  { id: 'Ongoing', label: 'Ongoing Campaigns' },
                  { id: 'API', label: 'API Campaigns' },
                  { id: 'All', label: 'All' }
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => { setListTab(t.id); setPage(1); }}
                    className={`py-3 text-xs font-bold border-b-2 cursor-pointer transition ${
                      listTab === t.id ? 'border-zinc-900 text-zinc-950' : 'border-transparent text-zinc-500 hover:text-zinc-800'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-600 py-2">
                <span>Account Status:</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">Healthy</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[1000px]">
                <thead className="bg-zinc-50 border-b border-zinc-200 text-[10px] uppercase text-zinc-500">
                  <tr>
                    <th className="px-4 py-3">Campaign Name</th>
                    <th className="px-4 py-3">Channel</th>
                    <th className="px-4 py-3">Created By</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Attempted</th>
                    <th className="px-4 py-3">Sent</th>
                    <th className="px-4 py-3">Delivered</th>
                    <th className="px-4 py-3">Read</th>
                    <th className="px-4 py-3">Replied</th>
                    <th className="px-4 py-3">Set Live</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {pagedCampaigns.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="px-4 py-12 text-center text-zinc-400">
                        No campaigns match your filters.
                      </td>
                    </tr>
                  ) : (
                    pagedCampaigns.map((c) => {
                      const sent = Number(c.sent_count || 0);
                      const deliv = Number(c.delivered_count || 0);
                      const read = Number(c.read_count || 0);
                      const rep = Number(c.replied_count || 0);
                      const delivPct = sent > 0 ? `${Math.round((deliv / sent) * 100)}%` : '0%';
                      const readPct = deliv > 0 ? `${Math.round((read / deliv) * 100)}%` : '0%';
                      const repPct = sent > 0 ? `${Math.round((rep / sent) * 100)}%` : '0%';
                      return (
                        <tr key={c.id} className="hover:bg-zinc-50/70">
                          <td className="px-4 py-3">
                            <button type="button" onClick={() => setDetailCampaignId(c.id)} className="font-bold text-zinc-950 hover:text-emerald-700 text-left cursor-pointer">
                              {c.name}
                            </button>
                            <div className="text-[10px] font-mono text-zinc-400">{c.code}</div>
                          </td>
                          <td className="px-4 py-3 font-medium text-zinc-700">WhatsApp</td>
                          <td className="px-4 py-3 text-zinc-600">{c.created_by || 'CRM Admin'}</td>
                          <td className="px-4 py-3 text-zinc-600">{c.campaign_type}</td>
                          <td className="px-4 py-3"><CampaignStatusBadge status={c.status} /></td>
                          <td className="px-4 py-3 font-semibold tabular-nums">{c.eligible_recipients ?? 0}</td>
                          <td className="px-4 py-3 font-semibold tabular-nums">{sent}</td>
                          <td className="px-4 py-3 font-semibold text-emerald-700 tabular-nums">{delivPct}</td>
                          <td className="px-4 py-3 font-semibold text-sky-700 tabular-nums">{readPct}</td>
                          <td className="px-4 py-3 font-semibold text-amber-700 tabular-nums">{repPct}</td>
                          <td className="px-4 py-3 text-[11px] text-zinc-500">
                            {c.started_at ? new Date(c.started_at).toLocaleDateString() : c.scheduled_at ? new Date(c.scheduled_at).toLocaleDateString() : new Date(c.created_at).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                            <button type="button" onClick={() => setDetailCampaignId(c.id)} className="p-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 cursor-pointer" title="View Details">
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" onClick={() => handleAction(c.id, 'duplicate')} className="p-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 cursor-pointer" title="Duplicate">
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            {c.status === 'Draft' && (
                              <button type="button" onClick={() => handleAction(c.id, 'start')} className="p-1.5 rounded-lg bg-emerald-100 text-emerald-800 cursor-pointer" title="Launch">
                                <Play className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {c.status === 'Active' && (
                              <button type="button" onClick={() => handleAction(c.id, 'pause')} className="p-1.5 rounded-lg bg-amber-100 text-amber-800 cursor-pointer" title="Pause">
                                <Pause className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {c.status === 'Paused' && (
                              <button type="button" onClick={() => handleAction(c.id, 'resume')} className="p-1.5 rounded-lg bg-emerald-100 text-emerald-800 cursor-pointer" title="Resume">
                                <Play className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {['Active', 'Paused', 'Scheduled'].includes(c.status) && (
                              <button type="button" onClick={() => handleAction(c.id, 'cancel')} className="p-1.5 rounded-lg bg-rose-100 text-rose-800 cursor-pointer" title="Cancel">
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Showing page {page} of {totalPages} ({filteredCampaigns.length} campaigns)</span>
            <div className="flex gap-1.5">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1.5 rounded-xl bg-white border border-zinc-200 disabled:opacity-40 cursor-pointer">
                Previous
              </button>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1.5 rounded-xl bg-white border border-zinc-200 disabled:opacity-40 cursor-pointer">
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. CONTACTS */}
      {navTab === 'contacts' && <CrmContactsTab onRefresh={loadAll} />}

      {/* 4. AUDIENCES */}
      {navTab === 'audiences' && <AudiencesSection segments={segments} onRefreshAll={loadAll} onToast={showToast} />}

      {/* 5. TEMPLATES */}
      {navTab === 'templates' && (
        <TemplatesSection
          templates={templates}
          onRefreshAll={loadAll}
          onToast={showToast}
          initialCreateMode={openCreateTemplate}
          onConsumeInitialCreate={() => setOpenCreateTemplate(false)}
        />
      )}

      {/* 6. REPORTS */}
      {navTab === 'reports' && <ReportsSection campaigns={campaigns} />}

      {/* 7. AUTOMATIONS */}
      {navTab === 'automations' && <AutomationsSection templates={templates} onToast={showToast} />}

      {/* 8. SETTINGS */}
      {navTab === 'settings' && <SettingsSection onToast={showToast} />}

      <CampaignWizardModal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        templates={templates}
        segments={segments}
        properties={properties}
        contacts={contacts}
        onRefreshAll={loadAll}
        onToast={showToast}
        onNavigateToCreateTemplate={() => {
          setWizardOpen(false);
          setOpenCreateTemplate(true);
          setNavTab('templates');
        }}
      />

      <CampaignDetailModal
        campaignId={detailCampaignId}
        onClose={() => setDetailCampaignId(null)}
        onRefreshAll={loadAll}
        onToast={showToast}
      />
    </div>
  );
}
