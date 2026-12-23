import { query } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isValidWhatsAppNumber, normalizePhoneNumber } from '@/lib/crm-api-auth';

export interface AudienceFilters {
  allEligible?: boolean;
  logic?: 'AND' | 'OR';
  selectedContactIds?: number[];
  excludedContactIds?: number[];
  location?: string;
  city?: string;
  locality?: string;
  propertyType?: string;
  propertyPurpose?: string;
  transactionType?: string;
  budgetMin?: number | string;
  budgetMax?: number | string;
  projectInterest?: string;
  leadStatus?: string;
  leadSource?: string;
  campaignSource?: string;
  assignedEmployee?: string;
  siteVisitStatus?: string;
  createdFrom?: string;
  createdTo?: string;
  lastInteractionFrom?: string;
  tags?: string[];
  excludeInvalid?: boolean;
  excludeDuplicates?: boolean;
  excludeOptedOut?: boolean;
  excludeNoConsent?: boolean;
  excludeSuppressed?: boolean;
}

export interface EvaluatedRecipient {
  contactId?: number | null;
  leadId: number | null;
  name: string;
  phone: string;
  normalizedPhone: string;
  email: string | null;
  location: string;
  propertyInterest: string;
  bhk: string;
  budget: string;
  status: string;
  stage: string;
  source: string;
  assignedTo: string;
  marketingConsent?: boolean;
  tags?: string[];
  eligible: boolean;
  exclusionReason?: string;
}

export async function evaluateAudience(filters: AudienceFilters = {}): Promise<{
  totalMatched: number;
  eligibleCount: number;
  excludedCount: number;
  eligible: EvaluatedRecipient[];
  excluded: EvaluatedRecipient[];
}> {
  await ensureCrmCampaignSchema();

  const [contacts, leads, prefs, suppressed] = await Promise.all([
    query<any>(`
      SELECT
        c.*,
        l.status AS lead_status,
        l.stage AS lead_stage,
        COALESCE(
          (SELECT array_agg(t.tag ORDER BY t.tag) FROM whatsapp_contact_tags t WHERE t.contact_id = c.id),
          ARRAY[]::text[]
        ) AS tag_list
      FROM whatsapp_contacts c
      LEFT JOIN crm_leads l ON l.id = c.lead_id
      ORDER BY c.created_at DESC;
    `),
    query<any>(`
      SELECT
        id, code, name, phone, email, location, property_interest, bhk,
        budget, budget_raw, source, source_type, status, stage,
        assigned_to, notes, dna, created_at, updated_at
      FROM crm_leads
      ORDER BY created_at DESC;
    `),
    query<any>(`SELECT phone, marketing_opt_in, opted_out FROM whatsapp_contact_preferences;`),
    query<any>(`SELECT phone, reason FROM whatsapp_suppression_list;`)
  ]);

  const prefMap = new Map<string, { marketing_opt_in: boolean; opted_out: boolean }>();
  for (const p of prefs) {
    prefMap.set(normalizePhoneNumber(p.phone), {
      marketing_opt_in: Boolean(p.marketing_opt_in),
      opted_out: Boolean(p.opted_out)
    });
  }

  const suppressMap = new Map<string, string>();
  for (const s of suppressed) {
    suppressMap.set(normalizePhoneNumber(s.phone), s.reason || 'Suppressed');
  }

  // Merge whatsapp_contacts (primary) with any legacy crm_leads not yet in whatsapp_contacts
  const contactPhones = new Set<string>();
  const unifiedCandidates: any[] = [];

  for (const c of contacts) {
    const norm = normalizePhoneNumber(c.whatsapp_number);
    if (norm) contactPhones.add(norm);
    const budgetText =
      c.budget_min || c.budget_max
        ? `₹${c.budget_min ? Number(c.budget_min).toLocaleString('en-IN') : '0'} - ₹${c.budget_max ? Number(c.budget_max).toLocaleString('en-IN') : 'Any'}`
        : 'On Request';
    unifiedCandidates.push({
      _fromContacts: true,
      contactId: Number(c.id),
      leadId: c.lead_id ? Number(c.lead_id) : 0,
      name: c.full_name || 'Customer',
      phone: c.whatsapp_number || '',
      email: c.email || null,
      city: c.city || '',
      locality: c.locality || '',
      location: [c.locality, c.city].filter(Boolean).join(', ') || 'Pune',
      property_type: c.property_type || '',
      property_purpose: c.property_purpose || '',
      transaction_type: c.transaction_type || '',
      property_interest: c.project_interest || c.property_type || 'Curated Property',
      bhk: c.property_type || 'Commercial / Residential',
      budget: budgetText,
      budget_min: Number(c.budget_min || 0),
      budget_max: Number(c.budget_max || 0),
      budget_raw: Number(c.budget_max || c.budget_min || 0),
      source: c.lead_source || 'WhatsApp',
      status: c.lead_status || 'New',
      stage: c.lead_stage || 'new',
      assigned_to: c.assigned_employee || 'Unassigned',
      notes: c.notes || '',
      marketing_consent: Boolean(c.marketing_consent),
      opted_out: Boolean(c.opted_out),
      is_suppressed: Boolean(c.is_suppressed),
      tags: Array.isArray(c.tag_list) ? c.tag_list : [],
      dna: { preferredLocations: `${c.locality || ''} ${c.city || ''}`, tags: c.tag_list || [] },
      created_at: c.created_at,
      updated_at: c.updated_at
    });
  }

  for (const l of leads) {
    const norm = normalizePhoneNumber(l.phone);
    if (norm && contactPhones.has(norm)) continue;
    unifiedCandidates.push({
      _fromContacts: false,
      contactId: null,
      leadId: Number(l.id),
      name: l.name || 'Customer',
      phone: l.phone || '',
      email: l.email || null,
      city: l.location || '',
      locality: l.location || '',
      location: l.location || 'Pune',
      property_type: l.bhk || '',
      property_purpose: l.dna?.purchasePurpose || '',
      transaction_type: '',
      property_interest: l.property_interest || 'Curated Property',
      bhk: l.bhk || 'Commercial / Residential',
      budget: l.budget || 'On Request',
      budget_min: Number(l.budget_raw || 0),
      budget_max: Number(l.budget_raw || 0),
      budget_raw: Number(l.budget_raw || 0),
      source: l.source || 'Website',
      status: l.status || 'New',
      stage: l.stage || 'new',
      assigned_to: l.assigned_to || 'Unassigned',
      notes: l.notes || '',
      marketing_consent: true,
      opted_out: false,
      is_suppressed: false,
      tags: Array.isArray(l.dna?.tags) ? l.dna.tags : [],
      dna: l.dna || {},
      created_at: l.created_at,
      updated_at: l.updated_at
    });
  }

  const logic = filters.logic === 'OR' ? 'OR' : 'AND';
  const excludeInvalid = filters.excludeInvalid !== false;
  const excludeDuplicates = filters.excludeDuplicates !== false;
  const excludeOptedOut = filters.excludeOptedOut !== false;
  const excludeNoConsent = filters.excludeNoConsent !== false;
  const excludeSuppressed = filters.excludeSuppressed !== false;

  const hasExplicitSelection = Array.isArray(filters.selectedContactIds);
  const selectedSet = hasExplicitSelection
    ? new Set(filters.selectedContactIds!.map(Number))
    : null;
  const excludedSet = Array.isArray(filters.excludedContactIds) && filters.excludedContactIds.length > 0
    ? new Set(filters.excludedContactIds.map(Number))
    : new Set<number>();

  const matchedLeads = unifiedCandidates.filter((l: any) => {
    if (selectedSet !== null) {
      return l.contactId !== null && selectedSet.has(Number(l.contactId));
    }
    if (filters.allEligible === true) return true;

    const checks: boolean[] = [];
    const locText = `${l.location || ''} ${l.city || ''} ${l.locality || ''} ${l.dna?.preferredLocations || ''}`.toLowerCase();
    const typeText = `${l.bhk || ''} ${l.property_type || ''} ${l.property_interest || ''} ${l.dna?.configuration || ''}`.toLowerCase();
    const purposeText = `${l.property_purpose || ''} ${l.dna?.purchasePurpose || ''} ${l.notes || ''}`.toLowerCase();

    if (filters.location) checks.push(locText.includes(filters.location.toLowerCase()));
    if (filters.city) checks.push(locText.includes(filters.city.toLowerCase()));
    if (filters.locality) checks.push(locText.includes(filters.locality.toLowerCase()));
    if (filters.propertyType) checks.push(typeText.includes(filters.propertyType.toLowerCase()));
    if (filters.propertyPurpose) checks.push(purposeText.includes(filters.propertyPurpose.toLowerCase()));
    if (filters.transactionType) {
      checks.push(`${l.property_interest || ''} ${l.notes || ''}`.toLowerCase().includes(filters.transactionType.toLowerCase()));
    }
    if (filters.projectInterest) {
      checks.push((l.property_interest || '').toLowerCase().includes(filters.projectInterest.toLowerCase()));
    }
    if (filters.leadStatus) {
      const target = filters.leadStatus.toLowerCase();
      checks.push(
        (l.status || '').toLowerCase().includes(target) ||
        (l.stage || '').toLowerCase().includes(target)
      );
    }
    if (filters.leadSource) {
      checks.push((l.source || '').toLowerCase().includes(filters.leadSource.toLowerCase()));
    }
    if (filters.campaignSource) {
      checks.push(
        `${l.source || ''} ${l.dna?.campaignSource || ''}`.toLowerCase().includes(filters.campaignSource.toLowerCase())
      );
    }
    if (filters.assignedEmployee) {
      checks.push((l.assigned_to || '').toLowerCase().includes(filters.assignedEmployee.toLowerCase()));
    }
    if (filters.siteVisitStatus === 'not_scheduled') {
      checks.push((l.stage || '').toLowerCase() !== 'site_visit');
    } else if (filters.siteVisitStatus === 'scheduled') {
      checks.push((l.stage || '').toLowerCase() === 'site_visit');
    }
    if (filters.budgetMin) {
      const minVal = Number(filters.budgetMin);
      const raw = Number(l.budget_raw || 0);
      if (Number.isFinite(minVal) && minVal > 0) checks.push(raw >= minVal);
    }
    if (filters.budgetMax) {
      const maxVal = Number(filters.budgetMax);
      const raw = Number(l.budget_raw || 0);
      if (Number.isFinite(maxVal) && maxVal > 0) checks.push(raw > 0 && raw <= maxVal);
    }
    if (filters.createdFrom) {
      checks.push(new Date(l.created_at) >= new Date(filters.createdFrom));
    }
    if (filters.createdTo) {
      checks.push(new Date(l.created_at) <= new Date(filters.createdTo));
    }
    if (filters.lastInteractionFrom) {
      checks.push(new Date(l.updated_at || l.created_at) >= new Date(filters.lastInteractionFrom));
    }
    if (Array.isArray(filters.tags) && filters.tags.length > 0) {
      const leadTags: string[] = Array.isArray(l.dna?.tags) ? l.dna.tags.map((t: any) => String(t).toLowerCase()) : [];
      checks.push(filters.tags.some((t) => leadTags.includes(t.toLowerCase())));
    }

    if (checks.length === 0) return Boolean(filters.allEligible);
    return logic === 'OR' ? checks.some(Boolean) : checks.every(Boolean);
  });

  const seenPhones = new Set<string>();
  const eligible: EvaluatedRecipient[] = [];
  const excluded: EvaluatedRecipient[] = [];

  for (const l of matchedLeads) {
    const norm = normalizePhoneNumber(l.phone);
    const pref = prefMap.get(norm);
    const suppressReason = suppressMap.get(norm);

    let exclusionReason: string | undefined;
    if (l.contactId && excludedSet.has(Number(l.contactId))) {
      exclusionReason = 'Manually excluded from campaign';
    } else if (excludeInvalid && !isValidWhatsAppNumber(l.phone)) {
      exclusionReason = 'Invalid WhatsApp number';
    } else if (excludeDuplicates && seenPhones.has(norm)) {
      exclusionReason = 'Duplicate contact number';
    } else if (excludeSuppressed && (l.is_suppressed || suppressReason)) {
      exclusionReason = `Suppressed: ${suppressReason || 'Suppression list'}`;
    } else if (excludeOptedOut && (l.opted_out || pref?.opted_out)) {
      exclusionReason = 'Customer opted out (STOP)';
    } else if (excludeNoConsent && (l._fromContacts ? !l.marketing_consent : (pref && !pref.marketing_opt_in))) {
      exclusionReason = 'No promotional marketing consent';
    }

    if (norm) seenPhones.add(norm);

    const item: EvaluatedRecipient = {
      contactId: l.contactId ?? null,
      leadId: l.leadId && Number(l.leadId) > 0 ? Number(l.leadId) : null,
      name: l.name || 'Customer',
      phone: l.phone || '',
      normalizedPhone: norm,
      email: l.email || null,
      location: l.location || 'Pune',
      propertyInterest: l.property_interest || 'Curated Property',
      bhk: l.bhk || 'Commercial / Residential',
      budget: l.budget || 'On Request',
      status: l.status || 'New',
      stage: l.stage || 'new',
      source: l.source || 'Website',
      assignedTo: l.assigned_to || 'Unassigned',
      marketingConsent: Boolean(l.marketing_consent),
      tags: Array.isArray(l.tags) ? l.tags : [],
      eligible: !exclusionReason,
      exclusionReason
    };

    if (exclusionReason) {
      excluded.push(item);
    } else {
      eligible.push(item);
    }
  }

  return {
    totalMatched: matchedLeads.length,
    eligibleCount: eligible.length,
    excludedCount: excluded.length,
    eligible,
    excluded
  };
}
