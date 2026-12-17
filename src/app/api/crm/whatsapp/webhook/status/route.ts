import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest, verifyMetaWebhookSignature } from '@/lib/crm-api-auth';

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const sigHeader = req.headers.get('x-hub-signature-256');
    const body = rawBody ? JSON.parse(rawBody) : {};
    const sigValid = sigHeader ? verifyMetaWebhookSignature(rawBody, sigHeader) : false;
    if (!sigValid && !isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const events = Array.isArray(body.events) ? body.events : [body];
    let processed = 0;
    let duplicates = 0;

    for (const ev of events) {
      const providerMessageId = String(ev.providerMessageId || ev.provider_message_id || ev.id || ev.wa_message_id || '').trim();
      const rawStatus = String(ev.status || '').toLowerCase().trim();
      if (!providerMessageId || !rawStatus) continue;

      const eventId = String(ev.eventId || ev.event_id || `${providerMessageId}:${rawStatus}`).trim();

      // Deduplicate webhook events using unique event_id
      const insertedEvent = await queryOne<any>(
        `INSERT INTO whatsapp_message_events (event_id, provider_message_id, event_type, status, payload)
         VALUES ($1, $2, 'delivery_status', $3, $4)
         ON CONFLICT (event_id) DO NOTHING
         RETURNING id;`,
        [eventId, providerMessageId, rawStatus, JSON.stringify(ev)]
      );

      if (!insertedEvent) {
        duplicates++;
        continue;
      }

      const recipient = await queryOne<any>(
        `SELECT id, campaign_id, status FROM whatsapp_campaign_recipients WHERE provider_message_id = $1 LIMIT 1;`,
        [providerMessageId]
      );

      if (recipient) {
        const mappedStatus =
          rawStatus === 'delivered' ? 'Delivered' :
          rawStatus === 'read' ? 'Read' :
          rawStatus === 'failed' ? 'Failed' : 'Sent';

        await query(
          `UPDATE whatsapp_campaign_recipients
           SET status = $1,
               delivered_at = CASE WHEN $1 IN ('Delivered', 'Read') THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END,
               read_at = CASE WHEN $1 = 'Read' THEN COALESCE(read_at, NOW()) ELSE read_at END,
               error_details = COALESCE($2, error_details),
               updated_at = NOW()
           WHERE id = $3;`,
          [mappedStatus, ev.error || ev.error_details || null, recipient.id]
        );

        await query(
          `UPDATE whatsapp_message_jobs
           SET status = $1, error_details = COALESCE($2, error_details), updated_at = NOW()
           WHERE provider_message_id = $3;`,
          [mappedStatus, ev.error || ev.error_details || null, providerMessageId]
        );

        if (mappedStatus === 'Delivered') {
          await query(`UPDATE whatsapp_campaigns SET delivered_count = delivered_count + 1, updated_at = NOW() WHERE id = $1;`, [recipient.campaign_id]);
        } else if (mappedStatus === 'Read') {
          await query(`UPDATE whatsapp_campaigns SET read_count = read_count + 1, updated_at = NOW() WHERE id = $1;`, [recipient.campaign_id]);
        } else if (mappedStatus === 'Failed') {
          await query(`UPDATE whatsapp_campaigns SET failed_count = failed_count + 1, updated_at = NOW() WHERE id = $1;`, [recipient.campaign_id]);
        }
      }

      await query(
        `UPDATE whatsapp_messages SET status = $1 WHERE provider_message_id = $2;`,
        [rawStatus, providerMessageId]
      );

      processed++;
    }

    return NextResponse.json({ success: true, processed, duplicates });
  } catch (error: any) {
    console.error('POST /api/crm/whatsapp/webhook/status error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Status webhook failed' }, { status: 500 });
  }
}
