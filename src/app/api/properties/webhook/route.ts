import { NextRequest, NextResponse } from 'next/server';
import { POST as adminCreateProperty } from '@/app/api/admin/properties/route';

export const dynamic = 'force-dynamic';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key, X-Requested-With'
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

function pick(...vals: any[]) {
  for (const v of vals) {
    if (v !== undefined && v !== null && String(v).trim() !== '') return v;
  }
  return undefined;
}

/**
 * Normalizes snake_case, camelCase, and Excel-style property payloads from n8n / WhatsApp / Zapier
 * into the canonical Admin Add Property payload.
 */
function normalizeAutomationPropertyPayload(raw: Record<string, any>): Record<string, any> {
  const body = raw && typeof raw === 'object' ? raw : {};

  const imageList = Array.isArray(body.images)
    ? body.images
    : Array.isArray(body.photos)
      ? body.photos
      : typeof body.image_urls === 'string'
        ? body.image_urls.split(/[,\n|]+/).map((s: string) => s.trim()).filter(Boolean)
        : undefined;

  const singleImage = pick(body.imageUrl, body.image_url, body.photo_url, body.photoUrl, body.image);

  const locality = pick(body.locality, body.location_name, body.LocationName, body.area);
  const city = pick(body.city, body.city_name, body.CityName);
  const state = pick(body.state, body.state_name, body.StateName);
  const address = pick(
    body.location,
    body.address,
    body.full_address,
    body.AddressName,
    [locality, city, state].filter(Boolean).join(', ')
  );

  const bhkOrConfig = pick(
    body.configuration,
    body.bhk,
    body.property_type,
    body.propertyType,
    body.PropertyTypeName
  );

  const carpetArea = pick(body.carpetArea, body.carpet_area, body.sqft, body.CarpetAreaName);
  const superArea = pick(body.superArea, body.super_area, body.saleableArea, body.saleable_area, body.SuperAreaName);
  const builtupArea = pick(body.builtupArea, body.builtup_area, body.BuiltAreaName);

  const normalized: Record<string, any> = {
    ...body,
    title: pick(body.title, body.Title, body.name, body.property_title),
    listingType: pick(body.listingType, body.listing_type, body.transaction_type, body.Lease_Sale, 'Sale'),
    propertyType: pick(body.propertyType, body.property_type, body.PropertyTypeName, bhkOrConfig),
    configuration: bhkOrConfig,
    bhk: pick(body.bhk, bhkOrConfig),
    developer: pick(body.developer, body.builder, body.builder_name),
    propertyName: pick(body.propertyName, body.property_name, body.project_name, body.project, body.PropertyName),
    buildingName: pick(body.buildingName, body.building_name, body.BuildingName),
    societyName: pick(body.societyName, body.society_name, body.SocietyName),
    flatNo: pick(body.flatNo, body.flat_no, body.unit_no, body.FlatNo),
    availableUnits: pick(body.availableUnits, body.available_units, body.AvailableUnits),
    propertyAge: pick(body.propertyAge, body.property_age, body.PropertyAge),
    availabilityStatus: pick(body.availabilityStatus, body.availability_status, body.Status),
    transactionClassification: pick(
      body.transactionClassification,
      body.transaction_classification,
      body.TransactionName
    ),
    refNumber: pick(body.refNumber, body.ref_number, body.reference_code, body.RefNumber),
    possession: pick(body.possession, body.possessionName, body.possession_status, body.PossessionName),
    status: pick(body.status, body.possession, 'Ready to Move'),
    publishStatus: pick(body.publishStatus, body.publish_status, 'Published'),

    // Location
    locality,
    city,
    state,
    location: address,
    landmark: pick(body.landmark, body.Landmark),
    street: pick(body.street, body.Street),
    latitude: pick(body.latitude, body.lat),
    longitude: pick(body.longitude, body.lng, body.lon),

    // Area
    sqft: pick(body.sqft, carpetArea, superArea, builtupArea),
    carpetArea,
    builtupArea,
    superArea,
    plotArea: pick(body.plotArea, body.plot_area, body.PlotSizeName),
    minArea: pick(body.minArea, body.min_area, body.MinAreaName),
    maxArea: pick(body.maxArea, body.max_area, body.MaxAreaName),
    areaUnit: pick(body.areaUnit, body.area_unit, body.AreaUnit, 'Sq.Ft.'),
    hwd: pick(body.hwd, body.dimensions, body.HWD),

    // Pricing & Financials
    price: pick(body.price, body.expectedPrice, body.expected_price, body.ExpectedPrice, body.monthlyRent, body.rent),
    ratePsf: pick(body.ratePsf, body.rate_psf, body.price_per_sqft, body.PricePerUnitArea),
    monthlyRent: pick(body.monthlyRent, body.monthly_rent, body.rent, body.RentPM),
    securityDeposit: pick(body.securityDeposit, body.security_deposit, body.deposit, body.DepositePrice),
    maintenanceCharges: pick(body.maintenanceCharges, body.maintenance_charges, body.MaintainCharges),
    propertyTax: pick(body.propertyTax, body.property_tax, body.PropertyTax),
    roi: pick(body.roi, body.ROI),
    rentStartDate: pick(body.rentStartDate, body.rent_start_date, body.RentStartDate),
    lockinPeriod: pick(body.lockinPeriod, body.lockin_period, body.LockinPeriod),
    leasePeriod: pick(body.leasePeriod, body.lease_period, body.LeasePeriod),

    // Specs
    furnishing: pick(body.furnishing, body.furnishing_status, body.FurnishingName),
    floor: pick(body.floor, body.floor_number, body.FloorNumber),
    facing: pick(body.facing, body.facing_direction, body.FacingText),
    parking: pick(body.parking, body.parking_details, body.ParkingDetails),
    bathrooms: pick(body.bathrooms, body.washrooms),
    uniqueFeature: pick(body.uniqueFeature, body.unique_feature, body.UniqueFeature),
    searchKeywords: pick(body.searchKeywords, body.search_keywords, body.tags, body.SearchKeyword),

    // Owner & Employee Contacts
    ownerName: pick(body.ownerName, body.owner_name, body.customerName, body.CustomerFullName),
    ownerMobile: pick(body.ownerMobile, body.owner_mobile, body.ownerPhone, body.customerMobile, body.CustomerMobile),
    ownerEmail: pick(body.ownerEmail, body.owner_email, body.customerEmail, body.CustomerEmail),
    employeeName: pick(body.employeeName, body.employee_name, body.EmployeeName),
    employeeMobile: pick(body.employeeMobile, body.employee_mobile, body.EmployeeMobile),
    employeeEmail: pick(body.employeeEmail, body.employee_email, body.EmployeeEmail),
    branchName: pick(body.branchName, body.branch_name, body.BranchName),
    sourceName: pick(body.sourceName, body.source_name, body.source, body.SourceName, 'Automation Webhook'),

    // Media & Narrative
    description: pick(body.description, body.Description, body.remarks, body.notes),
    images: imageList,
    imageUrl: singleImage,
    videoUrl: pick(body.videoUrl, body.video_url),
    reraNumber: pick(body.reraNumber, body.rera_number),
    rpsStatus: pick(body.rpsStatus, body.rps_status),
    legalVettingText: pick(body.legalVettingText, body.legal_vetting_text)
  };

  return normalized;
}

export async function GET() {
  return NextResponse.json(
    {
      success: true,
      service: 'TrueDeal Property Drop Automation Webhook',
      endpoint: 'POST /api/properties/webhook',
      authentication: {
        headers: ['x-api-key: <API_KEY>', 'Authorization: Bearer <API_KEY>'],
        queryOrBodyFallback: ['?api_key=<API_KEY>', 'body.apiKey']
      },
      requiredFields: ['title (string)'],
      allSupportedFields: {
        overviewAndIdentification: [
          'title', 'listingType (Sale | Rent | Joint Development)', 'propertyType / configuration / bhk',
          'propertyName', 'buildingName', 'societyName', 'flatNo', 'availableUnits',
          'propertyAge', 'possession', 'status', 'availabilityStatus', 'transactionClassification', 'refNumber', 'developer'
        ],
        locationAndVicinity: [
          'locality', 'landmark', 'street', 'city', 'state', 'location (full address)', 'latitude', 'longitude'
        ],
        areaMeasurements: [
          'carpetArea / sqft', 'builtupArea', 'superArea', 'plotArea', 'minArea', 'maxArea', 'areaUnit', 'hwd'
        ],
        commercialAndFinancials: [
          'price', 'ratePsf', 'monthlyRent', 'securityDeposit', 'maintenanceCharges', 'propertyTax',
          'roi', 'rentStartDate', 'lockinPeriod', 'leasePeriod', 'reraNumber', 'rpsStatus', 'legalVettingText'
        ],
        unitSpecifications: [
          'furnishing', 'floor', 'facing', 'parking', 'bathrooms', 'uniqueFeature',
          'searchKeywords', 'businessPurposeIds', 'highlights', 'connectivity', 'amenitiesList'
        ],
        ownerAndEmployeeContacts: [
          'ownerName', 'ownerMobile', 'ownerEmail',
          'employeeName', 'employeeMobile', 'employeeEmail',
          'branchName', 'sourceName'
        ],
        mediaAndVisibility: [
          'description', 'imageUrl', 'images (string[])', 'videoUrl', 'publishStatus (Published | Draft)',
          'isFeatured', 'isSafe', 'hideName', 'hidePrice', 'hideDirectContact', 'hideRera'
        ]
      },
      examplePayload: {
        title: '2500 Sq.Ft. Grade-A Commercial Office for Sale in Baner, Pune',
        listingType: 'Sale',
        propertyType: 'Office Space',
        locality: 'Baner',
        city: 'Pune',
        state: 'Maharashtra',
        location: 'High Street Corporate Park, Baner, Pune',
        price: '3.25 Cr',
        carpetArea: '2500',
        superArea: '3400',
        floor: '6th Floor',
        furnishing: 'Fully Furnished',
        parking: '4 Covered',
        possession: 'Immediate Possession',
        ownerName: 'Rajesh Kulkarni',
        ownerMobile: '+91 98220 11223',
        ownerEmail: 'rajesh@example.com',
        employeeName: 'Administrator',
        employeeMobile: '9766137115',
        employeeEmail: 'nikhil@rriddhisiddhi.com',
        sourceName: 'n8n WhatsApp Automation',
        description: 'Corner Grade-A office floor plate with 4 covered car parks.',
        images: ['https://images.unsplash.com/photo-1497366216548-37526070297c?w=1200'],
        publishStatus: 'Published'
      }
    },
    { headers: corsHeaders }
  );
}

export async function POST(req: NextRequest) {
  try {
    let rawBody: any = {};
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: 'Invalid JSON payload' },
        { status: 400, headers: corsHeaders }
      );
    }

    const validSecrets = [
      process.env.PROPERTY_API_KEY,
      process.env.PROPERTY_WEBHOOK_API_KEY,
      process.env.CRM_WEBHOOK_API_KEY
    ]
      .map((k) => String(k || '').trim())
      .filter(Boolean);

    if (validSecrets.length > 0) {
      const headerKey = req.headers.get('x-api-key');
      const authHeader = req.headers.get('authorization');
      const bearerKey = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
      const queryKey = req.nextUrl.searchParams.get('api_key') || req.nextUrl.searchParams.get('apiKey');
      const bodyKey = rawBody?.apiKey || rawBody?.api_key;
      const clientKey = (headerKey || bearerKey || queryKey || bodyKey || '').trim();

      if (!validSecrets.includes(clientKey)) {
        return NextResponse.json(
          { success: false, error: 'Unauthorized: Invalid or missing x-api-key / Bearer token.' },
          { status: 401, headers: corsHeaders }
        );
      }
    }

    const normalized = normalizeAutomationPropertyPayload(rawBody);
    const forwardedReq = new NextRequest(req.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(normalized)
    });

    const res = await adminCreateProperty(forwardedReq);
    const data = await res.json().catch(() => ({ success: false, error: 'Unexpected response' }));
    return NextResponse.json(data, { status: res.status, headers: corsHeaders });
  } catch (error: any) {
    console.error('POST /api/properties/webhook error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to drop property via automation webhook' },
      { status: 500, headers: corsHeaders }
    );
  }
}
