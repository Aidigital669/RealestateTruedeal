import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest, logCrmActivity } from '@/lib/crm-api-auth';
import { processCampaignBatch } from '@/lib/whatsapp-queue';

/**
 * WF-18 CRM Event Receiver & Queue Batch Worker Endpoint
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const eventType = String(body.event || body.action || '').trim();

    if (eventType === 'process_batch' && body.campaignId) {
      const result = await processCampaignBatch(Number(body.campaignId), Number(body.batchSize || 20));
      return NextResponse.json({ success: true, event: eventType, ...result });
    }

    if (eventType === 'get_pending_jobs') {
      const limit = Math.max(1, Math.min(Number(body.batchSize || 20), 50));
      const jobs = await query(
        `SELECT j.*, c.status AS campaign_status, t.body_text, t.language
         FROM whatsapp_message_jobs j
         JOIN whatsapp_campaigns c ON j.campaign_id = c.id
         LEFT JOIN whatsapp_templates t ON j.template_id = t.id
         WHERE c.status = 'Active'
           AND j.status IN ('Pending', 'Failed')
           AND j.is_permanent_error = FALSE
           AND j.retry_count < j.max_retries
           AND j.next_attempt_at <= NOW()
         ORDER BY j.id ASC
         LIMIT $1;`,
        [limit]
      );
      return NextResponse.json({ success: true, count: jobs.length, jobs });
    }

    await logCrmActivity({
      entityType: body.entityType || 'n8n_event',
      entityId: body.entityId || null,
      leadId: body.leadId ? Number(body.leadId) : null,
      campaignId: body.campaignId ? Number(body.campaignId) : null,
      action: eventType || 'crm_event_received',
      actor: 'n8n Automation',
      details: body
    });

    return NextResponse.json({ success: true, acknowledged: true, event: eventType || 'recorded' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'CRM Event Receiver failed' }, { status: 500 });
  }
}
