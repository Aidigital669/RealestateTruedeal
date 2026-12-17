import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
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
    const tpl = await queryOne(`SELECT * FROM whatsapp_templates WHERE id = $1;`, [Number(id)]);
    if (!tpl) {
      return NextResponse.json({ success: false, error: 'Template not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, template: tpl });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to fetch template' }, { status: 500 });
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
    const updated = await queryOne(
      `UPDATE whatsapp_templates
       SET status = COALESCE($1, status),
           rejection_reason = COALESCE($2, rejection_reason),
           quality_score = COALESCE($3, quality_score),
           updated_at = NOW()
       WHERE id = $4
       RETURNING *;`,
      [body.status ? String(body.status).toUpperCase() : null, body.rejectionReason || null, body.qualityScore || null, Number(id)]
    );
    return NextResponse.json({ success: true, template: updated });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to update template' }, { status: 500 });
  }
}
