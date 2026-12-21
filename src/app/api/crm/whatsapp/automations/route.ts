import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest, logCrmActivity } from '@/lib/crm-api-auth';

export async function GET(req: NextRequest) {
  try {
    if (!isAuthorizedCrmRequest(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();
    const automations = await query<any>(
      `SELECT a.*, t.status AS template_status
       FROM whatsapp_automations a
       LEFT JOIN whatsapp_templates t ON t.id = a.template_id
       ORDER BY a.id DESC;`
    );
    const logs = await query<any>(
      `SELECT * FROM crm_activity_logs WHERE entity_type = 'automation' ORDER BY created_at DESC LIMIT 30;`
    );
    return NextResponse.json({ success: true, automations, logs });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to load automations' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();
    const name = String(body.name || '').trim();
    const triggerEvent = String(body.triggerEvent || '').trim();
    if (!name || !triggerEvent) {
      return NextResponse.json({ success: false, error: 'Name and triggerEvent are required.' }, { status: 400 });
    }

    const row = await queryOne<any>(
      `INSERT INTO whatsapp_automations (
        name, trigger_event, conditions, template_id, template_name, recipient_type, delay_minutes, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *;`,
      [
        name,
        triggerEvent,
        JSON.stringify(body.conditions || {}),
        body.templateId ? Number(body.templateId) : null,
        body.templateName || null,
        body.recipientType || 'lead_contact',
        Number(body.delayMinutes || 0),
        body.status === 'Active' ? 'Active' : 'Paused'
      ]
    );

    await logCrmActivity({
      entityType: 'automation',
      entityId: row?.id,
      action: 'automation_created',
      details: { name, triggerEvent }
    });

    return NextResponse.json({ success: true, automation: row });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to create automation' }, { status: 500 });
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
    if (!id) return NextResponse.json({ success: false, error: 'Automation id required' }, { status: 400 });

    const row = await queryOne<any>(
      `UPDATE whatsapp_automations
       SET status = COALESCE($1, status),
           delay_minutes = COALESCE($2, delay_minutes),
           updated_at = NOW()
       WHERE id = $3
       RETURNING *;`,
      [body.status || null, body.delayMinutes !== undefined ? Number(body.delayMinutes) : null, id]
    );

    return NextResponse.json({ success: true, automation: row });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to update automation' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    if (!isAuthorizedCrmRequest(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();
    const id = Number(req.nextUrl.searchParams.get('id'));
    if (!id) return NextResponse.json({ success: false, error: 'Automation id required' }, { status: 400 });
    await query(`DELETE FROM whatsapp_automations WHERE id = $1;`, [id]);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to delete automation' }, { status: 500 });
  }
}
