import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest, logCrmActivity } from '@/lib/crm-api-auth';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!isAuthorizedCrmRequest(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();
    const { id } = await params;
    const campId = Number(id);
    const statusFilter = req.nextUrl.searchParams.get('status');

    const qParams: any[] = [campId];
    let whereExtra = '';
    if (statusFilter && statusFilter !== 'All') {
      qParams.push(statusFilter);
      whereExtra = `AND LOWER(r.status) = LOWER($${qParams.length})`;
    }

    const recipients = await query(
      `SELECT r.*, j.retry_count, j.is_permanent_error, j.error_details AS job_error
       FROM whatsapp_campaign_recipients r
       LEFT JOIN whatsapp_message_jobs j ON j.recipient_id = r.id
       WHERE r.campaign_id = $1 ${whereExtra}
       ORDER BY r.id DESC
       LIMIT 500;`,
      qParams
    );

    return NextResponse.json({ success: true, count: recipients.length, recipients });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to load recipients' }, { status: 500 });
  }
}

/**
 * Re-queues eligible failed jobs (excluding permanent errors).
 */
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

    const retried = await query<{ id: number }>(
      `UPDATE whatsapp_message_jobs
       SET status = 'Pending', next_attempt_at = NOW(), updated_at = NOW()
       WHERE campaign_id = $1 AND status = 'Failed' AND is_permanent_error = FALSE
       RETURNING id;`,
      [campId]
    );

    await query(
      `UPDATE whatsapp_campaign_recipients
       SET status = 'Pending', error_details = NULL, updated_at = NOW()
       WHERE campaign_id = $1 AND status = 'Failed'
         AND id IN (SELECT recipient_id FROM whatsapp_message_jobs WHERE campaign_id = $1 AND status = 'Pending');`,
      [campId]
    );

    await logCrmActivity({
      entityType: 'campaign',
      entityId: campId,
      campaignId: campId,
      action: 'retry_failed_jobs',
      details: { retriedCount: retried.length }
    });

    return NextResponse.json({ success: true, retriedCount: retried.length });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to retry failed recipients' }, { status: 500 });
  }
}
