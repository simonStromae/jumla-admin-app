import { NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireAdmin } from '@/src/lib/api-auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;
  try {
    const [campaigns, clients, verifyPending, unpaidPayments, upgradeRequestsPending, reclamationsPending] = await Promise.all([
      (prisma.campaign.count as any)({ where: { deletedAt: null } }).catch(() => prisma.campaign.count()),
      prisma.user.count({ where: { role: 'client' } }),
      (prisma.campaign.count as any)({ where: { deletedAt: null, status: { in: ['exp', 'tra', 'apd', 'dou', 'lib', 'ard'] } } })
        .catch(() => prisma.campaign.count({ where: { status: { in: ['exp', 'tra', 'apd', 'dou', 'lib', 'ard'] } } })),
      prisma.payment.count({ where: { status: 'pending', parcel: { deletedAt: null, status: { not: 'ann' } } } }),
      prisma.$queryRawUnsafe<{ count: bigint }[]>(`SELECT COUNT(*)::int AS count FROM client_upgrade_requests WHERE status = 'pending'`)
        .then(r => Number(r[0]?.count ?? 0)).catch(() => 0),
      prisma.$queryRawUnsafe<{ count: bigint }[]>(`SELECT COUNT(*)::int AS count FROM reclamations WHERE status IN ('ouverte', 'en_cours')`)
        .then(r => Number(r[0]?.count ?? 0)).catch(() => 0),
    ]);
    return NextResponse.json({ campaigns, clients, verifyPending, unpaidPayments, upgradeRequestsPending, reclamationsPending });
  } catch {
    return NextResponse.json({ campaigns: 0, clients: 0, verifyPending: 0, unpaidPayments: 0, upgradeRequestsPending: 0, reclamationsPending: 0 });
  }
}
