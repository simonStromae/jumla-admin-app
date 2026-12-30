export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requirePermission } from '@/src/lib/api-auth';
import { writeAudit } from '@/src/lib/audit';

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const { session, error } = await requirePermission('payments');
  if (error) return error;

  const { status, interacRef, reason } = await req.json();

  const current = await prisma.payment.findUnique({ where: { id: params.id } });
  if (!current) return NextResponse.json({ error: 'Paiement introuvable' }, { status: 404 });

  const isRevert = (current.status === 'paid' || current.status === 'completed') && status === 'pending';
  if (isRevert && !reason?.trim()) {
    return NextResponse.json({ error: 'Motif obligatoire pour annuler un paiement encaisse' }, { status: 400 });
  }

  const payment = await prisma.payment.update({
    where: { id: params.id },
    data: {
      status:     status as any,
      interacRef: interacRef ?? undefined,
      paidAt:     status === 'completed' ? new Date() : (isRevert ? null : undefined),
    },
  });

  const actor = (session as any)?.user;
  writeAudit({
    actorId:    actor?.id,
    actorName:  actor?.name ?? actor?.email,
    actorRole:  actor?.role,
    action:     isRevert ? 'payment.revert' : (status === 'cancelled' ? 'payment.cancel' : 'payment.status'),
    targetType: 'payment',
    targetId:   params.id,
    meta:       { from: current.status, to: status, reason: reason ?? null },
  });

  return NextResponse.json({ ok: true, payment });
}
