import { NextResponse } from 'next/server';

// Mock shipments — will be replaced with Prisma + real Purolator API
const MOCK_SHIPMENTS = [
  {
    id: 'puro-001',
    pin: '329876543210',
    status: 'delivered',
    service: 'PurolatorGround',
    serviceLabel: 'Ground Standard',
    createdAt: '2026-12-01T10:00:00Z',
    deliveredAt: '2026-12-04T14:23:00Z',
    sender: { name: 'Jumla Montreal Hub', address: '3450 Rue Jean-Talon O', city: 'Montréal', province: 'QC', postalCode: 'H3R 2G7' },
    recipient: { name: 'Fatou Diallo', address: '185 Blvd. des Sources', city: 'Dollard-des-Ormeaux', province: 'QC', postalCode: 'H9B 1Z2', phone: '+1 514 999 0001' },
    package: { weightKg: 3.2, lengthCm: 40, widthCm: 30, heightCm: 20, description: 'Vêtements et produits cosmétiques' },
    pricing: { baseRate: 18.50, fuelSurcharge: 2.78, taxes: 1.73, total: 23.01, currency: 'CAD' },
    labelUrl: null,
    trackingEvents: [
      { ts: '2026-12-01T12:00:00Z', location: 'Montréal, QC', description: 'Envoi créé' },
      { ts: '2026-12-02T07:30:00Z', location: 'Montréal, QC', description: 'Pris en charge par Purolator' },
      { ts: '2026-12-03T09:15:00Z', location: 'Dorval, QC', description: 'En transit vers centre de tri' },
      { ts: '2026-12-04T07:50:00Z', location: 'Dollard-des-Ormeaux, QC', description: 'En livraison' },
      { ts: '2026-12-04T14:23:00Z', location: 'Dollard-des-Ormeaux, QC', description: 'Livré — Signé par F. DIALLO' },
    ],
  },
  {
    id: 'puro-002',
    pin: '329876543299',
    status: 'in_transit',
    service: 'PurolatorExpress',
    serviceLabel: 'Express',
    createdAt: '2026-12-08T09:00:00Z',
    deliveredAt: null,
    sender: { name: 'Jumla Montreal Hub', address: '3450 Rue Jean-Talon O', city: 'Montréal', province: 'QC', postalCode: 'H3R 2G7' },
    recipient: { name: 'Moussa Traoré', address: '1200 Blvd. de Maisonneuve O', city: 'Montréal', province: 'QC', postalCode: 'H3A 1M8', phone: '+1 514 888 1234' },
    package: { weightKg: 1.5, lengthCm: 25, widthCm: 20, heightCm: 15, description: 'Produits alimentaires séchés' },
    pricing: { baseRate: 22.00, fuelSurcharge: 3.30, taxes: 1.98, total: 27.28, currency: 'CAD' },
    labelUrl: null,
    trackingEvents: [
      { ts: '2026-12-08T09:30:00Z', location: 'Montréal, QC', description: 'Envoi créé' },
      { ts: '2026-12-09T08:00:00Z', location: 'Montréal, QC', description: 'Pris en charge par Purolator' },
      { ts: '2026-12-10T07:45:00Z', location: 'Montréal, QC', description: 'En route pour livraison' },
    ],
  },
  {
    id: 'puro-003',
    pin: '329876543388',
    status: 'pending',
    service: 'PurolatorGround',
    serviceLabel: 'Ground Standard',
    createdAt: '2026-12-10T16:30:00Z',
    deliveredAt: null,
    sender: { name: 'Jumla Montreal Hub', address: '3450 Rue Jean-Talon O', city: 'Montréal', province: 'QC', postalCode: 'H3R 2G7' },
    recipient: { name: 'Aminata Koné', address: '455 Rue du Marché-Central', city: 'Montréal', province: 'QC', postalCode: 'H4N 1C9', phone: '+1 438 777 5678' },
    package: { weightKg: 5.8, lengthCm: 60, widthCm: 40, heightCm: 30, description: 'Textiles et chaussures' },
    pricing: { baseRate: 28.75, fuelSurcharge: 4.31, taxes: 2.63, total: 35.69, currency: 'CAD' },
    labelUrl: null,
    trackingEvents: [
      { ts: '2026-12-10T16:35:00Z', location: 'Montréal, QC', description: 'Envoi créé, en attente de ramassage' },
    ],
  },
  {
    id: 'puro-004',
    pin: '329876543411',
    status: 'exception',
    service: 'PurolatorExpress1030AM',
    serviceLabel: 'Express 10h30',
    createdAt: '2026-12-05T08:00:00Z',
    deliveredAt: null,
    sender: { name: 'Jumla Montreal Hub', address: '3450 Rue Jean-Talon O', city: 'Montréal', province: 'QC', postalCode: 'H3R 2G7' },
    recipient: { name: 'Ibrahima Sow', address: '8900 Blvd. Newman', city: 'LaSalle', province: 'QC', postalCode: 'H8N 1X9', phone: '+1 514 666 9900' },
    package: { weightKg: 2.1, lengthCm: 30, widthCm: 20, heightCm: 15, description: 'Accessoires électroniques' },
    pricing: { baseRate: 35.00, fuelSurcharge: 5.25, taxes: 3.08, total: 43.33, currency: 'CAD' },
    labelUrl: null,
    trackingEvents: [
      { ts: '2026-12-05T10:00:00Z', location: 'Montréal, QC', description: 'Envoi créé' },
      { ts: '2026-12-06T09:00:00Z', location: 'LaSalle, QC', description: 'Tentative de livraison — Absent' },
      { ts: '2026-12-06T09:05:00Z', location: 'LaSalle, QC', description: 'Avis de passage laissé' },
    ],
  },
];

export async function GET() {
  // TODO: replace with real Prisma query
  return NextResponse.json(MOCK_SHIPMENTS);
}

export async function POST(req) {
  const body = await req.json();
  // TODO: call Purolator API, store in DB
  const newShipment = {
    id: `puro-${Date.now()}`,
    pin: `3298${Math.floor(Math.random() * 1e9).toString().padStart(9, '0')}`,
    status: 'pending',
    service: body.service || 'PurolatorGround',
    serviceLabel: body.serviceLabel || 'Ground Standard',
    createdAt: new Date().toISOString(),
    deliveredAt: null,
    sender: body.sender,
    recipient: body.recipient,
    package: body.package,
    pricing: body.pricing || { baseRate: 20.00, fuelSurcharge: 3.00, taxes: 1.73, total: 24.73, currency: 'CAD' },
    labelUrl: null,
    trackingEvents: [
      { ts: new Date().toISOString(), location: `${body.sender?.city || 'Montréal'}, QC`, description: 'Envoi créé, en attente de ramassage' },
    ],
  };
  return NextResponse.json(newShipment, { status: 201 });
}
