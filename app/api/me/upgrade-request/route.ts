export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireAuth } from '@/src/lib/api-auth';

const VALID_TYPES = ['commercial', 'partenaire'];

export async function GET() {
  const { error, session } = await requireAuth();
  if (error) return error;

  const userId = (session!.user as any).id;
  try {
    const rows = await prisma.$queryRawUnsafe<{
      id: string; requestedType: string; status: string; adminNote: string | null; createdAt: Date;
    }[]>(
      `SELECT id, "requestedType", status, "adminNote", "createdAt"
       FROM client_upgrade_requests
       WHERE "userId" = $1
       ORDER BY "createdAt" DESC
       LIMIT 1`,
      userId,
    );
    return NextResponse.json({ request: rows[0] ?? null });
  } catch {
    return NextResponse.json({ request: null });
  }
}

export async function POST(req: NextRequest) {
  const { error, session } = await requireAuth();
  if (error) return error;

  const userId = (session!.user as any).id;
  const body = await req.json();
  const { requestedType, companyName, billingAddress } = body;

  if (!VALID_TYPES.includes(requestedType)) {
    return NextResponse.json({ error: 'Type invalide' }, { status: 400 });
  }

  // Block if there is already a pending request
  try {
    const existing = await prisma.$queryRawUnsafe<{ id: string }[]>(
      `SELECT id FROM client_upgrade_requests WHERE "userId" = $1 AND status = 'pending' LIMIT 1`,
      userId,
    );
    if (existing.length > 0) {
      return NextResponse.json({ error: 'Une demande est déjà en cours' }, { status: 409 });
    }
  } catch {
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
  }

  const id = `ur_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    await prisma.$executeRawUnsafe(
      `INSERT INTO client_upgrade_requests (id, "userId", "requestedType", "companyName", "billingAddress", status)
       VALUES ($1, $2, $3, $4, $5, 'pending')`,
      id, userId, requestedType, companyName ?? null, billingAddress ?? null,
    );

    // Mark clientTypeChosen so the selector hides
    await prisma.$executeRawUnsafe(
      `UPDATE users SET "clientTypeChosen" = true WHERE id = $1`,
      userId,
    );

    return NextResponse.json({ ok: true, id });
  } catch {
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
  }
}
