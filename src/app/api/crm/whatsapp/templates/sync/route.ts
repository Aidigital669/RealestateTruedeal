import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest, logCrmActivity } from '@/lib/crm-api-auth';

function extractVariables(bodyText: string): string[] {
  return Array.from(new Set(bodyText.match(/\{\{\d+\}\}/g) || [])).sort();
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const accessToken = (process.env.META_ACCESS_TOKEN || process.env.WHATSAPP_API_TOKEN || '').trim();
    const wabaId = (process.env.META_WABA_ID || process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '').trim();
    const apiVersion = (process.env.META_API_VERSION || 'v20.0').trim();

    if (!accessToken || !wabaId) {
      return NextResponse.json(
        {
          success: false,
          providerConfigured: false,
          error: 'META_ACCESS_TOKEN and META_WABA_ID must be configured in server .env.local to sync from Meta Cloud API.'
        },
        { status: 400 }
      );
    }

    const metaUrl = `https://graph.facebook.com/${encodeURIComponent(apiVersion)}/${encodeURIComponent(wabaId)}/message_templates?limit=200`;
    const metaRes = await fetch(metaUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store'
    });
    const metaJson = await metaRes.json().catch(() => ({}));

    if (!metaRes.ok) {
      return NextResponse.json(
        {
          success: false,
          error: metaJson?.error?.message || `Meta Graph API returned HTTP ${metaRes.status}`
        },
        { status: metaRes.status }
      );
    }

    const list = Array.isArray(metaJson?.data) ? metaJson.data : [];
    let syncedCount = 0;

    for (const tpl of list) {
      const comps = Array.isArray(tpl.components) ? tpl.components : [];
      const headerComp = comps.find((c: any) => c.type === 'HEADER');
      const bodyComp = comps.find((c: any) => c.type === 'BODY');
      const footerComp = comps.find((c: any) => c.type === 'FOOTER');
      const buttonsComp = comps.find((c: any) => c.type === 'BUTTONS');
      const bodyText = bodyComp?.text || '';
      const vars = extractVariables(bodyText);
      const quality = tpl.quality_score?.score || tpl.quality_score || null;

      await queryOne(
        `INSERT INTO whatsapp_templates (
          provider_template_id, name, category, language, status,
          header_type, header_text, body_text, footer_text, buttons,
          variables, components, quality_score, rejection_reason,
          provider, is_draft, last_synced_at, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'meta_cloud', FALSE, NOW(), NOW())
        ON CONFLICT (provider_template_id) DO UPDATE SET
          name = EXCLUDED.name,
          category = EXCLUDED.category,
          language = EXCLUDED.language,
          status = EXCLUDED.status,
          header_type = EXCLUDED.header_type,
          header_text = EXCLUDED.header_text,
          body_text = EXCLUDED.body_text,
          footer_text = EXCLUDED.footer_text,
          buttons = EXCLUDED.buttons,
          variables = EXCLUDED.variables,
          components = EXCLUDED.components,
          quality_score = EXCLUDED.quality_score,
          rejection_reason = EXCLUDED.rejection_reason,
          is_draft = FALSE,
          last_synced_at = NOW(),
          updated_at = NOW();`,
        [
          String(tpl.id || `${tpl.name}_${tpl.language}`),
          tpl.name,
          tpl.category || 'MARKETING',
          tpl.language || 'en',
          String(tpl.status || 'PENDING').toUpperCase(),
          headerComp?.format || 'NONE',
          headerComp?.text || null,
          bodyText,
          footerComp?.text || null,
          JSON.stringify(buttonsComp?.buttons || []),
          JSON.stringify(vars),
          JSON.stringify(comps),
          quality ? String(quality) : null,
          tpl.rejected_reason || null
        ]
      );
      syncedCount++;
    }

    await logCrmActivity({
      entityType: 'whatsapp_template',
      action: 'meta_templates_synced',
      details: { syncedCount }
    });

    const templates = await query(`SELECT * FROM whatsapp_templates ORDER BY id DESC;`);
    return NextResponse.json({ success: true, syncedCount, templates });
  } catch (error: any) {
    console.error('POST /api/crm/whatsapp/templates/sync error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Failed to sync Meta templates' }, { status: 500 });
  }
}
