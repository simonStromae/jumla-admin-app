-- Demandes de changement de type client (partenaire / commercial)
CREATE TABLE IF NOT EXISTS "client_upgrade_requests" (
  "id"             TEXT NOT NULL,
  "userId"         TEXT NOT NULL,
  "requestedType"  TEXT NOT NULL,
  "companyName"    TEXT,
  "billingAddress" TEXT,
  "status"         TEXT NOT NULL DEFAULT 'pending',
  "adminNote"      TEXT,
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "client_upgrade_requests_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  ALTER TABLE "client_upgrade_requests"
    ADD CONSTRAINT "client_upgrade_requests_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS "client_upgrade_requests_userId_idx"
  ON "client_upgrade_requests"("userId");

CREATE INDEX IF NOT EXISTS "client_upgrade_requests_status_idx"
  ON "client_upgrade_requests"("status");
