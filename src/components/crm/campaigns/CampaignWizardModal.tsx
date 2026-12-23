'use client';

import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  X,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  Sparkles,
  Megaphone,
  Zap,
  Check,
  Upload,
  ShieldCheck,
  Send,
  Loader2,
  Search,
  Image as ImageIcon,
  Video,
  FileText,
  Trash2,
  RefreshCw,
  LayoutTemplate,
  Wrench
} from 'lucide-react';
import { WhatsAppMobilePreview } from './WhatsAppMobilePreview';
import { CampaignStatusBadge } from './CampaignStatusBadge';

interface CampaignWizardModalProps {
  open: boolean;
  onClose: () => void;
  templates: any[];
  segments: any[];
  properties: any[];
  contacts: any[];
  onRefreshAll: () => Promise<void>;
  onToast: (msg: string, type?: 'ok' | 'err') => void;
  onNavigateToCreateTemplate?: () => void;
}

export function CampaignWizardModal({
  open,
  onClose,
  templates,
  segments,
  properties,
  contacts,
  onRefreshAll,
  onToast,
  onNavigateToCreateTemplate
}: CampaignWizardModalProps) {
  // 'entry' = Interakt Pre-Builder Modal ("Create Campaign Image & Content")
  // 'builder' = Interakt Accordion Campaign Builder
  const [viewMode, setViewMode] = useState<'entry' | 'builder'>('entry');
  const [openSection, setOpenSection] = useState<number>(1);
  const [selectTplModalOpen, setSelectTplModalOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Entry AI Prompt
  const [aiIdea, setAiIdea] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);

  // Top Bar Campaign Name
  const [name, setName] = useState('');
  const [campaignType, setCampaignType] = useState('Property Promotion');

  // Section 1: Campaign Type
  const [campaignMode, setCampaignMode] = useState<'One-Time' | 'Ongoing' | 'API'>('One-Time');

  // Section 2: Template + Variables + Media
  const [tplSearch, setTplSearch] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [previewModalTplId, setPreviewModalTplId] = useState<string>('');
  const [syncingTpls, setSyncingTpls] = useState(false);
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [mediaType, setMediaType] = useState<'' | 'IMAGE' | 'VIDEO' | 'DOCUMENT'>('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaFileName, setMediaFileName] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [varConfig, setVarConfig] = useState<
    Record<string, { source: string; field: string; fixedText: string; fallback: string }>
  >({
    '1': { source: 'contact', field: 'customer_name', fixedText: '', fallback: 'Valued Client' },
    '2': { source: 'property', field: 'project_name', fixedText: '', fallback: 'TrueDeal Exclusive' },
    '3': { source: 'contact', field: 'location', fixedText: '', fallback: 'Pune' },
    '4': { source: 'property', field: 'property_type', fixedText: '', fallback: 'Luxury Space' },
    '5': { source: 'property', field: 'property_price', fixedText: '', fallback: 'On Request' },
    '6': { source: 'employee', field: 'assigned_employee', fixedText: '', fallback: 'TrueDeal Desk' }
  });

  // Section 3: Audience
  const [audienceMethod, setAudienceMethod] = useState<'csv' | 'manual' | 'segment' | 'filters'>('filters');
  const [selectedContactIds, setSelectedContactIds] = useState<number[]>([]);
  const [excludedContactIds] = useState<number[]>([]);
  const [contactSearch, setContactSearch] = useState('');
  const [selectedSegmentId, setSelectedSegmentId] = useState('');
  const [manualPhonesText, setManualPhonesText] = useState('');
  const [fCity, setFCity] = useState('');
  const [fPropertyType, setFPropertyType] = useState('');
  const [fBudgetMin, setFBudgetMin] = useState('');
  const [fBudgetMax, setFBudgetMax] = useState('');
  const [fLeadStatus, setFLeadStatus] = useState('');
  const [fTags, setFTags] = useState('');
  const [audienceTagToApply, setAudienceTagToApply] = useState('');
  const [csvFileName, setCsvFileName] = useState('');
  const [uploadingCsv, setUploadingCsv] = useState(false);
  const [allEligible, setAllEligible] = useState(true);
  const [audienceEval, setAudienceEval] = useState<any>(null);
  const [evaluating, setEvaluating] = useState(false);

  // Section 4: Schedule
  const [scheduleMode, setScheduleMode] = useState<'now' | 'schedule'>('now');
  const [schedDate, setSchedDate] = useState('');
  const [schedTime, setSchedTime] = useState('10:30');
  const [timezone, setTimezone] = useState('Asia/Kolkata');

  // Section 5-8: Advanced Settings (Recommended)
  const [replyHandling, setReplyHandling] = useState('assign_to_owner');
  const [optOutEnabled, setOptOutEnabled] = useState(true);
  const [retryEnabled, setRetryEnabled] = useState(true);
  const [maxRetries, setMaxRetries] = useState(2);
  const [retryInterval, setRetryInterval] = useState(15);
  const [ctaTracking, setCtaTracking] = useState(true);
  const [utmSource, setUtmSource] = useState('whatsapp_campaign');
  const [utmMedium, setUtmMedium] = useState('whatsapp');
  const [conversionTracking, setConversionTracking] = useState(true);
  const [fallbackChannel, setFallbackChannel] = useState('none');
  const [internalNotes, setInternalNotes] = useState('');

  const selectedTemplate = useMemo(
    () => templates.find((t) => String(t.id) === String(selectedTemplateId)) || null,
    [templates, selectedTemplateId]
  );

  const modalPreviewTemplate = useMemo(
    () => templates.find((t) => String(t.id) === String(previewModalTplId)) || null,
    [templates, previewModalTplId]
  );

  const selectedProperty = useMemo(
    () => properties.find((p) => String(p.id) === String(selectedPropertyId)) || null,
    [properties, selectedPropertyId]
  );

  const filteredTemplates = useMemo(() => {
    const q = tplSearch.trim().toLowerCase();
    return templates.filter((t) => {
      if (!q) return true;
      return String(t.name || '').toLowerCase().includes(q) || String(t.category || '').toLowerCase().includes(q);
    });
  }, [templates, tplSearch]);

  const filteredContactsList = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    return contacts.filter((c) => {
      if (!c.marketing_consent || c.opted_out || c.is_suppressed) return false;
      if (!q) return true;
      return (
        String(c.full_name || '').toLowerCase().includes(q) ||
        String(c.whatsapp_number || '').includes(q) ||
        String(c.city || '').toLowerCase().includes(q)
      );
    });
  }, [contacts, contactSearch]);

  const previewBody = useMemo(() => {
    const raw = selectedTemplate?.body_text || '';
    if (!raw) return '';
    const sampleContact = audienceEval?.previewEligible?.[0];
    const samples: Record<string, string> = {
      customer_name: sampleContact?.name || 'Rahul Mehta',
      project_name: selectedProperty?.title || sampleContact?.propertyInterest || 'Baner Sky Residences',
      location: selectedProperty?.locality || sampleContact?.location || 'Baner, Pune',
      property_type: selectedProperty?.configuration || sampleContact?.bhk || '3 BHK Luxury',
      property_price: selectedProperty?.priceFormatted || sampleContact?.budget || '₹1.45 Cr',
      property_url: selectedProperty ? `https://realestate.truedeal.in/properties/${selectedProperty.slug || selectedProperty.id}` : 'https://realestate.truedeal.in',
      assigned_employee: sampleContact?.assignedTo || 'TrueDeal Advisory'
    };
    return raw.replace(/\{\{(\d+)\}\}/g, (_m: string, num: string) => {
      const cfg = varConfig[num];
      if (!cfg) return `{{${num}}}`;
      if (cfg.source === 'fixed') return cfg.fixedText || cfg.fallback || `{{${num}}}`;
      return samples[cfg.field] || cfg.fallback || `{{${num}}}`;
    });
  }, [selectedTemplate, varConfig, selectedProperty, audienceEval]);

  if (!open) return null;

  const handleClose = () => {
    setViewMode('entry');
    setOpenSection(1);
    onClose();
  };

  const handleGenerateCampaignAi = async () => {
    if (!aiIdea.trim()) {
      onToast('Describe your campaign idea first', 'err');
      return;
    }
    setAiGenerating(true);
    try {
      const res = await fetch('/api/crm/whatsapp/templates/ai-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiIdea.trim(), category: 'MARKETING' })
      });
      const d = await res.json();
      if (d.success && d.draft) {
        setName(d.draft.name?.replace(/_/g, ' ') || aiIdea.trim().slice(0, 40));
        setInternalNotes(`AI Idea: ${aiIdea.trim()}\nSuggested Copy:\n${d.draft.bodyText || ''}`);
        setViewMode('builder');
        setOpenSection(2);
        setSelectTplModalOpen(true);
        onToast('Campaign initialized! Choose an approved template to send.');
      }
    } finally {
      setAiGenerating(false);
    }
  };

  const handleSyncTemplates = async () => {
    setSyncingTpls(true);
    try {
      const res = await fetch('/api/crm/whatsapp/templates/sync', { method: 'POST' });
      const d = await res.json();
      if (d.success) {
        await onRefreshAll();
        onToast(`Refreshed ${d.syncedCount} templates from Meta`);
      } else {
        onToast(d.error || 'Refresh failed', 'err');
      }
    } finally {
      setSyncingTpls(false);
    }
  };

  const handleUploadMedia = async (file: File | null) => {
    if (!file) return;
    const lowerName = (file.name || '').toLowerCase();
    const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm|3gp)$/.test(lowerName);
    const isImage = file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|svg)$/.test(lowerName);
    setUploadingMedia(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('propertyId', 'campaign-media');
      const res = await fetch('/api/admin/upload-image', { method: 'POST', body: fd });
      const rawText = await res.text();
      let data: any = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        data = { success: false, error: res.status === 413 ? 'File exceeds server upload limit (413)' : `Upload failed (HTTP ${res.status})` };
      }
      if (res.ok && data?.success && data.url) {
        const abs = data.url.startsWith('/') ? `https://realestate.truedeal.in${data.url}` : data.url;
        const detectedType = data.mediaType || (isVideo ? 'VIDEO' : isImage ? 'IMAGE' : 'DOCUMENT');
        setMediaType(detectedType);
        setMediaUrl(abs);
        setMediaFileName(file.name);
        onToast(`${detectedType} uploaded successfully`);
      } else {
        onToast(data?.error || `Upload failed (HTTP ${res.status})`, 'err');
      }
    } catch (err: any) {
      onToast(err?.message || 'Network error while uploading file', 'err');
    } finally {
      setUploadingMedia(false);
    }
  };

  const buildAudienceFilters = (overrideSelectedIds?: number[]) => {
    if (audienceMethod === 'segment') {
      if (selectedSegmentId) {
        const seg = segments.find((s) => String(s.id) === selectedSegmentId);
        if (seg?.filters) {
          const parsed = typeof seg.filters === 'string' ? JSON.parse(seg.filters) : seg.filters;
          return { ...parsed, excludedContactIds };
        }
      }
      return { allEligible: false, selectedContactIds: [], excludedContactIds };
    }
    if (audienceMethod === 'manual' || audienceMethod === 'csv') {
      return {
        allEligible: false,
        selectedContactIds: overrideSelectedIds ?? selectedContactIds,
        excludedContactIds,
        excludeInvalid: true,
        excludeDuplicates: true,
        excludeOptedOut: true,
        excludeNoConsent: true,
        excludeSuppressed: true
      };
    }
    return {
      allEligible: audienceMethod === 'filters' ? allEligible : false,
      excludedContactIds,
      city: fCity || undefined,
      propertyType: fPropertyType || undefined,
      budgetMin: fBudgetMin || undefined,
      budgetMax: fBudgetMax || undefined,
      leadStatus: fLeadStatus || undefined,
      tags: fTags ? fTags.split(',').map((t) => t.trim()).filter(Boolean) : undefined,
      excludeInvalid: true,
      excludeDuplicates: true,
      excludeOptedOut: true,
      excludeNoConsent: true,
      excludeSuppressed: true
    };
  };

  const handleEvaluateAudience = async (overrideSelectedIds?: number[]) => {
    setEvaluating(true);
    try {
      const res = await fetch('/api/crm/contacts/segments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filters: buildAudienceFilters(overrideSelectedIds) })
      });
      const data = await res.json();
      if (data.success) setAudienceEval(data);
    } finally {
      setEvaluating(false);
    }
  };

  const handleCsvAudienceUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingCsv(true);
    setCsvFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });
      const applyTags = audienceTagToApply.split(',').map((t) => t.trim()).filter(Boolean);
      const addedIds: number[] = [];

      for (const row of rows) {
        let phone = '';
        for (const [k, v] of Object.entries(row)) {
          const lk = k.toLowerCase().replace(/[^a-z0-9]/g, '');
          const s = String(v ?? '').trim();
          if (!s) continue;
          if (['whatsappnumber', 'whatsapp', 'phone', 'phonenumber', 'mobile', 'mobilenumber', 'contact', 'contactno', 'mob', 'ph', 'number', 'numbers', 'tel'].includes(lk)) {
            phone = s;
            break;
          }
        }
        if (!phone) {
          for (const v of Object.values(row)) {
            const s = String(v ?? '').trim();
            const digits = s.replace(/\D/g, '');
            if (digits.length >= 10 && digits.length <= 15) {
              phone = s;
              break;
            }
          }
        }
        if (!phone) continue;

        let fullName = '';
        for (const [k, v] of Object.entries(row)) {
          const lk = k.toLowerCase().replace(/[^a-z0-9]/g, '');
          const s = String(v ?? '').trim();
          if (!s || s === phone) continue;
          if (['fullname', 'name', 'customername', 'contactname', 'customer', 'client', 'buyer', 'lead'].includes(lk)) {
            fullName = s;
            break;
          }
        }
        const rowTags = String(row['Tags'] || row['tags'] || '').split(',').map((t) => t.trim()).filter(Boolean);
        const mergedTags = Array.from(new Set([...rowTags, ...applyTags]));
        const r = await fetch('/api/crm/contacts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName,
            whatsappNumber: phone,
            email: row['Email'] || row['email'] || undefined,
            city: row['City'] || row['city'] || undefined,
            tags: mergedTags,
            marketingConsent: true,
            consentSource: `Campaign CSV (${file.name})`
          })
        });
        const d = await r.json().catch(() => null);
        if (d?.success && d?.contact?.id) addedIds.push(d.contact.id);
      }

      const uniqueAdded = Array.from(new Set(addedIds));
      setSelectedContactIds(uniqueAdded);
      await onRefreshAll();
      await handleEvaluateAudience(uniqueAdded);
      onToast(`Imported & selected ${uniqueAdded.length} contacts`);
    } finally {
      setUploadingCsv(false);
    }
  };

  const handleManualQuickImport = async () => {
    const lines = manualPhonesText.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
    if (!lines.length) return;
    const applyTags = audienceTagToApply.split(',').map((t) => t.trim()).filter(Boolean);
    const addedIds: number[] = [];
    for (const ph of lines) {
      const r = await fetch('/api/crm/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: '',
          whatsappNumber: ph,
          tags: applyTags,
          marketingConsent: true,
          consentSource: 'Campaign Manual Entry'
        })
      });
      const d = await r.json().catch(() => null);
      if (d?.success && d?.contact?.id) addedIds.push(d.contact.id);
    }
    const nextIds = Array.from(new Set([...selectedContactIds, ...addedIds]));
    setSelectedContactIds(nextIds);
    setManualPhonesText('');
    await onRefreshAll();
    await handleEvaluateAudience(nextIds);
    onToast(`Added & selected ${addedIds.length} contacts`);
  };

  const handleSaveOrLaunch = async (asDraft: boolean) => {
    const finalName = name.trim() || `WhatsApp Campaign ${new Date().toLocaleDateString()}`;
    if (scheduleMode === 'schedule' && !asDraft) {
      if (!schedDate) {
        onToast('Select a schedule date', 'err');
        return;
      }
      const targetTs = new Date(`${schedDate}T${schedTime || '10:30'}:00+05:30`).getTime();
      if (targetTs <= Date.now()) {
        onToast('Scheduled time cannot be in the past', 'err');
        return;
      }
    }

    setSubmitting(true);
    try {
      const scheduledAt =
        scheduleMode === 'schedule' && schedDate
          ? new Date(`${schedDate}T${schedTime || '10:30'}:00+05:30`).toISOString()
          : null;

      const variableMapping: Record<string, string> = {};
      for (const [k, cfg] of Object.entries(varConfig)) {
        variableMapping[k] = cfg.source === 'fixed' ? cfg.fixedText || cfg.fallback : cfg.field;
      }

      const createRes = await fetch('/api/crm/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: finalName,
          campaignType,
          campaignMode,
          templateId: selectedTemplateId ? Number(selectedTemplateId) : null,
          templateName: selectedTemplate?.name || null,
          audienceFilters: buildAudienceFilters(),
          variableMapping,
          propertyId: selectedPropertyId ? Number(selectedPropertyId) : null,
          mediaType: mediaType || null,
          mediaUrl: mediaUrl.trim() || null,
          scheduleMode,
          scheduledAt,
          timezone,
          retryEnabled,
          maxRetries,
          retryIntervalMinutes: retryInterval,
          replyHandling,
          optOutEnabled,
          ctaTracking,
          utmParams: { source: utmSource, medium: utmMedium },
          conversionTracking,
          internalNotes: `${fallbackChannel !== 'none' ? `Fallback: ${fallbackChannel}\n` : ''}${internalNotes}`
        })
      });
      const createData = await createRes.json();
      if (!createRes.ok || !createData.success) {
        throw new Error(createData.error || 'Failed to create campaign');
      }

      if (!asDraft) {
        const startRes = await fetch(`/api/crm/campaigns/${createData.campaign.id}/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });
        const startData = await startRes.json();
        if (!startRes.ok || !startData.success) {
          throw new Error(startData.error || 'Failed to start campaign');
        }
      }

      setConfirmOpen(false);
      handleClose();
      setName('');
      await onRefreshAll();
      onToast(asDraft ? 'Campaign saved as Draft' : scheduleMode === 'schedule' ? 'Campaign scheduled' : 'Campaign is Live!');
    } catch (err: any) {
      onToast(err?.message || 'Campaign action failed', 'err');
    } finally {
      setSubmitting(false);
    }
  };

  /* ============================================================================
   * SCREEN 1: INTERAKT PRE-BUILDER LAUNCH MODAL ("Create Campaign Image & Content")
   * ============================================================================ */
  if (viewMode === 'entry') {
    const ideaChips = [
      'New Property Launch',
      'Promotional Offer Alert',
      'Site Visit Invitation',
      'Open House Event',
      'Feedback Request',
      'Follow-up Reminder',
      'Welcome Introduction'
    ];

    return (
      <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl relative space-y-6">
          <button
            type="button"
            onClick={handleClose}
            className="absolute right-5 top-5 p-2 rounded-full hover:bg-zinc-100 text-zinc-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="text-center space-y-1.5">
            <div className="w-10 h-10 rounded-2xl bg-zinc-900 text-white flex items-center justify-center mx-auto mb-2">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-black text-zinc-950">Create Campaign Image &amp; Content</h3>
            <p className="text-xs text-zinc-500">Describe your campaign idea &amp; AI will generate the content, or choose a template below</p>
          </div>

          <textarea
            rows={3}
            value={aiIdea}
            onChange={(e) => setAiIdea(e.target.value)}
            placeholder="e.g. Launching 3 BHK Luxury Residences in Baner starting ₹1.45 Cr with rooftop amenities..."
            className="w-full px-4 py-3 rounded-2xl border border-zinc-200 text-xs focus:outline-none focus:ring-2 focus:ring-zinc-900"
          />

          <div className="flex flex-wrap justify-center gap-1.5">
            {ideaChips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setAiIdea(chip)}
                className="px-3 py-1.5 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-[11px] font-semibold cursor-pointer transition"
              >
                {chip}
              </button>
            ))}
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              disabled={aiGenerating}
              onClick={handleGenerateCampaignAi}
              className="px-6 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-60"
            >
              {aiGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Generate Campaign with AI
            </button>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-zinc-400 font-bold">
            <div className="flex-1 h-px bg-zinc-200" />
            <span>OR</span>
            <div className="flex-1 h-px bg-zinc-200" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setViewMode('builder');
                setOpenSection(2);
                setSelectTplModalOpen(true);
              }}
              className="p-4 rounded-2xl border border-zinc-200 hover:border-zinc-900 hover:bg-zinc-50 flex items-center gap-3 text-left cursor-pointer transition"
            >
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <LayoutTemplate className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-black text-zinc-950">Use Active Template</div>
                <div className="text-[11px] text-zinc-500">Pick from approved templates</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setViewMode('builder');
                setOpenSection(1);
              }}
              className="p-4 rounded-2xl border border-zinc-200 hover:border-zinc-900 hover:bg-zinc-50 flex items-center gap-3 text-left cursor-pointer transition"
            >
              <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                <Wrench className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-black text-zinc-950">Build a Campaign from Scratch</div>
                <div className="text-[11px] text-zinc-500">Build manually, full control</div>
              </div>
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ============================================================================
   * SCREEN 2: INTERAKT ACCORDION CAMPAIGN BUILDER
   * ============================================================================ */
  const AccordionHeader = ({
    num,
    title,
    subtitle,
    completed
  }: {
    num: number;
    title: string;
    subtitle?: string;
    completed?: boolean;
  }) => {
    const isOpen = openSection === num;
    return (
      <button
        type="button"
        onClick={() => setOpenSection(isOpen ? 0 : num)}
        className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-zinc-50/70 transition"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-6 h-6 rounded-full text-[11px] font-black flex items-center justify-center shrink-0 ${
              completed ? 'bg-emerald-600 text-white' : isOpen ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-600'
            }`}
          >
            {completed ? <Check className="w-3.5 h-3.5" /> : num}
          </span>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-zinc-900">{title}</div>
            {subtitle && !isOpen && <div className="text-[11px] text-zinc-500 truncate mt-0.5">{subtitle}</div>}
          </div>
        </div>
        {isOpen ? <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />}
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-50 h-dvh w-screen bg-[#F8FAFC] flex flex-col overflow-hidden">
      {/* Interakt Top Bar: <- | Enter Campaign Name | Eligible Count | Save as Draft | Go Live */}
      <div className="px-4 sm:px-6 py-3 border-b border-zinc-200 bg-white flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 flex-1 max-w-md">
          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-xl hover:bg-zinc-100 text-zinc-700 cursor-pointer shrink-0"
            title="Back to Campaigns"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter Campaign Name"
            className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 text-xs sm:text-sm font-semibold text-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-50 border border-zinc-200 text-[11px] text-zinc-600">
            <span>Eligible Contacts:</span>
            <strong className="text-zinc-950">{audienceEval?.eligibleCount ?? '—'}</strong>
          </div>
          <div className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-50 border border-zinc-200 text-[11px] text-zinc-600">
            <span>Est. Meta Cost:</span>
            <strong className="text-zinc-950">
              {audienceEval?.eligibleCount
                ? `₹${(audienceEval.eligibleCount * (String(selectedTemplate?.category || 'MARKETING').toUpperCase() === 'UTILITY' ? 0.12 : 0.78)).toFixed(2)}`
                : '--'}
            </strong>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSaveOrLaunch(true)}
            className="px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-bold cursor-pointer"
          >
            Save as Draft
          </button>
          <button
            type="button"
            disabled={submitting || !selectedTemplateId}
            onClick={() => setConfirmOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#0F5A54] hover:bg-[#0b4742] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {scheduleMode === 'schedule' ? 'Schedule' : 'Go Live'}
          </button>
        </div>
      </div>

      {/* 2-Column Main Workspace: Left Accordion Steps + Right Persistent Live Mobile Preview */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 text-xs">
          <div className="max-w-3xl mx-auto space-y-3">
            {/* 1. Choose your campaign type */}
            <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-2xs">
              <AccordionHeader
                num={1}
                title="Choose your campaign type"
                subtitle={`${campaignMode} Campaign • ${campaignType}`}
                completed={openSection > 1}
              />
              {openSection === 1 && (
                <div className="px-5 pb-5 pt-2 border-t border-zinc-100 space-y-4">
                  <div className="text-[11px] font-bold text-zinc-500">Campaign Type</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label
                      className={`p-4 rounded-2xl border-2 flex items-start justify-between gap-3 cursor-pointer transition ${
                        campaignMode === 'One-Time' ? 'border-[#0F5A54] bg-[#0F5A54]/5' : 'border-zinc-200'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <Megaphone className="w-4 h-4 text-zinc-700 mt-0.5 shrink-0" />
                        <div>
                          <div className="font-black text-zinc-950">One Time Campaign</div>
                          <div className="text-[11px] text-zinc-500 mt-0.5">Send a one-time broadcast notification to many customers at once.</div>
                        </div>
                      </div>
                      <input type="radio" checked={campaignMode === 'One-Time'} onChange={() => setCampaignMode('One-Time')} className="accent-[#0F5A54] mt-1" />
                    </label>

                    <label
                      className={`p-4 rounded-2xl border-2 flex items-start justify-between gap-3 cursor-pointer transition ${
                        campaignMode === 'Ongoing' ? 'border-[#0F5A54] bg-[#0F5A54]/5' : 'border-zinc-200'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <Zap className="w-4 h-4 text-zinc-700 mt-0.5 shrink-0" />
                        <div>
                          <div className="font-black text-zinc-950">Ongoing Campaign</div>
                          <div className="text-[11px] text-zinc-500 mt-0.5">Set notifications to be sent upon the occurrence of a CRM trigger.</div>
                        </div>
                      </div>
                      <input type="radio" checked={campaignMode === 'Ongoing'} onChange={() => setCampaignMode('Ongoing')} className="accent-[#0F5A54] mt-1" />
                    </label>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <select
                      value={campaignType}
                      onChange={(e) => setCampaignType(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-zinc-200 bg-white text-xs"
                    >
                      {['Property Promotion', 'New Project Launch', 'Residential Property Campaign', 'Commercial Property Campaign', 'Site Visit Invitation', 'Follow-up Campaign'].map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setOpenSection(2)}
                      className="px-5 py-2 rounded-xl bg-[#0F5A54] text-white font-bold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Choose your message template */}
            <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-2xs">
              <AccordionHeader
                num={2}
                title="Choose your message template"
                subtitle={selectedTemplate ? `${selectedTemplate.name} (${selectedTemplate.category} • ${selectedTemplate.language})` : 'Click to select an approved template'}
                completed={Boolean(selectedTemplateId)}
              />
              {openSection === 2 && (
                <div className="px-5 pb-5 pt-3 border-t border-zinc-100 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                    <div>
                      <div className="font-bold text-zinc-900">{selectedTemplate ? selectedTemplate.name : 'No template selected'}</div>
                      <div className="text-[11px] text-zinc-500">
                        {selectedTemplate ? `${selectedTemplate.category} • ${selectedTemplate.language} • ${selectedTemplate.status}` : 'Select an approved WhatsApp template'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewModalTplId(selectedTemplateId);
                        setSelectTplModalOpen(true);
                      }}
                      className="px-4 py-2 rounded-xl bg-zinc-900 text-white font-bold cursor-pointer"
                    >
                      {selectedTemplate ? 'Change Template' : 'Select Template'}
                    </button>
                  </div>

                  {/* Media Upload & Property Context */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-zinc-700 block mb-1">Link Property (Optional)</label>
                      <select value={selectedPropertyId} onChange={(e) => setSelectedPropertyId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200 bg-white">
                        <option value="">-- Use Contact / Lead Values --</option>
                        {properties.map((p) => (
                          <option key={p.id} value={p.id}>#{p.id} • {p.title}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="font-bold text-zinc-700 block mb-1">Header Media Type</label>
                      <div className="flex gap-1.5">
                        {[
                          { id: '' as const, label: 'None' },
                          { id: 'IMAGE' as const, label: 'Photo', icon: ImageIcon },
                          { id: 'VIDEO' as const, label: 'Video', icon: Video },
                          { id: 'DOCUMENT' as const, label: 'PDF', icon: FileText }
                        ].map((mt) => (
                          <button
                            key={mt.label}
                            type="button"
                            onClick={() => setMediaType(mt.id)}
                            className={`px-2.5 py-2 rounded-xl font-bold inline-flex items-center gap-1 cursor-pointer ${
                              mediaType === mt.id ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700'
                            }`}
                          >
                            {mt.icon && <mt.icon className="w-3 h-3" />}
                            {mt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {mediaType !== '' && (
                    <div
                      onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                      onDragLeave={() => setDragActive(false)}
                      onDrop={(e) => { e.preventDefault(); setDragActive(false); handleUploadMedia(e.dataTransfer.files?.[0] || null); }}
                      className={`border-2 border-dashed rounded-2xl p-4 text-center ${dragActive ? 'border-emerald-500 bg-emerald-50/40' : 'border-zinc-300 bg-zinc-50/60'}`}
                    >
                      {uploadingMedia ? (
                        <div className="text-emerald-700 font-bold">Uploading media...</div>
                      ) : (
                        <div className="space-y-2">
                          <div className="font-bold text-zinc-800">
                            Drag & drop {mediaType} here or{' '}
                            <label className="text-[#0F5A54] hover:underline cursor-pointer">
                              Browse File
                              <input type="file" accept="image/*,video/mp4,application/pdf" className="hidden" onChange={(e) => handleUploadMedia(e.target.files?.[0] || null)} />
                            </label>
                          </div>
                          <div className="flex gap-2">
                            <input type="url" placeholder="Or paste public HTTPS URL..." value={mediaUrl} onChange={(e) => setMediaUrl(e.target.value)} className="flex-1 px-3 py-1.5 rounded-xl border border-zinc-200 bg-white" />
                            {mediaUrl && (
                              <button type="button" onClick={() => { setMediaUrl(''); setMediaFileName(''); }} className="p-2 text-rose-600 cursor-pointer">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          {mediaFileName && <div className="text-[11px] text-emerald-700 font-semibold">Attached: {mediaFileName}</div>}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Variable Mapping */}
                  <div className="space-y-2">
                    <div className="font-bold text-zinc-800">Template Variables Mapping</div>
                    {['1', '2', '3', '4', '5', '6'].map((num) => {
                      const cfg = varConfig[num];
                      return (
                        <div key={num} className="grid grid-cols-12 gap-2 items-center">
                          <span className="col-span-2 font-mono font-bold text-zinc-700">{`{{${num}}}`}</span>
                          <select value={cfg.source} onChange={(e) => setVarConfig((p) => ({ ...p, [num]: { ...p[num], source: e.target.value } }))} className="col-span-3 px-2 py-1.5 rounded-lg border border-zinc-200 bg-white">
                            <option value="contact">Contact</option>
                            <option value="lead">Lead</option>
                            <option value="property">Property</option>
                            <option value="employee">Employee</option>
                            <option value="fixed">Fixed Text</option>
                          </select>
                          {cfg.source === 'fixed' ? (
                            <input type="text" placeholder="Fixed text..." value={cfg.fixedText} onChange={(e) => setVarConfig((p) => ({ ...p, [num]: { ...p[num], fixedText: e.target.value } }))} className="col-span-4 px-2 py-1.5 rounded-lg border border-zinc-200" />
                          ) : (
                            <select value={cfg.field} onChange={(e) => setVarConfig((p) => ({ ...p, [num]: { ...p[num], field: e.target.value } }))} className="col-span-4 px-2 py-1.5 rounded-lg border border-zinc-200 bg-white">
                              <option value="customer_name">Customer Name</option>
                              <option value="project_name">Project / Property</option>
                              <option value="location">Location</option>
                              <option value="property_type">Property Type</option>
                              <option value="property_price">Property Budget</option>
                              <option value="property_url">Property URL</option>
                              <option value="assigned_employee">Sales Executive</option>
                            </select>
                          )}
                          <input type="text" placeholder="Fallback" value={cfg.fallback} onChange={(e) => setVarConfig((p) => ({ ...p, [num]: { ...p[num], fallback: e.target.value } }))} className="col-span-3 px-2 py-1.5 rounded-lg border border-zinc-200" />
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex justify-end">
                    <button type="button" onClick={() => { setOpenSection(3); handleEvaluateAudience(); }} className="px-5 py-2 rounded-xl bg-[#0F5A54] text-white font-bold cursor-pointer">
                      Save &amp; Continue
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Choose your audience */}
            <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-2xs">
              <AccordionHeader
                num={3}
                title="Choose your audience"
                subtitle={audienceEval ? `Eligible: ${audienceEval.eligibleCount} • Excluded: ${audienceEval.excludedCount}` : 'Upload CSV, select contacts, or filter by tags'}
                completed={Boolean(audienceEval?.eligibleCount)}
              />
              {openSection === 3 && (
                <div className="px-5 pb-5 pt-3 border-t border-zinc-100 space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'csv' as const, label: 'Upload CSV / Excel' },
                      { id: 'manual' as const, label: `Enter / Select Contacts (${selectedContactIds.length})` },
                      { id: 'segment' as const, label: `Select Existing Audience (${segments.length})` },
                      { id: 'filters' as const, label: 'Advanced Contact Filters' }
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setAudienceMethod(m.id)}
                        className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                          audienceMethod === m.id ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {audienceMethod === 'csv' && (
                    <div className="space-y-3">
                      <input
                        type="text"
                        value={audienceTagToApply}
                        onChange={(e) => setAudienceTagToApply(e.target.value)}
                        placeholder="Apply Tag to uploaded contacts (optional)"
                        className="w-full px-3 py-2 rounded-xl border border-zinc-200"
                      />
                      <div className="border-2 border-dashed border-zinc-300 rounded-2xl p-5 text-center bg-zinc-50/60">
                        {uploadingCsv ? (
                          <span className="font-bold text-emerald-700">Importing contacts...</span>
                        ) : (
                          <>
                            <Upload className="w-5 h-5 text-zinc-400 mx-auto mb-1" />
                            <label className="font-bold text-[#0F5A54] hover:underline cursor-pointer">
                              Upload any Excel / CSV (.xlsx, .xls, .csv)
                              <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={(e) => handleCsvAudienceUpload(e.target.files?.[0] || null)} />
                            </label>
                            {csvFileName && <div className="text-[11px] text-emerald-700 mt-1">{csvFileName} ({selectedContactIds.length} selected)</div>}
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {audienceMethod === 'manual' && (
                    <div className="space-y-2.5">
                      <div className="flex gap-2">
                        <input type="text" value={contactSearch} onChange={(e) => setContactSearch(e.target.value)} placeholder="Search consenting contacts..." className="flex-1 px-3 py-2 rounded-xl border border-zinc-200" />
                        <button type="button" onClick={() => setSelectedContactIds(filteredContactsList.map((c) => c.id))} className="px-3 py-2 rounded-xl bg-zinc-100 font-bold cursor-pointer">
                          Select All ({filteredContactsList.length})
                        </button>
                      </div>
                      <div className="max-h-48 overflow-y-auto border border-zinc-200 rounded-xl divide-y divide-zinc-100">
                        {filteredContactsList.map((c) => (
                          <label key={c.id} className="px-3 py-2 flex items-center justify-between cursor-pointer hover:bg-zinc-50">
                            <span className="flex items-center gap-2">
                              <input type="checkbox" checked={selectedContactIds.includes(c.id)} onChange={(e) => setSelectedContactIds((p) => (e.target.checked ? [...p, c.id] : p.filter((x) => x !== c.id)))} />
                              <span className="font-semibold">{c.full_name || c.whatsapp_number}</span>
                              <span className="text-zinc-500">{c.whatsapp_number}</span>
                            </span>
                            <span className="text-zinc-400">{c.city || '—'}</span>
                          </label>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input type="text" value={manualPhonesText} onChange={(e) => setManualPhonesText(e.target.value)} placeholder="Or enter numbers (+919822012345, ...)" className="flex-1 px-3 py-2 rounded-xl border border-zinc-200" />
                        <button type="button" onClick={handleManualQuickImport} className="px-4 py-2 rounded-xl bg-zinc-900 text-white font-bold cursor-pointer">Add</button>
                      </div>
                    </div>
                  )}

                  {audienceMethod === 'segment' && (
                    <div className="space-y-2">
                      <select value={selectedSegmentId} onChange={(e) => setSelectedSegmentId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200 bg-white">
                        <option value="">-- Choose Saved Audience --</option>
                        {segments.map((s) => (
                          <option key={s.id} value={s.id}>{s.name} ({s.estimated_count ?? 0})</option>
                        ))}
                      </select>
                      <input type="text" value={fTags} onChange={(e) => setFTags(e.target.value)} placeholder="Optional tag filter (comma separated)" className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
                    </div>
                  )}

                  {audienceMethod === 'filters' && (
                    <div className="space-y-2.5">
                      <label className="inline-flex items-center gap-2 font-bold">
                        <input type="checkbox" checked={allEligible} onChange={(e) => setAllEligible(e.target.checked)} />
                        <span>All Eligible Opted-In Contacts</span>
                      </label>
                      {!allEligible && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input type="text" placeholder="City" value={fCity} onChange={(e) => setFCity(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                          <input type="text" placeholder="Property Type" value={fPropertyType} onChange={(e) => setFPropertyType(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                          <input type="text" placeholder="Lead Status" value={fLeadStatus} onChange={(e) => setFLeadStatus(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                          <input type="number" placeholder="Budget Min (₹)" value={fBudgetMin} onChange={(e) => setFBudgetMin(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                          <input type="number" placeholder="Budget Max (₹)" value={fBudgetMax} onChange={(e) => setFBudgetMax(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                          <input type="text" placeholder="Tags (comma separated)" value={fTags} onChange={(e) => setFTags(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => handleEvaluateAudience()} className="px-4 py-2 rounded-xl bg-zinc-900 text-white font-bold cursor-pointer">
                        {evaluating ? 'Calculating...' : 'Calculate Eligible Audience'}
                      </button>
                      {audienceEval && (
                        <span className="font-bold text-emerald-700">
                          {audienceEval.eligibleCount} Eligible ({audienceEval.excludedCount} Excluded)
                        </span>
                      )}
                    </div>
                    <button type="button" onClick={() => setOpenSection(4)} className="px-5 py-2 rounded-xl bg-[#0F5A54] text-white font-bold cursor-pointer">
                      Save
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 4. Schedule your message */}
            <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-2xs">
              <AccordionHeader
                num={4}
                title="Schedule your message"
                subtitle={scheduleMode === 'now' ? 'Send Immediately' : `${schedDate || 'Select date'} ${schedTime} (${timezone})`}
                completed={openSection > 4}
              />
              {openSection === 4 && (
                <div className="px-5 pb-5 pt-3 border-t border-zinc-100 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className={`p-3.5 rounded-xl border-2 cursor-pointer ${scheduleMode === 'now' ? 'border-[#0F5A54] bg-[#0F5A54]/5' : 'border-zinc-200'}`}>
                      <input type="radio" checked={scheduleMode === 'now'} onChange={() => setScheduleMode('now')} className="mr-2 accent-[#0F5A54]" />
                      <strong className="text-zinc-900">Send Immediately</strong>
                    </label>
                    <label className={`p-3.5 rounded-xl border-2 cursor-pointer ${scheduleMode === 'schedule' ? 'border-[#0F5A54] bg-[#0F5A54]/5' : 'border-zinc-200'}`}>
                      <input type="radio" checked={scheduleMode === 'schedule'} onChange={() => setScheduleMode('schedule')} className="mr-2 accent-[#0F5A54]" />
                      <strong className="text-zinc-900">Schedule for Later</strong>
                    </label>
                  </div>
                  {scheduleMode === 'schedule' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input type="date" min={new Date().toISOString().slice(0, 10)} value={schedDate} onChange={(e) => setSchedDate(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                      <input type="time" value={schedTime} onChange={(e) => setSchedTime(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                      <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200 bg-white">
                        <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                        <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                        <option value="UTC">UTC</option>
                      </select>
                    </div>
                  )}
                  <div className="flex justify-end">
                    <button type="button" onClick={() => setOpenSection(5)} className="px-5 py-2 rounded-xl bg-[#0F5A54] text-white font-bold cursor-pointer">Save</button>
                  </div>
                </div>
              )}
            </div>

            {/* Interakt Subheading: Advanced Settings (Recommended) */}
            <div className="pt-2 pb-0.5 px-1 text-xs font-black text-zinc-700">
              Advanced Settings (Recommended)
            </div>

            {/* 5. Set Post-Campaign Reply Flows */}
            <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-2xs">
              <AccordionHeader num={5} title="Set Post-Campaign Reply Flows" subtitle={`Reply Routing: ${replyHandling}`} />
              {openSection === 5 && (
                <div className="px-5 pb-5 pt-3 border-t border-zinc-100 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select value={replyHandling} onChange={(e) => setReplyHandling(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200 bg-white">
                      <option value="assign_to_owner">Assign to Lead Owner</option>
                      <option value="shared_inbox">Route to Shared WhatsApp Inbox</option>
                      <option value="auto_followup">Create Follow-up Task</option>
                    </select>
                    <label className="flex items-center gap-2 font-bold">
                      <input type="checkbox" checked={optOutEnabled} onChange={(e) => setOptOutEnabled(e.target.checked)} />
                      Auto-Suppress STOP / Unsubscribe Replies
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* 6. Setup retries for Failed Messages */}
            <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-2xs">
              <AccordionHeader num={6} title="Setup retries for Failed Messages" subtitle={retryEnabled ? `Up to ${maxRetries} retries every ${retryInterval} min` : 'Retries disabled'} />
              {openSection === 6 && (
                <div className="px-5 pb-5 pt-3 border-t border-zinc-100 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                  <label className="flex items-center gap-2 font-bold">
                    <input type="checkbox" checked={retryEnabled} onChange={(e) => setRetryEnabled(e.target.checked)} />
                    Enable Auto-Retry
                  </label>
                  <input type="number" min={0} max={5} value={maxRetries} onChange={(e) => setMaxRetries(Number(e.target.value))} placeholder="Max retries" className="px-3 py-2 rounded-xl border border-zinc-200" />
                  <input type="number" min={1} max={120} value={retryInterval} onChange={(e) => setRetryInterval(Number(e.target.value))} placeholder="Interval (min)" className="px-3 py-2 rounded-xl border border-zinc-200" />
                </div>
              )}
            </div>

            {/* 7. Add Conversion Tracking */}
            <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-2xs">
              <AccordionHeader num={7} title="Add Conversion Tracking" subtitle={`UTM: ${utmSource} / ${utmMedium}`} />
              {openSection === 7 && (
                <div className="px-5 pb-5 pt-3 border-t border-zinc-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-center gap-2 font-bold">
                    <input type="checkbox" checked={ctaTracking} onChange={(e) => setCtaTracking(e.target.checked)} />
                    CTA Click Tracking
                  </label>
                  <label className="flex items-center gap-2 font-bold">
                    <input type="checkbox" checked={conversionTracking} onChange={(e) => setConversionTracking(e.target.checked)} />
                    CRM Lead &amp; Deal Attribution
                  </label>
                  <input type="text" value={utmSource} onChange={(e) => setUtmSource(e.target.value)} placeholder="UTM Source" className="px-3 py-2 rounded-xl border border-zinc-200" />
                  <input type="text" value={utmMedium} onChange={(e) => setUtmMedium(e.target.value)} placeholder="UTM Medium" className="px-3 py-2 rounded-xl border border-zinc-200" />
                </div>
              )}
            </div>

            {/* 8. Setup Fallback Channels */}
            <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-2xs">
              <AccordionHeader num={8} title="Setup Fallback Channels" subtitle={`Fallback: ${fallbackChannel === 'none' ? 'None' : fallbackChannel}`} />
              {openSection === 8 && (
                <div className="px-5 pb-5 pt-3 border-t border-zinc-100 space-y-2.5">
                  <select value={fallbackChannel} onChange={(e) => setFallbackChannel(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200 bg-white">
                    <option value="none">No Fallback Channel</option>
                    <option value="sms">Notify Assigned Sales Executive on Failure</option>
                    <option value="email">Email Backup Notification</option>
                  </select>
                  <textarea rows={2} value={internalNotes} onChange={(e) => setInternalNotes(e.target.value)} placeholder="Internal campaign notes..." className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Sticky Live WhatsApp Mobile Preview */}
        <div className="w-full lg:w-[370px] xl:w-[400px] shrink-0 border-l border-zinc-200 bg-white overflow-y-auto p-5 hidden lg:flex flex-col items-center gap-3">
          <div className="w-full max-w-[340px] flex items-center justify-between text-xs">
            <span className="font-black uppercase tracking-wider text-zinc-600">Preview</span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">WhatsApp</span>
          </div>
          <WhatsAppMobilePreview
            headerType={selectedTemplate?.header_type}
            headerContent={selectedTemplate?.header_text}
            mediaType={mediaType || selectedTemplate?.header_type}
            mediaUrl={mediaUrl || selectedTemplate?.header_text}
            bodyText={previewBody || 'Select a template in Step 2 to preview your WhatsApp message...'}
            footerText={selectedTemplate?.footer_text}
            buttons={selectedTemplate?.buttons || []}
          />
        </div>
      </div>

      {/* INTERAKT-STYLE SELECT TEMPLATE MODAL */}
      {selectTplModalOpen && (
        <div className="fixed inset-0 z-60 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full h-[82vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
              <h4 className="text-base font-black text-zinc-950">Select Template</h4>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectTplModalOpen(false);
                    handleClose();
                    if (onNavigateToCreateTemplate) {
                      onNavigateToCreateTemplate();
                    } else {
                      onToast('Open the Templates tab to create & submit a new template');
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-zinc-900 text-white text-xs font-bold cursor-pointer"
                >
                  + Create New Template
                </button>
                <button type="button" onClick={() => setSelectTplModalOpen(false)} className="p-2 rounded-xl hover:bg-zinc-100 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
              {/* Left Search & Template List */}
              <div className="md:col-span-6 border-r border-zinc-200 flex flex-col min-h-0">
                <div className="p-3.5 border-b border-zinc-100 flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={tplSearch}
                      onChange={(e) => setTplSearch(e.target.value)}
                      placeholder="Search a template"
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-zinc-200 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSyncTemplates}
                    disabled={syncingTpls}
                    className="px-3 py-2 rounded-xl border border-zinc-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingTpls ? 'animate-spin' : ''}`} />
                    Refresh List
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-zinc-100">
                  {filteredTemplates.map((t) => {
                    const approved = String(t.status || '').toUpperCase() === 'APPROVED';
                    const active = String(t.id) === String(previewModalTplId);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setPreviewModalTplId(String(t.id))}
                        className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 cursor-pointer transition ${
                          active ? 'bg-emerald-50/70' : 'hover:bg-zinc-50'
                        } ${!approved ? 'opacity-55' : ''}`}
                      >
                        <div>
                          <div className="text-xs font-bold text-zinc-900">{t.name}</div>
                          <div className="text-[11px] text-zinc-500">{t.category} • {t.language}</div>
                        </div>
                        <CampaignStatusBadge status={t.status} />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Preview + Choose Template */}
              <div className="md:col-span-6 bg-zinc-50/70 p-5 flex flex-col items-center justify-between overflow-y-auto">
                {modalPreviewTemplate ? (
                  <>
                    <WhatsAppMobilePreview
                      headerType={modalPreviewTemplate.header_type}
                      headerContent={modalPreviewTemplate.header_text}
                      bodyText={modalPreviewTemplate.body_text}
                      footerText={modalPreviewTemplate.footer_text}
                      buttons={modalPreviewTemplate.buttons || []}
                    />
                    <div className="w-full flex justify-end pt-4">
                      <button
                        type="button"
                        disabled={String(modalPreviewTemplate.status || '').toUpperCase() !== 'APPROVED'}
                        onClick={() => {
                          setSelectedTemplateId(String(modalPreviewTemplate.id));
                          setSelectTplModalOpen(false);
                        }}
                        className="px-5 py-2.5 rounded-xl bg-[#0F5A54] text-white text-xs font-black cursor-pointer disabled:opacity-40"
                      >
                        Choose template
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-xs text-zinc-400">
                    No template selected for preview
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Go Live Confirmation Dialog */}
      {confirmOpen && (
        <div className="fixed inset-0 z-60 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-[#0F5A54] font-black text-base">
              <ShieldCheck className="w-5 h-5" /> Confirm Campaign Launch
            </div>
            <p className="text-xs text-zinc-600">
              You are about to {scheduleMode === 'schedule' ? 'schedule' : 'launch'} <strong>{name || 'this campaign'}</strong> using template{' '}
              <strong>{selectedTemplate?.name}</strong> for <strong>{audienceEval?.eligibleCount ?? 'eligible'}</strong> opted-in contacts.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmOpen(false)} className="px-4 py-2 rounded-xl bg-zinc-100 text-xs font-bold cursor-pointer">Cancel</button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSaveOrLaunch(false)}
                className="px-4 py-2 rounded-xl bg-[#0F5A54] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm &amp; {scheduleMode === 'schedule' ? 'Schedule' : 'Go Live'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
