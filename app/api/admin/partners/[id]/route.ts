export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requirePermission } from '@/src/lib/api-auth';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await requirePermission('parcels');
  if (error) return error;

  const [partner, routes, routeRates] = await Promise.all([
    prisma.user.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        city: true,
        country: true,
        clientType: true,
        companyName: true,
        billingAddress: true,
        partnerRateCadPerKg: true,
        partnerEnvelopeRateCad: true,
        partnerMarginType: true,
        partnerMarginValue: true,
        partnerPaymentTerms: true,
        partnerCreditLimitCad: true,
        partnerAllowAutonomous: true,
        partnerCheckCredit: true,
        createdAt: true,
        parcels: {
          where: { OR: [{ deletedAt: null }, { status: 'ann' }] },
          select: {
            id: true,
            trackingCode: true,
            status: true,
            delivery: true,
            priceXaf: true,
            confirmedPriceXaf: true,
            weightKg: true,
            recipName: true,
            recipCity: true,
            createdAt: true,
            campaignId: true,
            campaign: {
              select: {
                id: true,
                code: true,
                status: true,
                departureDate: true,
                route: { select: { origin: true, destination: true, currency: true } },
              },
            },
            payment: { select: { status: true, amount: true, paidAt: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        invoices: {
          select: {
            id: true,
            number: true,
            amountXaf: true,
            status: true,
            notes: true,
            issuedAt: true,
            dueAt: true,
            paidAt: true,
            createdAt: true,
            campaign: { select: { id: true, code: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    }),
    prisma.route.findMany({
      where: { active: true },
      select: { id: true, origin: true, destination: true, label: true, currency: true },
      orderBy: { origin: 'asc' },
    }),
    (prisma as any).partnerRouteRate.findMany({
      where: { partnerId: params.id },
      select: {
        id: true,
        routeId: true,
        rateCadPerKg: true,
        envelopeRateCad: true,
        marginType: true,
        marginValue: true,
      },
    }),
  ]);

  if (!partner) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  // Group parcels by campaign
  const campaignMap: Record<string, any> = {};
  for (const p of partner.parcels) {
    const cid = p.campaignId;
    if (!campaignMap[cid]) {
      campaignMap[cid] = {
        campaign: p.campaign,
        parcels: [],
      };
    }
    campaignMap[cid].parcels.push(p);
  }

  const campaigns = Object.values(campaignMap).sort((a: any, b: any) => {
    const aDate = new Date(a.parcels[0]?.createdAt ?? 0).getTime();
    const bDate = new Date(b.parcels[0]?.createdAt ?? 0).getTime();
    return bDate - aDate;
  });

  return NextResponse.json({
    partner,
    campaigns,
    invoices: partner.invoices,
    routes,
    routeRates,
  });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await requirePermission('parcels');
  if (error) return error;

  const body = await req.json();

  // Handle per-route rate upsert
  if (body.routeRates !== undefined) {
    const rates: Array<{
      routeId: string;
      rateCadPerKg?: number | null;
      envelopeRateCad?: number | null;
      marginType?: string | null;
      marginValue?: number | null;
    }> = body.routeRates;

    for (const r of rates) {
      if (!r.routeId) continue;
      const data = {
        rateCadPerKg:    r.rateCadPerKg    != null ? parseFloat(String(r.rateCadPerKg))    || null : null,
        envelopeRateCad: r.envelopeRateCad != null ? parseFloat(String(r.envelopeRateCad)) || null : null,
        marginType:      r.marginType      ?? null,
        marginValue:     r.marginValue     != null ? parseFloat(String(r.marginValue))      || null : null,
      };
      await (prisma as any).partnerRouteRate.upsert({
        where:  { partnerId_routeId: { partnerId: params.id, routeId: r.routeId } },
        create: { partnerId: params.id, routeId: r.routeId, ...data },
        update: data,
      });
    }
    return NextResponse.json({ ok: true });
  }

  // Delete a route rate
  if (body.deleteRouteRate) {
    await (prisma as any).partnerRouteRate.deleteMany({
      where: { partnerId: params.id, routeId: body.deleteRouteRate },
    });
    return NextResponse.json({ ok: true });
  }

  // Default fields update
  const allowed = [
    'companyName', 'billingAddress', 'clientType', 'phone', 'city',
    'partnerRateCadPerKg', 'partnerEnvelopeRateCad',
    'partnerMarginType', 'partnerMarginValue',
    'partnerPaymentTerms', 'partnerCreditLimitCad',
    'partnerAllowAutonomous', 'partnerCheckCredit',
  ];
  const data: Record<string, any> = {};
  for (const key of allowed) {
    if (key in body) data[key] = body[key];
  }
  if (body.clientType) data.clientTypeChosen = true;
  for (const f of ['partnerRateCadPerKg', 'partnerEnvelopeRateCad', 'partnerMarginValue', 'partnerCreditLimitCad']) {
    if (f in data) data[f] = data[f] != null && data[f] !== '' ? parseFloat(data[f]) || null : null;
  }

  await (prisma.user.update as any)({ where: { id: params.id }, data });
  return NextResponse.json({ ok: true });
}
