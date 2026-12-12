export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { requireOnlyAdmin } from '@/src/lib/api-auth';
import { prisma } from '@/src/lib/prisma';

// Fixes migration 20261212000004_add_last_login_at which originally crashed
// because it referenced login_logs (table does not exist in prod).
// Can be called multiple times safely (idempotent).
//
// What it does:
//  1. Adds the lastLoginAt column if missing.
//  2. Syncs the _prisma_migrations row: correct checksum, applied_steps_count=1,
//     clears rolled_back_at and logs so prisma migrate deploy stops re-failing it.
//
// The checksum is sha256 of the corrected migration file content.
// Update this value whenever the migration SQL file is changed again.
const FIXED_CHECKSUM = '27d6f5466de7ef47266165917fbcc5e99b439e350227a94d208f40c619403b9e';

export async function POST() {
  const authResult = await requireOnlyAdmin();
  if (authResult.error) return authResult.error;

  const migrationName = '20261212000004_add_last_login_at';

  // Step 1: add column idempotently
  await prisma.$executeRaw`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "lastLoginAt" TIMESTAMP(3)`;

  // Step 2: sync _prisma_migrations row
  const existing: any[] = await prisma.$queryRaw`
    SELECT migration_name, applied_steps_count, checksum, rolled_back_at
    FROM _prisma_migrations
    WHERE migration_name = ${migrationName}
    LIMIT 1
  `;

  let action: string;
  if (existing.length === 0) {
    await prisma.$executeRaw`
      INSERT INTO _prisma_migrations (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count)
      VALUES (gen_random_uuid()::text, ${FIXED_CHECKSUM}, NOW(), ${migrationName}, NULL, NULL, NOW(), 1)
    `;
    action = 'inserted';
  } else {
    // Always overwrite checksum + clear error fields so prisma migrate deploy passes
    await prisma.$executeRaw`
      UPDATE _prisma_migrations
      SET checksum            = ${FIXED_CHECKSUM},
          applied_steps_count = 1,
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
    checksum: FIXED_CHECKSUM,
    action,
    message: 'Column lastLoginAt synced and migration row corrected (checksum + error fields cleared).',
  });
}
