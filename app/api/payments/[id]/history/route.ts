export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requirePermission } from '@/src/lib/api-auth';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await requirePermission('payments');
  if (error) return error;

  try {
    const logs = await (prisma as any).$queryRawUnsafe<any[]>(
      `SELECT id, "actorName", "actorRole", action, meta, "createdAt"
       FROM audit_logs
       WHERE "targetType" = 'payment' AND "targetId" = $1
       ORDER BY "createdAt" DESC
       LIMIT 50`,
      params.id
    );
    return NextResponse.json(logs.map(l => ({
      ...l,
      meta: typeof l.meta === 'string' ? JSON.parse(l.meta) : l.meta,
    })));
  } catch {
    return NextResponse.json([]);
  }
}
