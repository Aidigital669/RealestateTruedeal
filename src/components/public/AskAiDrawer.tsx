'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  X,
  Sparkles,
  Send,
  MapPin,
  ExternalLink,
  Calendar,
  PhoneCall,
  RotateCcw,
  CheckCircle2,
  Loader2
} from 'lucide-react';
import { trackEvent } from '@/lib/gtag';

interface AiPropertyCard {
  id: number;
  title: string;
  slug: string;
  url: string;
  image: string;
  location: string;
  price: string;
  configuration: string;
  listingType: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  properties?: AiPropertyCard[];
  quickReplies?: string[];
}

const STARTER_CHIPS = [
  'Mere paas 80 lakh hai Pune mein flat chahiye',
  '2 BHK Baner mein under 1 crore',
  'Office rent pe chahiye 50k tak',
  'Plot chahiye 30 lakh mein'
];

export function AskAiDrawer({
  open,
  onClose
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [sessionId, setSessionId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Namaste! I am TrueDeal AI Property Advisor. Ask in English, Hindi, or Hinglish — e.g. "2 BHK Baner mein under 1 crore" or "Office rent pe chahiye 50k tak".',
      quickReplies: STARTER_CHIPS
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [requirements, setRequirements] = useState<Record<string, any>>({});

  // Inline Enquire / Site Visit form state
  const [enquireTarget, setEnquireTarget] = useState<{
    property: AiPropertyCard;
    requestType: 'enquiry' | 'site_visit';
  } | null>(null);
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadConsent, setLeadConsent] = useState(true);
  const [submittingLead, setSubmittingLead] = useState(false);
  const [leadSuccessMsg, setLeadSuccessMsg] = useState<string | null>(null);
  const [leadErrorMsg, setLeadErrorMsg] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let sid = localStorage.getItem('truedeal_ai_session_id');
    if (!sid) {
      sid = `td_ai_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      localStorage.setItem('truedeal_ai_session_id', sid);
    }
    setSessionId(sid);
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, enquireTarget]);

  if (!open) return null;

  const resetSession = () => {
    const fresh = `td_ai_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    if (typeof window !== 'undefined') {
      localStorage.setItem('truedeal_ai_session_id', fresh);
    }
    setSessionId(fresh);
    setRequirements({});
    setEnquireTarget(null);
    setLeadSuccessMsg(null);
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: 'assistant',
        content: 'New search started! Tell me your budget, location, or property type in English, Hindi, or Hinglish.',
        quickReplies: STARTER_CHIPS
      }
    ]);
  };

  const sendMessage = async (textToSend?: string) => {
    const q = (textToSend ?? input).trim();
    if (!q || loading) return;

    if (!textToSend) setInput('');
    setLeadSuccessMsg(null);

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: q
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    trackEvent({ action: 'ai_property_search_message', category: 'ai_assistant', label: q.slice(0, 80) });

    try {
      const res = await fetch('/api/ai/property-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: sessionId || `td_ai_${Date.now()}`, message: q })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: 'assistant',
            content: data?.error || 'Sorry, I could not search right now. Please try again.'
          }
        ]);
        return;
      }

      if (data.requirements) setRequirements(data.requirements);
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: data.assistantReply,
          properties: Array.isArray(data.properties) ? data.properties : [],
          quickReplies: Array.isArray(data.quickReplies) ? data.quickReplies : []
        }
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `net_${Date.now()}`,
          role: 'assistant',
          content: 'Network error. Please check your connection and try again.'
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquireTarget) return;
    setLeadErrorMsg(null);
    setSubmittingLead(true);
    try {
      const res = await fetch('/api/ai/enquire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: leadName,
          phone: leadPhone,
          email: leadEmail || undefined,
          consent: leadConsent,
          requestType: enquireTarget.requestType,
          propertyId: enquireTarget.property.id,
          propertyTitle: enquireTarget.property.title,
          requirements
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setLeadErrorMsg(data?.error || 'Could not submit enquiry.');
        return;
      }
      trackEvent({
        action: 'ai_property_enquiry_submitted',
        category: 'lead',
        label: enquireTarget.property.title
      });
      setLeadSuccessMsg(
        `Confirmed! Ref ${data.leadCode}. Our TrueDeal advisor will contact you shortly for "${enquireTarget.property.title}".`
      );
      setEnquireTarget(null);
      setLeadName('');
      setLeadPhone('');
      setLeadEmail('');
    } catch {
      setLeadErrorMsg('Network error while submitting.');
    } finally {
      setSubmittingLead(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="TrueDeal AI Property Assistant"
    >
      <div className="w-full sm:w-[460px] md:w-[500px] h-full bg-[#fafaf8] flex flex-col shadow-2xl border-l border-zinc-800/30">
        {/* Header: Black + Gold (#B9974F) */}
        <div className="bg-zinc-950 text-white px-4 py-3.5 flex items-center justify-between border-b border-[#B9974F]/40 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#B9974F] text-zinc-950 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-black text-sm tracking-tight text-white truncate">TrueDeal AI Advisor</div>
              <div className="text-[11px] text-[#B9974F] font-semibold truncate">
                English • हिंदी • Hinglish Property Search
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={resetSession}
              title="New Chat"
              className="p-2 rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-800 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Ask AI"
              className="p-2 rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Active Extracted Filters Pill Strip */}
        {(requirements.purpose || requirements.location || requirements.maxBudget || requirements.configuration) && (
          <div className="px-4 py-2 bg-zinc-900 text-[11px] text-zinc-200 flex flex-wrap items-center gap-1.5 border-b border-zinc-800 shrink-0">
            <span className="text-[#B9974F] font-bold">Filters:</span>
            {requirements.purpose && <span className="px-2 py-0.5 rounded-full bg-zinc-800">{requirements.purpose}</span>}
            {requirements.configuration && <span className="px-2 py-0.5 rounded-full bg-zinc-800">{requirements.configuration}</span>}
            {requirements.propertyType && !requirements.configuration && (
              <span className="px-2 py-0.5 rounded-full bg-zinc-800">{requirements.propertyType}</span>
            )}
            {(requirements.location || requirements.city) && (
              <span className="px-2 py-0.5 rounded-full bg-zinc-800">{requirements.location || requirements.city}</span>
            )}
            {requirements.maxBudget && (
              <span className="px-2 py-0.5 rounded-full bg-[#B9974F]/20 text-[#B9974F] font-bold">
                Max ₹{requirements.maxBudget >= 10_000_000
                  ? `${(requirements.maxBudget / 10_000_000).toFixed(2)} Cr`
                  : requirements.maxBudget >= 100_000
                  ? `${(requirements.maxBudget / 100_000).toFixed(1)} L`
                  : Number(requirements.maxBudget).toLocaleString('en-IN')}
              </span>
            )}
          </div>
        )}

        {/* Messages Area */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
          {leadSuccessMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{leadSuccessMsg}</span>
            </div>
          )}

          {messages.map((m, idx) => {
            const isLast = idx === messages.length - 1;
            return (
              <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'} gap-2`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed shadow-2xs ${
                    m.role === 'user'
                      ? 'bg-zinc-950 text-white rounded-br-sm'
                      : 'bg-white border border-zinc-200 text-zinc-900 rounded-bl-sm'
                  }`}
                >
                  {m.content}
                </div>

                {/* Real Property Cards */}
                {m.properties && m.properties.length > 0 && (
                  <div className="w-full space-y-2.5">
                    {m.properties.map((p) => (
                      <div
                        key={p.id}
                        className="bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-xs flex flex-col sm:flex-row"
                      >
                        <img
                          src={p.image}
                          alt={p.title}
                          className="w-full sm:w-28 h-32 sm:h-auto object-cover bg-zinc-100 shrink-0"
                        />
                        <div className="p-3 flex-1 min-w-0 flex flex-col justify-between gap-2">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="font-black text-xs text-zinc-950 line-clamp-2">{p.title}</div>
                              <span className="px-2 py-0.5 rounded-md bg-zinc-950 text-[#B9974F] text-[10px] font-black shrink-0">
                                {p.price}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-500 flex items-center gap-1 mt-1 truncate">
                              <MapPin className="w-3 h-3 text-[#B9974F] shrink-0" />
                              <span className="truncate">{p.location}</span>
                              <span>•</span>
                              <span className="font-semibold text-zinc-700">{p.configuration}</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              href={p.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-[11px] font-bold text-zinc-900 inline-flex items-center gap-1"
                            >
                              View Details <ExternalLink className="w-3 h-3" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => setEnquireTarget({ property: p, requestType: 'enquiry' })}
                              className="px-2.5 py-1.5 rounded-lg bg-[#B9974F] hover:bg-[#a68541] text-zinc-950 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                            >
                              <PhoneCall className="w-3 h-3" /> Enquire
                            </button>
                            <button
                              type="button"
                              onClick={() => setEnquireTarget({ property: p, requestType: 'site_visit' })}
                              className="px-2.5 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Calendar className="w-3 h-3 text-[#B9974F]" /> Site Visit
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Quick-reply chips */}
                {isLast && m.role === 'assistant' && m.quickReplies && m.quickReplies.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {m.quickReplies.map((qr) => (
                      <button
                        key={qr}
                        type="button"
                        onClick={() => sendMessage(qr)}
                        className="px-2.5 py-1 rounded-full border border-[#B9974F]/60 bg-white hover:bg-[#B9974F]/15 text-[11px] font-semibold text-zinc-800 cursor-pointer transition"
                      >
                        {qr}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#B9974F]" />
              <span>Searching verified TrueDeal properties...</span>
            </div>
          )}

          {/* Inline CRM Enquire / Site Visit Form */}
          {enquireTarget && (
            <form onSubmit={handleSubmitLead} className="bg-white rounded-2xl border-2 border-[#B9974F] p-4 space-y-3 shadow-md">
              <div className="flex items-center justify-between">
                <div className="text-xs font-black text-zinc-950">
                  {enquireTarget.requestType === 'site_visit' ? 'Schedule Site Visit' : 'Enquire About Property'}
                </div>
                <button
                  type="button"
                  onClick={() => setEnquireTarget(null)}
                  className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="text-[11px] text-zinc-600 truncate font-semibold">
                {enquireTarget.property.title} ({enquireTarget.property.price})
              </div>
              {leadErrorMsg && <div className="text-[11px] text-rose-600 font-semibold">{leadErrorMsg}</div>}
              <input
                type="text"
                required
                placeholder="Your Full Name *"
                value={leadName}
                onChange={(e) => setLeadName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs"
              />
              <input
                type="tel"
                required
                placeholder="Mobile / WhatsApp Number *"
                value={leadPhone}
                onChange={(e) => setLeadPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs"
              />
              <input
                type="email"
                placeholder="Email (optional)"
                value={leadEmail}
                onChange={(e) => setLeadEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs"
              />
              <label className="flex items-start gap-2 text-[11px] text-zinc-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={leadConsent}
                  onChange={(e) => setLeadConsent(e.target.checked)}
                  className="mt-0.5 accent-[#B9974F]"
                />
                <span>I consent to TrueDeal Realty contacting me via Call / WhatsApp regarding this property.</span>
              </label>
              <button
                type="submit"
                disabled={submittingLead}
                className="w-full py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-[#B9974F] text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {submittingLead ? 'Submitting...' : 'Confirm & Connect with Advisor'}
              </button>
            </form>
          )}
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-3 bg-white border-t border-zinc-200 flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask in English, Hindi or Hinglish..."
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-zinc-50 text-xs sm:text-sm focus:outline-none focus:border-[#B9974F]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="px-4 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-[#B9974F] font-black text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
