-- Tarification partenaire par route (idempotent)
CREATE TABLE IF NOT EXISTS "partner_route_rates" (
  "id"              TEXT NOT NULL,
  "partnerId"       TEXT NOT NULL,
  "routeId"         TEXT NOT NULL,
  "rateCadPerKg"    DOUBLE PRECISION,
  "envelopeRateCad" DOUBLE PRECISION,
  "marginType"      TEXT,
  "marginValue"     DOUBLE PRECISION,
  "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "partner_route_rates_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  ALTER TABLE "partner_route_rates"
    ADD CONSTRAINT "partner_route_rates_partnerId_fkey"
    FOREIGN KEY ("partnerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "partner_route_rates"
    ADD CONSTRAINT "partner_route_rates_routeId_fkey"
    FOREIGN KEY ("routeId") REFERENCES "routes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "partner_route_rates"
    ADD CONSTRAINT "partner_route_rates_partnerId_routeId_key"
    UNIQUE ("partnerId", "routeId");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS "partner_route_rates_partnerId_idx"
  ON "partner_route_rates"("partnerId");
