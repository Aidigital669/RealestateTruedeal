'use client';

import React, { useEffect, useState } from 'react';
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
  KeyRound
} from 'lucide-react';

type SubTab = 'messages' | 'leads' | 'enquiries' | 'visits';

export function CrmWhatsAppTab() {
  const [activeSubTab, setActiveSubTab] = useState<SubTab>('messages');
  const [loading, setLoading] = useState(true);
  const [needsApiKey, setNeedsApiKey] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [leads, setLeads] = useState<any[]>([]);
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const [visits, setVisits] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);

  const [replyPhone, setReplyPhone] = useState('');
  const [replyMessage, setReplyMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sendStatus, setSendStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const fetchWhatsAppData = async () => {
    setLoading(true);
    setError(null);
    setNeedsApiKey(false);
    try {
      const res = await fetch('/api/crm/whatsapp?resource=all', { cache: 'no-store' });
      const data = await res.json();
      if (data.needsApiKey) {
        setNeedsApiKey(true);
        setError(data.error || 'N8N_CRM_API_KEY is not configured.');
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

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyPhone.trim() || !replyMessage.trim()) return;
    setSending(true);
    setSendStatus(null);
    try {
      const res = await fetch('/api/crm/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: replyPhone.trim(),
          message: replyMessage.trim()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to send message');
      }
      setSendStatus({ type: 'ok', text: `Sent WhatsApp message to ${replyPhone.trim()}` });
      setReplyMessage('');
      fetchWhatsAppData();
    } catch (err: any) {
      setSendStatus({ type: 'err', text: err?.message || 'Send failed' });
    } finally {
      setSending(false);
    }
  };

  const formatDate = (val: any) => {
    if (!val) return '—';
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleString('en-IN');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-5 rounded-2xl border border-zinc-200 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center border border-emerald-200">
            <MessageCircle className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-zinc-950">WhatsApp CRM (WF-13)</h2>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold uppercase">
                n8n.truedeal.in
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Live WhatsApp messages, photo OCR enquiries, leads, site visits &amp; direct reply desk.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchWhatsAppData}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh WF-13</span>
        </button>
      </div>

      {/* API Key Setup Notice if not yet configured */}
      {needsApiKey && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 flex items-start gap-3">
          <KeyRound className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-950 space-y-1.5">
            <div className="font-black text-sm">Configure WF-13 API Key to Load Live WhatsApp Data</div>
            <p>
              Add your <code className="px-1.5 py-0.5 bg-amber-100 rounded font-mono">tdcrm_...</code> key from{' '}
              <code className="px-1.5 py-0.5 bg-amber-100 rounded font-mono">CRM_API_DOCS.md</code> into{' '}
              <code className="px-1.5 py-0.5 bg-amber-100 rounded font-mono">.env.local</code> on your website server:
            </p>
            <pre className="p-2.5 rounded-xl bg-zinc-900 text-amber-300 font-mono text-[11px] overflow-x-auto">
              N8N_CRM_BASE_URL=&quot;https://n8n.truedeal.in/webhook&quot;{'\n'}
              N8N_CRM_API_KEY=&quot;tdcrm_your_key_here&quot;
            </pre>
            <p className="text-amber-800">Restart Next.js after saving and click <strong>Refresh WF-13</strong>.</p>
          </div>
        </div>
      )}

      {!needsApiKey && error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center gap-2.5 text-xs text-rose-800 font-semibold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Quick Reply Composer */}
      <form
        onSubmit={handleSendReply}
        className="bg-white rounded-2xl border border-zinc-200 p-4 sm:p-5 shadow-xs space-y-3"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-black text-zinc-900 uppercase tracking-wider flex items-center gap-1.5">
            <Send className="w-3.5 h-3.5 text-emerald-600" />
            <span>Send WhatsApp Reply (POST /crm/send)</span>
          </span>
          {sendStatus && (
            <span
              className={`text-xs font-bold inline-flex items-center gap-1 ${
                sendStatus.type === 'ok' ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              {sendStatus.type === 'ok' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
              {sendStatus.text}
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={replyPhone}
            onChange={(e) => setReplyPhone(e.target.value)}
            placeholder="Phone / WA ID (e.g. 919373313397)"
            className="sm:col-span-4 px-3 py-2 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:border-emerald-500"
            required
          />
          <input
            type="text"
            value={replyMessage}
            onChange={(e) => setReplyMessage(e.target.value)}
            placeholder="Type WhatsApp message to send..."
            className="sm:col-span-6 px-3 py-2 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:border-emerald-500"
            required
          />
          <button
            type="submit"
            disabled={sending || needsApiKey}
            className="sm:col-span-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>Send</span>
          </button>
        </div>
      </form>

      {/* Sub-navigation Tabs */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-1.5 flex items-center gap-1.5 overflow-x-auto">
        {[
          { id: 'messages' as SubTab, label: `Messages (${messages.length})`, icon: MessageCircle },
          { id: 'leads' as SubTab, label: `WhatsApp Leads (${leads.length})`, icon: Users },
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
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                active ? 'bg-zinc-900 text-white shadow-xs' : 'text-zinc-600 hover:bg-zinc-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Data Table / Feed */}
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-xs text-zinc-500">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
            <span>Loading live WF-13 WhatsApp CRM data...</span>
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 max-h-[560px] overflow-y-auto">
            {activeSubTab === 'messages' &&
              (messages.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-400">No messages found.</div>
              ) : (
                messages.map((m, idx) => {
                  const phone = m.phone || m.wa_id || m.from || m.to || m.sender || '';
                  return (
                    <div key={m.id || idx} className="p-4 flex items-start justify-between gap-4 hover:bg-zinc-50">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-xs text-zinc-900">{m.name || phone || 'Contact'}</span>
                          {phone && (
                            <button
                              type="button"
                              onClick={() => setReplyPhone(String(phone))}
                              className="text-[11px] text-emerald-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Phone className="w-3 h-3" />
                              {phone}
                            </button>
                          )}
                          {m.direction && (
                            <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 text-[10px] font-semibold">
                              {m.direction}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-700 break-words">
                          {m.message || m.text || m.body || m.content || JSON.stringify(m)}
                        </p>
                      </div>
                      <span className="text-[10px] text-zinc-400 shrink-0">
                        {formatDate(m.created_at || m.createdAt || m.timestamp)}
                      </span>
                    </div>
                  );
                })
              ))}

            {activeSubTab === 'leads' &&
              (leads.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-400">No WhatsApp leads found.</div>
              ) : (
                leads.map((l, idx) => {
                  const phone = l.phone || l.whatsapp || l.wa_id || '';
                  return (
                    <div key={l.id || idx} className="p-4 flex items-center justify-between gap-4 hover:bg-zinc-50">
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-bold text-xs text-zinc-900">{l.name || 'WhatsApp Lead'}</div>
                        <div className="text-[11px] text-zinc-600 flex items-center gap-2 flex-wrap">
                          {phone && <span>{phone}</span>}
                          {l.location && <span>&bull; {l.location}</span>}
                          {(l.budget || l.property_type) && (
                            <span>&bull; {l.property_type || ''} {l.budget || ''}</span>
                          )}
                        </div>
                        {l.notes && <p className="text-[11px] text-zinc-500 truncate max-w-2xl">{l.notes}</p>}
                      </div>
                      {phone && (
                        <button
                          type="button"
                          onClick={() => setReplyPhone(String(phone))}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold shrink-0 cursor-pointer"
                        >
                          Reply
                        </button>
                      )}
                    </div>
                  );
                })
              ))}

            {activeSubTab === 'enquiries' &&
              (enquiries.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-400">No enquiries found.</div>
              ) : (
                enquiries.map((enq, idx) => (
                  <div key={enq.id || idx} className="p-4 flex items-start justify-between gap-4 hover:bg-zinc-50">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs text-zinc-900">{enq.name || enq.phone || 'Enquiry'}</span>
                        {(enq.source || enq.type) && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                            {enq.source || enq.type}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-700 break-words">
                        {enq.message || enq.requirement || enq.notes || enq.text || JSON.stringify(enq)}
                      </p>
                    </div>
                    <span className="text-[10px] text-zinc-400 shrink-0">
                      {formatDate(enq.created_at || enq.createdAt)}
                    </span>
                  </div>
                ))
              ))}

            {activeSubTab === 'visits' &&
              (visits.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-400">No site visits found.</div>
              ) : (
                visits.map((v, idx) => (
                  <div key={v.id || idx} className="p-4 flex items-center justify-between gap-4 hover:bg-zinc-50">
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-bold text-xs text-zinc-900">
                        {v.lead_name || v.name || 'Visitor'} &mdash; {v.project_name || v.project || 'Site Visit'}
                      </div>
                      <div className="text-[11px] text-zinc-600">
                        {v.lead_phone || v.phone || ''} &bull; {v.visit_date || v.date || ''} {v.visit_time || v.time || ''}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-700 text-[10px] font-bold shrink-0">
                      {v.status || 'Scheduled'}
                    </span>
                  </div>
                ))
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
