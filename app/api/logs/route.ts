import { NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireAdmin } from '@/src/lib/api-auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const [payments, trackingEvents, campaigns, parcels, loginLogs, upgradeRequests, auditLogs] = await Promise.all([
    prisma.payment.findMany({
      take: 20, orderBy: { createdAt: 'desc' },
      include: {
        client: { select: { name: true } },
        parcel:  { select: { trackingCode: true } },
      },
    }),
    prisma.trackingEvent.findMany({
      take: 20, orderBy: { createdAt: 'desc' },
      include: {
        createdBy: { select: { name: true } },
        parcel:    { select: { trackingCode: true } },
      },
    }),
    prisma.campaign.findMany({
      take: 10, orderBy: { createdAt: 'desc' },
      include: { createdBy: { select: { name: true } } },
    }),
    prisma.parcel.findMany({
      take: 15, orderBy: { createdAt: 'desc' },
      include: {
        client:   { select: { name: true } },
        campaign: { select: { code: true } },
      },
    }),
    (prisma as any).$queryRawUnsafe(
      `SELECT id, email, ip, success, "createdAt" FROM login_logs ORDER BY "createdAt" DESC LIMIT 15`,
    ).catch(() => []),
    (prisma as any).$queryRawUnsafe(
      `SELECT r.id, r."requestedType", r.status, r."adminNote", r."companyName", r."createdAt",
              u.name AS "userName"
       FROM client_upgrade_requests r
       JOIN users u ON u.id = r."userId"
       WHERE r.status IN ('approved', 'refused')
       ORDER BY r."createdAt" DESC LIMIT 10`,
    ).catch(() => []),
    (prisma as any).$queryRawUnsafe(
      `SELECT id, "actorName", "actorRole", action, "targetType", "targetId", "targetName", meta, "createdAt"
       FROM audit_logs ORDER BY "createdAt" DESC LIMIT 25`,
    ).catch(() => []),
  ]);

  const logs = [
    ...payments.map(p => ({
      id:     'pay-' + p.id,
      ts:     p.createdAt,
      user:   p.client?.name ?? 'Système',
      action: p.status === 'completed' ? 'Paiement validé' : p.status === 'pending' ? 'Paiement en attente' : 'Paiement remboursé',
      obj:    `${p.parcel?.trackingCode ?? '—'} · ${Number(p.amount).toLocaleString('fr')} CAD`,
      kind:   p.status === 'completed' ? 'ok' : p.status === 'pending' ? 'warn' : 'neutral',
      cat:    'payment',
    })),
    ...trackingEvents.map(e => ({
      id:     'track-' + e.id,
      ts:     e.createdAt,
      user:   e.createdBy?.name ?? 'Système',
      action: `Statut: ${e.status}`,
      obj:    `${e.parcel?.trackingCode ?? '—'}${e.location ? ' · ' + e.location : ''}`,
      kind:   'info' as const,
      cat:    'parcel',
    })),
    ...campaigns.map(c => ({
      id:     'camp-' + c.id,
      ts:     c.createdAt,
      user:   c.createdBy?.name ?? 'Système',
      action: 'Cargaison créée',
      obj:    c.code,
      kind:   'ok' as const,
      cat:    'campaign',
    })),
    ...parcels.map(p => ({
      id:     'parcel-' + p.id,
      ts:     p.createdAt,
      user:   p.client?.name ?? '—',
      action: 'Colis créé',
      obj:    `${p.trackingCode} · ${p.campaign?.code ?? '—'}`,
      kind:   'info' as const,
      cat:    'parcel',
    })),
    ...(loginLogs as any[]).map((l: any) => ({
      id:     'login-' + l.id,
      ts:     l.createdAt,
      user:   l.email ?? 'Inconnu',
      action: l.success ? 'Connexion réussie' : 'Échec de connexion',
      obj:    l.ip ?? '—',
      kind:   l.success ? ('ok' as const) : ('warn' as const),
      cat:    'security',
    })),
    ...(upgradeRequests as any[]).map((r: any) => ({
      id:     'upgrade-' + r.id,
      ts:     r.createdAt,
      user:   r.userName ?? 'Système',
      action: r.status === 'approved' ? 'Upgrade approuvé' : 'Upgrade refusé',
      obj:    `${r.companyName ?? r.userName} → ${r.requestedType}${r.adminNote ? ' · ' + r.adminNote : ''}`,
      kind:   r.status === 'approved' ? ('ok' as const) : ('neutral' as const),
      cat:    'admin',
    })),
    ...(auditLogs as any[]).map((a: any) => {
      const ACTION_LABELS: Record<string, string> = {
        'settings.update':   'Paramètres modifiés',
        'upgrade.approved':  'Upgrade approuvé',
        'upgrade.refused':   'Upgrade refusé',
        'reclamation.status':'Réclamation mise à jour',
      };
      const ACTION_CATS: Record<string, string> = {
        'settings.update':   'settings',
        'upgrade.approved':  'admin',
        'upgrade.refused':   'admin',
        'reclamation.status':'admin',
      };
      const ACTION_KINDS: Record<string, string> = {
        'settings.update':   'info',
        'upgrade.approved':  'ok',
        'upgrade.refused':   'neutral',
        'reclamation.status':'info',
      };
      let meta: Record<string, unknown> = {};
      try { meta = JSON.parse(a.meta ?? '{}'); } catch {}
      const obj = a.targetName
        ? `${a.targetName}${meta.to ? ' → ' + meta.to : ''}${meta.keys ? ' · ' + (meta.keys as string[]).join(', ') : ''}`
        : (a.targetType ?? '—');
      return {
        id:   'audit-' + a.id,
        ts:   a.createdAt,
        user: a.actorName ?? (a.actorRole ?? 'Admin'),
        action: ACTION_LABELS[a.action] ?? a.action,
        obj,
        kind: (ACTION_KINDS[a.action] ?? 'info') as 'ok' | 'warn' | 'info' | 'neutral',
        cat:  ACTION_CATS[a.action] ?? 'admin',
      };
    }),
  ]
    .sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime())
    .slice(0, 100);

  return NextResponse.json(logs);
}
