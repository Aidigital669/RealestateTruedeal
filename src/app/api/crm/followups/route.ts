import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest, logCrmActivity, normalizePhoneNumber } from '@/lib/crm-api-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    if (!isAuthorizedCrmRequest(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const dueOnly = searchParams.get('dueOnly') === 'true';

    const clauses: string[] = ['1=1'];
    const params: any[] = [];

    if (status && status !== 'All') {
      params.push(status);
      clauses.push(`LOWER(f.status) = LOWER($${params.length})`);
    }
    if (dueOnly) {
      clauses.push(`f.status = 'Pending' AND f.due_date <= CURRENT_DATE AND f.reminder_sent = FALSE`);
    }

    const followups = await query(
      `SELECT f.*, l.stage AS lead_stage, l.status AS lead_status, l.property_interest
       FROM crm_followups f
       LEFT JOIN crm_leads l ON f.lead_id = l.id
       WHERE ${clauses.join(' AND ')}
       ORDER BY f.due_date ASC, f.id DESC
       LIMIT 300;`,
      params
    );

    return NextResponse.json({ success: true, count: followups.length, followups });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to load follow-ups' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const leadId = body.leadId ? Number(body.leadId) : null;
    let customerName = body.customerName || null;
    let customerPhone = body.customerPhone || null;
    let employeeName = body.employeeName || null;

    if (leadId) {
      const lead = await queryOne<any>(`SELECT name, phone, assigned_to FROM crm_leads WHERE id = $1;`, [leadId]);
      if (lead) {
        customerName = customerName || lead.name;
        customerPhone = customerPhone || lead.phone;
        employeeName = employeeName || lead.assigned_to;
      }
    }

    // Check opt-out before scheduling automated WhatsApp reminder
    const normPhone = normalizePhoneNumber(customerPhone);
    if (normPhone && String(body.followupType || '').toLowerCase().includes('whatsapp')) {
      const pref = await queryOne<any>(
        `SELECT opted_out FROM whatsapp_contact_preferences WHERE phone = $1 LIMIT 1;`,
        [normPhone]
      );
      if (pref?.opted_out) {
        return NextResponse.json(
          { success: false, error: 'Customer has opted out of WhatsApp messages.' },
          { status: 400 }
        );
      }
    }

    const created = await queryOne<any>(
      `INSERT INTO crm_followups (
        lead_id, customer_name, customer_phone, employee_id, employee_name,
        followup_type, due_date, due_time, notes, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7::date, CURRENT_DATE + 1), $8, $9, 'Pending')
      RETURNING *;`,
      [
        leadId,
        customerName,
        customerPhone,
        body.employeeId ? Number(body.employeeId) : null,
        employeeName || 'Unassigned',
        body.followupType || 'Call',
        body.dueDate || null,
        body.dueTime || '11:00',
        body.notes || null
      ]
    );

    await logCrmActivity({
      entityType: 'followup',
      entityId: created.id,
      leadId,
      action: 'followup_created',
      details: { followupType: created.followup_type, dueDate: created.due_date }
    });

    return NextResponse.json({ success: true, followup: created }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to create follow-up' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const id = Number(body.id);
    if (!Number.isFinite(id)) {
      return NextResponse.json({ success: false, error: 'Follow-up id is required' }, { status: 400 });
    }

    const updated = await queryOne<any>(
      `UPDATE crm_followups
       SET status = COALESCE($1, status),
           notes = COALESCE($2, notes),
           reminder_sent = COALESCE($3, reminder_sent),
           manager_notified = COALESCE($4, manager_notified),
           completed_at = CASE WHEN $1 = 'Completed' THEN NOW() ELSE completed_at END,
           updated_at = NOW()
       WHERE id = $5
       RETURNING *;`,
      [body.status || null, body.notes || null, body.reminderSent ?? null, body.managerNotified ?? null, id]
    );

    return NextResponse.json({ success: true, followup: updated });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to update follow-up' }, { status: 500 });
  }
}
