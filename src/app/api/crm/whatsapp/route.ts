import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { normalizePhoneNumber } from '@/lib/crm-api-auth';

export const dynamic = 'force-dynamic';

function getN8nConfig() {
  const baseUrl = (
    process.env.WHATSAPP_CRM_API_URL ||
    process.env.N8N_CRM_BASE_URL ||
    'https://n8n.truedeal.in/webhook'
  ).replace(/\/+$/, '');
  const apiKey = (
    process.env.WHATSAPP_CRM_API_KEY ||
    process.env.N8N_CRM_API_KEY ||
    process.env.N8N_WHATSAPP_CRM_API_KEY ||
    ''
  ).trim();
  return { baseUrl, apiKey };
}

function normalizeArray(payload: any, keys: string[]): any[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  for (const k of keys) {
    if (Array.isArray(payload[k])) return payload[k];
  }
  if (Array.isArray(payload.data)) return payload.data;
  if (Array.isArray(payload.items)) return payload.items;
  return [];
}

async function fetchN8nResource(baseUrl: string, apiKey: string, path: string) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'GET',
    headers: {
      'X-API-Key': apiKey,
      Accept: 'application/json'
    },
    cache: 'no-store'
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(json?.error || json?.message || `WF-13 ${path} returned HTTP ${res.status}`);
  }
  return json;
}

export async function GET(req: NextRequest) {
  try {
    const { baseUrl, apiKey } = getN8nConfig();
    if (!apiKey) {
      return NextResponse.json({
        success: false,
        needsApiKey: true,
        baseUrl,
        error: 'N8N_CRM_API_KEY (tdcrm_...) is not configured in .env.local on this server.'
      });
    }

    const resource = new URL(req.url).searchParams.get('resource') || 'all';

    if (resource === 'leads') {
      const data = await fetchN8nResource(baseUrl, apiKey, '/crm/leads');
      return NextResponse.json({ success: true, leads: normalizeArray(data, ['leads']) });
    }
    if (resource === 'enquiries') {
      const data = await fetchN8nResource(baseUrl, apiKey, '/crm/enquiries');
      return NextResponse.json({ success: true, enquiries: normalizeArray(data, ['enquiries']) });
    }
    if (resource === 'visits') {
      const data = await fetchN8nResource(baseUrl, apiKey, '/crm/visits');
      return NextResponse.json({ success: true, visits: normalizeArray(data, ['visits']) });
    }
    if (resource === 'messages') {
      const data = await fetchN8nResource(baseUrl, apiKey, '/crm/messages');
      return NextResponse.json({ success: true, messages: normalizeArray(data, ['messages']) });
    }

    const [leadsRaw, enquiriesRaw, visitsRaw, messagesRaw, crmLeads, employees, localMessages] = await Promise.all([
      fetchN8nResource(baseUrl, apiKey, '/crm/leads?limit=200'),
      fetchN8nResource(baseUrl, apiKey, '/crm/enquiries?limit=200'),
      fetchN8nResource(baseUrl, apiKey, '/crm/visits?limit=200'),
      fetchN8nResource(baseUrl, apiKey, '/crm/messages?limit=200'),
      query(`SELECT id, code, name, phone, location, property_interest, bhk, budget, status, stage, source, assigned_to, notes, dna, updated_at FROM crm_leads ORDER BY updated_at DESC LIMIT 500;`).catch(() => []),
      query(`SELECT id, name, email, phone, role, status FROM crm_employees ORDER BY id ASC;`).catch(() => []),
      ensureCrmCampaignSchema().then(() => query(`SELECT * FROM whatsapp_messages ORDER BY created_at DESC LIMIT 200;`)).catch(() => [])
    ]);

    return NextResponse.json({
      success: true,
      baseUrl,
      leads: normalizeArray(leadsRaw, ['leads']),
      enquiries: normalizeArray(enquiriesRaw, ['enquiries']),
      visits: normalizeArray(visitsRaw, ['visits']),
      messages: normalizeArray(messagesRaw, ['messages']),
      crmLeads,
      employees,
      localMessages
    });
  } catch (error: any) {
    console.error('GET /api/crm/whatsapp error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch WhatsApp CRM data from WF-13' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { baseUrl, apiKey } = getN8nConfig();
    if (!apiKey) {
      return NextResponse.json(
        {
          success: false,
          needsApiKey: true,
          error: 'N8N_CRM_API_KEY (tdcrm_...) is not configured in .env.local.'
        },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const phone = String(body.phone || body.to || body.wa_id || '').trim();
    const message = String(body.message || body.text || '').trim();

    if (!phone || !message) {
      return NextResponse.json(
        { success: false, error: 'Phone number and message are required.' },
        { status: 400 }
      );
    }

    const res = await fetch(`${baseUrl}/crm/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiKey
      },
      body: JSON.stringify({
        phone,
        to: phone,
        message,
        text: message,
        leadId: body.leadId || undefined,
        name: body.name || undefined
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { success: false, error: data?.error || data?.message || `WF-13 /crm/send returned ${res.status}` },
        { status: res.status }
      );
    }

    // Persist outbound reply in local whatsapp_messages for two-way Shared Inbox sync
    try {
      await ensureCrmCampaignSchema();
      const norm = normalizePhoneNumber(phone);
      const pMsgId = data?.messageId || data?.wa_message_id || `out_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await query(
        `INSERT INTO whatsapp_messages (phone, direction, message_type, body, provider_message_id, status, is_read)
         VALUES ($1, 'outbound', 'text', $2, $3, 'sent', TRUE)
         ON CONFLICT (provider_message_id) DO NOTHING;`,
        [norm, message, pMsgId]
      );
    } catch {}

    return NextResponse.json({ success: true, result: data });
  } catch (error: any) {
    console.error('POST /api/crm/whatsapp error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to send WhatsApp message via WF-13' },
      { status: 500 }
    );
  }
}
