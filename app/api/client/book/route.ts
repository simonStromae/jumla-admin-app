export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireAuth } from '@/src/lib/api-auth';
import { resolveBookingFees } from '@/src/lib/resolveBookingFees';
import { calculateFromFees, calculateFromFeesWithCommercialRates, LineItem, Addons } from '@/src/lib/pricing';

// Map client-side category IDs → admin productType values
const CAT_TO_PRODUCT_TYPE: Record<string, string> = {
  standard:     'standard',
  vetements:    'vetements',
  cosmetique:   'cosmetique',
  alimentaire:  'alimentaire',
  biere:        'biere',
  manioc_huile: 'manioc_huile',
  electronique: 'electronique',
  documents:    'documents',
};

function genTrackingCode() {
  return 'JMS-' + String(Math.floor(10000 + Math.random() * 90000));
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const userId = (session.user as any).id as string;

  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, status: true, clientType: true, partnerCheckCredit: true, partnerCreditLimitCad: true } as any,
  });
  if ((dbUser as any)?.status === 'suspended') {
    return NextResponse.json({ error: 'Compte suspendu — nouveaux envois désactivés' }, { status: 403 });
  }

  // Credit limit check for partners
  const u = dbUser as any;
  if (u?.clientType === 'partenaire' && u?.partnerCheckCredit && u?.partnerCreditLimitCad != null) {
    const unpaidRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT COALESCE(SUM(p."priceXaf"),0) AS total
       FROM payments p
       WHERE p."clientId" = $1 AND p.status != 'completed'`,
      userId
    ).catch(() => [{ total: 0 }]);
    const unpaidXaf = Number(unpaidRows[0]?.total ?? 0);
    // Convert XAF to CAD (approximate 1 CAD = 450 XAF) for comparison
    const unpaidCad = unpaidXaf / 450;
    if (unpaidCad >= u.partnerCreditLimitCad) {
      return NextResponse.json({
        error: 'Limite de crédit atteinte — réglez votre solde impayé avant de créer un nouveau colis.',
        code: 'CREDIT_LIMIT_REACHED',
      }, { status: 402 });
    }
  }

  const body = await req.json();
  const {
    campaignId,
    items,          // [{cat, desc, pieces, kg}]
    addons,
    senderPhone,
    recipName,
    recipPhone,
    recipCity,
    recipCityCustom,
    recipAddress,
    recipApt,
    recipProvince,
    recipPostal,
    delivery,
    totalPrice,     // pre-calculated by client (shipping only)
    notes,
    hasValuable,
    declaredValueCad,
    waiverAccepted,
    forbiddenAcknowledged,
    notifyTarget,
    notifyPhone,
    notifyEmail,
  } = body;

  if (!campaignId) {
    return NextResponse.json({ error: 'Cargaison requise' }, { status: 400 });
  }

  // Block booking on campaigns that are no longer open
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    select: { status: true, route: { select: { fees: true, origin: true } } },
  });
  if (!campaign) return NextResponse.json({ error: 'Cargaison introuvable' }, { status: 404 });
  if (campaign.status !== 'enr') {
    return NextResponse.json({ error: 'Cette cargaison n\'est plus ouverte aux réservations' }, { status: 409 });
  }

  // Map items to admin format
  const mappedItems = Array.isArray(items) ? items
    .filter((i: any) => parseFloat(i.kg) > 0)
    .map((i: any) => ({
      description: i.desc || null,
      productType: CAT_TO_PRODUCT_TYPE[i.cat] || 'standard',
      weightKg:    parseFloat(i.kg) || 0,
      nbPieces:    i.pieces > 1 ? Number(i.pieces) : null,
    })) : [];

  const totalWeightKg = mappedItems.reduce((s, i) => s + i.weightKg, 0);

  // Dominant product type (heaviest item's type, for pricing fields)
  const dominantType = mappedItems.reduce((best: any, item: any) => {
    return item.weightKg > best.w ? { type: item.productType, w: item.weightKg } : best;
  }, { type: 'standard', w: 0 }).type;

  // Build description summary
  const description = mappedItems.map(i => i.description).filter(Boolean).join(' · ') || null;

  // Recipient city: combine city + custom
  const finalCity = recipCity === 'Hors région' ? (recipCityCustom || 'Hors région') : (recipCity || 'Montréal');

  // Delivery address as notes addition
  let deliveryNote = '';
  if (delivery === 'home' && recipAddress) {
    deliveryNote = `Livraison: ${recipAddress}${recipApt ? ` apt ${recipApt}` : ''}, ${finalCity}, ${recipProvince} ${recipPostal || ''}`.trim();
  } else if (delivery === 'expedition' && recipAddress) {
    deliveryNote = `Expédition: ${recipAddress}${recipApt ? ` apt ${recipApt}` : ''}, ${finalCity}, ${recipProvince} ${recipPostal || ''}`.trim();
  }
  const finalNotes = [notes, deliveryNote].filter(Boolean).join('\n') || null;

  // Update client phone if provided
  if (senderPhone) {
    await prisma.user.update({
      where: { id: userId },
      data: { phone: senderPhone, city: finalCity },
    }).catch(() => {});
  }

  // ── Server-side price recalculation ──────────────────────────────────────
  // Always recalculate using resolved fees (partner-route > partner-default > route-grid)
  // to prevent client-tampered totalPrice from being stored.
  let serverShippingPrice = 0;
  if (totalWeightKg > 0) {
    try {
      const resolved = await resolveBookingFees({ campaignId, clientId: userId });
      const lineItems: LineItem[] = mappedItems.map((it) => ({
        category: (it.productType as LineItem['category']) ?? 'standard',
        weightKg: it.weightKg,
      }));
      const bookingAddons: Addons = {
        nbCartons:    addons?.cartons    || 0,
        nbPetitsSacs: addons?.smallBag   || 0,
        nbSacsMoyens: addons?.mediumBag  || 0,
        nbGrandsSacs: addons?.largeBag   || 0,
        nbPlastiques: 0,
      };
      const hasPerKg = resolved.commercialRates &&
        Object.values(resolved.commercialRates).some(r => r.rateType === 'per_kg');
      const bd = hasPerKg && resolved.commercialRates
        ? calculateFromFeesWithCommercialRates(lineItems, resolved.fees, bookingAddons, resolved.commercialRates)
        : calculateFromFees(lineItems, resolved.fees, bookingAddons);
      serverShippingPrice = Math.round(bd.prixClient + resolved.flatMarginAmount);
    } catch {
      // Fallback: trust client price if calculation fails
      serverShippingPrice = totalPrice ? Math.round(Number(totalPrice)) : 0;
    }
  }

  const coverageFee = hasValuable && declaredValueCad
    ? Math.round(Number(declaredValueCad) * 0.20)
    : 0;
  const finalPrice = serverShippingPrice + coverageFee;

  const parcel = await prisma.parcel.create({
    data: {
      clientId:     userId,
      campaignId,
      trackingCode: genTrackingCode(),
      description,
      weightKg:     totalWeightKg || null,
      priceXaf:     finalPrice || null,
      declaredValue: hasValuable && declaredValueCad ? Number(declaredValueCad) : null,
      productType:  dominantType,
      nbCartons:    addons?.cartons    || 0,
      nbPetitsSacs: addons?.smallBag   || 0,
      nbSacsMoyens: addons?.mediumBag  || 0,
      nbGrandsSacs: addons?.largeBag   || 0,
      marginPct:    0,
      items:        mappedItems.length > 0 ? mappedItems : undefined,
      notes:        finalNotes,
      recipName:    recipName  || null,
      recipPhone:   recipPhone || null,
      recipCity:    finalCity  || null,
      hasValuable:           !!hasValuable,
      coverageFee:           coverageFee || null,
      waiverAccepted:        !hasValuable && !!waiverAccepted,
      forbiddenAcknowledged: !!forbiddenAcknowledged,
      disclaimerAcceptedAt:  new Date(),
      notifyTarget:          notifyTarget  || 'sender',
      notifyPhone:           notifyPhone   || null,
      notifyEmail:           notifyEmail   || null,
    },
    include: { campaign: { select: { code: true } } },
  });

  // Create initial tracking event
  await prisma.trackingEvent.create({
    data: {
      parcelId:    parcel.id,
      status:      'enr',
      note:        'Réservation client enregistrée',
      createdById: userId,
    },
  });

  // Create pending payment record
  if (finalPrice > 0) {
    await prisma.payment.create({
      data: {
        parcelId: parcel.id,
        clientId: userId,
        amount:   finalPrice,
        status:   'pending',
      },
    }).catch(() => {});
  }

  const routeFees = campaign.route?.fees as any;
  const dropoff   = routeFees?.dropoff ?? null;

  return NextResponse.json({
    ok:           true,
    trackingCode: parcel.trackingCode,
    parcelId:     parcel.id,
    campaign:     parcel.campaign.code,
    dropoff,
    routeOrigin:  campaign.route?.origin ?? null,
  });
}
