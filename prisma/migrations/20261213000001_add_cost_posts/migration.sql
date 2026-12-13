-- Crée les tables cost_posts, fixed_monthly_costs et fiscal_snapshots si elles
-- n'existent pas encore en production. Ces tables étaient dans la baseline init
-- (20261011000000) mais celle-ci a été appliquée via "migrate resolve --applied"
-- sans exécuter son SQL, donc les tables sont absentes en prod.

CREATE TABLE IF NOT EXISTS "cost_posts" (
    "id"            INTEGER NOT NULL,
    "name"          TEXT NOT NULL,
    "type"          TEXT NOT NULL,
    "historicalAmt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "sortOrder"     INTEGER NOT NULL DEFAULT 0,
    "active"        BOOLEAN NOT NULL DEFAULT true,
    "customAdded"   BOOLEAN NOT NULL DEFAULT false,
    "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cost_posts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "fixed_monthly_costs" (
    "id"        TEXT NOT NULL,
    "month"     TEXT NOT NULL,
    "postId"    INTEGER NOT NULL,
    "amountCad" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "fixed_monthly_costs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "fixed_monthly_costs_month_postId_key"
    ON "fixed_monthly_costs"("month", "postId");

CREATE TABLE IF NOT EXISTS "fiscal_snapshots" (
    "id"         TEXT NOT NULL,
    "fiscalYear" INTEGER NOT NULL,
    "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "payload"    JSONB NOT NULL,
    CONSTRAINT "fiscal_snapshots_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "fiscal_snapshots_fiscalYear_key"
    ON "fiscal_snapshots"("fiscalYear");

-- FK de cargo_variable_costs vers cost_posts (si absent)
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'cargo_variable_costs_postId_fkey'
    ) THEN
        ALTER TABLE "cargo_variable_costs"
            ADD CONSTRAINT "cargo_variable_costs_postId_fkey"
            FOREIGN KEY ("postId") REFERENCES "cost_posts"("id")
            ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;

-- FK de fixed_monthly_costs vers cost_posts
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fixed_monthly_costs_postId_fkey'
    ) THEN
        ALTER TABLE "fixed_monthly_costs"
            ADD CONSTRAINT "fixed_monthly_costs_postId_fkey"
            FOREIGN KEY ("postId") REFERENCES "cost_posts"("id")
            ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;
