export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireAdmin } from '@/src/lib/api-auth';

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const activeCampaignStatuses = ['enr', 'rec', 'pre', 'exp', 'tra', 'apd', 'dou', 'lib', 'ard', 'pdl'];

  const campaigns = await prisma.campaign.findMany({
    where: { status: { in: activeCampaignStatuses } },
    orderBy: { departureDate: 'desc' },
    include: {
      route: true,
      _count: {
        select: {
          parcels: { where: { deletedAt: null, status: { notIn: ['ann'] } } },
        },
      },
    },
  });

  // Get quick counts per campaign in one query
  const campaignIds = campaigns.map(c => c.id);

  const [pendingPickups, toProcess] = await Promise.all([
    prisma.parcel.groupBy({
      by: ['campaignId'],
      where: { campaignId: { in: campaignIds }, status: 'pdl', deletedAt: null },
      _count: { id: true },
    }),
    prisma.parcel.groupBy({
      by: ['campaignId'],
      where: { campaignId: { in: campaignIds }, status: { in: ['rec', 'ard'] }, deletedAt: null },
      _count: { id: true },
    }),
  ]);

  const pendingMap  = Object.fromEntries(pendingPickups.map(r => [r.campaignId, r._count.id]));
  const processMap  = Object.fromEntries(toProcess.map(r => [r.campaignId, r._count.id]));

  return NextResponse.json(campaigns.map(c => ({
    id:           c.id,
    code:         c.code,
    status:       c.status,
    from:         c.route.origin,
    to:           c.route.destination,
    departureDate: c.departureDate,
    arrivalDate:   c.arrivalDate,
    parcelCount:  c._count.parcels,
    pendingPickup: pendingMap[c.id] ?? 0,
    toProcess:    processMap[c.id] ?? 0,
  })));
}
