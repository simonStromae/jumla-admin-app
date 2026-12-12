import { NextResponse } from 'next/server';

// CA excluded: Quebec (QC) is French — handled separately via region
const EN_COUNTRIES = new Set([
  'GB','US','AU','NZ','IE','ZA','NG','KE','GH','IN','PK','SG','PH',
  'JM','TT','BB','BZ','BW','ZW','ZM','UG','TZ','LS','SZ','MU','SC','GM',
  'SL','LR','MW','RW','SS','SD','ER','ET','DJ','SO',
]);

const FR_REGIONS = new Set(['QC', 'NB']);

export async function GET(req) {
  const country = req.headers.get('x-vercel-ip-country') ?? '';
  const region = req.headers.get('x-vercel-ip-country-region') ?? '';
  const acceptLang = req.headers.get('accept-language') ?? '';

  const c = country.toUpperCase();
  const r = region.toUpperCase();

  let locale = 'fr';

  if (c === 'CA') {
    // Quebec and New Brunswick are French-speaking provinces
    locale = FR_REGIONS.has(r) ? 'fr' : 'en';
  } else if (EN_COUNTRIES.has(c)) {
    locale = 'en';
  } else if (!c) {
    // No country header: fall back to Accept-Language
    const primary = acceptLang.split(',')[0]?.split(';')[0]?.trim() ?? '';
    locale = primary.toLowerCase().startsWith('fr') ? 'fr' : 'en';
  }

  return NextResponse.json({ locale }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
