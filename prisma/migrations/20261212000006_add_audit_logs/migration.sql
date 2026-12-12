CREATE TABLE IF NOT EXISTS audit_logs (
  id           TEXT PRIMARY KEY,
  "actorId"    TEXT REFERENCES users(id) ON DELETE SET NULL,
  "actorName"  TEXT,
  "actorRole"  TEXT,
  action       TEXT NOT NULL,
  "targetType" TEXT,
  "targetId"   TEXT,
  "targetName" TEXT,
  meta         TEXT,
  ip           TEXT,
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON audit_logs ("createdAt" DESC);
CREATE INDEX IF NOT EXISTS audit_logs_action_idx     ON audit_logs (action);
CREATE INDEX IF NOT EXISTS audit_logs_actor_id_idx   ON audit_logs ("actorId");
