import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest } from '@/lib/crm-api-auth';
import { upsertWhatsAppContact } from '@/lib/whatsapp-contacts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    if (!isAuthorizedCrmRequest(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get('search') || '').trim();
    const city = (searchParams.get('city') || '').trim();
    const locality = (searchParams.get('locality') || '').trim();
    const propertyType = (searchParams.get('propertyType') || '').trim();
    const leadStatus = (searchParams.get('leadStatus') || '').trim();
    const leadSource = (searchParams.get('leadSource') || '').trim();
    const employee = (searchParams.get('employee') || '').trim();
    const tag = (searchParams.get('tag') || '').trim();
    const consent = (searchParams.get('consent') || '').trim();
    const format = (searchParams.get('format') || '').trim();

    const clauses: string[] = ['1=1'];
    const params: any[] = [];

    if (search) {
      params.push(`%${search}%`);
      clauses.push(`(c.full_name ILIKE $${params.length} OR c.whatsapp_number ILIKE $${params.length} OR COALESCE(c.email, '') ILIKE $${params.length} OR COALESCE(c.project_interest, '') ILIKE $${params.length})`);
    }
    if (city) {
      params.push(`%${city}%`);
      clauses.push(`COALESCE(c.city, '') ILIKE $${params.length}`);
    }
    if (locality) {
      params.push(`%${locality}%`);
      clauses.push(`COALESCE(c.locality, '') ILIKE $${params.length}`);
    }
    if (propertyType) {
      params.push(`%${propertyType}%`);
      clauses.push(`COALESCE(c.property_type, '') ILIKE $${params.length}`);
    }
    if (leadStatus) {
      params.push(`%${leadStatus}%`);
      clauses.push(`COALESCE(c.lead_status, '') ILIKE $${params.length}`);
    }
    if (leadSource) {
      params.push(`%${leadSource}%`);
      clauses.push(`COALESCE(c.lead_source, '') ILIKE $${params.length}`);
    }
    if (employee) {
      params.push(`%${employee}%`);
      clauses.push(`COALESCE(c.assigned_employee, '') ILIKE $${params.length}`);
    }
    if (consent === 'eligible') {
      clauses.push(`c.marketing_consent = TRUE AND c.opted_out = FALSE AND c.is_suppressed = FALSE`);
    } else if (consent === 'opted_out') {
      clauses.push(`c.opted_out = TRUE`);
    } else if (consent === 'no_consent') {
      clauses.push(`c.marketing_consent = FALSE`);
    }
    if (tag) {
      params.push(tag);
      clauses.push(`EXISTS (SELECT 1 FROM whatsapp_contact_tags t WHERE t.contact_id = c.id AND LOWER(t.tag) = LOWER($${params.length}))`);
    }

    const contacts = await query<any>(
      `SELECT c.*,
              COALESCE(tags.tag_list, ARRAY[]::text[]) AS tags,
              l.code AS lead_code, l.stage AS lead_stage
       FROM whatsapp_contacts c
       LEFT JOIN crm_leads l ON c.lead_id = l.id
       LEFT JOIN LATERAL (
         SELECT array_agg(tag ORDER BY tag ASC) AS tag_list
         FROM whatsapp_contact_tags
         WHERE contact_id = c.id
       ) tags ON true
       WHERE ${clauses.join(' AND ')}
       ORDER BY c.updated_at DESC, c.id DESC
       LIMIT 1000;`,
      params
    );

    if (format === 'csv') {
      const headers = [
        'Full Name', 'WhatsApp Number', 'Email', 'City', 'Locality',
        'Property Type', 'Property Purpose', 'Transaction Type', 'Budget Min', 'Budget Max',
        'Project Interest', 'Lead Source', 'Lead Status', 'Assigned Employee',
        'Marketing Consent', 'Opted Out', 'Consent Source', 'Tags', 'Notes'
      ];
      const rows = contacts.map((c: any) => [
        c.full_name, c.whatsapp_number, c.email || '', c.city || '', c.locality || '',
        c.property_type || '', c.property_purpose || '', c.transaction_type || '',
        c.budget_min || '', c.budget_max || '', c.project_interest || '',
        c.lead_source || '', c.lead_status || '', c.assigned_employee || '',
        c.marketing_consent ? 'YES' : 'NO', c.opted_out ? 'YES' : 'NO',
        c.consent_source || '', (c.tags || []).join(' | '), c.notes || ''
      ]);
      const csv = [headers, ...rows]
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
        .join('\n');

      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="truedeal-whatsapp-contacts.csv"'
        }
      });
    }

    return NextResponse.json({ success: true, count: contacts.length, contacts });
  } catch (error: any) {
    console.error('GET /api/crm/contacts error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Failed to load contacts' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const fullName = String(body.fullName || body.name || '').trim();
    const whatsappNumber = String(body.whatsappNumber || body.phone || body.whatsapp || '').trim();

    if (!fullName || !whatsappNumber) {
      return NextResponse.json(
        { success: false, error: 'Full Name and WhatsApp Number are required.' },
        { status: 400 }
      );
    }

    const result = await upsertWhatsAppContact({
      fullName,
      whatsappNumber,
      email: body.email,
      city: body.city,
      locality: body.locality,
      propertyType: body.propertyType,
      propertyPurpose: body.propertyPurpose,
      transactionType: body.transactionType,
      budgetMin: body.budgetMin,
      budgetMax: body.budgetMax,
      projectInterest: body.projectInterest,
      leadSource: body.leadSource || 'Manual Entry',
      leadStatus: body.leadStatus || 'New',
      assignedEmployee: body.assignedEmployee || 'Unassigned',
      notes: body.notes,
      tags: body.tags,
      marketingConsent: Boolean(body.marketingConsent),
      consentSource: body.consentSource || 'Manual CRM Entry',
      consentDate: body.consentDate,
      actor: body.actor || 'CRM Admin',
      explicitConsentUpdate: true
    });

    return NextResponse.json(
      { success: true, action: result.action, contact: result.contact },
      { status: result.action === 'inserted' ? 201 : 200 }
    );
  } catch (error: any) {
    console.error('POST /api/crm/contacts error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Failed to save contact' }, { status: 400 });
  }
}
