export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requirePermission } from '@/src/lib/api-auth';
import { writeAudit } from '@/src/lib/audit';

// POST /api/payments/bulk-settle
// Body: { ids: string[] }
// Marks selected pending payments as paid (counts as revenue in Finance).
export async function POST(req: NextRequest) {
  const { session, error } = await requirePermission('payments');
  if (error) return error;

  const { ids } = await req.json().catch(() => ({ ids: [] }));
  if (!Array.isArray(ids) || ids.length === 0) {
    return NextResponse.json({ error: 'Aucun paiement sélectionné' }, { status: 400 });
  }

  // Only settle payments that are actually pending/unpaid
  const eligible = await prisma.payment.findMany({
    where: { id: { in: ids }, status: { in: ['pending', 'unpaid', 'partial'] } },
    select: { id: true, amount: true, status: true },
  });

  if (eligible.length === 0) {
    return NextResponse.json({ error: 'Aucun paiement éligible (déjà soldé, annulé ou introuvable)' }, { status: 400 });
  }

  const eligibleIds = eligible.map(p => p.id);
  const now = new Date();

  await prisma.payment.updateMany({
    where: { id: { in: eligibleIds } },
    data: { status: 'paid', paidAt: now },
  });

  const actor = (session as any)?.user;
  for (const p of eligible) {
    writeAudit({
      actorId:    actor?.id,
      actorName:  actor?.name ?? actor?.email,
      actorRole:  actor?.role,
      action:     'payment.force_settle',
      targetType: 'payment',
      targetId:   p.id,
      meta:       { from: p.status, to: 'paid', amount: p.amount, bulkCount: eligibleIds.length },
    });
  }

  return NextResponse.json({
    ok: true,
    settled: eligibleIds.length,
    total: eligible.reduce((s, p) => s + p.amount, 0),
  });
}
