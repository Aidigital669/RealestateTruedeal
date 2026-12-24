import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest } from '@/lib/crm-api-auth';

export const dynamic = 'force-dynamic';

function formatTierLabel(tier: string | null | undefined): string {
  const t = String(tier || '').toUpperCase();
  if (!t) return 'Checking...';
  if (t.includes('250')) return '250 / day';
  if (t.includes('1K')) return '1,000 / day';
  if (t.includes('10K')) return '10,000 / day';
  if (t.includes('100K')) return '100,000 / day';
  if (t.includes('UNLIMITED')) return 'Unlimited / day';
  return t;
}

export async function GET(req: NextRequest) {
  try {
    if (!isAuthorizedCrmRequest(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const accessToken = (process.env.META_ACCESS_TOKEN || process.env.WHATSAPP_API_TOKEN || '').trim();
    const wabaId = (process.env.META_WABA_ID || process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '').trim();
    const phoneNumberId = (process.env.META_PHONE_NUMBER_ID || '').trim();
    const apiVersion = (process.env.META_API_VERSION || 'v21.0').trim();

    // Local CRM sent count this month as fallback/context
    const localStats = await queryOne<any>(`
      SELECT
        COUNT(*) FILTER (WHERE status IN ('Sent', 'Delivered', 'Read'))::int AS sent_this_month
      FROM whatsapp_campaign_recipients
      WHERE date_trunc('month', COALESCE(sent_at, created_at)) = date_trunc('month', NOW());
    `).catch(() => ({ sent_this_month: 0 }));

    if (!accessToken || !wabaId) {
      return NextResponse.json({
        success: true,
        connected: false,
        source: 'local',
        currency: 'INR',
        monthSpend: null,
        monthConversations: Number(localStats?.sent_this_month || 0),
        messagingLimitTier: null,
        messagingLimitLabel: 'Not Connected',
        qualityRating: null,
        note: 'Configure META_ACCESS_TOKEN and META_WABA_ID on the server to fetch live Facebook/Meta data.'
      });
    }

    const headers = { Authorization: `Bearer ${accessToken}` };

    const now = Math.floor(Date.now() / 1000);
    const d = new Date();
    const monthStart = Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000);

    const [wabaRes, phoneRes, analyticsRes] = await Promise.all([
      fetch(
        `https://graph.facebook.com/${encodeURIComponent(apiVersion)}/${encodeURIComponent(wabaId)}?fields=id,name,currency,account_review_status`,
        { headers, cache: 'no-store' }
      ).catch(() => null),
      phoneNumberId
        ? fetch(
            `https://graph.facebook.com/${encodeURIComponent(apiVersion)}/${encodeURIComponent(phoneNumberId)}?fields=quality_rating,messaging_limit_tier,status,verified_name,display_phone_number`,
            { headers, cache: 'no-store' }
          ).catch(() => null)
        : Promise.resolve(null),
      fetch(
        `https://graph.facebook.com/${encodeURIComponent(apiVersion)}/${encodeURIComponent(wabaId)}/conversation_analytics?start=${monthStart}&end=${now}&granularity=MONTHLY&metric_types=${encodeURIComponent(JSON.stringify(['COST', 'CONVERSATION']))}`,
        { headers, cache: 'no-store' }
      ).catch(() => null)
    ]);

    const wabaJson = wabaRes ? await wabaRes.json().catch(() => ({})) : {};
    const phoneJson = phoneRes ? await phoneRes.json().catch(() => ({})) : {};
    const analyticsJson = analyticsRes ? await analyticsRes.json().catch(() => ({})) : {};

    let monthSpend: number | null = null;
    let monthConversations = 0;

    const dataPoints = analyticsJson?.conversation_analytics?.data?.[0]?.data_points;
    if (Array.isArray(dataPoints) && dataPoints.length > 0) {
      monthSpend = 0;
      for (const pt of dataPoints) {
        monthSpend += Number(pt.cost || 0);
        monthConversations += Number(pt.conversation || 0);
      }
      monthSpend = Number(monthSpend.toFixed(2));
    }

    const currency = String(wabaJson?.currency || 'INR').toUpperCase();
    const currencySymbol = currency === 'INR' ? '₹' : currency === 'USD' ? '$' : `${currency} `;
    const tier = phoneJson?.messaging_limit_tier || null;

    return NextResponse.json({
      success: true,
      connected: Boolean(wabaRes?.ok),
      source: 'meta_graph_api',
      wabaName: wabaJson?.name || null,
      currency,
      currencySymbol,
      accountReviewStatus: wabaJson?.account_review_status || null,
      verifiedName: phoneJson?.verified_name || null,
      displayPhoneNumber: phoneJson?.display_phone_number || null,
      phoneStatus: phoneJson?.status || null,
      qualityRating: phoneJson?.quality_rating || null,
      messagingLimitTier: tier,
      messagingLimitLabel: formatTierLabel(tier),
      monthSpend,
      monthConversations: monthConversations || Number(localStats?.sent_this_month || 0),
      analyticsAvailable: Array.isArray(dataPoints),
      billingModel: 'Meta Direct Billing (Postpaid / Card)',
      note: 'Meta Cloud API does not use a prepaid wallet balance; Meta bills your Business Manager payment method directly based on monthly conversation spend.'
    });
  } catch (error: any) {
    console.error('GET /api/crm/whatsapp/credits error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Failed to fetch Meta credits/usage' }, { status: 500 });
  }
}
