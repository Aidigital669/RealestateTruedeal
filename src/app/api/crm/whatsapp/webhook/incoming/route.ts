import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import {
  isAuthorizedCrmRequest,
  logCrmActivity,
  normalizePhoneNumber,
  verifyMetaWebhookSignature
} from '@/lib/crm-api-auth';
import { upsertWhatsAppContact } from '@/lib/whatsapp-contacts';

export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get('hub.mode');
  const token = req.nextUrl.searchParams.get('hub.verify_token');
  const challenge = req.nextUrl.searchParams.get('hub.challenge');
  const verifyToken = (process.env.META_WEBHOOK_VERIFY_TOKEN || process.env.CRM_WEBHOOK_API_KEY || '').trim();
  if (mode === 'subscribe' && token && verifyToken && token === verifyToken) {
    return new NextResponse(challenge || '', { status: 200 });
  }
  return NextResponse.json({ success: false, error: 'Verification failed' }, { status: 403 });
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const sigHeader = req.headers.get('x-hub-signature-256');
    const body = rawBody ? JSON.parse(rawBody) : {};
    const sigValid = sigHeader ? verifyMetaWebhookSignature(rawBody, sigHeader) : false;
    if (!sigValid && !isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const phoneRaw = String(body.phone || body.from || body.wa_id || '').trim();
    const normPhone = normalizePhoneNumber(phoneRaw);
    const messageBody = String(body.body || body.message || body.text || '').trim();
    const providerMessageId = String(body.providerMessageId || body.wa_message_id || `in_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`).trim();
    const eventId = String(body.eventId || body.event_id || `incoming:${providerMessageId}`).trim();

    if (!normPhone || !messageBody) {
      return NextResponse.json({ success: false, error: 'phone and message body are required' }, { status: 400 });
    }

    const dupCheck = await queryOne<any>(
      `INSERT INTO whatsapp_message_events (event_id, provider_message_id, event_type, status, payload)
       VALUES ($1, $2, 'incoming_message', 'received', $3)
       ON CONFLICT (event_id) DO NOTHING
       RETURNING id;`,
      [eventId, providerMessageId, JSON.stringify(body)]
    );
    if (!dupCheck) {
      return NextResponse.json({ success: true, duplicate: true });
    }

    // Match lead in crm_leads
    const lead = await queryOne<any>(
      `SELECT id, name, phone, stage, assigned_to FROM crm_leads
       WHERE regexp_replace(phone, '[^0-9]', '', 'g') LIKE '%' || RIGHT($1, 10)
       ORDER BY id DESC LIMIT 1;`,
      [normPhone]
    );

    // Compliance: STOP / UNSUBSCRIBE opt-out handling
    const isOptOut = /^(stop|unsubscribe|opt\s*out|cancel|quit|dnd)\b/i.test(messageBody);

    // Sync/upsert contact into central whatsapp_contacts (WF-13)
    // New inbound WhatsApp contacts are consented unless they are sending STOP or already opted out
    const contactName = String(body.name || body.profileName || body.pushName || lead?.name || 'WhatsApp Contact').trim();
    await upsertWhatsAppContact({
      fullName: contactName,
      whatsappNumber: phoneRaw,
      leadSource: 'WhatsApp',
      leadId: lead?.id || null,
      assignedEmployee: lead?.assigned_to || 'Unassigned',
      marketingConsent: !isOptOut,
      consentSource: isOptOut ? 'WhatsApp STOP' : 'WhatsApp Inbound Enquiry',
      actor: 'WF-13'
    }).catch((err) => console.warn('WF-13 contact upsert warning:', err));

    // Match recent campaign recipient for reply attribution
    const recentRec = await queryOne<any>(
      `SELECT id, campaign_id, replied FROM whatsapp_campaign_recipients
       WHERE regexp_replace(whatsapp_number, '[^0-9]', '', 'g') LIKE '%' || RIGHT($1, 10)
       ORDER BY created_at DESC LIMIT 1;`,
      [normPhone]
    );

    if (isOptOut) {
      await query(
        `UPDATE whatsapp_contacts
         SET marketing_consent = FALSE, opted_out = TRUE, is_suppressed = TRUE, updated_at = NOW()
         WHERE whatsapp_number = $1 OR regexp_replace(whatsapp_number, '[^0-9]', '', 'g') = $2;`,
        [`+${normPhone}`, normPhone]
      );
      await query(
        `INSERT INTO whatsapp_contact_preferences (lead_id, phone, marketing_opt_in, opted_out, opt_out_reason, updated_at)
         VALUES ($1, $2, FALSE, TRUE, $3, NOW())
         ON CONFLICT (phone) DO UPDATE SET
           marketing_opt_in = FALSE,
           opted_out = TRUE,
           opt_out_reason = EXCLUDED.opt_out_reason,
           updated_at = NOW();`,
        [lead?.id || null, normPhone, `Customer replied: ${messageBody.slice(0, 80)}`]
      );
      await query(
        `INSERT INTO whatsapp_suppression_list (phone, reason, source)
         VALUES ($1, 'Customer STOP/UNSUBSCRIBE reply', 'whatsapp_incoming')
         ON CONFLICT (phone) DO NOTHING;`,
        [normPhone]
      );
      await logCrmActivity({
        entityType: 'compliance',
        entityId: normPhone,
        leadId: lead?.id || null,
        action: 'customer_opted_out',
        details: { phone: normPhone, messageBody }
      });
    }

    // Attribute campaign reply
    if (recentRec?.campaign_id && !recentRec.replied) {
      await query(
        `UPDATE whatsapp_campaign_recipients SET replied = TRUE, replied_at = NOW(), updated_at = NOW() WHERE id = $1;`,
        [recentRec.id]
      );
      await query(
        `UPDATE whatsapp_campaigns SET replied_count = replied_count + 1, updated_at = NOW() WHERE id = $1;`,
        [recentRec.campaign_id]
      );
    }

    const savedMsg = await queryOne<any>(
      `INSERT INTO whatsapp_messages (
        lead_id, campaign_id, phone, direction, message_type, body,
        provider_message_id, status, is_read, is_resolved, metadata
      )
      VALUES ($1, $2, $3, 'inbound', $4, $5, $6, 'received', FALSE, FALSE, $7)
      ON CONFLICT (provider_message_id) DO NOTHING
      RETURNING *;`,
      [
        lead?.id || null,
        recentRec?.campaign_id || null,
        normPhone,
        body.type || 'text',
        messageBody,
        providerMessageId,
        JSON.stringify(body)
      ]
    );

    if (lead?.id) {
      await query(
        `UPDATE crm_leads SET updated_at = NOW() WHERE id = $1;`,
        [lead.id]
      );
    }

    return NextResponse.json({
      success: true,
      optedOut: isOptOut,
      leadId: lead?.id || null,
      campaignId: recentRec?.campaign_id || null,
      message: savedMsg
    }, { status: 201 });
  } catch (error: any) {
    console.error('POST /api/crm/whatsapp/webhook/incoming error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Incoming webhook failed' }, { status: 500 });
  }
}
