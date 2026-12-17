import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest } from '@/lib/crm-api-auth';
import { evaluateAudience, AudienceFilters } from '@/lib/whatsapp-audience';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    if (!isAuthorizedCrmRequest(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const segments = await query(`SELECT * FROM whatsapp_audience_segments ORDER BY id DESC;`);
    return NextResponse.json({ success: true, segments });
  } catch (error: any) {
    console.error('GET /api/crm/contacts/segments error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load audience segments' },
      { status: 500 }
    );
  }
}

/**
 * Evaluates live audience filters (AND / OR + exclusions) and optionally saves a segment.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const filters: AudienceFilters = body.filters || body;
    const evaluation = await evaluateAudience(filters);

    let savedSegment: any = null;
    if (body.saveSegment && body.segmentName) {
      savedSegment = await queryOne(
        `INSERT INTO whatsapp_audience_segments (
          name, description, filter_logic, filters, exclude_rules, estimated_count, created_by
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *;`,
        [
          String(body.segmentName).trim(),
          body.description || null,
          filters.logic === 'OR' ? 'OR' : 'AND',
          JSON.stringify(filters),
          JSON.stringify({
            invalid: filters.excludeInvalid !== false,
            duplicate: filters.excludeDuplicates !== false,
            optedOut: filters.excludeOptedOut !== false,
            noConsent: filters.excludeNoConsent !== false,
            suppressed: filters.excludeSuppressed !== false
          }),
          evaluation.eligibleCount,
          body.createdBy || 'CRM Admin'
        ]
      );
    }

    return NextResponse.json({
      success: true,
      totalMatched: evaluation.totalMatched,
      eligibleCount: evaluation.eligibleCount,
      excludedCount: evaluation.excludedCount,
      previewEligible: evaluation.eligible.slice(0, 50),
      previewExcluded: evaluation.excluded.slice(0, 25),
      segment: savedSegment
    });
  } catch (error: any) {
    console.error('POST /api/crm/contacts/segments error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to evaluate audience segment' },
      { status: 500 }
    );
  }
}
