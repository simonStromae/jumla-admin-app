export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireAdmin, requireOnlyAdmin } from '@/src/lib/api-auth';
import { writeAudit } from '@/src/lib/audit';

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const rows = await prisma.setting.findMany();
  const m: Record<string, string> = {};
  for (const r of rows) m[r.key] = r.value;
  return NextResponse.json(m);
}

export async function PUT(req: NextRequest) {
  const { error, session } = await requireOnlyAdmin();
  if (error) return error;

  const body = await req.json() as Record<string, string>;
  await Promise.all(
    Object.entries(body).map(([key, value]) =>
      prisma.setting.upsert({
        where:  { key },
        create: { key, value },
        update: { value },
      })
    )
  );
  writeAudit({
    actorId:    session?.user?.id,
    actorName:  session?.user?.name,
    actorRole:  (session?.user as any)?.role,
    action:     'settings.update',
    meta:       { keys: Object.keys(body) },
    ip:         req.headers.get('x-forwarded-for') ?? undefined,
  });
  return NextResponse.json({ ok: true });
}
