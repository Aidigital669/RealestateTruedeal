import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest, logCrmActivity } from '@/lib/crm-api-auth';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!isAuthorizedCrmRequest(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();
    const { id } = await params;
    const contactId = Number(id);
    if (!Number.isFinite(contactId)) {
      return NextResponse.json({ success: false, error: 'Invalid contact ID' }, { status: 400 });
    }

    const contact = await queryOne<any>(`SELECT * FROM whatsapp_contacts WHERE id = $1;`, [contactId]);
    if (!contact) {
      return NextResponse.json({ success: false, error: 'Contact not found' }, { status: 404 });
    }

    const phoneDigits = String(contact.whatsapp_number || '').replace(/\D/g, '').slice(-10);

    const [tags, consents, lead, messages, campaigns, followups, visits] = await Promise.all([
      query(`SELECT tag FROM whatsapp_contact_tags WHERE contact_id = $1 ORDER BY tag ASC;`, [contactId]),
      query(`SELECT * FROM whatsapp_contact_consents WHERE contact_id = $1 ORDER BY created_at DESC;`, [contactId]),
      contact.lead_id
        ? queryOne(`SELECT * FROM crm_leads WHERE id = $1;`, [contact.lead_id])
        : queryOne(
            `SELECT * FROM crm_leads WHERE regexp_replace(phone, '[^0-9]', '', 'g') LIKE '%' || $1 ORDER BY id DESC LIMIT 1;`,
            [phoneDigits]
          ),
      query(
        `SELECT * FROM whatsapp_messages
         WHERE regexp_replace(phone, '[^0-9]', '', 'g') LIKE '%' || $1
         ORDER BY created_at DESC LIMIT 100;`,
        [phoneDigits]
      ),
      query(
        `SELECT r.*, c.name AS campaign_name, c.code AS campaign_code, c.campaign_type
         FROM whatsapp_campaign_recipients r
         JOIN whatsapp_campaigns c ON r.campaign_id = c.id
         WHERE regexp_replace(r.whatsapp_number, '[^0-9]', '', 'g') LIKE '%' || $1
         ORDER BY r.created_at DESC;`,
        [phoneDigits]
      ),
      query(
        `SELECT * FROM crm_followups
         WHERE lead_id = $1 OR regexp_replace(COALESCE(customer_phone, ''), '[^0-9]', '', 'g') LIKE '%' || $2
         ORDER BY due_date DESC;`,
        [contact.lead_id || -1, phoneDigits]
      ),
      query(
        `SELECT * FROM crm_site_visits
         WHERE regexp_replace(lead_phone, '[^0-9]', '', 'g') LIKE '%' || $1
         ORDER BY created_at DESC;`,
        [phoneDigits]
      )
    ]);

    return NextResponse.json({
      success: true,
      contact: { ...contact, tags: tags.map((t: any) => t.tag) },
      lead,
      consents,
      messages,
      campaigns,
      followups,
      visits
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to load contact detail' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();
    const { id } = await params;
    const contactId = Number(id);

    const existing = await queryOne<any>(`SELECT * FROM whatsapp_contacts WHERE id = $1;`, [contactId]);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Contact not found' }, { status: 404 });
    }

    // Explicit auditable consent update (never silent)
    if (body.marketingConsent !== undefined || body.optedOut !== undefined) {
      const nextConsent = body.optedOut ? false : Boolean(body.marketingConsent ?? existing.marketing_consent);
      const nextOptOut = Boolean(body.optedOut ?? (body.marketingConsent === false ? existing.opted_out : false));
      const normDigits = String(existing.whatsapp_number || '').replace(/\D/g, '');

      await query(
        `UPDATE whatsapp_contacts
         SET marketing_consent = $1, opted_out = $2, consent_source = COALESCE($3, consent_source), consent_date = NOW(), updated_at = NOW()
         WHERE id = $4;`,
        [nextConsent, nextOptOut, body.consentSource || 'Explicit CRM Update', contactId]
      );

      await query(
        `INSERT INTO whatsapp_contact_consents (
          contact_id, whatsapp_number, consent_type, consent_given, opted_out, consent_source, evidence, recorded_by
        )
        VALUES ($1, $2, 'marketing', $3, $4, $5, $6, $7);`,
        [
          contactId,
          existing.whatsapp_number,
          nextConsent,
          nextOptOut,
          body.consentSource || 'Explicit CRM Consent Update',
          JSON.stringify({ reason: body.consentReason || 'Manual update in Contact Detail' }),
          body.actor || 'CRM Admin'
        ]
      );

      await query(
        `INSERT INTO whatsapp_contact_preferences (lead_id, phone, marketing_opt_in, opted_out, consent_source, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (phone) DO UPDATE SET
           marketing_opt_in = EXCLUDED.marketing_opt_in,
           opted_out = EXCLUDED.opted_out,
           consent_source = EXCLUDED.consent_source,
           updated_at = NOW();`,
        [existing.lead_id || null, normDigits, nextConsent, nextOptOut, body.consentSource || 'Explicit CRM Update']
      );
    }

    const updated = await queryOne<any>(
      `UPDATE whatsapp_contacts
       SET full_name = COALESCE($1, full_name),
           city = COALESCE($2, city),
           locality = COALESCE($3, locality),
           property_type = COALESCE($4, property_type),
           lead_status = COALESCE($5, lead_status),
           assigned_employee = COALESCE($6, assigned_employee),
           notes = COALESCE($7, notes),
           updated_at = NOW()
       WHERE id = $8
       RETURNING *;`,
      [
        body.fullName || null,
        body.city || null,
        body.locality || null,
        body.propertyType || null,
        body.leadStatus || null,
        body.assignedEmployee || null,
        body.notes || null,
        contactId
      ]
    );

    await logCrmActivity({
      entityType: 'contact',
      entityId: contactId,
      leadId: existing.lead_id || null,
      action: 'contact_updated',
      actor: body.actor || 'CRM Admin',
      details: body
    });

    return NextResponse.json({ success: true, contact: updated });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to update contact' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!isAuthorizedCrmRequest(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();
    const { id } = await params;
    await query(`DELETE FROM whatsapp_contacts WHERE id = $1;`, [Number(id)]);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to delete contact' }, { status: 500 });
  }
}
