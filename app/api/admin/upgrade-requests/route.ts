export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireAdmin } from '@/src/lib/api-auth';

export async function GET(req: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status') ?? 'pending';

  try {
    const rows = await prisma.$queryRawUnsafe<{
      id: string; requestedType: string; status: string; adminNote: string | null;
      companyName: string | null; billingAddress: string | null; createdAt: Date;
      userId: string; userName: string; userEmail: string; userPhone: string | null;
      currentType: string | null;
    }[]>(
      `SELECT r.id, r."requestedType", r.status, r."adminNote",
              r."companyName", r."billingAddress", r."createdAt",
              u.id AS "userId", u.name AS "userName", u.email AS "userEmail",
              u.phone AS "userPhone", u."clientType" AS "currentType"
       FROM client_upgrade_requests r
       JOIN users u ON u.id = r."userId"
       WHERE ($1 = 'all' OR r.status = $1)
       ORDER BY r."createdAt" DESC`,
      status,
    );
    return NextResponse.json({ requests: rows });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'Erreur serveur' }, { status: 500 });
  }
}
