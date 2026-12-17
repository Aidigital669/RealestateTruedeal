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

    const campaign = await queryOne(
      `UPDATE whatsapp_campaigns SET status = 'Paused', updated_at = NOW() WHERE id = $1 RETURNING *;`,
      [campId]
    );
    if (!campaign) {
      return NextResponse.json({ success: false, error: 'Campaign not found' }, { status: 404 });
    }

    // Prevent pending jobs from being picked up while paused
    await query(
      `UPDATE whatsapp_message_jobs SET status = 'Paused', updated_at = NOW()
       WHERE campaign_id = $1 AND status = 'Pending';`,
      [campId]
    );

    await logCrmActivity({ entityType: 'campaign', entityId: campId, campaignId: campId, action: 'campaign_paused' });
    return NextResponse.json({ success: true, campaign });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to pause campaign' }, { status: 500 });
  }
}
