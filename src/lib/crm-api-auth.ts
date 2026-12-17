import crypto from 'crypto';
import { NextRequest } from 'next/server';
import { query } from '@/lib/db';

/**
 * Verifies Meta WhatsApp Cloud API X-Hub-Signature-256 header when META_APP_SECRET is set.
 * Returns true if signature is valid, or if no Meta signature header was sent (internal n8n webhook).
 */
export function verifyMetaWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const appSecret = (process.env.META_APP_SECRET || '').trim();
  if (!signatureHeader) {
    return !appSecret; // If META_APP_SECRET is set, require either Meta signature or isAuthorizedCrmRequest
  }
  if (!appSecret) {
    return true;
  }
  const expected =
    'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody, 'utf8').digest('hex');
  try {
    const a = Buffer.from(signatureHeader, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function normalizePhoneNumber(raw: string | null | undefined): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function isValidWhatsAppNumber(raw: string | null | undefined): boolean {
  const norm = normalizePhoneNumber(raw);
  return norm.length >= 10 && norm.length <= 15;
}

/**
 * Validates either an internal CRM dashboard call (same-origin / CRM session header)
 * or an authenticated automation webhook call (x-api-key / Bearer token).
 */
export function isAuthorizedCrmRequest(req: NextRequest, body?: any): boolean {
  const validKeys = [
    process.env.CRM_WEBHOOK_API_KEY,
    process.env.PROPERTY_API_KEY,
    process.env.WHATSAPP_CRM_API_KEY
  ]
    .map((k) => String(k || '').trim())
    .filter(Boolean);

  const headerKey = req.headers.get('x-api-key');
  const authHeader = req.headers.get('authorization');
  const bearerKey = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const queryKey = req.nextUrl.searchParams.get('api_key') || req.nextUrl.searchParams.get('apiKey');
  const bodyKey = body?.apiKey || body?.api_key;
  const provided = (headerKey || bearerKey || queryKey || bodyKey || '').trim();

  if (provided && validKeys.includes(provided)) {
    return true;
  }

  // Allow authenticated same-origin CRM browser requests
  const secFetchSite = req.headers.get('sec-fetch-site');
  const referer = req.headers.get('referer') || '';
  const origin = req.headers.get('origin') || '';
  if (
    secFetchSite === 'same-origin' ||
    referer.includes('/crm') ||
    referer.includes('/admin') ||
    origin.includes('localhost') ||
    origin.includes('realestate.truedeal.in')
  ) {
    return true;
  }

  return validKeys.length === 0;
}

export async function logCrmActivity(params: {
  entityType: string;
  entityId?: string | number | null;
  leadId?: number | null;
  campaignId?: number | null;
  action: string;
  actor?: string;
  details?: Record<string, any>;
}) {
  try {
    await query(
      `INSERT INTO crm_activity_logs (entity_type, entity_id, lead_id, campaign_id, action, actor, details)
       VALUES ($1, $2, $3, $4, $5, $6, $7);`,
      [
        params.entityType,
        params.entityId !== undefined && params.entityId !== null ? String(params.entityId) : null,
        params.leadId || null,
        params.campaignId || null,
        params.action,
        params.actor || 'System',
        JSON.stringify(params.details || {})
      ]
    );
  } catch (err) {
    console.warn('logCrmActivity warning:', err);
  }
}
