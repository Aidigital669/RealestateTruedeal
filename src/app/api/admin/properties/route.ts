import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { query, queryOne } from "@/lib/db";
import { getPurposesForProperties, setPropertyBusinessPurposes } from "@/lib/business-purposes";
import { parseDossierData, embedDossierData } from "@/lib/dossier-parser";
import { parseAndNormalizeVideoUrl } from "@/lib/video-utils";
import { clearPropertyCache } from "@/lib/property-data";
import { processImageListAsync } from "@/lib/image-storage";
import { parseIndianPriceToNumber, formatIndianPrice, resolvePropertyPrice } from "@/lib/price-utils";
import { applyExtendedSqlColumns, buildExtendedDossierPatch, normalizeHiddenFieldsList } from "@/lib/property-fields-sync";
import { getDynamicPropertySchema, applyDynamicExtraColumns } from "@/lib/dynamic-property-schema";
import { resolveCityAndState, cleanPropertyLocationText } from "@/lib/location-city";

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search");

    let sql = `
      SELECT 
        p.*,
        p.title AS name, p.address AS location,
        p."carpetArea" AS sqft,
        p."listingType" as listing_type,
        COALESCE(
          NULLIF(p.configuration, ''), 
          CASE WHEN p.bedrooms IS NOT NULL AND p.bedrooms > 0 THEN p.bedrooms || ' BHK' ELSE pt.name END, 
          'Commercial'
        ) AS bhk,
        loc.name as loc_name,
        loc.city as loc_city,
        loc.state as loc_state,
        pt.name as pt_name,
        proj.name as proj_name,
        proj.developer,
        COALESCE(imgs.urls[1], 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=800') as image,
        imgs.urls as all_images
      FROM "Property" p
      LEFT JOIN "Location" loc ON p."locationId" = loc.id
      LEFT JOIN "PropertyType" pt ON p."propertyTypeId" = pt.id
      LEFT JOIN "Project" proj ON p."projectId" = proj.id
      LEFT JOIN (
        SELECT "propertyId", array_agg(url ORDER BY "sortOrder" ASC) as urls 
        FROM "PropertyImage" 
        GROUP BY "propertyId"
      ) imgs ON imgs."propertyId" = p.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (search) {
      params.push(`%${search}%`);
      sql += ` AND (p.title ILIKE $${params.length} OR p.address ILIKE $${params.length} OR loc.name ILIKE $${params.length})`;
    }

    sql += ` ORDER BY p."createdAt" DESC;`;

    const [properties, { extraColumns: schemaColumns }] = await Promise.all([
      query(sql, params),
      getDynamicPropertySchema()
    ]);
    const propIds = properties.map((p: any) => p.id);
    const purposesMap = await getPurposesForProperties(propIds);

    return NextResponse.json({
      success: true,
      count: properties.length,
      schemaColumns,
      properties: properties.map((p: any) => {
        const assignedPurposes = purposesMap[String(p.id)] || [];
        const rawImages: string[] = (p.all_images && Array.isArray(p.all_images))
          ? p.all_images.filter((u: any) => typeof u === 'string' && u.trim().length > 0)
          : [];
        const images = rawImages.length > 0 ? rawImages : (p.image ? [p.image] : []);
        const { cleanDescription, dossier: embeddedDossier } = parseDossierData(p.description || '');
        const dossier = {
          ...(typeof p.dossierData === 'object' && p.dossierData !== null ? p.dossierData : {}),
          ...embeddedDossier
        };
        const resolvedPrice = resolvePropertyPrice(p, dossier);

        return {
          ...p,
          price: resolvedPrice.numPrice,
          hideName: Boolean(dossier.hideName),
          hidePrice: Boolean(dossier.hidePrice),
          hideRera: Boolean(dossier.hideRera),
          hideComplianceTab: Boolean(dossier.hideComplianceTab),
          hideCostSheet: Boolean(dossier.hideCostSheet),
          hideAmenities: Boolean(dossier.hideAmenities),
          hideHighlights: Boolean(dossier.hideHighlights),
          hideConnectivity: Boolean(dossier.hideConnectivity),
          hideDirectContact: dossier.hideDirectContact === false ? false : true,
          hideBreadcrumbs: dossier.hideBreadcrumbs === undefined ? true : Boolean(dossier.hideBreadcrumbs),
          hiddenFields: normalizeHiddenFieldsList(dossier.hiddenFields),
          customCostSheet: dossier.customCostSheet,
          legalVettingText: dossier.legalVettingText || '',
          isSafe: Boolean(dossier.isSafe),
          description: cleanDescription || p.description || '',
          highlights: dossier.highlights || [],
          connectivity: dossier.connectivity || [],
          amenitiesList: dossier.amenitiesList || [],
          reraNumber: dossier.reraNumber || '',
          possession: dossier.possession || p.status || '',
          availableUnits: dossier.availableUnits || dossier.AvailableUnits || '',
          rpsStatus: dossier.rpsStatus || '',
          images,
          image: images[0] || p.image,
          videoUrl: p.videoUrl ? String(p.videoUrl).trim() : '',
          listingType: p.listingType || p.listing_type || 'Sale',
          businessPurposes: assignedPurposes,
          businessPurposeIds: assignedPurposes.map((bp: any) => bp.id),
          suitableFor: dossier.suitableFor || [],
          dossier,
          priceFormatted: resolvedPrice.formattedPrice,
          priceRaw: resolvedPrice.numPrice,
          priceSuffix: resolvedPrice.priceSuffix
        };
      })
    });
  } catch (error: any) {
    console.error("GET /api/admin/properties error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch properties" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      title, location, developer, price, bhk, configuration, sqft, status, publishStatus, description, imageUrl, images, videoUrl, propertyType, listingType, businessPurposeIds, businessPurposes,
      hideName, hidePrice, hideRera, hideComplianceTab, hideCostSheet, hideAmenities, hideHighlights, hideConnectivity, hideDirectContact, hideBreadcrumbs, customCostSheet, legalVettingText,
      highlights, connectivity, amenitiesList, reraNumber, possession, availableUnits, rpsStatus
    } = body;

    const rawListingType = String(listingType || '').toLowerCase();
    const finalListingType = rawListingType.includes('rent') || rawListingType.includes('lease') ? 'Rent' : 'Sale';

    if (!title || !title.trim()) {
      return NextResponse.json(
        { success: false, error: "Property title is required." },
        { status: 400 }
      );
    }

    const trimmedTitle = title.trim();
    const baseSlug =
      trimmedTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 75) || "property";
    const slug = `${baseSlug}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

    // 1. Resolve Location / Locality
    let locationId = 11; // default fallback (Koregaon Park / Baner)
    const rawLoc = (location || (body.locality ? String(body.locality).trim() : "") || "Baner, Pune").trim();
    const locFirst = (body.locality ? String(body.locality).trim() : "") || rawLoc.split(/[,–-]/)[0].trim();
    const geo = resolveCityAndState({
      city: body.city || body.CityName,
      state: body.state || body.StateName,
      locality: locFirst,
      address: rawLoc,
      title: trimmedTitle
    });

    let matchedLoc = await queryOne(
      `SELECT id FROM "Location" WHERE LOWER(name) = LOWER($1) OR LOWER(name) = LOWER($2) LIMIT 1;`,
      [locFirst, rawLoc]
    );

    if (matchedLoc) {
      locationId = matchedLoc.id;
    } else if (locFirst.length >= 3) {
      // Create new Location record so it immediately becomes a filter option
      const citySlug = geo.city.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "loc";
      const newLocSlug = `${locFirst.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${citySlug}`;
      const createdLoc = await queryOne(
        `INSERT INTO "Location" (name, slug, city, state, country, description, "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
         RETURNING id;`,
        [locFirst, newLocSlug, geo.city, geo.state, geo.country, `Exclusive luxury & commercial corridor in ${locFirst}, ${geo.city}.`]
      );
      if (createdLoc) locationId = createdLoc.id;
    }

    // 2. Resolve PropertyType & Typology / Configuration
    let propertyTypeId = 1; // default fallback
    const rawType = (body.configuration || propertyType || bhk || "").trim();
    const isCommercial = /\b(?:commercial|office|retail|hospital|clinic|showroom|space|warehouse|industrial)\b/i.test(
      trimmedTitle + " " + rawType
    );

    // Try finding exact or slug match in PropertyType
    const cleanSlug = rawType.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    let matchedPT = await queryOne(
      `SELECT id FROM "PropertyType" WHERE LOWER(name) = LOWER($1) OR slug = $2 LIMIT 1;`,
      [rawType, cleanSlug]
    );

    if (!matchedPT && rawType.length >= 3 && !/^\d+\s*bhk$/i.test(rawType)) {
      try {
        matchedPT = await queryOne(
          `INSERT INTO "PropertyType" (name, slug, description, "createdAt", "updatedAt")
           VALUES ($1, $2, $3, NOW(), NOW())
           ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
           RETURNING id;`,
          [
            rawType.charAt(0).toUpperCase() + rawType.slice(1),
            cleanSlug,
            `Exclusive ${rawType} properties in Pune & Mumbai.`
          ]
        );
      } catch (e) {
        console.warn("Could not insert PropertyType:", e);
      }
    }

    if (matchedPT?.id) {
      propertyTypeId = matchedPT.id;
    } else if (isCommercial) {
      const commType = await queryOne(
        `SELECT id FROM "PropertyType" WHERE LOWER(name) LIKE '%commercial%' LIMIT 1;`
      );
      if (commType) {
        propertyTypeId = commType.id;
      }
    } else {
      let matchedPTFallback = await queryOne(
        `SELECT id FROM "PropertyType" WHERE LOWER(name) = LOWER($1) LIMIT 1;`,
        [rawType]
      );
      if (matchedPTFallback) {
        propertyTypeId = matchedPTFallback.id;
      } else if (/\bpenthouse\b/i.test(trimmedTitle + " " + rawType)) {
        const pt = await queryOne(`SELECT id FROM "PropertyType" WHERE LOWER(name) LIKE '%penthouse%' LIMIT 1;`);
        if (pt) propertyTypeId = pt.id;
      } else if (/\bvilla\b/i.test(trimmedTitle + " " + rawType)) {
        const pt = await queryOne(`SELECT id FROM "PropertyType" WHERE LOWER(name) LIKE '%villa%' LIMIT 1;`);
        if (pt) propertyTypeId = pt.id;
      }
    }

    const parsedPrice = parseIndianPriceToNumber(price);
    const numPrice = parsedPrice !== null && parsedPrice >= 0 ? parsedPrice : 0;
    const formattedPriceLabel = numPrice > 0 ? formatIndianPrice(numPrice) : '0';
    const numBedrooms = isCommercial
      ? null
      : (bhk ? parseInt(String(bhk).replace(/[^0-9]/g, ""), 10) || 3 : 3);
    const numArea = sqft ? parseFloat(String(sqft).replace(/[^0-9.]/g, "")) || 1200 : 1200;

    // 3. Resolve Project
    let projectId: number | null = null;
    if (developer && developer.trim()) {
      const proj = await queryOne(
        `SELECT id FROM "Project" WHERE LOWER(developer) = LOWER($1) OR LOWER(name) LIKE $2 LIMIT 1;`,
        [developer.trim(), `%${developer.trim()}%`]
      );
      if (proj) projectId = proj.id;
    }

    const extendedDossierPatch = buildExtendedDossierPatch(body);
    const dossierPayload = {
      ...extendedDossierPatch,
      highlights: Array.isArray(highlights) ? highlights : undefined,
      connectivity: Array.isArray(connectivity) ? connectivity : undefined,
      amenitiesList: Array.isArray(amenitiesList) ? amenitiesList : undefined,
      reraNumber: reraNumber ? String(reraNumber).trim() : undefined,
      possession: possession ? String(possession).trim() : undefined,
      availableUnits: availableUnits !== undefined ? String(availableUnits).trim() : undefined,
      rpsStatus: rpsStatus ? String(rpsStatus).trim() : undefined,
      legalVettingText: legalVettingText ? String(legalVettingText).trim() : undefined,
      hideName: Boolean(hideName),
      hidePrice: Boolean(hidePrice),
      hideRera: Boolean(hideRera),
      hideComplianceTab: Boolean(hideComplianceTab),
      hideCostSheet: Boolean(hideCostSheet),
      hideAmenities: Boolean(hideAmenities),
      hideHighlights: Boolean(hideHighlights),
      hideConnectivity: Boolean(hideConnectivity),
      hideDirectContact: hideDirectContact === false ? false : true,
      hideBreadcrumbs: hideBreadcrumbs === undefined ? true : Boolean(hideBreadcrumbs),
      hiddenFields: Array.isArray(body.hiddenFields) ? normalizeHiddenFieldsList(body.hiddenFields) : undefined,
      suitableFor: Array.isArray(businessPurposeIds) ? businessPurposeIds : (Array.isArray(businessPurposes) ? businessPurposes : undefined),
      customCostSheet: customCostSheet && typeof customCostSheet === 'object' ? customCostSheet : undefined,
      ExpectedPrice: formattedPriceLabel,
      ...(finalListingType === 'Rent' ? { RentPM: formattedPriceLabel } : {}),
    };

    const finalDescription = embedDossierData(
      description || `Exclusive luxury property curated by Anv Reealty in ${locFirst}.`,
      dossierPayload
    );

    const rawVideo = videoUrl ? String(videoUrl).trim() : "";
    const parsedVideo = parseAndNormalizeVideoUrl(rawVideo);
    const cleanVideoUrl = parsedVideo.isValid
      ? (parsedVideo.type === "youtube" || parsedVideo.type === "vimeo" ? parsedVideo.normalizedUrl : parsedVideo.embedUrl || rawVideo)
      : (rawVideo.length > 0 ? rawVideo : null);

    const newProp = await queryOne<any>(`
      INSERT INTO "Property" (
        title, slug, "propertyTypeId", "locationId", "projectId", "listingType", status, "publishStatus",
        description, address, price, rent, "monthlyRent", "dossierData", "carpetArea", "areaUnit", bedrooms, "configuration", "videoUrl", "isFeatured",
        "createdAt", "updatedAt"
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
        NOW(), NOW()
      )
      RETURNING *;
    `, [
      trimmedTitle,
      slug,
      propertyTypeId,
      locationId,
      projectId,
      finalListingType,
      status || "Ready to Move",
      publishStatus || "Published",
      finalDescription,
      cleanPropertyLocationText(location, { city: geo.city, locality: locFirst, title: trimmedTitle }),
      numPrice,
      finalListingType === 'Rent' ? numPrice : null,
      finalListingType === 'Rent' ? numPrice : null,
      JSON.stringify(dossierPayload),
      numArea,
      (body.areaUnit && String(body.areaUnit).trim()) || 'Sq.Ft.',
      numBedrooms,
      rawType || null,
      cleanVideoUrl,
      body.isFeatured !== undefined ? Boolean(body.isFeatured) : true
    ]);

    let finalCreatedProp = newProp;
    if (newProp?.id) {
      const extCols = new Map<string, any>();
      applyExtendedSqlColumns(body, extCols);
      const { extraColumns } = await getDynamicPropertySchema();
      applyDynamicExtraColumns(body, extCols, extraColumns);
      if (extCols.size > 0) {
        const extUpdates: string[] = [];
        const extVals: any[] = [];
        for (const [col, val] of extCols.entries()) {
          extVals.push(val);
          extUpdates.push(`${col} = $${extVals.length}`);
        }
        extVals.push(newProp.id);
        const updatedExt = await queryOne<any>(
          `UPDATE "Property" SET ${extUpdates.join(", ")}, "updatedAt" = NOW() WHERE id = $${extVals.length} RETURNING *;`,
          extVals
        );
        if (updatedExt) finalCreatedProp = updatedExt;
      }
    }

    const rawImagesToInsert: string[] = (Array.isArray(images) && images.length > 0)
      ? images.map((u: any) => String(u || '').trim()).filter((u: string) => u.length > 0)
      : (imageUrl && String(imageUrl).trim().length > 0 ? [String(imageUrl).trim()] : []);

    const imagesToInsert = newProp ? await processImageListAsync(rawImagesToInsert, newProp.id) : rawImagesToInsert;

    if (newProp && imagesToInsert.length > 0) {
      for (let i = 0; i < imagesToInsert.length; i++) {
        await query(`
          INSERT INTO "PropertyImage" ("propertyId", url, "altText", "sortOrder", "isPrimary", "createdAt")
          VALUES ($1, $2, $3, $4, $5, NOW());
        `, [newProp.id, imagesToInsert[i], `${trimmedTitle} - Photo ${i + 1}`, i + 1, i === 0]);
      }
    }

    // Save selected Suitable Business Purposes
    const purposeListToSave = Array.isArray(businessPurposeIds)
      ? businessPurposeIds
      : (Array.isArray(businessPurposes) ? businessPurposes.map((bp: any) => bp.id || bp) : []);

    if (newProp && purposeListToSave.length > 0) {
      await setPropertyBusinessPurposes(newProp.id, purposeListToSave);
    }

    clearPropertyCache();
    try {
      revalidatePath('/', 'layout');
      revalidatePath('/properties', 'layout');
      revalidatePath('/admin');
      revalidatePath('/crm');
      revalidatePath('/api/properties');
      revalidatePath('/api/admin/properties');
    } catch { }

    return NextResponse.json({
      success: true,
      message: `Property "${trimmedTitle}" published to catalog successfully!`,
      property: {
        ...finalCreatedProp,
        priceFormatted: formatIndianPrice(numPrice),
        priceRaw: numPrice,
        listingType: finalListingType,
        businessPurposeIds: purposeListToSave
      }
    }, { status: 201 });
  } catch (error: any) {
    console.error("POST /api/admin/properties error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to create property" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    let keepSafeIds: number[] = [];

    // 1. Check if safe IDs were passed in request body
    try {
      const body = await req.json().catch(() => null);
      if (body?.safeIds && Array.isArray(body.safeIds)) {
        keepSafeIds = body.safeIds
          .map((id: any) => Number(id))
          .filter((id: number) => !isNaN(id) && id > 0);
      }
    } catch (e) { }

    // 2. Also check any property marked as safe in DB
    const allProps = await query(`SELECT id, description, "dossierData" FROM "Property";`);
    for (const p of allProps) {
      const { dossier } = parseDossierData(p.description || '');
      const numId = Number(p.id);
      const isMarkedSafe = Boolean(p.dossierData?.isSafe || dossier.isSafe);
      if (isMarkedSafe && !keepSafeIds.includes(numId)) {
        keepSafeIds.push(numId);
      }
    }

    if (keepSafeIds.length > 0) {
      const safeIdList = keepSafeIds.join(',');

      await query(`DELETE FROM "PropertyImage" WHERE "propertyId" NOT IN (${safeIdList});`).catch(() => { });
      await query(`DELETE FROM "PropertyDocument" WHERE "propertyId" NOT IN (${safeIdList});`).catch(() => { });
      await query(`DELETE FROM "PropertyAmenity" WHERE "propertyId" NOT IN (${safeIdList});`).catch(() => { });
      await query(`DELETE FROM "FeaturedProperty" WHERE "propertyId" NOT IN (${safeIdList});`).catch(() => { });
      await query(`DELETE FROM "BlogProperty" WHERE "propertyId" NOT IN (${safeIdList});`).catch(() => { });
      await query(`UPDATE "WebsiteEnquiry" SET "propertyId" = NULL WHERE "propertyId" NOT IN (${safeIdList});`).catch(() => { });

      const deleted = await query(`DELETE FROM "Property" WHERE id NOT IN (${safeIdList}) RETURNING id;`);
      const count = deleted.length;
      clearPropertyCache();

      return NextResponse.json({
        success: true,
        message: `Deleted ${count} unprotected properties. ${keepSafeIds.length} properties marked as SAFE were preserved and NOT deleted!`,
        deletedCount: count,
        safePreservedCount: keepSafeIds.length
      });
    }

    // No properties marked safe: wipe all
    await query(`DELETE FROM "PropertyImage";`).catch(() => { });
    await query(`DELETE FROM "PropertyDocument";`).catch(() => { });
    await query(`DELETE FROM "PropertyAmenity";`).catch(() => { });
    await query(`DELETE FROM "FeaturedProperty";`).catch(() => { });
    await query(`DELETE FROM "BlogProperty";`).catch(() => { });
    await query(`UPDATE "WebsiteEnquiry" SET "propertyId" = NULL WHERE "propertyId" IS NOT NULL;`).catch(() => { });

    const deleted = await query(`DELETE FROM "Property" RETURNING id;`);
    const count = deleted.length;
    clearPropertyCache();

    return NextResponse.json({
      success: true,
      message: `Successfully deleted all ${count} properties from database.`,
      deletedCount: count,
      safePreservedCount: 0
    });
  } catch (error: any) {
    console.error("DELETE /api/admin/properties error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to delete properties" },
      { status: 500 }
    );
  }
}

