export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireOnlyAdmin } from '@/src/lib/api-auth';
import { writeAudit } from '@/src/lib/audit';

function fiscalYearOf(date: Date): number {
  return date.getMonth() >= 6 ? date.getFullYear() : date.getFullYear() - 1;
}

// POST /api/finance/close-fiscal-year
// Body: { fiscalYear: number, dryRun?: boolean }
// - Archives the fiscal snapshot if not already done
// - Marks all pending payments for that year's campaigns as written_off
// - Stores finance_fy_closed_{fy} = "1" in settings
// - Advances finance_active_fy to fy+1
export async function POST(req: NextRequest) {
  const { error, session } = await requireOnlyAdmin();
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const fy: number = body.fiscalYear ?? fiscalYearOf(new Date()) - 1;
  const dryRun: boolean = body.dryRun ?? false;

  const closedKey = `finance_fy_closed_${fy}`;
  const alreadyClosed = await prisma.setting.findUnique({ where: { key: closedKey } });
  if (alreadyClosed) {
    return NextResponse.json({ message: `L'exercice ${fy}–${fy + 1} est déjà clôturé.`, alreadyClosed: true, fiscalYear: fy }, { status: 200 });
  }

  const fyStart = new Date(`${fy}-07-01`);
  const fyEnd   = new Date(`${fy + 1}-07-01`);

  // Find all campaigns in this fiscal year
  const campaigns = await prisma.campaign.findMany({
    where: {
      deletedAt: null,
      OR: [
        { departureDate: { gte: fyStart, lt: fyEnd } },
        { arrivalDate:   { gte: fyStart, lt: fyEnd } },
      ],
    },
    select: { id: true },
  });
  const campaignIds = campaigns.map(c => c.id);

  // Find all pending payments linked to these campaigns' parcels
  const pendingPayments = await prisma.payment.findMany({
    where: {
      status: { in: ['pending'] },
      parcel: {
        campaignId: { in: campaignIds },
        deletedAt: null,
      },
    },
    select: { id: true, amount: true },
  });

  if (dryRun) {
    return NextResponse.json({
      fiscalYear: fy,
      label: `${fy}–${fy + 1}`,
      campaignCount: campaignIds.length,
      pendingCount: pendingPayments.length,
      pendingTotal: pendingPayments.reduce((s, p) => s + p.amount, 0),
    });
  }

  // 1. Archive the financial snapshot if not already done
  const existingSnap = await prisma.fiscalSnapshot.findUnique({ where: { fiscalYear: fy } });
  if (!existingSnap) {
    // Build minimal snapshot inline (same logic as archive-fiscal-year)
    const campaignsFull = await prisma.campaign.findMany({
      where: { id: { in: campaignIds } },
      include: {
        parcels: {
          where: { deletedAt: null },
          include: { payment: { select: { amount: true, status: true } } },
        },
        cargoVariableCosts: true,
        route: { select: { id: true, origin: true, destination: true, label: true } },
      },
    });
    let totalRev = 0, totalVar = 0;
    for (const c of campaignsFull) {
      const paidRevenue = c.parcels.reduce((sum, p) =>
        sum + ((p.payment?.status === 'paid' || p.payment?.status === 'completed') ? (p.payment.amount ?? 0) : 0), 0);
      totalRev += c.financeRevenueCad ?? paidRevenue;
      totalVar += c.cargoVariableCosts.reduce((sum, vc) => sum + vc.amountCad, 0);
    }
    await prisma.fiscalSnapshot.create({
      data: {
        fiscalYear: fy,
        payload: {
          fiscalYear: fy,
          label: `${fy}–${fy + 1}`,
          campaignCount: campaignIds.length,
          totals: { revenue: totalRev, variableCosts: totalVar },
          archivedAt: new Date().toISOString(),
        },
      },
    });
  }

  // 2. Mark pending payments as written_off
  const writtenOffIds = pendingPayments.map(p => p.id);
  if (writtenOffIds.length > 0) {
    await prisma.payment.updateMany({
      where: { id: { in: writtenOffIds } },
      data: { status: 'written_off', paidAt: new Date() },
    });
  }

  // 3. Mark fiscal year as closed
  await prisma.setting.upsert({
    where:  { key: closedKey },
    create: { key: closedKey, value: '1' },
    update: { value: '1' },
  });

  // 4. Advance active fiscal year
  const nextFy = fy + 1;
  await prisma.setting.upsert({
    where:  { key: 'finance_active_fy' },
    create: { key: 'finance_active_fy', value: String(nextFy) },
    update: { value: String(nextFy) },
  });

  const actorName = session?.user?.name ?? null;
  writeAudit({
    actorName,
    action: 'fy.close',
    targetName: `Clôture ${fy}–${fy + 1} (${writtenOffIds.length} paiement(s) soldé(s))`,
    meta: { fiscalYear: fy, writtenOff: writtenOffIds.length },
  });

  return NextResponse.json({
    ok: true,
    fiscalYear: fy,
    label: `${fy}–${fy + 1}`,
    campaignCount: campaignIds.length,
    writtenOff: writtenOffIds.length,
    nextActiveFy: nextFy,
  });
}
