import { NextRequest, NextResponse } from 'next/server';
import { isAuthorizedCrmRequest } from '@/lib/crm-api-auth';
import { enqueueCampaignJobs } from '@/lib/whatsapp-queue';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    const { id } = await params;
    const campId = Number(id);
    if (!Number.isFinite(campId)) {
      return NextResponse.json({ success: false, error: 'Invalid campaign ID' }, { status: 400 });
    }

    const result = await enqueueCampaignJobs(campId);
    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to start campaign' },
      { status: 400 }
    );
  }
}
