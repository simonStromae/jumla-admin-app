-- Add lastLoginAt column to users table
ALTER TABLE "users" ADD COLUMN "lastLoginAt" TIMESTAMP(3);

-- Backfill from login_logs (most recent successful login per user)
UPDATE "users" u
SET "lastLoginAt" = sub."maxCreatedAt"
FROM (
  SELECT "userId", MAX("createdAt") AS "maxCreatedAt"
  FROM login_logs
  WHERE success = true
  GROUP BY "userId"
) sub
WHERE sub."userId" = u.id;
