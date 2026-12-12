import { NextResponse } from 'next/server';

const EN_COUNTRIES = new Set([
  'GB','US','AU','CA','NZ','IE','ZA','NG','KE','GH','IN','PK','SG','PH',
  'JM','TT','BB','BZ','BW','ZW','ZM','UG','TZ','LS','SZ','MU','SC','GM',
  'SL','LR','MW','ZW','RW','SS','SD','ER','ET','DJ','SO','SD',
]);

export async function GET(req) {
  const country = req.headers.get('x-vercel-ip-country') ?? '';
  const acceptLang = req.headers.get('accept-language') ?? '';

  let locale = 'fr';

  if (EN_COUNTRIES.has(country.toUpperCase())) {
    locale = 'en';
  } else if (!country) {
    // Fallback: Accept-Language header
    const primary = acceptLang.split(',')[0]?.split(';')[0]?.trim() ?? '';
    locale = primary.toLowerCase().startsWith('fr') ? 'fr' : 'en';
  }

  return NextResponse.json({ locale }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
