import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { logCrmActivity } from '@/lib/crm-api-auth';

/**
 * Normalizes a phone number into E.164 format (+91XXXXXXXXXX for 10-digit Indian numbers).
 */
export function toE164Phone(raw: string | null | undefined): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const digits = s.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`;
  }
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return `+${digits}`;
  }
  return '';
}

export function isValidE164Phone(raw: string | null | undefined): boolean {
  const e164 = toE164Phone(raw);
  return /^\+[1-9]\d{9,14}$/.test(e164);
}

export interface UpsertContactInput {
  fullName?: string | null;
  whatsappNumber: string;
  email?: string | null;
  city?: string | null;
  locality?: string | null;
  propertyType?: string | null;
  propertyPurpose?: string | null;
  transactionType?: string | null;
  budgetMin?: number | string | null;
  budgetMax?: number | string | null;
  projectInterest?: string | null;
  leadSource?: string | null;
  leadStatus?: string | null;
  assignedEmployee?: string | null;
  notes?: string | null;
  tags?: string[] | string | null;
  marketingConsent?: boolean;
  consentSource?: string | null;
  consentDate?: string | null;
  leadId?: number | null;
  actor?: string;
  isImport?: boolean;
  explicitConsentUpdate?: boolean;
}

function parseOptionalNumeric(val: any): number | null {
  if (val === null || val === undefined || String(val).trim() === '') return null;
  const cleaned = String(val).replace(/[^0-9.]/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export async function upsertWhatsAppContact(input: UpsertContactInput): Promise<{
  action: 'inserted' | 'updated';
  contact: any;
}> {
  await ensureCrmCampaignSchema();

  const e164 = toE164Phone(input.whatsappNumber);
  if (!isValidE164Phone(e164)) {
    throw new Error(`Invalid WhatsApp phone number: "${input.whatsappNumber}"`);
  }

  const cleanTags = Array.isArray(input.tags)
    ? input.tags.map((t) => String(t).trim()).filter(Boolean)
    : typeof input.tags === 'string'
      ? input.tags.split(/[,|]/).map((t) => t.trim()).filter(Boolean)
      : [];

  const existing = await queryOne<any>(
    `SELECT * FROM whatsapp_contacts WHERE whatsapp_number = $1 LIMIT 1;`,
    [e164]
  );

  // Link or match existing CRM lead by last 10 digits
  let linkedLeadId = input.leadId || existing?.lead_id || null;
  if (!linkedLeadId) {
    const matchedLead = await queryOne<any>(
      `SELECT id FROM crm_leads
       WHERE regexp_replace(phone, '[^0-9]', '', 'g') LIKE '%' || RIGHT($1, 10)
       ORDER BY id DESC LIMIT 1;`,
      [e164.replace(/\D/g, '')]
    );
    if (matchedLead?.id) linkedLeadId = matchedLead.id;
  }

  // Check suppression list & contact preferences for existing opt-outs
  const [supp, pref] = await Promise.all([
    queryOne<any>(
      `SELECT id FROM whatsapp_suppression_list WHERE regexp_replace(phone, '[^0-9]', '', 'g') = $1 LIMIT 1;`,
      [e164.replace(/\D/g, '')]
    ),
    queryOne<any>(
      `SELECT opted_out FROM whatsapp_contact_preferences WHERE regexp_replace(phone, '[^0-9]', '', 'g') = $1 LIMIT 1;`,
      [e164.replace(/\D/g, '')]
    )
  ]);

  const budgetMinNum = parseOptionalNumeric(input.budgetMin);
  const budgetMaxNum = parseOptionalNumeric(input.budgetMax);

  if (existing) {
    // Update ONLY permitted missing profile fields; preserve consent, opt-outs, lead relationships & assignment history!
    const isAlreadyOptedOut = Boolean(existing.opted_out || pref?.opted_out || supp);
    let nextMarketingConsent = Boolean(existing.marketing_consent);
    let nextConsentSource = existing.consent_source;
    let nextConsentDate = existing.consent_date;

    // Never change an existing opted-out contact to opted-in via spreadsheet import
    if (!isAlreadyOptedOut && input.explicitConsentUpdate && input.marketingConsent !== undefined) {
      nextMarketingConsent = Boolean(input.marketingConsent);
      nextConsentSource = input.consentSource || nextConsentSource || 'Explicit CRM Update';
      nextConsentDate = input.consentDate ? new Date(input.consentDate).toISOString() : new Date().toISOString();
    }

    const updated = await queryOne<any>(
      `UPDATE whatsapp_contacts
       SET lead_id = COALESCE(lead_id, $1),
           full_name = CASE WHEN COALESCE(TRIM(full_name), '') IN ('', 'WhatsApp Contact', 'Customer') AND NULLIF(TRIM($2), '') IS NOT NULL THEN TRIM($2) ELSE full_name END,
           email = COALESCE(NULLIF(TRIM(email), ''), NULLIF(TRIM($3), '')),
           city = COALESCE(NULLIF(TRIM(city), ''), NULLIF(TRIM($4), '')),
           locality = COALESCE(NULLIF(TRIM(locality), ''), NULLIF(TRIM($5), '')),
           property_type = COALESCE(NULLIF(TRIM(property_type), ''), NULLIF(TRIM($6), '')),
           property_purpose = COALESCE(NULLIF(TRIM(property_purpose), ''), NULLIF(TRIM($7), '')),
           transaction_type = COALESCE(NULLIF(TRIM(transaction_type), ''), NULLIF(TRIM($8), '')),
           budget_min = COALESCE(budget_min, $9),
           budget_max = COALESCE(budget_max, $10),
           project_interest = COALESCE(NULLIF(TRIM(project_interest), ''), NULLIF(TRIM($11), '')),
           notes = COALESCE(NULLIF(TRIM(notes), ''), NULLIF(TRIM($12), '')),
           marketing_consent = $13,
           consent_source = $14,
           consent_date = $15,
           opted_out = $16,
           is_suppressed = $17,
           updated_at = NOW()
       WHERE id = $18
       RETURNING *;`,
      [
        linkedLeadId,
        input.fullName || null,
        input.email || null,
        input.city || null,
        input.locality || null,
        input.propertyType || null,
        input.propertyPurpose || null,
        input.transactionType || null,
        budgetMinNum,
        budgetMaxNum,
        input.projectInterest || null,
        input.notes || null,
        nextMarketingConsent,
        nextConsentSource,
        nextConsentDate,
        isAlreadyOptedOut,
        Boolean(supp || existing.is_suppressed),
        existing.id
      ]
    );

    for (const tag of cleanTags) {
      await query(
        `INSERT INTO whatsapp_contact_tags (contact_id, tag) VALUES ($1, $2) ON CONFLICT (contact_id, tag) DO NOTHING;`,
        [existing.id, tag]
      );
    }

    if (input.explicitConsentUpdate && !isAlreadyOptedOut && input.marketingConsent !== undefined) {
      await query(
        `INSERT INTO whatsapp_contact_consents (
          contact_id, whatsapp_number, consent_type, consent_given, opted_out,
          consent_source, consent_date, recorded_by
        )
        VALUES ($1, $2, 'marketing', $3, FALSE, $4, COALESCE($5::timestamptz, NOW()), $6);`,
        [
          existing.id,
          e164,
          Boolean(input.marketingConsent),
          input.consentSource || 'Explicit CRM Update',
          input.consentDate || null,
          input.actor || 'CRM Admin'
        ]
      );
    }

    return { action: 'updated', contact: updated };
  }

  // Create new contact (never auto-subscribe imported numbers unless explicitly consented)
  const initialOptedOut = Boolean(pref?.opted_out || supp);
  const initialConsent = initialOptedOut ? false : Boolean(input.marketingConsent);

  const inserted = await queryOne<any>(
    `INSERT INTO whatsapp_contacts (
      lead_id, full_name, whatsapp_number, email, city, locality,
      property_type, property_purpose, transaction_type, budget_min, budget_max,
      project_interest, lead_source, lead_status, assigned_employee, notes,
      marketing_consent, consent_source, consent_date, opted_out, is_suppressed
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
    RETURNING *;`,
    [
      linkedLeadId,
      String(input.fullName || 'WhatsApp Contact').trim(),
      e164,
      input.email ? String(input.email).trim() : null,
      input.city ? String(input.city).trim() : null,
      input.locality ? String(input.locality).trim() : null,
      input.propertyType ? String(input.propertyType).trim() : null,
      input.propertyPurpose ? String(input.propertyPurpose).trim() : null,
      input.transactionType ? String(input.transactionType).trim() : null,
      budgetMinNum,
      budgetMaxNum,
      input.projectInterest ? String(input.projectInterest).trim() : null,
      input.leadSource || 'Manual Entry',
      input.leadStatus || 'New',
      input.assignedEmployee || 'Unassigned',
      input.notes ? String(input.notes).trim() : null,
      initialConsent,
      input.consentSource || (initialConsent ? 'Explicit Opt-in' : null),
      input.consentDate ? new Date(input.consentDate).toISOString() : (initialConsent ? new Date().toISOString() : null),
      initialOptedOut,
      Boolean(supp)
    ]
  );

  for (const tag of cleanTags) {
    await query(
      `INSERT INTO whatsapp_contact_tags (contact_id, tag) VALUES ($1, $2) ON CONFLICT (contact_id, tag) DO NOTHING;`,
      [inserted.id, tag]
    );
  }

  await query(
    `INSERT INTO whatsapp_contact_consents (
      contact_id, whatsapp_number, consent_type, consent_given, opted_out,
      consent_source, consent_date, recorded_by
    )
    VALUES ($1, $2, 'marketing', $3, $4, $5, COALESCE($6::timestamptz, NOW()), $7);`,
    [
      inserted.id,
      e164,
      initialConsent,
      initialOptedOut,
      input.consentSource || (input.isImport ? 'Excel Import' : 'Manual Entry'),
      input.consentDate || null,
      input.actor || 'System'
    ]
  );

  // Sync marketing preferences table for campaign eligibility checks
  await query(
    `INSERT INTO whatsapp_contact_preferences (lead_id, phone, marketing_opt_in, opted_out, consent_source)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (phone) DO NOTHING;`,
    [linkedLeadId, e164.replace(/\D/g, ''), initialConsent, initialOptedOut, input.consentSource || input.leadSource || 'Contacts']
  );

  await logCrmActivity({
    entityType: 'contact',
    entityId: inserted.id,
    leadId: linkedLeadId,
    action: 'contact_created',
    actor: input.actor || 'System',
    details: { whatsappNumber: e164, source: input.leadSource, marketingConsent: initialConsent }
  });

  return { action: 'inserted', contact: inserted };
}
