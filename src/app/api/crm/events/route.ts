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
      const filterCampaignId = body.campaignId || body.campaign_id ? Number(body.campaignId || body.campaign_id) : null;
      const jobs = await query(
        `SELECT j.*, c.status AS campaign_status, c.media_type AS campaign_media_type, c.media_url AS campaign_media_url,
                t.body_text, t.language, t.header_type, t.header_text AS header_content
         FROM whatsapp_message_jobs j
         JOIN whatsapp_campaigns c ON j.campaign_id = c.id
         LEFT JOIN whatsapp_templates t ON j.template_id = t.id
         WHERE c.status = 'Active'
           AND ($2::int IS NULL OR j.campaign_id = $2::int)
           AND j.status IN ('Pending', 'Failed')
           AND j.is_permanent_error = FALSE
           AND j.retry_count < j.max_retries
           AND j.next_attempt_at <= NOW()
         ORDER BY j.id ASC
         LIMIT $1;`,
        [limit, filterCampaignId]
      );
      return NextResponse.json({ success: true, count: jobs.length, jobs });
    }

    if (eventType === 'report_job_results') {
      const results = Array.isArray(body.results) ? body.results : [];
      const affectedCampaignIds = new Set<number>();
      let updatedCount = 0;

      for (const r of results) {
        const jobId = Number(r.job_id || r.id || 0);
        const campaignId = Number(r.campaign_id || 0);
        const recipientId = r.recipient_id ? Number(r.recipient_id) : null;
        const rawStatus = String(r.status || '').trim().toLowerCase();
        const normalizedStatus =
          rawStatus === 'sent' ? 'Sent' :
          rawStatus === 'pending' ? 'Pending' :
          rawStatus === 'failed' ? 'Failed' :
          rawStatus === 'skipped' ? 'Skipped' :
          rawStatus === 'cancelled' ? 'Cancelled' : 'Failed';

        const providerMessageId = r.provider_message_id ? String(r.provider_message_id).trim() : null;
        const sentAt = r.sent_at || (normalizedStatus === 'Sent' ? new Date().toISOString() : null);
        const retryCount = r.retry_count !== undefined && r.retry_count !== null ? Number(r.retry_count) : null;
        const nextAttemptAt = r.next_attempt_at || null;
        const isPermanentError = typeof r.is_permanent_error === 'boolean' ? r.is_permanent_error : null;
        const errorDetails = r.error_details || (r.error_code ? `Error ${r.error_code}` : null);

        if (jobId > 0) {
          await query(
            `UPDATE whatsapp_message_jobs
             SET status = $1,
                 provider_message_id = COALESCE($2, provider_message_id),
                 sent_at = COALESCE($3::timestamptz, sent_at),
                 retry_count = COALESCE($4, retry_count),
                 next_attempt_at = COALESCE($5::timestamptz, next_attempt_at),
                 is_permanent_error = COALESCE($6, is_permanent_error),
                 error_details = COALESCE($7, error_details),
                 updated_at = NOW()
             WHERE id = $8;`,
            [normalizedStatus, providerMessageId, sentAt, retryCount, nextAttemptAt, isPermanentError, errorDetails, jobId]
          );
          updatedCount++;
        }

        if (recipientId) {
          await query(
            `UPDATE whatsapp_campaign_recipients
             SET status = $1,
                 provider_message_id = COALESCE($2, provider_message_id),
                 sent_at = COALESCE($3::timestamptz, sent_at),
                 error_details = COALESCE($4, error_details),
                 updated_at = NOW()
             WHERE id = $5;`,
            [normalizedStatus, providerMessageId, sentAt, errorDetails, recipientId]
          );
        } else if (campaignId > 0 && r.recipient_phone) {
          await query(
            `UPDATE whatsapp_campaign_recipients
             SET status = $1,
                 provider_message_id = COALESCE($2, provider_message_id),
                 sent_at = COALESCE($3::timestamptz, sent_at),
                 error_details = COALESCE($4, error_details),
                 updated_at = NOW()
             WHERE campaign_id = $5 AND whatsapp_number = $6;`,
            [normalizedStatus, providerMessageId, sentAt, errorDetails, campaignId, String(r.recipient_phone)]
          );
        }

        if (campaignId > 0) affectedCampaignIds.add(campaignId);
      }

      for (const cid of affectedCampaignIds) {
        await query(
          `UPDATE whatsapp_campaigns c
           SET sent_count = (
                 SELECT COUNT(*)::int FROM whatsapp_campaign_recipients r
                 WHERE r.campaign_id = c.id AND r.status IN ('Sent', 'Delivered', 'Read')
               ),
               failed_count = (
                 SELECT COUNT(*)::int FROM whatsapp_campaign_recipients r
                 WHERE r.campaign_id = c.id AND r.status = 'Failed'
               ),
               status = CASE
                 WHEN c.status = 'Active' AND NOT EXISTS (
                   SELECT 1 FROM whatsapp_message_jobs j
                   WHERE j.campaign_id = c.id AND j.status IN ('Pending', 'Processing')
                 ) THEN 'Completed'
                 ELSE c.status
               END,
               completed_at = CASE
                 WHEN c.status = 'Active' AND NOT EXISTS (
                   SELECT 1 FROM whatsapp_message_jobs j
                   WHERE j.campaign_id = c.id AND j.status IN ('Pending', 'Processing')
                 ) THEN COALESCE(c.completed_at, NOW())
                 ELSE c.completed_at
               END,
               updated_at = NOW()
           WHERE c.id = $1;`,
          [cid]
        );
      }

      await logCrmActivity({
        entityType: 'campaign',
        entityId: Array.from(affectedCampaignIds).join(',') || null,
        campaignId: affectedCampaignIds.size === 1 ? Array.from(affectedCampaignIds)[0] : null,
        action: 'report_job_results',
        actor: 'WF-20',
        details: { updatedCount, campaigns: Array.from(affectedCampaignIds) }
      });

      return NextResponse.json({
        success: true,
        event: eventType,
        updatedCount,
        campaignsUpdated: Array.from(affectedCampaignIds)
      });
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
