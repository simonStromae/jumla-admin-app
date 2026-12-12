-- CreateTable (idempotent)
CREATE TABLE IF NOT EXISTS reclamations (
  id           TEXT         NOT NULL PRIMARY KEY,
  "clientId"   TEXT         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "parcelId"   TEXT         REFERENCES parcels(id) ON DELETE SET NULL,
  "trackingCode" TEXT,
  type         TEXT         NOT NULL,  -- retard | endommage | perdu | autre
  message      TEXT         NOT NULL,
  status       TEXT         NOT NULL DEFAULT 'ouverte',  -- ouverte | en_cours | resolue | rejetee
  "adminNote"  TEXT,
  "resolvedAt" TIMESTAMPTZ,
  "createdAt"  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  "updatedAt"  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS reclamations_client_idx   ON reclamations("clientId");
CREATE INDEX IF NOT EXISTS reclamations_status_idx   ON reclamations(status);
CREATE INDEX IF NOT EXISTS reclamations_created_idx  ON reclamations("createdAt" DESC);
