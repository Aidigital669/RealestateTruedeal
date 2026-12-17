import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest, logCrmActivity, normalizePhoneNumber } from '@/lib/crm-api-auth';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ phone: string }> }
) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const { phone } = await params;
    const normPhone = normalizePhoneNumber(decodeURIComponent(phone));
    if (!normPhone) {
      return NextResponse.json({ success: false, error: 'Invalid phone number' }, { status: 400 });
    }

    // Locate or match CRM lead for this phone
    let lead = await queryOne<any>(
      `SELECT id, name, phone, assigned_to, notes, dna, status, stage FROM crm_leads
       WHERE regexp_replace(phone, '[^0-9]', '', 'g') LIKE '%' || RIGHT($1, 10)
       ORDER BY id DESC LIMIT 1;`,
      [normPhone]
    );

    if (!lead && (body.assignedTo || body.note || body.tags || body.resolved !== undefined)) {
      const code = `WA-${Math.floor(1000 + Math.random() * 9000)}`;
      lead = await queryOne<any>(
        `INSERT INTO crm_leads (
          code, name, phone, location, property_interest, bhk, budget,
          source, source_type, status, stage, temperature, assigned_to, dna, created_at, updated_at
        )
        VALUES ($1, $2, $3, 'Pune', 'WhatsApp Enquiry', 'Commercial / Residential', 'On Request',
                'WhatsApp CRM', 'whatsapp', 'New Lead', 'new', 'warm', $4, '{}'::jsonb, NOW(), NOW())
        RETURNING *;`,
        [code, body.customerName || normPhone, normPhone, body.assignedTo || 'Unassigned']
      );
    }

    if (lead?.id) {
      const currentDna = lead.dna && typeof lead.dna === 'object' ? lead.dna : {};
      const nextDna = { ...currentDna };
      let nextAssigned = lead.assigned_to;
      let nextNotes = lead.notes || '';
      let nextStatus = lead.status;
      let nextStage = lead.stage;

      if (body.assignedTo !== undefined) {
        nextAssigned = String(body.assignedTo).trim() || 'Unassigned';
        await query(
          `INSERT INTO crm_lead_assignments (lead_id, employee_name, previous_employee_name, assignment_rule, reason, assigned_by)
           VALUES ($1, $2, $3, 'manual_inbox', $4, $5);`,
          [lead.id, nextAssigned, lead.assigned_to, body.reason || 'Assigned from WhatsApp Shared Inbox', body.actor || 'CRM Manager']
        );
      }

      if (body.note && String(body.note).trim()) {
        const ts = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
        const line = `[Inbox Note • ${ts}] ${String(body.note).trim()}`;
        nextNotes = nextNotes ? `${line}\n${nextNotes}` : line;
      }

      if (Array.isArray(body.tags)) {
        nextDna.tags = body.tags.map((t: any) => String(t).trim()).filter(Boolean);
      }
      if (body.resolved !== undefined) {
        nextDna.inboxResolved = Boolean(body.resolved);
      }
      if (body.status) nextStatus = body.status;
      if (body.stage) nextStage = body.stage;

      await query(
        `UPDATE crm_leads
         SET assigned_to = $1, notes = $2, dna = $3, status = $4, stage = $5, updated_at = NOW()
         WHERE id = $6;`,
        [nextAssigned, nextNotes, JSON.stringify(nextDna), nextStatus, nextStage, lead.id]
      );
    }

    if (body.resolved !== undefined) {
      await query(
        `UPDATE whatsapp_messages SET is_resolved = $1, is_read = TRUE
         WHERE regexp_replace(phone, '[^0-9]', '', 'g') LIKE '%' || RIGHT($2, 10);`,
        [Boolean(body.resolved), normPhone]
      );
    } else if (body.markRead) {
      await query(
        `UPDATE whatsapp_messages SET is_read = TRUE
         WHERE regexp_replace(phone, '[^0-9]', '', 'g') LIKE '%' || RIGHT($1, 10);`,
        [normPhone]
      );
    }

    await logCrmActivity({
      entityType: 'conversation',
      entityId: normPhone,
      leadId: lead?.id || null,
      action: 'conversation_updated',
      actor: body.actor || 'CRM User',
      details: body
    });

    return NextResponse.json({ success: true, leadId: lead?.id || null, phone: normPhone });
  } catch (error: any) {
    console.error('POST /api/crm/whatsapp/conversations/[phone]/manage error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Failed to manage conversation' }, { status: 500 });
  }
}
