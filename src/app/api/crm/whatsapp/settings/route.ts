import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest } from '@/lib/crm-api-auth';

export async function GET(req: NextRequest) {
  try {
    if (!isAuthorizedCrmRequest(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const row = await queryOne<any>(`SELECT * FROM whatsapp_campaign_settings WHERE id = 1;`);
    const hasMetaToken = Boolean((process.env.META_ACCESS_TOKEN || process.env.WHATSAPP_API_TOKEN || '').trim());
    const wabaId = (process.env.META_WABA_ID || '').trim();
    const phoneNumberId = (process.env.META_PHONE_NUMBER_ID || '').trim();
    const apiVersion = (process.env.META_API_VERSION || 'v21.0').trim();
    const hasWebhookSecret = Boolean((process.env.META_APP_SECRET || '').trim());
    const hasN8n = Boolean((process.env.N8N_CAMPAIGN_ORCHESTRATOR_URL || '').trim());

    return NextResponse.json({
      success: true,
      settings: row || {},
      connection: {
        provider: 'Meta WhatsApp Cloud API',
        apiConfigured: hasMetaToken && Boolean(wabaId) && Boolean(phoneNumberId),
        wabaIdMasked: wabaId ? `****${wabaId.slice(-6)}` : 'Not Configured',
        phoneNumberIdMasked: phoneNumberId ? `****${phoneNumberId.slice(-6)}` : 'Not Configured',
        apiVersion,
        webhookSignatureVerified: hasWebhookSecret,
        n8nOrchestratorConnected: hasN8n,
        incomingWebhookUrl: 'https://realestate.truedeal.in/api/crm/whatsapp/webhook/incoming',
        statusWebhookUrl: 'https://realestate.truedeal.in/api/crm/whatsapp/webhook/status'
      }
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to load settings' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const updated = await queryOne<any>(
      `UPDATE whatsapp_campaign_settings
       SET default_country_code = COALESCE($1, default_country_code),
           timezone = COALESCE($2, timezone),
           default_retry_enabled = COALESCE($3, default_retry_enabled),
           default_max_retries = COALESCE($4, default_max_retries),
           default_retry_interval_minutes = COALESCE($5, default_retry_interval_minutes),
           permissions = COALESCE($6::jsonb, permissions),
           updated_at = NOW()
       WHERE id = 1
       RETURNING *;`,
      [
        body.defaultCountryCode || null,
        body.timezone || null,
        typeof body.defaultRetryEnabled === 'boolean' ? body.defaultRetryEnabled : null,
        body.defaultMaxRetries !== undefined ? Number(body.defaultMaxRetries) : null,
        body.defaultRetryIntervalMinutes !== undefined ? Number(body.defaultRetryIntervalMinutes) : null,
        body.permissions ? JSON.stringify(body.permissions) : null
      ]
    );

    return NextResponse.json({ success: true, settings: updated });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to update settings' }, { status: 500 });
  }
}
