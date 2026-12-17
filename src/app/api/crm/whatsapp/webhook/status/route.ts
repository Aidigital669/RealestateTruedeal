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

      let recipient = await queryOne<any>(
        `SELECT id, campaign_id, status FROM whatsapp_campaign_recipients WHERE provider_message_id = $1::text LIMIT 1;`,
        [providerMessageId]
      );
      if (!recipient && ev.campaign_id && (ev.recipient_id || ev.recipient_e164)) {
        const phoneDigits = String(ev.recipient_e164 || ev.recipient_id || '').replace(/\D/g, '');
        if (phoneDigits) {
          recipient = await queryOne<any>(
            `SELECT id, campaign_id, status FROM whatsapp_campaign_recipients
             WHERE campaign_id = $1::int AND regexp_replace(whatsapp_number, '[^0-9]', '', 'g') LIKE '%' || RIGHT($2::text, 10)
             LIMIT 1;`,
            [Number(ev.campaign_id), phoneDigits]
          );
        }
      }

      const errorText =
        ev.error ||
        ev.error_details ||
        ev.error_message ||
        (ev.error_code ? `Error ${ev.error_code}` : null);

      if (recipient) {
        const mappedStatus =
          rawStatus === 'delivered' ? 'Delivered' :
          rawStatus === 'read' ? 'Read' :
          rawStatus === 'failed' ? 'Failed' : 'Sent';

        await query(
          `UPDATE whatsapp_campaign_recipients
           SET status = CASE
                 WHEN status = 'Read' AND $1::text IN ('Sent', 'Delivered') THEN status
                 WHEN status = 'Delivered' AND $1::text = 'Sent' THEN status
                 ELSE $1::varchar
               END,
               provider_message_id = COALESCE(provider_message_id, $4::text),
               delivered_at = CASE WHEN $1::text IN ('Delivered', 'Read') THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END,
               read_at = CASE WHEN $1::text = 'Read' THEN COALESCE(read_at, NOW()) ELSE read_at END,
               error_details = COALESCE($2::text, error_details),
               updated_at = NOW()
           WHERE id = $3::int;`,
          [mappedStatus, errorText ? String(errorText) : null, Number(recipient.id), providerMessageId]
        );

        await query(
          `UPDATE whatsapp_message_jobs
           SET status = $1::varchar,
               error_details = COALESCE($2::text, error_details),
               updated_at = NOW()
           WHERE provider_message_id = $3::text;`,
          [mappedStatus, errorText ? String(errorText) : null, providerMessageId]
        );

        await query(
          `UPDATE whatsapp_campaigns c
           SET sent_count = (
                 SELECT COUNT(*)::int FROM whatsapp_campaign_recipients r
                 WHERE r.campaign_id = c.id AND r.status IN ('Sent', 'Delivered', 'Read')
               ),
               delivered_count = (
                 SELECT COUNT(*)::int FROM whatsapp_campaign_recipients r
                 WHERE r.campaign_id = c.id AND r.status IN ('Delivered', 'Read')
               ),
               read_count = (
                 SELECT COUNT(*)::int FROM whatsapp_campaign_recipients r
                 WHERE r.campaign_id = c.id AND r.status = 'Read'
               ),
               failed_count = (
                 SELECT COUNT(*)::int FROM whatsapp_campaign_recipients r
                 WHERE r.campaign_id = c.id AND r.status = 'Failed'
               ),
               updated_at = NOW()
           WHERE c.id = $1::int;`,
          [Number(recipient.campaign_id)]
        );
      }

      await query(
        `UPDATE whatsapp_messages SET status = $1::varchar WHERE provider_message_id = $2::text;`,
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
