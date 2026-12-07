export interface ResolvedGeoMeta {
  city: string;
  state: string;
  country: string;
  isPune: boolean;
}

const NON_PUNE_CITY_PATTERNS: { pattern: RegExp; city: string; state: string; country: string }[] = [
  { pattern: /\b(?:dubai|jebel ali|nadd al hamar|downtown dubai|business bay|marina|palm jumeirah|uae|united arab emirates)\b/i, city: 'Dubai', state: 'Dubai', country: 'United Arab Emirates' },
  { pattern: /\b(?:abu dhabi|sharjah|ajman|ras al khaimah)\b/i, city: 'Abu Dhabi', state: 'Abu Dhabi', country: 'United Arab Emirates' },
  { pattern: /\b(?:mumbai|bandra|andheri|worli|powai|lower parel|bkc|juhu|dadar|borivali|malad|kandivali|goregaon)\b/i, city: 'Mumbai', state: 'Maharashtra', country: 'India' },
  { pattern: /\b(?:navi mumbai|vashi|kharghar|panvel|belapur)\b/i, city: 'Navi Mumbai', state: 'Maharashtra', country: 'India' },
  { pattern: /\b(?:thane)\b/i, city: 'Thane', state: 'Maharashtra', country: 'India' },
  { pattern: /\b(?:goa|panaji|panjim|calangute|anjuna|candolim|margao|mapusa)\b/i, city: 'Goa', state: 'Goa', country: 'India' },
  { pattern: /\b(?:bengaluru|bangalore|whitefield|indiranagar|koramangala)\b/i, city: 'Bengaluru', state: 'Karnataka', country: 'India' },
  { pattern: /\b(?:hyderabad|gachibowli|hitec city|jubilee hills|banjara hills)\b/i, city: 'Hyderabad', state: 'Telangana', country: 'India' },
  { pattern: /\b(?:nashik|nagpur|aurangabad|chhatrapati sambhajinagar|kolhapur|satara|sangli|solapur|alibaug|lonavala|karjat|mahabaleshwar)\b/i, city: '', state: 'Maharashtra', country: 'India' },
  { pattern: /\b(?:delhi|new delhi|gurgaon|gurugram|noida)\b/i, city: 'Delhi NCR', state: 'Delhi NCR', country: 'India' },
  { pattern: /\b(?:chennai|kolkata|ahmedabad|surat|jaipur|chandigarh|kochi)\b/i, city: '', state: '', country: 'India' }
];

export function isPuneCity(city?: string | null): boolean {
  const c = String(city || '').trim().toLowerCase();
  if (!c) return false;
  return c === 'pune' || c.startsWith('pune(') || c.startsWith('pune ');
}

export function detectNonPuneGeo(...texts: (string | null | undefined)[]): ResolvedGeoMeta | null {
  const combined = texts.filter(Boolean).join(' ').trim();
  if (!combined) return null;

  for (const entry of NON_PUNE_CITY_PATTERNS) {
    if (entry.pattern.test(combined)) {
      const m = combined.match(entry.pattern);
      const matchedName = m ? m[0].trim() : '';
      const city = entry.city || (matchedName ? matchedName.replace(/\b\w/g, (ch) => ch.toUpperCase()) : 'India');
      return {
        city,
        state: entry.state,
        country: entry.country,
        isPune: false
      };
    }
  }
  return null;
}

export function resolveCityAndState(opts: {
  city?: string | null;
  state?: string | null;
  locality?: string | null;
  address?: string | null;
  title?: string | null;
}): ResolvedGeoMeta {
  const rawCity = String(opts.city || '').trim();
  const explicitCity = rawCity.length <= 45 ? rawCity : '';
  const explicitState = String(opts.state || '').trim();

  // If explicit non-Pune city is provided, never fall back to Pune
  if (explicitCity && !isPuneCity(explicitCity)) {
    const inferred = detectNonPuneGeo(explicitCity, opts.address, opts.locality, opts.title);
    return {
      city: explicitCity,
      state: explicitState || inferred?.state || explicitCity,
      country: inferred?.country || (/\b(?:dubai|uae|united arab emirates|abu dhabi|sharjah)\b/i.test(`${explicitCity} ${opts.address || ''}`) ? 'United Arab Emirates' : 'India'),
      isPune: false
    };
  }

  // Even if Location.city says 'Pune' (or is empty), check if locality/address/title is clearly non-Pune (e.g. Dubai)
  const detectedNonPune = detectNonPuneGeo(opts.locality, opts.address, opts.title);
  if (detectedNonPune) {
    return {
      city: detectedNonPune.city,
      state: explicitState && !/^maharashtra$/i.test(explicitState) ? explicitState : detectedNonPune.state,
      country: detectedNonPune.country,
      isPune: false
    };
  }

  return {
    city: explicitCity || 'Pune',
    state: explicitState || 'Maharashtra',
    country: 'India',
    isPune: true
  };
}

/**
 * Removes trailing ", Pune" / ", Pune, Maharashtra" when the property is NOT in Pune.
 */
export function cleanPropertyLocationText(
  rawLocation: string | null | undefined,
  opts: {
    city?: string | null;
    locality?: string | null;
    title?: string | null;
  }
): string {
  const raw = String(rawLocation || '').trim();
  const geo = resolveCityAndState({
    city: opts.city,
    locality: opts.locality,
    address: raw,
    title: opts.title
  });

  if (!raw) {
    const loc = String(opts.locality || '').trim();
    if (!geo.isPune) {
      return [loc, geo.city].filter(Boolean).join(', ') || geo.city;
    }
    return loc ? `${loc}, Pune, Maharashtra` : 'Pune, Maharashtra';
  }

  if (!geo.isPune) {
    const cleaned = raw
      .replace(/,\s*Pune(?:\s*\([^)]*\))?(?:\s*,\s*Maharashtra)?\s*$/i, '')
      .replace(/,\s*Maharashtra\s*$/i, '')
      .trim();
    if (geo.city && geo.city.length <= 40 && !cleaned.toLowerCase().includes(geo.city.toLowerCase())) {
      return `${cleaned}, ${geo.city}`;
    }
    return cleaned;
  }

  return raw;
}
