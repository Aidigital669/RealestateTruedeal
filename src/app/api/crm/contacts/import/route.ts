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
    const mappingRaw = String(formData.get('columnMapping') || formData.get('mapping') || '{}');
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

    const matrix = XLSX.utils.sheet_to_json<any[]>(workbook.Sheets[firstSheet], { header: 1, defval: '' });
    const firstRowHasPhone =
      Array.isArray(matrix[0]) &&
      matrix[0].some((cell) => isValidE164Phone(toE164Phone(String(cell ?? '').trim())));

    let rawRows: Record<string, any>[];
    if (firstRowHasPhone) {
      // Headerless spreadsheet (e.g. single column of phone numbers starting at row 1)
      rawRows = matrix
        .filter((row) => Array.isArray(row) && row.some((c) => String(c ?? '').trim() !== ''))
        .map((row) => {
          const obj: Record<string, any> = {};
          row.forEach((cell, idx) => {
            obj[`Column_${idx + 1}`] = cell;
          });
          return obj;
        });
    } else {
      rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(workbook.Sheets[firstSheet], { defval: '' });
    }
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
      let rawPhone = String(
        getMappedVal(r, mapping, 'whatsappNumber', [
          'whatsappnumber', 'whatsapp', 'phone', 'mobile', 'mobilenumber', 'phonenumber',
          'contact', 'contactnumber', 'contactno', 'mob', 'ph', 'number', 'numbers', 'tel', 'cell'
        ]) || ''
      ).trim();

      // Flexible fallback: scan all cells in row for any valid phone number if header wasn't standard
      if (!rawPhone || !isValidE164Phone(toE164Phone(rawPhone))) {
        for (const val of Object.values(r)) {
          const cand = String(val ?? '').trim();
          if (cand && isValidE164Phone(toE164Phone(cand))) {
            rawPhone = cand;
            break;
          }
        }
      }

      const e164 = toE164Phone(rawPhone);

      let fullName = String(
        getMappedVal(r, mapping, 'fullName', [
          'fullname', 'name', 'customername', 'contactname', 'customer', 'client', 'buyer', 'lead', 'person', 'firstname'
        ]) || ''
      ).trim();

      // Flexible fallback: use first non-empty text cell that isn't the phone or email; otherwise keep blank ("")
      if (!fullName) {
        for (const [k, val] of Object.entries(r)) {
          const s = String(val ?? '').trim();
          if (!s || s === rawPhone || s.includes('@')) continue;
          if (/^\+?[\d\s\-()]{7,}$/.test(s)) continue;
          if (!k.toLowerCase().includes('consent')) {
            fullName = s;
            break;
          }
        }
      }

      const consentFlag = parseConsentFlag(getMappedVal(r, mapping, 'marketingConsent', ['marketingconsent', 'consent', 'optin', 'permission']));

      let status: 'new' | 'update' | 'invalid' | 'duplicate' | 'missing' = 'new';
      let errorMsg = '';

      if (!rawPhone) {
        status = 'missing';
        errorMsg = 'Missing Phone / WhatsApp Number';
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
        const baseNotes = getMappedVal(r, mapping, 'notes', ['notes', 'remarks', 'comment', 'comments']);
        const extraFields = Object.entries(r)
          .filter(([k, v]) => String(v ?? '').trim() !== '' && !/^(full\s*name|name|whatsapp|phone|mobile|email|city|locality|tags?)$/i.test(k.trim()))
          .map(([k, v]) => `${k}: ${String(v).trim()}`)
          .slice(0, 12);
        const combinedNotes = [baseNotes, extraFields.length ? extraFields.join(' | ') : null].filter(Boolean).join('\n');

        const res = await upsertWhatsAppContact({
          fullName: item.fullName,
          whatsappNumber: item.normalizedPhone,
          email: getMappedVal(r, mapping, 'email', ['email', 'emailaddress', 'mail']),
          city: getMappedVal(r, mapping, 'city', ['city', 'location', 'district']),
          locality: getMappedVal(r, mapping, 'locality', ['locality', 'area', 'sector']),
          propertyType: getMappedVal(r, mapping, 'propertyType', ['propertytype', 'configuration', 'bhk', 'type']),
          propertyPurpose: getMappedVal(r, mapping, 'propertyPurpose', ['propertypurpose', 'purpose']),
          transactionType: getMappedVal(r, mapping, 'transactionType', ['transactiontype', 'leasesale']),
          budgetMin: getMappedVal(r, mapping, 'budgetMin', ['budgetmin', 'minbudget']),
          budgetMax: getMappedVal(r, mapping, 'budgetMax', ['budgetmax', 'maxbudget', 'budget']),
          projectInterest: getMappedVal(r, mapping, 'projectInterest', ['projectinterest', 'project', 'propertyinterest']),
          leadSource: getMappedVal(r, mapping, 'leadSource', ['leadsource', 'source']) || 'Excel Import',
          leadStatus: getMappedVal(r, mapping, 'leadStatus', ['leadstatus', 'status']) || 'New',
          assignedEmployee: getMappedVal(r, mapping, 'assignedEmployee', ['assignedemployee', 'employee', 'assignedto']),
          notes: combinedNotes || null,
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
