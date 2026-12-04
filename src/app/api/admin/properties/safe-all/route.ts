import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { query } from '@/lib/db';
import { parseDossierData, embedDossierData } from '@/lib/dossier-parser';
import { clearPropertyCache } from '@/lib/property-data';

export const dynamic = 'force-dynamic';

/**
 * Bulk-marks all (or targeted) properties as SAFE (`isSafe: true/false`) across both
 * `"dossierData"` JSONB and embedded `[DOSSIER_DATA]` in `description`.
 */
export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const targetSafe = body?.isSafe === undefined ? true : Boolean(body.isSafe);
    const rawIds: number[] | null = Array.isArray(body?.propertyIds)
      ? body.propertyIds
          .map((x: any) => Number(x))
          .filter((n: number) => Number.isFinite(n) && n > 0)
      : null;

    const rows =
      rawIds && rawIds.length > 0
        ? await query<{ id: number; description: string | null; dossierData: any }>(
            `SELECT id, description, "dossierData" FROM "Property" WHERE id = ANY($1::int[]);`,
            [rawIds]
          )
        : await query<{ id: number; description: string | null; dossierData: any }>(
            `SELECT id, description, "dossierData" FROM "Property";`
          );

    const idsToUpdate: number[] = [];
    const dossiersToUpdate: string[] = [];
    const descsToUpdate: string[] = [];

    for (const row of rows) {
      const { cleanDescription, dossier: embedded } = parseDossierData(row.description || '');
      const jsonDossier =
        row.dossierData && typeof row.dossierData === 'object' ? row.dossierData : {};
      const merged = {
        ...jsonDossier,
        ...embedded
      };

      const currentlySafe = Boolean(merged.isSafe);
      const hasEmbeddedMismatch = Boolean(embedded?.isSafe) !== targetSafe;
      const hasJsonMismatch = Boolean(jsonDossier?.isSafe) !== targetSafe;

      if (currentlySafe === targetSafe && !hasEmbeddedMismatch && !hasJsonMismatch) {
        continue;
      }

      const nextDossier = {
        ...merged,
        isSafe: targetSafe
      };
      const nextDesc = embedDossierData(cleanDescription || row.description || '', nextDossier);

      idsToUpdate.push(Number(row.id));
      dossiersToUpdate.push(JSON.stringify(nextDossier));
      descsToUpdate.push(nextDesc);
    }

    const CHUNK_SIZE = 400;
    for (let i = 0; i < idsToUpdate.length; i += CHUNK_SIZE) {
      const idSlice = idsToUpdate.slice(i, i + CHUNK_SIZE);
      const dossierSlice = dossiersToUpdate.slice(i, i + CHUNK_SIZE);
      const descSlice = descsToUpdate.slice(i, i + CHUNK_SIZE);

      await query(
        `UPDATE "Property" AS p
         SET
           "dossierData" = u.dossier_json,
           description = u.desc_text,
           "updatedAt" = NOW()
         FROM unnest($1::int[], $2::jsonb[], $3::text[]) AS u(id, dossier_json, desc_text)
         WHERE p.id = u.id;`,
        [idSlice, dossierSlice, descSlice]
      );
    }

    clearPropertyCache();
    try {
      revalidatePath('/admin');
      revalidatePath('/crm');
      revalidatePath('/api/admin/properties');
    } catch {}

    return NextResponse.json({
      success: true,
      isSafe: targetSafe,
      updatedCount: idsToUpdate.length,
      totalCount: rows.length,
      message: targetSafe
        ? `Marked all ${rows.length} properties as SAFE and protected from deletion.`
        : `Removed Safe protection from ${idsToUpdate.length} properties.`
    });
  } catch (error: any) {
    console.error('PATCH /api/admin/properties/safe-all error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update Safe status for properties' },
      { status: 500 }
    );
  }
}
