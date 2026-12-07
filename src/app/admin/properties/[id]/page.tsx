'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  ExternalLink,
  EyeOff,
  FileText,
  Layers,
  Loader2,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Tag,
  User,
  UserCheck,
  Video
} from 'lucide-react';
import { extractExtendedFields } from '@/lib/property-fields-sync';
import { getPropertyUrl } from '@/lib/slug';
import { parseDossierData } from '@/lib/dossier-parser';
import { formatIndianPrice } from '@/lib/price-utils';

interface SchemaColumn {
  columnName: string;
  label: string;
  dataType?: string;
}

const DEFAULT_FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=800';

function displayValue(val: any): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (Array.isArray(val)) {
    const joined = val.map((v) => (typeof v === 'object' ? v?.name || v?.title || '' : String(v))).filter(Boolean).join(', ');
    return joined || '—';
  }
  if (typeof val === 'object') {
    try {
      const s = JSON.stringify(val);
      return s && s !== '{}' ? s : '—';
    } catch {
      return '—';
    }
  }
  const s = String(val).trim();
  if (!s || s.toLowerCase() === 'null' || s.toLowerCase() === 'undefined') return '—';
  return s;
}

export default function AdminInternalPropertyDetailPage() {
  const params = useParams();
  const id = String(params?.id || '');

  const [property, setProperty] = useState<any>(null);
  const [extraSchemaColumns, setExtraSchemaColumns] = useState<SchemaColumn[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [propRes, schemaRes] = await Promise.all([
          fetch(`/api/admin/properties/${encodeURIComponent(id)}`, { cache: 'no-store' }),
          fetch('/api/admin/properties/schema', { cache: 'no-store' }).catch(() => null)
        ]);

        const propData = await propRes.json();
        if (!propRes.ok || !propData?.success || !propData?.property) {
          throw new Error(propData?.error || 'Property not found');
        }

        if (active) {
          setProperty(propData.property);
        }

        if (schemaRes && schemaRes.ok) {
          const schemaData = await schemaRes.json().catch(() => null);
          if (active && schemaData?.success && Array.isArray(schemaData.extraColumns)) {
            setExtraSchemaColumns(schemaData.extraColumns);
          }
        }
      } catch (err: any) {
        if (active) setError(err?.message || 'Failed to load property details');
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [id]);

  const handleCopy = (label: string, text: string) => {
    if (!text || text === '—') return;
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(label);
      setTimeout(() => setCopiedKey(null), 2000);
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#fafafb] flex flex-col items-center justify-center p-6 text-zinc-600 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#b9974f]" />
        <p className="text-sm font-semibold">Loading complete internal property dossier...</p>
      </div>
    );
  }

  if (error || !property) {
    return (
      <div className="min-h-screen bg-[#fafafb] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-200">
          <Building2 className="w-7 h-7" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-zinc-900">Property Not Found</h1>
          <p className="text-xs text-zinc-500 mt-1">{error || 'Unable to load this property.'}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/admin"
            className="px-4 py-2 rounded-xl bg-zinc-900 text-white text-xs font-bold hover:bg-zinc-800 transition"
          >
            Back to Admin
          </Link>
          <Link
            href="/crm"
            className="px-4 py-2 rounded-xl bg-white border border-zinc-200 text-zinc-800 text-xs font-bold hover:bg-zinc-50 transition"
          >
            Back to Sales CRM
          </Link>
        </div>
      </div>
    );
  }

  const ext = extractExtendedFields(property);
  const { cleanDescription, dossier: embeddedDossier } = parseDossierData(
    String(property.description || '')
  );
  const d = {
    ...embeddedDossier,
    ...(property.dossierData && typeof property.dossierData === 'object' ? property.dossierData : {}),
    ...(property.dossier && typeof property.dossier === 'object' ? property.dossier : {})
  } as Record<string, any>;

  const images: string[] =
    Array.isArray(property.images) && property.images.length > 0
      ? property.images
      : property.image
        ? [property.image]
        : [DEFAULT_FALLBACK_IMAGE];

  const hiddenFieldSet = new Set<string>(
    Array.isArray(property.hiddenFields)
      ? property.hiddenFields.map((f: string) => String(f).toLowerCase())
      : []
  );

  const isPubliclyHidden = (label: string, extraFlag?: boolean) =>
    Boolean(extraFlag) || hiddenFieldSet.has(label.toLowerCase());

  const titleText =
    property.realName || property.name || property.title || `Property #${property.id}`;
  const publicUrl = getPropertyUrl({
    id: property.id,
    slug: property.slug,
    name: titleText,
    locality: ext.locality,
    bhk: property.configuration || property.bhk || property.pt_name
  });

  const priceDisplay =
    property.priceFormatted || formatIndianPrice(property.price || d.ExpectedPrice) || 'Price on Request';

  const carpetAreaDisplay =
    d.CarpetAreaName ||
    (property.sqft && String(property.sqft).trim() !== '—' ? String(property.sqft) : '') ||
    property.carpetArea ||
    '';

  const suitableForDisplay = Array.isArray(property.businessPurposes)
    ? property.businessPurposes.map((bp: any) => bp?.name || bp?.title || '').filter(Boolean).join(', ')
    : Array.isArray(d.suitableFor)
      ? d.suitableFor.join(', ')
      : d.suitableFor || '';

  const dynamicSchemaItems = extraSchemaColumns.map((col) => ({
    label: col.label || col.columnName,
    value: displayValue(property[col.columnName])
  }));

  const sections: {
    title: string;
    subtitle: string;
    items: { label: string; value: string; publicHidden?: boolean }[];
  }[] = [
    {
      title: '1. Property Overview & Identification',
      subtitle: 'Core listing identity, classification, and unit tracking',
      items: [
        { label: 'Database ID', value: displayValue(property.id) },
        { label: 'Property Title', value: displayValue(titleText), publicHidden: isPubliclyHidden('Property Title', property.hideName) },
        { label: 'Reference Number', value: displayValue(ext.refNumber) },
        { label: 'Transaction Type', value: displayValue(property.listingType || d.Lease_Sale) },
        { label: 'Property Type / Config', value: displayValue(property.configuration || property.bhk || property.pt_name) },
        { label: 'Project / Property Name', value: displayValue(ext.propertyName) },
        { label: 'Building Name', value: displayValue(ext.buildingName), publicHidden: isPubliclyHidden('Building Name') },
        { label: 'Society Name', value: displayValue(ext.societyName), publicHidden: isPubliclyHidden('Society Name') },
        { label: 'Unit / Flat No.', value: displayValue(ext.flatNo), publicHidden: isPubliclyHidden('Unit / Flat No.') },
        { label: 'Available Units', value: displayValue(property.availableUnits || d.availableUnits || d.AvailableUnits) },
        { label: 'Property Age', value: displayValue(ext.propertyAge), publicHidden: isPubliclyHidden('Property Age') },
        { label: 'Availability Status', value: displayValue(ext.availabilityStatus || property.status) },
        { label: 'Possession Status', value: displayValue(property.possession || d.PossessionName), publicHidden: isPubliclyHidden('Possession Status') },
        { label: 'Transaction Classification', value: displayValue(ext.transactionClassification) }
      ]
    },
    {
      title: '2. Location & Vicinity Details',
      subtitle: 'Address hierarchy and coordinates',
      items: [
        { label: 'Locality', value: displayValue(ext.locality), publicHidden: isPubliclyHidden('Locality') },
        { label: 'Landmark', value: displayValue(ext.landmark), publicHidden: isPubliclyHidden('Landmark') },
        { label: 'Street', value: displayValue(ext.street), publicHidden: isPubliclyHidden('Street') },
        { label: 'City', value: displayValue(ext.city), publicHidden: isPubliclyHidden('City') },
        { label: 'State', value: displayValue(ext.state), publicHidden: isPubliclyHidden('State') },
        { label: 'Full Address', value: displayValue(property.location || property.address || d.AddressName), publicHidden: isPubliclyHidden('Full Address') },
        { label: 'Latitude', value: displayValue(ext.latitude) },
        { label: 'Longitude', value: displayValue(ext.longitude) }
      ]
    },
    {
      title: '3. Area & Spatial Measurements',
      subtitle: 'All spatial metrics and unit dimensions',
      items: [
        { label: 'Carpet Area', value: displayValue(carpetAreaDisplay), publicHidden: isPubliclyHidden('Carpet Area') },
        { label: 'Built-up Area', value: displayValue(ext.builtupArea), publicHidden: isPubliclyHidden('Built-up Area') },
        { label: 'Super Built-up Area', value: displayValue(ext.superArea), publicHidden: isPubliclyHidden('Super Built-up Area') },
        { label: 'Plot Size / Land Area', value: displayValue(ext.plotArea), publicHidden: isPubliclyHidden('Plot Size / Land Area') },
        { label: 'Minimum Area', value: displayValue(ext.minArea), publicHidden: isPubliclyHidden('Minimum Area') },
        { label: 'Maximum Area', value: displayValue(ext.maxArea), publicHidden: isPubliclyHidden('Maximum Area') },
        { label: 'Area Unit', value: displayValue(ext.areaUnit) },
        { label: 'Dimensions (H : W : D)', value: displayValue(ext.hwd), publicHidden: isPubliclyHidden('Dimensions (H : W : D)') }
      ]
    },
    {
      title: '4. Commercial & Financial Terms',
      subtitle: 'Pricing, yield, deposits, lease terms & compliance',
      items: [
        { label: 'Expected Price', value: displayValue(priceDisplay), publicHidden: isPubliclyHidden('Expected Price', property.hidePrice) },
        { label: 'Price Per Sq.Ft.', value: displayValue(ext.ratePsf), publicHidden: isPubliclyHidden('Price Per Sq.Ft.') },
        { label: 'Monthly Rent', value: displayValue(ext.monthlyRent), publicHidden: isPubliclyHidden('Monthly Rent') },
        { label: 'Security Deposit', value: displayValue(ext.securityDeposit), publicHidden: isPubliclyHidden('Security Deposit') },
        { label: 'Maintenance Charges', value: displayValue(ext.maintenanceCharges), publicHidden: isPubliclyHidden('Maintenance Charges') },
        { label: 'Property Tax', value: displayValue(ext.propertyTax), publicHidden: isPubliclyHidden('Property Tax') },
        { label: 'ROI (Yield %)', value: displayValue(ext.roi), publicHidden: isPubliclyHidden('ROI (Yield %)') },
        { label: 'Rent Start Date', value: displayValue(ext.rentStartDate), publicHidden: isPubliclyHidden('Rent Start Date') },
        { label: 'Lock-in Period', value: displayValue(ext.lockinPeriod), publicHidden: isPubliclyHidden('Lock-in Period') },
        { label: 'Lease Period', value: displayValue(ext.leasePeriod), publicHidden: isPubliclyHidden('Lease Period') },
        { label: 'MahaRERA ID', value: displayValue(property.reraNumber), publicHidden: Boolean(property.hideRera) },
        { label: 'Title Clearance / RPS Status', value: displayValue(property.rpsStatus) }
      ]
    },
    {
      title: '5. Unit Specifications, Features & Dynamic Columns',
      subtitle: 'Fixtures, suitability, keywords, and any custom database columns',
      items: [
        { label: 'Furnishing Status', value: displayValue(ext.furnishing), publicHidden: isPubliclyHidden('Furnishing Status') },
        { label: 'Floor Number', value: displayValue(ext.floor), publicHidden: isPubliclyHidden('Floor Number') },
        { label: 'Facing Direction', value: displayValue(ext.facing), publicHidden: isPubliclyHidden('Facing Direction') },
        { label: 'Parking Details', value: displayValue(ext.parking), publicHidden: isPubliclyHidden('Parking Details') },
        { label: 'Bathrooms / Washrooms', value: displayValue(ext.bathrooms) },
        { label: 'Suitable For', value: displayValue(suitableForDisplay), publicHidden: isPubliclyHidden('Suitable For') },
        { label: 'Unique Feature', value: displayValue(ext.uniqueFeature), publicHidden: isPubliclyHidden('Unique Feature') },
        { label: 'Search Keywords', value: displayValue(ext.searchKeywords) },
        { label: 'Featured on Portal', value: ext.isFeatured ? 'Yes' : 'No' },
        { label: 'Created At', value: property.createdAt ? new Date(property.createdAt).toLocaleString('en-IN') : '—' },
        { label: 'Last Updated At', value: property.updatedAt ? new Date(property.updatedAt).toLocaleString('en-IN') : '—' },
        ...dynamicSchemaItems
      ]
    }
  ];

  const highlightsList: string[] = Array.isArray(property.highlights) ? property.highlights : [];
  const connectivityList: string[] = Array.isArray(property.connectivity) ? property.connectivity : [];
  const amenitiesList: any[] = Array.isArray(property.amenitiesList) ? property.amenitiesList : [];

  return (
    <div className="min-h-screen bg-[#fafafb] text-zinc-900 pb-16">
      {/* Top Sticky Internal Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-zinc-200 px-4 sm:px-8 py-3">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/admin"
              className="p-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 transition shrink-0"
              title="Back to Admin Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-md bg-zinc-900 text-amber-400 text-[10px] font-black uppercase tracking-wider">
                  Internal End-to-End Dossier &bull; ID #{property.id}
                </span>
                {ext.refNumber && (
                  <span className="px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-700 border border-zinc-200 text-[10px] font-bold">
                    Ref: {ext.refNumber}
                  </span>
                )}
                {property.isSafe && (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-bold inline-flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-600" />
                    Safe Protected
                  </span>
                )}
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                    property.publishStatus === 'Published'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  {property.publishStatus === 'Published' ? 'Active on Website' : 'Draft'}
                </span>
              </div>
              <h1 className="text-base sm:text-xl font-black text-zinc-950 truncate mt-1">
                {titleText}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <Link
              href="/crm"
              className="px-3 py-2 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-50 text-zinc-700 text-xs font-bold transition"
            >
              Sales CRM
            </Link>
            <Link
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-xl bg-[#b9974f] hover:bg-[#a4823d] text-zinc-950 text-xs font-black transition inline-flex items-center gap-1.5 shadow-xs"
            >
              <span>Public View</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-8 mt-6 space-y-6">
        {/* TOP HERO: GALLERY + CONFIDENTIAL CONTACT & CRM ATTRIBUTION */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Media Showcase */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            <div className="relative h-72 sm:h-96 lg:flex-1 lg:min-h-[380px] rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-200 shadow-sm">
              <Image
                src={failedImages[images[activeImageIdx]] ? DEFAULT_FALLBACK_IMAGE : images[activeImageIdx]}
                alt={titleText}
                fill
                unoptimized
                className="object-cover"
                onError={() => {
                  const u = images[activeImageIdx];
                  if (u) setFailedImages((prev) => ({ ...prev, [u]: true }));
                }}
              />
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveImageIdx((i) => (i === 0 ? images.length - 1 : i - 1))}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveImageIdx((i) => (i === images.length - 1 ? 0 : i + 1))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
              <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-black/75 text-white text-[11px] font-bold">
                Photo {activeImageIdx + 1} of {images.length}
              </div>
              {property.videoUrl && (
                <a
                  href={property.videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-[#b9974f] text-zinc-950 text-xs font-black inline-flex items-center gap-1.5 shadow-md"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Open Video Tour</span>
                </a>
              )}
            </div>

            {images.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {images.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`relative w-20 h-14 rounded-xl overflow-hidden shrink-0 border-2 cursor-pointer transition ${
                      activeImageIdx === idx
                        ? 'border-[#b9974f] ring-2 ring-[#b9974f]/40'
                        : 'border-zinc-200 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <Image
                      src={failedImages[img] ? DEFAULT_FALLBACK_IMAGE : img}
                      alt={`Thumb ${idx + 1}`}
                      fill
                      unoptimized
                      className="object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: CONFIDENTIAL CUSTOMER, OWNER & ADVISOR CONTACT DETAILS */}
          <div className="lg:col-span-5 bg-[#32353A] text-white rounded-2xl p-5 sm:p-6 border border-[#454950] shadow-lg flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-[#454950] pb-3">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-400">
                    Internal Contact &amp; CRM Attribution
                  </span>
                  <h2 className="text-lg font-extrabold text-white mt-0.5">
                    Customer &amp; Advisor Contacts
                  </h2>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[10px] text-zinc-400 uppercase font-bold block">Price</span>
                  <span className="text-base font-black text-amber-400">{priceDisplay}</span>
                </div>
              </div>

              {/* Customer / Owner Box */}
              <div className="p-3.5 rounded-xl bg-[#25282C] border border-[#454950] space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  <User className="w-3.5 h-3.5" />
                  <span>Owner / Customer Contact</span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Customer Name</span>
                    <span className="font-bold text-white text-right">{displayValue(ext.customerName)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Customer Mobile</span>
                    <div className="flex items-center gap-2">
                      {ext.customerMobile ? (
                        <>
                          <a
                            href={`tel:${ext.customerMobile}`}
                            className="font-bold text-emerald-400 hover:underline inline-flex items-center gap-1"
                          >
                            <Phone className="w-3 h-3" />
                            {ext.customerMobile}
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopy('custMobile', ext.customerMobile)}
                            className="p-1 rounded bg-[#32353A] hover:bg-[#3E4248] text-zinc-300 cursor-pointer"
                            title="Copy phone"
                          >
                            {copiedKey === 'custMobile' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          </button>
                        </>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Customer Email</span>
                    {ext.customerEmail ? (
                      <a
                        href={`mailto:${ext.customerEmail}`}
                        className="font-semibold text-amber-300 hover:underline inline-flex items-center gap-1 truncate max-w-[210px]"
                      >
                        <Mail className="w-3 h-3 shrink-0" />
                        <span className="truncate">{ext.customerEmail}</span>
                      </a>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Employee / Advisor Box */}
              <div className="p-3.5 rounded-xl bg-[#25282C] border border-[#454950] space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-400">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Assigned Employee / Advisor</span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Employee Name</span>
                    <span className="font-bold text-white text-right">{displayValue(ext.employeeName)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Employee Mobile</span>
                    {ext.employeeMobile ? (
                      <a
                        href={`tel:${ext.employeeMobile}`}
                        className="font-bold text-emerald-400 hover:underline inline-flex items-center gap-1"
                      >
                        <Phone className="w-3 h-3" />
                        {ext.employeeMobile}
                      </a>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Employee Email</span>
                    {ext.employeeEmail ? (
                      <a
                        href={`mailto:${ext.employeeEmail}`}
                        className="font-semibold text-amber-300 hover:underline inline-flex items-center gap-1 truncate max-w-[210px]"
                      >
                        <Mail className="w-3 h-3 shrink-0" />
                        <span className="truncate">{ext.employeeEmail}</span>
                      </a>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Branch & Source */}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-[#25282C] border border-[#454950]">
                  <span className="text-[10px] text-zinc-400 uppercase font-bold block">Branch Name</span>
                  <span className="font-bold text-white mt-0.5 block truncate">{displayValue(ext.branchName)}</span>
                </div>
                <div className="p-3 rounded-xl bg-[#25282C] border border-[#454950]">
                  <span className="text-[10px] text-zinc-400 uppercase font-bold block">Source Name</span>
                  <span className="font-bold text-white mt-0.5 block truncate">{displayValue(ext.sourceName)}</span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#454950] flex items-center justify-between text-[11px] text-zinc-300">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate max-w-[260px]">
                  {displayValue(ext.locality || property.location)}
                </span>
              </span>
              <span className="font-semibold text-zinc-400 shrink-0">
                {property.hideDirectContact === false ? 'Desk Visible' : 'Desk Hidden'}
              </span>
            </div>
          </div>
        </div>

        {/* ALL 45+ STRUCTURED FIELD SECTIONS */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {sections.map((section, sIdx) => (
            <div
              key={sIdx}
              className={`bg-white rounded-2xl border border-zinc-200 p-5 shadow-xs space-y-3 ${
                sIdx === sections.length - 1 ? 'lg:col-span-2' : ''
              }`}
            >
              <div className="border-b border-zinc-100 pb-2.5">
                <h3 className="text-xs font-black text-zinc-900 uppercase tracking-wider flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 text-[#b9974f]" />
                  <span>{section.title}</span>
                </h3>
                <p className="text-[11px] text-zinc-500 mt-0.5">{section.subtitle}</p>
              </div>

              <div
                className={`divide-y divide-zinc-100 rounded-xl border border-zinc-200 overflow-hidden text-xs ${
                  sIdx === sections.length - 1 ? 'grid grid-cols-1 md:grid-cols-2 md:divide-y-0 md:gap-px md:bg-zinc-100' : ''
                }`}
              >
                {section.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-start justify-between gap-4 px-3.5 py-2.5 bg-white hover:bg-zinc-50/70 transition"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-zinc-500 font-semibold leading-relaxed">
                        {item.label}
                      </span>
                      {item.publicHidden && (
                        <span
                          className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-bold inline-flex items-center gap-0.5 shrink-0"
                          title="Hidden from public detail page"
                        >
                          <EyeOff className="w-2.5 h-2.5" />
                          Public Hidden
                        </span>
                      )}
                    </div>
                    <span
                      className={`font-semibold text-right break-words max-w-[55%] ${
                        item.value === '—' ? 'text-zinc-300 font-normal' : 'text-zinc-900'
                      }`}
                    >
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* DESCRIPTION, HIGHLIGHTS, CONNECTIVITY & AMENITIES */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-zinc-200 p-5 shadow-xs space-y-3">
            <h3 className="text-xs font-black text-zinc-900 uppercase tracking-wider flex items-center gap-2 border-b border-zinc-100 pb-2">
              <FileText className="w-3.5 h-3.5 text-[#b9974f]" />
              <span>Full Description &amp; Internal Remarks</span>
            </h3>
            <div className="text-xs text-zinc-700 whitespace-pre-line leading-relaxed bg-zinc-50 p-4 rounded-xl border border-zinc-100 max-h-80 overflow-y-auto">
              {cleanDescription || property.description || 'No description added.'}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-zinc-200 p-5 shadow-xs space-y-4">
            <h3 className="text-xs font-black text-zinc-900 uppercase tracking-wider flex items-center gap-2 border-b border-zinc-100 pb-2">
              <Sparkles className="w-3.5 h-3.5 text-[#b9974f]" />
              <span>Highlights, Connectivity &amp; Amenities</span>
            </h3>

            {highlightsList.length > 0 && (
              <div>
                <span className="text-[10px] font-bold uppercase text-zinc-400 block mb-1.5">
                  Highlights ({highlightsList.length})
                </span>
                <ul className="space-y-1 text-xs text-zinc-700 list-disc list-inside">
                  {highlightsList.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
            )}

            {connectivityList.length > 0 && (
              <div>
                <span className="text-[10px] font-bold uppercase text-zinc-400 block mb-1.5">
                  Connectivity ({connectivityList.length})
                </span>
                <ul className="space-y-1 text-xs text-zinc-700 list-disc list-inside">
                  {connectivityList.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

            {amenitiesList.length > 0 && (
              <div>
                <span className="text-[10px] font-bold uppercase text-zinc-400 block mb-1.5">
                  Amenities ({amenitiesList.length})
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {amenitiesList.map((a, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-lg bg-zinc-50 border border-zinc-200 text-[11px] font-semibold text-zinc-700 inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      <span>{typeof a === 'string' ? a : a?.title || a?.name}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {highlightsList.length === 0 &&
              connectivityList.length === 0 &&
              amenitiesList.length === 0 && (
                <p className="text-xs text-zinc-400">No highlights, connectivity, or amenities recorded.</p>
              )}
          </div>
        </div>
      </main>
    </div>
  );
}
