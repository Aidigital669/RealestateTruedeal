import { parseIndianPriceToNumber } from './price-utils';
import { parseDossierData } from './dossier-parser';

export interface ExtendedPropertyFields {
  // Overview & Identification
  propertyName: string;
  buildingName: string;
  societyName: string;
  flatNo: string;
  propertyAge: string;
  availabilityStatus: string;
  transactionClassification: string;
  refNumber: string;

  // Location & Vicinity Details
  locality: string;
  landmark: string;
  street: string;
  city: string;
  state: string;
  latitude: string;
  longitude: string;

  // Area & Spatial Measurements
  builtupArea: string;
  superArea: string;
  plotArea: string;
  minArea: string;
  maxArea: string;
  areaUnit: string;
  hwd: string;

  // Commercial & Financial Terms
  ratePsf: string;
  monthlyRent: string;
  securityDeposit: string;
  maintenanceCharges: string;
  propertyTax: string;
  roi: string;
  rentStartDate: string;
  lockinPeriod: string;
  leasePeriod: string;

  // Unit Specifications & Features
  furnishing: string;
  floor: string;
  facing: string;
  parking: string;
  bathrooms: string;
  uniqueFeature: string;
  searchKeywords: string;
  isFeatured: boolean;

  // CRM / Owner & Advisor Attribution
  branchName: string;
  sourceName: string;
  ownerName: string;
  ownerMobile: string;
  ownerEmail: string;
  employeeName: string;
  employeeMobile: string;
  employeeEmail: string;
}

export const EMPTY_EXTENDED_FIELDS: ExtendedPropertyFields = {
  propertyName: '',
  buildingName: '',
  societyName: '',
  flatNo: '',
  propertyAge: '',
  availabilityStatus: '',
  transactionClassification: '',
  refNumber: '',

  locality: '',
  landmark: '',
  street: '',
  city: '',
  state: '',
  latitude: '',
  longitude: '',

  builtupArea: '',
  superArea: '',
  plotArea: '',
  minArea: '',
  maxArea: '',
  areaUnit: 'Sq.Ft.',
  hwd: '',

  ratePsf: '',
  monthlyRent: '',
  securityDeposit: '',
  maintenanceCharges: '',
  propertyTax: '',
  roi: '',
  rentStartDate: '',
  lockinPeriod: '',
  leasePeriod: '',

  furnishing: '',
  floor: '',
  facing: '',
  parking: '',
  bathrooms: '',
  uniqueFeature: '',
  searchKeywords: '',
  isFeatured: true,

  branchName: '',
  sourceName: '',
  ownerName: '',
  ownerMobile: '',
  ownerEmail: '',
  employeeName: '',
  employeeMobile: '',
  employeeEmail: ''
};

function parseDescriptionKeyMap(description: string): Record<string, string> {
  const map: Record<string, string> = {};
  if (!description) return map;
  const { cleanDescription } = parseDossierData(description);
  const cleaned = cleanDescription || description.replace(/<!--\s*DOSSIER_DATA:[\s\S]*?-->/g, '');

  const refMatch = cleaned.match(/\[\s*Ref\s*:\s*([^\]]+)\]/i);
  if (refMatch && refMatch[1]) {
    map['ref'] = refMatch[1].trim();
  }

  const recordKv = (rawKey: string, rawVal: string) => {
    const k = rawKey.replace(/^[#*\-•\s]+/, '').trim().toLowerCase();
    const v = rawVal.trim();
    if (!k || !v) return;
    if (k === 'landmark, city') {
      const parts = v.split(',').map((s) => s.trim()).filter(Boolean);
      if (parts[0] && !map['landmark']) map['landmark'] = parts[0];
      if (parts[1] && !map['city']) map['city'] = parts[1];
      return;
    }
    if (k === 'unique feature') {
      map[k] = map[k] ? `${map[k]} | ${v}` : v;
      return;
    }
    if (!map[k]) map[k] = v;
  };

  for (const rawLine of cleaned.split('\n')) {
    const line = rawLine.replace(/^[#*\-•\s]+/, '').trim();
    if (!line) continue;

    if (line.includes('|')) {
      const segments = line.split('|').map((s) => s.replace(/^[#*\-•\s]+/, '').trim()).filter(Boolean);
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const colonIdx = seg.indexOf(':');
        if (colonIdx > 0 && colonIdx < 45) {
          recordKv(seg.slice(0, colonIdx), seg.slice(colonIdx + 1));
        } else if (i + 1 < segments.length && !segments[i + 1].includes(':')) {
          const lowSeg = seg.toLowerCase();
          if (lowSeg === 'project name' || lowSeg === 'building name' || lowSeg === 'society name') {
            recordKv(lowSeg, segments[i + 1]);
            i++;
          }
        }
      }
      continue;
    }

    const colonIdx = line.indexOf(':');
    if (colonIdx > 0 && colonIdx < 45) {
      recordKv(line.slice(0, colonIdx), line.slice(colonIdx + 1));
    }
  }
  return map;
}

function pickStr(...vals: any[]): string {
  for (const v of vals) {
    if (v === null || v === undefined) continue;
    const s = String(v).trim();
    if (s !== '' && s.toLowerCase() !== 'null' && s.toLowerCase() !== 'undefined') {
      return s;
    }
  }
  return '';
}

/**
 * Extracts all editable specification fields from a hydrated admin/CRM property record,
 * checking direct PostgreSQL columns first, then JSONB/embedded dossier, then joined tables & description lines.
 */
export function extractExtendedFields(property: any): ExtendedPropertyFields {
  if (!property) return { ...EMPTY_EXTENDED_FIELDS };
  const { dossier: embeddedDossier } = parseDossierData(String(property.description || ''));
  const d = {
    ...embeddedDossier,
    ...(property.dossierData && typeof property.dossierData === 'object' ? property.dossierData : {}),
    ...(property.dossier && typeof property.dossier === 'object' ? property.dossier : {})
  } as Record<string, any>;
  const lineMap = parseDescriptionKeyMap(String(property.description || ''));
  const addressParts = String(property.location || property.address || '')
    .split(/[,–-]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const projNameFallback =
    property.proj_name && !/^anv\s+ree?alty\s+project$/i.test(String(property.proj_name).trim())
      ? property.proj_name
      : '';

  return {
    propertyName: pickStr(
      property.propertyName,
      d.PropertyName,
      lineMap['project name'],
      lineMap['property name'],
      lineMap['project / property name'],
      projNameFallback
    ),
    buildingName: pickStr(property.buildingName, d.BuildingName, lineMap['building name'], lineMap['building']),
    societyName: pickStr(d.SocietyName, lineMap['society name'], lineMap['society']),
    flatNo: pickStr(d.FlatNo, lineMap['unit no.'], lineMap['unit no'], lineMap['flat no'], lineMap['shop no'], lineMap['office no']),
    propertyAge: pickStr(property.propertyAge, d.PropertyAge, lineMap['property age'], lineMap['age']),
    availabilityStatus: pickStr(property.availabilityStatus, d.Status, lineMap['availability status'], lineMap['status'], property.status),
    transactionClassification: pickStr(
      property.transactionClassification,
      d.TransactionName,
      lineMap['transaction classification'],
      lineMap['transaction']
    ),
    refNumber: pickStr(property.refNumber, d.RefNumber, lineMap['ref'], lineMap['ref no'], lineMap['reference']),

    locality: pickStr(d.LocationName, property.loc_name, property.locality, lineMap['locality'], addressParts[0]),
    landmark: pickStr(d.Landmark, lineMap['landmark']),
    street: pickStr(d.Street, lineMap['street'], lineMap['road']),
    city: pickStr(d.CityName, lineMap['city'], addressParts[1], property.loc_city),
    state: pickStr(d.StateName, lineMap['state'], property.loc_state),
    latitude: pickStr(property.latitude, d.latitude),
    longitude: pickStr(property.longitude, d.longitude),

    builtupArea: pickStr(d.BuiltAreaName, property.builtupArea, lineMap['built-up area'], lineMap['builtup area']),
    superArea: pickStr(d.SuperAreaName, property.saleableArea, lineMap['super area'], lineMap['super built-up area'], lineMap['saleable area']),
    plotArea: pickStr(d.PlotSizeName, property.plotArea, lineMap['plot size'], lineMap['plot size / land area'], lineMap['plot area']),
    minArea: pickStr(d.MinAreaName, property.minArea, lineMap['minimum area']),
    maxArea: pickStr(d.MaxAreaName, property.maxArea, lineMap['maximum area']),
    areaUnit: pickStr(property.areaUnit, d.AreaUnit, 'Sq.Ft.'),
    hwd: pickStr(d.HWD, lineMap['h : w : d']),

    ratePsf: pickStr(d.PricePerUnitArea, property.ratePsf, lineMap['price per sq.ft.'], lineMap['rate psf']),
    monthlyRent: pickStr(d.RentPM, property.monthlyRent, property.rent, lineMap['monthly rent'], lineMap['rent']),
    securityDeposit: pickStr(d.DepositePrice, property.securityDeposit, lineMap['security deposit'], lineMap['deposit']),
    maintenanceCharges: pickStr(property.maintenanceCharges, d.MaintainCharges, lineMap['maintenance charges'], lineMap['maintenance']),
    propertyTax: pickStr(property.propertyTax, d.PropertyTax, lineMap['property tax']),
    roi: pickStr(property.roi, d.ROI, lineMap['roi'], lineMap['roi %']),
    rentStartDate: pickStr(property.rentStartDate, d.RentStartDate, lineMap['rent start date']),
    lockinPeriod: pickStr(property.lockinPeriod, d.LockinPeriod, lineMap['lock-in period'], lineMap['lockin period']),
    leasePeriod: pickStr(property.leasePeriod, d.LeasePeriod, lineMap['lease period']),

    furnishing: pickStr(property.furnishing, d.FurnishingName, lineMap['furnishing'], lineMap['furnishing status']),
    floor: pickStr(property.floor, d.FloorNumber, lineMap['floor'], lineMap['floor number']),
    facing: pickStr(property.facing, d.FacingText, lineMap['facing'], lineMap['facing direction']),
    parking: pickStr(d.ParkingDetails, property.parking, lineMap['parking'], lineMap['parking details']),
    bathrooms: pickStr(property.bathrooms, lineMap['bathrooms'], lineMap['washrooms']),
    uniqueFeature: pickStr(d.UniqueFeature, lineMap['unique feature']),
    searchKeywords: pickStr(property.searchKeywords, d.SearchKeyword, lineMap['search keywords']),
    isFeatured: property.isFeatured === undefined ? true : Boolean(property.isFeatured),

    branchName: pickStr(property.branchName, d.BranchName, lineMap['branch name']),
    sourceName: pickStr(property.sourceName, d.SourceName, lineMap['source']),
    ownerName: pickStr(property.ownerName, property.customerName, d.OwnerName, d.CustomerFullName),
    ownerMobile: pickStr(property.ownerMobile, property.customerMobile, d.OwnerMobile, d.CustomerMobile),
    ownerEmail: pickStr(property.ownerEmail, property.customerEmail, d.OwnerEmail, d.CustomerEmail),
    employeeName: pickStr(property.employeeName, d.EmployeeName),
    employeeMobile: pickStr(property.employeeMobile, d.EmployeeMobile),
    employeeEmail: pickStr(property.employeeEmail, d.EmployeeEmail)
  };
}

function extractFirstNumber(val: any): number | null {
  if (val === null || val === undefined) return null;
  const s = String(val).replace(/,/g, '').trim();
  if (!s) return null;
  const m = s.match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = parseFloat(m[0]);
  return Number.isFinite(n) ? n : null;
}

function extractFirstInt(val: any): number | null {
  const n = extractFirstNumber(val);
  return n !== null ? Math.trunc(n) : null;
}

/**
 * Builds normalized dossier keys synchronized with ExtendedPropertyFields so frontend
 * renders edited values identically across cards, search, and detail dossier tabs.
 */
export function buildExtendedDossierPatch(body: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  const setIfDefined = (targetKey: string, ...bodyKeys: string[]) => {
    for (const k of bodyKeys) {
      if (body[k] !== undefined) {
        out[targetKey] = body[k] === null ? '' : String(body[k]).trim();
        return;
      }
    }
  };

  setIfDefined('PropertyName', 'propertyName', 'PropertyName');
  setIfDefined('BuildingName', 'buildingName', 'BuildingName');
  setIfDefined('SocietyName', 'societyName', 'SocietyName');
  setIfDefined('FlatNo', 'flatNo', 'FlatNo', 'unitNo');
  setIfDefined('PropertyAge', 'propertyAge', 'PropertyAge');
  setIfDefined('Status', 'availabilityStatus', 'Status');
  setIfDefined('TransactionName', 'transactionClassification', 'TransactionName');
  setIfDefined('RefNumber', 'refNumber', 'RefNumber');

  setIfDefined('LocationName', 'locality', 'LocationName');
  setIfDefined('Landmark', 'landmark', 'Landmark');
  setIfDefined('Street', 'street', 'Street');
  setIfDefined('CityName', 'city', 'CityName');
  setIfDefined('StateName', 'state', 'StateName');
  if (body.address !== undefined || body.location !== undefined) {
    out.AddressName = String(body.address ?? body.location ?? '').trim();
  }

  setIfDefined('BuiltAreaName', 'builtupArea', 'BuiltAreaName');
  setIfDefined('SuperAreaName', 'superArea', 'saleableArea', 'SuperAreaName');
  setIfDefined('PlotSizeName', 'plotArea', 'PlotSizeName');
  setIfDefined('MinAreaName', 'minArea', 'MinAreaName');
  setIfDefined('MaxAreaName', 'maxArea', 'MaxAreaName');
  setIfDefined('AreaUnit', 'areaUnit', 'AreaUnit');
  setIfDefined('HWD', 'hwd', 'HWD');

  setIfDefined('PricePerUnitArea', 'ratePsf', 'PricePerUnitArea');
  setIfDefined('RentPM', 'monthlyRent', 'RentPM');
  setIfDefined('DepositePrice', 'securityDeposit', 'DepositePrice');
  setIfDefined('MaintainCharges', 'maintenanceCharges', 'MaintainCharges');
  setIfDefined('PropertyTax', 'propertyTax', 'PropertyTax');
  setIfDefined('ROI', 'roi', 'ROI');
  setIfDefined('RentStartDate', 'rentStartDate', 'RentStartDate');
  setIfDefined('LockinPeriod', 'lockinPeriod', 'LockinPeriod');
  setIfDefined('LeasePeriod', 'leasePeriod', 'LeasePeriod');

  setIfDefined('FurnishingName', 'furnishing', 'FurnishingName');
  setIfDefined('FloorNumber', 'floor', 'FloorNumber');
  setIfDefined('FacingText', 'facing', 'FacingText');
  setIfDefined('ParkingDetails', 'parking', 'ParkingDetails');
  setIfDefined('UniqueFeature', 'uniqueFeature', 'UniqueFeature');
  setIfDefined('SearchKeyword', 'searchKeywords', 'SearchKeyword');

  setIfDefined('BranchName', 'branchName', 'BranchName');
  setIfDefined('SourceName', 'sourceName', 'SourceName');
  setIfDefined('CustomerFullName', 'ownerName', 'customerName', 'CustomerFullName');
  setIfDefined('CustomerMobile', 'ownerMobile', 'customerMobile', 'CustomerMobile');
  setIfDefined('CustomerEmail', 'ownerEmail', 'customerEmail', 'CustomerEmail');
  setIfDefined('EmployeeName', 'employeeName', 'EmployeeName');
  setIfDefined('EmployeeMobile', 'employeeMobile', 'EmployeeMobile');
  setIfDefined('EmployeeEmail', 'employeeEmail', 'EmployeeEmail');

  if (body.carpetArea !== undefined || body.sqft !== undefined) {
    const rawC = String(body.carpetArea ?? body.sqft ?? '').trim();
    if (rawC) {
      out.CarpetAreaName = rawC.toLowerCase().includes('sq') ? rawC : `${rawC} Sq.Ft.`;
    }
  }

  return out;
}

/**
 * Populates direct PostgreSQL "Property" column updates from incoming Admin/CRM payload.
 */
export function applyExtendedSqlColumns(
  body: Record<string, any>,
  colUpdates: Map<string, any>
): void {
  const setText = (col: string, ...keys: string[]) => {
    for (const k of keys) {
      if (body[k] !== undefined) {
        const s = body[k] === null ? '' : String(body[k]).trim();
        colUpdates.set(col, s || null);
        return;
      }
    }
  };

  const setNum = (col: string, isPrice: boolean, ...keys: string[]) => {
    for (const k of keys) {
      if (body[k] !== undefined) {
        const raw = body[k];
        if (raw === null || String(raw).trim() === '') {
          colUpdates.set(col, null);
        } else if (isPrice) {
          const parsed = parseIndianPriceToNumber(raw);
          colUpdates.set(col, parsed !== null ? parsed : extractFirstNumber(raw));
        } else {
          colUpdates.set(col, extractFirstNumber(raw));
        }
        return;
      }
    }
  };

  const setInt = (col: string, ...keys: string[]) => {
    for (const k of keys) {
      if (body[k] !== undefined) {
        const raw = body[k];
        if (raw === null || String(raw).trim() === '') {
          colUpdates.set(col, null);
        } else {
          colUpdates.set(col, extractFirstInt(raw));
        }
        return;
      }
    }
  };

  setText('"propertyName"', 'propertyName', 'PropertyName');
  setText('"buildingName"', 'buildingName', 'BuildingName');
  setText('"propertyAge"', 'propertyAge', 'PropertyAge');
  setText('"possessionName"', 'possession', 'possessionName', 'PossessionName');
  setText('"availabilityStatus"', 'availabilityStatus', 'Status');
  setText('"transactionClassification"', 'transactionClassification', 'TransactionName');
  setText('"refNumber"', 'refNumber', 'RefNumber');
  setText('"areaUnit"', 'areaUnit', 'AreaUnit');
  setText('"maintenanceCharges"', 'maintenanceCharges', 'MaintainCharges');
  setText('"propertyTax"', 'propertyTax', 'PropertyTax');
  setText('roi', 'roi', 'ROI');
  setText('"rentStartDate"', 'rentStartDate', 'RentStartDate');
  setText('"lockinPeriod"', 'lockinPeriod', 'LockinPeriod');
  setText('"leasePeriod"', 'leasePeriod', 'LeasePeriod');
  setText('furnishing', 'furnishing', 'FurnishingName');
  setText('floor', 'floor', 'FloorNumber');
  setText('facing', 'facing', 'FacingText');
  setText('"searchKeywords"', 'searchKeywords', 'SearchKeyword');
  setText('"branchName"', 'branchName', 'BranchName');
  setText('"sourceName"', 'sourceName', 'SourceName');
  setText('"ownerName"', 'ownerName', 'customerName', 'CustomerFullName');
  setText('"ownerMobile"', 'ownerMobile', 'customerMobile', 'CustomerMobile');
  setText('"ownerEmail"', 'ownerEmail', 'customerEmail', 'CustomerEmail');
  setText('"employeeName"', 'employeeName', 'EmployeeName');
  setText('"employeeMobile"', 'employeeMobile', 'EmployeeMobile');
  setText('"employeeEmail"', 'employeeEmail', 'EmployeeEmail');

  setNum('"builtupArea"', false, 'builtupArea', 'BuiltAreaName');
  setNum('"saleableArea"', false, 'superArea', 'saleableArea', 'SuperAreaName');
  setNum('"plotArea"', false, 'plotArea', 'PlotSizeName');
  setNum('"minArea"', false, 'minArea', 'MinAreaName');
  setNum('"maxArea"', false, 'maxArea', 'MaxAreaName');
  setNum('"ratePsf"', true, 'ratePsf', 'PricePerUnitArea');
  setNum('"securityDeposit"', true, 'securityDeposit', 'DepositePrice');
  setNum('latitude', false, 'latitude');
  setNum('longitude', false, 'longitude');

  setInt('parking', 'parking', 'ParkingDetails');
  setInt('bathrooms', 'bathrooms');

  if (body.isFeatured !== undefined) {
    colUpdates.set('"isFeatured"', Boolean(body.isFeatured));
  }
}

// ==================== DYNAMIC DB SCHEMA SUPPORT ====================

export type DynamicFieldInputKind =
  | 'text'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'date'
  | 'json'
  | 'array';

export interface DynamicSchemaColumn {
  columnName: string;
  label: string;
  dataType: string;
  udtName: string;
  inputKind: DynamicFieldInputKind;
  isNullable: boolean;
}

/**
 * Known columns on PostgreSQL "Property" that already have dedicated controls
 * or are relational/system columns managed automatically. Any column outside
 * this set is automatically surfaced as an editable schema field.
 */
export const MANAGED_PROPERTY_COLUMNS: ReadonlySet<string> = new Set([
  'id',
  'slug',
  'title',
  'description',
  'address',
  'price',
  'rent',
  'monthlyRent',
  'carpetArea',
  'builtupArea',
  'saleableArea',
  'plotArea',
  'minArea',
  'maxArea',
  'areaUnit',
  'bedrooms',
  'bathrooms',
  'floor',
  'furnishing',
  'parking',
  'facing',
  'propertyAge',
  'transactionClassification',
  'possessionName',
  'availabilityStatus',
  'status',
  'publishStatus',
  'isFeatured',
  'listingType',
  'configuration',
  'videoUrl',
  'refNumber',
  'propertyName',
  'buildingName',
  'ratePsf',
  'securityDeposit',
  'maintenanceCharges',
  'propertyTax',
  'roi',
  'rentStartDate',
  'lockinPeriod',
  'leasePeriod',
  'searchKeywords',
  'branchName',
  'sourceName',
  'ownerName',
  'ownerMobile',
  'ownerEmail',
  'employeeName',
  'employeeMobile',
  'employeeEmail',
  'latitude',
  'longitude',
  'locationId',
  'projectId',
  'propertyTypeId',
  'dossierData',
  'rawExcelId',
  'createdAt',
  'updatedAt'
]);

/**
 * Converts camelCase, PascalCase, or snake_case PostgreSQL column names into clean labels.
 */
export function formatColumnLabel(columnName: string): string {
  return String(columnName || '')
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Extracts stringified values for dynamically detected DB columns from a property object.
 */
export function extractDynamicColumnValues(
  property: any,
  columns: DynamicSchemaColumn[]
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!columns || columns.length === 0) return out;
  const dossier =
    property?.dossier && typeof property.dossier === 'object'
      ? property.dossier
      : property?.dossierData && typeof property.dossierData === 'object'
        ? property.dossierData
        : {};

  for (const col of columns) {
    const raw =
      property?.[col.columnName] !== undefined
        ? property[col.columnName]
        : property?.customSchemaFields?.[col.columnName] !== undefined
          ? property.customSchemaFields[col.columnName]
          : dossier?.[col.columnName];

    if (raw === null || raw === undefined) {
      out[col.columnName] = '';
    } else if (col.inputKind === 'boolean') {
      out[col.columnName] = raw === true || String(raw).toLowerCase() === 'true' ? 'true' : raw === false || String(raw).toLowerCase() === 'false' ? 'false' : '';
    } else if (col.inputKind === 'date' && raw instanceof Date) {
      out[col.columnName] = raw.toISOString().slice(0, 10);
    } else if (col.inputKind === 'date' && typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw)) {
      out[col.columnName] = raw.slice(0, 10);
    } else if (col.inputKind === 'array' && Array.isArray(raw)) {
      out[col.columnName] = raw.join(', ');
    } else if (typeof raw === 'object') {
      try {
        out[col.columnName] = JSON.stringify(raw);
      } catch {
        out[col.columnName] = String(raw);
      }
    } else {
      out[col.columnName] = String(raw);
    }
  }
  return out;
}

// ==================== DETAIL PAGE PER-FIELD HIDER ====================

export interface HideableFieldGroup {
  id: string;
  title: string;
  fields: string[];
}

/**
 * Exact catalog of every field and block rendered on the public Property Detail page
 * so admins and sales reps can hide or show any individual field per property.
 */
export const DETAIL_PAGE_HIDEABLE_GROUPS: HideableFieldGroup[] = [
  {
    id: 'overview',
    title: 'Property Overview & Identification',
    fields: [
      'Developer / Brand',
      'Property Title',
      'Transaction Type',
      'Property Type',
      'Project / Property Name',
      'Unit / Flat No.',
      'Available Units',
      'Building Name',
      'Society Name',
      'Property Age',
      'Possession Status',
      'Availability Status',
      'Transaction Classification'
    ]
  },
  {
    id: 'location',
    title: 'Location & Vicinity Details',
    fields: ['Locality', 'Landmark', 'Street', 'City', 'State', 'Full Address']
  },
  {
    id: 'area',
    title: 'Area & Spatial Measurements',
    fields: [
      'Carpet Area',
      'Built-up Area',
      'Super Built-up Area',
      'Plot Size / Land Area',
      'Minimum Area',
      'Maximum Area',
      'Dimensions (H : W : D)'
    ]
  },
  {
    id: 'financial',
    title: 'Commercial & Financial Terms',
    fields: [
      'Expected Price',
      'Price Per Sq.Ft.',
      'Monthly Rent',
      'Security Deposit',
      'Maintenance Charges',
      'Property Tax',
      'ROI (Yield %)',
      'Rent Start Date',
      'Lock-in Period',
      'Lease Period'
    ]
  },
  {
    id: 'specs',
    title: 'Unit Specifications, Narrative & Tags',
    fields: [
      'Furnishing Status',
      'Floor Number',
      'Facing Direction',
      'Parking Details',
      'Suitable For',
      'Unique Feature',
      'Description & Remarks',
      'Key Highlights & Overview Notes',
      'Tags'
    ]
  }
];

/**
 * Maps ExtendedPropertyFields keys to the exact public Property Detail page label
 * for inline Hide/Show buttons inside the All Specs & Fields editor.
 */
export const EXTENDED_KEY_TO_HIDE_LABEL: Partial<Record<keyof ExtendedPropertyFields, string>> = {
  propertyName: 'Project / Property Name',
  buildingName: 'Building Name',
  societyName: 'Society Name',
  flatNo: 'Unit / Flat No.',
  propertyAge: 'Property Age',
  availabilityStatus: 'Availability Status',
  transactionClassification: 'Transaction Classification',
  locality: 'Locality',
  landmark: 'Landmark',
  street: 'Street',
  city: 'City',
  state: 'State',
  builtupArea: 'Built-up Area',
  superArea: 'Super Built-up Area',
  plotArea: 'Plot Size / Land Area',
  minArea: 'Minimum Area',
  maxArea: 'Maximum Area',
  hwd: 'Dimensions (H : W : D)',
  ratePsf: 'Price Per Sq.Ft.',
  monthlyRent: 'Monthly Rent',
  securityDeposit: 'Security Deposit',
  maintenanceCharges: 'Maintenance Charges',
  propertyTax: 'Property Tax',
  roi: 'ROI (Yield %)',
  rentStartDate: 'Rent Start Date',
  lockinPeriod: 'Lock-in Period',
  leasePeriod: 'Lease Period',
  furnishing: 'Furnishing Status',
  floor: 'Floor Number',
  facing: 'Facing Direction',
  parking: 'Parking Details',
  uniqueFeature: 'Unique Feature',
  searchKeywords: 'Tags'
};

export function normalizeHiddenFieldsList(input: any): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    const clean = String(item || '').trim();
    const low = clean.toLowerCase();
    if (clean && !seen.has(low)) {
      seen.add(low);
      out.push(clean);
    }
  }
  return out;
}

export function toggleHiddenFieldValue(current: string[], label: string): string[] {
  const clean = String(label || '').trim();
  if (!clean) return current;
  const low = clean.toLowerCase();
  const exists = current.some((x) => x.toLowerCase() === low);
  if (exists) {
    return current.filter((x) => x.toLowerCase() !== low);
  }
  return [...current, clean];
}
