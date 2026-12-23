import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest, logCrmActivity } from '@/lib/crm-api-auth';

function extractVariables(bodyText: string): string[] {
  return Array.from(new Set(bodyText.match(/\{\{\d+\}\}/g) || [])).sort((a, b) => {
    const na = Number(a.replace(/\D/g, ''));
    const nb = Number(b.replace(/\D/g, ''));
    return na - nb;
  });
}

function buildSampleValues(vars: string[]): string[] {
  const defaults = [
    'Rajesh Kulkarni',
    'Baner, Pune',
    'Skyline Residences',
    '3 BHK • ₹1.45 Cr',
    'https://realestate.truedeal.in',
    'TrueDeal Advisor'
  ];
  return vars.map((_, idx) => defaults[idx] || `Sample ${idx + 1}`);
}

async function uploadMediaHandleToMeta(
  mediaUrlOrPath: string,
  headerType: string,
  accessToken: string,
  apiVersion: string
): Promise<string | null> {
  try {
    // 1. Resolve Meta App ID from the access token
    const appRes = await fetch(
      `https://graph.facebook.com/${encodeURIComponent(apiVersion)}/app?access_token=${encodeURIComponent(accessToken)}`
    );
    const appJson = await appRes.json().catch(() => ({}));
    const appId = appJson?.id || process.env.META_APP_ID;
    if (!appId) return null;

    // 2. Fetch media bytes (from local /uploads if relative, or HTTPS URL)
    const targetUrl = mediaUrlOrPath.startsWith('/')
      ? `https://realestate.truedeal.in${mediaUrlOrPath}`
      : mediaUrlOrPath;
    const fileRes = await fetch(targetUrl);
    if (!fileRes.ok) return null;
    const arrayBuf = await fileRes.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    const contentType =
      fileRes.headers.get('content-type') ||
      (headerType === 'VIDEO' ? 'video/mp4' : headerType === 'DOCUMENT' ? 'application/pdf' : 'image/jpeg');
    const fileName = `template_header_${Date.now()}.${
      contentType.includes('mp4') ? 'mp4' : contentType.includes('pdf') ? 'pdf' : contentType.includes('png') ? 'png' : 'jpg'
    }`;

    // 3. Create Meta Resumable Upload session
    const sessionRes = await fetch(
      `https://graph.facebook.com/${encodeURIComponent(apiVersion)}/${encodeURIComponent(appId)}/uploads?file_name=${encodeURIComponent(fileName)}&file_length=${buffer.length}&file_type=${encodeURIComponent(contentType)}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` }
      }
    );
    const sessionJson = await sessionRes.json().catch(() => ({}));
    if (!sessionJson?.id) return null;

    // 4. Upload binary bytes to session
    const uploadRes = await fetch(
      `https://graph.facebook.com/${encodeURIComponent(apiVersion)}/${sessionJson.id}`,
      {
        method: 'POST',
        headers: {
          Authorization: `OAuth ${accessToken}`,
          file_offset: '0',
          'Content-Type': 'application/octet-stream'
        },
        body: buffer
      }
    );
    const uploadJson = await uploadRes.json().catch(() => ({}));
    return uploadJson?.h ? String(uploadJson.h) : null;
  } catch (err) {
    console.warn('uploadMediaHandleToMeta failed:', err);
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const rawName = String(body.name || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const category = String(body.category || 'MARKETING').toUpperCase();
    const language = String(body.language || 'en_US').trim();
    const headerType = String(body.headerType || 'NONE').toUpperCase();
    const headerText = (body.headerText || body.headerMediaUrl) ? String(body.headerText || body.headerMediaUrl).trim() : null;
    const bodyText = String(body.bodyText || '').trim();
    const footerText = body.footerText ? String(body.footerText).trim().slice(0, 60) : null;
    const buttons: any[] = Array.isArray(body.buttons) ? body.buttons : [];
    const submitToMeta = Boolean(body.submitToMeta);

    if (!rawName || !bodyText) {
      return NextResponse.json({ success: false, error: 'Template name and bodyText are required.' }, { status: 400 });
    }
    if (!['MARKETING', 'UTILITY', 'AUTHENTICATION'].includes(category)) {
      return NextResponse.json({ success: false, error: 'Invalid Meta template category.' }, { status: 400 });
    }

    const accessToken = (process.env.META_ACCESS_TOKEN || process.env.WHATSAPP_API_TOKEN || '').trim();
    const wabaId = (process.env.META_WABA_ID || process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '').trim();
    const apiVersion = (process.env.META_API_VERSION || 'v20.0').trim();

    if (submitToMeta && (!accessToken || !wabaId)) {
      return NextResponse.json(
        {
          success: false,
          error: 'META_ACCESS_TOKEN and META_WABA_ID are not configured on the server. Save as Draft instead.'
        },
        { status: 400 }
      );
    }

    const components: any[] = [];
    if (headerType === 'TEXT' && headerText) {
      const headerComp: any = { type: 'HEADER', format: 'TEXT', text: headerText.slice(0, 60) };
      const headerVars = extractVariables(headerText);
      if (headerVars.length > 0) {
        headerComp.example = { header_text: buildSampleValues(headerVars) };
      }
      components.push(headerComp);
    } else if (['IMAGE', 'VIDEO', 'DOCUMENT'].includes(headerType)) {
      const mediaHeader: any = { type: 'HEADER', format: headerType };
      let handle = body.headerHandle ? String(body.headerHandle).trim() : null;
      if (submitToMeta && !handle && headerText) {
        handle = await uploadMediaHandleToMeta(headerText, headerType, accessToken, apiVersion);
      }
      if (submitToMeta && !handle) {
        return NextResponse.json(
          {
            success: false,
            error: `Meta requires an uploaded ${headerType.toLowerCase()} sample for ${headerType} headers. Please upload a file or valid public HTTPS media URL.`
          },
          { status: 400 }
        );
      }
      if (handle) {
        mediaHeader.example = { header_handle: [handle] };
      }
      components.push(mediaHeader);
    }

    const vars = extractVariables(bodyText);
    const bodyComp: any = { type: 'BODY', text: bodyText };
    if (vars.length > 0) {
      const userSamples = Array.isArray(body.bodyExamples) && body.bodyExamples.length === vars.length
        ? body.bodyExamples.map((v: any) => String(v || 'Sample'))
        : buildSampleValues(vars);
      bodyComp.example = { body_text: [userSamples] };
    }
    components.push(bodyComp);

    if (footerText) {
      components.push({ type: 'FOOTER', text: footerText });
    }
    if (buttons.length > 0) {
      const formattedButtons = buttons
        .slice(0, 10)
        .map((b: any) => {
          if (typeof b === 'string') return { type: 'QUICK_REPLY', text: b.slice(0, 25) };
          const bType = String(b.type || 'QUICK_REPLY').toUpperCase();
          if (bType === 'URL') {
            const url = String(b.url || 'https://realestate.truedeal.in').trim();
            const btn: any = { type: 'URL', text: String(b.text || 'Visit Website').slice(0, 25), url };
            if (/\{\{\d+\}\}/.test(url)) {
              btn.example = [url.replace(/\{\{\d+\}\}/g, 'sample')];
            }
            return btn;
          }
          if (bType === 'PHONE_NUMBER') {
            return {
              type: 'PHONE_NUMBER',
              text: String(b.text || 'Call Us').slice(0, 25),
              phone_number: String(b.phone_number || '+919373020701').trim()
            };
          }
          if (bType === 'COPY_CODE') {
            return {
              type: 'COPY_CODE',
              example: String(b.code || b.text || 'TRUEDEAL2026').slice(0, 15)
            };
          }
          return { type: 'QUICK_REPLY', text: String(b.text || 'Reply').slice(0, 25) };
        });
      components.push({
        type: 'BUTTONS',
        buttons: formattedButtons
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

    let providerTemplateId = `draft_${rawName}_${language}_${Date.now()}`;
    let metaStatus = 'DRAFT';

    if (submitToMeta) {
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
        const detailedError =
          metaJson?.error?.error_user_msg ||
          metaJson?.error?.error_user_title ||
          metaJson?.error?.message ||
          `Meta template submission failed (HTTP ${metaRes.status})`;
        return NextResponse.json(
          {
            success: false,
            error: detailedError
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
