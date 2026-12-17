import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest } from '@/lib/crm-api-auth';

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

    const campaign = await queryOne<any>(`SELECT * FROM whatsapp_campaigns WHERE id = $1;`, [campId]);
    if (!campaign) {
      return NextResponse.json({ success: false, error: 'Campaign not found' }, { status: 404 });
    }

    const jobStats = await query<any>(
      `SELECT status, COUNT(*)::int AS count FROM whatsapp_message_jobs WHERE campaign_id = $1 GROUP BY status;`,
      [campId]
    );

    const funnel = [
      { stage: 'Audience Size', count: Number(campaign.total_recipients || 0), source: 'crm' },
      { stage: 'Eligible Recipients', count: Number(campaign.eligible_recipients || 0), source: 'crm' },
      { stage: 'Submitted / Sent', count: Number(campaign.sent_count || 0), source: 'provider' },
      { stage: 'Delivered', count: Number(campaign.delivered_count || 0), source: 'provider' },
      { stage: 'Read', count: Number(campaign.read_count || 0), source: 'provider' },
      { stage: 'Replied', count: Number(campaign.replied_count || 0), source: 'provider_and_crm' },
      { stage: 'Leads Generated', count: Number(campaign.leads_generated || 0), source: 'crm_attributed' },
      { stage: 'Site Visits', count: Number(campaign.site_visits_generated || 0), source: 'crm_attributed' },
      { stage: 'Deals Converted', count: Number(campaign.deals_converted || 0), source: 'crm_attributed' }
    ];

    return NextResponse.json({
      success: true,
      campaign,
      providerMetrics: {
        submitted: Number(campaign.sent_count || 0),
        delivered: Number(campaign.delivered_count || 0),
        read: Number(campaign.read_count || 0),
        failed: Number(campaign.failed_count || 0),
        replied: Number(campaign.replied_count || 0)
      },
      crmAttributionMetrics: {
        leadsGenerated: Number(campaign.leads_generated || 0),
        siteVisits: Number(campaign.site_visits_generated || 0),
        dealsConverted: Number(campaign.deals_converted || 0)
      },
      funnel,
      jobStats
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to load campaign report' }, { status: 500 });
  }
}
