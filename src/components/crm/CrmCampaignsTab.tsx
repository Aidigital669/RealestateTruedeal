'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Megaphone,
  Plus,
  Play,
  Pause,
  XCircle,
  RotateCw,
  BarChart3,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Users,
  FileText,
  SlidersHorizontal,
  Calendar,
  Eye,
  ShieldCheck,
  Building2,
  ChevronRight,
  ChevronLeft,
  X
} from 'lucide-react';

const CAMPAIGN_TYPES = [
  'New Project Launch',
  'Property Promotion',
  'Residential Property Campaign',
  'Commercial Property Campaign',
  'Location-Based Campaign',
  'Open House Invitation',
  'Site Visit Invitation',
  'Follow-up Campaign',
  'Lead Re-engagement',
  'General Marketing'
];

export function CrmCampaignsTab() {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({});
  const [templates, setTemplates] = useState<any[]>([]);
  const [segments, setSegments] = useState<any[]>([]);
  const [properties, setProperties] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');

  // Wizard Modal State (Steps 1..6 + Step 7 Start)
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  // Step 1
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [campaignType, setCampaignType] = useState('Property Promotion');
  const [sendingAccount, setSendingAccount] = useState('+91 93730 20701');
  const [createdBy, setCreatedBy] = useState('CRM Admin');

  // Step 2 Audience Filters
  const [audienceMode, setAudienceMode] = useState<'filters' | 'contacts' | 'segment'>('filters');
  const [availableContacts, setAvailableContacts] = useState<any[]>([]);
  const [selectedContactIds, setSelectedContactIds] = useState<number[]>([]);
  const [excludedContactIds, setExcludedContactIds] = useState<number[]>([]);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string>('');
  const [logic, setLogic] = useState<'AND' | 'OR'>('AND');
  const [allEligible, setAllEligible] = useState(false);
  const [fLocation, setFLocation] = useState('');
  const [fCity, setFCity] = useState('');
  const [fLocality, setFLocality] = useState('');
  const [fProjectInterest, setFProjectInterest] = useState('');
  const [fTags, setFTags] = useState('');
  const [fPropertyType, setFPropertyType] = useState('');
  const [fLeadStatus, setFLeadStatus] = useState('');
  const [fLeadSource, setFLeadSource] = useState('');
  const [fAssignedEmployee, setFAssignedEmployee] = useState('');
  const [fBudgetMin, setFBudgetMin] = useState('');
  const [fBudgetMax, setFBudgetMax] = useState('');
  const [fSiteVisitStatus, setFSiteVisitStatus] = useState('');
  const [audienceEval, setAudienceEval] = useState<any>(null);
  const [evaluatingAudience, setEvaluatingAudience] = useState(false);
  const [saveSegmentName, setSaveSegmentName] = useState('');

  // Step 3 Template & Meta Sync
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [syncingMeta, setSyncingMeta] = useState(false);
  const [metaNotice, setMetaNotice] = useState<string | null>(null);
  const [newTplName, setNewTplName] = useState('');
  const [newTplCategory, setNewTplCategory] = useState<'MARKETING' | 'UTILITY' | 'AUTHENTICATION'>('MARKETING');
  const [newTplLanguage, setNewTplLanguage] = useState('en_US');
  const [newTplHeaderType, setNewTplHeaderType] = useState<'NONE' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT'>('NONE');
  const [newTplHeaderText, setNewTplHeaderText] = useState('');
  const [newTplBody, setNewTplBody] = useState(
    'Hello {{1}},\n\nWe have a new property opportunity in {{2}}.\n\nProperty: {{3}}\nConfiguration: {{4}}\nStarting Price: {{5}}\n\nWould you like to receive the property details or schedule a site visit?'
  );
  const [newTplFooter, setNewTplFooter] = useState('TrueDeal Realty Advisory • Reply STOP to opt out');
  const [newTplButtonsText, setNewTplButtonsText] = useState('View Property, Schedule Site Visit, Talk to Sales Team');
  const [creatingTpl, setCreatingTpl] = useState(false);

  // Step 4 Personalization, Media & Property Inventory Link
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('');
  const [campaignMediaType, setCampaignMediaType] = useState<'' | 'IMAGE' | 'VIDEO' | 'DOCUMENT'>('');
  const [campaignMediaUrl, setCampaignMediaUrl] = useState<string>('');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [varMapping, setVarMapping] = useState<Record<string, string>>({
    '1': 'customer_name',
    '2': 'location',
    '3': 'project_name',
    '4': 'property_type',
    '5': 'property_price',
    '6': 'property_url',
    '7': 'assigned_employee'
  });

  // Step 5 Scheduling
  const [scheduleMode, setScheduleMode] = useState<'now' | 'schedule'>('now');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('10:30');
  const [windowStart, setWindowStart] = useState('09:00');
  const [windowEnd, setWindowEnd] = useState('20:00');

  // Step 6 Confirmation
  const [adminConfirmed, setAdminConfirmed] = useState(false);

  // Report Modal
  const [reportData, setReportData] = useState<any>(null);
  const [reportRecipients, setReportRecipients] = useState<any[]>([]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (searchTerm) qs.set('search', searchTerm);
      if (statusFilter !== 'All') qs.set('status', statusFilter);
      if (typeFilter !== 'All') qs.set('type', typeFilter);

      const [cRes, tRes, sRes, pRes] = await Promise.all([
        fetch(`/api/crm/campaigns?${qs.toString()}`, { cache: 'no-store' }),
        fetch('/api/crm/whatsapp/templates', { cache: 'no-store' }),
        fetch('/api/crm/contacts/segments', { cache: 'no-store' }),
        fetch('/api/properties/export?status=Published&limit=60', { cache: 'no-store' }).catch(() => null)
      ]);

      const cData = await cRes.json();
      if (cData.success) {
        setCampaigns(cData.campaigns || []);
        setStats(cData.stats || {});
      }

      const tData = await tRes.json();
      if (tData.success) {
        setTemplates(tData.templates || []);
        if (!selectedTemplateId && tData.templates?.[0]?.id) {
          setSelectedTemplateId(String(tData.templates[0].id));
        }
      }

      const sData = await sRes.json();
      if (sData.success) setSegments(sData.segments || []);

      const ctRes = await fetch('/api/crm/contacts?consent=consented').catch(() => null);
      if (ctRes && ctRes.ok) {
        const ctData = await ctRes.json().catch(() => null);
        if (ctData?.success) setAvailableContacts(ctData.contacts || []);
      }

      if (pRes && pRes.ok) {
        const pData = await pRes.json().catch(() => null);
        if (pData?.success) setProperties(pData.properties || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [statusFilter, typeFilter]);

  const currentAudienceFilters = useMemo(() => {
    const segObj = audienceMode === 'segment' ? segments.find((s) => String(s.id) === selectedSegmentId) : null;
    if (segObj?.filters) {
      return {
        ...(typeof segObj.filters === 'string' ? JSON.parse(segObj.filters) : segObj.filters),
        excludedContactIds,
        excludeInvalid: true,
        excludeDuplicates: true,
        excludeOptedOut: true,
        excludeNoConsent: true,
        excludeSuppressed: true
      };
    }
    return {
      allEligible: audienceMode === 'filters' ? allEligible : false,
      logic,
      selectedContactIds: audienceMode === 'contacts' ? selectedContactIds : undefined,
      excludedContactIds,
      location: fLocation || undefined,
      city: fCity || undefined,
      locality: fLocality || undefined,
      projectInterest: fProjectInterest || undefined,
      tags: fTags ? fTags.split(',').map((t) => t.trim()).filter(Boolean) : undefined,
      propertyType: fPropertyType || undefined,
      leadStatus: fLeadStatus || undefined,
      leadSource: fLeadSource || undefined,
      assignedEmployee: fAssignedEmployee || undefined,
      budgetMin: fBudgetMin || undefined,
      budgetMax: fBudgetMax || undefined,
      siteVisitStatus: fSiteVisitStatus || undefined,
      excludeInvalid: true,
      excludeDuplicates: true,
      excludeOptedOut: true,
      excludeNoConsent: true,
      excludeSuppressed: true
    };
  }, [
    audienceMode,
    segments,
    selectedSegmentId,
    selectedContactIds,
    excludedContactIds,
    allEligible,
    logic,
    fLocation,
    fCity,
    fLocality,
    fProjectInterest,
    fTags,
    fPropertyType,
    fLeadStatus,
    fLeadSource,
    fAssignedEmployee,
    fBudgetMin,
    fBudgetMax,
    fSiteVisitStatus
  ]);

  const handleEvaluateAudience = async (saveSegment = false) => {
    setEvaluatingAudience(true);
    try {
      const res = await fetch('/api/crm/contacts/segments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filters: currentAudienceFilters,
          saveSegment,
          segmentName: saveSegment ? saveSegmentName : undefined
        })
      });
      const data = await res.json();
      if (data.success) {
        setAudienceEval(data);
        if (saveSegment) {
          setSaveSegmentName('');
          loadAll();
        }
      }
    } finally {
      setEvaluatingAudience(false);
    }
  };

  const handleSyncFromMeta = async () => {
    setSyncingMeta(true);
    setMetaNotice(null);
    try {
      const res = await fetch('/api/crm/whatsapp/templates/sync', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setMetaNotice(`Synced ${data.syncedCount} templates from Meta (${data.createdCount} new, ${data.updatedCount} updated).`);
        await loadAll();
      } else {
        setMetaNotice(data.error || 'Meta sync failed — check META_ACCESS_TOKEN and META_WABA_ID.');
      }
    } catch {
      setMetaNotice('Network error while syncing from Meta.');
    } finally {
      setSyncingMeta(false);
    }
  };

  const handleCreateTemplate = async (submitToMeta = false) => {
    if (!newTplName.trim() || !newTplBody.trim()) return;
    setCreatingTpl(true);
    setMetaNotice(null);
    try {
      const buttons = newTplButtonsText
        .split(',')
        .map((b) => b.trim())
        .filter(Boolean)
        .map((text) => ({ type: 'QUICK_REPLY', text }));
      const res = await fetch('/api/crm/whatsapp/templates/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newTplName.trim().toLowerCase().replace(/\s+/g, '_'),
          category: newTplCategory,
          language: newTplLanguage,
          headerType: newTplHeaderType,
          headerText: newTplHeaderType === 'TEXT' ? newTplHeaderText : undefined,
          bodyText: newTplBody.trim(),
          footerText: newTplFooter.trim() || undefined,
          buttons,
          submitToMeta
        })
      });
      const data = await res.json();
      if (data.success && data.template) {
        setNewTplName('');
        setMetaNotice(
          submitToMeta
            ? `Template submitted to Meta (status: ${data.template.status}).`
            : `Template saved as DRAFT (status: ${data.template.status}).`
        );
        await loadAll();
        setSelectedTemplateId(String(data.template.id));
      } else {
        setMetaNotice(data.error || 'Failed to create template');
      }
    } finally {
      setCreatingTpl(false);
    }
  };

  const selectedTemplate = useMemo(
    () => templates.find((t) => String(t.id) === String(selectedTemplateId)) || null,
    [templates, selectedTemplateId]
  );

  const selectedProperty = useMemo(
    () => properties.find((p) => String(p.id) === String(selectedPropertyId)) || null,
    [properties, selectedPropertyId]
  );

  const renderPreviewMessage = (sampleContact: any) => {
    const body = selectedTemplate?.body_text || newTplBody;
    const vals: Record<string, string> = {
      '1': sampleContact?.name || 'Rahul Mehta',
      '2': selectedProperty?.locality || sampleContact?.location || 'Baner, Pune',
      '3': selectedProperty?.title || sampleContact?.propertyInterest || 'Grade-A Commercial Tower',
      '4': selectedProperty?.configuration || sampleContact?.bhk || '3 BHK / Office',
      '5': selectedProperty?.priceFormatted || sampleContact?.budget || '₹1.50 Cr',
      '6': selectedProperty ? `https://realestate.truedeal.in/properties/${selectedProperty.slug || selectedProperty.id}` : 'https://realestate.truedeal.in',
      '7': sampleContact?.assignedTo || 'Jennifer Desai'
    };
    return body.replace(/\{\{(\d+)\}\}/g, (_m: string, num: string) => vals[num] || `{{${num}}}`);
  };

  const handleCampaignMediaUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingMedia(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('propertyId', 'campaign-media');
      const res = await fetch('/api/admin/upload-image', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success && data.url) {
        const absUrl = data.url.startsWith('/') ? `https://realestate.truedeal.in${data.url}` : data.url;
        setCampaignMediaUrl(absUrl);
        if (file.type.startsWith('video/')) setCampaignMediaType('VIDEO');
        else if (file.type.startsWith('image/')) setCampaignMediaType('IMAGE');
        else setCampaignMediaType('DOCUMENT');
      } else {
        alert(data.error || 'Media upload failed');
      }
    } catch {
      alert('Network error while uploading media');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleLaunchCampaign = async () => {
    if (!adminConfirmed || !name.trim()) return;
    setSubmitting(true);
    try {
      const scheduledAt =
        scheduleMode === 'schedule' && scheduledDate
          ? new Date(`${scheduledDate}T${scheduledTime || '10:30'}:00+05:30`).toISOString()
          : null;

      const createRes = await fetch('/api/crm/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description,
          campaignType,
          sendingAccount,
          createdBy,
          templateId: selectedTemplateId ? Number(selectedTemplateId) : null,
          templateName: selectedTemplate?.name || null,
          audienceFilters: currentAudienceFilters,
          variableMapping: varMapping,
          propertyId: selectedPropertyId ? Number(selectedPropertyId) : null,
          mediaType: campaignMediaType || null,
          mediaUrl: campaignMediaUrl.trim() || null,
          scheduleMode,
          scheduledAt,
          timezone: 'Asia/Kolkata',
          dailyWindowStart: windowStart,
          dailyWindowEnd: windowEnd
        })
      });
      const createJson = await createRes.json();
      if (!createRes.ok || !createJson.success) {
        throw new Error(createJson.error || 'Failed to create campaign');
      }

      // Queue recipient jobs (WF-19 orchestrator)
      const startRes = await fetch(`/api/crm/campaigns/${createJson.campaign.id}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const startJson = await startRes.json();
      if (!startRes.ok || !startJson.success) {
        throw new Error(startJson.error || 'Campaign created but failed to start queue');
      }

      setWizardOpen(false);
      setWizardStep(1);
      setName('');
      setAdminConfirmed(false);
      await loadAll();
    } catch (err: any) {
      alert(err?.message || 'Campaign creation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCampaignAction = async (campId: number, action: 'pause' | 'resume' | 'cancel') => {
    await fetch(`/api/crm/campaigns/${campId}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    loadAll();
  };

  const handleRetryFailed = async (campId: number) => {
    const res = await fetch(`/api/crm/campaigns/${campId}/recipients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    const data = await res.json();
    if (data.success) alert(`Re-queued ${data.retriedCount} eligible failed jobs.`);
    loadAll();
  };

  const openReport = async (campId: number) => {
    const [rRes, recRes] = await Promise.all([
      fetch(`/api/crm/campaigns/${campId}/report`, { cache: 'no-store' }),
      fetch(`/api/crm/campaigns/${campId}/recipients`, { cache: 'no-store' })
    ]);
    const rJson = await rRes.json();
    const recJson = await recRes.json();
    if (rJson.success) setReportData(rJson);
    if (recJson.success) setReportRecipients(recJson.recipients || []);
  };

  const exportReportCsv = () => {
    if (!reportData?.campaign) return;
    const headers = ['Contact Name', 'WhatsApp Number', 'Status', 'Exclusion Reason', 'Replied', 'Error'];
    const rows = reportRecipients.map((r) => [
      r.contact_name || '',
      r.whatsapp_number || '',
      r.status || '',
      r.exclusion_reason || '',
      r.replied ? 'Yes' : 'No',
      r.error_details || r.job_error || ''
    ]);
    const csv = [headers, ...rows].map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportData.campaign.code || 'campaign'}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center border border-emerald-200">
            <Megaphone className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-black text-zinc-950">WhatsApp Campaign Manager</h2>
            <p className="text-xs text-zinc-500">
              Interakt-style broadcasting, AND/OR audience segmentation, Meta templates, batch queue &amp; conversion funnel.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setWizardOpen(true);
              setWizardStep(1);
              handleEvaluateAudience(false);
            }}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Create Campaign</span>
          </button>
        </div>
      </div>

      {/* Campaign KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: 'Total Campaigns', val: stats.totalCampaigns ?? 0 },
          { label: 'Active / Scheduled', val: `${stats.activeCampaigns ?? 0} / ${stats.scheduledCampaigns ?? 0}` },
          { label: 'Completed / Paused', val: `${stats.completedCampaigns ?? 0} / ${stats.pausedCampaigns ?? 0}` },
          { label: 'Eligible Recipients', val: stats.totalEligibleRecipients ?? 0 },
          { label: 'Submitted / Sent', val: stats.totalSubmitted ?? 0 },
          { label: 'Delivered / Read', val: `${stats.totalDelivered ?? 0} / ${stats.totalRead ?? 0}` },
          { label: 'Failed Messages', val: stats.totalFailed ?? 0 },
          { label: 'Customer Replies', val: stats.totalReplies ?? 0 },
          { label: 'Leads / Site Visits', val: `${stats.totalLeadsGenerated ?? 0} / ${stats.totalSiteVisitsGenerated ?? 0}` },
          { label: 'Deals Converted', val: stats.totalDealsConverted ?? 0 }
        ].map((k) => (
          <div key={k.label} className="bg-white p-3.5 rounded-2xl border border-zinc-200 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block">{k.label}</span>
            <span className="text-base font-black text-zinc-950 mt-1 block">{k.val}</span>
          </div>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-zinc-200 flex flex-wrap items-center gap-2.5">
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search campaign name or ID..."
          className="px-3 py-2 rounded-xl border border-zinc-200 text-xs min-w-[220px]"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-zinc-200 text-xs"
        >
          {['All', 'Draft', 'Scheduled', 'Active', 'Paused', 'Completed', 'Cancelled', 'Failed'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-zinc-200 text-xs"
        >
          <option value="All">All Campaign Types</option>
          {CAMPAIGN_TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={loadAll}
          className="px-3 py-2 rounded-xl bg-zinc-900 text-white text-xs font-bold cursor-pointer"
        >
          Apply
        </button>
      </div>

      {/* Campaign Listing Table */}
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-xs overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[980px]">
          <thead className="bg-zinc-50 border-b border-zinc-200 text-[10px] uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-4 py-3">Campaign</th>
              <th className="px-4 py-3">Type / Template</th>
              <th className="px-4 py-3">Recipients</th>
              <th className="px-4 py-3">Sent / Deliv / Read / Fail</th>
              <th className="px-4 py-3">Replies</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Controls</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {campaigns.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-zinc-400">
                  No WhatsApp campaigns created yet. Click <strong>Create Campaign</strong> to launch one.
                </td>
              </tr>
            ) : (
              campaigns.map((c) => (
                <tr key={c.id} className="hover:bg-zinc-50/70">
                  <td className="px-4 py-3">
                    <div className="font-bold text-zinc-950">{c.name}</div>
                    <div className="text-[10px] font-mono text-zinc-400">{c.code}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-zinc-800">{c.campaign_type}</div>
                    <div className="text-[11px] text-zinc-500">{c.template_display_name || c.template_name || '—'}</div>
                  </td>
                  <td className="px-4 py-3 font-semibold">
                    {c.eligible_recipients ?? 0} / {c.total_recipients ?? 0}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px]">
                    {c.sent_count} / {c.delivered_count} / {c.read_count} / <span className="text-rose-600">{c.failed_count}</span>
                  </td>
                  <td className="px-4 py-3 font-bold text-emerald-700">{c.replied_count ?? 0}</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 text-zinc-800">
                      {c.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                    {c.status === 'Active' && (
                      <button
                        type="button"
                        onClick={() => handleCampaignAction(c.id, 'pause')}
                        className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold cursor-pointer"
                        title="Pause"
                      >
                        <Pause className="w-3 h-3 inline mr-0.5" />Pause
                      </button>
                    )}
                    {c.status === 'Paused' && (
                      <button
                        type="button"
                        onClick={() => handleCampaignAction(c.id, 'resume')}
                        className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold cursor-pointer"
                      >
                        <Play className="w-3 h-3 inline mr-0.5" />Resume
                      </button>
                    )}
                    {['Active', 'Paused', 'Scheduled'].includes(c.status) && (
                      <button
                        type="button"
                        onClick={() => handleCampaignAction(c.id, 'cancel')}
                        className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                      >
                        <XCircle className="w-3 h-3 inline mr-0.5" />Cancel
                      </button>
                    )}
                    {Number(c.failed_count) > 0 && (
                      <button
                        type="button"
                        onClick={() => handleRetryFailed(c.id)}
                        className="px-2 py-1 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 text-[11px] font-bold cursor-pointer"
                      >
                        <RotateCw className="w-3 h-3 inline mr-0.5" />Retry
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openReport(c.id)}
                      className="px-2.5 py-1 rounded-lg bg-zinc-900 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <BarChart3 className="w-3 h-3 inline mr-1" />Report
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* 7-STEP CAMPAIGN CREATION WIZARD MODAL */}
      {wizardOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-3xl border border-zinc-200 w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between bg-zinc-50">
              <div>
                <h3 className="text-base font-black text-zinc-950">Create WhatsApp Campaign &mdash; Step {wizardStep} of 6</h3>
                <p className="text-[11px] text-zinc-500">
                  {wizardStep === 1 && 'Basic Details'}
                  {wizardStep === 2 && 'Select Audience & Compliance Exclusions'}
                  {wizardStep === 3 && 'Approved WhatsApp Message Template'}
                  {wizardStep === 4 && 'Property Link & Variable Personalization'}
                  {wizardStep === 5 && 'Scheduling (Asia/Kolkata) & Daily Window'}
                  {wizardStep === 6 && 'Final Review & Launch'}
                </p>
              </div>
              <button type="button" onClick={() => setWizardOpen(false)} className="p-2 rounded-xl hover:bg-zinc-200 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 flex-1 text-xs">
              {wizardStep === 1 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="font-bold text-zinc-700 block mb-1">Campaign Name *</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Baner Luxury Launch Q4"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-zinc-700 block mb-1">Campaign Type</label>
                    <select
                      value={campaignType}
                      onChange={(e) => setCampaignType(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200"
                    >
                      {CAMPAIGN_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-zinc-700 block mb-1">WhatsApp Sending Account</label>
                    <input
                      type="text"
                      value={sendingAccount}
                      onChange={(e) => setSendingAccount(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-zinc-700 block mb-1">Created By</label>
                    <input
                      type="text"
                      value={createdBy}
                      onChange={(e) => setCreatedBy(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-bold text-zinc-700 block mb-1">Campaign Description</label>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Internal objective and target notes..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200"
                    />
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="space-y-4">
                  {/* Audience Selection Mode */}
                  <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 pb-3">
                    <button
                      type="button"
                      onClick={() => setAudienceMode('filters')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                        audienceMode === 'filters' ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700'
                      }`}
                    >
                      Filter Criteria
                    </button>
                    <button
                      type="button"
                      onClick={() => setAudienceMode('contacts')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                        audienceMode === 'contacts' ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700'
                      }`}
                    >
                      Select Contacts ({selectedContactIds.length} selected)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAudienceMode('segment')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                        audienceMode === 'segment' ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700'
                      }`}
                    >
                      Saved Segments ({segments.length})
                    </button>
                  </div>

                  {audienceMode === 'filters' && (
                    <>
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <label className="inline-flex items-center gap-2 font-bold">
                          <input type="checkbox" checked={allEligible} onChange={(e) => setAllEligible(e.target.checked)} />
                          <span>All eligible consenting contacts</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-zinc-500">Condition Logic:</span>
                          {(['AND', 'OR'] as const).map((l) => (
                            <button
                              key={l}
                              type="button"
                              onClick={() => setLogic(l)}
                              className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${logic === l ? 'bg-zinc-900 text-white' : 'bg-zinc-100'}`}
                            >
                              {l}
                            </button>
                          ))}
                        </div>
                      </div>

                      {!allEligible && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <input type="text" placeholder="City (e.g. Pune, Mumbai)" value={fCity} onChange={(e) => setFCity(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                          <input type="text" placeholder="Locality (e.g. Baner, Wakad)" value={fLocality} onChange={(e) => setFLocality(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                          <input type="text" placeholder="Property Type (e.g. Commercial, 3 BHK)" value={fPropertyType} onChange={(e) => setFPropertyType(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                          <input type="text" placeholder="Project Interest" value={fProjectInterest} onChange={(e) => setFProjectInterest(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                          <input type="text" placeholder="Lead Status (e.g. Interested, New)" value={fLeadStatus} onChange={(e) => setFLeadStatus(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                          <input type="text" placeholder="Lead Source (e.g. Website, WhatsApp)" value={fLeadSource} onChange={(e) => setFLeadSource(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                          <input type="text" placeholder="Assigned Employee" value={fAssignedEmployee} onChange={(e) => setFAssignedEmployee(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                          <input type="text" placeholder="Tags (comma separated)" value={fTags} onChange={(e) => setFTags(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                          <select value={fSiteVisitStatus} onChange={(e) => setFSiteVisitStatus(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200">
                            <option value="">Any Site Visit Status</option>
                            <option value="not_scheduled">Site Visit Not Scheduled</option>
                            <option value="scheduled">Site Visit Scheduled</option>
                          </select>
                          <input type="number" placeholder="Budget Min (INR)" value={fBudgetMin} onChange={(e) => setFBudgetMin(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                          <input type="number" placeholder="Budget Max (INR)" value={fBudgetMax} onChange={(e) => setFBudgetMax(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                        </div>
                      )}
                    </>
                  )}

                  {audienceMode === 'contacts' && (
                    <div className="space-y-2">
                      <div className="text-xs text-zinc-500">
                        Select single or multiple consenting contacts from your WhatsApp Contacts directory:
                      </div>
                      <div className="max-h-48 overflow-y-auto border border-zinc-200 rounded-xl divide-y divide-zinc-100">
                        {availableContacts.length === 0 ? (
                          <div className="p-4 text-center text-xs text-zinc-400">
                            No consenting contacts found. Add or import contacts in the Contacts tab.
                          </div>
                        ) : (
                          availableContacts.map((ct) => {
                            const checked = selectedContactIds.includes(ct.id);
                            return (
                              <label key={ct.id} className="flex items-center justify-between px-3 py-2 hover:bg-zinc-50 cursor-pointer text-xs">
                                <span className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      setSelectedContactIds((prev) =>
                                        e.target.checked ? [...prev, ct.id] : prev.filter((id) => id !== ct.id)
                                      );
                                    }}
                                  />
                                  <span className="font-semibold text-zinc-900">{ct.full_name}</span>
                                  <span className="text-zinc-500">({ct.whatsapp_number})</span>
                                </span>
                                <span className="text-zinc-400">
                                  {[ct.locality, ct.city].filter(Boolean).join(', ')} • {ct.property_type || 'Any'}
                                </span>
                              </label>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}

                  {audienceMode === 'segment' && (
                    <div>
                      <label className="font-bold text-zinc-700 block mb-1">Choose Saved Audience Segment</label>
                      <select
                        value={selectedSegmentId}
                        onChange={(e) => setSelectedSegmentId(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200"
                      >
                        <option value="">-- Select a Saved Segment --</option>
                        {segments.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.estimated_count ?? 0} contacts)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleEvaluateAudience(false)}
                      className="px-4 py-2 rounded-xl bg-zinc-900 text-white font-bold cursor-pointer"
                    >
                      {evaluatingAudience ? 'Calculating...' : 'Calculate Eligible Audience'}
                    </button>
                    <input
                      type="text"
                      placeholder="Segment name to save..."
                      value={saveSegmentName}
                      onChange={(e) => setSaveSegmentName(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-zinc-200"
                    />
                    <button
                      type="button"
                      disabled={!saveSegmentName.trim()}
                      onClick={() => handleEvaluateAudience(true)}
                      className="px-3 py-2 rounded-xl bg-amber-400 text-zinc-950 font-bold cursor-pointer disabled:opacity-50"
                    >
                      Save Segment
                    </button>
                  </div>

                  {audienceEval && (
                    <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-2">
                      <div className="flex items-center gap-4 font-bold">
                        <span>Matched: <strong>{audienceEval.totalMatched}</strong></span>
                        <span className="text-emerald-700">Eligible: <strong>{audienceEval.eligibleCount}</strong></span>
                        <span className="text-rose-600">Excluded (Invalid/Dup/Opt-out/Suppressed): <strong>{audienceEval.excludedCount}</strong></span>
                      </div>
                      <div className="max-h-36 overflow-y-auto text-[11px] divide-y divide-zinc-200 bg-white rounded-xl border border-zinc-200">
                        {(audienceEval.previewEligible || []).slice(0, 15).map((c: any) => (
                          <div key={c.contactId || c.leadId || c.normalizedPhone} className="px-3 py-1.5 flex items-center justify-between gap-2">
                            <span className="font-semibold">{c.name} ({c.phone})</span>
                            <div className="flex items-center gap-3">
                              <span className="text-zinc-500">{c.location} &bull; {c.bhk}</span>
                              {c.contactId && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExcludedContactIds((prev) => [...prev, c.contactId]);
                                  }}
                                  className="text-rose-600 hover:underline font-semibold"
                                >
                                  Exclude
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {wizardStep === 3 && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-zinc-900">WhatsApp Templates (Meta Cloud API)</div>
                    <button
                      type="button"
                      disabled={syncingMeta}
                      onClick={handleSyncFromMeta}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingMeta ? 'animate-spin' : ''}`} />
                      {syncingMeta ? 'Syncing from Meta...' : 'Sync from Meta'}
                    </button>
                  </div>

                  {metaNotice && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
                      {metaNotice}
                    </div>
                  )}

                  <div>
                    <label className="font-bold text-zinc-700 block mb-1">Select Template (Only APPROVED templates can launch campaigns)</label>
                    <select
                      value={selectedTemplateId}
                      onChange={(e) => setSelectedTemplateId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200"
                    >
                      <option value="">-- Choose Template --</option>
                      {templates.map((t) => {
                        const st = String(t.status || 'DRAFT').toUpperCase();
                        return (
                          <option key={t.id} value={t.id} disabled={st !== 'APPROVED'}>
                            [{st}] {t.name} ({t.category} • {t.language})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {/* Template Status List */}
                  <div className="max-h-36 overflow-y-auto border border-zinc-200 rounded-xl divide-y divide-zinc-100 text-xs">
                    {templates.map((t) => {
                      const st = String(t.status || 'DRAFT').toUpperCase();
                      const badge =
                        st === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-700'
                          : st === 'PENDING'
                            ? 'bg-amber-100 text-amber-700'
                            : st === 'REJECTED' || st === 'DISABLED'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-zinc-100 text-zinc-700';
                      return (
                        <div key={t.id} className="px-3 py-2 flex items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-zinc-900">{t.name}</span>
                            <span className="text-zinc-400 ml-2">{t.category} • {t.language}</span>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badge}`}>{st}</span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3">
                    <div className="font-bold text-zinc-900">Create New Template & Submit to Meta</div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        placeholder="template_name (lowercase)"
                        value={newTplName}
                        onChange={(e) => setNewTplName(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-zinc-200 bg-white"
                      />
                      <select
                        value={newTplCategory}
                        onChange={(e) => setNewTplCategory(e.target.value as any)}
                        className="px-3 py-2 rounded-xl border border-zinc-200 bg-white"
                      >
                        <option value="MARKETING">MARKETING</option>
                        <option value="UTILITY">UTILITY</option>
                        <option value="AUTHENTICATION">AUTHENTICATION</option>
                      </select>
                      <select
                        value={newTplLanguage}
                        onChange={(e) => setNewTplLanguage(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-zinc-200 bg-white"
                      >
                        <option value="en_US">English (en_US)</option>
                        <option value="en">English (en)</option>
                        <option value="hi">Hindi (hi)</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <select
                        value={newTplHeaderType}
                        onChange={(e) => setNewTplHeaderType(e.target.value as any)}
                        className="px-3 py-2 rounded-xl border border-zinc-200 bg-white"
                      >
                        <option value="NONE">No Header</option>
                        <option value="TEXT">Text Header</option>
                        <option value="IMAGE">Photo Header (IMAGE)</option>
                        <option value="VIDEO">Video Header (VIDEO)</option>
                        <option value="DOCUMENT">Document Header (PDF)</option>
                      </select>
                      {newTplHeaderType === 'TEXT' && (
                        <input
                          type="text"
                          placeholder="Header text..."
                          value={newTplHeaderText}
                          onChange={(e) => setNewTplHeaderText(e.target.value)}
                          className="sm:col-span-2 px-3 py-2 rounded-xl border border-zinc-200 bg-white"
                        />
                      )}
                      {['IMAGE', 'VIDEO', 'DOCUMENT'].includes(newTplHeaderType) && (
                        <input
                          type="url"
                          placeholder={`Default ${newTplHeaderType.toLowerCase()} HTTPS URL (optional)...`}
                          value={newTplHeaderText}
                          onChange={(e) => setNewTplHeaderText(e.target.value)}
                          className="sm:col-span-2 px-3 py-2 rounded-xl border border-zinc-200 bg-white"
                        />
                      )}
                    </div>
                    <textarea
                      rows={4}
                      value={newTplBody}
                      onChange={(e) => setNewTplBody(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 bg-white font-mono text-[11px]"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="Footer text (optional)"
                        value={newTplFooter}
                        onChange={(e) => setNewTplFooter(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-zinc-200 bg-white"
                      />
                      <input
                        type="text"
                        placeholder="Quick reply buttons (comma separated)"
                        value={newTplButtonsText}
                        onChange={(e) => setNewTplButtonsText(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-zinc-200 bg-white"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={creatingTpl || !newTplName.trim()}
                        onClick={() => handleCreateTemplate(false)}
                        className="px-4 py-2 rounded-xl bg-zinc-200 text-zinc-900 font-bold cursor-pointer disabled:opacity-50"
                      >
                        {creatingTpl ? 'Saving...' : 'Save as Draft'}
                      </button>
                      <button
                        type="button"
                        disabled={creatingTpl || !newTplName.trim()}
                        onClick={() => handleCreateTemplate(true)}
                        className="px-4 py-2 rounded-xl bg-zinc-900 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        {creatingTpl ? 'Submitting...' : 'Submit to Meta for Approval'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {wizardStep === 4 && (
                <div className="space-y-4">
                  <div>
                    <label className="font-bold text-zinc-700 block mb-1">Link Verified Property from Inventory (Optional)</label>
                    <select
                      value={selectedPropertyId}
                      onChange={(e) => setSelectedPropertyId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200"
                    >
                      <option value="">-- Use Lead&apos;s Own Requirement --</option>
                      {properties.map((p) => (
                        <option key={p.id} value={p.id}>
                          #{p.id} &bull; {p.title} ({p.priceFormatted || 'On Request'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {['1', '2', '3', '4', '5', '6', '7'].map((v) => (
                      <div key={v}>
                        <label className="font-bold text-zinc-600 block mb-1">Variable {`{{${v}}}`}</label>
                        <select
                          value={varMapping[v] || 'customer_name'}
                          onChange={(e) => setVarMapping((prev) => ({ ...prev, [v]: e.target.value }))}
                          className="w-full px-3 py-2 rounded-xl border border-zinc-200"
                        >
                          <option value="customer_name">Customer Name</option>
                          <option value="location">Location</option>
                          <option value="project_name">Project / Property Name</option>
                          <option value="property_type">Property Type / Configuration</option>
                          <option value="property_price">Property Price</option>
                          <option value="property_url">Property URL</option>
                          <option value="assigned_employee">Assigned Sales Employee</option>
                        </select>
                      </div>
                    ))}
                  </div>

                  {/* Campaign Photo / Video Attachment */}
                  <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3">
                    <div className="font-bold text-zinc-900">Campaign Photo / Video Header (Optional)</div>
                    <p className="text-[11px] text-zinc-500">
                      Attach an image, video, or PDF brochure URL (or upload a file) for templates with an IMAGE / VIDEO / DOCUMENT header.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <select
                        value={campaignMediaType}
                        onChange={(e) => setCampaignMediaType(e.target.value as any)}
                        className="px-3 py-2 rounded-xl border border-zinc-200 bg-white"
                      >
                        <option value="">No Media</option>
                        <option value="IMAGE">Photo (IMAGE)</option>
                        <option value="VIDEO">Video (VIDEO)</option>
                        <option value="DOCUMENT">Document (PDF)</option>
                      </select>
                      <input
                        type="url"
                        placeholder="https://realestate.truedeal.in/uploads/..."
                        value={campaignMediaUrl}
                        onChange={(e) => setCampaignMediaUrl(e.target.value)}
                        className="sm:col-span-2 px-3 py-2 rounded-xl border border-zinc-200 bg-white"
                      />
                      <label className="px-3 py-2 rounded-xl bg-zinc-900 text-white text-center font-bold cursor-pointer hover:bg-zinc-800">
                        {uploadingMedia ? 'Uploading...' : 'Upload Photo / Video'}
                        <input
                          type="file"
                          accept="image/*,video/mp4,video/quicktime,application/pdf"
                          className="hidden"
                          onChange={(e) => handleCampaignMediaUpload(e.target.files?.[0] || null)}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#EFEAE2] border border-zinc-200 space-y-2">
                    <div className="text-[10px] font-black uppercase text-zinc-500">Live WhatsApp Preview</div>
                    <div className="bg-white rounded-2xl p-3.5 max-w-md shadow-2xs space-y-2 text-xs text-zinc-900">
                      {campaignMediaUrl && campaignMediaType === 'IMAGE' && (
                        <img src={campaignMediaUrl} alt="Campaign attachment" className="w-full max-h-48 object-cover rounded-xl" />
                      )}
                      {campaignMediaUrl && campaignMediaType === 'VIDEO' && (
                        <video src={campaignMediaUrl} controls className="w-full max-h-48 rounded-xl bg-black" />
                      )}
                      {campaignMediaUrl && campaignMediaType === 'DOCUMENT' && (
                        <div className="px-3 py-2 rounded-xl bg-zinc-100 text-[11px] font-semibold text-zinc-700 truncate">
                          Document: {campaignMediaUrl}
                        </div>
                      )}
                      <div className="whitespace-pre-wrap">
                        {renderPreviewMessage(audienceEval?.previewEligible?.[0])}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {wizardStep === 5 && (
                <div className="space-y-4">
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setScheduleMode('now')}
                      className={`flex-1 p-4 rounded-2xl border text-left cursor-pointer ${
                        scheduleMode === 'now' ? 'border-emerald-600 bg-emerald-50' : 'border-zinc-200'
                      }`}
                    >
                      <div className="font-black text-sm">Send Now</div>
                      <div className="text-zinc-500 mt-0.5">Queue recipient jobs immediately for WF-19 / WF-20</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleMode('schedule')}
                      className={`flex-1 p-4 rounded-2xl border text-left cursor-pointer ${
                        scheduleMode === 'schedule' ? 'border-emerald-600 bg-emerald-50' : 'border-zinc-200'
                      }`}
                    >
                      <div className="font-black text-sm">Schedule Campaign</div>
                      <div className="text-zinc-500 mt-0.5">Asia/Kolkata (IST)</div>
                    </button>
                  </div>

                  {scheduleMode === 'schedule' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="font-bold block mb-1">Scheduled Date</label>
                        <input type="date" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
                      </div>
                      <div>
                        <label className="font-bold block mb-1">Scheduled Time (IST)</label>
                        <input type="time" value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold block mb-1">Daily Window Start</label>
                      <input type="time" value={windowStart} onChange={(e) => setWindowStart(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
                    </div>
                    <div>
                      <label className="font-bold block mb-1">Daily Window End</label>
                      <input type="time" value={windowEnd} onChange={(e) => setWindowEnd(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
                    </div>
                  </div>
                </div>
              )}

              {wizardStep === 6 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 bg-zinc-50 p-4 rounded-2xl border border-zinc-200">
                    <div><span className="text-zinc-500 block">Campaign Name</span><strong>{name || '—'}</strong></div>
                    <div><span className="text-zinc-500 block">Template</span><strong>{selectedTemplate?.name || 'Custom Draft'}</strong></div>
                    <div><span className="text-zinc-500 block">Eligible Recipients</span><strong className="text-emerald-700">{audienceEval?.eligibleCount ?? 0}</strong></div>
                    <div><span className="text-zinc-500 block">Excluded Contacts</span><strong className="text-rose-600">{audienceEval?.excludedCount ?? 0}</strong></div>
                    <div><span className="text-zinc-500 block">Sending Number</span><strong>{sendingAccount}</strong></div>
                    <div><span className="text-zinc-500 block">Schedule</span><strong>{scheduleMode === 'now' ? 'Immediate (Asia/Kolkata)' : `${scheduledDate} ${scheduledTime} IST`}</strong></div>
                  </div>

                  <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
                    <input type="checkbox" checked={adminConfirmed} onChange={(e) => setAdminConfirmed(e.target.checked)} className="mt-0.5" />
                    <span className="text-amber-950 font-semibold">
                      Administrator Confirmation: I confirm this audience respects WhatsApp marketing consent, suppression rules, and uses an approved Meta template.
                    </span>
                  </label>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-zinc-200 flex items-center justify-between bg-zinc-50">
              <button
                type="button"
                disabled={wizardStep === 1}
                onClick={() => setWizardStep((s) => Math.max(1, s - 1))}
                className="px-4 py-2 rounded-xl bg-white border border-zinc-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              {wizardStep < 6 ? (
                <button
                  type="button"
                  onClick={() => setWizardStep((s) => Math.min(6, s + 1))}
                  className="px-4 py-2 rounded-xl bg-zinc-900 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting || !adminConfirmed || !name.trim()}
                  onClick={handleLaunchCampaign}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                  <span>Start Campaign Queue</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FUNNEL REPORT MODAL */}
      {reportData && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-zinc-200 w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
              <div>
                <h3 className="font-black text-base text-zinc-950">{reportData.campaign.name} &mdash; Conversion Funnel</h3>
                <p className="text-[11px] text-zinc-500">Provider-reported delivery vs CRM-attributed conversions</p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={exportReportCsv} className="px-3 py-1.5 rounded-xl bg-zinc-900 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
                <button type="button" onClick={() => setReportData(null)} className="p-2 rounded-xl hover:bg-zinc-100 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="space-y-2">
                {(reportData.funnel || []).map((f: any) => (
                  <div key={f.stage} className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-100">
                    <div>
                      <span className="font-bold text-zinc-900">{f.stage}</span>
                      <span className="ml-2 text-[10px] text-zinc-400 uppercase">({f.source})</span>
                    </div>
                    <span className="font-black text-sm text-zinc-950">{f.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
