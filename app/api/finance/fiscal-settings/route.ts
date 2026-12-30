export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireOnlyAdmin } from '@/src/lib/api-auth';
import { writeAudit } from '@/src/lib/audit';

function fiscalYearOf(date: Date): number {
  return date.getMonth() >= 6 ? date.getFullYear() : date.getFullYear() - 1;
}

// GET /api/finance/fiscal-settings
export async function GET() {
  const { error } = await requireOnlyAdmin();
  if (error) return error;

  const [modeRow, activeFyRow, snapshots, auditRows, closedSettings] = await Promise.all([
    prisma.setting.findUnique({ where: { key: 'finance_fy_mode' } }),
    prisma.setting.findUnique({ where: { key: 'finance_active_fy' } }),
    prisma.fiscalSnapshot.findMany({ select: { fiscalYear: true }, orderBy: { fiscalYear: 'desc' } }),
    (prisma as any).$queryRawUnsafe(
      `SELECT id, "actorName", action, "targetName", meta, "createdAt" FROM audit_logs WHERE action IN ('fy.mode','fy.active','fy.close') ORDER BY "createdAt" DESC LIMIT 20`
    ),
    prisma.setting.findMany({ where: { key: { startsWith: 'finance_fy_closed_' } } }),
  ]);

  const currentFy = fiscalYearOf(new Date());
  const mode = (modeRow?.value ?? 'auto') as 'auto' | 'manual';
  const activeFy = activeFyRow ? parseInt(activeFyRow.value) : currentFy;

  const closedYears: number[] = closedSettings.map((s: { key: string }) => parseInt(s.key.replace('finance_fy_closed_', '')));
  return NextResponse.json({ mode, activeFy, currentFy, snapshots, auditLog: auditRows, closedYears });
}

// PATCH /api/finance/fiscal-settings
// Body: { mode?: 'auto'|'manual', activeFy?: number }
export async function PATCH(req: NextRequest) {
  const { error, session } = await requireOnlyAdmin();
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const currentFy = fiscalYearOf(new Date());
  const actorName = session?.user?.name ?? null;

  if (body.mode !== undefined) {
    const mode = body.mode === 'manual' ? 'manual' : 'auto';
    await prisma.setting.upsert({
      where: { key: 'finance_fy_mode' },
      create: { key: 'finance_fy_mode', value: mode },
      update: { value: mode },
    });
    if (mode === 'auto') {
      await prisma.setting.upsert({
        where: { key: 'finance_active_fy' },
        create: { key: 'finance_active_fy', value: String(currentFy) },
        update: { value: String(currentFy) },
      });
    }
    writeAudit({
      actorName,
      action: 'fy.mode',
      targetName: mode === 'auto' ? `Retour à ${currentFy}–${currentFy + 1}` : 'Activation du contrôle administrateur',
    });
  }

  if (body.activeFy !== undefined) {
    const fy = parseInt(body.activeFy);
    await prisma.setting.upsert({
      where: { key: 'finance_active_fy' },
      create: { key: 'finance_active_fy', value: String(fy) },
      update: { value: String(fy) },
    });
    writeAudit({
      actorName,
      action: 'fy.active',
      targetName: `Exercice actif → ${fy}–${fy + 1}`,
    });
  }

  return NextResponse.json({ ok: true });
}
