export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { requireOnlyAdmin } from '@/src/lib/api-auth';
import { prisma } from '@/src/lib/prisma';

// One-time route: fixes the failed migration 20261212000004_add_last_login_at.
// The original migration crashed because it referenced login_logs (table does not exist).
// This route:
//   1. Applies the corrected DDL idempotently.
//   2. Marks the migration row as properly applied in _prisma_migrations so that
//      `prisma migrate deploy` stops reporting it as failed.
export async function POST() {
  const authResult = await requireOnlyAdmin();
  if (authResult.error) return authResult.error;

  const migrationName = '20261212000004_add_last_login_at';

  // Step 1: add column idempotently
  await prisma.$executeRaw`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "lastLoginAt" TIMESTAMP(3)`;

  // Step 2: mark migration as applied in _prisma_migrations
  const existing: any[] = await prisma.$queryRaw`
    SELECT migration_name, applied_steps_count, finished_at, rolled_back_at
    FROM _prisma_migrations
    WHERE migration_name = ${migrationName}
    LIMIT 1
  `;

  let action: string;
  if (existing.length === 0) {
    // Not in table at all — insert as applied
    await prisma.$executeRaw`
      INSERT INTO _prisma_migrations (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count)
      VALUES (
        gen_random_uuid()::text,
        'fixed',
        NOW(),
        ${migrationName},
        'applied via fix-login-at route',
        NULL,
        NOW(),
        1
      )
    `;
    action = 'inserted';
  } else {
    // Update to mark as applied with 1 step, clear rolled_back_at
    await prisma.$executeRaw`
      UPDATE _prisma_migrations
      SET applied_steps_count = 1,
          finished_at         = COALESCE(finished_at, NOW()),
          rolled_back_at      = NULL,
          logs                = NULL
      WHERE migration_name = ${migrationName}
    `;
    action = 'updated';
  }

  return NextResponse.json({
    ok: true,
    migration: migrationName,
    action,
    message: 'Column lastLoginAt created (if missing) and migration marked as applied.',
  });
}
