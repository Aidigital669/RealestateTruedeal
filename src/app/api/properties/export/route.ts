import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { parseDossierData } from '@/lib/dossier-parser';
import { resolvePropertyPrice } from '@/lib/price-utils';
import { resolveCityAndState, cleanPropertyLocationText } from '@/lib/location-city';
import { getPropertySlug } from '@/lib/slug';
import { extractExtendedFields } from '@/lib/property-fields-sync';

export const dynamic = 'force-dynamic';

function pickFirstNonEmpty(...vals: any[]): string | null {
  for (const v of vals) {
    if (v === null || v === undefined) continue;
    const s = String(v).trim();
    if (s && s.toLowerCase() !== 'null' && s.toLowerCase() !== 'undefined') {
      return s;
    }
  }
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const validKeys = [
      process.env.PROPERTY_API_KEY,
      process.env.PROPERTY_WEBHOOK_API_KEY,
      process.env.CRM_WEBHOOK_API_KEY
    ]
      .map((k) => String(k || '').trim())
      .filter(Boolean);

    const headerKey = req.headers.get('x-api-key');
    const authHeader = req.headers.get('authorization');
    const bearerKey = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const queryKey = req.nextUrl.searchParams.get('api_key') || req.nextUrl.searchParams.get('apiKey');
    const providedKey = (headerKey || bearerKey || queryKey || '').trim();

    if (providedKey && validKeys.length > 0 && !validKeys.includes(providedKey)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Invalid x-api-key / Bearer token.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const idParam = searchParams.get('id');
    const refParam = searchParams.get('ref') || searchParams.get('refNumber');
    const searchParam = searchParams.get('search') || searchParams.get('q');
    const statusFilter = searchParams.get('status');
    const limitParam = Number(searchParams.get('limit') || '0');
    const limitClause =
      Number.isFinite(limitParam) && limitParam > 0
        ? `LIMIT ${Math.min(Math.trunc(limitParam), 5000)}`
        : '';

    const params: any[] = [];
    const clauses: string[] = ['1=1'];
    if (idParam && /^\d+$/.test(idParam.trim())) {
      params.push(Number(idParam.trim()));
      clauses.push(`p.id = $${params.length}`);
    }
    if (refParam && refParam.trim()) {
      params.push(refParam.trim());
      clauses.push(`(LOWER(COALESCE(p."refNumber", '')) = LOWER($${params.length}) OR LOWER(COALESCE(p."dossierData"->>'RefNumber', '')) = LOWER($${params.length}))`);
    }
    if (searchParam && searchParam.trim()) {
      params.push(`%${searchParam.trim()}%`);
      clauses.push(`(p.title ILIKE $${params.length} OR p.address ILIKE $${params.length} OR COALESCE(p."propertyName", '') ILIKE $${params.length})`);
    }
    if (statusFilter && statusFilter !== 'all') {
      params.push(statusFilter);
      clauses.push(`p."publishStatus" = $${params.length}`);
    }
    const whereSql = clauses.join(' AND ');

    const rows = await query(
      `
      SELECT
        p.*,
        loc.name AS loc_name,
        loc.city AS loc_city,
        loc.state AS loc_state,
        pt.name AS pt_name,
        proj.name AS proj_name,
        proj.developer AS proj_developer,
        imgs.urls AS all_images
      FROM "Property" p
      LEFT JOIN "Location" loc ON p."locationId" = loc.id
      LEFT JOIN "PropertyType" pt ON p."propertyTypeId" = pt.id
      LEFT JOIN "Project" proj ON p."projectId" = proj.id
      LEFT JOIN LATERAL (
        SELECT array_agg(url ORDER BY "sortOrder" ASC) AS urls
        FROM "PropertyImage"
        WHERE "propertyId" = p.id
      ) imgs ON true
      WHERE ${whereSql}
      ORDER BY p."createdAt" DESC
      ${limitClause};
      `,
      params
    );

    const properties = rows.map((p: any) => {
      const { cleanDescription, dossier: embeddedDossier } = parseDossierData(
        p.description || '',
        p.title
      );
      const dossier: Record<string, any> = {
        ...(typeof p.dossierData === 'object' && p.dossierData !== null ? p.dossierData : {}),
        ...(embeddedDossier || {})
      };

      const resolvedPrice = resolvePropertyPrice(p, dossier);
      const locality =
        pickFirstNonEmpty(dossier.LocationName, p.loc_name, p.address?.split(',')?.[0]) || '';
      const geo = resolveCityAndState({
        city: dossier.CityName || p.loc_city,
        state: dossier.StateName || p.loc_state,
        locality,
        address: p.address,
        title: p.title
      });
      const locationText = cleanPropertyLocationText(p.address, {
        city: geo.city,
        locality,
        title: p.title
      });

      const images: string[] = Array.isArray(p.all_images)
        ? p.all_images.filter((u: any) => typeof u === 'string' && u.trim().length > 0)
        : [];

      const ownerName = pickFirstNonEmpty(p.ownerName, dossier.OwnerName, dossier.CustomerFullName);
      const ownerMobile = pickFirstNonEmpty(p.ownerMobile, dossier.OwnerMobile, dossier.CustomerMobile);
      const ownerEmail = pickFirstNonEmpty(p.ownerEmail, dossier.OwnerEmail, dossier.CustomerEmail);

      const employeeName = pickFirstNonEmpty(p.employeeName, dossier.EmployeeName);
      const employeeMobile = pickFirstNonEmpty(p.employeeMobile, dossier.EmployeeMobile);
      const employeeEmail = pickFirstNonEmpty(p.employeeEmail, dossier.EmployeeEmail);
      const ext = extractExtendedFields({ ...p, dossier });

      return {
        ...p,
        ...ext,
        name: p.title,
        slug: p.slug || getPropertySlug({ id: p.id, name: p.title, locality }),
        locality,
        city: geo.city,
        state: geo.state,
        country: geo.country,
        location: locationText,
        description: cleanDescription || p.description || '',
        priceRaw: resolvedPrice.numPrice,
        priceFormatted: resolvedPrice.formattedPrice,
        priceSuffix: resolvedPrice.priceSuffix,
        ownerName,
        ownerMobile,
        ownerEmail,
        employeeName,
        employeeMobile,
        employeeEmail,
        images,
        dossier
      };
    });

    return NextResponse.json({
      success: true,
      count: properties.length,
      properties
    });
  } catch (error: any) {
    console.error('GET /api/properties/export error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to export properties' },
      { status: 500 }
    );
  }
}
