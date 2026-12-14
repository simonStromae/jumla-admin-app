export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireOnlyAdmin } from '@/src/lib/api-auth';

function fiscalYearOf(date: Date): number {
  return date.getMonth() >= 6 ? date.getFullYear() : date.getFullYear() - 1;
}

function fyMonths(fy: number): string[] {
  const months: string[] = [];
  for (let m = 7; m <= 12; m++) months.push(`${fy}-${String(m).padStart(2, '0')}`);
  for (let m = 1; m <= 6; m++) months.push(`${fy + 1}-${String(m).padStart(2, '0')}`);
  return months;
}

// GET /api/finance/budget?fy=2026
export async function GET(req: NextRequest) {
  const { error } = await requireOnlyAdmin();
  if (error) return error;

  const url = new URL(req.url);
  const fy = parseInt(url.searchParams.get('fy') ?? String(fiscalYearOf(new Date())));

  const [setting, lockSetting, appliedSetting, posts] = await Promise.all([
    prisma.setting.findUnique({ where: { key: `finance-budget-${fy}` } }),
    prisma.setting.findUnique({ where: { key: `finance-budget-locked-${fy}` } }),
    prisma.setting.findUnique({ where: { key: `finance-budget-applied-${fy}` } }),
    prisma.costPost.findMany({ where: { active: true }, orderBy: { sortOrder: 'asc' } }),
  ]);

  const budget: Record<string, number> = setting ? JSON.parse(setting.value) : {};
  const locked: string[] = lockSetting ? JSON.parse(lockSetting.value) : [];
  const appliedAt: string | null = appliedSetting?.value ?? null;

  const fyStart = new Date(`${fy}-07-01`);
  const fyEnd   = new Date(`${fy + 1}-07-01`);
  const now = new Date();
  const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const fyStartStr = `${fy}-07`;

  const [campaigns, fixedCosts, allFixedCosts] = await Promise.all([
    prisma.campaign.findMany({
      where: {
        deletedAt: null,
        OR: [
          { departureDate: { gte: fyStart, lt: fyEnd } },
          { arrivalDate:   { gte: fyStart, lt: fyEnd } },
        ],
      },
      include: {
        parcels: {
          where: { deletedAt: null },
          include: { payment: { select: { amount: true, status: true } } },
        },
        cargoVariableCosts: true,
      },
    }),
    prisma.fixedMonthlyCost.findMany({ where: { month: { gte: fyStartStr, lte: currentMonthStr } } }),
    prisma.fixedMonthlyCost.findMany({ where: { month: { gte: fyStartStr, lte: `${fy + 1}-06` } } }),
  ]);

  const actualVariable: Record<number, number> = {};
  let totalRevenue = 0;
  let campaignCount = 0;
  for (const c of campaigns) {
    const paidRevenue = c.parcels.reduce((sum, p) =>
      sum + ((p.payment?.status === 'paid' || p.payment?.status === 'completed') ? (p.payment.amount ?? 0) : 0), 0);
    totalRevenue += c.financeRevenueCad ?? paidRevenue;
    campaignCount++;
    for (const vc of c.cargoVariableCosts) {
      actualVariable[vc.postId] = (actualVariable[vc.postId] ?? 0) + vc.amountCad;
    }
  }

  const actualFixed: Record<number, number> = {};
  for (const f of fixedCosts) {
    actualFixed[f.postId] = (actualFixed[f.postId] ?? 0) + f.amountCad;
  }
  const annualFixed: Record<number, number> = {};
  for (const f of allFixedCosts) {
    annualFixed[f.postId] = (annualFixed[f.postId] ?? 0) + f.amountCad;
  }

  return NextResponse.json({
    fiscalYear: fy,
    label: `${fy}–${fy + 1}`,
    campaignCount,
    totalRevenue,
    monthCount: fyMonths(fy).length,
    posts,
    budget,
    locked,
    appliedAt,
    actualVariable,
    actualFixed,
    annualFixed,
  });
}

// PUT /api/finance/budget?fy=2026 — save budget amounts { [postId]: amount }
export async function PUT(req: NextRequest) {
  const { error } = await requireOnlyAdmin();
  if (error) return error;

  const url = new URL(req.url);
  const fy = parseInt(url.searchParams.get('fy') ?? String(fiscalYearOf(new Date())));
  const body = await req.json();
  const key = `finance-budget-${fy}`;

  await prisma.setting.upsert({
    where: { key },
    create: { key, value: JSON.stringify(body) },
    update: { value: JSON.stringify(body) },
  });

  return NextResponse.json({ ok: true });
}

// PATCH — { action: 'lock', postId, fy } | { action: 'apply', fy }
export async function PATCH(req: NextRequest) {
  const { error } = await requireOnlyAdmin();
  if (error) return error;

  const body = await req.json();
  const { action, postId } = body;
  const fy: number = body.fy ?? fiscalYearOf(new Date());

  if (action === 'lock') {
    const lockKey = `finance-budget-locked-${fy}`;
    const lockSetting = await prisma.setting.findUnique({ where: { key: lockKey } });
    const locked: string[] = lockSetting ? JSON.parse(lockSetting.value) : [];
    const idx = locked.indexOf(String(postId));
    if (idx >= 0) locked.splice(idx, 1); else locked.push(String(postId));
    await prisma.setting.upsert({
      where: { key: lockKey },
      create: { key: lockKey, value: JSON.stringify(locked) },
      update: { value: JSON.stringify(locked) },
    });
    return NextResponse.json({ ok: true, locked });
  }

  if (action === 'apply') {
    const budgetKey = `finance-budget-${fy}`;
    const setting = await prisma.setting.findUnique({ where: { key: budgetKey } });
    const budget: Record<string, number> = setting ? JSON.parse(setting.value) : {};
    const months = fyMonths(fy);

    const fixedPosts = await prisma.costPost.findMany({
      where: { active: true, type: 'fixed' },
      select: { id: true },
    });

    for (const post of fixedPosts) {
      const annual = budget[String(post.id)] ?? 0;
      if (annual > 0) {
        const monthly = annual / 12;
        for (const month of months) {
          await prisma.fixedMonthlyCost.upsert({
            where: { month_postId: { month, postId: post.id } },
            create: { month, postId: post.id, amountCad: monthly },
            update: { amountCad: monthly },
          });
        }
      }
    }

    const now = new Date().toISOString();
    const appliedKey = `finance-budget-applied-${fy}`;
    await prisma.setting.upsert({
      where: { key: appliedKey },
      create: { key: appliedKey, value: now },
      update: { value: now },
    });

    return NextResponse.json({ ok: true, appliedAt: now });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}

// POST — { name: string } — create a new custom fixed cost post
export async function POST(req: NextRequest) {
  const { error } = await requireOnlyAdmin();
  if (error) return error;

  const body = await req.json();
  const name = (body.name ?? '').trim();
  if (!name) return NextResponse.json({ error: 'Nom requis' }, { status: 400 });

  const [maxPost, maxSortPost] = await Promise.all([
    prisma.costPost.findFirst({ orderBy: { id: 'desc' } }),
    prisma.costPost.findFirst({ where: { type: 'fixed' }, orderBy: { sortOrder: 'desc' } }),
  ]);

  const newId = (maxPost?.id ?? 0) + 1;
  const newSortOrder = (maxSortPost?.sortOrder ?? 0) + 1;

  const post = await prisma.costPost.create({
    data: { id: newId, name, type: 'fixed', customAdded: true, sortOrder: newSortOrder },
  });

  return NextResponse.json({ ok: true, post });
}

// DELETE /api/finance/budget?id=X — delete a custom fixed cost post
export async function DELETE(req: NextRequest) {
  const { error } = await requireOnlyAdmin();
  if (error) return error;

  const url = new URL(req.url);
  const id = parseInt(url.searchParams.get('id') ?? '0');
  if (!id) return NextResponse.json({ error: 'ID requis' }, { status: 400 });

  const post = await prisma.costPost.findUnique({ where: { id } });
  if (!post) return NextResponse.json({ error: 'Introuvable' }, { status: 404 });
  if (!post.customAdded) return NextResponse.json({ error: 'Impossible de supprimer un poste système' }, { status: 403 });

  const hasCosts = await prisma.fixedMonthlyCost.count({ where: { postId: id } });
  if (hasCosts > 0) {
    await prisma.costPost.update({ where: { id }, data: { active: false } });
  } else {
    await prisma.costPost.delete({ where: { id } });
  }

  return NextResponse.json({ ok: true });
}
