export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireAdmin } from '@/src/lib/api-auth';

export async function POST(req: NextRequest) {
  const { error, session } = await requireAdmin();
  if (error) return error;

  const body = await req.json();
  const { parcelIds, status, eventNote } = body as {
    parcelIds: string[];
    status: string;
    eventNote?: string;
  };

  if (!Array.isArray(parcelIds) || parcelIds.length === 0) {
    return NextResponse.json({ error: 'parcelIds required' }, { status: 400 });
  }
  if (!status) {
    return NextResponse.json({ error: 'status required' }, { status: 400 });
  }

  const userId = (session!.user as any).id as string | undefined;

  // Update all parcels at once
  await prisma.parcel.updateMany({
    where: { id: { in: parcelIds }, deletedAt: null },
    data: { status },
  });

  // Create tracking events for each
  if (parcelIds.length > 0) {
    await prisma.trackingEvent.createMany({
      data: parcelIds.map(parcelId => ({
        parcelId,
        status,
        note: eventNote ?? null,
        createdById: userId ?? null,
      })),
    });
  }

  return NextResponse.json({ updated: parcelIds.length });
}
