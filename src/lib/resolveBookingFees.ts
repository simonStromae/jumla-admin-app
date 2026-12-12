/**
 * Resolve the effective RouteFees for a booking.
 *
 * Resolution order (highest priority first):
 *  1. Partner-route rate  (PartnerRouteRate row for this partner + route)
 *  2. Partner default rate (User.partnerRateCadPerKg)
 *  3. Route fee grid      (Route.fees merged over DEFAULT_ROUTE_FEES)
 *
 * When a partner rate is found, we synthesise a single-tier RouteFees where
 * transport = rateCadPerKg * kg so that calculateFromFees() can be used
 * uniformly by all callers.  The partner margin is surfaced as marginPct.
 */

import { prisma } from '@/src/lib/prisma';
import {
  DEFAULT_ROUTE_FEES,
  RouteFees,
  RouteTier,
} from '@/src/lib/pricing';

// ── Helpers ──────────────────────────────────────────────────────────────────

function normalizeTier(raw: Record<string, unknown>): RouteTier {
  const from = parseFloat(raw.from as string) || 0;
  const to   = raw.to == null || raw.to === '' ? 99999 : (parseFloat(raw.to as string) || 99999);
  if (raw.flat !== undefined && raw.transportFlat === undefined && raw.transportPerKg === undefined) {
    return { from, to, transportFlat: parseFloat(raw.flat as string) || 0 };
  }
  return {
    from, to,
    ...(raw.transportFlat      !== undefined ? { transportFlat:      Number(raw.transportFlat)      } : {}),
    ...(raw.transportPerKg     !== undefined ? { transportPerKg:     Number(raw.transportPerKg)     } : {}),
    ...(raw.cartonFlat         !== undefined ? { cartonFlat:         Number(raw.cartonFlat)         } : {}),
    ...(raw.cartonPerUnit      !== undefined ? { cartonPerUnit:      Number(raw.cartonPerUnit)      } : {}),
    ...(raw.manutentionFlat    !== undefined ? { manutentionFlat:    Number(raw.manutentionFlat)    } : {}),
    ...(raw.manutentionPerUnit !== undefined ? { manutentionPerUnit: Number(raw.manutentionPerUnit) } : {}),
    ...(raw.manutentionMin     !== undefined ? { manutentionMin:     Number(raw.manutentionMin)     } : {}),
    ...(raw.douaneFlat         !== undefined ? { douaneFlat:         Number(raw.douaneFlat)         } : {}),
    ...(raw.douanePerKg        !== undefined ? { douanePerKg:        Number(raw.douanePerKg)        } : {}),
    ...(raw.formalitesFlat     !== undefined ? { formalitesFlat:     Number(raw.formalitesFlat)     } : {}),
    ...(raw.formalitesPerKg    !== undefined ? { formalitesPerKg:    Number(raw.formalitesPerKg)    } : {}),
  };
}

function mergeRouteFees(base: RouteFees, raw: Record<string, unknown>): RouteFees {
  const partial: Partial<RouteFees> = {};
  if (Array.isArray(raw.tiers) && raw.tiers.length > 0) {
    partial.tiers = (raw.tiers as Record<string, unknown>[])
      .map(normalizeTier)
      .filter(t => t.to >= t.from)
      .sort((a, b) => a.from - b.from);
  }
  if (raw.bags)        partial.bags        = raw.bags        as RouteFees['bags'];
  if (raw.supplements) partial.supplements = raw.supplements as RouteFees['supplements'];
  if (raw.saq)         partial.saq         = raw.saq         as RouteFees['saq'];
  if (raw.plastic    !== undefined) partial.plastic    = Number(raw.plastic);
  if (raw.marginPct  !== undefined) partial.marginPct  = Number(raw.marginPct);
  if (raw.deliveryFee !== undefined) partial.deliveryFee = Number(raw.deliveryFee);
  return {
    tiers:       partial.tiers?.length        ? partial.tiers       : base.tiers,
    bags:        partial.bags                  ? { ...base.bags,        ...partial.bags }        : base.bags,
    plastic:     partial.plastic    !== undefined ? partial.plastic    : base.plastic,
    saq:         partial.saq                   ? { ...base.saq,         ...partial.saq }         : base.saq,
    supplements: partial.supplements           ? { ...base.supplements, ...partial.supplements } : base.supplements,
    marginPct:   partial.marginPct  !== undefined ? partial.marginPct  : base.marginPct,
    deliveryFee: partial.deliveryFee !== undefined ? partial.deliveryFee : base.deliveryFee,
  };
}

/** Build a single-tier RouteFees from a flat per-kg rate (partner pricing). */
function partnerRateToFees(
  rateCadPerKg: number,
  marginType: string | null | undefined,
  marginValue: number | null | undefined,
): RouteFees {
  // Express the rate as a single open-ended transportPerKg tier
  const tiers: RouteTier[] = [{ from: 0, to: 99999, transportPerKg: rateCadPerKg }];
  // Convert margin to marginPct (percent of transport)
  let marginPct = 0;
  if (marginType === 'percent' && marginValue != null) {
    marginPct = marginValue;
  } else if (marginType === 'flat' && marginValue != null) {
    // Flat margins can't be expressed as a percentage of an unknown total;
    // we keep them at 0 and callers should add the flat amount separately.
    // Most partner setups use percent, so this is the common path.
    marginPct = 0;
  }
  return {
    ...DEFAULT_ROUTE_FEES,
    tiers,
    // No addon fees for partner rate — only transport matters
    bags:        { small: 0, medium: 0, large: 0 },
    plastic:     0,
    saq:         { casier24x65: 0, casier24x33: 0, casier12x50: 0 },
    supplements: { vetements: 0, cosmetique: 0, biere: 0, electronique: 0, documents: 0 },
    marginPct,
    deliveryFee: 0,
  };
}

// ── Public types ──────────────────────────────────────────────────────────────

export interface ResolvedFees {
  fees: RouteFees;
  /** Flat margin amount to add after calculateFromFees (partner flat-margin only). */
  flatMarginAmount: number;
  /** 'partner-route' | 'partner-default' | 'commercial' | 'route-grid' */
  source: string;
  /** Raw pricePerCbm if sea route. */
  pricePerCbm: number;
  /** Whether route is sea transport. */
  isSea: boolean;
  /**
   * Commercial per-category rates (present when source === 'commercial').
   * per_kg → all-inclusive flat rate per kg for that category (no transport/fees added).
   * discount_pct → already applied to fees.supplements; included here for reference.
   */
  commercialRates?: Record<string, { rateType: string; rateValue: number }>;
}

// ── Main function ─────────────────────────────────────────────────────────────

export async function resolveBookingFees(opts: {
  campaignId?: string;
  routeId?: string;
  clientId?: string;
}): Promise<ResolvedFees> {
  const { campaignId, routeId, clientId } = opts;

  // ── 1. Load route data ───────────────────────────────────────────────────
  let routeRow: { id: string; fees: unknown; } | null = null;
  try {
    if (routeId) {
      const rows = await prisma.$queryRawUnsafe<{ id: string; fees: unknown }[]>(
        `SELECT id, fees FROM routes WHERE id = $1`, routeId,
      );
      routeRow = rows[0] ?? null;
    } else if (campaignId) {
      const rows = await prisma.$queryRawUnsafe<{ id: string; fees: unknown }[]>(
        `SELECT r.id, r.fees FROM campaigns c JOIN routes r ON r.id = c."routeId" WHERE c.id = $1`,
        campaignId,
      );
      routeRow = rows[0] ?? null;
    }
  } catch {
    // DB column not migrated yet — fall back
  }

  const rawRouteFees: Record<string, unknown> | null = routeRow?.fees
    ? (typeof routeRow.fees === 'string'
        ? JSON.parse(routeRow.fees)
        : routeRow.fees as Record<string, unknown>)
    : null;

  const routeFees = rawRouteFees
    ? mergeRouteFees(DEFAULT_ROUTE_FEES, rawRouteFees)
    : DEFAULT_ROUTE_FEES;

  const pricePerCbm = rawRouteFees?.pricePerCbm ? Number(rawRouteFees.pricePerCbm) : 0;
  const isSea       = rawRouteFees?.transportMode === 'sea';

  // ── 2. If no clientId, use route grid directly ───────────────────────────
  if (!clientId) {
    return { fees: routeFees, flatMarginAmount: 0, source: 'route-grid', pricePerCbm, isSea };
  }

  // ── 3. Load client info ──────────────────────────────────────────────────
  let client: {
    clientType: string | null;
    partnerRateCadPerKg: number | null;
    partnerMarginType: string | null;
    partnerMarginValue: number | null;
  } | null = null;

  try {
    const rows = await prisma.$queryRawUnsafe<typeof client[]>(
      `SELECT "clientType", "partnerRateCadPerKg", "partnerMarginType", "partnerMarginValue"
       FROM users WHERE id = $1`,
      clientId,
    );
    client = rows[0] ?? null;
  } catch {
    // fall through to route grid
  }

  if (!client) {
    return { fees: routeFees, flatMarginAmount: 0, source: 'route-grid', pricePerCbm, isSea };
  }

  // ── 3b. Commercial: apply per-category rate overrides ───────────────────
  if (client.clientType === 'commercial') {
    try {
      // Load route-specific rates first, then default (routeId IS NULL)
      const catRates = await prisma.$queryRawUnsafe<{
        routeId: string | null; category: string; rateType: string; rateValue: number;
      }[]>(
        `SELECT "routeId", category, "rateType", "rateValue"
         FROM commercial_category_rates
         WHERE "clientId" = $1 AND ("routeId" = $2 OR "routeId" IS NULL)
         ORDER BY "routeId" NULLS LAST`,
        clientId,
        routeRow?.id ?? '',
      );

      if (catRates.length > 0) {
        // Build a map: category → rate, preferring route-specific over default
        const rateMap: Record<string, { rateType: string; rateValue: number }> = {};
        for (const r of catRates) {
          // route-specific wins over default (null); since sorted NULLS LAST,
          // first occurrence per category is the route-specific one if it exists
          if (!rateMap[r.category]) {
            rateMap[r.category] = { rateType: r.rateType, rateValue: Number(r.rateValue) };
          }
        }

        // Build modified supplements
        const baseSupplements = routeFees.supplements as Record<string, number>;
        const newSupplements: Record<string, number> = { ...baseSupplements };

        for (const [cat, cfg] of Object.entries(rateMap)) {
          if (cfg.rateType === 'per_kg') {
            newSupplements[cat] = cfg.rateValue;
          } else if (cfg.rateType === 'discount_pct') {
            const base = baseSupplements[cat] ?? 0;
            newSupplements[cat] = base * (1 - cfg.rateValue / 100);
          }
        }

        const commercialFees: RouteFees = {
          ...routeFees,
          supplements: newSupplements as RouteFees['supplements'],
        };

        return { fees: commercialFees, flatMarginAmount: 0, source: 'commercial', pricePerCbm, isSea, commercialRates: rateMap };
      }
    } catch {
      // commercial_category_rates table not yet migrated — fall through
    }
    return { fees: routeFees, flatMarginAmount: 0, source: 'route-grid', pricePerCbm, isSea };
  }

  if (client.clientType !== 'partenaire') {
    return { fees: routeFees, flatMarginAmount: 0, source: 'route-grid', pricePerCbm, isSea };
  }

  // ── 4. Partner: check per-route rate ────────────────────────────────────
  if (routeRow?.id) {
    try {
      const rows = await prisma.$queryRawUnsafe<{
        rateCadPerKg: number | null;
        marginType: string | null;
        marginValue: number | null;
      }[]>(
        `SELECT "rateCadPerKg", "marginType", "marginValue"
         FROM partner_route_rates
         WHERE "partnerId" = $1 AND "routeId" = $2
         LIMIT 1`,
        clientId,
        routeRow.id,
      );
      const prr = rows[0];
      if (prr?.rateCadPerKg != null && prr.rateCadPerKg > 0) {
        const flatMarginAmount = prr.marginType === 'flat' ? (prr.marginValue ?? 0) : 0;
        return {
          fees: partnerRateToFees(prr.rateCadPerKg, prr.marginType, prr.marginValue),
          flatMarginAmount,
          source: 'partner-route',
          pricePerCbm,
          isSea,
        };
      }
    } catch {
      // PartnerRouteRate table not yet migrated — fall through
    }
  }

  // ── 5. Partner: check default rate ──────────────────────────────────────
  if (client.partnerRateCadPerKg != null && client.partnerRateCadPerKg > 0) {
    const flatMarginAmount =
      client.partnerMarginType === 'flat' ? (client.partnerMarginValue ?? 0) : 0;
    return {
      fees: partnerRateToFees(
        client.partnerRateCadPerKg,
        client.partnerMarginType,
        client.partnerMarginValue,
      ),
      flatMarginAmount,
      source: 'partner-default',
      pricePerCbm,
      isSea,
    };
  }

  // ── 6. Fallback to route grid ────────────────────────────────────────────
  return { fees: routeFees, flatMarginAmount: 0, source: 'route-grid', pricePerCbm, isSea };
}
