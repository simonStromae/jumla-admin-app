export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireAuth } from '@/src/lib/api-auth';

export async function GET() {
  const { error, session } = await requireAuth();
  if (error) return error;

  const user = (session!.user as any);

  try {
    const rows = await prisma.$queryRawUnsafe<{
      id: string; type: string; message: string; status: string;
      trackingCode: string | null; adminNote: string | null;
      createdAt: Date; updatedAt: Date; resolvedAt: Date | null;
    }[]>(
      `SELECT id, type, message, status, "trackingCode", "adminNote",
              "createdAt", "updatedAt", "resolvedAt"
       FROM reclamations
       WHERE "clientId" = $1
       ORDER BY "createdAt" DESC`,
      user.id,
    );
    return NextResponse.json({ reclamations: rows });
  } catch {
    return NextResponse.json({ reclamations: [] });
  }
}
