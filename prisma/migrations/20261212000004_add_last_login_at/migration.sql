-- Add lastLoginAt column to users table (idempotent)
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "lastLoginAt" TIMESTAMP(3);
