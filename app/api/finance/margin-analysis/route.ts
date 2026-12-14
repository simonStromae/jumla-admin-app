export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireOnlyAdmin } from '@/src/lib/api-auth';

function fiscalYearOf(date: Date): number {
  return date.getMonth() >= 6 ? date.getFullYear() : date.getFullYear() - 1;
}

function fyMonths(fy: number, cutoffIndex?: number): string[] {
  const all: string[] = [];
  for (let m = 7; m <= 12; m++) all.push(`${fy}-${String(m).padStart(2, '0')}`);
  for (let m = 1; m <= 6; m++) all.push(`${fy + 1}-${String(m).padStart(2, '0')}`);
  return cutoffIndex !== undefined ? all.slice(0, cutoffIndex + 1) : all;
}

function fyMonthIndex(fy: number, monthStr: string): number {
  const all = fyMonths(fy);
  return all.indexOf(monthStr);
}

interface MonthRow {
  month: string;
  revenue: number;
  variableCosts: number;
  fixedCosts: number;
  grossMargin: number;
  netResult: number;
  marginPct: number | null;
  campaignCount: number;
}

interface RouteRow {
  routeId: string;
  route: string;
  revenue: number;
  variableCosts: number;
  grossMargin: number;
  marginPct: number | null;
  campaignCount: number;
}

interface CampaignRow {
  id: string;
  code: string;
  route: string;
  month: string;
  revenue: number;
  variableCosts: number;
  grossMargin: number;
  marginPct: number | null;
  weightKg: number;
  hasRevenue: boolean;
  hasVariableCosts: boolean;
}

interface Quality {
  total: number;
  withRevenue: number;
  withVariableCosts: number;
  complete: number;
}

interface KgStats {
  totalWeightKg: number;
  avgPricePerKg: number | null;
  avgVariableCostPerKg: number | null;
}

interface FYResult {
  year: number;
  label: string;
  byMonth: MonthRow[];
  byRoute: RouteRow[];
  campaigns: CampaignRow[];
  quality: Quality;
  kgStats: KgStats;
  totals: {
    revenue: number;
    variableCosts: number;
    fixedCosts: number;
    grossMargin: number;
    netResult: number;
    marginPct: number | null;
  };
}

async function buildFY(
  fy: number,
  cutoffIndex: number | undefined,
  routeFilter: string | null,
): Promise<FYResult> {
  const fyStart = new Date(`${fy}-07-01`);
  const fyEnd   = new Date(`${fy + 1}-07-01`);

  const whereBase: Parameters<typeof prisma.campaign.findMany>[0]['where'] = {
    deletedAt: null,
    OR: [
      { departureDate: { gte: fyStart, lt: fyEnd } },
      { arrivalDate:   { gte: fyStart, lt: fyEnd } },
    ],
  };
  if (routeFilter) (whereBase as Record<string, unknown>).routeId = routeFilter;

  const campaigns = await prisma.campaign.findMany({
    where: whereBase,
    include: {
      parcels: {
        where: { deletedAt: null },
        include: { payment: { select: { amount: true, status: true } } },
      },
      cargoVariableCosts: {
        include: { post: { select: { label: true } } },
      },
      route: { select: { id: true, origin: true, destination: true, label: true } },
    },
  });

  const months = fyMonths(fy, cutoffIndex);
  const monthSet = new Set(months);
  const monthMap: Record<string, MonthRow> = {};
  for (const m of months) {
    monthMap[m] = { month: m, revenue: 0, variableCosts: 0, fixedCosts: 0, grossMargin: 0, netResult: 0, marginPct: null, campaignCount: 0 };
  }

  const routeMap: Record<string, RouteRow> = {};
  const campaignRows: CampaignRow[] = [];

  let qualTotal = 0, qualRev = 0, qualVar = 0, qualComplete = 0;
  let totalWeightKg = 0;
  let weightedRevSum = 0, weightedVarSum = 0, weightedKgSum = 0;

  for (const c of campaigns) {
    const refDate = c.departureDate ?? c.arrivalDate ?? c.createdAt;
    const d = new Date(refDate);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!monthSet.has(monthKey)) continue;

    const paidRevenue = c.parcels.reduce((sum, p) =>
      sum + ((p.payment?.status === 'paid' || p.payment?.status === 'completed') ? (p.payment.amount ?? 0) : 0), 0);
    const rev = c.financeRevenueCad ?? paidRevenue;
    const varCosts = c.cargoVariableCosts.reduce((sum, vc) => sum + vc.amountCad, 0);
    const weightKg = c.financeWeightKg ?? c.parcels.reduce((sum, p) => sum + (p.weightKg ?? 0), 0);
    const hasRevenue = rev > 0;
    const hasVariableCosts = varCosts > 0;
    const grossMargin = rev - varCosts;
    const marginPct = rev > 0 ? (grossMargin / rev) * 100 : null;
    const routeLabel = c.route ? (c.route.label ?? `${c.route.origin} → ${c.route.destination}`) : '—';

    // quality
    qualTotal++;
    if (hasRevenue) qualRev++;
    if (hasVariableCosts) qualVar++;
    if (hasRevenue && hasVariableCosts) qualComplete++;

    // per-kg stats (only for campaigns with weight)
    if (weightKg > 0) {
      totalWeightKg += weightKg;
      weightedRevSum += rev;
      weightedVarSum += varCosts;
      weightedKgSum  += weightKg;
    }

    if (monthMap[monthKey]) {
      monthMap[monthKey].revenue       += rev;
      monthMap[monthKey].variableCosts += varCosts;
      monthMap[monthKey].campaignCount += 1;
    }

    if (c.route) {
      const rId = c.route.id;
      if (!routeMap[rId]) {
        routeMap[rId] = { routeId: rId, route: routeLabel, revenue: 0, variableCosts: 0, grossMargin: 0, marginPct: null, campaignCount: 0 };
      }
      routeMap[rId].revenue       += rev;
      routeMap[rId].variableCosts += varCosts;
      routeMap[rId].campaignCount += 1;
    }

    campaignRows.push({
      id: c.id,
      code: c.code,
      route: routeLabel,
      month: monthKey,
      revenue: rev,
      variableCosts: varCosts,
      grossMargin,
      marginPct,
      weightKg,
      hasRevenue,
      hasVariableCosts,
    });
  }

  // Fixed costs per month (within the cutoff window)
  const fyStartStr = months[0] ?? `${fy}-07`;
  const fyEndStr   = months[months.length - 1] ?? `${fy + 1}-06`;
  const fixedCosts = await prisma.fixedMonthlyCost.findMany({
    where: { month: { gte: fyStartStr, lte: fyEndStr } },
  });
  const fixedByMonth: Record<string, number> = {};
  for (const f of fixedCosts) {
    fixedByMonth[f.month] = (fixedByMonth[f.month] ?? 0) + f.amountCad;
  }

  let totalRev = 0, totalVar = 0, totalFixed = 0;
  for (const row of Object.values(monthMap)) {
    const fixed = fixedByMonth[row.month] ?? 0;
    row.fixedCosts  = fixed;
    row.grossMargin = row.revenue - row.variableCosts;
    row.netResult   = row.grossMargin - fixed;
    row.marginPct   = row.revenue > 0 ? (row.grossMargin / row.revenue) * 100 : null;
    totalRev   += row.revenue;
    totalVar   += row.variableCosts;
    totalFixed += fixed;
  }
  for (const row of Object.values(routeMap)) {
    row.grossMargin = row.revenue - row.variableCosts;
    row.marginPct   = row.revenue > 0 ? (row.grossMargin / row.revenue) * 100 : null;
  }

  const totalGross = totalRev - totalVar;
  const totalNet   = totalGross - totalFixed;

  return {
    year:  fy,
    label: `${fy}–${fy + 1}`,
    byMonth: months.map(m => monthMap[m]),
    byRoute: Object.values(routeMap).sort((a, b) => b.revenue - a.revenue),
    campaigns: campaignRows.sort((a, b) => a.month.localeCompare(b.month)),
    quality: { total: qualTotal, withRevenue: qualRev, withVariableCosts: qualVar, complete: qualComplete },
    kgStats: {
      totalWeightKg,
      avgPricePerKg: weightedKgSum > 0 ? weightedRevSum / weightedKgSum : null,
      avgVariableCostPerKg: weightedKgSum > 0 ? weightedVarSum / weightedKgSum : null,
    },
    totals: {
      revenue:       totalRev,
      variableCosts: totalVar,
      fixedCosts:    totalFixed,
      grossMargin:   totalGross,
      netResult:     totalNet,
      marginPct:     totalRev > 0 ? (totalGross / totalRev) * 100 : null,
    },
  };
}

export async function GET(req: Request) {
  const { error } = await requireOnlyAdmin();
  if (error) return error;

  const now = new Date();
  const url = new URL(req.url);
  const fyParam     = url.searchParams.get('fy');
  const cutoffParam = url.searchParams.get('cutoff');
  const routeParam  = url.searchParams.get('route') || null;

  const currentFY = fyParam ? parseInt(fyParam) : fiscalYearOf(now);
  const prevFY    = currentFY - 1;

  // Determine cutoff index (same fiscal position for N-1)
  let cutoffIndex: number | undefined;
  if (cutoffParam) {
    const idx = fyMonthIndex(currentFY, cutoffParam);
    if (idx >= 0) cutoffIndex = idx;
  }

  const [current, prev] = await Promise.all([
    buildFY(currentFY, cutoffIndex, routeParam),
    buildFY(prevFY,    cutoffIndex, routeParam),
  ]);

  return NextResponse.json({ currentFY: current, prevFY: prev });
}
