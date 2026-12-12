import { prisma } from './prisma'
import { randomUUID } from 'crypto'

interface AuditParams {
  actorId?: string
  actorName?: string
  actorRole?: string
  action: string
  targetType?: string
  targetId?: string
  targetName?: string
  meta?: Record<string, unknown>
  ip?: string
}

export function writeAudit(params: AuditParams): void {
  const id = randomUUID()
  ;(prisma as any)
    .$executeRawUnsafe(
      `INSERT INTO audit_logs
         (id, "actorId", "actorName", "actorRole", action,
          "targetType", "targetId", "targetName", meta, ip, "createdAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW())`,
      id,
      params.actorId ?? null,
      params.actorName ?? null,
      params.actorRole ?? null,
      params.action,
      params.targetType ?? null,
      params.targetId ?? null,
      params.targetName ?? null,
      params.meta ? JSON.stringify(params.meta) : null,
      params.ip ?? null,
    )
    .catch(() => {})
}
