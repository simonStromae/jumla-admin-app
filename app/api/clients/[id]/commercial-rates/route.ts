export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requirePermission } from '@/src/lib/api-auth';

const VALID_CATEGORIES = ['standard','vetements','cosmetique','alimentaire','biere','electronique','documents','manioc_huile'];
const VALID_RATE_TYPES = ['per_kg', 'discount_pct'];

export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await requirePermission('clients');
  if (error) return error;

  try {
    const rows = await prisma.$queryRawUnsafe<{
      id: string; routeId: string | null; category: string; rateType: string; rateValue: number;
    }[]>(
      `SELECT id, "routeId", category, "rateType", "rateValue"
       FROM commercial_category_rates
       WHERE "clientId" = $1
       ORDER BY "routeId" NULLS FIRST, category`,
      params.id,
    );
    return NextResponse.json({ rates: rows });
  } catch {
    return NextResponse.json({ rates: [] });
  }
}

// PUT: batch upsert (or delete when rateValue is null)
// Body: { rates: [{ routeId?: string | null, category, rateType, rateValue: number | null }] }
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await requirePermission('clients');
  if (error) return error;

  const { rates } = await req.json() as {
    rates: { routeId?: string | null; category: string; rateType: string; rateValue: number | null }[];
  };

  if (!Array.isArray(rates)) {
    return NextResponse.json({ error: 'rates doit etre un tableau' }, { status: 400 });
  }

  const clientId = params.id;

  // Verify client exists and is commercial
  try {
    const rows = await prisma.$queryRawUnsafe<{ clientType: string }[]>(
      `SELECT "clientType" FROM users WHERE id = $1`,
      clientId,
    );
    const client = rows[0];
    if (!client) return NextResponse.json({ error: 'Client introuvable' }, { status: 404 });
    if (client.clientType !== 'commercial') {
      return NextResponse.json({ error: 'Ce client n\'est pas de type commercial' }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
  }

  for (const r of rates) {
    if (!VALID_CATEGORIES.includes(r.category)) continue;
    if (r.rateValue !== null && !VALID_RATE_TYPES.includes(r.rateType)) continue;
    const routeId = r.routeId ?? null;

    if (r.rateValue === null) {
      // Delete
      await prisma.$executeRawUnsafe(
        `DELETE FROM commercial_category_rates
         WHERE "clientId" = $1 AND category = $2 AND "routeId" ${routeId === null ? 'IS NULL' : '= $3'}`,
        ...(routeId === null ? [clientId, r.category] : [clientId, r.category, routeId]),
      ).catch(() => {});
    } else {
      // Upsert
      const id = `ccr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      if (routeId === null) {
        // Use partial index for NULL routeId (ON CONFLICT with standard constraint won't match NULLs)
        await prisma.$executeRawUnsafe(
          `INSERT INTO commercial_category_rates (id, "clientId", "routeId", category, "rateType", "rateValue", "createdAt", "updatedAt")
           VALUES ($1, $2, NULL, $3, $4, $5, NOW(), NOW())
           ON CONFLICT ("clientId", category) WHERE "routeId" IS NULL
             DO UPDATE SET "rateType" = EXCLUDED."rateType", "rateValue" = EXCLUDED."rateValue", "updatedAt" = NOW()`,
          id, clientId, r.category, r.rateType, r.rateValue,
        ).catch(() => {});
      } else {
        await prisma.$executeRawUnsafe(
          `INSERT INTO commercial_category_rates (id, "clientId", "routeId", category, "rateType", "rateValue", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
           ON CONFLICT ("clientId", "routeId", category)
             DO UPDATE SET "rateType" = EXCLUDED."rateType", "rateValue" = EXCLUDED."rateValue", "updatedAt" = NOW()`,
          id, clientId, routeId, r.category, r.rateType, r.rateValue,
        ).catch(() => {});
      }
    }
  }

  // Return updated rates
  try {
    const rows = await prisma.$queryRawUnsafe<{
      id: string; routeId: string | null; category: string; rateType: string; rateValue: number;
    }[]>(
      `SELECT id, "routeId", category, "rateType", "rateValue"
       FROM commercial_category_rates
       WHERE "clientId" = $1
       ORDER BY "routeId" NULLS FIRST, category`,
      params.id,
    );
    return NextResponse.json({ ok: true, rates: rows });
  } catch {
    return NextResponse.json({ ok: true, rates: [] });
  }
}
