import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest } from '@/lib/crm-api-auth';

export const dynamic = 'force-dynamic';

function extractVariablesFromBody(bodyText: string): string[] {
  const matches = bodyText.match(/\{\{\d+\}\}/g) || [];
  return Array.from(new Set(matches)).sort();
}

export async function GET(req: NextRequest) {
  try {
    if (!isAuthorizedCrmRequest(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const syncFromProvider = req.nextUrl.searchParams.get('sync') === 'true';
    const wabaToken = (process.env.META_ACCESS_TOKEN || process.env.WHATSAPP_API_TOKEN || '').trim();
    const wabaId = (process.env.META_WABA_ID || process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '').trim();
    const apiVersion = (process.env.META_API_VERSION || 'v20.0').trim();

    // Optionally sync live templates from Meta WhatsApp Cloud API if configured
    if (syncFromProvider && wabaToken && wabaId) {
      try {
        const metaRes = await fetch(
          `https://graph.facebook.com/${encodeURIComponent(apiVersion)}/${encodeURIComponent(wabaId)}/message_templates?limit=100`,
          { headers: { Authorization: `Bearer ${wabaToken}` }, cache: 'no-store' }
        );
        const metaJson = await metaRes.json().catch(() => null);
        if (metaRes.ok && Array.isArray(metaJson?.data)) {
          for (const tpl of metaJson.data) {
            const comps = Array.isArray(tpl.components) ? tpl.components : [];
            const headerComp = comps.find((c: any) => c.type === 'HEADER');
            const bodyComp = comps.find((c: any) => c.type === 'BODY');
            const footerComp = comps.find((c: any) => c.type === 'FOOTER');
            const buttonsComp = comps.find((c: any) => c.type === 'BUTTONS');
            const bodyText = bodyComp?.text || '';
            const vars = extractVariablesFromBody(bodyText);

            await query(
              `INSERT INTO whatsapp_templates (
                provider_template_id, name, category, language, status,
                header_type, header_text, body_text, footer_text, buttons,
                variables, provider, last_synced_at, updated_at
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'meta_cloud', NOW(), NOW())
              ON CONFLICT (provider_template_id) DO UPDATE SET
                status = EXCLUDED.status,
                body_text = EXCLUDED.body_text,
                header_text = EXCLUDED.header_text,
                footer_text = EXCLUDED.footer_text,
                buttons = EXCLUDED.buttons,
                variables = EXCLUDED.variables,
                last_synced_at = NOW(),
                updated_at = NOW();`,
              [
                String(tpl.id || `${tpl.name}_${tpl.language}`),
                tpl.name,
                tpl.category || 'MARKETING',
                tpl.language || 'en',
                tpl.status || 'PENDING',
                headerComp?.format || 'NONE',
                headerComp?.text || null,
                bodyText,
                footerComp?.text || null,
                JSON.stringify(buttonsComp?.buttons || []),
                JSON.stringify(vars)
              ]
            );
          }
        }
      } catch (syncErr) {
        console.warn('Meta template sync warning:', syncErr);
      }
    }

    const approvedOnly = req.nextUrl.searchParams.get('approvedOnly') === 'true';
    const templates = await query(
      `SELECT * FROM whatsapp_templates
       ${approvedOnly ? `WHERE UPPER(status) = 'APPROVED'` : ''}
       ORDER BY id DESC;`
    );

    return NextResponse.json({
      success: true,
      count: templates.length,
      providerConfigured: Boolean(wabaToken && wabaId),
      templates
    });
  } catch (error: any) {
    console.error('GET /api/crm/whatsapp/templates error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch templates' },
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
    const bodyText = String(body.bodyText || body.body_text || '').trim();
    if (!name || !bodyText) {
      return NextResponse.json(
        { success: false, error: 'Template name and bodyText are required.' },
        { status: 400 }
      );
    }

    const vars = extractVariablesFromBody(bodyText);
    const providerTplId = String(body.providerTemplateId || `${name}_${body.language || 'en'}`).trim();

    const saved = await queryOne(
      `INSERT INTO whatsapp_templates (
        provider_template_id, name, category, language, status,
        header_type, header_text, body_text, footer_text, buttons,
        variables, default_mapping, provider, last_synced_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'meta_cloud', NOW(), NOW())
      ON CONFLICT (provider_template_id) DO UPDATE SET
        category = EXCLUDED.category,
        status = EXCLUDED.status,
        header_text = EXCLUDED.header_text,
        body_text = EXCLUDED.body_text,
        footer_text = EXCLUDED.footer_text,
        buttons = EXCLUDED.buttons,
        variables = EXCLUDED.variables,
        default_mapping = EXCLUDED.default_mapping,
        updated_at = NOW()
      RETURNING *;`,
      [
        providerTplId,
        name,
        body.category || 'MARKETING',
        body.language || 'en',
        String(body.status || 'APPROVED').toUpperCase(),
        body.headerType || 'TEXT',
        body.headerText || null,
        bodyText,
        body.footerText || 'Reply STOP to opt out of promotional updates.',
        JSON.stringify(body.buttons || []),
        JSON.stringify(vars),
        JSON.stringify(body.defaultMapping || {})
      ]
    );

    return NextResponse.json({ success: true, template: saved }, { status: 201 });
  } catch (error: any) {
    console.error('POST /api/crm/whatsapp/templates error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to save template' },
      { status: 500 }
    );
  }
}
