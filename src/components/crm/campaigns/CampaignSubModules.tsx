'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  RefreshCw,
  Download,
  Printer,
  Play,
  Pause,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Zap,
  Layers,
  ArrowLeft,
  GripVertical,
  Info,
  Search
} from 'lucide-react';
import { WhatsAppMobilePreview } from './WhatsAppMobilePreview';
import { CampaignStatusBadge } from './CampaignStatusBadge';

/* =========================================================
 * 1. AUDIENCES SECTION (Visual AND/OR Filter Builder)
 * ========================================================= */
export function AudiencesSection({
  segments,
  onRefreshAll,
  onToast
}: {
  segments: any[];
  onRefreshAll: () => Promise<void>;
  onToast: (msg: string, type?: 'ok' | 'err') => void;
}) {
  const [logic, setLogic] = useState<'AND' | 'OR'>('AND');
  const [rules, setRules] = useState<Array<{ field: string; op: string; value: string }>>([
    { field: 'city', op: 'is', value: 'Pune' },
    { field: 'propertyType', op: 'contains', value: 'Residential' }
  ]);
  const [segName, setSegName] = useState('');
  const [evalResult, setEvalResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const buildFilterPayload = () => {
    const payload: Record<string, any> = {
      logic,
      excludeInvalid: true,
      excludeDuplicates: true,
      excludeOptedOut: true,
      excludeNoConsent: true,
      excludeSuppressed: true
    };
    for (const r of rules) {
      if (!r.value.trim()) continue;
      if (r.field === 'budgetMin') payload.budgetMin = Number(r.value);
      else if (r.field === 'budgetMax') payload.budgetMax = Number(r.value);
      else if (r.field === 'tags') payload.tags = r.value.split(',').map((t) => t.trim()).filter(Boolean);
      else payload[r.field] = r.value.trim();
    }
    return payload;
  };

  const evaluate = async (save = false) => {
    if (save && !segName.trim()) {
      onToast('Enter an audience name to save', 'err');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/crm/contacts/segments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filters: buildFilterPayload(),
          saveSegment: save,
          segmentName: save ? segName.trim() : undefined
        })
      });
      const data = await res.json();
      if (data.success) {
        setEvalResult(data);
        if (save) {
          setSegName('');
          await onRefreshAll();
          onToast('Audience saved');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Header + Quick Presets */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-black text-zinc-950">Audiences &amp; Segments</div>
          <div className="text-[11px] text-zinc-500">Build dynamic real estate contact segments with automatic opt-out &amp; consent filtering</div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { label: 'Pune Residential', rules: [{ field: 'city', op: 'is', value: 'Pune' }, { field: 'propertyType', op: 'contains', value: 'Residential' }] },
            { label: 'Commercial Investors', rules: [{ field: 'propertyType', op: 'contains', value: 'Commercial' }] },
            { label: 'Interested Leads', rules: [{ field: 'leadStatus', op: 'is', value: 'Interested' }] }
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => setRules(preset.rules)}
              className="px-3 py-1.5 rounded-full border border-zinc-200 bg-zinc-50 hover:bg-white hover:border-[#0F5A54] text-[11px] font-bold text-zinc-700 cursor-pointer"
            >
              + {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-7 bg-white rounded-2xl border border-zinc-200 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black text-zinc-950">Visual Audience Segmentation Builder</h3>
            <p className="text-zinc-500 mt-0.5">Combine Contact &amp; Real Estate filters with AND / OR logic.</p>
          </div>
          <div className="inline-flex rounded-xl border border-zinc-200 p-0.5 bg-zinc-50">
            {(['AND', 'OR'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLogic(l)}
                className={`px-3 py-1 rounded-lg font-bold cursor-pointer transition ${logic === l ? 'bg-[#0F5A54] text-white' : 'text-zinc-600'}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          {rules.map((r, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <select
                value={r.field}
                onChange={(e) => setRules((p) => p.map((x, i) => (i === idx ? { ...x, field: e.target.value } : x)))}
                className="col-span-4 px-2.5 py-2 rounded-xl border border-zinc-200 bg-white"
              >
                <option value="city">City</option>
                <option value="locality">Preferred Location</option>
                <option value="propertyType">Property Type</option>
                <option value="propertyPurpose">Property Purpose (Buy/Rent)</option>
                <option value="transactionType">Transaction Type</option>
                <option value="budgetMin">Budget Min (₹)</option>
                <option value="budgetMax">Budget Max (₹)</option>
                <option value="projectInterest">Project Name</option>
                <option value="leadStatus">Lead Status</option>
                <option value="leadSource">Lead Source</option>
                <option value="assignedEmployee">Assigned Employee</option>
                <option value="tags">Tags (comma separated)</option>
              </select>
              <select
                value={r.op}
                onChange={(e) => setRules((p) => p.map((x, i) => (i === idx ? { ...x, op: e.target.value } : x)))}
                className="col-span-3 px-2.5 py-2 rounded-xl border border-zinc-200 bg-white"
              >
                <option value="is">Is</option>
                <option value="contains">Contains</option>
                <option value="gt">Greater Than</option>
                <option value="lt">Less Than</option>
              </select>
              <input
                type="text"
                value={r.value}
                onChange={(e) => setRules((p) => p.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))}
                placeholder="Value..."
                className="col-span-4 px-2.5 py-2 rounded-xl border border-zinc-200"
              />
              <button
                type="button"
                onClick={() => setRules((p) => p.filter((_, i) => i !== idx))}
                className="col-span-1 p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setRules((p) => [...p, { field: 'city', op: 'is', value: '' }])}
            className="px-3 py-1.5 rounded-xl bg-zinc-100 font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Condition
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100">
          <button type="button" onClick={() => evaluate(false)} className="px-4 py-2 rounded-xl bg-zinc-900 text-white font-bold cursor-pointer">
            {loading ? 'Calculating...' : 'Preview Matching Count'}
          </button>
          <input
            type="text"
            value={segName}
            onChange={(e) => setSegName(e.target.value)}
            placeholder="Audience name..."
            className="flex-1 px-3 py-2 rounded-xl border border-zinc-200"
          />
          <button type="button" onClick={() => evaluate(true)} className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer">
            Save Audience
          </button>
        </div>

        {evalResult && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 font-semibold">
            Matched: {evalResult.totalMatched} • Eligible Opted-In: <strong>{evalResult.eligibleCount}</strong> • Excluded: {evalResult.excludedCount}
          </div>
        )}
      </div>

      <div className="lg:col-span-5 bg-white rounded-2xl border border-zinc-200 p-5 space-y-3">
        <div className="flex items-center gap-2 font-black text-sm text-zinc-950">
          <Layers className="w-4 h-4 text-emerald-600" /> Saved Audiences ({segments.length})
        </div>
        <div className="divide-y divide-zinc-100 max-h-96 overflow-y-auto">
          {segments.length === 0 ? (
            <div className="py-8 text-center text-zinc-400">No saved audiences yet.</div>
          ) : (
            segments.map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <div className="font-bold text-zinc-900">{s.name}</div>
                  <div className="text-[11px] text-zinc-500">{s.description || 'Custom filter segment'}</div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-zinc-100 font-bold">{s.estimated_count ?? 0}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
    </div>
  );
}

/* =========================================================
 * 2. TEMPLATES SECTION (Tabs + Split Live Mobile Preview)
 * ========================================================= */
const TEMPLATE_LIBRARY_CATEGORIES = [
  {
    category: 'SPECIAL OCCASIONS',
    items: [
      {
        title: 'Festive Property Wishes',
        slug: 'truedeal_festive_wishes',
        metaCategory: 'MARKETING' as const,
        headerType: 'TEXT' as const,
        headerText: 'Festive Greetings from TrueDeal Realty',
        body: 'Warm festive wishes to you & your family, {{1}}! Unlock special festive booking benefits on select Pune residences.',
        footer: 'TrueDeal Realty • Reply STOP to opt out',
        buttons: [{ type: 'QUICK_REPLY' as const, text: 'View Festive Offers' }]
      }
    ]
  },
  {
    category: 'INFORMATIVE',
    items: [
      {
        title: 'New Project Brochure',
        slug: 'truedeal_project_brochure',
        metaCategory: 'MARKETING' as const,
        headerType: 'DOCUMENT' as const,
        headerText: '',
        body: 'Hi {{1}},\nThank you for your interest in {{2}}. Here are the floor plans, pricing sheet & possession timeline.',
        footer: 'TrueDeal Realty',
        buttons: [{ type: 'URL' as const, text: 'View Project', url: 'https://realestate.truedeal.in' }]
      },
      {
        title: 'Location Market Insights',
        slug: 'truedeal_location_insights',
        metaCategory: 'MARKETING' as const,
        headerType: 'NONE' as const,
        headerText: '',
        body: 'Hello {{1}},\nExplore verified residential & commercial inventory in {{2}} starting from {{3}}.',
        footer: 'TrueDeal Realty',
        buttons: [{ type: 'QUICK_REPLY' as const, text: 'Get Options' }]
      }
    ]
  },
  {
    category: 'LEAD QUALIFICATION',
    items: [
      {
        title: 'Requirement & Budget Check',
        slug: 'truedeal_lead_qualification',
        metaCategory: 'MARKETING' as const,
        headerType: 'NONE' as const,
        headerText: '',
        body: 'Hi {{1}},\nTo share the best matching properties in Pune, please confirm your preferred BHK & budget range.',
        footer: 'TrueDeal Sales Desk',
        buttons: [
          { type: 'QUICK_REPLY' as const, text: '2 BHK' },
          { type: 'QUICK_REPLY' as const, text: '3 BHK+' }
        ]
      },
      {
        title: 'Schedule Consultation Call',
        slug: 'truedeal_consultation_call',
        metaCategory: 'MARKETING' as const,
        headerType: 'NONE' as const,
        headerText: '',
        body: 'Hi {{1}},\nWould you like a 15-minute call with our senior property advisor for {{2}}?',
        footer: 'TrueDeal Realty',
        buttons: [{ type: 'PHONE_NUMBER' as const, text: 'Call Advisor', phone_number: '+919373020701' }]
      }
    ]
  },
  {
    category: 'PROMOTIONAL',
    items: [
      {
        title: 'New Project Launch',
        slug: 'truedeal_new_launch',
        metaCategory: 'MARKETING' as const,
        headerType: 'IMAGE' as const,
        headerText: '',
        body: 'Hello {{1}},\nWe have an exciting new launch in {{2}} — {{3}} starting at {{4}}.',
        footer: 'TrueDeal Realty • Reply STOP to opt out',
        buttons: [
          { type: 'QUICK_REPLY' as const, text: 'Book Site Visit' },
          { type: 'URL' as const, text: 'View Details', url: 'https://realestate.truedeal.in' }
        ]
      },
      {
        title: 'Commercial Space Offer',
        slug: 'truedeal_commercial_offer',
        metaCategory: 'MARKETING' as const,
        headerType: 'NONE' as const,
        headerText: '',
        body: 'Hello {{1}},\nGrade-A commercial offices & retail spaces available in {{2}} starting {{3}}.',
        footer: 'TrueDeal Commercial',
        buttons: [{ type: 'QUICK_REPLY' as const, text: 'Request Floor Plan' }]
      }
    ]
  },
  {
    category: 'SERVICE ALERTS',
    items: [
      {
        title: 'Site Visit Confirmation',
        slug: 'truedeal_site_visit_confirm',
        metaCategory: 'UTILITY' as const,
        headerType: 'NONE' as const,
        headerText: '',
        body: 'Hello {{1}},\nYour site visit for {{2}} is confirmed on {{3}} at {{4}}. Our executive will assist you.',
        footer: 'TrueDeal Concierge',
        buttons: [{ type: 'PHONE_NUMBER' as const, text: 'Call Coordinator', phone_number: '+919373020701' }]
      }
    ]
  }
];

export function TemplatesSection({
  templates,
  onRefreshAll,
  onToast,
  initialCreateMode,
  onConsumeInitialCreate
}: {
  templates: any[];
  onRefreshAll: () => Promise<void>;
  onToast: (msg: string, type?: 'ok' | 'err') => void;
  initialCreateMode?: boolean;
  onConsumeInitialCreate?: () => void;
}) {
  const [viewMode, setViewMode] = useState<'list' | 'create'>(initialCreateMode ? 'create' : 'list');
  const [tab, setTab] = useState<'LIBRARY' | 'ACTIVE' | 'PENDING' | 'DELETED'>('LIBRARY');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedLabel, setLastSyncedLabel] = useState<string>('');

  useEffect(() => {
    if (initialCreateMode) {
      setViewMode('create');
      onConsumeInitialCreate?.();
    }
  }, [initialCreateMode, onConsumeInitialCreate]);

  // Builder state
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'MARKETING' | 'UTILITY' | 'AUTHENTICATION'>('MARKETING');
  const [templateKind, setTemplateKind] = useState<'buttons' | 'simple' | 'checkout' | 'carousel'>('buttons');
  const [language, setLanguage] = useState('en_US');
  const [headerType, setHeaderType] = useState<'NONE' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT'>('NONE');
  const [headerContent, setHeaderContent] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [bodyText, setBodyText] = useState('Hello {{1}},\n\nNew opportunity at {{2}} in {{3}} starting {{4}}.');
  const [footerText, setFooterText] = useState('');
  const [previewMode, setPreviewMode] = useState<'actual' | 'sample'>('actual');
  const [buttons, setButtons] = useState<Array<{ type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE'; text: string; url?: string; phone_number?: string; code?: string }>>([]);
  const [carouselCards, setCarouselCards] = useState<Array<{ mediaType: 'IMAGE' | 'VIDEO'; mediaUrl: string; bodyText: string; buttons: Array<{ type: 'QUICK_REPLY' | 'URL'; text: string; url?: string }> }>>([
    {
      mediaType: 'IMAGE',
      mediaUrl: '',
      bodyText: '3 BHK Sky Residence in Baner • Starting ₹1.45 Cr',
      buttons: [{ type: 'URL', text: 'View Details', url: 'https://realestate.truedeal.in' }]
    },
    {
      mediaType: 'IMAGE',
      mediaUrl: '',
      bodyText: 'Grade-A Commercial Office in Kharadi • High ROI',
      buttons: [{ type: 'QUICK_REPLY', text: 'Book Site Visit' }]
    }
  ]);
  const [activeCardIdx, setActiveCardIdx] = useState(0);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return templates.filter((t) => {
      const st = String(t.status || 'DRAFT').toUpperCase();
      const cat = String(t.category || 'MARKETING').toUpperCase();
      const matchTab =
        tab === 'ACTIVE'
          ? st === 'APPROVED'
          : tab === 'DELETED'
          ? st === 'DELETED' || st === 'DISABLED' || st === 'REJECTED'
          : tab === 'PENDING'
          ? st === 'PENDING' || st === 'DRAFT' || st === 'PAUSED'
          : true;
      const matchStatus = statusFilter === 'ALL' || st === statusFilter;
      const matchCat = categoryFilter === 'ALL' || cat === categoryFilter;
      const matchSearch = !q || String(t.name || '').toLowerCase().includes(q) || String(t.body_text || '').toLowerCase().includes(q);
      return matchTab && matchStatus && matchCat && matchSearch;
    });
  }, [templates, tab, searchTerm, statusFilter, categoryFilter]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch('/api/crm/whatsapp/templates/sync', { method: 'POST' });
      const d = await res.json();
      if (d.success) {
        setLastSyncedLabel(new Date().toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }));
        await onRefreshAll();
        onToast(`Synced ${d.syncedCount} templates from Meta`);
      } else {
        onToast(d.error || 'Meta sync failed', 'err');
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleUploadHeaderMedia = async (file: File | null) => {
    if (!file) return;
    const lowerName = (file.name || '').toLowerCase();
    const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm|3gp)$/.test(lowerName);
    const isImage = file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|svg)$/.test(lowerName);
    setUploadingMedia(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('propertyId', 'template-media');
      const res = await fetch('/api/admin/upload-image', { method: 'POST', body: fd });
      const rawText = await res.text();
      let d: any = null;
      try {
        d = JSON.parse(rawText);
      } catch {
        d = { success: false, error: res.status === 413 ? 'File exceeds server upload limit (413)' : `Upload failed (HTTP ${res.status})` };
      }
      if (res.ok && d?.success && d.url) {
        const abs = d.url.startsWith('/') ? `https://realestate.truedeal.in${d.url}` : d.url;
        setHeaderContent(abs);
        if (isVideo) setHeaderType('VIDEO');
        else if (isImage) setHeaderType('IMAGE');
        else setHeaderType('DOCUMENT');
        onToast(`${isVideo ? 'Video' : isImage ? 'Photo' : 'Document'} uploaded`);
      } else {
        onToast(d?.error || `Media upload failed (HTTP ${res.status})`, 'err');
      }
    } catch (err: any) {
      onToast(err?.message || 'Network error uploading media', 'err');
    } finally {
      setUploadingMedia(false);
    }
  };

  const addVariableToBody = () => {
    const matches = bodyText.match(/\{\{(\d+)\}\}/g) || [];
    const nextNum = matches.length + 1;
    setBodyText((prev) => `${prev}${prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' '}{{${nextNum}}}`);
  };

  const toggleButtonType = (btnType: 'COPY_CODE' | 'URL' | 'PHONE_NUMBER' | 'QUICK_REPLY') => {
    const hasType = buttons.some((b) => b.type === btnType);
    if (hasType) {
      setButtons((prev) => prev.filter((b) => b.type !== btnType));
      return;
    }
    if (buttons.length >= 10) {
      onToast('The total number of buttons cannot exceed 10', 'err');
      return;
    }
    const defaults: Record<typeof btnType, { type: typeof btnType; text: string; url?: string; phone_number?: string; code?: string }> = {
      COPY_CODE: { type: 'COPY_CODE', text: 'Copy offer code', code: 'TRUEDEAL2026' },
      URL: { type: 'URL', text: 'View Property', url: 'https://realestate.truedeal.in' },
      PHONE_NUMBER: { type: 'PHONE_NUMBER', text: 'Call Sales', phone_number: '+919373020701' },
      QUICK_REPLY: { type: 'QUICK_REPLY', text: 'Schedule Site Visit' }
    };
    setButtons((prev) => [...prev, defaults[btnType]]);
  };

  const addButtonOfType = (btnType: 'COPY_CODE' | 'URL' | 'PHONE_NUMBER' | 'QUICK_REPLY') => {
    if (buttons.length >= 10) {
      onToast('The total number of buttons cannot exceed 10', 'err');
      return;
    }
    const defaults: Record<typeof btnType, { type: typeof btnType; text: string; url?: string; phone_number?: string; code?: string }> = {
      COPY_CODE: { type: 'COPY_CODE', text: 'Copy Code', code: 'VIPOFFER' },
      URL: { type: 'URL', text: 'Visit Website', url: 'https://realestate.truedeal.in' },
      PHONE_NUMBER: { type: 'PHONE_NUMBER', text: 'Call Now', phone_number: '+919373020701' },
      QUICK_REPLY: { type: 'QUICK_REPLY', text: 'Yes, Interested' }
    };
    setButtons((prev) => [...prev, defaults[btnType]]);
  };

  const applyLibraryPreset = (item: typeof TEMPLATE_LIBRARY_CATEGORIES[number]['items'][number]) => {
    setName(`${item.slug}_v1`);
    setCategory(item.metaCategory);
    setTemplateKind(item.buttons.length > 0 ? 'buttons' : 'simple');
    setHeaderType(item.headerType);
    setHeaderContent(item.headerText || '');
    setBodyText(item.body);
    setFooterText(item.footer || '');
    setButtons(item.buttons.map((b) => ({ ...b })));
    setViewMode('create');
  };

  const handleCreate = async (submitToMeta: boolean) => {
    if (!name.trim() || !bodyText.trim()) {
      onToast('Template name and body are required', 'err');
      return;
    }
    setSaving(true);
    try {
      const payloadButtons =
        templateKind === 'simple' || templateKind === 'carousel'
          ? []
          : buttons
              .filter((b) => b.text.trim())
              .slice(0, 10)
              .map((b) => ({
                type: b.type,
                text: b.text.trim().slice(0, 25),
                ...(b.type === 'URL' && b.url ? { url: b.url.trim() } : {}),
                ...(b.type === 'PHONE_NUMBER' && b.phone_number ? { phone_number: b.phone_number.trim() } : {}),
                ...(b.type === 'COPY_CODE' && b.code ? { code: b.code.trim() } : {})
              }));

      const res = await fetch('/api/crm/whatsapp/templates/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim().toLowerCase().replace(/\s+/g, '_'),
          category,
          language,
          headerType: templateKind === 'carousel' ? 'NONE' : headerType,
          headerText: templateKind === 'carousel' ? undefined : (headerContent.trim() || undefined),
          bodyText,
          footerText: templateKind === 'carousel' ? undefined : (footerText.trim() || undefined),
          buttons: payloadButtons,
          carouselCards: templateKind === 'carousel' ? carouselCards : undefined,
          submitToMeta
        })
      });
      const d = await res.json();
      if (d.success) {
        setName('');
        await onRefreshAll();
        onToast(submitToMeta ? 'Submitted to Meta for approval' : 'Saved as Draft');
        setViewMode('list');
        setTab(submitToMeta ? 'PENDING' : 'ACTIVE');
      } else {
        onToast(d.error || 'Failed to save template', 'err');
      }
    } finally {
      setSaving(false);
    }
  };

  /* ---------------------------------------------------------
   * VIEW 1: INTERAKT TEMPLATE LIBRARY & LISTING
   * --------------------------------------------------------- */
  if (viewMode === 'list') {
    return (
      <div className="space-y-4 text-xs">
        <div className="bg-white rounded-2xl border border-zinc-200 p-5 space-y-4">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-base font-black text-zinc-950">Templates</div>
              <div className="text-[11px] text-zinc-500">Managing WhatsApp Templates</div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSync}
                disabled={syncing}
                className="px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800 font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} /> Sync from Meta
              </button>
              <button
                type="button"
                onClick={() => setViewMode('create')}
                className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> New Template
              </button>
            </div>
          </div>

          {/* Interakt Underline Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200">
            <div className="flex items-center gap-6">
              {[
                { id: 'LIBRARY' as const, label: 'Template Library' },
                { id: 'ACTIVE' as const, label: `Active (${templates.filter((t) => String(t.status || '').toUpperCase() === 'APPROVED').length})` },
                { id: 'PENDING' as const, label: `Pending / Drafts (${templates.filter((t) => ['PENDING', 'DRAFT', 'PAUSED'].includes(String(t.status || 'DRAFT').toUpperCase())).length})` },
                { id: 'DELETED' as const, label: 'Deleted' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`pb-2.5 text-xs font-bold border-b-2 transition cursor-pointer ${
                    tab === t.id ? 'border-zinc-900 text-zinc-950' : 'border-transparent text-zinc-500 hover:text-zinc-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {tab !== 'LIBRARY' && (
              <div className="relative pb-2">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  placeholder="Search templates..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-zinc-200 text-xs"
                />
              </div>
            )}
          </div>

          {/* Template Library Categorized Lanes (Matching Interakt Screenshot) */}
          {tab === 'LIBRARY' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3.5 pt-1">
              {TEMPLATE_LIBRARY_CATEGORIES.map((group) => (
                <div key={group.category} className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[10px] font-black tracking-wider text-zinc-700 uppercase">{group.category}</span>
                    <span className="text-[10px] text-zinc-400 font-semibold">{group.items.length} template{group.items.length > 1 ? 's' : ''}</span>
                  </div>
                  <div className="space-y-2.5">
                    {group.items.map((item) => (
                      <button
                        key={item.slug}
                        type="button"
                        onClick={() => applyLibraryPreset(item)}
                        className="w-full text-left p-3.5 rounded-xl border border-zinc-200 bg-zinc-50/70 hover:bg-white hover:border-[#0F5A54] hover:shadow-sm transition space-y-2 cursor-pointer"
                      >
                        <div className="font-bold text-zinc-900">{item.title}</div>
                        <div className="text-[11px] text-zinc-600 whitespace-pre-line leading-relaxed line-clamp-4">{item.body}</div>
                        <div className="pt-1 text-[10px] font-mono text-zinc-500 truncate">{item.slug}</div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Interakt Filter Bar */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search a template by name"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 rounded-xl border border-zinc-200 text-xs"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700"
                >
                  <option value="ALL">Status: All</option>
                  <option value="APPROVED">Approved</option>
                  <option value="PENDING">Pending</option>
                  <option value="DRAFT">Draft</option>
                  <option value="REJECTED">Rejected</option>
                </select>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700"
                >
                  <option value="ALL">Category: All</option>
                  <option value="MARKETING">Marketing</option>
                  <option value="UTILITY">Utility</option>
                  <option value="AUTHENTICATION">Authentication</option>
                </select>
              </div>

              {/* Interakt 24-Hour Review Banner + Last Synced */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="px-3.5 py-2 rounded-xl bg-rose-50/70 border border-rose-200/70 text-[11px] text-rose-900 inline-flex items-center gap-2">
                  <Info className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>WhatsApp can take up to 24 hours to review (approve / reject) a template.</span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                  <span>
                    Last synced on:{' '}
                    <strong className="text-zinc-700">
                      {lastSyncedLabel || (templates[0]?.last_synced_at ? new Date(templates[0].last_synced_at).toLocaleString('en-IN') : 'Not synced yet')}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={handleSync}
                    disabled={syncing}
                    className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 font-bold text-zinc-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} /> Sync
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 border-b border-zinc-200 text-[10px] uppercase text-zinc-500">
                    <tr>
                      <th className="px-4 py-3">Template Name</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Language(s)</th>
                      <th className="px-4 py-3">Created By</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {filtered.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-zinc-400">
                          No templates found in this tab. Click <strong>+ New Template</strong> or <strong>Sync from Meta</strong>.
                        </td>
                      </tr>
                    ) : (
                      filtered.map((t) => {
                        const st = String(t.status || 'DRAFT').toUpperCase();
                        const dotCls =
                          st === 'APPROVED'
                            ? 'bg-emerald-500'
                            : st === 'PENDING'
                            ? 'bg-amber-500'
                            : st === 'REJECTED'
                            ? 'bg-rose-500'
                            : 'bg-zinc-400';
                        const displayTitle = String(t.name || '')
                          .split('_')
                          .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ''))
                          .join(' ');
                        const langLabel =
                          t.language === 'en_US'
                            ? 'English (en_US)'
                            : t.language === 'en'
                            ? 'English (en)'
                            : t.language === 'hi'
                            ? 'Hindi (hi)'
                            : t.language || 'English';
                        return (
                          <tr key={t.id} className="hover:bg-zinc-50">
                            <td className="px-4 py-3">
                              <div className="font-bold text-zinc-900">{displayTitle || t.name}</div>
                              <div className="text-[11px] font-mono text-zinc-400">{t.name}</div>
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-800">
                                <span className={`w-2 h-2 rounded-full ${dotCls}`} />
                                {st.charAt(0) + st.slice(1).toLowerCase()}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-zinc-700">
                              {String(t.category || 'MARKETING').charAt(0) + String(t.category || 'MARKETING').slice(1).toLowerCase()}
                            </td>
                            <td className="px-4 py-3 text-zinc-700">{langLabel}</td>
                            <td className="px-4 py-3 text-zinc-600">{t.created_by || 'TrueDeal CRM'}</td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setName(`${t.name}_copy`);
                                  setCategory((String(t.category || 'MARKETING').toUpperCase() as any) || 'MARKETING');
                                  setLanguage(t.language || 'en_US');
                                  setHeaderType((String(t.header_type || 'NONE').toUpperCase() as any) || 'NONE');
                                  setHeaderContent(t.header_content || '');
                                  setBodyText(t.body_text || '');
                                  setFooterText(t.footer_text || '');
                                  setViewMode('create');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 font-bold text-zinc-800 cursor-pointer"
                              >
                                Clone
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------
   * VIEW 2: INTERAKT CREATE NEW TEMPLATE BUILDER
   * --------------------------------------------------------- */
  return (
    <div className="space-y-4 text-xs">
      {/* Top Bar */}
      <div className="bg-white rounded-2xl border border-zinc-200 px-5 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className="p-2 rounded-xl hover:bg-zinc-100 text-zinc-700 cursor-pointer"
            title="Back to Templates"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="font-black text-sm text-zinc-950">Create New Template</span>
          <span className="text-zinc-300">|</span>
          <span className="text-emerald-700 font-bold">WhatsApp</span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" disabled={saving} onClick={() => handleCreate(false)} className="px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 font-bold cursor-pointer">
            Save Draft
          </button>
          <button type="button" disabled={saving} onClick={() => handleCreate(true)} className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white font-bold cursor-pointer">
            Submit
          </button>
        </div>
      </div>

      {/* Interakt-Style Split Layout: Left Create Template Builder, Right Actual/Sample Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-4">
          {/* Card 1: Category & Type */}
          <div className="bg-white rounded-2xl border border-zinc-200 p-5 space-y-4">
            <div className="font-black text-sm text-zinc-950">1 &nbsp; Choose Template Category &amp; Type</div>

            <div className="space-y-1.5">
              <div className="font-bold text-zinc-800">Template Category</div>
              <div className="flex flex-wrap gap-2">
                {(['MARKETING', 'UTILITY', 'AUTHENTICATION'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3.5 py-2 rounded-xl border font-bold cursor-pointer transition ${
                      category === cat ? 'border-[#0F5A54] bg-[#0F5A54]/10 text-[#0F5A54]' : 'border-zinc-200 bg-white text-zinc-700'
                    }`}
                  >
                    {cat.charAt(0) + cat.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-bold text-zinc-800">Template Type</div>
              <div className="space-y-2">
                {[
                  { id: 'buttons' as const, title: 'Template with Buttons (Quick Reply, URL, Copy Code etc)', desc: 'Send a message with customised buttons to engage customers' },
                  { id: 'simple' as const, title: 'Simple template (No buttons / Carousels)', desc: 'Send a message only having a header / body / footer' },
                  { id: 'checkout' as const, title: 'Template with WhatsApp Pay Checkout', desc: 'Send messages through which customers can pay you' },
                  { id: 'carousel' as const, title: 'Carousel', desc: 'Multi-card rich media horizontal scroll message' }
                ].map((opt) => (
                  <label
                    key={opt.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition ${
                      templateKind === opt.id ? 'border-[#0F5A54] bg-[#0F5A54]/5' : 'border-zinc-200 hover:bg-zinc-50'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-zinc-900">{opt.title}</div>
                      <div className="text-[11px] text-zinc-500">{opt.desc}</div>
                    </div>
                    <input
                      type="radio"
                      name="templateKind"
                      checked={templateKind === opt.id}
                      onChange={() => setTemplateKind(opt.id)}
                      className="accent-[#0F5A54] w-4 h-4 shrink-0"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Card 2: Draft your Template */}
          <div className="bg-white rounded-2xl border border-zinc-200 p-5 space-y-4">
            <div className="font-black text-sm text-zinc-950">2 &nbsp; Draft your Template</div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="font-bold text-zinc-700 block mb-1">Template Name *</label>
                <input type="text" placeholder="Enter template name..." value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
              </div>
              <div>
                <label className="font-bold text-zinc-700 block mb-1">Select Language</label>
                <select value={language} onChange={(e) => setLanguage(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200 bg-white">
                  <option value="en_US">English (en_US)</option>
                  <option value="en">English (en)</option>
                  <option value="hi">Hindi (hi)</option>
                </select>
              </div>
            </div>

            {templateKind !== 'carousel' && (
              <div className="space-y-2">
                <div className="font-bold text-zinc-800">Header (Optional)</div>
                <p className="text-[11px] text-zinc-500">Add a title, or, select the media type you want to get approved for this template&apos;s header</p>
                <div className="flex flex-wrap items-center gap-4">
                  {(['NONE', 'TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT'] as const).map((ht) => (
                    <label key={ht} className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-zinc-700">
                      <input
                        type="radio"
                        name="tplHeaderType"
                        checked={headerType === ht}
                        onChange={() => setHeaderType(ht)}
                        className="accent-[#0F5A54]"
                      />
                      <span>{ht === 'NONE' ? 'None' : ht.charAt(0) + ht.slice(1).toLowerCase()}</span>
                    </label>
                  ))}
                </div>
                {headerType === 'TEXT' && (
                  <input type="text" placeholder="Header text..." value={headerContent} onChange={(e) => setHeaderContent(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
                )}
                {['IMAGE', 'VIDEO', 'DOCUMENT'].includes(headerType) && (
                  <div className="space-y-2">
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleUploadHeaderMedia(e.dataTransfer.files?.[0] || null);
                      }}
                      className="border-2 border-dashed border-zinc-300 hover:border-[#0F5A54] rounded-xl p-4 text-center bg-zinc-50/70 transition"
                    >
                      <div className="text-xs font-bold text-zinc-700">
                        {uploadingMedia ? 'Uploading media...' : `Drag & drop ${headerType.toLowerCase()} here, or click Browse`}
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        {headerType === 'VIDEO' ? 'MP4, MOV, WebM' : headerType === 'IMAGE' ? 'JPG, PNG, WebP' : 'PDF Document'}
                      </div>
                      <label className="mt-2 inline-block px-3.5 py-1.5 rounded-lg bg-zinc-900 text-white font-bold cursor-pointer">
                        {uploadingMedia ? 'Uploading...' : `Browse ${headerType}`}
                        <input
                          type="file"
                          accept={headerType === 'VIDEO' ? 'video/mp4,video/quicktime,video/webm,video/*' : headerType === 'IMAGE' ? 'image/*' : 'application/pdf'}
                          className="hidden"
                          onChange={(e) => handleUploadHeaderMedia(e.target.files?.[0] || null)}
                        />
                      </label>
                    </div>
                    <input type="text" placeholder="Or paste media HTTPS URL..." value={headerContent} onChange={(e) => setHeaderContent(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
                  </div>
                )}
              </div>
            )}

            {/* Body */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="font-bold text-zinc-700">{templateKind === 'carousel' ? 'Carousel Intro Message Body *' : 'Body *'}</label>
                <div className="flex items-center gap-2">
                  <span className={`text-[11px] font-mono ${bodyText.length > 1024 ? 'text-amber-600 font-bold' : 'text-zinc-400'}`}>
                    {bodyText.length} / 1024 (Meta limit)
                  </span>
                  <button type="button" onClick={addVariableToBody} className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 font-bold text-[11px] cursor-pointer">
                    + Add Variable
                  </button>
                </div>
              </div>
              <textarea rows={3} value={bodyText} onChange={(e) => setBodyText(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200 font-mono text-[11px]" />
            </div>

            {/* Carousel Cards Builder */}
            {templateKind === 'carousel' && (
              <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-black text-zinc-900">Carousel Cards ({carouselCards.length}/10)</div>
                  {carouselCards.length < 10 && (
                    <button
                      type="button"
                      onClick={() => {
                        setCarouselCards((p) => [
                          ...p,
                          { mediaType: 'IMAGE', mediaUrl: '', bodyText: `Featured Property Card ${p.length + 1}`, buttons: [{ type: 'QUICK_REPLY', text: 'Enquire Now' }] }
                        ]);
                        setActiveCardIdx(carouselCards.length);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-zinc-900 text-white font-bold cursor-pointer"
                    >
                      + Add Card
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {carouselCards.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setActiveCardIdx(i)}
                      className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                        activeCardIdx === i ? 'bg-[#0F5A54] text-white' : 'bg-white border border-zinc-200 text-zinc-700'
                      }`}
                    >
                      Card {i + 1}
                    </button>
                  ))}
                </div>

                {carouselCards[activeCardIdx] && (
                  <div className="space-y-2.5 bg-white p-3.5 rounded-xl border border-zinc-200">
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={carouselCards[activeCardIdx].mediaType}
                        onChange={(e) =>
                          setCarouselCards((p) =>
                            p.map((c, i) => (i === activeCardIdx ? { ...c, mediaType: e.target.value as 'IMAGE' | 'VIDEO' } : c))
                          )
                        }
                        className="px-3 py-2 rounded-xl border border-zinc-200 bg-white"
                      >
                        <option value="IMAGE">Card Photo (IMAGE)</option>
                        <option value="VIDEO">Card Video (VIDEO)</option>
                      </select>
                      <input
                        type="url"
                        placeholder="Card media HTTPS URL..."
                        value={carouselCards[activeCardIdx].mediaUrl}
                        onChange={(e) =>
                          setCarouselCards((p) =>
                            p.map((c, i) => (i === activeCardIdx ? { ...c, mediaUrl: e.target.value } : c))
                          )
                        }
                        className="flex-1 px-3 py-2 rounded-xl border border-zinc-200"
                      />
                      <label className="px-3 py-2 rounded-xl bg-zinc-900 text-white font-bold cursor-pointer shrink-0">
                        Upload
                        <input
                          type="file"
                          accept="image/*,video/mp4"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const fd = new FormData();
                            fd.append('file', file);
                            fd.append('propertyId', 'carousel-card');
                            const r = await fetch('/api/admin/upload-image', { method: 'POST', body: fd });
                            const d = await r.json();
                            if (d.success && d.url) {
                              const abs = d.url.startsWith('/') ? `https://realestate.truedeal.in${d.url}` : d.url;
                              setCarouselCards((p) =>
                                p.map((c, i) =>
                                  i === activeCardIdx
                                    ? { ...c, mediaType: file.type.startsWith('video/') ? 'VIDEO' : 'IMAGE', mediaUrl: abs }
                                    : c
                                )
                              );
                              onToast(`Card ${activeCardIdx + 1} media uploaded`);
                            }
                          }}
                        />
                      </label>
                    </div>

                    <textarea
                      rows={2}
                      placeholder="Card description..."
                      value={carouselCards[activeCardIdx].bodyText}
                      onChange={(e) =>
                        setCarouselCards((p) =>
                          p.map((c, i) => (i === activeCardIdx ? { ...c, bodyText: e.target.value } : c))
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200"
                    />

                    <div className="flex gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Card button label..."
                        value={carouselCards[activeCardIdx].buttons?.[0]?.text || ''}
                        onChange={(e) =>
                          setCarouselCards((p) =>
                            p.map((c, i) =>
                              i === activeCardIdx
                                ? { ...c, buttons: [{ ...(c.buttons?.[0] || { type: 'QUICK_REPLY' }), text: e.target.value }] }
                                : c
                            )
                          )
                        }
                        className="flex-1 px-3 py-1.5 rounded-xl border border-zinc-200"
                      />
                      {carouselCards.length > 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            setCarouselCards((p) => p.filter((_, i) => i !== activeCardIdx));
                            setActiveCardIdx(0);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-50 text-rose-700 font-bold cursor-pointer"
                        >
                          Remove Card
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Footer with 0/60 counter (Matching Interakt Screenshot) */}
            {templateKind !== 'carousel' && (
              <div className="space-y-1">
                <label className="font-bold text-zinc-700 block">Footer (Optional)</label>
                <p className="text-[11px] text-zinc-500">Add a short line of text to the bottom of your message template.</p>
                <div className="relative">
                  <input
                    type="text"
                    maxLength={60}
                    placeholder="e.g. TrueDeal Realty • Reply STOP to opt out"
                    value={footerText}
                    onChange={(e) => setFooterText(e.target.value)}
                    className="w-full pl-3 pr-14 py-2 rounded-xl border border-zinc-200"
                  />
                  <span className="absolute right-3 top-2.5 text-[11px] text-zinc-400 font-mono">{footerText.length}/60</span>
                </div>
              </div>
            )}

            {/* Interactive Buttons Checkbox Builder (Matching Interakt Screenshot) */}
            {templateKind !== 'simple' && templateKind !== 'carousel' && (
              <div className="space-y-3 pt-3 border-t border-zinc-100">
                <div>
                  <div className="font-bold text-zinc-900">Template with Buttons (Quick Reply, URL, Copy Code etc)</div>
                  <p className="text-[11px] text-zinc-500">Create buttons that let customers respond to your message or take action.</p>
                </div>

                <div className="px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-between text-[11px]">
                  <span className="text-zinc-700 inline-flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-zinc-500" />
                    The total number of buttons cannot exceed 10.
                  </span>
                  <span className="font-mono font-bold text-zinc-500">{buttons.length}/10</span>
                </div>

                <div className="space-y-2.5">
                  {([
                    { type: 'COPY_CODE' as const, label: 'Add Coupon Code' },
                    { type: 'URL' as const, label: 'Add Website URL' },
                    { type: 'PHONE_NUMBER' as const, label: 'Add Phone Number' },
                    { type: 'QUICK_REPLY' as const, label: 'Add Quick Replies' }
                  ]).map((opt) => {
                    const groupItems = buttons
                      .map((b, idx) => ({ b, idx }))
                      .filter((x) => x.b.type === opt.type);
                    const checked = groupItems.length > 0;
                    return (
                      <div key={opt.type} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-zinc-800">
                            <GripVertical className="w-3.5 h-3.5 text-zinc-300" />
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleButtonType(opt.type)}
                              className="w-4 h-4 accent-[#0F5A54] rounded"
                            />
                            <span>{opt.label}</span>
                          </label>
                          {checked && buttons.length < 10 && (
                            <button
                              type="button"
                              onClick={() => addButtonOfType(opt.type)}
                              className="text-[11px] font-bold text-[#0F5A54] hover:underline cursor-pointer"
                            >
                              + Add another
                            </button>
                          )}
                        </div>

                        {checked && (
                          <div className="pl-7 space-y-2">
                            {groupItems.map(({ b, idx }) => (
                              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                                <input
                                  type="text"
                                  maxLength={25}
                                  placeholder="Button label..."
                                  value={b.text}
                                  onChange={(e) => setButtons((p) => p.map((x, i) => (i === idx ? { ...x, text: e.target.value } : x)))}
                                  className="col-span-5 px-2.5 py-1.5 rounded-lg border border-zinc-200"
                                />
                                {b.type === 'URL' ? (
                                  <input
                                    type="url"
                                    placeholder="https://realestate.truedeal.in"
                                    value={b.url || ''}
                                    onChange={(e) => setButtons((p) => p.map((x, i) => (i === idx ? { ...x, url: e.target.value } : x)))}
                                    className="col-span-6 px-2.5 py-1.5 rounded-lg border border-zinc-200"
                                  />
                                ) : b.type === 'PHONE_NUMBER' ? (
                                  <input
                                    type="text"
                                    placeholder="+919373020701"
                                    value={b.phone_number || ''}
                                    onChange={(e) => setButtons((p) => p.map((x, i) => (i === idx ? { ...x, phone_number: e.target.value } : x)))}
                                    className="col-span-6 px-2.5 py-1.5 rounded-lg border border-zinc-200"
                                  />
                                ) : b.type === 'COPY_CODE' ? (
                                  <input
                                    type="text"
                                    placeholder="Offer code (e.g. TRUEDEAL2026)"
                                    value={b.code || ''}
                                    onChange={(e) => setButtons((p) => p.map((x, i) => (i === idx ? { ...x, code: e.target.value } : x)))}
                                    className="col-span-6 px-2.5 py-1.5 rounded-lg border border-zinc-200"
                                  />
                                ) : (
                                  <span className="col-span-6 text-[11px] text-zinc-400 px-1">Quick reply payload</span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setButtons((p) => p.filter((_, i) => i !== idx))}
                                  className="col-span-1 p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Right Mobile Preview */}
        <div className="lg:col-span-5 lg:sticky lg:top-4 flex flex-col items-center gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewMode('actual')}
              className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                previewMode === 'actual' ? 'bg-blue-600 text-white' : 'bg-zinc-200 text-zinc-700'
              }`}
            >
              Actual Preview
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode('sample')}
              className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                previewMode === 'sample' ? 'bg-zinc-900 text-white' : 'bg-zinc-200 text-zinc-700'
              }`}
            >
              Sample Preview
            </button>
          </div>
          <WhatsAppMobilePreview
            templateKind={templateKind}
            headerType={templateKind === 'carousel' ? 'NONE' : headerType}
            headerContent={templateKind === 'carousel' ? null : headerContent}
            bodyText={
              previewMode === 'sample'
                ? bodyText
                    .replace(/\{\{1\}\}/g, 'Rajesh Kulkarni')
                    .replace(/\{\{2\}\}/g, 'Baner Sky Residences')
                    .replace(/\{\{3\}\}/g, 'Pune')
                    .replace(/\{\{4\}\}/g, '₹1.45 Cr')
                : bodyText
            }
            footerText={templateKind === 'carousel' ? null : footerText}
            buttons={templateKind === 'simple' || templateKind === 'carousel' ? [] : buttons}
            carouselCards={carouselCards}
          />
        </div>
      </div>
    </div>
  );
}

/* =========================================================
 * 3. REPORTS SECTION
 * ========================================================= */
export function ReportsSection({ campaigns }: { campaigns: any[] }) {
  const [reportType, setReportType] = useState('Campaign Summary');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const filtered = useMemo(() => {
    if (statusFilter === 'ALL') return campaigns;
    return campaigns.filter((c) => String(c.status || '').toLowerCase() === statusFilter.toLowerCase());
  }, [campaigns, statusFilter]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, c) => {
        acc.sent += Number(c.sent_count || 0);
        acc.delivered += Number(c.delivered_count || 0);
        acc.read += Number(c.read_count || 0);
        acc.replied += Number(c.replied_count || 0);
        acc.failed += Number(c.failed_count || 0);
        return acc;
      },
      { sent: 0, delivered: 0, read: 0, replied: 0, failed: 0 }
    );
  }, [filtered]);

  const exportCsv = () => {
    const rows = [
      ['Code', 'Campaign', 'Type', 'Status', 'Eligible', 'Sent', 'Delivered', 'Read', 'Failed', 'Replied', 'Created'],
      ...filtered.map((c) => [
        c.code,
        c.name,
        c.campaign_type,
        c.status,
        c.eligible_recipients ?? 0,
        c.sent_count ?? 0,
        c.delivered_count ?? 0,
        c.read_count ?? 0,
        c.failed_count ?? 0,
        c.replied_count ?? 0,
        c.created_at
      ])
    ];
    const csv = rows.map((line) => line.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `truedeal-campaign-report-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white rounded-2xl border border-zinc-200 px-5 pt-4 pb-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-black text-zinc-950">Campaign Analytics &amp; Reports</div>
            <div className="text-[11px] text-zinc-500">Provider delivery, read receipts, replies &amp; CRM conversion breakdown</div>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-zinc-200 bg-white font-bold"
            >
              <option value="ALL">Status: All</option>
              <option value="Completed">Completed</option>
              <option value="Running">Running</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Failed">Failed</option>
            </select>
            <button type="button" onClick={exportCsv} className="px-3.5 py-1.5 rounded-xl bg-zinc-900 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button type="button" onClick={() => window.print()} className="px-3.5 py-1.5 rounded-xl border border-zinc-200 bg-white text-zinc-800 font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        </div>

        <div className="flex items-center gap-5 overflow-x-auto border-t border-zinc-100">
          {[
            'Campaign Summary',
            'Delivery & Read',
            'Failed Messages',
            'Click & Conversion'
          ].map((rt) => (
            <button
              key={rt}
              type="button"
              onClick={() => setReportType(rt)}
              className={`py-2.5 font-bold border-b-2 whitespace-nowrap cursor-pointer ${
                reportType === rt ? 'border-[#0F5A54] text-[#0F5A54]' : 'border-transparent text-zinc-500 hover:text-zinc-900'
              }`}
            >
              {rt}
            </button>
          ))}
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Total Sent', value: totals.sent, sub: `${filtered.length} campaigns` },
          { label: 'Delivered', value: totals.delivered, sub: totals.sent > 0 ? `${Math.round((totals.delivered / totals.sent) * 100)}% rate` : '0%' },
          { label: 'Read', value: totals.read, sub: totals.sent > 0 ? `${Math.round((totals.read / totals.sent) * 100)}% rate` : '0%' },
          { label: 'Replied', value: totals.replied, sub: totals.sent > 0 ? `${Math.round((totals.replied / totals.sent) * 100)}% rate` : '0%' },
          { label: 'Failed', value: totals.failed, sub: totals.sent > 0 ? `${Math.round((totals.failed / totals.sent) * 100)}% rate` : '0%' }
        ].map((k) => (
          <div key={k.label} className="bg-white rounded-2xl border border-zinc-200 p-3.5">
            <div className="text-[11px] font-bold text-zinc-500">{k.label}</div>
            <div className="text-xl font-black text-zinc-950 mt-0.5">{k.value}</div>
            <div className="text-[10px] font-semibold text-[#0F5A54] mt-0.5">{k.sub}</div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-zinc-200 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50 border-b border-zinc-200 text-[10px] uppercase text-zinc-500">
            <tr>
              <th className="px-4 py-3">Campaign</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Eligible</th>
              <th className="px-4 py-3">Sent</th>
              <th className="px-4 py-3">Delivered</th>
              <th className="px-4 py-3">Read</th>
              <th className="px-4 py-3">Failed</th>
              <th className="px-4 py-3">Replies</th>
              <th className="px-4 py-3">Delivery %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {filtered.length === 0 ? (
              <tr><td colSpan={9} className="px-4 py-8 text-center text-zinc-400">No campaign data matches the selected filter.</td></tr>
            ) : (
              filtered.map((c) => {
                const sent = Number(c.sent_count || 0);
                const del = Number(c.delivered_count || 0);
                return (
                  <tr key={c.id} className="hover:bg-zinc-50">
                    <td className="px-4 py-2.5 font-bold text-zinc-900">{c.name}</td>
                    <td className="px-4 py-2.5"><CampaignStatusBadge status={c.status} /></td>
                    <td className="px-4 py-2.5">{c.eligible_recipients ?? 0}</td>
                    <td className="px-4 py-2.5">{sent}</td>
                    <td className="px-4 py-2.5">{del}</td>
                    <td className="px-4 py-2.5">{c.read_count ?? 0}</td>
                    <td className="px-4 py-2.5 text-rose-600">{c.failed_count ?? 0}</td>
                    <td className="px-4 py-2.5">{c.replied_count ?? 0}</td>
                    <td className="px-4 py-2.5 font-bold text-[#0F5A54]">{sent > 0 ? `${Math.round((del / sent) * 100)}%` : '0%'}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* =========================================================
 * 4. AUTOMATIONS SECTION
 * ========================================================= */
export function AutomationsSection({
  templates,
  onToast
}: {
  templates: any[];
  onToast: (msg: string, type?: 'ok' | 'err') => void;
}) {
  const [automations, setAutomations] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [triggerEvent, setTriggerEvent] = useState('New Lead Created');
  const [templateId, setTemplateId] = useState('');
  const [delayMinutes, setDelayMinutes] = useState(0);

  const load = async () => {
    const res = await fetch('/api/crm/whatsapp/automations');
    const d = await res.json();
    if (d.success) setAutomations(d.automations || []);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async () => {
    if (!name.trim()) return;
    const tpl = templates.find((t) => String(t.id) === templateId);
    const res = await fetch('/api/crm/whatsapp/automations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name.trim(),
        triggerEvent,
        templateId: tpl?.id || null,
        templateName: tpl?.name || null,
        delayMinutes
      })
    });
    const d = await res.json();
    if (d.success) {
      setName('');
      await load();
      onToast('Automation rule created');
    }
  };

  const toggleStatus = async (a: any) => {
    const next = a.status === 'Active' ? 'Paused' : 'Active';
    await fetch('/api/crm/whatsapp/automations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: a.id, status: next })
    });
    await load();
    onToast(`Automation ${next}`);
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white rounded-2xl border border-zinc-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-black text-sm text-zinc-950 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-[#0F5A54]" /> Ongoing &amp; Event-Based Automations
            </div>
            <div className="text-[11px] text-zinc-500">Trigger instant WhatsApp template messages when CRM events occur (Lead Created, Site Visit Scheduled, Follow-up Due)</div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-zinc-100 text-zinc-700 font-bold text-[11px]">
            {automations.filter((a) => a.status === 'Active').length} Active Rules
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 p-3.5 rounded-xl bg-zinc-50 border border-zinc-200">
          <input type="text" placeholder="Rule Name (e.g. Welcome Lead)..." value={name} onChange={(e) => setName(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200 bg-white" />
          <select value={triggerEvent} onChange={(e) => setTriggerEvent(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200 bg-white">
            {[
              'New Lead Created',
              'Lead Assigned',
              'Lead Status Changed',
              'Site Visit Scheduled',
              'Site Visit Confirmed',
              'Site Visit Cancelled',
              'Property Enquiry Received',
              'New Project Published',
              'Follow-up Due'
            ].map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <select value={templateId} onChange={(e) => setTemplateId(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200 bg-white">
            <option value="">-- Approved Template --</option>
            {templates.filter((t) => String(t.status).toUpperCase() === 'APPROVED').map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
          <input type="number" min={0} placeholder="Delay (min)" value={delayMinutes} onChange={(e) => setDelayMinutes(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-zinc-200 bg-white" />
          <button type="button" onClick={handleCreate} className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white font-bold cursor-pointer">
            + Create Rule
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-zinc-200 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50 border-b border-zinc-200 text-[10px] uppercase text-zinc-500">
            <tr>
              <th className="px-4 py-3">Rule</th>
              <th className="px-4 py-3">Trigger Event</th>
              <th className="px-4 py-3">WhatsApp Template</th>
              <th className="px-4 py-3">Delay</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {automations.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-zinc-400">No automation rules configured yet.</td></tr>
            ) : (
              automations.map((a) => (
                <tr key={a.id} className="hover:bg-zinc-50">
                  <td className="px-4 py-2.5 font-bold text-zinc-900">{a.name}</td>
                  <td className="px-4 py-2.5">{a.trigger_event}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px]">{a.template_name || '—'}</td>
                  <td className="px-4 py-2.5">{a.delay_minutes} min</td>
                  <td className="px-4 py-2.5"><CampaignStatusBadge status={a.status} /></td>
                  <td className="px-4 py-2.5 text-right">
                    <button type="button" onClick={() => toggleStatus(a)} className="px-3 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 font-bold cursor-pointer inline-flex items-center gap-1">
                      {a.status === 'Active' ? <><Pause className="w-3 h-3" /> Pause</> : <><Play className="w-3 h-3" /> Activate</>}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* =========================================================
 * 5. SETTINGS SECTION (Safe Server-Side Status, Zero Secrets)
 * ========================================================= */
export function SettingsSection({ onToast }: { onToast: (msg: string, type?: 'ok' | 'err') => void }) {
  const [data, setData] = useState<any>(null);
  const [countryCode, setCountryCode] = useState('+91');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [maxRetries, setMaxRetries] = useState(2);
  const [permissions, setPermissions] = useState<Record<string, boolean>>({
    adminFullAccess: true,
    managerCanCreateCampaign: true,
    managerCanLaunchCampaign: true,
    managerCanManageTemplates: true,
    execCanViewCampaigns: true,
    execCanCreateDraft: true,
    execCanLaunchCampaign: false,
    execCanImportContacts: true,
    execCanManageTemplates: false
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/crm/whatsapp/settings')
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setData(d);
          if (d.settings?.default_country_code) setCountryCode(d.settings.default_country_code);
          if (d.settings?.timezone) setTimezone(d.settings.timezone);
          if (d.settings?.default_max_retries !== undefined) setMaxRetries(d.settings.default_max_retries);
          if (d.settings?.permissions && typeof d.settings.permissions === 'object') {
            setPermissions((prev) => ({ ...prev, ...d.settings.permissions }));
          }
        }
      });
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/crm/whatsapp/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          defaultCountryCode: countryCode,
          timezone,
          defaultMaxRetries: maxRetries,
          permissions
        })
      });
      const d = await res.json();
      onToast(d.success ? 'Campaign settings & permissions saved' : d.error || 'Failed to save', d.success ? 'ok' : 'err');
    } finally {
      setSaving(false);
    }
  };

  const conn = data?.connection || {};

  return (
    <div className="space-y-5 text-xs">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-zinc-200 p-5 space-y-3">
          <div className="font-black text-sm text-zinc-950 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" /> WhatsApp Provider Connection
          </div>
          <div className="space-y-2">
            <div className="flex justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
              <span className="text-zinc-500">Provider</span>
              <strong>{conn.provider || 'Meta WhatsApp Cloud API'}</strong>
            </div>
            <div className="flex justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
              <span className="text-zinc-500">API Status</span>
              <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                {conn.apiConfigured ? <><CheckCircle2 className="w-3.5 h-3.5" /> Connected</> : <><AlertCircle className="w-3.5 h-3.5 text-amber-600" /> Configure .env.local</>}
              </span>
            </div>
            <div className="flex justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
              <span className="text-zinc-500">WABA ID (Masked)</span>
              <strong className="font-mono">{conn.wabaIdMasked || '—'}</strong>
            </div>
            <div className="flex justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
              <span className="text-zinc-500">Phone Number ID (Masked)</span>
              <strong className="font-mono">{conn.phoneNumberIdMasked || '—'}</strong>
            </div>
            <div className="flex justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
              <span className="text-zinc-500">n8n Orchestrator</span>
              <strong>{conn.n8nOrchestratorConnected ? 'Connected (WF-18/19/20)' : 'Not Configured'}</strong>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-zinc-200 p-5 space-y-3">
          <div className="font-black text-sm text-zinc-950">Default Sending &amp; Retry Preferences</div>
          <div className="space-y-3">
            <div>
              <label className="font-bold block mb-1">Default Country Code</label>
              <input type="text" value={countryCode} onChange={(e) => setCountryCode(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
            </div>
            <div>
              <label className="font-bold block mb-1">Default Timezone</label>
              <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200 bg-white">
                <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                <option value="UTC">UTC</option>
              </select>
            </div>
            <div>
              <label className="font-bold block mb-1">Default Max Retry Attempts</label>
              <input type="number" min={0} max={5} value={maxRetries} onChange={(e) => setMaxRetries(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
            </div>
            <button type="button" onClick={handleSave} disabled={saving} className="px-5 py-2 rounded-xl bg-zinc-900 text-white font-bold cursor-pointer">
              {saving ? 'Saving...' : 'Save Settings & Permissions'}
            </button>
          </div>
        </div>
      </div>

      {/* Role-Based Campaign Permissions */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-black text-sm text-zinc-950">Campaign &amp; Role-Based Permissions</div>
            <div className="text-[11px] text-zinc-500">Control which CRM roles can create, approve, launch bulk WhatsApp campaigns, import contacts, or submit Meta templates</div>
          </div>
          <button type="button" onClick={handleSave} disabled={saving} className="px-4 py-1.5 rounded-xl bg-[#0F5A54] text-white font-bold cursor-pointer">
            {saving ? 'Saving...' : 'Save Permissions'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          {[
            { key: 'managerCanCreateCampaign', label: 'Sales Manager: Create & Edit Campaigns' },
            { key: 'managerCanLaunchCampaign', label: 'Sales Manager: Launch Bulk Broadcasts' },
            { key: 'managerCanManageTemplates', label: 'Sales Manager: Create & Submit Meta Templates' },
            { key: 'execCanViewCampaigns', label: 'Sales Executive: View Campaigns & Analytics' },
            { key: 'execCanCreateDraft', label: 'Sales Executive: Create Campaign Drafts' },
            { key: 'execCanLaunchCampaign', label: 'Sales Executive: Launch Bulk Broadcasts Directly' },
            { key: 'execCanImportContacts', label: 'Sales Executive: Import Excel / CSV Contacts' },
            { key: 'execCanManageTemplates', label: 'Sales Executive: Submit New Meta Templates' }
          ].map((perm) => (
            <label
              key={perm.key}
              className="flex items-center justify-between gap-3 p-3 rounded-xl border border-zinc-200 bg-zinc-50/70 cursor-pointer hover:bg-white"
            >
              <span className="font-semibold text-zinc-800">{perm.label}</span>
              <input
                type="checkbox"
                checked={Boolean(permissions[perm.key])}
                onChange={(e) => setPermissions((p) => ({ ...p, [perm.key]: e.target.checked }))}
                className="w-4 h-4 accent-[#0F5A54]"
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
