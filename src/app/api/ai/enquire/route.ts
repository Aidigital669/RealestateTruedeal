import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { normalizePhoneNumber } from '@/lib/crm-api-auth';
import { upsertWhatsAppContact } from '@/lib/whatsapp-contacts';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const name = String(body.name || '').trim();
    const rawPhone = String(body.phone || '').trim();
    const email = body.email ? String(body.email).trim() : null;
    const consent = Boolean(body.consent);
    const requestType = body.requestType === 'site_visit' ? 'Site Visit' : 'Enquiry';
    const propertyId = body.propertyId ? Number(body.propertyId) : null;
    const propertyTitle = body.propertyTitle ? String(body.propertyTitle).trim() : null;
    const requirements = body.requirements || {};

    if (!name || !rawPhone) {
      return NextResponse.json({ success: false, error: 'Name and phone number are required.' }, { status: 400 });
    }
    if (!consent) {
      return NextResponse.json({ success: false, error: 'Please confirm consent so our team can contact you.' }, { status: 400 });
    }

    const normPhone = normalizePhoneNumber(rawPhone);
    const phone10 = normPhone.slice(-10);
    if (phone10.length < 10) {
      return NextResponse.json({ success: false, error: 'Please enter a valid 10-digit phone number.' }, { status: 400 });
    }

    const budgetText = requirements.maxBudget
      ? requirements.maxBudget >= 10_000_000
        ? `₹${(requirements.maxBudget / 10_000_000).toFixed(2)} Cr`
        : requirements.maxBudget >= 100_000
        ? `₹${(requirements.maxBudget / 100_000).toFixed(1)} Lakh`
        : `₹${Number(requirements.maxBudget).toLocaleString('en-IN')}`
      : 'On Request';

    const locText = [requirements.location, requirements.city].filter(Boolean).join(', ') || 'Pune';
    const configText = requirements.configuration || requirements.subtype || requirements.propertyType || 'Curated Space';
    const noteSummary = `AI Assistant ${requestType}${propertyTitle ? ` for ${propertyTitle}` : ''} (Property ID: ${propertyId || 'N/A'}) | Purpose: ${requirements.purpose || 'Buy'} | Budget: ${budgetText} | Location: ${locText} | Config: ${configText}`;

    // Deduplicate against existing crm_leads by normalized last-10-digits
    const existing = await queryOne<any>(
      `SELECT id, code, notes FROM crm_leads
       WHERE RIGHT(REGEXP_REPLACE(COALESCE(phone, ''), '\\D', '', 'g'), 10) = $1
       ORDER BY id DESC LIMIT 1;`,
      [phone10]
    );

    let leadId: number;
    let leadCode: string;

    if (existing) {
      leadId = existing.id;
      leadCode = existing.code;
      const mergedNotes = [existing.notes, noteSummary].filter(Boolean).join('\n');
      await query(
        `UPDATE crm_leads
         SET property_interest = COALESCE($2, property_interest),
             bhk = COALESCE($3, bhk),
             budget = COALESCE($4, budget),
             location = COALESCE($5, location),
             notes = $6,
             updated_at = NOW()
         WHERE id = $1;`,
        [leadId, propertyTitle || configText, configText, budgetText, locText, mergedNotes]
      );
    } else {
      leadCode = `AI-${Math.floor(1000 + Math.random() * 9000)}`;
      const inserted = await queryOne<any>(
        `INSERT INTO crm_leads (
          code, name, phone, email, designation, residence, is_nri,
          location, property_interest, bhk, budget, budget_raw,
          source, source_type, status, stage, temperature, assigned_to, notes,
          dna, created_at, updated_at
        )
        VALUES (
          $1, $2, $3, $4, 'AI Assistant Buyer', $5, false,
          $6, $7, $8, $9, $10,
          'AI Property Assistant', 'website', 'New', 'new', 'hot', 'Unassigned', $11,
          $12::jsonb, NOW(), NOW()
        )
        RETURNING id, code;`,
        [
          leadCode,
          name,
          normPhone,
          email,
          locText,
          locText,
          propertyTitle || configText,
          configText,
          budgetText,
          Number(requirements.maxBudget || 0),
          noteSummary,
          JSON.stringify({
            propertyId,
            requirements,
            requestType,
            consentGiven: true
          })
        ]
      );
      leadId = inserted.id;
    }

    // Sync into WebsiteEnquiry & unified WhatsApp Contacts
    await query(
      `INSERT INTO "WebsiteEnquiry" (name, email, phone, subject, message, source, status, "propertyId", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, 'AI Property Assistant', 'New', $6, NOW(), NOW());`,
      [name, email, normPhone, `AI ${requestType}: ${propertyTitle || configText}`, noteSummary, propertyId]
    ).catch(() => {});

    await upsertWhatsAppContact({
      fullName: name,
      whatsappNumber: normPhone,
      email,
      city: requirements.city || 'Pune',
      locality: requirements.location || null,
      propertyType: requirements.propertyType || null,
      propertyPurpose: requirements.purpose || 'Buy',
      budgetMax: requirements.maxBudget ? Number(requirements.maxBudget) : null,
      projectInterest: propertyTitle || configText,
      leadSource: 'AI Property Assistant',
      marketingConsent: true,
      consentSource: 'AI Chat Enquiry Form',
      leadId
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      deduplicated: Boolean(existing),
      leadId,
      leadCode
    });
  } catch (err: any) {
    console.error('POST /api/ai/enquire error:', err);
    return NextResponse.json({ success: false, error: 'Failed to submit enquiry' }, { status: 500 });
  }
}
