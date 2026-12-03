-- Tarification commerciale par catégorie d'élément (idempotent)
CREATE TABLE IF NOT EXISTS "commercial_category_rates" (
  "id"        TEXT NOT NULL,
  "clientId"  TEXT NOT NULL,
  "routeId"   TEXT,
  "category"  TEXT NOT NULL,
  "rateType"  TEXT NOT NULL DEFAULT 'per_kg',
  "rateValue" DOUBLE PRECISION NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "commercial_category_rates_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  ALTER TABLE "commercial_category_rates"
    ADD CONSTRAINT "commercial_category_rates_clientId_fkey"
    FOREIGN KEY ("clientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "commercial_category_rates"
    ADD CONSTRAINT "commercial_category_rates_routeId_fkey"
    FOREIGN KEY ("routeId") REFERENCES "routes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Unique constraint for route-specific rates (non-null routeId)
DO $$ BEGIN
  ALTER TABLE "commercial_category_rates"
    ADD CONSTRAINT "commercial_category_rates_clientId_routeId_category_key"
    UNIQUE ("clientId", "routeId", "category");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Partial unique index for default rates (NULL routeId)
CREATE UNIQUE INDEX IF NOT EXISTS "commercial_category_rates_default_key"
  ON "commercial_category_rates"("clientId", category)
  WHERE "routeId" IS NULL;

CREATE INDEX IF NOT EXISTS "commercial_category_rates_clientId_idx"
  ON "commercial_category_rates"("clientId");
