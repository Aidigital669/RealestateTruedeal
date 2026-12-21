import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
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
    const source = await queryOne<any>(`SELECT * FROM whatsapp_campaigns WHERE id = $1;`, [campId]);
    if (!source) {
      return NextResponse.json({ success: false, error: 'Campaign not found' }, { status: 404 });
    }

    const code = `CMP-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const copy = await queryOne<any>(
      `INSERT INTO whatsapp_campaigns (
        code, name, description, campaign_type, campaign_mode, sending_account, created_by,
        template_id, template_name, segment_id, audience_filters, variable_mapping,
        property_id, project_id, media_type, media_url, tags,
        retry_enabled, max_retries, retry_interval_minutes, reply_handling,
        opt_out_enabled, cta_tracking, utm_params, conversion_tracking, internal_notes,
        status, schedule_mode, timezone, daily_window_start, daily_window_end,
        total_recipients, eligible_recipients, excluded_recipients
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        $8, $9, $10, $11, $12,
        $13, $14, $15, $16, $17,
        $18, $19, $20, $21,
        $22, $23, $24, $25, $26,
        'Draft', 'now', $27, $28, $29,
        $30, $31, $32
      )
      RETURNING *;`,
      [
        code,
        `${source.name} (Copy)`,
        source.description,
        source.campaign_type,
        source.campaign_mode || 'One-Time',
        source.sending_account,
        source.created_by,
        source.template_id,
        source.template_name,
        source.segment_id,
        JSON.stringify(source.audience_filters || {}),
        JSON.stringify(source.variable_mapping || {}),
        source.property_id,
        source.project_id,
        source.media_type,
        source.media_url,
        JSON.stringify(source.tags || []),
        source.retry_enabled ?? true,
        source.max_retries ?? 2,
        source.retry_interval_minutes ?? 15,
        source.reply_handling || 'assign_to_owner',
        source.opt_out_enabled ?? true,
        source.cta_tracking ?? true,
        JSON.stringify(source.utm_params || {}),
        source.conversion_tracking ?? true,
        source.internal_notes,
        source.timezone || 'Asia/Kolkata',
        source.daily_window_start || '09:00',
        source.daily_window_end || '20:00',
        source.total_recipients || 0,
        source.eligible_recipients || 0,
        source.excluded_recipients || 0
      ]
    );

    await logCrmActivity({
      entityType: 'campaign',
      entityId: copy?.id,
      campaignId: copy?.id,
      action: 'campaign_duplicated',
      details: { sourceCampaignId: campId }
    });

    return NextResponse.json({ success: true, campaign: copy });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Duplicate failed' }, { status: 500 });
  }
}
