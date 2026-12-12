export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireAdmin } from '@/src/lib/api-auth';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = params;

  try {
    // --- User info ---
    const userRows = await prisma.$queryRawUnsafe<{
      id: string; name: string; email: string; phone: string | null;
      city: string | null; status: string; clientType: string | null;
      companyName: string | null; billingAddress: string | null; createdAt: Date;
    }[]>(
      `SELECT id, name, email, phone, city, status, "clientType",
              "companyName", "billingAddress", "createdAt"
       FROM users WHERE id = $1`,
      id,
    );
    if (!userRows[0]) {
      return NextResponse.json({ error: 'Client introuvable' }, { status: 404 });
    }
    const user = userRows[0];

    // --- Shipment stats ---
    const statsRows = await prisma.$queryRawUnsafe<{
      total: string; total_kg: string | null; total_xaf: string | null;
    }[]>(
      `SELECT COUNT(*) AS total,
              SUM("weightKg") AS total_kg,
              SUM("priceXaf") AS total_xaf
       FROM parcels
       WHERE "clientId" = $1 AND "deletedAt" IS NULL`,
      id,
    );
    const stats = statsRows[0] ?? { total: '0', total_kg: null, total_xaf: null };

    // --- Unpaid balance ---
    const unpaidRows = await prisma.$queryRawUnsafe<{ unpaid: string | null }[]>(
      `SELECT SUM(p."amount") AS unpaid
       FROM payments p
       JOIN parcels par ON par.id = p."parcelId"
       WHERE p."clientId" = $1 AND p.status = 'pending' AND par."deletedAt" IS NULL`,
      id,
    );
    const unpaidXaf = Number(unpaidRows[0]?.unpaid ?? 0);

    // --- Average payment delay (days between createdAt and paidAt, completed payments only) ---
    const delayRows = await prisma.$queryRawUnsafe<{ avg_days: string | null; late_count: string }[]>(
      `SELECT AVG(EXTRACT(EPOCH FROM ("paidAt" - "createdAt")) / 86400) AS avg_days,
              COUNT(*) FILTER (WHERE EXTRACT(EPOCH FROM ("paidAt" - "createdAt")) / 86400 > 7) AS late_count
       FROM payments
       WHERE "clientId" = $1 AND status = 'completed' AND "paidAt" IS NOT NULL`,
      id,
    );
    const avgDays = delayRows[0]?.avg_days != null ? Math.round(Number(delayRows[0].avg_days)) : null;
    const lateCount = Number(delayRows[0]?.late_count ?? 0);

    // --- Recent payments (last 20) ---
    const payments = await prisma.$queryRawUnsafe<{
      id: string; amount: number; status: string; createdAt: Date; paidAt: Date | null;
      trackingCode: string; campaignCode: string | null;
    }[]>(
      `SELECT pay.id, pay.amount, pay.status, pay."createdAt", pay."paidAt",
              par."trackingCode", c.code AS "campaignCode"
       FROM payments pay
       JOIN parcels par ON par.id = pay."parcelId"
       LEFT JOIN campaigns c ON c.id = par."campaignId"
       WHERE pay."clientId" = $1 AND par."deletedAt" IS NULL
       ORDER BY pay."createdAt" DESC
       LIMIT 20`,
      id,
    );

    // --- Recent parcels (last 20) ---
    const parcels = await prisma.$queryRawUnsafe<{
      id: string; trackingCode: string; status: string; weightKg: number | null;
      priceXaf: number | null; createdAt: Date; campaignCode: string | null;
      origin: string | null; destination: string | null;
    }[]>(
      `SELECT par.id, par."trackingCode", par.status, par."weightKg",
              par."priceXaf", par."createdAt", c.code AS "campaignCode",
              r.origin, r.destination
       FROM parcels par
       LEFT JOIN campaigns c ON c.id = par."campaignId"
       LEFT JOIN routes r ON r.id = c."routeId"
       WHERE par."clientId" = $1 AND par."deletedAt" IS NULL
       ORDER BY par."createdAt" DESC
       LIMIT 20`,
      id,
    );

    return NextResponse.json({
      user,
      stats: {
        shipmentCount: Number(stats.total),
        totalKg: stats.total_kg != null ? Math.round(Number(stats.total_kg) * 10) / 10 : 0,
        totalXaf: Number(stats.total_xaf ?? 0),
        unpaidXaf,
        avgPaymentDays: avgDays,
        latePaymentCount: lateCount,
      },
      payments,
      parcels,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'Erreur serveur' }, { status: 500 });
  }
}
