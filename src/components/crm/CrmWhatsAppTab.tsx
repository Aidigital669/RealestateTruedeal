'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MessageCircle,
  Users,
  FileText,
  CalendarCheck,
  Send,
  RefreshCw,
  Phone,
  Loader2,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Search,
  MapPin,
  Building2,
  Clock,
  CheckCheck,
  UserCheck,
  Tag,
  StickyNote,
  CheckSquare,
  Plus
} from 'lucide-react';

type SubTab = 'chat' | 'leads' | 'enquiries' | 'visits';
type InboxFilter =
  | 'all'
  | 'unread'
  | 'new_enquiries'
  | 'assigned'
  | 'unassigned'
  | 'interested'
  | 'followup_pending'
  | 'site_visit'
  | 'converted';

interface ChatThread {
  phone: string;
  name: string;
  leadId?: number | null;
  leadCode?: string;
  assignedTo: string;
  stage?: string;
  status?: string;
  intent?: string;
  propertyTitle?: string;
  budget?: string;
  locationPref?: string;
  campaignSource?: string;
  notes?: string;
  tags: string[];
  isUnread: boolean;
  isResolved: boolean;
  dormant?: boolean;
  lastMessageText: string;
  lastMessageAt: string;
  messages: any[];
}

function formatDate(val: any): string {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatMessageBody(msg: any): string {
  const raw = String(msg?.body || msg?.message || msg?.text || msg?.content || '').trim();
  if (!raw) return `[${msg?.type || msg?.message_type || 'message'}]`;

  const tplMatch = raw.match(/^\[template:([^\]]+)\]\s*(\[[\s\S]*\])?$/);
  if (tplMatch) {
    const tplName = tplMatch[1].replace(/^t\d+_/, '').replace(/_/g, ' ');
    let paramsText = '';
    if (tplMatch[2]) {
      try {
        const parsed = JSON.parse(tplMatch[2]);
        const vals: string[] = [];
        if (Array.isArray(parsed)) {
          for (const comp of parsed) {
            if (Array.isArray(comp?.parameters)) {
              for (const p of comp.parameters) {
                if (p?.text) vals.push(String(p.text));
              }
            }
          }
        }
        if (vals.length > 0) paramsText = `: ${vals.join(' • ')}`;
      } catch {}
    }
    return `Template (${tplName})${paramsText}`;
  }
  return raw;
}

function formatBudget(minVal: any, maxVal: any, fallback?: any): string {
  if (fallback) return String(fallback);
  if (minVal && maxVal) return `₹${minVal} - ₹${maxVal}`;
  if (minVal) return `From ₹${minVal}`;
  if (maxVal) return `Up to ₹${maxVal}`;
  return '';
}

const INBOX_FILTERS: { id: InboxFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'new_enquiries', label: 'New Enquiries' },
  { id: 'assigned', label: 'Assigned' },
  { id: 'unassigned', label: 'Unassigned' },
  { id: 'interested', label: 'Interested' },
  { id: 'followup_pending', label: 'Follow-up Pending' },
  { id: 'site_visit', label: 'Site Visit' },
  { id: 'converted', label: 'Converted' }
];

export function CrmWhatsAppTab() {
  const [activeSubTab, setActiveSubTab] = useState<SubTab>('chat');
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>('all');
  const [loading, setLoading] = useState(true);
  const [needsApiKey, setNeedsApiKey] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [leads, setLeads] = useState<any[]>([]);
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const [visits, setVisits] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [crmLeads, setCrmLeads] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [localMessages, setLocalMessages] = useState<any[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPhone, setSelectedPhone] = useState<string>('');
  const [replyMessage, setReplyMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sendStatus, setSendStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Shared Inbox CRM Context state
  const [noteInput, setNoteInput] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [savingCtx, setSavingCtx] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const fetchWhatsAppData = async () => {
    setLoading(true);
    setError(null);
    setNeedsApiKey(false);
    try {
      const res = await fetch('/api/crm/whatsapp?resource=all', { cache: 'no-store' });
      const data = await res.json();
      if (data.needsApiKey) {
        setNeedsApiKey(true);
        setError(data.error || 'WHATSAPP_CRM_API_KEY is not configured.');
        return;
      }
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load WF-13 WhatsApp CRM');
      }
      setLeads(Array.isArray(data.leads) ? data.leads : []);
      setEnquiries(Array.isArray(data.enquiries) ? data.enquiries : []);
      setVisits(Array.isArray(data.visits) ? data.visits : []);
      setMessages(Array.isArray(data.messages) ? data.messages : []);
      setCrmLeads(Array.isArray(data.crmLeads) ? data.crmLeads : []);
      setEmployees(Array.isArray(data.employees) ? data.employees : []);
      setLocalMessages(Array.isArray(data.localMessages) ? data.localMessages : []);
    } catch (err: any) {
      setError(err?.message || 'Unable to connect to WhatsApp CRM (WF-13).');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWhatsAppData();
  }, []);

  const crmLeadByPhone = useMemo(() => {
    const map = new Map<string, any>();
    for (const cl of crmLeads) {
      const digits = String(cl.phone || '').replace(/\D/g, '').slice(-10);
      if (digits) map.set(digits, cl);
    }
    return map;
  }, [crmLeads]);

  const contactDirectory = useMemo(() => {
    const map = new Map<
      string,
      { name: string; stage?: string; intent?: string; propertyTitle?: string; locationPref?: string; dormant?: boolean }
    >();

    for (const v of visits) {
      const custPhone = String(v?.customer?.phone || '').trim();
      if (custPhone && !map.has(custPhone)) {
        map.set(custPhone, {
          name: v.customer?.name || custPhone,
          stage: v.customer?.stage,
          propertyTitle: v.property?.title
        });
      }
    }
    for (const enq of enquiries) {
      const ph = String(enq?.lead?.phone || '').trim();
      if (ph) {
        const existing = map.get(ph);
        map.set(ph, {
          name: enq.lead?.name || existing?.name || ph,
          stage: enq.lead?.stage || existing?.stage,
          locationPref: enq.buyer?.locations || existing?.locationPref,
          propertyTitle: existing?.propertyTitle
        });
      }
    }
    for (const l of leads) {
      const ph = String(l?.phone || '').trim();
      if (ph) {
        const existing = map.get(ph);
        map.set(ph, {
          name: (l.name && l.name !== 'there' ? l.name : existing?.name) || l.name || ph,
          stage: l.stage || existing?.stage,
          intent: l.intent,
          propertyTitle: l.selected_property?.title || existing?.propertyTitle,
          locationPref: l.location_pref || existing?.locationPref,
          dormant: Boolean(l.dormant)
        });
      }
    }
    return map;
  }, [leads, enquiries, visits]);

  const threads: ChatThread[] = useMemo(() => {
    const grouped = new Map<string, any[]>();
    const allMsgs = [...messages, ...localMessages];

    for (const m of allMsgs) {
      const ph = String(m?.phone || m?.wa_id || m?.from || m?.to || '').trim();
      if (!ph) continue;
      if (!grouped.has(ph)) grouped.set(ph, []);
      grouped.get(ph)!.push(m);
    }

    for (const l of leads) {
      const ph = String(l?.phone || '').trim();
      if (ph && !grouped.has(ph)) grouped.set(ph, []);
    }

    const list: ChatThread[] = [];
    for (const [phone, msgs] of grouped.entries()) {
      const sortedMsgs = [...msgs].sort(
        (a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
      );
      const lastMsg = sortedMsgs[sortedMsgs.length - 1];
      const info = contactDirectory.get(phone);
      const digits = phone.replace(/\D/g, '').slice(-10);
      const crmMatch = digits ? crmLeadByPhone.get(digits) : null;

      const tags: string[] = Array.isArray(crmMatch?.dna?.tags) ? crmMatch.dna.tags : [];
      const isResolved = Boolean(crmMatch?.dna?.inboxResolved) || sortedMsgs.some((m) => m.is_resolved);
      const isUnread = sortedMsgs.some((m) => m.direction === 'inbound' && m.is_read === false);

      list.push({
        phone,
        name: crmMatch?.name || info?.name || phone,
        leadId: crmMatch?.id || null,
        leadCode: crmMatch?.code || undefined,
        assignedTo: crmMatch?.assigned_to || 'Unassigned',
        stage: crmMatch?.stage || info?.stage || lastMsg?.stage_at_time || 'new',
        status: crmMatch?.status || 'New',
        intent: info?.intent,
        propertyTitle: crmMatch?.property_interest || info?.propertyTitle,
        budget: crmMatch?.budget || undefined,
        locationPref: crmMatch?.location || info?.locationPref,
        campaignSource: crmMatch?.source || 'WhatsApp WF-13',
        notes: crmMatch?.notes || '',
        tags,
        isUnread,
        isResolved,
        dormant: info?.dormant,
        lastMessageText: lastMsg ? formatMessageBody(lastMsg) : 'No recent messages',
        lastMessageAt: lastMsg?.created_at || '',
        messages: sortedMsgs
      });
    }

    return list.sort(
      (a, b) => new Date(b.lastMessageAt || 0).getTime() - new Date(a.lastMessageAt || 0).getTime()
    );
  }, [messages, localMessages, leads, contactDirectory, crmLeadByPhone]);

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return threads.filter((t) => {
      const stageLower = String(t.stage || '').toLowerCase();
      const statusLower = String(t.status || '').toLowerCase();
      if (inboxFilter === 'unread' && !t.isUnread) return false;
      if (inboxFilter === 'new_enquiries' && stageLower !== 'new' && !statusLower.includes('new')) return false;
      if (inboxFilter === 'assigned' && (!t.assignedTo || t.assignedTo === 'Unassigned')) return false;
      if (inboxFilter === 'unassigned' && t.assignedTo && t.assignedTo !== 'Unassigned') return false;
      if (inboxFilter === 'interested' && !stageLower.includes('interest') && !statusLower.includes('interest')) return false;
      if (inboxFilter === 'followup_pending' && !stageLower.includes('follow') && !stageLower.includes('awaiting')) return false;
      if (inboxFilter === 'site_visit' && !stageLower.includes('visit')) return false;
      if (inboxFilter === 'converted' && !stageLower.includes('convert') && !statusLower.includes('convert')) return false;

      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.phone.toLowerCase().includes(q) ||
        t.lastMessageText.toLowerCase().includes(q) ||
        (t.propertyTitle || '').toLowerCase().includes(q)
      );
    });
  }, [threads, searchQuery, inboxFilter]);

  useEffect(() => {
    if (!selectedPhone && threads.length > 0) {
      setSelectedPhone(threads[0].phone);
    }
  }, [threads, selectedPhone]);

  const activeThread = useMemo(
    () => threads.find((t) => t.phone === selectedPhone) || null,
    [threads, selectedPhone]
  );

  useEffect(() => {
    if (activeSubTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeThread?.messages.length, activeSubTab, selectedPhone]);

  const openChatForPhone = (phone: string) => {
    if (!phone) return;
    setSelectedPhone(String(phone).trim());
    setActiveSubTab('chat');
  };

  const manageConversation = async (payload: Record<string, any>) => {
    if (!activeThread) return;
    setSavingCtx(true);
    try {
      await fetch(`/api/crm/whatsapp/conversations/${encodeURIComponent(activeThread.phone)}/manage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, customerName: activeThread.name })
      });
      await fetchWhatsAppData();
    } finally {
      setSavingCtx(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPhone = selectedPhone.trim();
    if (!targetPhone || !replyMessage.trim()) return;
    setSending(true);
    setSendStatus(null);
    try {
      const res = await fetch('/api/crm/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: targetPhone,
          message: replyMessage.trim(),
          leadId: activeThread?.leadId || undefined,
          name: activeThread?.name || undefined
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to send message');
      }
      setSendStatus({ type: 'ok', text: `Sent to ${targetPhone}` });
      setReplyMessage('');
      fetchWhatsAppData();
    } catch (err: any) {
      setSendStatus({ type: 'err', text: err?.message || 'Send failed' });
    } finally {
      setSending(false);
    }
  };

  const employeeNames = useMemo(() => {
    const names = new Set<string>(['Jennifer Desai', 'Muskan Kapoor', 'Prem Sharma']);
    for (const emp of employees) {
      if (emp?.name) names.add(emp.name);
    }
    return Array.from(names);
  }, [employees]);

  return (
    <div className="space-y-2.5">
      {/* Header */}
      <div className="bg-white p-3 sm:px-4 sm:py-3 rounded-2xl border border-zinc-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#25D366]/15 text-[#128C7E] flex items-center justify-center border border-[#25D366]/30">
            <MessageCircle className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-zinc-950">WhatsApp Shared Inbox</h2>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold uppercase">
                WF-13 Two-Way Sync
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Shared WhatsApp inbox, employee assignment, lead context, internal notes &amp; WF-13 live feed.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: 'chat' as SubTab, label: `Shared Inbox (${threads.length})`, icon: MessageCircle },
            { id: 'leads' as SubTab, label: `WA Leads (${leads.length})`, icon: Users },
            { id: 'enquiries' as SubTab, label: `Enquiries (${enquiries.length})`, icon: FileText },
            { id: 'visits' as SubTab, label: `Visits (${visits.length})`, icon: CalendarCheck }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  active ? 'bg-zinc-900 text-white shadow-xs' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={fetchWhatsAppData}
            disabled={loading}
            className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {needsApiKey && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex items-start gap-3 text-xs text-amber-950">
          <KeyRound className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <strong>WF-13 API key missing:</strong> Set <code>WHATSAPP_CRM_API_URL</code> and <code>WHATSAPP_CRM_API_KEY</code> in <code>.env.local</code>.
          </div>
        </div>
      )}

      {!needsApiKey && error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center gap-2.5 text-xs text-rose-800 font-semibold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl border border-zinc-200 p-16 flex items-center justify-center gap-2.5 text-xs text-zinc-500">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
          <span>Loading WhatsApp Shared Inbox...</span>
        </div>
      ) : activeSubTab === 'chat' ? (
        <div className="space-y-2.5">
          {/* Inbox Filter Bar */}
          <div className="bg-white rounded-2xl border border-zinc-200 p-1.5 flex items-center gap-1.5 overflow-x-auto">
            {INBOX_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setInboxFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer transition ${
                  inboxFilter === f.id
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'bg-zinc-50 text-zinc-600 hover:bg-zinc-100'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* 3-Column Shared Inbox */}
          <div className="bg-white rounded-2xl border border-zinc-200 shadow-xs overflow-hidden grid grid-cols-1 lg:grid-cols-12 h-[calc(100dvh-235px)] min-h-[420px] max-h-[680px]">
            {/* Col 1: Thread List */}
            <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-zinc-200 flex flex-col min-h-0">
              <div className="p-3 border-b border-zinc-100">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, phone, property..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-zinc-100 text-xs text-zinc-900 placeholder:text-zinc-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-zinc-100">
                {filteredThreads.length === 0 ? (
                  <div className="p-8 text-center text-xs text-zinc-400">No conversations match this filter.</div>
                ) : (
                  filteredThreads.map((thread) => {
                    const isSelected = thread.phone === selectedPhone;
                    return (
                      <button
                        key={thread.phone}
                        type="button"
                        onClick={() => setSelectedPhone(thread.phone)}
                        className={`w-full text-left p-3 flex items-start gap-2.5 transition cursor-pointer ${
                          isSelected ? 'bg-emerald-50/80 border-l-4 border-l-emerald-600' : 'hover:bg-zinc-50'
                        }`}
                      >
                        <div className="w-9 h-9 rounded-full bg-[#128C7E] text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                          {thread.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold text-xs text-zinc-900 truncate">{thread.name}</span>
                            <span className="text-[9px] text-zinc-400 shrink-0">{formatDate(thread.lastMessageAt)}</span>
                          </div>
                          <div className="flex items-center justify-between gap-1 mt-0.5">
                            <span className="text-[10px] text-zinc-500 truncate">{thread.assignedTo}</span>
                            {thread.isResolved && (
                              <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold">
                                Resolved
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-600 truncate mt-1">{thread.lastMessageText}</p>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Col 2: Active Chat */}
            <div className="lg:col-span-6 flex flex-col min-h-0 bg-[#EFEAE2] border-b lg:border-b-0 lg:border-r border-zinc-200">
              {activeThread ? (
                <>
                  <div className="px-4 py-3 bg-[#F0F2F5] border-b border-zinc-200 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-[#075E54] text-white font-bold text-xs flex items-center justify-center shrink-0">
                        {activeThread.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-zinc-900 truncate">{activeThread.name}</span>
                          {activeThread.leadCode && (
                            <span className="px-1.5 py-0.5 rounded bg-white border border-zinc-200 text-[10px] font-mono font-bold text-zinc-700">
                              {activeThread.leadCode}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate">
                          +{activeThread.phone.replace(/^\+/, '')} &bull; {activeThread.stage?.replace(/_/g, ' ')}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={savingCtx}
                        onClick={() => manageConversation({ resolved: !activeThread.isResolved })}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer border transition ${
                          activeThread.isResolved
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                        }`}
                      >
                        <CheckSquare className="w-3.5 h-3.5" />
                        <span>{activeThread.isResolved ? 'Resolved' : 'Resolve'}</span>
                      </button>
                      <a
                        href={`tel:+${activeThread.phone.replace(/^\+/, '')}`}
                        className="p-2 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-emerald-600"
                        title="Call Contact"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                    {activeThread.messages.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-zinc-500">
                        No recent messages in this conversation.
                      </div>
                    ) : (
                      activeThread.messages.map((m, idx) => {
                        const isOutbound = String(m.direction || '').toLowerCase() === 'outbound';
                        return (
                          <div
                            key={m.log_id || m.id || idx}
                            className={`flex ${isOutbound ? 'justify-end' : 'justify-start'}`}
                          >
                            <div
                              className={`max-w-[82%] rounded-2xl px-3.5 py-2 shadow-2xs text-xs leading-relaxed ${
                                isOutbound ? 'bg-[#D9FDD3] text-zinc-900 rounded-tr-xs' : 'bg-white text-zinc-900 rounded-tl-xs'
                              }`}
                            >
                              {m.type === 'template' && (
                                <span className="inline-block mb-1 px-1.5 py-0.5 rounded bg-emerald-700/10 text-emerald-900 text-[9px] font-bold uppercase">
                                  Template
                                </span>
                              )}
                              <p className="whitespace-pre-wrap break-words">{formatMessageBody(m)}</p>
                              <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] text-zinc-500">
                                <span>{formatDate(m.created_at || m.timestamp)}</span>
                                {isOutbound && <CheckCheck className="w-3 h-3 text-sky-600" />}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <form onSubmit={handleSendReply} className="p-3 bg-[#F0F2F5] border-t border-zinc-200 space-y-1.5 shrink-0">
                    {sendStatus && (
                      <div className={`text-[11px] font-bold flex items-center gap-1 ${sendStatus.type === 'ok' ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {sendStatus.type === 'ok' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                        <span>{sendStatus.text}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={replyMessage}
                        onChange={(e) => setReplyMessage(e.target.value)}
                        placeholder={`Reply to ${activeThread.name}...`}
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 text-xs focus:outline-none focus:border-emerald-500"
                        required
                      />
                      <button
                        type="submit"
                        disabled={sending || needsApiKey}
                        className="px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1fb857] text-zinc-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        <span>Send</span>
                      </button>
                    </div>
                  </form>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 text-xs gap-2">
                  <MessageCircle className="w-10 h-10 text-zinc-300" />
                  <span>Select a conversation</span>
                </div>
              )}
            </div>

            {/* Col 3: CRM Context & Assignment Drawer */}
            <div className="lg:col-span-3 bg-zinc-50 p-3.5 overflow-y-auto space-y-3.5">
              {activeThread ? (
                <>
                  <div className="bg-white p-3 rounded-xl border border-zinc-200 space-y-2">
                    <div className="text-[10px] font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Assign Employee</span>
                    </div>
                    <select
                      value={activeThread.assignedTo}
                      disabled={savingCtx}
                      onChange={(e) => manageConversation({ assignedTo: e.target.value })}
                      className="w-full px-2.5 py-2 rounded-lg border border-zinc-200 text-xs font-semibold bg-white"
                    >
                      <option value="Unassigned">Unassigned</option>
                      {employeeNames.map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </div>

                  <div className="bg-white p-3 rounded-xl border border-zinc-200 space-y-2 text-xs">
                    <div className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Lead Details</div>
                    <div className="flex justify-between gap-2">
                      <span className="text-zinc-500">Lead ID</span>
                      <span className="font-bold text-zinc-900">{activeThread.leadId || 'WF-13'}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-zinc-500">Requirement</span>
                      <span className="font-semibold text-zinc-900 text-right truncate max-w-[140px]">
                        {activeThread.propertyTitle || '—'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-zinc-500">Budget</span>
                      <span className="font-semibold text-zinc-900">{activeThread.budget || 'On Request'}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-zinc-500">Location</span>
                      <span className="font-semibold text-zinc-900">{activeThread.locationPref || 'Pune'}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-zinc-500">Source</span>
                      <span className="font-semibold text-emerald-700 truncate max-w-[140px]">
                        {activeThread.campaignSource}
                      </span>
                    </div>
                  </div>

                  {/* Lead Tags */}
                  <div className="bg-white p-3 rounded-xl border border-zinc-200 space-y-2">
                    <div className="text-[10px] font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                      <Tag className="w-3.5 h-3.5 text-amber-600" />
                      <span>Lead Tags</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {activeThread.tags.map((t) => (
                        <span
                          key={t}
                          className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-bold"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        placeholder="Add tag..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 text-[11px]"
                      />
                      <button
                        type="button"
                        disabled={savingCtx || !tagInput.trim()}
                        onClick={() => {
                          const next = Array.from(new Set([...activeThread.tags, tagInput.trim()]));
                          setTagInput('');
                          manageConversation({ tags: next });
                        }}
                        className="p-1.5 rounded-lg bg-zinc-900 text-white cursor-pointer disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Internal Notes */}
                  <div className="bg-white p-3 rounded-xl border border-zinc-200 space-y-2">
                    <div className="text-[10px] font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                      <StickyNote className="w-3.5 h-3.5 text-sky-600" />
                      <span>Internal Notes</span>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="Add internal note..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 text-[11px]"
                      />
                      <button
                        type="button"
                        disabled={savingCtx || !noteInput.trim()}
                        onClick={() => {
                          const val = noteInput.trim();
                          setNoteInput('');
                          manageConversation({ note: val });
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-zinc-900 text-white text-[11px] font-bold cursor-pointer disabled:opacity-40"
                      >
                        Save
                      </button>
                    </div>
                    {activeThread.notes && (
                      <div className="text-[11px] text-zinc-600 whitespace-pre-line bg-zinc-50 p-2 rounded-lg border border-zinc-100 max-h-36 overflow-y-auto">
                        {activeThread.notes}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-xs text-zinc-400 text-center py-10">Select a conversation</div>
              )}
            </div>
          </div>
        </div>
      ) : activeSubTab === 'leads' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {leads.map((l, idx) => {
            const budgetText = formatBudget(l.budget_min, l.budget_max, l.budget);
            return (
              <div key={l.lead_id || idx} className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-xs space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-black text-sm text-zinc-950">{l.name || 'WhatsApp Lead'}</h3>
                    <p className="text-xs text-zinc-500">+{String(l.phone || '').replace(/^\+/, '')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openChatForPhone(l.phone)}
                    className="px-3 py-1.5 rounded-xl bg-[#25D366]/15 hover:bg-[#25D366] text-emerald-800 hover:text-zinc-950 border border-[#25D366]/30 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Open Chat</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-100">
                    <span className="text-[10px] text-zinc-400 font-bold uppercase block">Location</span>
                    <span className="font-semibold text-zinc-800">{l.location_pref || '—'}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-100">
                    <span className="text-[10px] text-zinc-400 font-bold uppercase block">Property Type</span>
                    <span className="font-semibold text-zinc-800">{l.property_type || '—'}</span>
                  </div>
                </div>
                {l.selected_property?.title && (
                  <div className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-200/70 text-xs flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-amber-700 shrink-0" />
                    <span className="font-semibold text-zinc-900 truncate">{l.selected_property.title}</span>
                  </div>
                )}
                <div className="text-[11px] text-zinc-500 flex justify-between pt-1 border-t border-zinc-100">
                  <span>{l.stage?.replace(/_/g, ' ')} {budgetText ? `• ${budgetText}` : ''}</span>
                  <span>Enquiries: {l.total_enquiries ?? 0} &bull; Visits: {l.total_visits ?? 0}</span>
                </div>
              </div>
            );
          })}
        </div>
      ) : activeSubTab === 'enquiries' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {enquiries.map((enq, idx) => {
            const leadName = enq.lead?.name || enq.name || 'WhatsApp Contact';
            const leadPhone = enq.lead?.phone || enq.phone || '';
            const buyer = enq.buyer || {};
            return (
              <div key={enq.enquiry_id || idx} className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-xs space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-black text-sm text-zinc-950">{leadName}</h3>
                    <p className="text-xs text-zinc-500">+{String(leadPhone).replace(/^\+/, '')}</p>
                  </div>
                  {leadPhone && (
                    <button
                      type="button"
                      onClick={() => openChatForPhone(leadPhone)}
                      className="px-3 py-1.5 rounded-xl bg-[#25D366]/15 text-emerald-800 border border-[#25D366]/30 text-xs font-bold cursor-pointer"
                    >
                      Chat
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-100">
                    <span className="text-[10px] text-zinc-400 font-bold uppercase block">Category</span>
                    <span className="font-semibold text-zinc-800">{buyer.property_type || enq.property_category || '—'}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-100">
                    <span className="text-[10px] text-zinc-400 font-bold uppercase block">Locations</span>
                    <span className="font-semibold text-zinc-800">{buyer.locations || '—'}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visits.map((v, idx) => {
            const custName = v.customer?.name || v.lead_name || 'Visitor';
            const custPhone = v.customer?.phone || v.lead_phone || '';
            return (
              <div key={v.visit_id || idx} className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-xs space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-black text-sm text-zinc-950">{custName}</h3>
                    <p className="text-xs text-zinc-500">+{String(custPhone).replace(/^\+/, '')}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-800 text-[10px] font-bold uppercase">
                    {v.status || 'Scheduled'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-100 text-xs font-bold text-zinc-900 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="truncate">{v.property?.title || v.project_name || 'Site Visit'}</span>
                </div>
                <div className="flex justify-between text-[11px] text-zinc-500">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {formatDate(v.visit_datetime || v.visit_date)}
                  </span>
                  {v.owner_or_executive?.name && <span>Advisor: <strong>{v.owner_or_executive.name}</strong></span>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
