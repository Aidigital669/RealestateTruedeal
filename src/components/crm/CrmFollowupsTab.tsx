'use client';

import React, { useEffect, useState } from 'react';
import { Bell, Calendar, CheckCircle2, Clock, Loader2, Plus, RefreshCw } from 'lucide-react';

export function CrmFollowupsTab() {
  const [followups, setFollowups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');

  const [leadId, setLeadId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [followupType, setFollowupType] = useState('Call');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('11:00');
  const [notes, setNotes] = useState('');
  const [creating, setCreating] = useState(false);

  const loadFollowups = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/crm/followups?status=${encodeURIComponent(statusFilter)}`, { cache: 'no-store' });
      const data = await res.json();
      if (data.success) setFollowups(data.followups || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFollowups();
  }, [statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch('/api/crm/followups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leadId: leadId ? Number(leadId) : undefined,
          customerName,
          customerPhone,
          followupType,
          dueDate: dueDate || undefined,
          dueTime,
          notes
        })
      });
      const data = await res.json();
      if (data.success) {
        setCustomerName('');
        setCustomerPhone('');
        setNotes('');
        loadFollowups();
      } else {
        alert(data.error || 'Failed to schedule follow-up');
      }
    } finally {
      setCreating(false);
    }
  };

  const handleMarkDone = async (id: number) => {
    await fetch('/api/crm/followups', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status: 'Completed' })
    });
    loadFollowups();
  };

  return (
    <div className="space-y-5">
      <div className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center border border-amber-200">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-black text-zinc-950">Follow-up Automation</h2>
            <p className="text-xs text-zinc-500">
              Call, WhatsApp, Site Visit &amp; Negotiation reminders synced with WF-22.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {['All', 'Pending', 'Completed'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                statusFilter === st ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700'
              }`}
            >
              {st}
            </button>
          ))}
          <button
            type="button"
            onClick={loadFollowups}
            className="p-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Create Follow-up Form */}
      <form onSubmit={handleCreate} className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-xs space-y-3">
        <div className="text-xs font-black uppercase tracking-wider text-zinc-800 flex items-center gap-1.5">
          <Plus className="w-3.5 h-3.5 text-amber-600" />
          <span>Schedule New Follow-up</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs">
          <input
            type="text"
            placeholder="Lead ID (optional)"
            value={leadId}
            onChange={(e) => setLeadId(e.target.value)}
            className="px-3 py-2 rounded-xl border border-zinc-200"
          />
          <input
            type="text"
            placeholder="Customer Name"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className="px-3 py-2 rounded-xl border border-zinc-200"
          />
          <input
            type="text"
            placeholder="Phone"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            className="px-3 py-2 rounded-xl border border-zinc-200"
          />
          <select
            value={followupType}
            onChange={(e) => setFollowupType(e.target.value)}
            className="px-3 py-2 rounded-xl border border-zinc-200"
          >
            <option value="Call">Call Reminder</option>
            <option value="WhatsApp">WhatsApp Reminder</option>
            <option value="Site Visit">Site Visit Reminder</option>
            <option value="Negotiation">Negotiation Reminder</option>
          </select>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="px-3 py-2 rounded-xl border border-zinc-200"
          />
          <input
            type="time"
            value={dueTime}
            onChange={(e) => setDueTime(e.target.value)}
            className="px-3 py-2 rounded-xl border border-zinc-200"
          />
        </div>
        <div className="flex gap-2.5">
          <input
            type="text"
            placeholder="Follow-up notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="flex-1 px-3 py-2 rounded-xl border border-zinc-200 text-xs"
          />
          <button
            type="submit"
            disabled={creating}
            className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-xs cursor-pointer"
          >
            {creating ? 'Saving...' : 'Schedule'}
          </button>
        </div>
      </form>

      {/* Follow-ups Table */}
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-xs text-zinc-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading follow-ups...</span>
          </div>
        ) : followups.length === 0 ? (
          <div className="p-10 text-center text-xs text-zinc-400">No follow-ups scheduled yet.</div>
        ) : (
          <div className="divide-y divide-zinc-100">
            {followups.map((f) => (
              <div key={f.id} className="p-4 flex items-center justify-between gap-4 hover:bg-zinc-50">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-xs text-zinc-900">{f.customer_name || `Lead #${f.lead_id}`}</span>
                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                      {f.followup_type}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      f.status === 'Completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-zinc-100 text-zinc-700'
                    }`}>
                      {f.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-500 flex items-center gap-3 flex-wrap">
                    <span>{f.customer_phone || ''}</span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {String(f.due_date || '').slice(0, 10)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {f.due_time}
                    </span>
                    <span>Advisor: <strong>{f.employee_name || 'Unassigned'}</strong></span>
                  </div>
                  {f.notes && <p className="text-xs text-zinc-600">{f.notes}</p>}
                </div>
                {f.status !== 'Completed' && (
                  <button
                    type="button"
                    onClick={() => handleMarkDone(f.id)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Complete</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
