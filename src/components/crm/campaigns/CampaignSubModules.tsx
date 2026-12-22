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
  Layers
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
      <div className="lg:col-span-7 bg-white rounded-2xl border border-zinc-200 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black text-zinc-950">Visual Audience Segmentation Builder</h3>
            <p className="text-zinc-500 mt-0.5">Combine Contact & Real Estate filters with AND / OR logic.</p>
          </div>
          <div className="flex gap-1">
            {(['AND', 'OR'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLogic(l)}
                className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${logic === l ? 'bg-zinc-900 text-white' : 'bg-zinc-100'}`}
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
  );
}

/* =========================================================
 * 2. TEMPLATES SECTION (Tabs + Split Live Mobile Preview)
 * ========================================================= */
export function TemplatesSection({
  templates,
  onRefreshAll,
  onToast
}: {
  templates: any[];
  onRefreshAll: () => Promise<void>;
  onToast: (msg: string, type?: 'ok' | 'err') => void;
}) {
  const [tab, setTab] = useState('ALL');
  const [syncing, setSyncing] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'MARKETING' | 'UTILITY' | 'AUTHENTICATION'>('MARKETING');
  const [templateKind, setTemplateKind] = useState<'buttons' | 'simple' | 'checkout' | 'carousel'>('buttons');
  const [language, setLanguage] = useState('en_US');
  const [headerType, setHeaderType] = useState<'NONE' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT'>('NONE');
  const [headerContent, setHeaderContent] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [bodyText, setBodyText] = useState('Hello {{1}},\n\nNew opportunity at {{2}} in {{3}} starting {{4}}.');
  const [footerText, setFooterText] = useState('TrueDeal Realty • Reply STOP to opt out');
  const [buttons, setButtons] = useState<Array<{ type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE'; text: string; url?: string; phone_number?: string }>>([
    { type: 'QUICK_REPLY', text: 'View Property' },
    { type: 'QUICK_REPLY', text: 'Schedule Site Visit' }
  ]);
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
    return templates.filter((t) => {
      const st = String(t.status || 'DRAFT').toUpperCase();
      if (tab === 'ALL') return true;
      if (tab === 'ACTIVE') return st === 'APPROVED';
      return st === tab;
    });
  }, [templates, tab]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch('/api/crm/whatsapp/templates/sync', { method: 'POST' });
      const d = await res.json();
      if (d.success) {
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
    setUploadingMedia(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('propertyId', 'template-media');
      const res = await fetch('/api/admin/upload-image', { method: 'POST', body: fd });
      const d = await res.json();
      if (d.success && d.url) {
        const abs = d.url.startsWith('/') ? `https://realestate.truedeal.in${d.url}` : d.url;
        setHeaderContent(abs);
        onToast('Header media uploaded');
      } else {
        onToast(d.error || 'Media upload failed', 'err');
      }
    } finally {
      setUploadingMedia(false);
    }
  };

  const addVariableToBody = () => {
    const matches = bodyText.match(/\{\{(\d+)\}\}/g) || [];
    const nextNum = matches.length + 1;
    setBodyText((prev) => `${prev}${prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' '}{{${nextNum}}}`);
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
              .slice(0, 3)
              .map((b) => ({
                type: b.type === 'COPY_CODE' ? 'QUICK_REPLY' : b.type,
                text: b.text.trim().slice(0, 25),
                ...(b.type === 'URL' && b.url ? { url: b.url.trim() } : {}),
                ...(b.type === 'PHONE_NUMBER' && b.phone_number ? { phone_number: b.phone_number.trim() } : {})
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
      } else {
        onToast(d.error || 'Failed to save template', 'err');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white rounded-2xl border border-zinc-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {['ALL', 'ACTIVE', 'PENDING', 'REJECTED', 'DRAFT', 'PAUSED'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${tab === t ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700'}`}
            >
              {t === 'ACTIVE' ? 'Approved' : t}
            </button>
          ))}
        </div>
        <button type="button" onClick={handleSync} disabled={syncing} className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} /> Sync from Meta
        </button>
      </div>

      {/* Interakt-Style Split Layout: Left Create Template Builder, Right Sample Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-zinc-200 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
            <div>
              <div className="font-black text-sm text-zinc-950">Create New Template</div>
              <div className="text-[11px] text-zinc-500">WhatsApp Cloud API Template Builder</div>
            </div>
            <div className="flex gap-2">
              <button type="button" disabled={saving} onClick={() => handleCreate(false)} className="px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 font-bold cursor-pointer">
                Save
              </button>
              <button type="button" disabled={saving} onClick={() => handleCreate(true)} className="px-4 py-2 rounded-xl bg-[#0F5A54] hover:bg-[#0b4742] text-white font-bold cursor-pointer">
                Submit
              </button>
            </div>
          </div>

          {/* Template Category Pills */}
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

          {/* Template Type Radio Cards (Matching Interakt) */}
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

          {/* Name & Language */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="font-bold text-zinc-700 block mb-1">Template Name *</label>
              <input type="text" placeholder="e.g. baner_3bhk_launch" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
            </div>
            <div>
              <label className="font-bold text-zinc-700 block mb-1">Language</label>
              <select value={language} onChange={(e) => setLanguage(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200 bg-white">
                <option value="en_US">English (en_US)</option>
                <option value="en">English (en)</option>
                <option value="hi">Hindi (hi)</option>
              </select>
            </div>
          </div>

          {/* Header (Single template — Interakt radio options) */}
          {templateKind !== 'carousel' && (
            <div className="space-y-2">
              <div className="font-bold text-zinc-800">Header (Optional)</div>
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
              {headerType !== 'NONE' && (
                <div className="flex gap-2">
                  <input type="text" placeholder={headerType === 'TEXT' ? 'Header text...' : 'Media HTTPS URL...'} value={headerContent} onChange={(e) => setHeaderContent(e.target.value)} className="flex-1 px-3 py-2 rounded-xl border border-zinc-200" />
                  {['IMAGE', 'VIDEO', 'DOCUMENT'].includes(headerType) && (
                    <label className="px-3 py-2 rounded-xl bg-zinc-900 text-white font-bold cursor-pointer shrink-0">
                      {uploadingMedia ? '...' : 'Upload'}
                      <input type="file" accept="image/*,video/mp4,application/pdf" className="hidden" onChange={(e) => handleUploadHeaderMedia(e.target.files?.[0] || null)} />
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Body */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-bold text-zinc-700">{templateKind === 'carousel' ? 'Carousel Intro Message Body *' : 'Message Body *'}</label>
              <button type="button" onClick={addVariableToBody} className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 font-bold text-[11px] cursor-pointer">
                + Add Variable
              </button>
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

          {/* Footer */}
          {templateKind !== 'carousel' && (
            <div>
              <label className="font-bold text-zinc-700 block mb-1">Footer (Optional)</label>
              <input type="text" placeholder="Footer" value={footerText} onChange={(e) => setFooterText(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
            </div>
          )}

          {/* Interactive Buttons Builder */}
          {templateKind !== 'simple' && templateKind !== 'carousel' && (
            <div className="space-y-2 pt-2 border-t border-zinc-100">
              <div className="flex items-center justify-between">
                <span className="font-bold text-zinc-800">Buttons (Up to 3)</span>
                {buttons.length < 3 && (
                  <button
                    type="button"
                    onClick={() => setButtons((p) => [...p, { type: 'QUICK_REPLY', text: 'Contact Sales' }])}
                    className="px-2.5 py-1 rounded-lg bg-zinc-100 font-bold text-[11px] cursor-pointer"
                  >
                    + Add Button
                  </button>
                )}
              </div>
              {buttons.map((btn, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    value={btn.type}
                    onChange={(e) => setButtons((p) => p.map((x, i) => (i === idx ? { ...x, type: e.target.value as any } : x)))}
                    className="col-span-4 px-2 py-1.5 rounded-lg border border-zinc-200 bg-white"
                  >
                    <option value="QUICK_REPLY">Quick Reply</option>
                    <option value="URL">Visit Website</option>
                    <option value="PHONE_NUMBER">Call Number</option>
                    <option value="COPY_CODE">Copy Code</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Button label..."
                    value={btn.text}
                    onChange={(e) => setButtons((p) => p.map((x, i) => (i === idx ? { ...x, text: e.target.value } : x)))}
                    className="col-span-4 px-2 py-1.5 rounded-lg border border-zinc-200"
                  />
                  {btn.type === 'URL' ? (
                    <input
                      type="url"
                      placeholder="https://..."
                      value={btn.url || ''}
                      onChange={(e) => setButtons((p) => p.map((x, i) => (i === idx ? { ...x, url: e.target.value } : x)))}
                      className="col-span-3 px-2 py-1.5 rounded-lg border border-zinc-200"
                    />
                  ) : btn.type === 'PHONE_NUMBER' ? (
                    <input
                      type="text"
                      placeholder="+919373020701"
                      value={btn.phone_number || ''}
                      onChange={(e) => setButtons((p) => p.map((x, i) => (i === idx ? { ...x, phone_number: e.target.value } : x)))}
                      className="col-span-3 px-2 py-1.5 rounded-lg border border-zinc-200"
                    />
                  ) : (
                    <span className="col-span-3 text-[10px] text-zinc-400 px-1">Quick action</span>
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

        <div className="lg:col-span-5 flex flex-col items-center gap-3">
          <div className="px-3 py-1 rounded-full bg-zinc-900 text-white text-[11px] font-bold">Sample Preview</div>
          <WhatsAppMobilePreview
            templateKind={templateKind}
            headerType={templateKind === 'carousel' ? 'NONE' : headerType}
            headerContent={templateKind === 'carousel' ? null : headerContent}
            bodyText={bodyText}
            footerText={templateKind === 'carousel' ? null : footerText}
            buttons={templateKind === 'simple' || templateKind === 'carousel' ? [] : buttons}
            carouselCards={carouselCards}
          />
        </div>
      </div>

      {/* Template Table */}
      <div className="bg-white rounded-2xl border border-zinc-200 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50 border-b border-zinc-200 text-[10px] uppercase text-zinc-500">
            <tr>
              <th className="px-4 py-3">Template Name</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Language</th>
              <th className="px-4 py-3">Header</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {filtered.map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-2.5 font-bold text-zinc-900">{t.name}</td>
                <td className="px-4 py-2.5">{t.category}</td>
                <td className="px-4 py-2.5">{t.language}</td>
                <td className="px-4 py-2.5">{t.header_type || 'NONE'}</td>
                <td className="px-4 py-2.5"><CampaignStatusBadge status={t.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* =========================================================
 * 3. REPORTS SECTION
 * ========================================================= */
export function ReportsSection({ campaigns }: { campaigns: any[] }) {
  const [reportType, setReportType] = useState('Campaign Summary Report');

  const exportCsv = () => {
    const rows = [
      ['Code', 'Campaign', 'Type', 'Status', 'Eligible', 'Sent', 'Delivered', 'Read', 'Failed', 'Replied', 'Created'],
      ...campaigns.map((c) => [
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
      <div className="bg-white rounded-2xl border border-zinc-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            'Campaign Summary Report',
            'Campaign Detailed Report',
            'Delivery Report',
            'Failed Messages Report',
            'Click Tracking Report',
            'Conversion Report'
          ].map((rt) => (
            <button
              key={rt}
              type="button"
              onClick={() => setReportType(rt)}
              className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${reportType === rt ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700'}`}
            >
              {rt}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={exportCsv} className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button type="button" onClick={() => window.print()} className="px-3.5 py-2 rounded-xl bg-zinc-100 text-zinc-800 font-bold inline-flex items-center gap-1.5 cursor-pointer">
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
        </div>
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
            {campaigns.map((c) => {
              const sent = Number(c.sent_count || 0);
              const del = Number(c.delivered_count || 0);
              return (
                <tr key={c.id}>
                  <td className="px-4 py-2.5 font-bold text-zinc-900">{c.name}</td>
                  <td className="px-4 py-2.5"><CampaignStatusBadge status={c.status} /></td>
                  <td className="px-4 py-2.5">{c.eligible_recipients ?? 0}</td>
                  <td className="px-4 py-2.5">{sent}</td>
                  <td className="px-4 py-2.5">{del}</td>
                  <td className="px-4 py-2.5">{c.read_count ?? 0}</td>
                  <td className="px-4 py-2.5 text-rose-600">{c.failed_count ?? 0}</td>
                  <td className="px-4 py-2.5">{c.replied_count ?? 0}</td>
                  <td className="px-4 py-2.5 font-bold">{sent > 0 ? `${Math.round((del / sent) * 100)}%` : '0%'}</td>
                </tr>
              );
            })}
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
      <div className="bg-white rounded-2xl border border-zinc-200 p-5 space-y-3">
        <div className="font-black text-sm text-zinc-950 flex items-center gap-1.5">
          <Zap className="w-4 h-4 text-amber-600" /> Event-Based WhatsApp Automations
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
          <input type="text" placeholder="Rule Name..." value={name} onChange={(e) => setName(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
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
          <input type="number" min={0} placeholder="Delay (min)" value={delayMinutes} onChange={(e) => setDelayMinutes(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-zinc-200" />
          <button type="button" onClick={handleCreate} className="px-4 py-2 rounded-xl bg-zinc-900 text-white font-bold cursor-pointer">
            Create Rule
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-zinc-200 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50 border-b border-zinc-200 text-[10px] uppercase text-zinc-500">
            <tr>
              <th className="px-4 py-3">Rule</th>
              <th className="px-4 py-3">Trigger</th>
              <th className="px-4 py-3">Template</th>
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
                <tr key={a.id}>
                  <td className="px-4 py-2.5 font-bold text-zinc-900">{a.name}</td>
                  <td className="px-4 py-2.5">{a.trigger_event}</td>
                  <td className="px-4 py-2.5">{a.template_name || '—'}</td>
                  <td className="px-4 py-2.5">{a.delay_minutes} min</td>
                  <td className="px-4 py-2.5"><CampaignStatusBadge status={a.status} /></td>
                  <td className="px-4 py-2.5 text-right">
                    <button type="button" onClick={() => toggleStatus(a)} className="px-3 py-1 rounded-lg bg-zinc-100 font-bold cursor-pointer inline-flex items-center gap-1">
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
        }
      });
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/crm/whatsapp/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ defaultCountryCode: countryCode, timezone, defaultMaxRetries: maxRetries })
      });
      const d = await res.json();
      onToast(d.success ? 'Campaign settings saved' : d.error || 'Failed to save', d.success ? 'ok' : 'err');
    } finally {
      setSaving(false);
    }
  };

  const conn = data?.connection || {};

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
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
        <div className="font-black text-sm text-zinc-950">Default Sending & Retry Preferences</div>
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
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );
}
