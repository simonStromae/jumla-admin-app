import { NextResponse } from 'next/server';

// Mock rate quotes — will be replaced with real Purolator Rating API
export async function POST(req) {
  const { weightKg = 1, lengthCm = 20, widthCm = 15, heightCm = 10 } = await req.json();

  const dimWeight = (lengthCm * widthCm * heightCm) / 5000;
  const billableWeight = Math.max(weightKg, dimWeight);

  const base = billableWeight * 5.80;
  const fuel = base * 0.15;
  const tax  = (base + fuel) * 0.065;

  const quotes = [
    {
      service: 'PurolatorGround',
      serviceLabel: 'Ground Standard',
      estimatedDays: '3–5 jours ouvrables',
      baseRate: parseFloat((base).toFixed(2)),
      fuelSurcharge: parseFloat(fuel.toFixed(2)),
      taxes: parseFloat(tax.toFixed(2)),
      total: parseFloat((base + fuel + tax).toFixed(2)),
      currency: 'CAD',
    },
    {
      service: 'PurolatorExpress',
      serviceLabel: 'Express',
      estimatedDays: '1–2 jours ouvrables',
      baseRate: parseFloat((base * 1.65).toFixed(2)),
      fuelSurcharge: parseFloat((fuel * 1.65).toFixed(2)),
      taxes: parseFloat((tax * 1.65).toFixed(2)),
      total: parseFloat(((base + fuel + tax) * 1.65).toFixed(2)),
      currency: 'CAD',
    },
    {
      service: 'PurolatorExpress1030AM',
      serviceLabel: 'Express 10h30',
      estimatedDays: 'Lendemain avant 10h30',
      baseRate: parseFloat((base * 2.1).toFixed(2)),
      fuelSurcharge: parseFloat((fuel * 2.1).toFixed(2)),
      taxes: parseFloat((tax * 2.1).toFixed(2)),
      total: parseFloat(((base + fuel + tax) * 2.1).toFixed(2)),
      currency: 'CAD',
    },
  ];

  return NextResponse.json({ quotes, billableWeightKg: billableWeight });
}
