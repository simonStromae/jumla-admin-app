-- Create login_logs table (idempotent)
CREATE TABLE IF NOT EXISTS login_logs (
  id           TEXT        NOT NULL PRIMARY KEY,
  "userId"     TEXT,
  email        TEXT        NOT NULL,
  ip           TEXT,
  "userAgent"  TEXT,
  country      TEXT        NOT NULL DEFAULT '',
  city         TEXT        NOT NULL DEFAULT '',
  success      BOOLEAN     NOT NULL,
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "login_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "login_logs_createdAt_idx" ON login_logs("createdAt" DESC);
CREATE INDEX IF NOT EXISTS "login_logs_userId_idx"    ON login_logs("userId");
