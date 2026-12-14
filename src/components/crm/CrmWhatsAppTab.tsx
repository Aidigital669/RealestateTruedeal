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
  CheckCheck
} from 'lucide-react';

type SubTab = 'chat' | 'leads' | 'enquiries' | 'visits';

interface ChatThread {
  phone: string;
  name: string;
  stage?: string;
  intent?: string;
  propertyTitle?: string;
  locationPref?: string;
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
  if (!raw) return `[${msg?.type || 'message'}]`;

  // Parse WF-13 template strings: [template:t16_visit_done] [{"type":"body","parameters":[{"type":"text","text":"Aman"},...]}]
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
      } catch {
        // ignore JSON parse errors
      }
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

export function CrmWhatsAppTab() {
  const [activeSubTab, setActiveSubTab] = useState<SubTab>('chat');
  const [loading, setLoading] = useState(true);
  const [needsApiKey, setNeedsApiKey] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [leads, setLeads] = useState<any[]>([]);
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const [visits, setVisits] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPhone, setSelectedPhone] = useState<string>('');
  const [replyMessage, setReplyMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sendStatus, setSendStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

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
    } catch (err: any) {
      setError(err?.message || 'Unable to connect to WhatsApp CRM (WF-13).');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWhatsAppData();
  }, []);

  // Build phone -> contact metadata lookup across leads, enquiries, and visits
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
      const execPhone = String(v?.owner_or_executive?.phone || '').trim();
      if (execPhone && !map.has(execPhone)) {
        map.set(execPhone, {
          name: v.owner_or_executive?.name || execPhone,
          stage: v.owner_or_executive?.role || 'executive'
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

  // Group all messages into sorted WhatsApp conversation threads
  const threads: ChatThread[] = useMemo(() => {
    const grouped = new Map<string, any[]>();

    for (const m of messages) {
      const ph = String(m?.phone || m?.wa_id || m?.from || m?.to || '').trim();
      if (!ph) continue;
      if (!grouped.has(ph)) grouped.set(ph, []);
      grouped.get(ph)!.push(m);
    }

    // Also include leads that don't yet have messages in the recent 200 window
    for (const l of leads) {
      const ph = String(l?.phone || '').trim();
      if (ph && !grouped.has(ph)) {
        grouped.set(ph, []);
      }
    }

    const list: ChatThread[] = [];
    for (const [phone, msgs] of grouped.entries()) {
      const sortedMsgs = [...msgs].sort(
        (a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
      );
      const lastMsg = sortedMsgs[sortedMsgs.length - 1];
      const info = contactDirectory.get(phone);
      list.push({
        phone,
        name: info?.name || phone,
        stage: info?.stage || lastMsg?.stage_at_time,
        intent: info?.intent,
        propertyTitle: info?.propertyTitle,
        locationPref: info?.locationPref,
        dormant: info?.dormant,
        lastMessageText: lastMsg ? formatMessageBody(lastMsg) : 'No recent messages',
        lastMessageAt: lastMsg?.created_at || '',
        messages: sortedMsgs
      });
    }

    return list.sort(
      (a, b) => new Date(b.lastMessageAt || 0).getTime() - new Date(a.lastMessageAt || 0).getTime()
    );
  }, [messages, leads, contactDirectory]);

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.phone.toLowerCase().includes(q) ||
        t.lastMessageText.toLowerCase().includes(q) ||
        (t.propertyTitle || '').toLowerCase().includes(q)
    );
  }, [threads, searchQuery]);

  // Select first thread automatically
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
          message: replyMessage.trim()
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

  return (
    <div className="space-y-4">
      {/* Top Header + Navigation */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-zinc-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#25D366]/15 text-[#128C7E] flex items-center justify-center border border-[#25D366]/30">
            <MessageCircle className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-zinc-950">WhatsApp CRM</h2>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold uppercase">
                WF-13 Live
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Live WhatsApp chats, photo OCR enquiries, leads &amp; site visits synced from n8n.truedeal.in
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: 'chat' as SubTab, label: `Chats (${threads.length})`, icon: MessageCircle },
            { id: 'leads' as SubTab, label: `Leads (${leads.length})`, icon: Users },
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

      {/* API Key Setup Notice */}
      {needsApiKey && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 flex items-start gap-3">
          <KeyRound className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-950 space-y-1.5">
            <div className="font-black text-sm">Configure WF-13 API Key to Load Live WhatsApp Data</div>
            <p>
              Add your <code className="px-1.5 py-0.5 bg-amber-100 rounded font-mono">tdcrm_...</code> key into{' '}
              <code className="px-1.5 py-0.5 bg-amber-100 rounded font-mono">.env.local</code>:
            </p>
            <pre className="p-2.5 rounded-xl bg-zinc-900 text-amber-300 font-mono text-[11px] overflow-x-auto">
              WHATSAPP_CRM_API_URL=https://n8n.truedeal.in/webhook{'\n'}
              WHATSAPP_CRM_API_KEY=tdcrm_your_key_here
            </pre>
          </div>
        </div>
      )}

      {!needsApiKey && error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center gap-2.5 text-xs text-rose-800 font-semibold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* MAIN CONTENT */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-zinc-200 p-16 flex items-center justify-center gap-2.5 text-xs text-zinc-500">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
          <span>Loading live WhatsApp CRM conversations...</span>
        </div>
      ) : activeSubTab === 'chat' ? (
        /* ================= WHATSAPP SPLIT CHAT UI ================= */
        <div className="bg-white rounded-2xl border border-zinc-200 shadow-xs overflow-hidden grid grid-cols-1 lg:grid-cols-12 h-[640px]">
          {/* Left Pane: Conversations List */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-zinc-200 flex flex-col min-h-0 bg-white">
            <div className="p-3 border-b border-zinc-100">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search contact, phone, property..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-zinc-100 text-xs text-zinc-900 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-zinc-100">
              {filteredThreads.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-400">No conversations found.</div>
              ) : (
                filteredThreads.map((thread) => {
                  const isSelected = thread.phone === selectedPhone;
                  const initials = thread.name.slice(0, 2).toUpperCase();
                  return (
                    <button
                      key={thread.phone}
                      type="button"
                      onClick={() => setSelectedPhone(thread.phone)}
                      className={`w-full text-left p-3.5 flex items-start gap-3 transition cursor-pointer ${
                        isSelected ? 'bg-emerald-50/80 border-l-4 border-l-emerald-600' : 'hover:bg-zinc-50'
                      }`}
                    >
                      <div className="w-10 h-10 rounded-full bg-[#128C7E] text-white font-bold text-xs flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-xs text-zinc-900 truncate">{thread.name}</span>
                          <span className="text-[10px] text-zinc-400 shrink-0">
                            {formatDate(thread.lastMessageAt)}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                          {thread.phone}
                        </div>
                        <p className="text-[11px] text-zinc-600 truncate mt-1">
                          {thread.lastMessageText}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Pane: Active WhatsApp Conversation */}
          <div className="lg:col-span-8 flex flex-col min-h-0 bg-[#EFEAE2]">
            {activeThread ? (
              <>
                {/* Conversation Header */}
                <div className="px-4 py-3 bg-[#F0F2F5] border-b border-zinc-200 flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-[#075E54] text-white font-bold text-xs flex items-center justify-center shrink-0">
                      {activeThread.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-zinc-900 truncate">
                          {activeThread.name}
                        </span>
                        {activeThread.stage && (
                          <span className="px-2 py-0.5 rounded-full bg-white border border-zinc-200 text-[10px] font-bold text-zinc-700">
                            {activeThread.stage.replace(/_/g, ' ')}
                          </span>
                        )}
                        {activeThread.dormant && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                            Dormant
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500 truncate flex items-center gap-2">
                        <span>+{activeThread.phone.replace(/^\+/, '')}</span>
                        {activeThread.propertyTitle && (
                          <span className="truncate">&bull; {activeThread.propertyTitle}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <a
                    href={`tel:+${activeThread.phone.replace(/^\+/, '')}`}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-bold text-zinc-700 inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Phone className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="hidden sm:inline">Call</span>
                  </a>
                </div>

                {/* Chat Messages */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
                  {activeThread.messages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-zinc-500">
                      No recent chat messages in this thread. Send a message below to start chatting.
                    </div>
                  ) : (
                    activeThread.messages.map((m, idx) => {
                      const isOutbound = String(m.direction || '').toLowerCase() === 'outbound';
                      const text = formatMessageBody(m);
                      return (
                        <div
                          key={m.log_id || m.id || idx}
                          className={`flex ${isOutbound ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-3.5 py-2 shadow-2xs text-xs leading-relaxed ${
                              isOutbound
                                ? 'bg-[#D9FDD3] text-zinc-900 rounded-tr-xs'
                                : 'bg-white text-zinc-900 rounded-tl-xs'
                            }`}
                          >
                            {m.type === 'template' && (
                              <span className="inline-block mb-1 px-1.5 py-0.5 rounded bg-emerald-700/10 text-emerald-900 text-[9px] font-bold uppercase">
                                WhatsApp Template
                              </span>
                            )}
                            <p className="whitespace-pre-wrap break-words">{text}</p>
                            <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] text-zinc-500">
                              {m.stage_at_time && (
                                <span className="opacity-75">{m.stage_at_time.replace(/_/g, ' ')} &bull;</span>
                              )}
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

                {/* Bottom Message Composer */}
                <form
                  onSubmit={handleSendReply}
                  className="p-3 bg-[#F0F2F5] border-t border-zinc-200 space-y-1.5 shrink-0"
                >
                  {sendStatus && (
                    <div
                      className={`text-[11px] font-bold flex items-center gap-1 px-1 ${
                        sendStatus.type === 'ok' ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {sendStatus.type === 'ok' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5" />
                      )}
                      <span>{sendStatus.text}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={replyMessage}
                      onChange={(e) => setReplyMessage(e.target.value)}
                      placeholder={`Message ${activeThread.name} on WhatsApp...`}
                      className="flex-1 px-4 py-2.5 rounded-xl bg-white border border-zinc-200 text-xs text-zinc-900 focus:outline-none focus:border-emerald-500"
                      required
                    />
                    <button
                      type="submit"
                      disabled={sending || needsApiKey}
                      className="px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1fb857] text-zinc-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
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
                <span>Select a conversation from the left to view WhatsApp chat history</span>
              </div>
            )}
          </div>
        </div>
      ) : activeSubTab === 'leads' ? (
        /* ================= WHATSAPP LEADS CARDS ================= */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {leads.length === 0 ? (
            <div className="md:col-span-2 bg-white rounded-2xl border border-zinc-200 p-10 text-center text-xs text-zinc-400">
              No WhatsApp leads found.
            </div>
          ) : (
            leads.map((l, idx) => {
              const budgetText = formatBudget(l.budget_min, l.budget_max, l.budget);
              return (
                <div
                  key={l.lead_id || l.id || idx}
                  className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-xs space-y-3 hover:border-emerald-300 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-black text-sm text-zinc-950">{l.name || 'WhatsApp Lead'}</h3>
                        {l.stage && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                            {String(l.stage).replace(/_/g, ' ')}
                          </span>
                        )}
                        {l.dormant && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">
                            Dormant
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5">+{String(l.phone || '').replace(/^\+/, '')}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openChatForPhone(l.phone)}
                      className="px-3 py-1.5 rounded-xl bg-[#25D366]/15 hover:bg-[#25D366] text-emerald-800 hover:text-zinc-950 border border-[#25D366]/30 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Open Chat</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-100">
                      <span className="text-[10px] text-zinc-400 font-bold uppercase block">Location Pref</span>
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

                  <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-1 border-t border-zinc-100">
                    <span>
                      Intent: <strong className="text-zinc-800">{l.intent || 'chat'}</strong>
                      {budgetText ? ` • Budget: ${budgetText}` : ''}
                    </span>
                    <span>
                      Enquiries: {l.total_enquiries ?? 0} &bull; Visits: {l.total_visits ?? 0}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : activeSubTab === 'enquiries' ? (
        /* ================= WHATSAPP ENQUIRIES CARDS ================= */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {enquiries.length === 0 ? (
            <div className="md:col-span-2 bg-white rounded-2xl border border-zinc-200 p-10 text-center text-xs text-zinc-400">
              No enquiries found.
            </div>
          ) : (
            enquiries.map((enq, idx) => {
              const leadName = enq.lead?.name || enq.name || 'WhatsApp Contact';
              const leadPhone = enq.lead?.phone || enq.phone || '';
              const buyer = enq.buyer || {};
              const seller = enq.seller || {};
              const propType = buyer.property_type || buyer.residential_type || seller.property_type || enq.property_category || 'Unspecified';
              const locs = buyer.locations || seller.location || '—';
              const budget = formatBudget(buyer.budget_min || seller.budget_min, buyer.budget_max || seller.budget_max);
              const area =
                buyer.area_min || buyer.area_max
                  ? `${buyer.area_min || ''}${buyer.area_min && buyer.area_max ? ' - ' : ''}${buyer.area_max || ''} ${buyer.area_unit || 'Sq.Ft.'}`
                  : '';

              return (
                <div
                  key={enq.enquiry_id || enq.id || idx}
                  className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-black text-sm text-zinc-950">{leadName}</h3>
                        {enq.role && (
                          <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200 text-[10px] font-bold">
                            {enq.role}
                          </span>
                        )}
                        {enq.source && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                            {String(enq.source).replace(/_/g, ' ')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5">+{String(leadPhone).replace(/^\+/, '')}</p>
                    </div>
                    {leadPhone && (
                      <button
                        type="button"
                        onClick={() => openChatForPhone(leadPhone)}
                        className="px-3 py-1.5 rounded-xl bg-[#25D366]/15 hover:bg-[#25D366] text-emerald-800 hover:text-zinc-950 border border-[#25D366]/30 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Chat</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-100">
                      <span className="text-[10px] text-zinc-400 font-bold uppercase block">Category / Type</span>
                      <span className="font-semibold text-zinc-800">
                        {enq.purpose ? `${enq.purpose} • ` : ''}
                        {propType}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-100">
                      <span className="text-[10px] text-zinc-400 font-bold uppercase block">Locations</span>
                      <span className="font-semibold text-zinc-800">{locs}</span>
                    </div>
                  </div>

                  {(budget || area) && (
                    <div className="text-xs text-zinc-700 bg-zinc-50 px-3 py-2 rounded-xl border border-zinc-100 flex items-center gap-3 flex-wrap">
                      {budget && <span>Budget: <strong>{budget}</strong></span>}
                      {area && <span>Area: <strong>{area}</strong></span>}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-zinc-400 pt-1 border-t border-zinc-100">
                    <span>Status: <strong className="text-zinc-700">{enq.status || 'new'}</strong></span>
                    <span>{formatDate(enq.created_at)}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* ================= WHATSAPP SITE VISITS CARDS ================= */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visits.length === 0 ? (
            <div className="md:col-span-2 bg-white rounded-2xl border border-zinc-200 p-10 text-center text-xs text-zinc-400">
              No site visits found.
            </div>
          ) : (
            visits.map((v, idx) => {
              const custName = v.customer?.name || v.lead_name || 'Visitor';
              const custPhone = v.customer?.phone || v.lead_phone || '';
              const propTitle = v.property?.title || v.project_name || 'Property Site Visit';
              const propLoc = v.property?.location || '';
              const execName = v.owner_or_executive?.name || '';

              return (
                <div
                  key={v.visit_id || v.id || idx}
                  className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-black text-sm text-zinc-950">{custName}</h3>
                        <span className="px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-800 border border-zinc-200 text-[10px] font-bold uppercase">
                          {v.status || 'Scheduled'}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5">+{String(custPhone).replace(/^\+/, '')}</p>
                    </div>
                    {custPhone && (
                      <button
                        type="button"
                        onClick={() => openChatForPhone(custPhone)}
                        className="px-3 py-1.5 rounded-xl bg-[#25D366]/15 hover:bg-[#25D366] text-emerald-800 hover:text-zinc-950 border border-[#25D366]/30 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Chat</span>
                      </button>
                    )}
                  </div>

                  <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-100 space-y-1">
                    <div className="font-bold text-xs text-zinc-900 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="truncate">{propTitle}</span>
                    </div>
                    {propLoc && (
                      <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>{propLoc}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-zinc-600 flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-zinc-400" />
                      {formatDate(v.visit_datetime || v.visit_date)}
                    </span>
                    {execName && <span>Advisor: <strong>{execName}</strong></span>}
                    {v.feedback && (
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold">
                        Feedback: {v.feedback}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
