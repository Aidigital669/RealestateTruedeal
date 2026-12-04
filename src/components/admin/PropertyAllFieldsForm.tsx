'use client';

import React, { useState, useEffect } from 'react';
import {
  Building2,
  MapPin,
  Maximize2,
  IndianRupee,
  Sliders,
  Database,
  ChevronDown,
  Search,
  Eye,
  EyeOff,
  RotateCcw
} from 'lucide-react';
import {
  ExtendedPropertyFields,
  DynamicSchemaColumn,
  DETAIL_PAGE_HIDEABLE_GROUPS,
  EXTENDED_KEY_TO_HIDE_LABEL,
  toggleHiddenFieldValue
} from '@/lib/property-fields-sync';

interface FieldSpec {
  key: keyof ExtendedPropertyFields;
  label: string;
  placeholder?: string;
  listId?: string;
  colSpan?: 'full' | 'normal';
}

interface SectionGroup {
  id: string;
  title: string;
  icon: React.ReactNode;
  fields: FieldSpec[];
}

const SECTION_GROUPS: SectionGroup[] = [
  {
    id: 'overview',
    title: 'Property Overview & Identification',
    icon: <Building2 className="w-3.5 h-3.5 text-amber-600" />,
    fields: [
      { key: 'propertyName', label: 'Project / Property Name', placeholder: 'e.g. The Opus 1' },
      { key: 'buildingName', label: 'Building Name', placeholder: 'e.g. Near Mahindra Company / Business Bay' },
      { key: 'societyName', label: 'Society Name', placeholder: 'e.g. Magarpatta Cybercity' },
      { key: 'flatNo', label: 'Unit / Flat No.', placeholder: 'e.g. 303, 304' },
      { key: 'propertyAge', label: 'Property Age', placeholder: 'e.g. New / 2 Years' },
      { key: 'availabilityStatus', label: 'Availability Status', placeholder: 'e.g. Available / Leased / Sold', listId: 'avail-status-opts' },
      { key: 'transactionClassification', label: 'Transaction Classification', placeholder: 'e.g. New / Resale / Pre Lease/Pre Rented', listId: 'tx-class-opts' },
      { key: 'refNumber', label: 'Reference / SKU No.', placeholder: 'e.g. TD-2026-001' }
    ]
  },
  {
    id: 'location',
    title: 'Location & Vicinity Details',
    icon: <MapPin className="w-3.5 h-3.5 text-amber-600" />,
    fields: [
      { key: 'locality', label: 'Locality', placeholder: 'e.g. Hinjewadi / Baner / Kharadi' },
      { key: 'landmark', label: 'Landmark', placeholder: 'e.g. Phase 3, 4 km from Tech Mahindra' },
      { key: 'street', label: 'Street', placeholder: 'e.g. JM Road / High Street' },
      { key: 'city', label: 'City', placeholder: 'e.g. Pune(West) / Pune(East) / Mumbai', listId: 'city-opts' },
      { key: 'state', label: 'State', placeholder: 'e.g. Maharashtra' },
      { key: 'latitude', label: 'Latitude', placeholder: 'e.g. 18.5913' },
      { key: 'longitude', label: 'Longitude', placeholder: 'e.g. 73.7389' }
    ]
  },
  {
    id: 'area',
    title: 'Area & Spatial Measurements',
    icon: <Maximize2 className="w-3.5 h-3.5 text-amber-600" />,
    fields: [
      { key: 'builtupArea', label: 'Built-up Area', placeholder: 'e.g. 2000 Sq.Ft.' },
      { key: 'superArea', label: 'Super Built-up Area', placeholder: 'e.g. 2400 Sq.Ft.' },
      { key: 'plotArea', label: 'Plot Size / Land Area', placeholder: 'e.g. 6500 Sq.Ft.' },
      { key: 'minArea', label: 'Minimum Area', placeholder: 'e.g. 1000 Sq.Ft.' },
      { key: 'maxArea', label: 'Maximum Area', placeholder: 'e.g. 5000 Sq.Ft.' },
      { key: 'areaUnit', label: 'Area Unit', placeholder: 'Sq.Ft.' },
      { key: 'hwd', label: 'Dimensions (H : W : D)', placeholder: 'e.g. 14ft Ceiling x 40ft x 60ft', colSpan: 'full' }
    ]
  },
  {
    id: 'financial',
    title: 'Commercial & Financial Terms',
    icon: <IndianRupee className="w-3.5 h-3.5 text-amber-600" />,
    fields: [
      { key: 'ratePsf', label: 'Price Per Sq.Ft.', placeholder: 'e.g. 15000' },
      { key: 'monthlyRent', label: 'Monthly Rent', placeholder: 'e.g. ₹1.20 Lakh' },
      { key: 'securityDeposit', label: 'Security Deposit', placeholder: 'e.g. ₹6.00 Lakh' },
      { key: 'maintenanceCharges', label: 'Maintenance Charges', placeholder: 'e.g. ₹8,500' },
      { key: 'propertyTax', label: 'Property Tax', placeholder: 'e.g. Included / ₹12,000/yr' },
      { key: 'roi', label: 'ROI (Yield %)', placeholder: 'e.g. 7.8%' },
      { key: 'rentStartDate', label: 'Rent Start Date', placeholder: 'e.g. Immediate / 01 Jan 2027' },
      { key: 'lockinPeriod', label: 'Lock-in Period', placeholder: 'e.g. 3 Years' },
      { key: 'leasePeriod', label: 'Lease Period', placeholder: 'e.g. 5 + 4 Years' }
    ]
  },
  {
    id: 'specs',
    title: 'Unit Specifications, Features & CRM Contacts',
    icon: <Sliders className="w-3.5 h-3.5 text-amber-600" />,
    fields: [
      { key: 'furnishing', label: 'Furnishing Status', placeholder: 'e.g. Fully Furnished / Bare Shell / Warm Shell', listId: 'furnish-opts' },
      { key: 'floor', label: 'Floor Number', placeholder: 'e.g. Ground / 4th Floor' },
      { key: 'facing', label: 'Facing Direction', placeholder: 'e.g. East / North-East / Main Road' },
      { key: 'parking', label: 'Parking Spaces / Details', placeholder: 'e.g. 2 Covered Slots' },
      { key: 'bathrooms', label: 'Washrooms / Bathrooms', placeholder: 'e.g. 2' },
      { key: 'searchKeywords', label: 'Search Keywords / Tags', placeholder: 'e.g. IT Park | Corner | Highway Touch' },
      { key: 'uniqueFeature', label: 'Unique Feature', placeholder: 'e.g. Main Road Frontage, 14ft Ceiling Height', colSpan: 'full' },
      { key: 'branchName', label: 'Branch Name', placeholder: 'e.g. Pune Main / Camp Desk' },
      { key: 'sourceName', label: 'Source', placeholder: 'e.g. Direct Mandate / Developer' },
      { key: 'customerName', label: 'Owner / Customer Name', placeholder: 'Confidential owner contact name' },
      { key: 'customerMobile', label: 'Owner / Customer Mobile', placeholder: '+91 ...' },
      { key: 'customerEmail', label: 'Owner / Customer Email', placeholder: 'owner@example.com' },
      { key: 'employeeName', label: 'Assigned Sales Rep Name', placeholder: 'RM / Advisor name' },
      { key: 'employeeMobile', label: 'Assigned Sales Rep Mobile', placeholder: '+91 ...' },
      { key: 'employeeEmail', label: 'Assigned Sales Rep Email', placeholder: 'advisor@anvrealty.com' }
    ]
  }
];

interface PropertyAllFieldsFormProps {
  fields: ExtendedPropertyFields;
  onChange: (next: ExtendedPropertyFields) => void;
  defaultOpenAll?: boolean;
  dynamicColumns?: DynamicSchemaColumn[];
  dynamicValues?: Record<string, string>;
  onDynamicChange?: (next: Record<string, string>) => void;
  hiddenFields?: string[];
  onHiddenFieldsChange?: (next: string[]) => void;
}

/**
 * Fetches live extra columns added to PostgreSQL "Property" table whenever a modal opens.
 */
export function useDynamicPropertySchema(isOpen: boolean): DynamicSchemaColumn[] {
  const [columns, setColumns] = useState<DynamicSchemaColumn[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/api/admin/properties/schema', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.success && Array.isArray(data.extraColumns)) {
          setColumns(data.extraColumns);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen]);

  return columns;
}

export function PropertyAllFieldsForm({
  fields,
  onChange,
  defaultOpenAll = true,
  dynamicColumns = [],
  dynamicValues = {},
  onDynamicChange,
  hiddenFields = [],
  onHiddenFieldsChange
}: PropertyAllFieldsFormProps) {
  const [filterText, setFilterText] = useState('');
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => ({
    overview: defaultOpenAll,
    location: defaultOpenAll,
    area: defaultOpenAll,
    financial: defaultOpenAll,
    specs: defaultOpenAll,
    schema_extra: true
  }));

  const hiddenSet = new Set(hiddenFields.map((x) => x.trim().toLowerCase()));
  const isFieldHidden = (label?: string) => Boolean(label && hiddenSet.has(label.trim().toLowerCase()));
  const handleToggleHide = (label?: string) => {
    if (!label || !onHiddenFieldsChange) return;
    onHiddenFieldsChange(toggleHiddenFieldValue(hiddenFields, label));
  };

  const updateField = <K extends keyof ExtendedPropertyFields>(key: K, val: ExtendedPropertyFields[K]) => {
    onChange({ ...fields, [key]: val });
  };

  const updateDynamicField = (columnName: string, val: string) => {
    if (!onDynamicChange) return;
    onDynamicChange({ ...dynamicValues, [columnName]: val });
  };

  const toggleSection = (id: string) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const q = filterText.trim().toLowerCase();

  return (
    <div className="space-y-3">
      {/* Shared Datalists */}
      <datalist id="avail-status-opts">
        <option value="Available" />
        <option value="Ready to Move" />
        <option value="Leased" />
        <option value="Sold" />
        <option value="On Hold" />
      </datalist>
      <datalist id="tx-class-opts">
        <option value="New" />
        <option value="Resale" />
        <option value="Pre Launch" />
        <option value="Pre Lease/Pre Rented" />
        <option value="Individual" />
        <option value="Individual/Company" />
        <option value="Group Booking" />
      </datalist>
      <datalist id="city-opts">
        <option value="Pune(West)" />
        <option value="Pune(East)" />
        <option value="Pune(North)" />
        <option value="Pune(South)" />
        <option value="Pune(All)" />
        <option value="Mumbai" />
        <option value="Dubai" />
      </datalist>
      <datalist id="furnish-opts">
        <option value="Fully Furnished" />
        <option value="Semi-Furnished" />
        <option value="Warm Shell" />
        <option value="Bare Shell" />
        <option value="Unfurnished" />
      </datalist>

      {/* Quick Filter Bar */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Quick filter fields (e.g. building, street, roi, city, floor, owner...)"
            className="w-full pl-8 pr-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
          />
        </div>
        <button
          type="button"
          onClick={() => updateField('isFeatured', !fields.isFeatured)}
          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition cursor-pointer shrink-0 ${
            fields.isFeatured
              ? 'bg-amber-100 border-amber-400 text-amber-950'
              : 'bg-white border-zinc-200 text-zinc-600'
          }`}
        >
          {fields.isFeatured ? '★ Featured' : '☆ Not Featured'}
        </button>
      </div>

      {/* Collapsible Field Groups */}
      {SECTION_GROUPS.map((sec) => {
        const visibleFields = q
          ? sec.fields.filter(
              (f) =>
                f.label.toLowerCase().includes(q) ||
                String(f.key).toLowerCase().includes(q) ||
                String(fields[f.key] ?? '').toLowerCase().includes(q)
            )
          : sec.fields;
        if (visibleFields.length === 0) return null;
        const isOpen = q ? true : Boolean(openSections[sec.id]);

        return (
          <div key={sec.id} className="bg-zinc-50/80 border border-zinc-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection(sec.id)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-left bg-white/80 hover:bg-zinc-100/70 transition cursor-pointer border-b border-zinc-200/70"
            >
              <span className="flex items-center gap-2 text-xs font-bold text-zinc-900 uppercase tracking-wide">
                {sec.icon}
                <span>{sec.title}</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-zinc-500 transition-transform ${isOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {isOpen && (
              <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {visibleFields.map((f) => {
                  const hideLabel = EXTENDED_KEY_TO_HIDE_LABEL[f.key];
                  const hidden = isFieldHidden(hideLabel);
                  return (
                    <div
                      key={String(f.key)}
                      className={f.colSpan === 'full' ? 'sm:col-span-2' : ''}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className={`font-semibold text-[11px] ${hidden ? 'text-rose-700 line-through' : 'text-zinc-700'}`}>
                          {f.label}
                        </label>
                        {hideLabel && onHiddenFieldsChange && (
                          <button
                            type="button"
                            onClick={() => handleToggleHide(hideLabel)}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border transition cursor-pointer shrink-0 ${
                              hidden
                                ? 'bg-rose-50 text-rose-700 border-rose-300'
                                : 'bg-white text-zinc-500 border-zinc-200 hover:text-zinc-800 hover:bg-zinc-50'
                            }`}
                            title={hidden ? `Show "${hideLabel}" on public Property Detail page` : `Hide "${hideLabel}" on public Property Detail page`}
                          >
                            {hidden ? <EyeOff className="w-2.5 h-2.5" /> : <Eye className="w-2.5 h-2.5" />}
                            <span>{hidden ? 'Hidden' : 'Hide'}</span>
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        list={f.listId}
                        value={String(fields[f.key] ?? '')}
                        onChange={(e) => updateField(f.key, e.target.value)}
                        placeholder={f.placeholder}
                        className={`w-full px-3 py-1.5 border rounded-lg text-xs text-zinc-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 transition ${
                          hidden ? 'bg-rose-50/40 border-rose-200 opacity-75' : 'bg-white border-zinc-200'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {/* Auto-Detected Database Schema Fields */}
      {(() => {
        const filteredDynCols = q
          ? dynamicColumns.filter(
              (c) =>
                c.label.toLowerCase().includes(q) ||
                c.columnName.toLowerCase().includes(q) ||
                String(dynamicValues[c.columnName] ?? '').toLowerCase().includes(q)
            )
          : dynamicColumns;

        if (filteredDynCols.length === 0 && dynamicColumns.length > 0 && q) return null;

        const isSchemaOpen = q ? true : Boolean(openSections.schema_extra);
        return (
          <div className="bg-amber-50/40 border border-amber-200/80 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('schema_extra')}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-left bg-white/90 hover:bg-amber-50/50 transition cursor-pointer border-b border-amber-200/60"
            >
              <span className="flex items-center gap-2 text-xs font-bold text-zinc-900 uppercase tracking-wide">
                <Database className="w-3.5 h-3.5 text-amber-600" />
                <span>New Database Schema Fields (Auto-Detected)</span>
                <span className="px-1.5 py-0.5 text-[10px] font-extrabold rounded-full bg-amber-100 text-amber-900 normal-case">
                  {dynamicColumns.length}
                </span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-zinc-500 transition-transform ${isSchemaOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {isSchemaOpen && (
              <div className="p-3.5">
                {filteredDynCols.length === 0 ? (
                  <p className="text-[11px] text-zinc-500 leading-relaxed">
                    Schema sync active — any new column added to PostgreSQL <code className="px-1 py-0.5 bg-white border border-zinc-200 rounded text-zinc-700">"Property"</code> table is automatically detected and rendered here as an editable field across both Admin and Sales dashboards.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {filteredDynCols.map((col) => {
                      const val = dynamicValues[col.columnName] ?? '';
                      const dynHidden = isFieldHidden(col.label);
                      return (
                        <div
                          key={col.columnName}
                          className={col.inputKind === 'json' ? 'sm:col-span-2' : ''}
                        >
                          <div className="flex items-center justify-between font-semibold text-zinc-700 mb-1 text-[11px] gap-2">
                            <span className={dynHidden ? 'text-rose-700 line-through' : ''}>{col.label}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[10px] font-mono text-zinc-400 font-normal">
                                {col.columnName} · {col.dataType}
                              </span>
                              {onHiddenFieldsChange && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleHide(col.label)}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border transition cursor-pointer ${
                                    dynHidden
                                      ? 'bg-rose-50 text-rose-700 border-rose-300'
                                      : 'bg-white text-zinc-500 border-zinc-200 hover:text-zinc-800 hover:bg-zinc-50'
                                  }`}
                                >
                                  {dynHidden ? <EyeOff className="w-2.5 h-2.5" /> : <Eye className="w-2.5 h-2.5" />}
                                  <span>{dynHidden ? 'Hidden' : 'Hide'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                          {col.inputKind === 'boolean' ? (
                            <select
                              value={val}
                              onChange={(e) => updateDynamicField(col.columnName, e.target.value)}
                              className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs text-zinc-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 transition"
                            >
                              <option value="">Not Set</option>
                              <option value="true">Yes (True)</option>
                              <option value="false">No (False)</option>
                            </select>
                          ) : col.inputKind === 'json' ? (
                            <textarea
                              rows={2}
                              value={val}
                              onChange={(e) => updateDynamicField(col.columnName, e.target.value)}
                              placeholder={`Enter ${col.label} JSON or text`}
                              className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs font-mono text-zinc-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 transition"
                            />
                          ) : col.inputKind === 'date' ? (
                            <input
                              type="date"
                              value={val}
                              onChange={(e) => updateDynamicField(col.columnName, e.target.value)}
                              className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs text-zinc-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 transition"
                            />
                          ) : (
                            <input
                              type={col.inputKind === 'integer' || col.inputKind === 'number' ? 'number' : 'text'}
                              step={col.inputKind === 'number' ? 'any' : col.inputKind === 'integer' ? '1' : undefined}
                              value={val}
                              onChange={(e) => updateDynamicField(col.columnName, e.target.value)}
                              placeholder={
                                col.inputKind === 'array'
                                  ? `Comma-separated values for ${col.label}`
                                  : `Enter ${col.label}`
                              }
                              className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs text-zinc-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 transition"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}

interface PropertyFieldHiderPanelProps {
  hiddenFields: string[];
  onChange: (next: string[]) => void;
  dynamicColumns?: DynamicSchemaColumn[];
  extraCustomLabels?: string[];
}

/**
 * Dedicated per-field visibility controller allowing Admin & Sales users to hide or show
 * any individual field shown on the public Property Detail page.
 */
export function PropertyFieldHiderPanel({
  hiddenFields,
  onChange,
  dynamicColumns = [],
  extraCustomLabels = []
}: PropertyFieldHiderPanelProps) {
  const [search, setSearch] = useState('');
  const hiddenSet = new Set(hiddenFields.map((s) => s.trim().toLowerCase()));
  const isHidden = (label: string) => hiddenSet.has(label.trim().toLowerCase());

  const dynamicLabels = Array.from(
    new Set([
      ...dynamicColumns.map((c) => c.label),
      ...extraCustomLabels
    ])
  ).filter(Boolean);

  const groups = dynamicLabels.length > 0
    ? [
        ...DETAIL_PAGE_HIDEABLE_GROUPS,
        { id: 'dynamic_extra', title: 'Dynamic & Additional Specification Fields', fields: dynamicLabels }
      ]
    : DETAIL_PAGE_HIDEABLE_GROUPS;

  const q = search.trim().toLowerCase();

  const toggleGroupAll = (labels: string[], hideAll: boolean) => {
    const labelLows = new Set(labels.map((l) => l.toLowerCase()));
    if (hideAll) {
      const next = [...hiddenFields];
      for (const l of labels) {
        if (!hiddenSet.has(l.toLowerCase())) next.push(l);
      }
      onChange(next);
    } else {
      onChange(hiddenFields.filter((x) => !labelLows.has(x.trim().toLowerCase())));
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-zinc-50 border border-zinc-200 rounded-xl">
        <div>
          <span className="text-xs font-bold text-zinc-900 flex items-center gap-1.5">
            <EyeOff className="w-3.5 h-3.5 text-rose-600" />
            <span>Per-Field Detail Page Hider ({hiddenFields.length} Hidden)</span>
          </span>
          <p className="text-[11px] text-zinc-500 mt-0.5">
            Click any field below to hide or show it on the public Property Detail page without deleting stored data.
          </p>
        </div>
        {hiddenFields.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 hover:bg-zinc-100 text-[11px] font-bold text-zinc-700 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Show All Fields</span>
          </button>
        )}
      </div>

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search any detail page field to hide (e.g. Locality, Street, Building Name, ROI, Rent)..."
          className="w-full pl-8 pr-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
        />
      </div>

      <div className="space-y-3">
        {groups.map((grp) => {
          const matching = q
            ? grp.fields.filter((f) => f.toLowerCase().includes(q))
            : grp.fields;
          if (matching.length === 0) return null;
          const allInGroupHidden = matching.every((l) => isHidden(l));
          const hiddenInGroupCount = matching.filter((l) => isHidden(l)).length;

          return (
            <div key={grp.id} className="border border-zinc-200 rounded-xl overflow-hidden bg-white">
              <div className="px-3.5 py-2 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between gap-2">
                <span className="text-[11px] font-black text-zinc-900 uppercase tracking-wide flex items-center gap-2">
                  <span>{grp.title}</span>
                  {hiddenInGroupCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold normal-case">
                      {hiddenInGroupCount} hidden
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => toggleGroupAll(matching, !allInGroupHidden)}
                  className="text-[10px] font-bold px-2 py-0.5 rounded border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-700 cursor-pointer shrink-0"
                >
                  {allInGroupHidden ? 'Show Section' : 'Hide Section'}
                </button>
              </div>
              <div className="p-3 flex flex-wrap gap-2">
                {matching.map((label) => {
                  const hidden = isHidden(label);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => onChange(toggleHiddenFieldValue(hiddenFields, label))}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                        hidden
                          ? 'bg-rose-50 text-rose-800 border-rose-300 shadow-2xs line-through'
                          : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                      }`}
                    >
                      {hidden ? (
                        <EyeOff className="w-3 h-3 text-rose-600 shrink-0" />
                      ) : (
                        <Eye className="w-3 h-3 text-emerald-600 shrink-0" />
                      )}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
