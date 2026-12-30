export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requirePermission } from '@/src/lib/api-auth';

function fiscalYearOf(date: Date): number {
  return date.getMonth() >= 6 ? date.getFullYear() : date.getFullYear() - 1;
}

export async function GET(req: NextRequest) {
  const { error } = await requirePermission('payments');
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const fyParam = searchParams.get('fy');
  const fy = fyParam ? parseInt(fyParam) : null;

  const fyFilter = fy !== null ? {
    OR: [
      { departureDate: { gte: new Date(`${fy}-07-01`), lt: new Date(`${fy + 1}-07-01`) } },
      { arrivalDate:   { gte: new Date(`${fy}-07-01`), lt: new Date(`${fy + 1}-07-01`) } },
    ],
  } : undefined;

  const payments = await prisma.payment.findMany({
    where:    { parcel: { deletedAt: null, status: { not: 'ann' }, ...(fyFilter ? { campaign: fyFilter } : {}) } },
    orderBy:  { createdAt: 'desc' },
    include: {
      client: { select: { name: true, phone: true, email: true } },
      parcel: {
        select: {
          trackingCode:      true,
          priceXaf:          true,
          confirmedPriceXaf: true,
          adjustmentStatus:  true,
          campaign: { select: { code: true, departureDate: true, arrivalDate: true } },
        },
      },
    },
  });

  // Batch-fetch allocations for all payments
  const paymentIds = payments.map(p => p.id);
  let allocMap: Record<string, number> = {};
  if (paymentIds.length > 0) {
    try {
      const rows = await prisma.$queryRawUnsafe<{ paymentId: string; allocated: number }[]>(
        `SELECT "paymentId", COALESCE(SUM(amount), 0)::int AS allocated
         FROM transaction_allocations
         WHERE "paymentId" = ANY($1::text[])
         GROUP BY "paymentId"`,
        paymentIds
      );
      for (const r of rows) allocMap[r.paymentId] = Number(r.allocated);
    } catch {
      // transaction tables may not exist yet
    }
  }

  const result = payments.map(p => {
    const confirmedPriceXaf = p.parcel.confirmedPriceXaf ?? null;
    const adjustmentStatus  = (p.parcel as any).adjustmentStatus ?? 'none';

    // Actual money received on main invoice:
    // - completed legacy payments (no allocations): full amount
    // - payments with allocations: sum of allocations
    const rawAllocated = allocMap[p.id] ?? 0;
    const allocated = p.status === 'completed'
      ? Math.max(rawAllocated, p.amount)   // legacy completed = full amount
      : rawAllocated;

    // Supplement amounts (priceXaf null means 0 — whole confirmedPrice is the adjustment)
    const suppAmt = confirmedPriceXaf != null
      ? Math.max(0, confirmedPriceXaf - ((p.parcel as any).priceXaf ?? 0))
      : 0;
    const suppPaid    = adjustmentStatus === 'paid'    ? suppAmt : 0;
    const suppPending = adjustmentStatus === 'pending' ? suppAmt : 0;

    // Total invoiced — only include confirmedPriceXaf once the supplement is settled (same rule as analytics/campaigns)
    const invoiced = (adjustmentStatus === 'paid' || adjustmentStatus === 'discount') && confirmedPriceXaf != null
      ? confirmedPriceXaf
      : p.amount;

    // Total collected — capped at invoiced to avoid double-counting when priceXaf=null
    const collected = Math.min(allocated + suppPaid, invoiced);

    // Remaining owed (cancelled and written_off payments don't count as outstanding)
    const remaining = (p.status === 'cancelled' || p.status === 'written_off') ? 0 : Math.max(0, invoiced - collected);

    // Fiscal year from campaign departure/arrival date
    const refDate = p.parcel.campaign.departureDate ?? p.parcel.campaign.arrivalDate;
    const paymentFy = refDate ? fiscalYearOf(new Date(refDate)) : null;

    return {
      id:               p.id,
      clientId:         p.clientId,
      parcelId:         p.parcelId,
      date:             new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(p.createdAt),
      recipName:        p.client.name,
      recipPhone:       p.client.phone ?? p.client.email,
      fiscalYear:       paymentFy,
      campaign:         p.parcel.campaign.code,
      parcel:           p.parcel.trackingCode,
      priceXaf:         p.parcel.priceXaf,
      confirmedPriceXaf,
      adjustmentStatus,
      due:              p.amount,
      amount:           p.amount,
      invoiced,           // total facturé réel (avec supplément)
      allocated,          // encaissé sur facture principale
      suppAmt,
      suppPaid,
      suppPending,
      collected,          // total encaissé (facture + supplément)
      remaining,          // reste dû total
      received:         p.status === 'completed' ? p.amount : 0,
      status:           p.status === 'completed' ? 'paid' : p.status === 'cancelled' ? 'cancelled' : p.status === 'pending' ? 'pending' : 'unpaid',
      interacRef:       p.interacRef,
      paidAt:           p.paidAt,
      createdAt:        p.createdAt,
    };
  });

  return NextResponse.json(result);
}
