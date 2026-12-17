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
    if (!Number.isFinite(campId)) {
      return NextResponse.json({ success: false, error: 'Invalid campaign ID' }, { status: 400 });
    }

    const campaign = await queryOne(
      `SELECT c.*, t.name AS template_display_name, t.body_text AS template_body, t.status AS template_status
       FROM whatsapp_campaigns c
       LEFT JOIN whatsapp_templates t ON c.template_id = t.id
       WHERE c.id = $1;`,
      [campId]
    );
    if (!campaign) {
      return NextResponse.json({ success: false, error: 'Campaign not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, campaign });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch campaign' },
      { status: 500 }
    );
  }
}

export async function PATCH(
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

    const allowed: Record<string, string> = {
      name: 'name',
      description: 'description',
      status: 'status',
      scheduledAt: 'scheduled_at',
      dailyWindowStart: 'daily_window_start',
      dailyWindowEnd: 'daily_window_end'
    };

    const sets: string[] = [];
    const vals: any[] = [];
    for (const [k, col] of Object.entries(allowed)) {
      if (body[k] !== undefined) {
        vals.push(body[k]);
        sets.push(`${col} = $${vals.length}`);
      }
    }

    if (sets.length === 0) {
      return NextResponse.json({ success: false, error: 'No updatable fields provided' }, { status: 400 });
    }

    vals.push(campId);
    const updated = await queryOne(
      `UPDATE whatsapp_campaigns SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${vals.length} RETURNING *;`,
      vals
    );
    return NextResponse.json({ success: true, campaign: updated });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update campaign' },
      { status: 500 }
    );
  }
}

export async function DELETE(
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
    await query(`DELETE FROM whatsapp_campaigns WHERE id = $1;`, [campId]);
    return NextResponse.json({ success: true, deletedId: campId });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to delete campaign' },
      { status: 500 }
    );
  }
}
