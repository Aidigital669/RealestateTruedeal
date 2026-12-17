import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest, logCrmActivity } from '@/lib/crm-api-auth';
import { isValidE164Phone, toE164Phone, upsertWhatsAppContact } from '@/lib/whatsapp-contacts';

export const dynamic = 'force-dynamic';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

function parseConsentFlag(raw: any): boolean {
  const s = String(raw ?? '').trim().toLowerCase();
  return s === 'yes' || s === 'true' || s === '1' || s === 'y' || s === 'opted in' || s === 'opted_in';
}

function getMappedVal(row: Record<string, any>, mapping: Record<string, string>, field: string, aliases: string[]): any {
  const mappedCol = mapping?.[field];
  if (mappedCol && row[mappedCol] !== undefined) return row[mappedCol];
  for (const key of Object.keys(row)) {
    const clean = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (aliases.includes(clean)) return row[key];
  }
  return '';
}

export async function GET(req: NextRequest) {
  try {
    if (!isAuthorizedCrmRequest(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const importId = req.nextUrl.searchParams.get('importId');
    if (importId) {
      const rows = await query(
        `SELECT * FROM whatsapp_contact_import_rows WHERE import_id = $1 ORDER BY row_number ASC LIMIT 500;`,
        [Number(importId)]
      );
      return NextResponse.json({ success: true, rows });
    }

    const imports = await query(
      `SELECT * FROM whatsapp_contact_imports ORDER BY created_at DESC LIMIT 50;`
    );
    return NextResponse.json({ success: true, imports });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to load import history' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    if (!isAuthorizedCrmRequest(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const mode = String(formData.get('mode') || 'preview');
    const file = formData.get('file') as File | null;
    const mappingRaw = String(formData.get('mapping') || '{}');
    const importedBy = String(formData.get('importedBy') || 'CRM Admin');
    let mapping: Record<string, string> = {};
    try {
      mapping = JSON.parse(mappingRaw);
    } catch {}

    if (!file) {
      return NextResponse.json({ success: false, error: 'Spreadsheet file (.xlsx or .csv) is required.' }, { status: 400 });
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ success: false, error: 'File exceeds 5 MB maximum upload limit.' }, { status: 400 });
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      return NextResponse.json({ success: false, error: 'Only .xlsx, .xls, and .csv files are allowed.' }, { status: 400 });
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const workbook = XLSX.read(buf, { type: 'buffer' });
    const firstSheet = workbook.SheetNames[0];
    if (!firstSheet) {
      return NextResponse.json({ success: false, error: 'Spreadsheet contains no worksheets.' }, { status: 400 });
    }

    const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(workbook.Sheets[firstSheet], { defval: '' });
    const headers = rawRows.length > 0 ? Object.keys(rawRows[0]) : [];

    // Load existing E.164 phone numbers for preview & dedup
    const existingRows = await query<{ id: number; whatsapp_number: string; opted_out: boolean }>(
      `SELECT id, whatsapp_number, opted_out FROM whatsapp_contacts;`
    );
    const existingMap = new Map(existingRows.map((r) => [r.whatsapp_number, r]));

    const seenInFile = new Set<string>();
    const analyzedRows: any[] = [];

    let validRows = 0;
    let newContacts = 0;
    let existingContacts = 0;
    let invalidPhones = 0;
    let duplicateInFile = 0;
    let missingMandatory = 0;
    let noConsentRows = 0;

    for (let i = 0; i < rawRows.length; i++) {
      const r = rawRows[i];
      const fullName = String(getMappedVal(r, mapping, 'fullName', ['fullname', 'name', 'customername', 'contactname']) || '').trim();
      const rawPhone = String(getMappedVal(r, mapping, 'whatsappNumber', ['whatsappnumber', 'whatsapp', 'phone', 'mobile', 'mobilenumber', 'phonenumber']) || '').trim();
      const e164 = toE164Phone(rawPhone);
      const consentFlag = parseConsentFlag(getMappedVal(r, mapping, 'marketingConsent', ['marketingconsent', 'consent', 'optin', 'permission']));

      let status: 'new' | 'update' | 'invalid' | 'duplicate' | 'missing' = 'new';
      let errorMsg = '';

      if (!fullName || !rawPhone) {
        status = 'missing';
        errorMsg = !fullName ? 'Missing Full Name' : 'Missing WhatsApp Number';
        missingMandatory++;
      } else if (!isValidE164Phone(e164)) {
        status = 'invalid';
        errorMsg = `Invalid phone number: ${rawPhone}`;
        invalidPhones++;
      } else if (seenInFile.has(e164)) {
        status = 'duplicate';
        errorMsg = `Duplicate phone in file: ${e164}`;
        duplicateInFile++;
      } else {
        seenInFile.add(e164);
        validRows++;
        if (!consentFlag) noConsentRows++;
        if (existingMap.has(e164)) {
          status = 'update';
          existingContacts++;
        } else {
          status = 'new';
          newContacts++;
        }
      }

      analyzedRows.push({
        rowNumber: i + 2,
        fullName,
        rawPhone,
        normalizedPhone: e164,
        marketingConsent: consentFlag,
        status,
        errorMsg,
        raw: r
      });
    }

    if (mode === 'preview') {
      return NextResponse.json({
        success: true,
        mode: 'preview',
        fileName: file.name,
        fileType: ext.toUpperCase(),
        fileSizeBytes: file.size,
        headers,
        summary: {
          totalRows: rawRows.length,
          validRows,
          newContacts,
          existingContacts,
          invalidPhones,
          duplicateInFile,
          missingMandatory,
          noConsentRows
        },
        previewRows: analyzedRows.slice(0, 100)
      });
    }

    // Confirm Mode: Execute idempotent upsert + create audit records
    const batchCode = `IMP-${Date.now().toString(36).toUpperCase()}`;
    const importRec = await queryOne<any>(
      `INSERT INTO whatsapp_contact_imports (
        batch_code, file_name, file_type, file_size_bytes, total_rows, valid_rows,
        new_contacts, updated_contacts, invalid_rows, duplicate_rows,
        missing_mandatory_rows, no_consent_rows, imported_by, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, 0, 0, $7, $8, $9, $10, $11, 'Completed')
      RETURNING *;`,
      [
        batchCode,
        file.name,
        ext.toUpperCase(),
        file.size,
        rawRows.length,
        validRows,
        invalidPhones,
        duplicateInFile,
        missingMandatory,
        noConsentRows,
        importedBy
      ]
    );

    let insertedCount = 0;
    let updatedCount = 0;
    const reportRows: any[] = [];

    for (const item of analyzedRows) {
      if (item.status === 'invalid' || item.status === 'duplicate' || item.status === 'missing') {
        await query(
          `INSERT INTO whatsapp_contact_import_rows (import_id, row_number, raw_data, normalized_phone, action, error_message)
           VALUES ($1, $2, $3, $4, 'skipped', $5);`,
          [importRec.id, item.rowNumber, JSON.stringify(item.raw), item.normalizedPhone || null, item.errorMsg]
        );
        reportRows.push({ rowNumber: item.rowNumber, phone: item.rawPhone, action: 'skipped', error: item.errorMsg });
        continue;
      }

      try {
        const r = item.raw;
        const res = await upsertWhatsAppContact({
          fullName: item.fullName,
          whatsappNumber: item.normalizedPhone,
          email: getMappedVal(r, mapping, 'email', ['email', 'emailaddress']),
          city: getMappedVal(r, mapping, 'city', ['city']),
          locality: getMappedVal(r, mapping, 'locality', ['locality', 'area', 'location']),
          propertyType: getMappedVal(r, mapping, 'propertyType', ['propertytype', 'configuration', 'bhk']),
          propertyPurpose: getMappedVal(r, mapping, 'propertyPurpose', ['propertypurpose', 'purpose']),
          transactionType: getMappedVal(r, mapping, 'transactionType', ['transactiontype', 'leasesale']),
          budgetMin: getMappedVal(r, mapping, 'budgetMin', ['budgetmin', 'minbudget']),
          budgetMax: getMappedVal(r, mapping, 'budgetMax', ['budgetmax', 'maxbudget']),
          projectInterest: getMappedVal(r, mapping, 'projectInterest', ['projectinterest', 'project', 'propertyinterest']),
          leadSource: getMappedVal(r, mapping, 'leadSource', ['leadsource', 'source']) || 'Excel Import',
          leadStatus: getMappedVal(r, mapping, 'leadStatus', ['leadstatus', 'status']) || 'New',
          assignedEmployee: getMappedVal(r, mapping, 'assignedEmployee', ['assignedemployee', 'employee', 'assignedto']),
          notes: getMappedVal(r, mapping, 'notes', ['notes', 'remarks']),
          tags: getMappedVal(r, mapping, 'tags', ['tags', 'tag']),
          // Never auto-subscribe opted-out or unconsented numbers during Excel import
          marketingConsent: item.marketingConsent,
          consentSource: getMappedVal(r, mapping, 'consentSource', ['consentsource']) || `Excel Import (${batchCode})`,
          consentDate: getMappedVal(r, mapping, 'consentDate', ['consentdate']) || undefined,
          actor: importedBy,
          isImport: true,
          explicitConsentUpdate: false
        });

        if (res.action === 'inserted') insertedCount++;
        else updatedCount++;

        await query(
          `INSERT INTO whatsapp_contact_import_rows (import_id, row_number, raw_data, normalized_phone, action, contact_id)
           VALUES ($1, $2, $3, $4, $5, $6);`,
          [importRec.id, item.rowNumber, JSON.stringify(item.raw), item.normalizedPhone, res.action, res.contact.id]
        );
        reportRows.push({
          rowNumber: item.rowNumber,
          phone: item.normalizedPhone,
          name: item.fullName,
          action: res.action,
          error: ''
        });
      } catch (rowErr: any) {
        await query(
          `INSERT INTO whatsapp_contact_import_rows (import_id, row_number, raw_data, normalized_phone, action, error_message)
           VALUES ($1, $2, $3, $4, 'error', $5);`,
          [importRec.id, item.rowNumber, JSON.stringify(item.raw), item.normalizedPhone || null, rowErr?.message || 'Row error']
        );
        reportRows.push({ rowNumber: item.rowNumber, phone: item.rawPhone, action: 'error', error: rowErr?.message });
      }
    }

    await query(
      `UPDATE whatsapp_contact_imports SET new_contacts = $1, updated_contacts = $2 WHERE id = $3;`,
      [insertedCount, updatedCount, importRec.id]
    );

    await logCrmActivity({
      entityType: 'contact_import',
      entityId: importRec.id,
      action: 'excel_import_completed',
      actor: importedBy,
      details: { batchCode, insertedCount, updatedCount, invalidPhones, duplicateInFile }
    });

    return NextResponse.json({
      success: true,
      mode: 'confirm',
      importId: importRec.id,
      batchCode,
      summary: {
        totalRows: rawRows.length,
        insertedCount,
        updatedCount,
        invalidPhones,
        duplicateInFile,
        missingMandatory,
        noConsentRows
      },
      reportRows
    });
  } catch (error: any) {
    console.error('POST /api/crm/contacts/import error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Failed to process spreadsheet import' }, { status: 500 });
  }
}
