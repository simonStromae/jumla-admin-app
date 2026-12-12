export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireAdmin } from '@/src/lib/api-auth';

const PRODUCT_LABELS: Record<string, string> = {
  standard:     'Standard',
  vetements:    'Vetements / Chaussures',
  cosmetique:   'Cosmetiques / Complements',
  alimentaire:  'Alimentaire / Epices',
  biere:        'Biere',
  manioc_huile: 'Manioc / Huile rouge',
  electronique: 'Electronique',
  documents:    'Documents',
};

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const now = new Date();
  const d30  = new Date(now.getTime() - 30  * 86400000);
  const d7   = new Date(now.getTime() - 7   * 86400000);
  const d90  = new Date(now.getTime() - 90  * 86400000);
  const d180 = new Date(now.getTime() - 180 * 86400000);

  // ── 1. Overview ──────────────────────────────────────────────────────────
  type OverviewRow = {
    total: bigint;
    standard: bigint;
    commercial: bigint;
    partenaire: bigint;
    new_month: bigint;
    new_week: bigint;
    never_shipped: bigint;
    active_90d: bigint;
  };
  const [ov] = await prisma.$queryRaw<OverviewRow[]>`
    SELECT
      COUNT(*)                                                                            AS total,
      COUNT(*) FILTER (WHERE "clientType" = 'standard'   OR "clientType" IS NULL)        AS standard,
      COUNT(*) FILTER (WHERE "clientType" = 'commercial')                                AS commercial,
      COUNT(*) FILTER (WHERE "clientType" = 'partenaire')                                AS partenaire,
      COUNT(*) FILTER (WHERE "createdAt" >= ${d30})                                      AS new_month,
      COUNT(*) FILTER (WHERE "createdAt" >= ${d7})                                       AS new_week,
      COUNT(*) FILTER (WHERE id NOT IN (
        SELECT DISTINCT "clientId" FROM parcels WHERE "clientId" IS NOT NULL AND "deletedAt" IS NULL
      ))                                                                                  AS never_shipped,
      COUNT(*) FILTER (WHERE id IN (
        SELECT DISTINCT "clientId" FROM parcels
        WHERE "deletedAt" IS NULL AND "createdAt" >= ${d90}
      ))                                                                                  AS active_90d
    FROM users WHERE role = 'client'
  `;

  type RevenueRow = { total_cad: number | null };
  const [rev] = await prisma.$queryRaw<RevenueRow[]>`
    SELECT SUM(amount)::float / 100 AS total_cad
    FROM payments
    WHERE status = 'completed'
      AND "clientId" IN (SELECT id FROM users WHERE role = 'client')
  `;

  const totalClients = Number(ov.total);
  const neverShipped = Number(ov.never_shipped);
  const shippedClients = totalClients - neverShipped;
  const conversionRate = totalClients > 0 ? Math.round((shippedClients / totalClients) * 100) : 0;

  const overview = {
    totalClients,
    byType: {
      standard:   Number(ov.standard),
      commercial: Number(ov.commercial),
      partenaire: Number(ov.partenaire),
    },
    activeClast90d:  Number(ov.active_90d),
    neverShipped,
    newThisMonth:    Number(ov.new_month),
    newThisWeek:     Number(ov.new_week),
    conversionRate,
    totalRevenueCad: Math.round(rev.total_cad ?? 0),
  };

  // ── 2. Segments ──────────────────────────────────────────────────────────
  type ClientRow = {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    city: string | null;
    client_type: string | null;
    created_at: Date;
    last_login_at: Date | null;
    parcels_count: bigint;
    last_shipped_at: Date | null;
    total_cad: number | null;
  };

  const clientFields = `
    u.id, u.name, u.email, u.phone, u.city,
    u."clientType" AS client_type,
    u."createdAt"  AS created_at,
    u."lastLoginAt" AS last_login_at,
    COUNT(p.id) FILTER (WHERE p."deletedAt" IS NULL) AS parcels_count,
    MAX(p."createdAt") FILTER (WHERE p."deletedAt" IS NULL) AS last_shipped_at,
    (SELECT SUM(py.amount)::float / 100
     FROM payments py
     WHERE py."clientId" = u.id AND py.status = 'completed') AS total_cad
  `;

  const mapClient = (r: ClientRow) => ({
    id:            r.id,
    name:          r.name,
    email:         r.email,
    phone:         r.phone,
    city:          r.city,
    clientType:    r.client_type ?? 'standard',
    createdAt:     r.created_at,
    lastLoginAt:   r.last_login_at,
    parcelsCount:  Number(r.parcels_count),
    lastShippedAt: r.last_shipped_at,
    totalRevenueCad: Math.round(r.total_cad ?? 0),
  });

  // Jamais expedie (0 parcels actifs)
  const neverShippedClients = await prisma.$queryRawUnsafe<ClientRow[]>(`
    SELECT ${clientFields}
    FROM users u
    LEFT JOIN parcels p ON p."clientId" = u.id
    WHERE u.role = 'client'
    GROUP BY u.id
    HAVING COUNT(p.id) FILTER (WHERE p."deletedAt" IS NULL) = 0
    ORDER BY u."createdAt" DESC
    LIMIT 200
  `);

  // Nouveau sans expedition (< 30j et 0 parcels)
  const newNoShipClients = await prisma.$queryRawUnsafe<ClientRow[]>(`
    SELECT ${clientFields}
    FROM users u
    LEFT JOIN parcels p ON p."clientId" = u.id
    WHERE u.role = 'client' AND u."createdAt" >= $1
    GROUP BY u.id
    HAVING COUNT(p.id) FILTER (WHERE p."deletedAt" IS NULL) = 0
    ORDER BY u."createdAt" DESC
    LIMIT 200
  `, d30);

  // Inactif recent (30-90j sans nouvelle expedition)
  const inactiveRecentClients = await prisma.$queryRawUnsafe<ClientRow[]>(`
    SELECT ${clientFields}
    FROM users u
    LEFT JOIN parcels p ON p."clientId" = u.id
    WHERE u.role = 'client'
    GROUP BY u.id
    HAVING COUNT(p.id) FILTER (WHERE p."deletedAt" IS NULL) > 0
       AND MAX(p."createdAt") FILTER (WHERE p."deletedAt" IS NULL) < $1
       AND MAX(p."createdAt") FILTER (WHERE p."deletedAt" IS NULL) >= $2
    ORDER BY MAX(p."createdAt") FILTER (WHERE p."deletedAt" IS NULL) DESC
    LIMIT 200
  `, d30, d90);

  // Inactif longue duree (> 90j sans nouvelle expedition)
  const inactiveLongClients = await prisma.$queryRawUnsafe<ClientRow[]>(`
    SELECT ${clientFields}
    FROM users u
    LEFT JOIN parcels p ON p."clientId" = u.id
    WHERE u.role = 'client'
    GROUP BY u.id
    HAVING COUNT(p.id) FILTER (WHERE p."deletedAt" IS NULL) > 0
       AND MAX(p."createdAt") FILTER (WHERE p."deletedAt" IS NULL) < $1
    ORDER BY MAX(p."createdAt") FILTER (WHERE p."deletedAt" IS NULL) DESC
    LIMIT 200
  `, d90);

  // Fidele perdu (>= 3 expeditions, inactif > 90j)
  const lostLoyalClients = await prisma.$queryRawUnsafe<ClientRow[]>(`
    SELECT ${clientFields}
    FROM users u
    LEFT JOIN parcels p ON p."clientId" = u.id
    WHERE u.role = 'client'
    GROUP BY u.id
    HAVING COUNT(p.id) FILTER (WHERE p."deletedAt" IS NULL) >= 3
       AND MAX(p."createdAt") FILTER (WHERE p."deletedAt" IS NULL) < $1
    ORDER BY COUNT(p.id) FILTER (WHERE p."deletedAt" IS NULL) DESC
    LIMIT 200
  `, d90);

  // Impayes (payment pending sur parcel avancee)
  type UnpaidRow = ClientRow & { unpaid_count: bigint; unpaid_total: number | null };
  const unpaidClients = await prisma.$queryRawUnsafe<UnpaidRow[]>(`
    SELECT ${clientFields},
      COUNT(py.id) FILTER (WHERE py.status = 'pending') AS unpaid_count,
      SUM(py.amount) FILTER (WHERE py.status = 'pending')::float / 100 AS unpaid_total
    FROM users u
    LEFT JOIN parcels p ON p."clientId" = u.id
    LEFT JOIN payments py ON py."clientId" = u.id
    WHERE u.role = 'client'
    GROUP BY u.id
    HAVING COUNT(py.id) FILTER (WHERE py.status = 'pending') > 0
    ORDER BY SUM(py.amount) FILTER (WHERE py.status = 'pending') DESC NULLS LAST
    LIMIT 200
  `);

  // Non verifies
  const unverifiedClients = await prisma.$queryRawUnsafe<ClientRow[]>(`
    SELECT ${clientFields}
    FROM users u
    LEFT JOIN parcels p ON p."clientId" = u.id
    WHERE u.role = 'client' AND u."emailVerified" = false
    GROUP BY u.id
    ORDER BY u."createdAt" DESC
    LIMIT 200
  `);

  const segments = [
    {
      id:      'never_shipped',
      label:   'Jamais expedie',
      labelEn: 'Never shipped',
      color:   'var(--ink-400)',
      count:   neverShippedClients.length,
      clients: neverShippedClients.map(mapClient),
    },
    {
      id:      'new_no_ship',
      label:   'Nouveau sans expedition',
      labelEn: 'New, no shipment',
      color:   'var(--info-500)',
      count:   newNoShipClients.length,
      clients: newNoShipClients.map(mapClient),
    },
    {
      id:      'inactive_recent',
      label:   'Inactif recent (30-90 j)',
      labelEn: 'Dormant 30-90d',
      color:   'var(--warn-500)',
      count:   inactiveRecentClients.length,
      clients: inactiveRecentClients.map(mapClient),
    },
    {
      id:      'inactive_long',
      label:   'Inactif longue duree (> 90 j)',
      labelEn: 'Dormant 90d+',
      color:   'var(--bad-500)',
      count:   inactiveLongClients.length,
      clients: inactiveLongClients.map(mapClient),
    },
    {
      id:      'lost_loyal',
      label:   'Fidele perdu (>= 3 exp, inactif > 90 j)',
      labelEn: 'Lost loyal',
      color:   'var(--brand-500)',
      count:   lostLoyalClients.length,
      clients: lostLoyalClients.map(mapClient),
    },
    {
      id:      'unpaid',
      label:   'Impayes',
      labelEn: 'Unpaid',
      color:   'var(--bad-600)',
      count:   unpaidClients.length,
      clients: unpaidClients.map(r => ({
        ...mapClient(r),
        unpaidCount: Number(r.unpaid_count),
        unpaidTotal: Math.round(r.unpaid_total ?? 0),
      })),
    },
    {
      id:      'unverified',
      label:   'Non verifies',
      labelEn: 'Unverified',
      color:   'var(--ink-300)',
      count:   unverifiedClients.length,
      clients: unverifiedClients.map(mapClient),
    },
  ];

  // ── 3. Produits & categories ──────────────────────────────────────────────
  type ProductRow = {
    product_type: string | null;
    cnt: bigint;
    total_kg: number | null;
    total_cad: number | null;
  };
  const productStats = await prisma.$queryRaw<ProductRow[]>`
    SELECT
      p."productType" AS product_type,
      COUNT(*)        AS cnt,
      SUM(p."weightKg")::float AS total_kg,
      SUM(py.amount)::float / 100 AS total_cad
    FROM parcels p
    LEFT JOIN payments py ON py."parcelId" = p.id AND py.status = 'completed'
    WHERE p."deletedAt" IS NULL
    GROUP BY p."productType"
    ORDER BY COUNT(*) DESC
  `;

  type RouteRow = {
    route_id: string;
    origin: string;
    destination: string;
    cnt: bigint;
    total_kg: number | null;
    total_cad: number | null;
  };
  const routeStats = await prisma.$queryRaw<RouteRow[]>`
    SELECT
      r.id AS route_id,
      r.origin,
      r.destination,
      COUNT(p.id)              AS cnt,
      SUM(p."weightKg")::float AS total_kg,
      SUM(py.amount)::float / 100 AS total_cad
    FROM parcels p
    JOIN campaigns c ON c.id = p."campaignId"
    JOIN routes r ON r.id = c."routeId"
    LEFT JOIN payments py ON py."parcelId" = p.id AND py.status = 'completed'
    WHERE p."deletedAt" IS NULL
    GROUP BY r.id, r.origin, r.destination
    ORDER BY COUNT(p.id) DESC
    LIMIT 10
  `;

  type DeliveryRow = { delivery: string | null; cnt: bigint };
  const deliveryStats = await prisma.$queryRaw<DeliveryRow[]>`
    SELECT delivery, COUNT(*) AS cnt
    FROM parcels
    WHERE "deletedAt" IS NULL
    GROUP BY delivery
  `;

  // Monthly shipments (last 12 months)
  type MonthRow = { yr: number; mo: number; cnt: bigint };
  const monthlyStats = await prisma.$queryRaw<MonthRow[]>`
    SELECT
      EXTRACT(YEAR FROM "createdAt")::int  AS yr,
      EXTRACT(MONTH FROM "createdAt")::int AS mo,
      COUNT(*)                             AS cnt
    FROM parcels
    WHERE "deletedAt" IS NULL
      AND "createdAt" >= NOW() - INTERVAL '12 months'
    GROUP BY yr, mo
    ORDER BY yr, mo
  `;

  const products = {
    byType: productStats.map(r => ({
      type:     r.product_type ?? 'standard',
      label:    PRODUCT_LABELS[r.product_type ?? 'standard'] ?? r.product_type ?? 'Standard',
      count:    Number(r.cnt),
      weightKg: Math.round((r.total_kg ?? 0) * 10) / 10,
      revenueCad: Math.round(r.total_cad ?? 0),
    })),
    byRoute: routeStats.map(r => ({
      routeId:    r.route_id,
      origin:     r.origin,
      destination: r.destination,
      count:      Number(r.cnt),
      weightKg:   Math.round((r.total_kg ?? 0) * 10) / 10,
      revenueCad: Math.round(r.total_cad ?? 0),
    })),
    delivery: Object.fromEntries(deliveryStats.map(r => [r.delivery ?? 'pickup', Number(r.cnt)])),
    monthly: buildMonthlyLabels(monthlyStats),
  };

  // ── 4. Frequence & fidelite ───────────────────────────────────────────────
  type FreqRow = { parcels_count: bigint };
  const freqRaw = await prisma.$queryRaw<FreqRow[]>`
    SELECT COUNT(p.id) FILTER (WHERE p."deletedAt" IS NULL) AS parcels_count
    FROM users u
    LEFT JOIN parcels p ON p."clientId" = u.id
    WHERE u.role = 'client'
    GROUP BY u.id
  `;

  const dist = { '0': 0, '1': 0, '2-5': 0, '6-10': 0, '11+': 0 };
  for (const r of freqRaw) {
    const n = Number(r.parcels_count);
    if (n === 0)       dist['0']++;
    else if (n === 1)  dist['1']++;
    else if (n <= 5)   dist['2-5']++;
    else if (n <= 10)  dist['6-10']++;
    else               dist['11+']++;
  }

  type AvgDaysRow = { avg_days: number | null };
  const [avgDaysRow] = await prisma.$queryRaw<AvgDaysRow[]>`
    SELECT AVG(EXTRACT(EPOCH FROM (first_ship - u."createdAt")) / 86400)::float AS avg_days
    FROM users u
    JOIN (
      SELECT "clientId", MIN("createdAt") AS first_ship
      FROM parcels WHERE "deletedAt" IS NULL
      GROUP BY "clientId"
    ) fs ON fs."clientId" = u.id
    WHERE u.role = 'client'
  `;

  type AvgRevRow = { client_type: string | null; avg_cad: number | null };
  const avgRevByType = await prisma.$queryRaw<AvgRevRow[]>`
    SELECT u."clientType" AS client_type, AVG(sub.total)::float AS avg_cad
    FROM users u
    JOIN (
      SELECT "clientId", SUM(amount)::float / 100 AS total
      FROM payments WHERE status = 'completed'
      GROUP BY "clientId"
    ) sub ON sub."clientId" = u.id
    WHERE u.role = 'client'
    GROUP BY u."clientType"
  `;

  const frequency = {
    distribution: [
      { range: '0',    label: '0 expedition',    count: dist['0'] },
      { range: '1',    label: '1 expedition',     count: dist['1'] },
      { range: '2-5',  label: '2 a 5',            count: dist['2-5'] },
      { range: '6-10', label: '6 a 10',           count: dist['6-10'] },
      { range: '11+',  label: '11 et plus',       count: dist['11+'] },
    ],
    avgDaysToFirst: avgDaysRow.avg_days != null ? Math.round(avgDaysRow.avg_days) : null,
    avgRevByType:   Object.fromEntries(avgRevByType.map(r => [r.client_type ?? 'standard', Math.round(r.avg_cad ?? 0)])),
  };

  return NextResponse.json({ overview, segments, products, frequency });
}

function buildMonthlyLabels(rows: { yr: number; mo: number; cnt: bigint }[]) {
  const MONTHS = ['Jan', 'Fev', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Aout', 'Sep', 'Oct', 'Nov', 'Dec'];
  const now = new Date();
  const labels: string[] = [];
  const counts: number[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    labels.push(MONTHS[d.getMonth()]);
    const row = rows.find(r => r.yr === d.getFullYear() && r.mo === d.getMonth() + 1);
    counts.push(row ? Number(row.cnt) : 0);
  }
  return { labels, counts };
}
