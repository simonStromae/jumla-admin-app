export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requirePermission } from '@/src/lib/api-auth';

export async function GET(req: NextRequest) {
  const { error } = await requirePermission('whatsapp');
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const limit = Number(searchParams.get('limit') ?? 50);

  const logs = await prisma.whatsappLog.findMany({
    orderBy: { sentAt: 'desc' },
    take:    limit,
  });

  // Enrich with parcel trackingCode + sender name via server-side join
  const parcelIds = [...new Set(logs.map(l => l.parcelId).filter(Boolean))] as string[];
  const parcelsMap: Record<string, { trackingCode: string | null; senderName: string | null }> = {};
  if (parcelIds.length > 0) {
    const parcels = await prisma.parcel.findMany({
      where:  { id: { in: parcelIds } },
      select: { id: true, trackingCode: true, client: { select: { name: true } } },
    });
    for (const p of parcels) {
      parcelsMap[p.id] = { trackingCode: p.trackingCode, senderName: p.client?.name ?? null };
    }
  }

  const enriched = logs.map(l => ({
    ...l,
    trackingCode: l.parcelId ? (parcelsMap[l.parcelId]?.trackingCode ?? null) : null,
    senderName:   l.parcelId ? (parcelsMap[l.parcelId]?.senderName  ?? null) : null,
  }));

  return NextResponse.json(enriched);
}
