export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireAdmin } from '@/src/lib/api-auth';

export async function GET(req: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status') ?? 'all';
  const search = searchParams.get('q') ?? '';

  try {
    const rows = await prisma.$queryRawUnsafe<{
      id: string; type: string; message: string; status: string;
      trackingCode: string | null; adminNote: string | null;
      createdAt: Date; updatedAt: Date; resolvedAt: Date | null;
      clientId: string; clientName: string; clientEmail: string; clientPhone: string | null;
    }[]>(
      `SELECT r.id, r.type, r.message, r.status, r."trackingCode", r."adminNote",
              r."createdAt", r."updatedAt", r."resolvedAt",
              u.id AS "clientId", u.name AS "clientName", u.email AS "clientEmail", u.phone AS "clientPhone"
       FROM reclamations r
       JOIN users u ON u.id = r."clientId"
       WHERE ($1 = 'all' OR r.status = $1)
         AND ($2 = '' OR u.name ILIKE $3 OR u.email ILIKE $3 OR r."trackingCode" ILIKE $3)
       ORDER BY r."createdAt" DESC
       LIMIT 200`,
      status, search, `%${search}%`,
    );
    return NextResponse.json({ reclamations: rows });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'Erreur serveur' }, { status: 500 });
  }
}
