import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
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

    const rawName = String(body.name || '').trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    const category = String(body.category || 'MARKETING').toUpperCase();
    const language = String(body.language || 'en').trim();
    const headerType = String(body.headerType || 'NONE').toUpperCase();
    const headerText = (body.headerText || body.headerMediaUrl) ? String(body.headerText || body.headerMediaUrl).trim() : null;
    const bodyText = String(body.bodyText || '').trim();
    const footerText = body.footerText ? String(body.footerText).trim() : null;
    const buttons: any[] = Array.isArray(body.buttons) ? body.buttons : [];
    const submitToMeta = Boolean(body.submitToMeta);

    if (!rawName || !bodyText) {
      return NextResponse.json({ success: false, error: 'Template name and bodyText are required.' }, { status: 400 });
    }
    if (!['MARKETING', 'UTILITY', 'AUTHENTICATION'].includes(category)) {
      return NextResponse.json({ success: false, error: 'Invalid Meta template category.' }, { status: 400 });
    }

    const components: any[] = [];
    if (headerType === 'TEXT' && headerText) {
      components.push({ type: 'HEADER', format: 'TEXT', text: headerText });
    } else if (['IMAGE', 'VIDEO', 'DOCUMENT'].includes(headerType)) {
      const mediaHeader: any = { type: 'HEADER', format: headerType };
      if (body.headerHandle) {
        mediaHeader.example = { header_handle: [String(body.headerHandle).trim()] };
      }
      components.push(mediaHeader);
    }
    components.push({ type: 'BODY', text: bodyText });
    if (footerText) {
      components.push({ type: 'FOOTER', text: footerText });
    }
    if (buttons.length > 0) {
      components.push({
        type: 'BUTTONS',
        buttons: buttons.slice(0, 3).map((b: any) =>
          typeof b === 'string' ? { type: 'QUICK_REPLY', text: b.slice(0, 25) } : b
        )
      });
    }
    if (Array.isArray(body.carouselCards) && body.carouselCards.length > 0) {
      components.push({
        type: 'CAROUSEL',
        cards: body.carouselCards.slice(0, 10).map((card: any) => ({
          components: [
            { type: 'HEADER', format: String(card.mediaType || 'IMAGE').toUpperCase() },
            { type: 'BODY', text: String(card.bodyText || '').trim() },
            ...(Array.isArray(card.buttons) && card.buttons.length > 0
              ? [{ type: 'BUTTONS', buttons: card.buttons.slice(0, 2) }]
              : [])
          ]
        }))
      });
    }

    const vars = extractVariables(bodyText);
    let providerTemplateId = `draft_${rawName}_${language}_${Date.now()}`;
    let metaStatus = 'DRAFT';

    if (submitToMeta) {
      const accessToken = (process.env.META_ACCESS_TOKEN || process.env.WHATSAPP_API_TOKEN || '').trim();
      const wabaId = (process.env.META_WABA_ID || process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '').trim();
      const apiVersion = (process.env.META_API_VERSION || 'v20.0').trim();

      if (!accessToken || !wabaId) {
        return NextResponse.json(
          {
            success: false,
            error: 'META_ACCESS_TOKEN and META_WABA_ID are not configured on the server. Save as Draft instead.'
          },
          { status: 400 }
        );
      }

      const metaRes = await fetch(
        `https://graph.facebook.com/${encodeURIComponent(apiVersion)}/${encodeURIComponent(wabaId)}/message_templates`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            name: rawName,
            category,
            language,
            components
          })
        }
      );

      const metaJson = await metaRes.json().catch(() => ({}));
      if (!metaRes.ok || !metaJson?.id) {
        return NextResponse.json(
          {
            success: false,
            error: metaJson?.error?.message || `Meta template submission failed (HTTP ${metaRes.status})`
          },
          { status: metaRes.status || 400 }
        );
      }

      providerTemplateId = String(metaJson.id);
      metaStatus = String(metaJson.status || 'PENDING').toUpperCase();
    }

    const saved = await queryOne<any>(
      `INSERT INTO whatsapp_templates (
        provider_template_id, name, category, language, status,
        header_type, header_text, body_text, footer_text, buttons,
        variables, components, provider, is_draft, last_synced_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'meta_cloud', $13, NOW(), NOW())
      ON CONFLICT (provider_template_id) DO UPDATE SET
        status = EXCLUDED.status,
        body_text = EXCLUDED.body_text,
        components = EXCLUDED.components,
        is_draft = EXCLUDED.is_draft,
        updated_at = NOW()
      RETURNING *;`,
      [
        providerTemplateId,
        rawName,
        category,
        language,
        metaStatus,
        headerType,
        headerText,
        bodyText,
        footerText,
        JSON.stringify(buttons),
        JSON.stringify(vars),
        JSON.stringify(components),
        !submitToMeta
      ]
    );

    await logCrmActivity({
      entityType: 'whatsapp_template',
      entityId: saved.id,
      action: submitToMeta ? 'meta_template_submitted' : 'template_draft_saved',
      details: { name: rawName, status: metaStatus, providerTemplateId }
    });

    return NextResponse.json({ success: true, template: saved }, { status: 201 });
  } catch (error: any) {
    console.error('POST /api/crm/whatsapp/templates/create error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Failed to create template' }, { status: 500 });
  }
}
