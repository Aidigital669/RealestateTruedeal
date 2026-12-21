import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest, logCrmActivity } from '@/lib/crm-api-auth';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();
    const { id } = await params;
    const campId = Number(id);
    if (!Number.isFinite(campId)) {
      return NextResponse.json({ success: false, error: 'Invalid campaign ID' }, { status: 400 });
    }

    const campaign = await queryOne<any>(`SELECT * FROM whatsapp_campaigns WHERE id = $1;`, [campId]);
    if (!campaign) {
      return NextResponse.json({ success: false, error: 'Campaign not found' }, { status: 404 });
    }

    // Re-queue only eligible transient failures (never permanent errors or opted-out contacts)
    const retried = await query<any>(
      `UPDATE whatsapp_message_jobs j
       SET status = 'Pending',
           next_attempt_at = NOW(),
           error_details = NULL,
           updated_at = NOW()
       WHERE j.campaign_id = $1
         AND j.status = 'Failed'
         AND j.is_permanent_error = FALSE
         AND j.retry_count < j.max_retries
         AND NOT EXISTS (
           SELECT 1 FROM whatsapp_contacts c
           WHERE c.whatsapp_number = ('+' || regexp_replace(j.whatsapp_number, '[^0-9]', '', 'g'))
             AND (c.opted_out = TRUE OR c.is_suppressed = TRUE)
         )
       RETURNING j.id, j.recipient_id;`,
      [campId]
    );

    if (retried.length > 0) {
      const recIds = retried.map((r) => r.recipient_id).filter(Boolean);
      if (recIds.length > 0) {
        await query(
          `UPDATE whatsapp_campaign_recipients SET status = 'Pending', error_details = NULL, updated_at = NOW()
           WHERE id = ANY($1::int[]);`,
          [recIds]
        );
      }
      await query(`UPDATE whatsapp_campaigns SET status = 'Active', updated_at = NOW() WHERE id = $1;`, [campId]);
    }

    await logCrmActivity({
      entityType: 'campaign',
      entityId: campId,
      campaignId: campId,
      action: 'retry_failed_messages',
      details: { retriedCount: retried.length }
    });

    return NextResponse.json({ success: true, retriedCount: retried.length });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Retry failed' }, { status: 500 });
  }
}
