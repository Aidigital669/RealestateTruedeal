import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest, logCrmActivity, normalizePhoneNumber } from '@/lib/crm-api-auth';
import { parseEightFieldRequirements } from '@/lib/eight-field-parser';
import { buildEightFieldWhereClause, executeEightFieldSqlRows } from '@/lib/sql-8field-search';
import { resolvePropertyPrice } from '@/lib/price-utils';
import { parseDossierData } from '@/lib/dossier-parser';
import { cleanPropertyLocationText, resolveCityAndState } from '@/lib/location-city';
import { getPropertyUrl } from '@/lib/slug';

export const dynamic = 'force-dynamic';

let remarksTableEnsured: Promise<void> | null = null;

async function ensureRemarksTable() {
  if (!remarksTableEnsured) {
    remarksTableEnsured = (async () => {
      await ensureCrmCampaignSchema();
      await query(`
        CREATE TABLE IF NOT EXISTS crm_lead_remarks (
          id SERIAL PRIMARY KEY,
          lead_id INT NOT NULL,
          author TEXT NOT NULL DEFAULT 'Sales Team',
          call_outcome TEXT NOT NULL DEFAULT 'Call Remark',
          remark_text TEXT NOT NULL,
          previous_requirement JSONB,
          updated_requirement JSONB,
          matched_properties JSONB NOT NULL DEFAULT '[]'::jsonb,
          followup_scheduled_at TIMESTAMPTZ,
          whatsapp_dispatched BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_crm_lead_remarks_lead ON crm_lead_remarks(lead_id, created_at DESC);
      `);
    })().catch((err) => {
      remarksTableEnsured = null;
      throw err;
    });
  }
  return remarksTableEnsured;
}

function parseLeadId(raw: string): number | null {
  const num = parseInt(String(raw || '').replace(/[^0-9]/g, ''), 10);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!isAuthorizedCrmRequest(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureRemarksTable();
    const { id } = await params;
    const leadId = parseLeadId(id);
    if (!leadId) {
      return NextResponse.json({ success: false, error: 'Invalid lead ID' }, { status: 400 });
    }

    const remarks = await query<any>(
      `SELECT * FROM crm_lead_remarks WHERE lead_id = $1 ORDER BY created_at DESC, id DESC LIMIT 50;`,
      [leadId]
    );
    return NextResponse.json({ success: true, remarks });
  } catch (error: any) {
    console.error('GET /api/crm/leads/[id]/remarks error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Failed to load remarks' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureRemarksTable();

    const { id } = await params;
    const leadId = parseLeadId(id);
    if (!leadId) {
      return NextResponse.json({ success: false, error: 'Invalid lead ID' }, { status: 400 });
    }

    const remarkText = String(body.remarkText || body.remark || '').trim();
    if (!remarkText) {
      return NextResponse.json({ success: false, error: 'Remark text is required.' }, { status: 400 });
    }

    const author = String(body.author || 'Sales Advisor').trim();
    const callOutcome = String(body.callOutcome || 'Call Remark').trim();
    const sendWhatsAppMatches = Boolean(body.sendWhatsAppMatches);
    const createFollowup = body.createFollowup !== false;
    const followupType = String(body.followupType || 'Call').trim();
    const followupAt = body.followupAt
      ? new Date(body.followupAt).toISOString()
      : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const lead = await queryOne<any>(`SELECT * FROM crm_leads WHERE id = $1;`, [leadId]);
    if (!lead) {
      return NextResponse.json({ success: false, error: 'Lead not found' }, { status: 404 });
    }

    const prevReq = {
      location: lead.location || null,
      bhk: lead.bhk || null,
      budget: lead.budget || null,
      propertyInterest: lead.property_interest || null
    };

    // Parse any new requirement mentioned in the remark or explicit override fields
    const explicitLoc = body.newLocation ? String(body.newLocation).trim() : '';
    const explicitBhk = body.newConfiguration ? String(body.newConfiguration).trim() : '';
    const explicitBudget = body.newBudget ? String(body.newBudget).trim() : '';

    const parsed = parseEightFieldRequirements(
      [remarkText, explicitLoc, explicitBhk, explicitBudget].filter(Boolean).join(' '),
      {
        locality: explicitLoc || undefined,
        bhk: explicitBhk || undefined,
        priceRange: explicitBudget || undefined
      }
    );

    const parsedLoc = parsed.localities?.[0] || parsed.cities?.[0] || '';
    const parsedBhk = parsed.bhkNums?.[0] ? `${parsed.bhkNums[0]} BHK` : parsed.propertyTypes?.[0] || '';
    const parsedMaxPrice = parsed.expectedPrice?.max || null;

    const nextLocation = explicitLoc || parsedLoc || lead.location || 'Pune';
    const nextBhk = explicitBhk || parsedBhk || lead.bhk || 'Curated Space';
    const nextBudget =
      explicitBudget ||
      (parsedMaxPrice
        ? parsedMaxPrice >= 10_000_000
          ? `₹${(parsedMaxPrice / 10_000_000).toFixed(2)} Cr`
          : `₹${(parsedMaxPrice / 100_000).toFixed(1)} Lakh`
        : lead.budget || 'On Request');
    const nextInterest =
      explicitBhk || explicitLoc
        ? `${nextBhk} in ${nextLocation}`
        : parsedBhk
        ? `${parsedBhk} in ${nextLocation}`
        : lead.property_interest;

    const updatedReq = {
      location: nextLocation,
      bhk: nextBhk,
      budget: nextBudget,
      propertyInterest: nextInterest,
      maxPrice: parsedMaxPrice,
      transactionType: parsed.transactionType || null
    };

    // 1. Update crm_leads with latest remark + updated requirement DNA
    const mergedNotes = [`[${new Date().toLocaleDateString('en-IN')} • ${callOutcome} • ${author}] ${remarkText}`, lead.notes]
      .filter(Boolean)
      .join('\n')
      .slice(0, 4000);
    const nextDna = {
      ...(typeof lead.dna === 'object' && lead.dna !== null ? lead.dna : {}),
      configuration: nextBhk,
      targetBudget: nextBudget,
      preferredLocations: nextLocation,
      lastRemark: remarkText,
      lastRemarkAt: new Date().toISOString()
    };

    await query(
      `UPDATE crm_leads
       SET location = $2,
           bhk = $3,
           budget = $4,
           budget_raw = COALESCE($5, budget_raw),
           property_interest = $6,
           notes = $7,
           dna = $8::jsonb,
           updated_at = NOW()
       WHERE id = $1;`,
      [
        leadId,
        nextLocation,
        nextBhk,
        nextBudget,
        parsedMaxPrice ? Number(parsedMaxPrice) : null,
        nextInterest,
        mergedNotes,
        JSON.stringify(nextDna)
      ]
    );

    // 2. Find real matching properties based on the remark's updated requirement
    let matchedProperties: any[] = [];
    try {
      const searchBuilt = buildEightFieldWhereClause(
        parseEightFieldRequirements([nextBhk, nextLocation, nextBudget].filter(Boolean).join(' '), {
          locality: nextLocation,
          bhk: nextBhk,
          maxPrice: parsedMaxPrice
        }),
        {}
      );
      const rows = await executeEightFieldSqlRows(searchBuilt.whereSql, searchBuilt.params, 5);
      matchedProperties = rows.map((p: any) => {
        const { dossier: parsedDossier } = parseDossierData(p.description || '', p.name);
        const d = {
          ...(typeof p.dossierData === 'object' && p.dossierData !== null ? p.dossierData : {}),
          ...(parsedDossier || {})
        } as Record<string, any>;
        const resolvedPrice = resolvePropertyPrice(p, d);
        const locality =
          cleanPropertyLocationText(d.LocationName || p.loc_name || '', {
            city: p.loc_city,
            locality: d.LocationName || p.loc_name,
            title: p.name
          }) || 'Pune';
        const cityInfo = resolveCityAndState({ locality, city: p.loc_city, address: p.address, title: p.name });
        const urlPath = getPropertyUrl({ id: p.id, slug: p.slug, name: p.title || p.name, locality });
        return {
          id: p.id,
          title: p.title || p.name || `${p.type_name || 'Property'} in ${locality}`,
          location: `${locality}, ${cityInfo.city}`,
          price: resolvedPrice.formattedPrice || 'Price on Request',
          configuration: p.configuration || (p.bhk_num ? `${p.bhk_num} BHK` : p.type_name || 'Commercial'),
          url: `https://realestate.truedeal.in${urlPath}`
        };
      });
    } catch (matchErr) {
      console.warn('Remark property match error:', matchErr);
    }

    // 3. Create automatic follow-up task in crm_followups
    let createdFollowupId: number | null = null;
    if (createFollowup) {
      const fRow = await queryOne<any>(
        `INSERT INTO crm_followups (
          lead_id, customer_name, customer_phone, assigned_employee,
          followup_type, scheduled_at, notes, status
        )
        VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7, 'Pending')
        RETURNING id;`,
        [
          leadId,
          lead.name || 'Customer',
          lead.phone || '',
          lead.assigned_to || author,
          followupType,
          followupAt,
          `Remark Follow-up (${callOutcome}): ${remarkText}`
        ]
      ).catch(() => null);
      createdFollowupId = fRow?.id || null;
    }

    // 4. Notify n8n Automation (WF-18 / WF-13) for WhatsApp property outreach + follow-up
    let whatsappDispatched = false;
    const n8nUrl = (process.env.N8N_CRM_EVENTS_URL || process.env.N8N_CAMPAIGN_ORCHESTRATOR_URL || '').trim();
    const n8nKey = (process.env.N8N_CRM_API_KEY || '').trim();
    if (n8nUrl && lead.phone) {
      try {
        const res = await fetch(n8nUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(n8nKey ? { 'x-api-key': n8nKey } : {})
          },
          body: JSON.stringify({
            event: 'lead_remark_added',
            leadId,
            leadCode: lead.code,
            leadName: lead.name,
            leadPhone: normalizePhoneNumber(lead.phone),
            author,
            callOutcome,
            remarkText,
            previousRequirement: prevReq,
            updatedRequirement: updatedReq,
            matchedProperties,
            followupId: createdFollowupId,
            followupScheduledAt: followupAt,
            sendWhatsAppMatches
          })
        });
        if (res.ok && sendWhatsAppMatches && matchedProperties.length > 0) {
          whatsappDispatched = true;
        }
      } catch {
        // non-blocking
      }
    }

    // 5. Save remark record & activity log
    const savedRemark = await queryOne<any>(
      `INSERT INTO crm_lead_remarks (
        lead_id, author, call_outcome, remark_text,
        previous_requirement, updated_requirement, matched_properties,
        followup_scheduled_at, whatsapp_dispatched
      )
      VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8::timestamptz, $9)
      RETURNING *;`,
      [
        leadId,
        author,
        callOutcome,
        remarkText,
        JSON.stringify(prevReq),
        JSON.stringify(updatedReq),
        JSON.stringify(matchedProperties),
        createFollowup ? followupAt : null,
        whatsappDispatched
      ]
    );

    await logCrmActivity({
      entityType: 'lead',
      entityId: leadId,
      leadId,
      action: 'lead_remark_added',
      actor: author,
      details: {
        callOutcome,
        remarkText,
        updatedReq,
        matchedCount: matchedProperties.length,
        followupId: createdFollowupId
      }
    });

    return NextResponse.json({
      success: true,
      remark: savedRemark,
      updatedRequirement: updatedReq,
      matchedProperties,
      followupId: createdFollowupId,
      whatsappDispatched
    });
  } catch (error: any) {
    console.error('POST /api/crm/leads/[id]/remarks error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Failed to save remark' }, { status: 500 });
  }
}
