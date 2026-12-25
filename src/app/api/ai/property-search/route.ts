import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import {
  AiExtractedRequirements,
  checkAiRateLimit,
  ensureAiAssistantSchema,
  getOrCreateAiSession
} from '@/lib/ai-assistant-db';
import { parseEightFieldRequirements } from '@/lib/eight-field-parser';
import { buildEightFieldWhereClause, executeEightFieldSqlRows } from '@/lib/sql-8field-search';
import { resolvePropertyPrice } from '@/lib/price-utils';
import { getPropertyUrl } from '@/lib/slug';
import { cleanPropertyLocationText, resolveCityAndState } from '@/lib/location-city';
import { parseDossierData } from '@/lib/dossier-parser';

export const dynamic = 'force-dynamic';

const DEFAULT_IMG =
  'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=900&q=80';

function normalizeIndianAmountToInr(rawText: string, isRentHint: boolean): number | null {
  const m = rawText.toLowerCase().match(/(\d+(?:\.\d+)?)\s*(cr|crore|crores|l|lac|lakh|lakhs|k|thousand)\b/);
  if (!m) return null;
  const num = Number(m[1]);
  if (!Number.isFinite(num) || num <= 0) return null;
  const unit = m[2];
  if (unit.startsWith('cr')) return Math.round(num * 10_000_000);
  if (unit.startsWith('l')) return Math.round(num * 100_000);
  if (unit === 'k' || unit === 'thousand') return Math.round(num * 1_000);
  return isRentHint ? Math.round(num * 1_000) : Math.round(num);
}

function heuristicExtract(message: string): Partial<AiExtractedRequirements> {
  const lower = message.toLowerCase();
  const out: Partial<AiExtractedRequirements> = {};

  if (/\b(rent|lease|kiraye|kiraya|rent pe|lease pe|monthly)\b/.test(lower)) {
    out.purpose = 'Rent';
  } else if (/\b(buy|sale|purchase|kharidna|lena hai|flat chahiye|plot chahiye)\b/.test(lower)) {
    out.purpose = 'Buy';
  }

  const isRent = out.purpose === 'Rent';
  const amt = normalizeIndianAmountToInr(message, isRent);
  if (amt) {
    out.maxBudget = amt;
    if (!out.purpose) {
      out.purpose = amt <= 500_000 ? 'Rent' : 'Buy';
    }
  }

  const bhkMatch = lower.match(/\b([1-6](?:\.\d+)?)\s*bhk\b/);
  if (bhkMatch) {
    out.configuration = `${bhkMatch[1]} BHK`;
    out.propertyType = 'Residential';
  }
  if (/\b(office|commercial|shop|showroom|warehouse|godown|it park)\b/.test(lower)) {
    out.propertyType = 'Commercial';
    if (lower.includes('office')) out.subtype = 'Office Space';
    else if (lower.includes('shop') || lower.includes('showroom')) out.subtype = 'Shop / Showroom';
    else if (lower.includes('warehouse') || lower.includes('godown')) out.subtype = 'Warehouse';
  } else if (/\b(plot|land|bungalow|villa)\b/.test(lower)) {
    out.propertyType = lower.includes('plot') || lower.includes('land') ? 'Land' : 'Residential';
    out.subtype = lower.includes('plot') ? 'Plot' : lower.includes('villa') ? 'Villa' : 'Bungalow';
  } else if (/\b(flat|apartment)\b/.test(lower)) {
    out.propertyType = 'Residential';
    out.subtype = 'Apartment';
  }

  const locs = ['baner', 'wakad', 'hinjewadi', 'kharadi', 'koregaon park', 'kalyani nagar', 'viman nagar', 'balewadi', 'bavdhan', 'aundh', 'hadapsar', 'magarpatta', 'pimpri', 'chinchwad', 'shivajinagar', 'kothrud', 'pune', 'mumbai', 'dubai'];
  for (const loc of locs) {
    if (lower.includes(loc)) {
      if (loc === 'pune' || loc === 'mumbai' || loc === 'dubai') {
        out.city = loc.charAt(0).toUpperCase() + loc.slice(1);
      } else {
        out.location = loc.split(' ').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      }
    }
  }

  if (/[\u0900-\u097F]/.test(message)) out.language = 'hi';
  else if (/\b(hai|mein|chahiye|paas|mere|tak|pe|aur|kya|kitna|batao)\b/.test(lower)) out.language = 'hinglish';
  else out.language = 'en';

  return out;
}

const RESPONSE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    language: { type: 'string', enum: ['en', 'hi', 'hinglish'] },
    purpose: { type: ['string', 'null'], enum: ['Buy', 'Rent', null] },
    minBudget: { type: ['number', 'null'] },
    maxBudget: { type: ['number', 'null'] },
    location: { type: ['string', 'null'] },
    city: { type: ['string', 'null'] },
    propertyType: { type: ['string', 'null'] },
    subtype: { type: ['string', 'null'] },
    configuration: { type: ['string', 'null'] },
    transactionType: { type: ['string', 'null'] },
    optionalPreferences: { type: ['string', 'null'] },
    isCorrection: { type: 'boolean' },
    approvedRelaxation: { type: 'boolean' },
    missingQuestion: { type: ['string', 'null'] },
    quickReplies: { type: 'array', items: { type: 'string' } },
    assistantReply: { type: 'string' }
  },
  required: [
    'language',
    'purpose',
    'minBudget',
    'maxBudget',
    'location',
    'city',
    'propertyType',
    'subtype',
    'configuration',
    'transactionType',
    'optionalPreferences',
    'isCorrection',
    'approvedRelaxation',
    'missingQuestion',
    'quickReplies',
    'assistantReply'
  ]
};

async function callOpenAiExtractor(
  userMessage: string,
  currentReqs: AiExtractedRequirements,
  history: Array<{ role: string; content: string }>,
  pendingRelaxation: any,
  sessionId: string
) {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey) return null;

  const model = (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim();
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);

  try {
    const systemPrompt = [
      'You are TrueDeal Realty AI Property Assistant for Pune, Mumbai & Dubai real estate (realestate.truedeal.in).',
      'Understand English, Hindi (Devanagari), and Hinglish naturally (e.g., "Mere paas 80 lakh hai Pune mein flat chahiye", "Office rent pe chahiye 50k tak").',
      'Normalize Indian currency to INR integers: 1L/lakh = 100000, 80L = 8000000, 1.2Cr = 12000000, 50k = 50000.',
      'Distinguish monthly Rent (usually <= 500000/mo or words like rent/lease/kiraye) from Buy.',
      'Merge new info into existing requirements; if user says "any" or "not sure" for optional fields, accept it.',
      'If user is correcting an earlier filter (e.g., "actually 1.2 Cr" or "not Baner, Wakad"), set isCorrection=true and update the field.',
      'If pendingRelaxation is active and user agrees ("yes", "haan", "ok", "broaden"), set approvedRelaxation=true.',
      'Ask ONLY ONE important missing question at a time if core info (purpose/type + budget/location) is missing, and provide 3-4 short quickReplies in the user language.',
      'NEVER invent property listings, prices, or links in assistantReply — the server will attach real database cards below your message.'
    ].join(' ');

    const res = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        input: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: JSON.stringify({
              existingRequirements: currentReqs,
              pendingRelaxation: pendingRelaxation || null,
              recentHistory: history.slice(-6),
              latestUserMessage: userMessage
            })
          }
        ],
        text: {
          format: {
            type: 'json_schema',
            name: 'property_search_intent',
            strict: true,
            schema: RESPONSE_SCHEMA
          }
        }
      })
    });

    const data = await res.json().catch(() => ({}));
    const latency = Date.now() - started;

    const usage = data?.usage || {};
    await query(
      `INSERT INTO ai_usage_logs (session_id, model, input_tokens, output_tokens, latency_ms, status)
       VALUES ($1, $2, $3, $4, $5, $6);`,
      [
        sessionId,
        model,
        Number(usage.input_tokens || 0),
        Number(usage.output_tokens || 0),
        latency,
        res.ok ? 'ok' : `http_${res.status}`
      ]
    ).catch(() => {});

    if (!res.ok) return null;

    const rawText =
      data?.output_text ||
      data?.output?.[0]?.content?.find((c: any) => c.type === 'output_text')?.text ||
      '';
    if (!rawText) return null;
    return JSON.parse(rawText);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function validateAndMergeRequirements(
  prev: AiExtractedRequirements,
  extracted: Partial<AiExtractedRequirements>
): AiExtractedRequirements {
  const merged: AiExtractedRequirements = { ...prev };
  if (extracted.purpose === 'Buy' || extracted.purpose === 'Rent') merged.purpose = extracted.purpose;
  if (typeof extracted.minBudget === 'number' && extracted.minBudget > 0 && extracted.minBudget < 5_000_000_000) {
    merged.minBudget = Math.round(extracted.minBudget);
  }
  if (typeof extracted.maxBudget === 'number' && extracted.maxBudget > 0 && extracted.maxBudget < 5_000_000_000) {
    merged.maxBudget = Math.round(extracted.maxBudget);
  }
  if (extracted.location && extracted.location.trim().toLowerCase() !== 'any') {
    merged.location = extracted.location.trim().slice(0, 80);
  }
  if (extracted.city && extracted.city.trim().toLowerCase() !== 'any') {
    merged.city = extracted.city.trim().slice(0, 60);
  }
  if (extracted.propertyType && extracted.propertyType.trim().toLowerCase() !== 'any') {
    merged.propertyType = extracted.propertyType.trim().slice(0, 60);
  }
  if (extracted.subtype && extracted.subtype.trim().toLowerCase() !== 'any') {
    merged.subtype = extracted.subtype.trim().slice(0, 60);
  }
  if (extracted.configuration && extracted.configuration.trim().toLowerCase() !== 'any') {
    merged.configuration = extracted.configuration.trim().slice(0, 40);
  }
  if (extracted.transactionType) merged.transactionType = extracted.transactionType.trim().slice(0, 40);
  if (extracted.optionalPreferences) merged.optionalPreferences = extracted.optionalPreferences.trim().slice(0, 120);
  if (extracted.language) merged.language = extracted.language;
  return merged;
}

async function queryMatchingProperties(reqs: AiExtractedRequirements, broaden = false) {
  const cleanSearchParts = [reqs.subtype, reqs.propertyType, reqs.configuration, reqs.location, reqs.city]
    .filter(Boolean)
    .join(' ');

  const effectiveMaxBudget = broaden && reqs.maxBudget ? Math.round(reqs.maxBudget * 1.25) : reqs.maxBudget || null;
  const effectiveLocation = broaden ? '' : reqs.location || '';

  const eightField = parseEightFieldRequirements(cleanSearchParts, {
    transactionType: reqs.purpose === 'Rent' ? 'Rent' : reqs.purpose === 'Buy' ? 'Sale' : '',
    propertyType: reqs.subtype || reqs.propertyType || '',
    bhk: reqs.configuration || '',
    locality: effectiveLocation,
    city: reqs.city || '',
    minPrice: reqs.minBudget || null,
    maxPrice: effectiveMaxBudget
  });

  const built = buildEightFieldWhereClause(eightField, {});
  const rows = await executeEightFieldSqlRows(built.whereSql, built.params, 40);

  // Rank matches by relevance + budget fit
  const mapped = rows.map((p: any) => {
    const { dossier: parsedDossier } = parseDossierData(p.description || '', p.name);
    const d = {
      ...(typeof p.dossierData === 'object' && p.dossierData !== null ? p.dossierData : {}),
      ...(parsedDossier || {})
    } as Record<string, any>;
    const resolvedPrice = resolvePropertyPrice(p, d);
    const numPrice = Number(resolvedPrice.numPrice || p.price || 0);
    const locality =
      cleanPropertyLocationText(d.LocationName || p.loc_name || '', {
        city: p.loc_city,
        locality: d.LocationName || p.loc_name,
        title: p.name
      }) || 'Pune';
    const cityInfo = resolveCityAndState({
      locality,
      city: p.loc_city,
      address: p.address,
      title: p.name
    });
    const url = getPropertyUrl({ id: p.id, slug: p.slug, name: p.title || p.name, locality });

    let score = 0;
    if (reqs.maxBudget && numPrice > 0) {
      if (numPrice <= reqs.maxBudget) score += 40 - Math.min(20, Math.round(((reqs.maxBudget - numPrice) / reqs.maxBudget) * 20));
      else score -= 10;
    }
    if (reqs.location && locality.toLowerCase().includes(reqs.location.toLowerCase())) score += 30;
    if (reqs.configuration && String(p.title || p.name || p.configuration || '').toLowerCase().includes(reqs.configuration.toLowerCase())) score += 20;

    return {
      id: p.id,
      title: p.title || p.name || `${p.type_name || 'Property'} in ${locality}`,
      slug: p.slug,
      url,
      image: p.image || p.primary_image || DEFAULT_IMG,
      location: `${locality}, ${cityInfo.city}`,
      price: resolvedPrice.formattedPrice || 'Price on Request',
      numericPrice: numPrice,
      configuration: p.configuration || (p.bhk_num ? `${p.bhk_num} BHK` : p.type_name || 'Commercial'),
      listingType: p.listing_type || p.listingType || reqs.purpose || 'Sale',
      score
    };
  });

  mapped.sort((a, b) => b.score - a.score);
  return mapped.slice(0, 6);
}

export async function POST(req: NextRequest) {
  try {
    await ensureAiAssistantSchema();
    const body = await req.json().catch(() => ({}));
    const sessionId = String(body.sessionId || '').trim().slice(0, 120);
    const message = String(body.message || '').trim().slice(0, 1000);

    if (!sessionId || !message) {
      return NextResponse.json({ success: false, error: 'sessionId and message are required.' }, { status: 400 });
    }

    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
    if (!checkAiRateLimit(`${ip}:${sessionId}`)) {
      return NextResponse.json(
        { success: false, error: 'Too many messages. Please wait a minute before trying again.' },
        { status: 429 }
      );
    }

    const { session, messages } = await getOrCreateAiSession(sessionId);
    const currentReqs: AiExtractedRequirements = session?.requirements || {};
    const pendingRelaxation = session?.pending_relaxation || null;

    // 1. Extract via OpenAI Responses API (Structured Outputs) with heuristic fallback
    const aiOut = await callOpenAiExtractor(message, currentReqs, messages, pendingRelaxation, sessionId);
    const fallbackOut = heuristicExtract(message);

    const mergedReqs = validateAndMergeRequirements(currentReqs, aiOut || fallbackOut);
    const lang = (aiOut?.language || mergedReqs.language || 'en') as 'en' | 'hi' | 'hinglish';

    // Save user message
    await query(
      `INSERT INTO ai_chat_messages (session_id, role, content) VALUES ($1, 'user', $2);`,
      [sessionId, message]
    );

    const hasSufficientInfo = Boolean(
      mergedReqs.location || mergedReqs.city || mergedReqs.maxBudget || mergedReqs.configuration || mergedReqs.propertyType
    );

    let properties: any[] = [];
    let nextPendingRelaxation: any = null;
    let assistantReply = '';
    let quickReplies: string[] = [];

    if (!hasSufficientInfo) {
      assistantReply =
        lang === 'hi'
          ? 'कृपया बताएं आप किस लोकेशन और बजट में प्रॉपर्टी देख रहे हैं?'
          : lang === 'hinglish'
          ? 'Aap kis location aur budget mein property dekh rahe hain? (Jaise: Baner mein 2 BHK under 1 Cr)'
          : 'Which location, property type, and budget are you looking for? (e.g., 2 BHK in Baner under 1 Cr)';
      quickReplies =
        lang === 'hinglish'
          ? ['2 BHK Baner under 1 Cr', 'Office rent Wakad 50k', 'Plot under 30 Lakh']
          : ['2 BHK in Baner under 1 Cr', 'Office for rent under 50k', 'Residential Plot under 30L'];
    } else {
      const broaden = Boolean(aiOut?.approvedRelaxation && pendingRelaxation);
      properties = await queryMatchingProperties(mergedReqs, broaden);

      if (properties.length > 0) {
        assistantReply =
          aiOut?.assistantReply && !/\[.*\]/.test(aiOut.assistantReply)
            ? aiOut.assistantReply
            : lang === 'hinglish'
            ? `Aapki requirement ke hisaab se ${properties.length} verified listings mili hain:`
            : `I found ${properties.length} verified ${broaden ? 'broader ' : ''}properties matching your requirements:`;

        if (!mergedReqs.maxBudget) {
          quickReplies = ['Under ₹80 Lakh', 'Under ₹1.5 Cr', 'Any budget'];
        } else if (!mergedReqs.location) {
          quickReplies = ['Baner', 'Wakad', 'Kharadi', 'Any location in Pune'];
        } else {
          quickReplies = ['Schedule Site Visit', 'Show 3 BHK options', 'Change budget'];
        }
      } else {
        // No exact matches: explain which filter is tight & ask permission before broadening
        nextPendingRelaxation = {
          location: mergedReqs.location || null,
          maxBudget: mergedReqs.maxBudget || null
        };
        const relaxHint = mergedReqs.maxBudget
          ? `budget (₹${(mergedReqs.maxBudget / 100000).toFixed(1)}L)`
          : mergedReqs.location
          ? `location (${mergedReqs.location})`
          : 'selected filters';
        assistantReply =
          lang === 'hinglish'
            ? `${relaxHint} mein abhi exact match nahi mila. Kya main budget 25% badha kar ya nearby Pune locations check karun?`
            : `No exact verified listings matched ${relaxHint}. Would you like me to broaden the search by +25% budget or nearby Pune locations?`;
        quickReplies =
          lang === 'hinglish'
            ? ['Haan, broaden karo', 'Budget change karo', 'Any location']
            : ['Yes, broaden search', 'Change budget', 'Any location'];
      }
    }

    await query(
      `INSERT INTO ai_chat_messages (session_id, role, content, matched_property_ids)
       VALUES ($1, 'assistant', $2, $3::jsonb);`,
      [sessionId, assistantReply, JSON.stringify(properties.map((p) => p.id))]
    );

    await query(
      `UPDATE ai_chat_sessions
       SET requirements = $2::jsonb,
           language = $3,
           pending_relaxation = $4::jsonb,
           message_count = message_count + 2,
           updated_at = NOW(),
           expires_at = NOW() + INTERVAL '7 days'
       WHERE session_id = $1;`,
      [sessionId, JSON.stringify(mergedReqs), lang, nextPendingRelaxation ? JSON.stringify(nextPendingRelaxation) : null]
    );

    return NextResponse.json({
      success: true,
      sessionId,
      language: lang,
      requirements: mergedReqs,
      assistantReply,
      quickReplies,
      properties,
      usedOpenAi: Boolean(aiOut)
    });
  } catch (err: any) {
    console.error('POST /api/ai/property-search error:', err);
    return NextResponse.json(
      { success: false, error: 'Unable to process property search right now. Please try again.' },
      { status: 500 }
    );
  }
}
