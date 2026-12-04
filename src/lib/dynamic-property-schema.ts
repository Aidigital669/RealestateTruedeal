import { query } from './db';
import {
  DynamicFieldInputKind,
  DynamicSchemaColumn,
  MANAGED_PROPERTY_COLUMNS,
  formatColumnLabel
} from './property-fields-sync';

function inferInputKind(dataType: string, udtName: string): DynamicFieldInputKind {
  const dt = (dataType || '').toLowerCase();
  const udt = (udtName || '').toLowerCase();

  if (dt === 'boolean' || udt === 'bool') return 'boolean';
  if (dt === 'integer' || dt === 'smallint' || dt === 'bigint' || /^int[248]$/.test(udt)) {
    return 'integer';
  }
  if (
    dt === 'numeric' ||
    dt === 'decimal' ||
    dt === 'real' ||
    dt === 'double precision' ||
    udt === 'numeric' ||
    /^float[48]$/.test(udt)
  ) {
    return 'number';
  }
  if (dt === 'date' || dt.startsWith('timestamp')) return 'date';
  if (dt === 'json' || dt === 'jsonb' || udt === 'json' || udt === 'jsonb') return 'json';
  if (dt === 'array' || udt.startsWith('_')) return 'array';
  return 'text';
}

/**
 * Introspects PostgreSQL "Property" table live so any newly added column is
 * automatically detected and editable in Admin & Sales dashboards.
 */
export async function getDynamicPropertySchema(): Promise<{
  allColumns: string[];
  extraColumns: DynamicSchemaColumn[];
}> {
  const rows = await query<{
    column_name: string;
    data_type: string;
    udt_name: string;
    is_nullable: string;
  }>(
    `SELECT column_name, data_type, udt_name, is_nullable
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'Property'
     ORDER BY ordinal_position ASC;`
  );

  const allColumns = rows.map((r) => r.column_name);
  const extraColumns: DynamicSchemaColumn[] = rows
    .filter((r) => !MANAGED_PROPERTY_COLUMNS.has(r.column_name))
    .map((r) => ({
      columnName: r.column_name,
      label: formatColumnLabel(r.column_name),
      dataType: r.data_type,
      udtName: r.udt_name,
      inputKind: inferInputKind(r.data_type, r.udt_name),
      isNullable: String(r.is_nullable).toUpperCase() === 'YES'
    }));

  return { allColumns, extraColumns };
}

function coerceDynamicValue(raw: any, col: DynamicSchemaColumn): any {
  const isEmpty = raw === null || raw === undefined || String(raw).trim() === '';

  if (col.inputKind === 'boolean') {
    if (isEmpty) return col.isNullable ? null : false;
    if (typeof raw === 'boolean') return raw;
    const low = String(raw).trim().toLowerCase();
    if (low === 'true' || low === '1' || low === 'yes') return true;
    if (low === 'false' || low === '0' || low === 'no') return false;
    return col.isNullable ? null : false;
  }

  if (col.inputKind === 'integer') {
    if (isEmpty) return null;
    const cleaned = String(raw).replace(/,/g, '').trim();
    const n = parseInt(cleaned, 10);
    return Number.isFinite(n) ? n : null;
  }

  if (col.inputKind === 'number') {
    if (isEmpty) return null;
    const cleaned = String(raw).replace(/,/g, '').trim();
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? n : null;
  }

  if (col.inputKind === 'date') {
    if (isEmpty) return null;
    return String(raw).trim();
  }

  if (col.inputKind === 'json') {
    if (isEmpty) return null;
    if (typeof raw === 'object') return JSON.stringify(raw);
    const trimmed = String(raw).trim();
    try {
      const parsed = JSON.parse(trimmed);
      return JSON.stringify(parsed);
    } catch {
      return JSON.stringify(trimmed);
    }
  }

  if (col.inputKind === 'array') {
    if (isEmpty) return col.isNullable ? null : [];
    if (Array.isArray(raw)) return raw.map((x) => String(x).trim()).filter(Boolean);
    return String(raw)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  return isEmpty ? (col.isNullable ? null : '') : String(raw).trim();
}

/**
 * Safely maps values for newly added database columns (verified against information_schema)
 * into SQL column updates for INSERT / UPDATE statements.
 */
export function applyDynamicExtraColumns(
  body: Record<string, any>,
  colUpdates: Map<string, any>,
  extraColumns: DynamicSchemaColumn[]
): void {
  if (!extraColumns || extraColumns.length === 0) return;
  const bag =
    body.customSchemaFields && typeof body.customSchemaFields === 'object'
      ? body.customSchemaFields
      : {};

  for (const col of extraColumns) {
    let hasValue = false;
    let rawVal: any;
    if (Object.prototype.hasOwnProperty.call(bag, col.columnName)) {
      hasValue = true;
      rawVal = bag[col.columnName];
    } else if (Object.prototype.hasOwnProperty.call(body, col.columnName)) {
      hasValue = true;
      rawVal = body[col.columnName];
    }

    if (!hasValue) continue;
    const safeIdent = `"${col.columnName.replace(/"/g, '""')}"`;
    colUpdates.set(safeIdent, coerceDynamicValue(rawVal, col));
  }
}
