'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  UserPlus,
  Upload,
  Download,
  RefreshCw,
  Layers,
  Search,
  Phone,
  Mail,
  MapPin,
  ShieldCheck,
  ShieldAlert,
  Ban,
  CheckCircle2,
  AlertTriangle,
  X,
  FileSpreadsheet,
  History,
  MessageSquare,
  Calendar,
  Send,
  Tag,
  Building2,
  Clock
} from 'lucide-react';

interface CrmContactsTabProps {
  employees?: string[];
  onRefresh?: () => void;
}

const TARGET_FIELDS = [
  { key: 'fullName', label: 'Full Name (Auto)' },
  { key: 'whatsappNumber', label: 'Phone / WhatsApp (Auto)' },
  { key: 'email', label: 'Email' },
  { key: 'city', label: 'City' },
  { key: 'locality', label: 'Locality' },
  { key: 'propertyType', label: 'Property Type' },
  { key: 'propertyPurpose', label: 'Property Purpose' },
  { key: 'transactionType', label: 'Transaction Type' },
  { key: 'budgetMin', label: 'Budget Minimum' },
  { key: 'budgetMax', label: 'Budget Maximum' },
  { key: 'projectInterest', label: 'Project Interest' },
  { key: 'leadSource', label: 'Lead Source' },
  { key: 'tags', label: 'Tags (comma separated)' },
  { key: 'marketingConsent', label: 'Marketing Consent (YES/NO)' },
  { key: 'consentSource', label: 'Consent Source' },
  { key: 'consentDate', label: 'Consent Date' },
  { key: 'assignedEmployee', label: 'Assigned Employee' },
  { key: 'notes', label: 'Notes' }
];

const DEFAULT_MANUAL_FORM = {
  fullName: '',
  phone: '',
  email: '',
  city: 'Pune',
  locality: '',
  propertyType: 'Residential Apartment',
  propertyPurpose: 'Self Use',
  transactionType: 'Buy',
  budgetMin: '',
  budgetMax: '',
  projectInterest: '',
  leadSource: 'Manual Entry',
  tags: '',
  marketingConsent: true,
  consentSource: 'Manual CRM Entry',
  consentDate: new Date().toISOString().slice(0, 10),
  assignedEmployee: 'Unassigned',
  notes: ''
};

export default function CrmContactsTab({ employees = [], onRefresh }: CrmContactsTabProps) {
  const [contacts, setContacts] = useState<any[]>([]);
  const [summary, setSummary] = useState({ total: 0, consented: 0, optedOut: 0, suppressed: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [consentFilter, setConsentFilter] = useState('');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Modals & Drawers
  const [showAddModal, setShowAddModal] = useState(false);
  const [manualForm, setManualForm] = useState({ ...DEFAULT_MANUAL_FORM });
  const [savingManual, setSavingManual] = useState(false);

  const [showImportModal, setShowImportModal] = useState(false);
  const [importStep, setImportStep] = useState<'upload' | 'preview' | 'done' | 'history'>('upload');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [fileHeaders, setFileHeaders] = useState<string[]>([]);
  const [showColumnMapping, setShowColumnMapping] = useState(false);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [importLoading, setImportLoading] = useState(false);
  const [previewData, setPreviewData] = useState<any>(null);
  const [importResult, setImportResult] = useState<any>(null);
  const [importHistory, setImportHistory] = useState<any[]>([]);

  const [showSegmentsModal, setShowSegmentsModal] = useState(false);
  const [segments, setSegments] = useState<any[]>([]);
  const [newSegmentName, setNewSegmentName] = useState('');

  const [selectedContactId, setSelectedContactId] = useState<number | null>(null);
  const [detailData, setDetailData] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [directWaText, setDirectWaText] = useState('');
  const [sendingDirectWa, setSendingDirectWa] = useState(false);

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const handleSendDirectWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailData?.contact?.whatsapp_number || !directWaText.trim()) return;
    setSendingDirectWa(true);
    try {
      const res = await fetch('/api/crm/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: detailData.contact.whatsapp_number,
          message: directWaText.trim(),
          leadId: detailData.contact.lead_id || undefined
        })
      });
      const data = await res.json();
      if (data.success) {
        setDirectWaText('');
        showNotice('ok', 'WhatsApp message sent successfully');
        openContactDetail(detailData.contact.id);
      } else {
        showNotice('err', data.error || 'Failed to send WhatsApp message');
      }
    } catch {
      showNotice('err', 'Network error while sending WhatsApp message');
    } finally {
      setSendingDirectWa(false);
    }
  };

  const fetchContacts = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (cityFilter.trim()) qs.set('city', cityFilter.trim());
      if (consentFilter) qs.set('consent', consentFilter);
      const res = await fetch(`/api/crm/contacts?${qs.toString()}`);
      const data = await res.json();
      if (data.success) {
        setContacts(data.contacts || []);
        setSummary(data.summary || { total: 0, consented: 0, optedOut: 0, suppressed: 0 });
      }
    } catch {
      showNotice('err', 'Failed to load contacts');
    } finally {
      setLoading(false);
    }
  }, [search, cityFilter, consentFilter]);

  useEffect(() => {
    fetchContacts();
  }, [fetchContacts]);

  const openContactDetail = async (id: number) => {
    setSelectedContactId(id);
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/crm/contacts/${id}`);
      const data = await res.json();
      if (data.success) setDetailData(data);
    } catch {
      showNotice('err', 'Could not load contact details');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveManualContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingManual(true);
    try {
      const res = await fetch('/api/crm/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...manualForm,
          budgetMin: manualForm.budgetMin ? Number(manualForm.budgetMin) : null,
          budgetMax: manualForm.budgetMax ? Number(manualForm.budgetMax) : null,
          tags: manualForm.tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
        })
      });
      const data = await res.json();
      if (!data.success) {
        showNotice('err', data.error || 'Failed to save contact');
      } else {
        showNotice('ok', `Contact ${data.action === 'updated' ? 'updated' : 'created'} successfully`);
        setShowAddModal(false);
        setManualForm({ ...DEFAULT_MANUAL_FORM });
        fetchContacts();
        onRefresh?.();
      }
    } catch {
      showNotice('err', 'Network error while saving contact');
    } finally {
      setSavingManual(false);
    }
  };

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        'Full Name': 'Rohan Deshmukh',
        'WhatsApp Number': '919822012345',
        Email: 'rohan@example.com',
        City: 'Pune',
        Locality: 'Baner',
        'Property Type': '3 BHK Apartment',
        'Property Purpose': 'Self Use',
        'Transaction Type': 'Buy',
        'Budget Minimum': 9000000,
        'Budget Maximum': 14000000,
        'Project Interest': 'Baner Luxury Residences',
        'Lead Source': 'Excel Import',
        Tags: 'Pune, 3BHK, High Intent',
        'Marketing Consent': 'YES',
        'Consent Source': 'Website Inquiry Form',
        'Consent Date': new Date().toISOString().slice(0, 10),
        'Assigned Employee': employees[0] || 'Unassigned',
        Notes: 'Interested in ready possession near Baner High Street'
      }
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Contacts');
    XLSX.writeFile(wb, 'Truedeal_WhatsApp_Contacts_Import_Template.xlsx');
  };

  const handleFileSelect = async (file: File | null) => {
    if (!file) return;
    setImportFile(file);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1 });
      const headers = Array.isArray(rows[0]) ? rows[0].map((h) => String(h || '').trim()).filter(Boolean) : [];
      setFileHeaders(headers);

      // Auto-map matching headers
      const autoMap: Record<string, string> = {};
      for (const field of TARGET_FIELDS) {
        const cleanLabel = field.label.replace(/\s*\*|\s*\(.*?\)/g, '').toLowerCase();
        const found = headers.find((h) => {
          const lh = h.toLowerCase();
          return (
            lh === cleanLabel ||
            lh === field.key.toLowerCase() ||
            (field.key === 'whatsappNumber' && (lh.includes('whatsapp') || lh.includes('phone') || lh.includes('mobile'))) ||
            (field.key === 'fullName' && lh.includes('name'))
          );
        });
        if (found) autoMap[field.key] = found;
      }
      setColumnMapping(autoMap);
    } catch {
      showNotice('err', 'Could not parse spreadsheet headers');
    }
  };

  const runImportPreview = async () => {
    if (!importFile) return;
    setImportLoading(true);
    try {
      const fd = new FormData();
      fd.append('file', importFile);
      fd.append('mode', 'preview');
      fd.append('columnMapping', JSON.stringify(columnMapping));
      const res = await fetch('/api/crm/contacts/import', { method: 'POST', body: fd });
      const data = await res.json();
      if (!data.success) {
        showNotice('err', data.error || 'Preview failed');
      } else {
        setPreviewData(data);
        setImportStep('preview');
      }
    } catch {
      showNotice('err', 'Failed to preview import');
    } finally {
      setImportLoading(false);
    }
  };

  const confirmImport = async () => {
    if (!importFile) return;
    setImportLoading(true);
    try {
      const fd = new FormData();
      fd.append('file', importFile);
      fd.append('mode', 'confirm');
      fd.append('columnMapping', JSON.stringify(columnMapping));
      const res = await fetch('/api/crm/contacts/import', { method: 'POST', body: fd });
      const data = await res.json();
      if (!data.success) {
        showNotice('err', data.error || 'Import failed');
      } else {
        setImportResult(data);
        setImportStep('done');
        fetchContacts();
        onRefresh?.();
      }
    } catch {
      showNotice('err', 'Failed to confirm import');
    } finally {
      setImportLoading(false);
    }
  };

  const downloadImportReport = () => {
    const rows = importResult?.reportRows || previewData?.previewRows || [];
    if (!rows.length) return;
    const csvRows = [
      ['Row #', 'Name', 'Phone', 'Normalized E.164', 'Action / Status', 'Consent', 'Errors'],
      ...rows.map((r: any) => [
        r.rowNumber,
        r.name || r.fullName || '',
        r.phone || r.rawPhone || '',
        r.normalizedPhone || r.phone || '',
        r.action || r.status || '',
        r.marketingConsent !== undefined ? (r.marketingConsent ? 'YES' : 'NO') : '',
        r.error || r.errorMsg || ''
      ])
    ];
    const csv = csvRows
      .map((line) => line.map((c: any) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `truedeal-import-report-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const loadImportHistory = async () => {
    setImportStep('history');
    try {
      const res = await fetch('/api/crm/contacts/import');
      const data = await res.json();
      if (data.success) setImportHistory(data.imports || []);
    } catch {
      showNotice('err', 'Failed to load import history');
    }
  };

  const loadSegments = async () => {
    setShowSegmentsModal(true);
    try {
      const res = await fetch('/api/crm/contacts/segments');
      const data = await res.json();
      if (data.success) setSegments(data.segments || []);
    } catch {
      showNotice('err', 'Failed to load segments');
    }
  };

  const saveCurrentFilterAsSegment = async () => {
    if (!newSegmentName.trim()) return;
    try {
      const res = await fetch('/api/crm/contacts/segments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newSegmentName.trim(),
          description: `Saved from Contacts filter`,
          filters: { city: cityFilter || undefined, search: search || undefined, consent: consentFilter || undefined }
        })
      });
      const data = await res.json();
      if (data.success) {
        setNewSegmentName('');
        loadSegments();
        showNotice('ok', 'Segment saved');
      }
    } catch {
      showNotice('err', 'Failed to save segment');
    }
  };

  const updateConsentExplicit = async (contactId: number, consent: boolean) => {
    try {
      const res = await fetch(`/api/crm/contacts/${contactId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          explicitConsentUpdate: true,
          marketingConsent: consent,
          optedOut: !consent,
          consentSource: 'CRM Admin Explicit Toggle'
        })
      });
      const data = await res.json();
      if (data.success) {
        showNotice('ok', `Consent updated to ${consent ? 'Opted-In' : 'Opted-Out'}`);
        openContactDetail(contactId);
        fetchContacts();
      }
    } catch {
      showNotice('err', 'Failed to update consent');
    }
  };

  const uniqueCities = useMemo(() => {
    const s = new Set<string>();
    contacts.forEach((c) => {
      if (c.city) s.add(c.city);
    });
    return Array.from(s);
  }, [contacts]);

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className={`px-4 py-3 rounded-xl text-sm font-medium flex items-center justify-between border ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{toast.text}</span>
          <button onClick={() => setToast(null)} className="opacity-60 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header + 5 Required Buttons */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-zinc-900">WhatsApp Contacts & Consent Directory</h2>
            <p className="text-sm text-zinc-500 mt-0.5">
              Single source of truth for WhatsApp contacts, Excel imports, consent tracking, and campaign targeting.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition"
            >
              <UserPlus className="w-4 h-4" />
              Add Contact
            </button>
            <button
              onClick={() => {
                setImportStep('upload');
                setPreviewData(null);
                setImportResult(null);
                setShowImportModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
            >
              <Upload className="w-4 h-4" />
              Bulk Import Excel
            </button>
            <a
              href="/api/crm/contacts?format=csv"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-sm font-semibold transition"
            >
              <Download className="w-4 h-4" />
              Export Contacts
            </a>
            <button
              onClick={fetchContacts}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-sm font-semibold transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh Contacts
            </button>
            <button
              onClick={loadSegments}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold transition"
            >
              <Layers className="w-4 h-4" />
              Manage Segments
            </button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
          <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
            <div className="text-xs font-medium text-zinc-500">Total Contacts</div>
            <div className="text-2xl font-bold text-zinc-900 mt-0.5">{summary.total}</div>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
            <div className="text-xs font-medium text-emerald-700">Marketing Consented</div>
            <div className="text-2xl font-bold text-emerald-800 mt-0.5">{summary.consented}</div>
          </div>
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
            <div className="text-xs font-medium text-amber-700">Opted-Out</div>
            <div className="text-2xl font-bold text-amber-800 mt-0.5">{summary.optedOut}</div>
          </div>
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
            <div className="text-xs font-medium text-rose-700">Suppressed</div>
            <div className="text-2xl font-bold text-rose-800 mt-0.5">{summary.suppressed}</div>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mt-4">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, WhatsApp number, email, project..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white"
          >
            <option value="">All Cities</option>
            {uniqueCities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={consentFilter}
            onChange={(e) => setConsentFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white"
          >
            <option value="">All Consent Statuses</option>
            <option value="consented">Eligible (Consented)</option>
            <option value="no_consent">No Consent</option>
            <option value="opted_out">Opted-Out (STOP)</option>
          </select>
        </div>
      </div>

      {/* Contacts Table */}
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-zinc-50 border-b border-zinc-200 text-xs uppercase text-zinc-500">
              <tr>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Property Requirement</th>
                <th className="px-4 py-3">Budget</th>
                <th className="px-4 py-3">Source & Tags</th>
                <th className="px-4 py-3">Consent</th>
                <th className="px-4 py-3">Assigned</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-zinc-400">
                    Loading contacts...
                  </td>
                </tr>
              ) : contacts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-zinc-400">
                    No contacts found. Use "Add Contact" or "Bulk Import Excel" to get started.
                  </td>
                </tr>
              ) : (
                contacts.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => openContactDetail(c.id)}
                    className="hover:bg-amber-50/40 cursor-pointer transition"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-zinc-900">{c.full_name}</div>
                      <div className="text-xs text-zinc-500 flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3 text-emerald-600" />
                        {c.whatsapp_number}
                      </div>
                      {c.email && <div className="text-xs text-zinc-400">{c.email}</div>}
                    </td>
                    <td className="px-4 py-3 text-zinc-700">
                      {[c.locality, c.city].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-zinc-800 font-medium">{c.property_type || '—'}</div>
                      <div className="text-xs text-zinc-500">{c.project_interest || c.transaction_type || ''}</div>
                    </td>
                    <td className="px-4 py-3 text-zinc-700">
                      {c.budget_min || c.budget_max
                        ? `₹${c.budget_min ? Number(c.budget_min).toLocaleString('en-IN') : '0'} - ₹${c.budget_max ? Number(c.budget_max).toLocaleString('en-IN') : 'Any'}`
                        : 'On Request'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-medium text-zinc-700">{c.lead_source || 'Manual'}</div>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {(c.tags || []).slice(0, 3).map((t: string) => (
                          <span key={t} className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 text-[10px]">
                            {t}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {c.opted_out || c.is_suppressed ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700">
                          <Ban className="w-3 h-3" /> Opted Out
                        </span>
                      ) : c.marketing_consent ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
                          <ShieldCheck className="w-3 h-3" /> Consented
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-zinc-100 text-zinc-600">
                          <ShieldAlert className="w-3 h-3" /> No Consent
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-700">{c.assigned_employee || 'Unassigned'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Manual Contact Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-200">
              <h3 className="text-lg font-bold text-zinc-900">Add WhatsApp Contact</h3>
              <button onClick={() => setShowAddModal(false)} className="p-1 rounded-lg hover:bg-zinc-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveManualContact} className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 text-sm">
              <div>
                <label className="font-medium text-zinc-700">Full Name (Optional)</label>
                <input
                  value={manualForm.fullName}
                  onChange={(e) => setManualForm({ ...manualForm, fullName: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200"
                />
              </div>
              <div>
                <label className="font-medium text-zinc-700">WhatsApp Number / Number *</label>
                <input
                  required
                  placeholder="+91 98200 00000"
                  value={manualForm.phone}
                  onChange={(e) => setManualForm({ ...manualForm, phone: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200"
                />
              </div>
              <div>
                <label className="font-medium text-zinc-700">Email</label>
                <input
                  type="email"
                  value={manualForm.email}
                  onChange={(e) => setManualForm({ ...manualForm, email: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200"
                />
              </div>
              <div>
                <label className="font-medium text-zinc-700">City</label>
                <input
                  value={manualForm.city}
                  onChange={(e) => setManualForm({ ...manualForm, city: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200"
                />
              </div>
              <div>
                <label className="font-medium text-zinc-700">Locality</label>
                <input
                  value={manualForm.locality}
                  onChange={(e) => setManualForm({ ...manualForm, locality: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200"
                />
              </div>
              <div>
                <label className="font-medium text-zinc-700">Property Type</label>
                <input
                  value={manualForm.propertyType}
                  onChange={(e) => setManualForm({ ...manualForm, propertyType: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200"
                />
              </div>
              <div>
                <label className="font-medium text-zinc-700">Property Purpose</label>
                <select
                  value={manualForm.propertyPurpose}
                  onChange={(e) => setManualForm({ ...manualForm, propertyPurpose: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200 bg-white"
                >
                  <option value="Self Use">Self Use</option>
                  <option value="Investment">Investment</option>
                  <option value="Commercial Lease">Commercial Lease</option>
                </select>
              </div>
              <div>
                <label className="font-medium text-zinc-700">Transaction Type</label>
                <select
                  value={manualForm.transactionType}
                  onChange={(e) => setManualForm({ ...manualForm, transactionType: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200 bg-white"
                >
                  <option value="Buy">Buy</option>
                  <option value="Rent / Lease">Rent / Lease</option>
                </select>
              </div>
              <div>
                <label className="font-medium text-zinc-700">Budget Minimum (₹)</label>
                <input
                  type="number"
                  value={manualForm.budgetMin}
                  onChange={(e) => setManualForm({ ...manualForm, budgetMin: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200"
                />
              </div>
              <div>
                <label className="font-medium text-zinc-700">Budget Maximum (₹)</label>
                <input
                  type="number"
                  value={manualForm.budgetMax}
                  onChange={(e) => setManualForm({ ...manualForm, budgetMax: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200"
                />
              </div>
              <div>
                <label className="font-medium text-zinc-700">Project Interest</label>
                <input
                  value={manualForm.projectInterest}
                  onChange={(e) => setManualForm({ ...manualForm, projectInterest: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200"
                />
              </div>
              <div>
                <label className="font-medium text-zinc-700">Lead Source</label>
                <input
                  value={manualForm.leadSource}
                  onChange={(e) => setManualForm({ ...manualForm, leadSource: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200"
                />
              </div>
              <div>
                <label className="font-medium text-zinc-700">Tags (comma separated)</label>
                <input
                  placeholder="VIP, Pune, 3BHK"
                  value={manualForm.tags}
                  onChange={(e) => setManualForm({ ...manualForm, tags: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200"
                />
              </div>
              <div>
                <label className="font-medium text-zinc-700">Assigned Employee</label>
                <select
                  value={manualForm.assignedEmployee}
                  onChange={(e) => setManualForm({ ...manualForm, assignedEmployee: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200 bg-white"
                >
                  <option value="Unassigned">Unassigned</option>
                  {employees.map((emp) => (
                    <option key={emp} value={emp}>
                      {emp}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2 pt-4">
                <input
                  id="manualConsent"
                  type="checkbox"
                  checked={manualForm.marketingConsent}
                  onChange={(e) => setManualForm({ ...manualForm, marketingConsent: e.target.checked })}
                  className="w-4 h-4 accent-emerald-600"
                />
                <label htmlFor="manualConsent" className="font-medium text-zinc-800">
                  Marketing Consent Obtained
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-medium text-zinc-700">Consent Source</label>
                  <input
                    value={manualForm.consentSource}
                    onChange={(e) => setManualForm({ ...manualForm, consentSource: e.target.value })}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200"
                  />
                </div>
                <div>
                  <label className="font-medium text-zinc-700">Consent Date</label>
                  <input
                    type="date"
                    value={manualForm.consentDate}
                    onChange={(e) => setManualForm({ ...manualForm, consentDate: e.target.value })}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200"
                  />
                </div>
              </div>
              <div className="md:col-span-2">
                <label className="font-medium text-zinc-700">Notes</label>
                <textarea
                  rows={2}
                  value={manualForm.notes}
                  onChange={(e) => setManualForm({ ...manualForm, notes: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-zinc-200"
                />
              </div>
              <div className="md:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-100 text-zinc-700 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingManual}
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold disabled:opacity-50"
                >
                  {savingManual ? 'Saving...' : 'Save Contact'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Excel / CSV Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-200">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                <h3 className="text-lg font-bold text-zinc-900">Bulk Excel / CSV Contact Import</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={loadImportHistory}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-xs font-semibold"
                >
                  <History className="w-3.5 h-3.5" /> Import History
                </button>
                <button onClick={() => setShowImportModal(false)} className="p-1 rounded-lg hover:bg-zinc-100">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {importStep === 'upload' && (
              <div className="space-y-4 mt-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200">
                  <div>
                    <div className="font-semibold text-amber-900 text-sm">Need the standardized template?</div>
                    <div className="text-xs text-amber-700">
                      Download Truedeal_WhatsApp_Contacts_Import_Template.xlsx with all 18 columns.
                    </div>
                  </div>
                  <button
                    onClick={handleDownloadTemplate}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Template (.xlsx)
                  </button>
                </div>

                <div className="border-2 border-dashed border-zinc-300 rounded-2xl p-6 text-center">
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={(e) => handleFileSelect(e.target.files?.[0] || null)}
                    className="block mx-auto text-sm"
                  />
                  <p className="text-xs text-zinc-500 mt-2">
                    Supports .xlsx, .xls, and .csv up to 5 MB. Phone numbers are normalized to E.164 and deduplicated automatically.
                  </p>
                </div>

                {importFile && (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="text-emerald-900">
                        <strong>{importFile.name}</strong> ready ({fileHeaders.length} columns detected). Any column layout is accepted automatically — no fixed fields required.
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowColumnMapping((v) => !v)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 font-semibold cursor-pointer"
                      >
                        {showColumnMapping ? 'Hide Column Mapping' : 'Customize Mapping (Optional)'}
                      </button>
                    </div>

                    {showColumnMapping && fileHeaders.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                        {TARGET_FIELDS.map((f) => (
                          <div key={f.key} className="text-xs">
                            <label className="font-medium text-zinc-700 block mb-1">{f.label}</label>
                            <select
                              value={columnMapping[f.key] || ''}
                              onChange={(e) => setColumnMapping({ ...columnMapping, [f.key]: e.target.value })}
                              className="w-full px-2 py-1.5 rounded-lg border border-zinc-200 bg-white"
                            >
                              <option value="">— Skip / Auto —</option>
                              {fileHeaders.map((h) => (
                                <option key={h} value={h}>
                                  {h}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex justify-end pt-1">
                      <button
                        onClick={runImportPreview}
                        disabled={importLoading}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {importLoading ? 'Validating...' : 'Auto-Detect & Preview Import'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {importStep === 'preview' && previewData && (
              <div className="space-y-4 mt-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                    <div className="text-zinc-500">Total Uploaded Rows</div>
                    <div className="text-xl font-bold text-zinc-900">{previewData.summary.totalRows}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <div className="text-emerald-700">Valid Rows</div>
                    <div className="text-xl font-bold text-emerald-800">{previewData.summary.validRows}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                    <div className="text-blue-700">New Contacts</div>
                    <div className="text-xl font-bold text-blue-800">{previewData.summary.newContacts}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                    <div className="text-amber-700">Existing Contacts (Update)</div>
                    <div className="text-xl font-bold text-amber-800">{previewData.summary.existingContacts}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                    <div className="text-rose-700">Invalid Phone Numbers</div>
                    <div className="text-xl font-bold text-rose-800">{previewData.summary.invalidPhones ?? 0}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                    <div className="text-rose-700">Duplicate Rows in File</div>
                    <div className="text-xl font-bold text-rose-800">{previewData.summary.duplicateInFile ?? 0}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                    <div className="text-rose-700">Missing Mandatory Fields</div>
                    <div className="text-xl font-bold text-rose-800">{previewData.summary.missingMandatory ?? 0}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-zinc-100 border border-zinc-200">
                    <div className="text-zinc-600">Without Marketing Consent</div>
                    <div className="text-xl font-bold text-zinc-800">{previewData.summary.noConsentRows ?? 0}</div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    Compliance Guard: Existing opted-out contacts will NEVER be flipped to opted-in by this spreadsheet.
                  </span>
                </div>

                <div className="max-h-64 overflow-y-auto border border-zinc-200 rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Name</th>
                        <th className="px-3 py-2">Phone (E.164)</th>
                        <th className="px-3 py-2">Action</th>
                        <th className="px-3 py-2">Consent</th>
                        <th className="px-3 py-2">Errors / Warnings</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {(previewData.previewRows || []).slice(0, 100).map((r: any) => (
                        <tr key={r.rowNumber}>
                          <td className="px-3 py-2">{r.rowNumber}</td>
                          <td className="px-3 py-2 font-medium">{r.fullName || '—'}</td>
                          <td className="px-3 py-2">{r.normalizedPhone || r.rawPhone || '—'}</td>
                          <td className="px-3 py-2 uppercase font-semibold">{r.status}</td>
                          <td className="px-3 py-2">{r.marketingConsent ? 'YES' : 'NO'}</td>
                          <td className="px-3 py-2 text-rose-600">
                            {r.errorMsg || 'OK'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-between items-center pt-2">
                  <button
                    onClick={() => setImportStep('upload')}
                    className="px-4 py-2 rounded-xl bg-zinc-100 text-zinc-700 text-sm font-medium"
                  >
                    Back
                  </button>
                  <button
                    onClick={confirmImport}
                    disabled={importLoading || previewData.summary.validRows === 0}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50"
                  >
                    {importLoading ? 'Importing...' : `Confirm & Import ${previewData.summary.validRows} Valid Contacts`}
                  </button>
                </div>
              </div>
            )}

            {importStep === 'done' && importResult && (
              <div className="space-y-4 mt-4 text-center py-6">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                <h4 className="text-lg font-bold text-zinc-900">Import Completed</h4>
                <p className="text-sm text-zinc-600">
                  Inserted: <strong>{importResult.summary?.insertedCount || 0}</strong> | Updated:{' '}
                  <strong>{importResult.summary?.updatedCount || 0}</strong> | Failed/Skipped:{' '}
                  <strong>
                    {(importResult.summary?.invalidPhones || 0) +
                      (importResult.summary?.duplicateInFile || 0) +
                      (importResult.summary?.missingMandatory || 0)}
                  </strong>
                </p>
                <div className="flex justify-center gap-3 pt-2">
                  <button
                    onClick={downloadImportReport}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-900 text-white text-sm font-semibold"
                  >
                    <Download className="w-4 h-4" /> Download Import Report (CSV)
                  </button>
                  <button
                    onClick={() => setShowImportModal(false)}
                    className="px-4 py-2 rounded-xl bg-zinc-100 text-zinc-800 text-sm font-semibold"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}

            {importStep === 'history' && (
              <div className="space-y-3 mt-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-zinc-900 text-sm">Recent Import Batches</h4>
                  <button
                    onClick={() => setImportStep('upload')}
                    className="text-xs font-semibold text-amber-700 hover:underline"
                  >
                    Back to Upload
                  </button>
                </div>
                <div className="border border-zinc-200 rounded-xl overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500">
                      <tr>
                        <th className="px-3 py-2">File</th>
                        <th className="px-3 py-2">Total</th>
                        <th className="px-3 py-2">Inserted</th>
                        <th className="px-3 py-2">Updated</th>
                        <th className="px-3 py-2">Failed</th>
                        <th className="px-3 py-2">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {importHistory.map((h) => (
                        <tr key={h.id}>
                          <td className="px-3 py-2 font-medium">{h.file_name}</td>
                          <td className="px-3 py-2">{h.total_rows}</td>
                          <td className="px-3 py-2 text-emerald-700">{h.inserted_count}</td>
                          <td className="px-3 py-2 text-amber-700">{h.updated_count}</td>
                          <td className="px-3 py-2 text-rose-700">{h.failed_count}</td>
                          <td className="px-3 py-2 text-zinc-500">
                            {new Date(h.created_at).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Segments Modal */}
      {showSegmentsModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-200">
              <h3 className="text-lg font-bold text-zinc-900">Audience Segments</h3>
              <button onClick={() => setShowSegmentsModal(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex gap-2">
              <input
                value={newSegmentName}
                onChange={(e) => setNewSegmentName(e.target.value)}
                placeholder="Save current filters as segment..."
                className="flex-1 px-3 py-2 rounded-xl border border-zinc-200 text-sm"
              />
              <button
                onClick={saveCurrentFilterAsSegment}
                className="px-4 py-2 rounded-xl bg-amber-600 text-white text-sm font-semibold"
              >
                Save
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-zinc-100">
              {segments.length === 0 ? (
                <div className="text-sm text-zinc-400 py-6 text-center">No saved segments yet.</div>
              ) : (
                segments.map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between text-sm">
                    <div>
                      <div className="font-semibold text-zinc-800">{s.name}</div>
                      <div className="text-xs text-zinc-500">{s.description || 'Custom audience filter'}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-zinc-100 text-xs font-medium">
                      {s.estimated_count ?? 0} contacts
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Contact Detail Drawer */}
      {selectedContactId !== null && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
          <div className="bg-white w-full max-w-2xl h-full overflow-y-auto p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-200">
              <h3 className="text-lg font-bold text-zinc-900">Contact 360° Detail</h3>
              <button
                onClick={() => {
                  setSelectedContactId(null);
                  setDetailData(null);
                }}
                className="p-1.5 rounded-lg hover:bg-zinc-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailLoading || !detailData ? (
              <div className="py-12 text-center text-zinc-400">Loading contact profile...</div>
            ) : (
              <div className="space-y-5 mt-4 text-sm">
                {/* Profile & Consent */}
                <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-lg font-bold text-zinc-900">{detailData.contact.full_name}</div>
                      <div className="text-zinc-600 flex items-center gap-3 mt-1">
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-emerald-600" /> {detailData.contact.whatsapp_number}
                        </span>
                        {detailData.contact.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5 text-zinc-500" /> {detailData.contact.email}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {detailData.contact.marketing_consent && !detailData.contact.opted_out ? (
                        <button
                          onClick={() => updateConsentExplicit(detailData.contact.id, false)}
                          className="px-3 py-1.5 rounded-lg bg-rose-100 text-rose-700 text-xs font-semibold"
                        >
                          Mark Opted-Out
                        </button>
                      ) : (
                        <button
                          onClick={() => updateConsentExplicit(detailData.contact.id, true)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-700 text-xs font-semibold"
                        >
                          Grant Explicit Consent
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 text-xs text-zinc-600">
                    <div>Location: {[detailData.contact.locality, detailData.contact.city].filter(Boolean).join(', ') || '—'}</div>
                    <div>Assigned: {detailData.contact.assigned_employee || 'Unassigned'}</div>
                    <div>Source: {detailData.contact.lead_source || '—'}</div>
                    <div>Consent Source: {detailData.contact.consent_source || '—'}</div>
                    <div>Property: {detailData.contact.property_type || '—'} ({detailData.contact.transaction_type || '—'})</div>
                    <div>Project: {detailData.contact.project_interest || '—'}</div>
                  </div>
                  {(detailData.contact.tags || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      {detailData.contact.tags.map((t: string) => (
                        <span key={t} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs">
                          <Tag className="w-3 h-3" /> {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Quick Send Direct WhatsApp Message */}
                <form onSubmit={handleSendDirectWhatsApp} className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2">
                  <div className="font-semibold text-emerald-900 flex items-center gap-1.5 text-xs">
                    <Send className="w-3.5 h-3.5 text-emerald-600" /> Send Direct WhatsApp Message
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={directWaText}
                      onChange={(e) => setDirectWaText(e.target.value)}
                      placeholder={`Message ${detailData.contact.full_name} on WhatsApp...`}
                      className="flex-1 px-3 py-2 rounded-xl border border-emerald-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="submit"
                      disabled={sendingDirectWa || !directWaText.trim()}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {sendingDirectWa ? 'Sending...' : 'Send'}
                    </button>
                  </div>
                </form>

                {/* Linked Lead */}
                {detailData.lead && (
                  <div className="p-4 rounded-xl border border-zinc-200">
                    <div className="font-semibold text-zinc-900 flex items-center gap-1.5 mb-1">
                      <Building2 className="w-4 h-4 text-amber-600" /> Linked CRM Lead ({detailData.lead.code})
                    </div>
                    <div className="text-xs text-zinc-600">
                      Status: <strong>{detailData.lead.status}</strong> | Stage: <strong>{detailData.lead.stage}</strong> | Budget:{' '}
                      <strong>{detailData.lead.budget}</strong>
                    </div>
                  </div>
                )}

                {/* Campaign Participation */}
                <div>
                  <div className="font-semibold text-zinc-900 flex items-center gap-1.5 mb-2">
                    <Send className="w-4 h-4 text-amber-600" /> Campaign Participation ({detailData.campaigns?.length || 0})
                  </div>
                  <div className="space-y-2">
                    {(detailData.campaigns || []).map((cp: any) => (
                      <div key={cp.id} className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs flex justify-between">
                        <span>{cp.campaign_name}</span>
                        <span className="font-semibold">{cp.status}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Message History */}
                <div>
                  <div className="font-semibold text-zinc-900 flex items-center gap-1.5 mb-2">
                    <MessageSquare className="w-4 h-4 text-emerald-600" /> WhatsApp Message History ({detailData.messages?.length || 0})
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {(detailData.messages || []).map((m: any) => (
                      <div key={m.id} className="p-2.5 rounded-xl border border-zinc-200 text-xs">
                        <div className="flex justify-between text-zinc-400 mb-1">
                          <span>{m.direction === 'outbound' ? 'Outbound' : 'Inbound'}</span>
                          <span>{new Date(m.created_at).toLocaleString()}</span>
                        </div>
                        <div className="text-zinc-800">{m.body}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Follow-ups & Site Visits */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="font-semibold text-zinc-900 flex items-center gap-1.5 mb-2">
                      <Clock className="w-4 h-4 text-blue-600" /> Follow-ups ({detailData.followups?.length || 0})
                    </div>
                    {(detailData.followups || []).map((f: any) => (
                      <div key={f.id} className="p-2 rounded-lg bg-zinc-50 border border-zinc-200 text-xs mb-1.5">
                        {f.followup_type} — {f.status} ({f.due_date?.slice(0, 10)})
                      </div>
                    ))}
                  </div>
                  <div>
                    <div className="font-semibold text-zinc-900 flex items-center gap-1.5 mb-2">
                      <Calendar className="w-4 h-4 text-purple-600" /> Site Visits ({detailData.siteVisits?.length || 0})
                    </div>
                    {(detailData.siteVisits || []).map((v: any) => (
                      <div key={v.id} className="p-2 rounded-lg bg-zinc-50 border border-zinc-200 text-xs mb-1.5">
                        {v.propertyTitle || 'Site Visit'} — {v.status}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
