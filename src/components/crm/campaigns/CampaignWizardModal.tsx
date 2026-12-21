'use client';

import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  X,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Megaphone,
  Zap,
  Code2,
  Check,
  Upload,
  ShieldCheck,
  Send,
  Loader2,
  Search,
  Image as ImageIcon,
  Video,
  FileText,
  Trash2
} from 'lucide-react';
import { WhatsAppMobilePreview } from './WhatsAppMobilePreview';
import { CampaignStatusBadge } from './CampaignStatusBadge';

const CAMPAIGN_CATEGORIES = [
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

const STEPS = [
  { id: 1, label: 'Campaign Type' },
  { id: 2, label: 'Basic Details' },
  { id: 3, label: 'Template' },
  { id: 4, label: 'Variables & Media' },
  { id: 5, label: 'Audience' },
  { id: 6, label: 'Schedule' },
  { id: 7, label: 'Advanced' },
  { id: 8, label: 'Review & Launch' }
];

interface CampaignWizardModalProps {
  open: boolean;
  onClose: () => void;
  templates: any[];
  segments: any[];
  properties: any[];
  contacts: any[];
  onRefreshAll: () => Promise<void>;
  onToast: (msg: string, type?: 'ok' | 'err') => void;
}

export function CampaignWizardModal({
  open,
  onClose,
  templates,
  segments,
  properties,
  contacts,
  onRefreshAll,
  onToast
}: CampaignWizardModalProps) {
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Step 1: Type
  const [campaignMode, setCampaignMode] = useState<'One-Time' | 'Ongoing' | 'API'>('One-Time');

  // Step 2: Basic Details
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [campaignType, setCampaignType] = useState('Property Promotion');
  const [tagsText, setTagsText] = useState('');

  // Step 3: Template
  const [tplMode, setTplMode] = useState<'existing' | 'create' | 'ai'>('existing');
  const [tplSearch, setTplSearch] = useState('');
  const [tplCatFilter, setTplCatFilter] = useState('ALL');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [newTplName, setNewTplName] = useState('');
  const [newTplCat, setNewTplCat] = useState<'MARKETING' | 'UTILITY' | 'AUTHENTICATION'>('MARKETING');
  const [newTplLang, setNewTplLang] = useState('en_US');
  const [newTplHeaderType, setNewTplHeaderType] = useState<'NONE' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT'>('NONE');
  const [newTplHeaderText, setNewTplHeaderText] = useState('');
  const [newTplBody, setNewTplBody] = useState(
    'Hello {{1}},\n\nExplore {{2}} in {{3}}.\n\nType: {{4}}\nBudget: {{5}}\nAdvisor: {{6}}\n\nReply to schedule a private site visit.'
  );
  const [newTplFooter, setNewTplFooter] = useState('TrueDeal Realty • Reply STOP to opt out');
  const [newTplButtons, setNewTplButtons] = useState('View Property, Schedule Site Visit');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [creatingTpl, setCreatingTpl] = useState(false);

  // Step 4: Variables & Media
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

  // Step 5: Audience
  const [audienceMethod, setAudienceMethod] = useState<'filters' | 'manual' | 'segment' | 'csv'>('filters');
  const [selectedContactIds, setSelectedContactIds] = useState<number[]>([]);
  const [excludedContactIds, setExcludedContactIds] = useState<number[]>([]);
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

  // Step 6: Schedule
  const [scheduleMode, setScheduleMode] = useState<'now' | 'schedule'>('now');
  const [schedDate, setSchedDate] = useState('');
  const [schedTime, setSchedTime] = useState('10:30');
  const [timezone, setTimezone] = useState('Asia/Kolkata');

  // Step 7: Advanced
  const [retryEnabled, setRetryEnabled] = useState(true);
  const [maxRetries, setMaxRetries] = useState(2);
  const [retryInterval, setRetryInterval] = useState(15);
  const [replyHandling, setReplyHandling] = useState('assign_to_owner');
  const [optOutEnabled, setOptOutEnabled] = useState(true);
  const [ctaTracking, setCtaTracking] = useState(true);
  const [utmSource, setUtmSource] = useState('whatsapp_campaign');
  const [utmMedium, setUtmMedium] = useState('whatsapp');
  const [conversionTracking, setConversionTracking] = useState(true);
  const [internalNotes, setInternalNotes] = useState('');

  // Step 8: Test Message
  const [testPhone, setTestPhone] = useState('+919373020701');
  const [sendingTest, setSendingTest] = useState(false);

  const selectedTemplate = useMemo(
    () => templates.find((t) => String(t.id) === String(selectedTemplateId)) || null,
    [templates, selectedTemplateId]
  );

  const selectedProperty = useMemo(
    () => properties.find((p) => String(p.id) === String(selectedPropertyId)) || null,
    [properties, selectedPropertyId]
  );

  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      const catOk = tplCatFilter === 'ALL' || String(t.category || '').toUpperCase() === tplCatFilter;
      const qOk = !tplSearch.trim() || String(t.name || '').toLowerCase().includes(tplSearch.toLowerCase());
      return catOk && qOk;
    });
  }, [templates, tplCatFilter, tplSearch]);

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
    const raw = selectedTemplate?.body_text || newTplBody;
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
  }, [selectedTemplate, newTplBody, varConfig, selectedProperty, audienceEval]);

  if (!open) return null;

  const handleAiGenerate = async () => {
    setAiLoading(true);
    try {
      const res = await fetch('/api/crm/whatsapp/templates/ai-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt, category: newTplCat })
      });
      const data = await res.json();
      if (data.success && data.draft) {
        setNewTplName(data.draft.name || '');
        setNewTplHeaderType(data.draft.headerText ? 'TEXT' : 'NONE');
        setNewTplHeaderText(data.draft.headerText || '');
        setNewTplBody(data.draft.bodyText || '');
        setNewTplFooter(data.draft.footerText || '');
        setNewTplButtons(Array.isArray(data.draft.buttons) ? data.draft.buttons.join(', ') : '');
        onToast(data.aiPowered ? 'AI template generated' : 'Template draft generated');
      }
    } finally {
      setAiLoading(false);
    }
  };

  const handleCreateTemplate = async (submitToMeta: boolean) => {
    if (!newTplName.trim() || !newTplBody.trim()) return;
    setCreatingTpl(true);
    try {
      const buttons = newTplButtons
        .split(',')
        .map((b) => b.trim())
        .filter(Boolean)
        .map((text) => ({ type: 'QUICK_REPLY', text }));
      const res = await fetch('/api/crm/whatsapp/templates/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newTplName.trim().toLowerCase().replace(/\s+/g, '_'),
          category: newTplCat,
          language: newTplLang,
          headerType: newTplHeaderType,
          headerText: newTplHeaderText.trim() || undefined,
          bodyText: newTplBody.trim(),
          footerText: newTplFooter.trim() || undefined,
          buttons,
          submitToMeta
        })
      });
      const data = await res.json();
      if (data.success && data.template) {
        await onRefreshAll();
        setSelectedTemplateId(String(data.template.id));
        setTplMode('existing');
        onToast(`Template ${submitToMeta ? 'submitted to Meta' : 'saved as Draft'}`);
      } else {
        onToast(data.error || 'Template creation failed', 'err');
      }
    } finally {
      setCreatingTpl(false);
    }
  };

  const handleUploadMedia = async (file: File | null, target: 'campaign' | 'template' = 'campaign') => {
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    const isImage = file.type.startsWith('image/');
    const maxBytes = isVideo ? 16 * 1024 * 1024 : isImage ? 5 * 1024 * 1024 : 25 * 1024 * 1024;
    if (file.size > maxBytes) {
      onToast(`File too large. Max ${isVideo ? '16 MB for video' : isImage ? '5 MB for image' : '25 MB for PDF'}.`, 'err');
      return;
    }

    setUploadingMedia(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('propertyId', 'campaign-media');
      const res = await fetch('/api/admin/upload-image', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success && data.url) {
        const abs = data.url.startsWith('/') ? `https://realestate.truedeal.in${data.url}` : data.url;
        const detectedType = isVideo ? 'VIDEO' : isImage ? 'IMAGE' : 'DOCUMENT';
        if (target === 'template') {
          setNewTplHeaderType(detectedType);
          setNewTplHeaderText(abs);
        }
        setMediaType(detectedType);
        setMediaUrl(abs);
        setMediaFileName(file.name);
        onToast(`${detectedType} uploaded (${(file.size / 1024 / 1024).toFixed(2)} MB)`);
      } else {
        onToast(data.error || 'Upload failed', 'err');
      }
    } catch {
      onToast('Network error during media upload', 'err');
    } finally {
      setUploadingMedia(false);
    }
  };

  const buildAudienceFilters = () => {
    if (audienceMethod === 'segment' && selectedSegmentId) {
      const seg = segments.find((s) => String(s.id) === selectedSegmentId);
      if (seg?.filters) {
        const parsed = typeof seg.filters === 'string' ? JSON.parse(seg.filters) : seg.filters;
        return { ...parsed, excludedContactIds };
      }
    }
    return {
      allEligible: audienceMethod === 'filters' ? allEligible : false,
      selectedContactIds: (audienceMethod === 'manual' || audienceMethod === 'csv') && selectedContactIds.length > 0 ? selectedContactIds : undefined,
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

  const handleEvaluateAudience = async () => {
    setEvaluating(true);
    try {
      const res = await fetch('/api/crm/contacts/segments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filters: buildAudienceFilters() })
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
      const applyTags = audienceTagToApply
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const addedIds: number[] = [];

      for (const row of rows) {
        let phone = '';
        for (const [k, v] of Object.entries(row)) {
          const lk = k.toLowerCase().replace(/[^a-z0-9]/g, '');
          const s = String(v ?? '').trim();
          if (!s) continue;
          if (['whatsappnumber', 'whatsapp', 'phone', 'phonenumber', 'mobile', 'mobilenumber', 'contact', 'contactno', 'mob', 'ph', 'number', 'tel'].includes(lk)) {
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
        if (!fullName) {
          for (const v of Object.values(row)) {
            const s = String(v ?? '').trim();
            if (!s || s === phone || s.includes('@') || /^\+?[\d\s\-()]{7,}$/.test(s)) continue;
            fullName = s;
            break;
          }
        }
        if (!fullName) fullName = `Contact ${phone.replace(/\D/g, '').slice(-4)}`;

        const rowTags = String(row['Tags'] || row['tags'] || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        const mergedTags = Array.from(new Set([...rowTags, ...applyTags]));
        const extraNotes = Object.entries(row)
          .filter(([, v]) => String(v ?? '').trim() !== '')
          .map(([k, v]) => `${k}: ${String(v).trim()}`)
          .slice(0, 10)
          .join(' | ');

        const r = await fetch('/api/crm/contacts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName,
            whatsappNumber: phone,
            email: row['Email'] || row['email'] || undefined,
            city: row['City'] || row['city'] || row['Location'] || undefined,
            propertyType: row['Property Type'] || row['property_type'] || undefined,
            notes: extraNotes || undefined,
            tags: mergedTags,
            marketingConsent: true,
            consentSource: `Campaign CSV (${file.name})`
          })
        });
        const d = await r.json().catch(() => null);
        if (d?.success && d?.contact?.id) addedIds.push(d.contact.id);
      }

      setSelectedContactIds((prev) => Array.from(new Set([...prev, ...addedIds])));
      await onRefreshAll();
      onToast(`Imported & selected ${addedIds.length} contacts from ${file.name}`);
    } catch {
      onToast('Failed to parse CSV / Excel file', 'err');
    } finally {
      setUploadingCsv(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    const csv = 'Full Name,WhatsApp Number,Email,City,Property Type,Tags\nRahul Mehta,+919822012345,rahul@example.com,Pune,3 BHK,Pune,VIP\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'truedeal_campaign_contacts_sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleManualQuickImport = async () => {
    const lines = manualPhonesText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!lines.length) return;
    const applyTags = audienceTagToApply
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const addedIds: number[] = [];
    for (const ph of lines) {
      const r = await fetch('/api/crm/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: `Contact ${ph.slice(-4)}`,
          whatsappNumber: ph,
          tags: applyTags,
          marketingConsent: true,
          consentSource: 'Campaign Manual Entry'
        })
      });
      const d = await r.json().catch(() => null);
      if (d?.success && d?.contact?.id) addedIds.push(d.contact.id);
    }
    setSelectedContactIds((prev) => Array.from(new Set([...prev, ...addedIds])));
    setManualPhonesText('');
    await onRefreshAll();
    onToast(`Added & selected ${addedIds.length} contacts`);
  };

  const handleSendTest = async () => {
    if (!testPhone.trim()) return;
    setSendingTest(true);
    try {
      const res = await fetch('/api/crm/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: testPhone.trim(), message: previewBody })
      });
      const d = await res.json();
      onToast(d.success ? `Test message sent to ${testPhone}` : d.error || 'Test send failed', d.success ? 'ok' : 'err');
    } finally {
      setSendingTest(false);
    }
  };

  const handleSaveOrLaunch = async (asDraft: boolean) => {
    if (!name.trim()) {
      onToast('Campaign name is required', 'err');
      return;
    }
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
          name: name.trim(),
          description,
          campaignType,
          campaignMode,
          tags: tagsText.split(',').map((t) => t.trim()).filter(Boolean),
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
          internalNotes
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
      onClose();
      setStep(1);
      setName('');
      await onRefreshAll();
      onToast(asDraft ? 'Campaign saved as Draft' : scheduleMode === 'schedule' ? 'Campaign scheduled' : 'Campaign launched');
    } catch (err: any) {
      onToast(err?.message || 'Campaign action failed', 'err');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 h-dvh w-screen bg-[#F8FAFC] flex flex-col overflow-hidden">
      {/* Full-Screen Interakt-Style Top Bar */}
      <div className="px-4 sm:px-6 py-3 border-b border-zinc-200 bg-white flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-zinc-200 hover:bg-zinc-100 cursor-pointer shrink-0"
            title="Back to Campaigns"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-black text-zinc-950 truncate">
              {name.trim() || 'New WhatsApp Campaign'}
            </h3>
            <p className="text-[11px] text-zinc-500">
              {campaignMode} • Step {step} of 8: {STEPS[step - 1]?.label}
            </p>
          </div>
        </div>

        {/* Horizontal Progress Stepper */}
        <div className="hidden xl:flex items-center gap-1">
          {STEPS.map((s) => {
            const done = s.id < step;
            const active = s.id === step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                  active
                    ? 'bg-zinc-900 text-white'
                    : done
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'text-zinc-500 hover:bg-zinc-100'
                }`}
              >
                {done ? <Check className="w-3 h-3" /> : <span>{s.id}.</span>}
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSaveOrLaunch(true)}
            className="px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-bold cursor-pointer"
          >
            Save Draft
          </button>
          <button type="button" onClick={onClose} className="p-2 rounded-xl hover:bg-zinc-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mobile/Tablet Step Strip */}
      <div className="xl:hidden px-4 py-2 border-b border-zinc-200 bg-white flex items-center gap-1.5 overflow-x-auto shrink-0">
        {STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStep(s.id)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer ${
              step === s.id ? 'bg-zinc-900 text-white' : s.id < step ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-500'
            }`}
          >
            {s.id}. {s.label}
          </button>
        ))}
      </div>

      {/* 3-Pane Interakt Workspace: Left Step Rail + Center Form + Right Persistent Live Mobile Preview */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Vertical Step Rail (Desktop) */}
        <div className="hidden lg:flex lg:w-56 shrink-0 border-r border-zinc-200 bg-white flex-col p-3 gap-1 overflow-y-auto">
          <div className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-zinc-400">
            Campaign Steps
          </div>
          {STEPS.map((s) => {
            const done = s.id < step;
            const active = s.id === step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 text-left cursor-pointer transition ${
                  active
                    ? 'bg-zinc-900 text-white shadow-2xs'
                    : done
                      ? 'bg-emerald-50/70 text-emerald-800 hover:bg-emerald-50'
                      : 'text-zinc-600 hover:bg-zinc-100'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center shrink-0 ${
                    active ? 'bg-white text-zinc-900' : done ? 'bg-emerald-600 text-white' : 'bg-zinc-200 text-zinc-700'
                  }`}
                >
                  {done ? <Check className="w-3 h-3" /> : s.id}
                </span>
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </div>

        {/* Center Main Step Content */}
        <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 text-xs">
          <div className="max-w-3xl mx-auto space-y-5">
            {step === 1 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    id: 'One-Time' as const,
                    title: 'One-Time Campaign',
                    desc: 'Send a targeted WhatsApp broadcast to a selected audience immediately or at a scheduled time.',
                    icon: Megaphone,
                    badge: 'Ready'
                  },
                  {
                    id: 'Ongoing' as const,
                    title: 'Ongoing Campaign',
                    desc: 'Automatically send WhatsApp messages based on CRM triggers and customer events.',
                    icon: Zap,
                    badge: 'Trigger-Based'
                  },
                  {
                    id: 'API' as const,
                    title: 'API Campaign',
                    desc: 'Trigger personalized WhatsApp notifications programmatically via backend webhooks & n8n.',
                    icon: Code2,
                    badge: 'Webhook / API'
                  }
                ].map((card) => {
                  const Icon = card.icon;
                  const active = campaignMode === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => setCampaignMode(card.id)}
                      className={`p-5 rounded-2xl border-2 text-left transition cursor-pointer space-y-3 bg-white ${
                        active ? 'border-emerald-600 ring-2 ring-emerald-100' : 'border-zinc-200 hover:border-zinc-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${active ? 'bg-emerald-600 text-white' : 'bg-zinc-100 text-zinc-700'}`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 text-zinc-700">{card.badge}</span>
                      </div>
                      <div className="text-sm font-black text-zinc-950">{card.title}</div>
                      <p className="text-xs text-zinc-500 leading-relaxed">{card.desc}</p>
                    </button>
                  );
                })}
              </div>
            )}

            {step === 2 && (
              <div className="bg-white rounded-2xl border border-zinc-200 p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="font-bold text-zinc-700 block mb-1">Campaign Name *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Baner 3BHK Exclusive Launch - Dec"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200"
                  />
                </div>
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Campaign Category</label>
                  <select
                    value={campaignType}
                    onChange={(e) => setCampaignType(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white"
                  >
                    {CAMPAIGN_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Internal Campaign Tags</label>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="Pune, Luxury, Q4 (comma separated)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="font-bold text-zinc-700 block mb-1">Campaign Description</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Target audience notes and campaign goal..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200"
                  />
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="bg-white rounded-2xl border border-zinc-200 p-6 space-y-4">
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'existing' as const, label: 'A. Choose Existing Template' },
                    { id: 'create' as const, label: 'B. Create New Template' },
                    { id: 'ai' as const, label: 'C. Generate with AI' }
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setTplMode(m.id)}
                      className={`px-3.5 py-2 rounded-xl font-bold cursor-pointer ${
                        tplMode === m.id ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {tplMode === 'existing' && (
                  <div className="space-y-3">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={tplSearch}
                          onChange={(e) => setTplSearch(e.target.value)}
                          placeholder="Search template name..."
                          className="w-full pl-8 pr-3 py-2 rounded-xl border border-zinc-200"
                        />
                      </div>
                      <select
                        value={tplCatFilter}
                        onChange={(e) => setTplCatFilter(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-zinc-200 bg-white"
                      >
                        <option value="ALL">All Categories</option>
                        <option value="MARKETING">Marketing</option>
                        <option value="UTILITY">Utility</option>
                        <option value="AUTHENTICATION">Authentication</option>
                      </select>
                    </div>

                    <div className="max-h-96 overflow-y-auto border border-zinc-200 rounded-2xl divide-y divide-zinc-100">
                      {filteredTemplates.map((t) => {
                        const approved = String(t.status || '').toUpperCase() === 'APPROVED';
                        const active = String(t.id) === String(selectedTemplateId);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            disabled={!approved}
                            onClick={() => setSelectedTemplateId(String(t.id))}
                            className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 transition ${
                              active ? 'bg-emerald-50/70' : approved ? 'hover:bg-zinc-50 cursor-pointer' : 'opacity-50 cursor-not-allowed'
                            }`}
                          >
                            <div>
                              <div className="font-bold text-zinc-900">{t.name}</div>
                              <div className="text-[11px] text-zinc-500">
                                {t.category} • {t.language} • Header: {t.header_type || 'NONE'}
                              </div>
                            </div>
                            <CampaignStatusBadge status={t.status} />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {tplMode === 'ai' && (
                  <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200 space-y-3">
                    <div className="font-bold text-amber-950 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-600" /> AI Template Generator
                    </div>
                    <textarea
                      rows={3}
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      placeholder="Describe your campaign (e.g. 3 BHK luxury flats in Baner starting 1.4 Cr with rooftop pool)"
                      className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-white"
                    />
                    <button
                      type="button"
                      disabled={aiLoading}
                      onClick={handleAiGenerate}
                      className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                    >
                      {aiLoading ? 'Generating...' : 'Generate Template Draft'}
                    </button>
                  </div>
                )}

                {(tplMode === 'create' || tplMode === 'ai') && (
                  <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input type="text" placeholder="template_name" value={newTplName} onChange={(e) => setNewTplName(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200 bg-white" />
                      <select value={newTplCat} onChange={(e) => setNewTplCat(e.target.value as any)} className="px-3 py-2 rounded-xl border border-zinc-200 bg-white">
                        <option value="MARKETING">MARKETING</option>
                        <option value="UTILITY">UTILITY</option>
                        <option value="AUTHENTICATION">AUTHENTICATION</option>
                      </select>
                      <select value={newTplLang} onChange={(e) => setNewTplLang(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200 bg-white">
                        <option value="en_US">en_US</option>
                        <option value="en">en</option>
                        <option value="hi">hi</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
                      <select value={newTplHeaderType} onChange={(e) => setNewTplHeaderType(e.target.value as any)} className="px-3 py-2 rounded-xl border border-zinc-200 bg-white">
                        <option value="NONE">No Header</option>
                        <option value="TEXT">Text Header</option>
                        <option value="IMAGE">Photo Header (IMAGE)</option>
                        <option value="VIDEO">Video Header (VIDEO)</option>
                        <option value="DOCUMENT">PDF Header (DOCUMENT)</option>
                      </select>
                      {newTplHeaderType === 'TEXT' && (
                        <input type="text" placeholder="Header text..." value={newTplHeaderText} onChange={(e) => setNewTplHeaderText(e.target.value)} className="sm:col-span-2 px-3 py-2 rounded-xl border border-zinc-200 bg-white" />
                      )}
                      {['IMAGE', 'VIDEO', 'DOCUMENT'].includes(newTplHeaderType) && (
                        <div className="sm:col-span-2 flex gap-2">
                          <input type="url" placeholder="Sample Media HTTPS URL..." value={newTplHeaderText} onChange={(e) => setNewTplHeaderText(e.target.value)} className="flex-1 px-3 py-2 rounded-xl border border-zinc-200 bg-white" />
                          <label className="px-3.5 py-2 rounded-xl bg-zinc-900 text-white font-bold cursor-pointer inline-flex items-center gap-1.5 shrink-0">
                            <Upload className="w-3.5 h-3.5" /> {uploadingMedia ? 'Uploading...' : 'Upload'}
                            <input type="file" accept="image/*,video/mp4,video/quicktime,application/pdf" className="hidden" onChange={(e) => handleUploadMedia(e.target.files?.[0] || null, 'template')} />
                          </label>
                        </div>
                      )}
                    </div>
                    <textarea rows={4} value={newTplBody} onChange={(e) => setNewTplBody(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200 bg-white font-mono text-[11px]" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input type="text" placeholder="Footer" value={newTplFooter} onChange={(e) => setNewTplFooter(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200 bg-white" />
                      <input type="text" placeholder="Buttons (comma separated)" value={newTplButtons} onChange={(e) => setNewTplButtons(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200 bg-white" />
                    </div>
                    <div className="flex gap-2">
                      <button type="button" disabled={creatingTpl} onClick={() => handleCreateTemplate(false)} className="px-3.5 py-2 rounded-xl bg-zinc-200 font-bold cursor-pointer">Save Draft</button>
                      <button type="button" disabled={creatingTpl} onClick={() => handleCreateTemplate(true)} className="px-4 py-2 rounded-xl bg-zinc-900 text-white font-bold cursor-pointer">Submit to Meta</button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {step === 4 && (
              <div className="bg-white rounded-2xl border border-zinc-200 p-6 space-y-5">
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Link Property Inventory (Optional)</label>
                  <select value={selectedPropertyId} onChange={(e) => setSelectedPropertyId(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white">
                    <option value="">-- Use Contact / Lead Values --</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>#{p.id} • {p.title} ({p.priceFormatted || 'On Request'})</option>
                    ))}
                  </select>
                </div>

                {/* Interakt-Style Drag-and-Drop Photo / Video / Document Uploader */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="font-bold text-zinc-900">Header Media Upload (Photo / Video / Document)</div>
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
                          className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer ${
                            mediaType === mt.id ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700'
                          }`}
                        >
                          {mt.icon && <mt.icon className="w-3 h-3" />}
                          {mt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div
                    onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      handleUploadMedia(e.dataTransfer.files?.[0] || null, 'campaign');
                    }}
                    className={`border-2 border-dashed rounded-2xl p-6 text-center transition ${
                      dragActive ? 'border-emerald-500 bg-emerald-50/50' : 'border-zinc-300 bg-zinc-50/60'
                    }`}
                  >
                    {uploadingMedia ? (
                      <div className="flex items-center justify-center gap-2 text-emerald-700 font-bold py-2">
                        <Loader2 className="w-5 h-5 animate-spin" /> Uploading media to server...
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <Upload className="w-7 h-7 text-zinc-400 mx-auto" />
                        <div className="font-bold text-zinc-800">
                          Drag & drop Photo, Video, or PDF here, or{' '}
                          <label className="text-emerald-700 hover:underline cursor-pointer">
                            browse file
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,application/pdf"
                              className="hidden"
                              onChange={(e) => handleUploadMedia(e.target.files?.[0] || null, 'campaign')}
                            />
                          </label>
                        </div>
                        <p className="text-[11px] text-zinc-500">
                          Supported: JPG / PNG (max 5 MB) • MP4 Video (max 16 MB) • PDF Document (max 25 MB)
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2 items-center">
                    <input
                      type="url"
                      placeholder="Or paste public HTTPS media URL (https://realestate.truedeal.in/uploads/...)"
                      value={mediaUrl}
                      onChange={(e) => setMediaUrl(e.target.value)}
                      className="flex-1 px-3.5 py-2 rounded-xl border border-zinc-200 bg-white"
                    />
                    {mediaUrl && (
                      <button
                        type="button"
                        onClick={() => { setMediaUrl(''); setMediaFileName(''); setMediaType(''); }}
                        className="px-3 py-2 rounded-xl bg-rose-50 text-rose-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    )}
                  </div>
                  {mediaFileName && (
                    <div className="text-[11px] font-semibold text-emerald-700">
                      Attached: {mediaFileName} ({mediaType})
                    </div>
                  )}
                </div>

                {/* Dynamic Variable Mapping */}
                <div className="space-y-2.5 pt-2 border-t border-zinc-100">
                  <div className="font-bold text-zinc-900">Dynamic Variable Mapping</div>
                  {['1', '2', '3', '4', '5', '6'].map((num) => {
                    const cfg = varConfig[num];
                    return (
                      <div key={num} className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl border border-zinc-200">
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
              </div>
            )}

            {step === 5 && (
              <div className="bg-white rounded-2xl border border-zinc-200 p-6 space-y-4">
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
                      className={`px-3.5 py-2 rounded-xl font-bold cursor-pointer ${
                        audienceMethod === m.id ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {audienceMethod === 'filters' && (
                  <div className="space-y-3">
                    <label className="inline-flex items-center gap-2 font-bold">
                      <input type="checkbox" checked={allEligible} onChange={(e) => setAllEligible(e.target.checked)} />
                      <span>All Eligible Opted-In Contacts</span>
                    </label>
                    {!allEligible && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input type="text" placeholder="City (e.g. Pune)" value={fCity} onChange={(e) => setFCity(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                        <input type="text" placeholder="Property Type" value={fPropertyType} onChange={(e) => setFPropertyType(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                        <input type="text" placeholder="Lead Status" value={fLeadStatus} onChange={(e) => setFLeadStatus(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                        <input type="number" placeholder="Budget Min (₹)" value={fBudgetMin} onChange={(e) => setFBudgetMin(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                        <input type="number" placeholder="Budget Max (₹)" value={fBudgetMax} onChange={(e) => setFBudgetMax(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                        <input type="text" placeholder="Tags (comma separated)" value={fTags} onChange={(e) => setFTags(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200" />
                      </div>
                    )}
                  </div>
                )}

                {audienceMethod === 'manual' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input type="text" value={contactSearch} onChange={(e) => setContactSearch(e.target.value)} placeholder="Search by name, phone, city..." className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-zinc-200" />
                      <input type="text" value={audienceTagToApply} onChange={(e) => setAudienceTagToApply(e.target.value)} placeholder="Tag for new entries (optional)" className="px-3 py-2 rounded-xl border border-zinc-200" />
                      <button type="button" onClick={() => setSelectedContactIds(filteredContactsList.map((c) => c.id))} className="px-3 py-2 rounded-xl bg-zinc-100 font-bold cursor-pointer">
                        Select All ({filteredContactsList.length})
                      </button>
                      <button type="button" onClick={() => setSelectedContactIds([])} className="px-3 py-2 rounded-xl bg-zinc-100 font-bold cursor-pointer">Clear</button>
                    </div>
                    <div className="max-h-56 overflow-y-auto border border-zinc-200 rounded-xl divide-y divide-zinc-100">
                      {filteredContactsList.map((c) => (
                        <label key={c.id} className="px-3 py-2 flex items-center justify-between cursor-pointer hover:bg-zinc-50">
                          <span className="flex items-center gap-2">
                            <input type="checkbox" checked={selectedContactIds.includes(c.id)} onChange={(e) => setSelectedContactIds((p) => (e.target.checked ? [...p, c.id] : p.filter((x) => x !== c.id)))} />
                            <span className="font-semibold">{c.full_name}</span>
                            <span className="text-zinc-500">{c.whatsapp_number}</span>
                          </span>
                          <span className="flex items-center gap-1.5">
                            {(c.tags || []).slice(0, 2).map((t: string) => (
                              <span key={t} className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 text-[10px]">{t}</span>
                            ))}
                            <span className="text-zinc-400">{c.city || '—'}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                    <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2">
                      <div className="font-bold text-zinc-700">Or Enter Phone Numbers Manually</div>
                      <div className="flex gap-2">
                        <input type="text" value={manualPhonesText} onChange={(e) => setManualPhonesText(e.target.value)} placeholder="+919822012345, +919373020701..." className="flex-1 px-3 py-2 rounded-xl border border-zinc-200 bg-white" />
                        <button type="button" onClick={handleManualQuickImport} className="px-4 py-2 rounded-xl bg-zinc-900 text-white font-bold cursor-pointer">Add & Select</button>
                      </div>
                    </div>
                  </div>
                )}

                {audienceMethod === 'segment' && (
                  <div className="space-y-2.5">
                    <select value={selectedSegmentId} onChange={(e) => setSelectedSegmentId(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white">
                      <option value="">-- Choose Saved Audience --</option>
                      {segments.map((s) => (
                        <option key={s.id} value={s.id}>{s.name} ({s.estimated_count ?? 0} contacts)</option>
                      ))}
                    </select>
                    <input type="text" value={fTags} onChange={(e) => setFTags(e.target.value)} placeholder="Optional additional tag filter (comma separated)" className="w-full px-3.5 py-2 rounded-xl border border-zinc-200" />
                  </div>
                )}

                {audienceMethod === 'csv' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        value={audienceTagToApply}
                        onChange={(e) => setAudienceTagToApply(e.target.value)}
                        placeholder="Apply Tag to uploaded contacts (e.g. Baner_CSV_Dec)"
                        className="flex-1 min-w-[240px] px-3 py-2 rounded-xl border border-zinc-200"
                      />
                      <button type="button" onClick={handleDownloadSampleCsv} className="px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 font-bold cursor-pointer">
                        Download Sample CSV
                      </button>
                    </div>

                    <div className="border-2 border-dashed border-zinc-300 rounded-2xl p-6 text-center bg-zinc-50/60 space-y-2">
                      {uploadingCsv ? (
                        <div className="flex items-center justify-center gap-2 text-emerald-700 font-bold">
                          <Loader2 className="w-4 h-4 animate-spin" /> Importing & tagging contacts...
                        </div>
                      ) : (
                        <>
                          <Upload className="w-6 h-6 text-zinc-400 mx-auto" />
                          <div className="font-bold text-zinc-800">
                            Upload CSV or Excel (.csv, .xlsx, .xls){' '}
                            <label className="text-emerald-700 hover:underline cursor-pointer">
                              Browse File
                              <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={(e) => handleCsvAudienceUpload(e.target.files?.[0] || null)} />
                            </label>
                          </div>
                          {csvFileName && <div className="text-[11px] font-semibold text-emerald-700">Uploaded: {csvFileName} ({selectedContactIds.length} selected)</div>}
                        </>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-zinc-500">Or paste numbers directly:</div>
                      <div className="flex gap-2">
                        <textarea rows={2} value={manualPhonesText} onChange={(e) => setManualPhonesText(e.target.value)} placeholder="Paste WhatsApp numbers separated by commas or newlines..." className="flex-1 px-3 py-2 rounded-xl border border-zinc-200" />
                        <button type="button" onClick={handleManualQuickImport} className="px-4 py-2 rounded-xl bg-zinc-900 text-white font-bold cursor-pointer self-end">
                          Add & Select
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-3 pt-2">
                  <button type="button" onClick={handleEvaluateAudience} className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer">
                    {evaluating ? 'Calculating...' : 'Calculate Eligible Audience'}
                  </button>
                  {audienceEval && (
                    <span className="font-bold text-zinc-800">
                      Matched: {audienceEval.totalMatched} • <span className="text-emerald-700">Eligible: {audienceEval.eligibleCount}</span> •{' '}
                      <span className="text-rose-600">Excluded: {audienceEval.excludedCount}</span>
                    </span>
                  )}
                </div>
              </div>
            )}

            {step === 6 && (
              <div className="bg-white rounded-2xl border border-zinc-200 p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button type="button" onClick={() => setScheduleMode('now')} className={`p-4 rounded-2xl border-2 text-left cursor-pointer ${scheduleMode === 'now' ? 'border-emerald-600 bg-emerald-50/40' : 'border-zinc-200'}`}>
                    <div className="font-black text-sm">Send Immediately</div>
                    <div className="text-zinc-500 mt-1">Dispatch right after launch confirmation.</div>
                  </button>
                  <button type="button" onClick={() => setScheduleMode('schedule')} className={`p-4 rounded-2xl border-2 text-left cursor-pointer ${scheduleMode === 'schedule' ? 'border-emerald-600 bg-emerald-50/40' : 'border-zinc-200'}`}>
                    <div className="font-black text-sm">Schedule for Later</div>
                    <div className="text-zinc-500 mt-1">Pick exact date, time, and timezone.</div>
                  </button>
                </div>
                {scheduleMode === 'schedule' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-zinc-50 border border-zinc-200">
                    <div>
                      <label className="font-bold block mb-1">Date</label>
                      <input type="date" min={new Date().toISOString().slice(0, 10)} value={schedDate} onChange={(e) => setSchedDate(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200 bg-white" />
                    </div>
                    <div>
                      <label className="font-bold block mb-1">Time</label>
                      <input type="time" value={schedTime} onChange={(e) => setSchedTime(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200 bg-white" />
                    </div>
                    <div>
                      <label className="font-bold block mb-1">Timezone</label>
                      <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200 bg-white">
                        <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                        <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                        <option value="UTC">UTC</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>
            )}

            {step === 7 && (
              <div className="bg-white rounded-2xl border border-zinc-200 p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="flex items-center gap-2 p-3 rounded-xl border border-zinc-200">
                  <input type="checkbox" checked={retryEnabled} onChange={(e) => setRetryEnabled(e.target.checked)} />
                  <span className="font-bold">Retry Transient Failed Messages</span>
                </label>
                <label className="flex items-center gap-2 p-3 rounded-xl border border-zinc-200">
                  <input type="checkbox" checked={optOutEnabled} onChange={(e) => setOptOutEnabled(e.target.checked)} />
                  <span className="font-bold">Enforce Opt-Out (STOP) Exclusion</span>
                </label>
                <div>
                  <label className="font-bold block mb-1">Max Retry Attempts</label>
                  <input type="number" min={0} max={5} value={maxRetries} onChange={(e) => setMaxRetries(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Retry Interval (Minutes)</label>
                  <input type="number" min={1} max={120} value={retryInterval} onChange={(e) => setRetryInterval(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Reply Handling</label>
                  <select value={replyHandling} onChange={(e) => setReplyHandling(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200 bg-white">
                    <option value="assign_to_owner">Assign to Lead Owner</option>
                    <option value="shared_inbox">Route to Shared WhatsApp Inbox</option>
                    <option value="auto_followup">Create Follow-up Task</option>
                  </select>
                </div>
                <div className="flex items-center gap-4 pt-4">
                  <label className="flex items-center gap-1.5 font-bold">
                    <input type="checkbox" checked={ctaTracking} onChange={(e) => setCtaTracking(e.target.checked)} /> CTA Click Tracking
                  </label>
                  <label className="flex items-center gap-1.5 font-bold">
                    <input type="checkbox" checked={conversionTracking} onChange={(e) => setConversionTracking(e.target.checked)} /> Conversion Tracking
                  </label>
                </div>
                <div>
                  <label className="font-bold block mb-1">UTM Source</label>
                  <input type="text" value={utmSource} onChange={(e) => setUtmSource(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
                </div>
                <div>
                  <label className="font-bold block mb-1">UTM Medium</label>
                  <input type="text" value={utmMedium} onChange={(e) => setUtmMedium(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
                </div>
                <div className="md:col-span-2">
                  <label className="font-bold block mb-1">Internal Campaign Notes</label>
                  <textarea rows={2} value={internalNotes} onChange={(e) => setInternalNotes(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-zinc-200" />
                </div>
              </div>
            )}

            {step === 8 && (
              <div className="space-y-4">
                <div className="bg-white rounded-2xl border border-zinc-200 p-6 space-y-3">
                  <div className="font-black text-sm text-zinc-950">Campaign Summary</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div><span className="text-zinc-500">Name:</span> <strong className="block">{name || '—'}</strong></div>
                    <div><span className="text-zinc-500">Mode:</span> <strong className="block">{campaignMode}</strong></div>
                    <div><span className="text-zinc-500">Template:</span> <strong className="block">{selectedTemplate?.name || 'None'}</strong></div>
                    <div><span className="text-zinc-500">Media:</span> <strong className="block">{mediaType || selectedTemplate?.header_type || 'None'}</strong></div>
                    <div><span className="text-zinc-500">Schedule:</span> <strong className="block">{scheduleMode === 'now' ? 'Immediate' : `${schedDate} ${schedTime}`}</strong></div>
                    <div><span className="text-zinc-500">Eligible Contacts:</span> <strong className="block text-emerald-700">{audienceEval?.eligibleCount ?? 'Click Calculate'}</strong></div>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-zinc-200 p-6 space-y-2.5">
                  <div className="font-bold text-zinc-900">Send Test Message Before Launching</div>
                  <div className="flex gap-2">
                    <input type="text" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} className="flex-1 px-3 py-2 rounded-xl border border-zinc-200" />
                    <button type="button" disabled={sendingTest} onClick={handleSendTest} className="px-4 py-2 rounded-xl bg-zinc-900 text-white font-bold cursor-pointer">
                      {sendingTest ? 'Sending...' : 'Send Test'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Persistent Live WhatsApp Mobile Preview */}
        <div className="w-full lg:w-[370px] xl:w-[400px] shrink-0 border-t lg:border-t-0 lg:border-l border-zinc-200 bg-zinc-50/90 overflow-y-auto p-4 sm:p-5 hidden lg:flex flex-col items-center justify-start gap-3">
          <div className="w-full max-w-[340px] flex items-center justify-between text-xs">
            <span className="font-black uppercase tracking-wider text-zinc-600">Live WhatsApp Preview</span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">Real-Time</span>
          </div>
          <WhatsAppMobilePreview
            headerType={selectedTemplate?.header_type || newTplHeaderType}
            headerContent={selectedTemplate?.header_content || newTplHeaderText}
            mediaType={mediaType || selectedTemplate?.header_type || newTplHeaderType}
            mediaUrl={mediaUrl || selectedTemplate?.header_content || newTplHeaderText}
            bodyText={previewBody}
            footerText={selectedTemplate?.footer_text || newTplFooter}
            buttons={selectedTemplate?.buttons || newTplButtons.split(',').map((b) => b.trim()).filter(Boolean)}
          />
          <div className="w-full max-w-[340px] shrink-0 p-3.5 rounded-2xl bg-white border border-zinc-200 text-[11px] space-y-1 text-zinc-600">
            <div className="flex justify-between gap-2"><span>Template:</span> <strong className="text-zinc-900 truncate">{selectedTemplate?.name || 'Draft / Unselected'}</strong></div>
            <div className="flex justify-between gap-2"><span>Eligible Audience:</span> <strong className="text-emerald-700">{audienceEval?.eligibleCount ?? '—'}</strong></div>
            <div className="flex justify-between gap-2"><span>Schedule:</span> <strong className="text-zinc-900">{scheduleMode === 'now' ? 'Send Now' : `${schedDate || 'Pick date'} ${schedTime}`}</strong></div>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Action Bar */}
      <div className="px-5 sm:px-8 py-3.5 border-t border-zinc-200 bg-white flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          className="px-4 py-2 rounded-xl bg-white border border-zinc-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
        >
          <ChevronLeft className="w-4 h-4" /> Back
        </button>

        <div className="flex items-center gap-2">
          {step === 8 ? (
            <>
              <button type="button" disabled={submitting} onClick={() => handleSaveOrLaunch(true)} className="px-4 py-2 rounded-xl bg-zinc-200 text-zinc-900 text-xs font-bold cursor-pointer">
                Save as Draft
              </button>
              <button
                type="button"
                disabled={submitting || !name.trim() || !selectedTemplateId}
                onClick={() => setConfirmOpen(true)}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {scheduleMode === 'schedule' ? 'Schedule Campaign' : 'Launch Campaign'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (step === 4 && !audienceEval) handleEvaluateAudience();
                setStep((s) => Math.min(8, s + 1));
              }}
              className="px-5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Explicit Confirmation Dialog */}
      {confirmOpen && (
        <div className="fixed inset-0 z-60 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-emerald-700 font-black text-base">
              <ShieldCheck className="w-5 h-5" /> Confirm Campaign Launch
            </div>
            <p className="text-xs text-zinc-600">
              You are about to {scheduleMode === 'schedule' ? 'schedule' : 'launch'} <strong>{name}</strong> using template{' '}
              <strong>{selectedTemplate?.name}</strong> for <strong>{audienceEval?.eligibleCount ?? 'eligible'}</strong> opted-in contacts.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmOpen(false)} className="px-4 py-2 rounded-xl bg-zinc-100 text-xs font-bold cursor-pointer">Cancel</button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSaveOrLaunch(false)}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm & {scheduleMode === 'schedule' ? 'Schedule' : 'Send Now'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
