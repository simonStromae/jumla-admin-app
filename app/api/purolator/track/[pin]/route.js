import { NextResponse } from 'next/server';

// Mock tracking — will be replaced with real Purolator Tracking API
const MOCK_EVENTS = {
  '329876543210': {
    status: 'delivered',
    pin: '329876543210',
    estimatedDelivery: null,
    events: [
      { ts: '2026-12-01T12:00:00Z', location: 'Montréal, QC', description: 'Envoi créé' },
      { ts: '2026-12-02T07:30:00Z', location: 'Montréal, QC', description: 'Pris en charge par Purolator' },
      { ts: '2026-12-03T09:15:00Z', location: 'Dorval, QC', description: 'En transit vers centre de tri' },
      { ts: '2026-12-04T07:50:00Z', location: 'Dollard-des-Ormeaux, QC', description: 'En livraison' },
      { ts: '2026-12-04T14:23:00Z', location: 'Dollard-des-Ormeaux, QC', description: 'Livré — Signé par F. DIALLO' },
    ],
  },
  '329876543299': {
    status: 'in_transit',
    pin: '329876543299',
    estimatedDelivery: '2026-12-11',
    events: [
      { ts: '2026-12-08T09:30:00Z', location: 'Montréal, QC', description: 'Envoi créé' },
      { ts: '2026-12-09T08:00:00Z', location: 'Montréal, QC', description: 'Pris en charge par Purolator' },
      { ts: '2026-12-10T07:45:00Z', location: 'Montréal, QC', description: 'En route pour livraison' },
    ],
  },
};

export async function GET(req, { params }) {
  const { pin } = params;
  const data = MOCK_EVENTS[pin];
  if (!data) {
    return NextResponse.json({ error: 'PIN introuvable' }, { status: 404 });
  }
  return NextResponse.json(data);
}
