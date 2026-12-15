import { NextResponse } from 'next/server';
import { requireOnlyAdmin } from '@/src/lib/api-auth';
import { prisma } from '@/src/lib/prisma';

// Full parcel flow — used to compute "all statuses before target"
const PARCEL_FLOW = ['enr', 'rec', 'pre', 'exp', 'tra', 'apd', 'dou', 'ins', 'ret', 'lib', 'ard', 'ver', 'pdl', 'liv', 'ok'];

const NEVER_CASCADE = ['adr', 'tdl', 'dom', 'cla', 'rte', 'ann'];

export async function POST() {
  const { error } = await requireOnlyAdmin();
  if (error) return error;

  // Fetch all non-enr campaigns
  const campaigns = await prisma.campaign.findMany({
    where: { status: { not: 'enr' } },
    select: { id: true, status: true, code: true },
  });

  let totalUpdated = 0;
  const details: { campaign: string; status: string; updated: number }[] = [];

  for (const campaign of campaigns) {
    const targetPos = PARCEL_FLOW.indexOf(campaign.status);
    const fromStatuses = targetPos > 0 ? PARCEL_FLOW.slice(0, targetPos) : [];
    if (fromStatuses.length === 0) continue;

    const result = await prisma.parcel.updateMany({
      where: {
        campaignId: campaign.id,
        deletedAt:  null,
        status:     { in: fromStatuses, notIn: NEVER_CASCADE },
      },
      data: { status: campaign.status },
    });

    if (result.count > 0) {
      totalUpdated += result.count;
      details.push({ campaign: campaign.code, status: campaign.status, updated: result.count });
    }
  }

  return NextResponse.json({ ok: true, totalUpdated, details });
}
