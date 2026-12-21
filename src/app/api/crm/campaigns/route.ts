import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest, logCrmActivity } from '@/lib/crm-api-auth';
import { evaluateAudience } from '@/lib/whatsapp-audience';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    if (!isAuthorizedCrmRequest(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get('search') || '').trim();
    const status = (searchParams.get('status') || '').trim();
    const type = (searchParams.get('type') || '').trim();
    const dateFrom = (searchParams.get('dateFrom') || '').trim();

    const clauses: string[] = ['1=1'];
    const params: any[] = [];

    if (search) {
      params.push(`%${search}%`);
      clauses.push(`(c.name ILIKE $${params.length} OR c.code ILIKE $${params.length})`);
    }
    if (status && status !== 'All') {
      params.push(status);
      clauses.push(`LOWER(c.status) = LOWER($${params.length})`);
    }
    if (type && type !== 'All') {
      params.push(type);
      clauses.push(`LOWER(c.campaign_type) = LOWER($${params.length})`);
    }
    if (dateFrom) {
      params.push(dateFrom);
      clauses.push(`c.created_at >= $${params.length}::timestamptz`);
    }

    const campaigns = await query(
      `SELECT c.*, t.name AS template_display_name, t.category AS template_category
       FROM whatsapp_campaigns c
       LEFT JOIN whatsapp_templates t ON c.template_id = t.id
       WHERE ${clauses.join(' AND ')}
       ORDER BY c.created_at DESC;`,
      params
    );

    const stats = campaigns.reduce(
      (acc: any, c: any) => {
        const st = String(c.status || '').toLowerCase();
        acc.totalCampaigns++;
        if (st === 'active' || st === 'running') acc.activeCampaigns++;
        else if (st === 'scheduled') acc.scheduledCampaigns++;
        else if (st === 'completed') acc.completedCampaigns++;
        else if (st === 'paused') acc.pausedCampaigns++;
        else if (st === 'failed') acc.failedCampaigns++;

        acc.totalEligibleRecipients += Number(c.eligible_recipients || 0);
        acc.totalSubmitted += Number(c.sent_count || 0);
        acc.totalDelivered += Number(c.delivered_count || 0);
        acc.totalRead += Number(c.read_count || 0);
        acc.totalFailed += Number(c.failed_count || 0);
        acc.totalReplies += Number(c.replied_count || 0);
        acc.totalLeadsGenerated += Number(c.leads_generated || 0);
        acc.totalSiteVisitsGenerated += Number(c.site_visits_generated || 0);
        acc.totalDealsConverted += Number(c.deals_converted || 0);
        return acc;
      },
      {
        totalCampaigns: 0,
        activeCampaigns: 0,
        scheduledCampaigns: 0,
        completedCampaigns: 0,
        pausedCampaigns: 0,
        failedCampaigns: 0,
        totalEligibleRecipients: 0,
        totalSubmitted: 0,
        totalDelivered: 0,
        totalRead: 0,
        totalFailed: 0,
        totalReplies: 0,
        totalLeadsGenerated: 0,
        totalSiteVisitsGenerated: 0,
        totalDealsConverted: 0
      }
    );

    const [contactsCountRow, recentActivity] = await Promise.all([
      queryOne<any>(`SELECT COUNT(*)::int AS total FROM whatsapp_contacts;`),
      query<any>(`SELECT * FROM crm_activity_logs WHERE entity_type IN ('campaign', 'template', 'automation') ORDER BY created_at DESC LIMIT 15;`)
    ]);
    stats.totalContacts = contactsCountRow?.total ?? 0;
    stats.totalClicks = campaigns.reduce((sum: number, c: any) => sum + Number(c.clicked_count || 0), 0);

    return NextResponse.json({ success: true, stats, campaigns, recentActivity });
  } catch (error: any) {
    console.error('GET /api/crm/campaigns error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch campaigns' },
      { status: 500 }
    );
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
    if (!name) {
      return NextResponse.json({ success: false, error: 'Campaign name is required.' }, { status: 400 });
    }

    const filters = body.audienceFilters || {};
    const evaluation = await evaluateAudience(filters);

    const code = `CMP-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const scheduleMode = body.scheduleMode === 'schedule' ? 'schedule' : 'now';
    const initialStatus = scheduleMode === 'schedule' ? 'Scheduled' : 'Draft';

    const rawMediaUrl = body.mediaUrl ? String(body.mediaUrl).trim() : null;
    const normalizedMediaUrl =
      rawMediaUrl && rawMediaUrl.startsWith('/')
        ? `https://realestate.truedeal.in${rawMediaUrl}`
        : rawMediaUrl;
    const mediaType = body.mediaType ? String(body.mediaType).toUpperCase() : null;

    const campaign = await queryOne<any>(
      `INSERT INTO whatsapp_campaigns (
        code, name, description, campaign_type, campaign_mode, sending_account, created_by,
        template_id, template_name, segment_id, audience_filters, variable_mapping,
        property_id, project_id, status, schedule_mode, scheduled_at, timezone,
        daily_window_start, daily_window_end, total_recipients, eligible_recipients, excluded_recipients,
        media_type, media_url, tags, retry_enabled, max_retries, retry_interval_minutes,
        reply_handling, opt_out_enabled, cta_tracking, utm_params, conversion_tracking, internal_notes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, $33, $34, $35)
      RETURNING *;`,
      [
        code,
        name,
        body.description || null,
        body.campaignType || 'Property Promotion',
        body.campaignMode || 'One-Time',
        body.sendingAccount || '+91 93730 20701',
        body.createdBy || 'CRM Admin',
        body.templateId ? Number(body.templateId) : null,
        body.templateName || null,
        body.segmentId ? Number(body.segmentId) : null,
        JSON.stringify(filters),
        JSON.stringify(body.variableMapping || {}),
        body.propertyId ? Number(body.propertyId) : null,
        body.projectId ? Number(body.projectId) : null,
        initialStatus,
        scheduleMode,
        body.scheduledAt || null,
        body.timezone || 'Asia/Kolkata',
        body.dailyWindowStart || '09:00',
        body.dailyWindowEnd || '20:00',
        evaluation.totalMatched,
        evaluation.eligibleCount,
        evaluation.excludedCount,
        mediaType,
        normalizedMediaUrl,
        JSON.stringify(Array.isArray(body.tags) ? body.tags : []),
        body.retryEnabled !== false,
        Number(body.maxRetries ?? 2),
        Number(body.retryIntervalMinutes ?? 15),
        body.replyHandling || 'assign_to_owner',
        body.optOutEnabled !== false,
        body.ctaTracking !== false,
        JSON.stringify(body.utmParams || {}),
        body.conversionTracking !== false,
        body.internalNotes || null
      ]
    );

    await logCrmActivity({
      entityType: 'campaign',
      entityId: campaign.id,
      campaignId: campaign.id,
      action: 'campaign_created',
      actor: body.createdBy || 'CRM Admin',
      details: { code, eligibleCount: evaluation.eligibleCount, excludedCount: evaluation.excludedCount }
    });

    return NextResponse.json(
      {
        success: true,
        campaign,
        eligibleCount: evaluation.eligibleCount,
        excludedCount: evaluation.excludedCount
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('POST /api/crm/campaigns error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to create campaign' },
      { status: 500 }
    );
  }
}
