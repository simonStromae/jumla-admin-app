export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requirePermission } from '@/src/lib/api-auth';
import { createNotification } from '@/src/lib/notifications';
import { sendStatusEmail } from '@/src/lib/email';
import { sendWhatsappNotification, PARCEL_STATUS_LABELS } from '@/src/lib/twilio';
import { sendPushToUser } from '@/src/lib/push';
import { renderWaTemplate } from '@/src/lib/wa-template';

export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await requirePermission('parcels');
  if (error) return error;

  const parcel = await prisma.parcel.findUnique({
    where: { id: params.id },
    include: {
      client:   { select: { id: true, name: true, email: true, phone: true, city: true } },
      campaign: { include: { route: true } },
      payment:  true,
      trackingEvents: { orderBy: { createdAt: 'desc' }, include: { createdBy: { select: { name: true } } } },
      bordereaux: { orderBy: { createdAt: 'asc' } },
    },
  });

  if (!parcel) return NextResponse.json({ error: 'Colis introuvable' }, { status: 404 });
  return NextResponse.json(parcel);
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const { error, session } = await requirePermission('parcels');
  if (error) return error;
  const isAdmin = (session!.user as any).role === 'admin';

  try {
  const body = await req.json();
  const {
    status, confirmed, notes, weightKg, priceXaf, eventNote, eventLocation, items,
    confirmedPriceXaf, adjustmentStatus, marginPct, driverId, delivery, cancellationReason,
    description, productType, pricingDetails, cbm,
    nbCartons, nbPetitsSacs, nbSacsMoyens, nbGrandsSacs, nbPlastiques, nbPlastiquesBiere,
    nbCasiers24x65, nbCasiers24x33, nbCasiers12x50,
    recipName, recipPhone, recipCity, recipAddress, recipApt, recipProvince, recipPostal,
    campaignId,
  } = body;

  // Réattribution de cargaison — admin seulement
  if (campaignId !== undefined) {
    if (!isAdmin) return NextResponse.json({ error: 'Réservé aux administrateurs.' }, { status: 403 });
    const targetCampaign = await prisma.campaign.findUnique({ where: { id: campaignId }, select: { id: true, routeId: true, status: true } });
    if (!targetCampaign) return NextResponse.json({ error: 'Cargaison cible introuvable.' }, { status: 404 });
    const currentRouteId = await prisma.parcel.findUnique({ where: { id: params.id }, select: { campaign: { select: { routeId: true } } } }).then(p => (p as any)?.campaign?.routeId);
    if (targetCampaign.routeId !== currentRouteId) {
      return NextResponse.json({ error: 'La cargaison cible doit être sur la même route.' }, { status: 400 });
    }
    const reassigned = await prisma.parcel.update({ where: { id: params.id }, data: { campaignId } });
    return NextResponse.json(reassigned);
  }

  // Fetch parcel with campaign to check lock status
  const existing = await prisma.parcel.findUnique({
    where: { id: params.id },
    select: {
      clientId: true,
      trackingCode: true,
      priceXaf: true,
      status: true,
      notifyTarget: true,
      notifyPhone: true,
      notifyEmail: true,
      driverId: true,
      recipName: true,
      recipCity: true,
      recipAddress: true,
      campaign: { select: { status: true, route: { select: { fees: true, destination: true } } } },
      client: { select: { name: true, email: true, phone: true } },
    },
  });

  // Cancellation guard — only allowed before shipment
  if (status === 'ann') {
    const CANCELLABLE = ['enr', 'rec', 'pre'];
    if (!CANCELLABLE.includes((existing as any)?.status ?? '')) {
      return NextResponse.json({ error: 'Ce colis ne peut plus être annulé — il a déjà été expédié.' }, { status: 403 });
    }
  }
  // Content edits (weight, items, price) are locked once the campaign is in transit.
  // Status updates and driver assignment are ALWAYS allowed.
  const LOCKED_STATUSES = ['exp', 'tra', 'apd', 'dou', 'lib', 'ard', 'pdl', 'ok'];
  // recip* fields are never locked — recipient info can always be updated
  const contentChanged  = weightKg !== undefined || priceXaf !== undefined || items !== undefined || confirmed !== undefined || notes !== undefined;
  if (!isAdmin && contentChanged && existing?.campaign && LOCKED_STATUSES.includes(existing.campaign.status as string)) {
    return NextResponse.json({ error: 'Colis verrouillé — le contenu ne peut plus être modifié (cargaison en transit).' }, { status: 403 });
  }

  // Auto-set adjustmentStatus when confirmedPriceXaf is set
  let finalAdjustmentStatus = adjustmentStatus;
  let paymentAmountUpdate: number | undefined;
  if (confirmedPriceXaf !== undefined && adjustmentStatus === undefined) {
    const diff = Number(confirmedPriceXaf) - (existing?.priceXaf ?? 0);
    if (diff > 0) {
      finalAdjustmentStatus = 'pending';
    } else {
      // Remise ou prix identique — on met à jour le montant du payment
      finalAdjustmentStatus = 'discount';
      paymentAmountUpdate = Math.round(Number(confirmedPriceXaf));
    }
  }

  const parcel = await prisma.parcel.update({
    where: { id: params.id },
    data: {
      ...(status               && { status: status as any }),
      ...(confirmed !== undefined && { confirmed }),
      ...(notes     !== undefined && { notes }),
      ...(weightKg  !== undefined && { weightKg:  Number(weightKg) }),
      ...(priceXaf  !== undefined && { priceXaf:  Number(priceXaf) }),
      ...(items     !== undefined && { items } as any),
      ...(confirmedPriceXaf !== undefined && { confirmedPriceXaf: Number(confirmedPriceXaf) }),
      ...(finalAdjustmentStatus !== undefined && { adjustmentStatus: finalAdjustmentStatus }),
      ...(marginPct !== undefined && { marginPct: Number(marginPct) }),
      ...(driverId  !== undefined && { driverId:  driverId  || null }),
      ...(delivery  !== undefined && { delivery:  delivery  || null }),
      ...(cancellationReason !== undefined && { cancellationReason } as any),
      ...(description !== undefined && { description }),
      ...(productType !== undefined && { productType }),
      ...(pricingDetails !== undefined && { pricingDetails } as any),
      ...(cbm         !== undefined && { cbm: cbm ? Number(cbm) : null } as any),
      ...(nbCartons         !== undefined && { nbCartons:         Number(nbCartons) }),
      ...(nbPetitsSacs      !== undefined && { nbPetitsSacs:      Number(nbPetitsSacs) }),
      ...(nbSacsMoyens      !== undefined && { nbSacsMoyens:      Number(nbSacsMoyens) }),
      ...(nbGrandsSacs      !== undefined && { nbGrandsSacs:      Number(nbGrandsSacs) }),
      ...(nbPlastiques      !== undefined && { nbPlastiques:      Number(nbPlastiques) }),
      ...(nbPlastiquesBiere !== undefined && { nbPlastiquesBiere: Number(nbPlastiquesBiere) }),
      ...(nbCasiers24x65    !== undefined && { nbCasiers24x65:    Number(nbCasiers24x65) }),
      ...(nbCasiers24x33    !== undefined && { nbCasiers24x33:    Number(nbCasiers24x33) }),
      ...(nbCasiers12x50    !== undefined && { nbCasiers12x50:    Number(nbCasiers12x50) }),
      ...(recipName    !== undefined && { recipName:    recipName    || null }),
      ...(recipPhone   !== undefined && { recipPhone:   recipPhone   || null }),
      ...(recipCity    !== undefined && { recipCity:    recipCity    || null }),
      ...(recipAddress !== undefined && { recipAddress: recipAddress || null }),
      ...(recipApt     !== undefined && { recipApt:     recipApt     || null }),
      ...(recipProvince !== undefined && { recipProvince: recipProvince || null }),
      ...(recipPostal  !== undefined && { recipPostal:  recipPostal  || null }),
    },
  });

  // Si adjustmentStatus passe à 'paid' et qu'aucun paiement n'existe, créer un paiement complété
  if (finalAdjustmentStatus === 'paid' && existing?.clientId) {
    const existingPayment = await prisma.payment.findFirst({ where: { parcelId: params.id } });
    if (!existingPayment) {
      const payAmt = Math.round(Number(confirmedPriceXaf ?? existing?.priceXaf ?? 0));
      if (payAmt > 0) {
        await prisma.payment.create({
          data: {
            parcelId: params.id,
            clientId: existing.clientId,
            amount:   payAmt,
            status:   'completed',
            paidAt:   new Date(),
          },
        }).catch(() => {});
      }
    }
  }

  // Mettre à jour le montant du paiement si remise appliquée
  if (paymentAmountUpdate !== undefined) {
    await prisma.payment.updateMany({
      where: { parcelId: params.id },
      data: { amount: paymentAmountUpdate },
    }).catch(() => {});
  }

  if (status && status !== 'ann') {
    const sess = await import('@/auth').then(m => m.auth());
    await prisma.trackingEvent.create({
      data: {
        parcelId:    params.id,
        status:      status as any,
        note:        eventNote     || null,
        location:    eventLocation || null,
        createdById: (sess?.user as any)?.id ?? null,
      },
    });
    // Resolve notification targets based on notifyTarget setting
    const notifyTarget = (existing as any).notifyTarget ?? 'sender';
    const notifyPhone  = (existing as any).notifyPhone  ?? null;
    const notifyEmail  = (existing as any).notifyEmail  ?? null;

    const sendToSender    = notifyTarget === 'sender' || notifyTarget === 'both';
    const sendToRecipient = notifyTarget === 'recipient' || notifyTarget === 'both';
    const sendToCustom    = notifyTarget === 'custom';

    const recipientName  = existing?.client?.name ?? 'Client';
    const firstName      = recipientName.split(' ')[0];
    const statusLabel    = PARCEL_STATUS_LABELS[status] ?? status;
    const trackingCode   = existing?.trackingCode ?? '';

    // Email — sender
    if (sendToSender && existing?.client?.email && trackingCode) {
      sendStatusEmail(
        existing.client.email, recipientName,
        trackingCode, status, eventLocation || null, eventNote || null,
      ).catch(() => {});
    }
    // Email — recipient / custom
    const targetEmail = sendToRecipient || sendToCustom ? notifyEmail : null;
    if (targetEmail && trackingCode) {
      sendStatusEmail(
        targetEmail, recipientName,
        trackingCode, status, eventLocation || null, eventNote || null,
      ).catch(() => {});
    }

    // For arrival/pickup-ready statuses, resolve warehouse address from route fees
    const isArrivalStatus = status === 'ard' || status === 'pdl';
    const routeFees = (existing as any)?.campaign?.route?.fees as any;
    const destCode  = (existing as any)?.campaign?.route?.destination ?? '';
    const CITY_MAP: Record<string, string> = {
      MTL: 'Montréal', YUL: 'Montréal', DLA: 'Douala', BRU: 'Bruxelles', LOS: 'Lagos',
    };
    const warehouseAddress = routeFees?.arrival?.address
      ?? (await prisma.setting.findUnique({ where: { key: 'warehouse_addr' } }).catch(() => null))?.value
      ?? '5500 Pl. de la Savane, Lachine';
    const agentPhone = routeFees?.arrival?.phone
      ?? routeFees?.dropoff?.phone
      ?? '+1 514 998 0709';

    const waNotifId   = isArrivalStatus ? 'auto_status_arrival' : 'auto_status_parcel';
    const waNotifVars = isArrivalStatus
      ? { first_name: firstName, parcel_code: trackingCode, status_label: statusLabel, warehouse_address: warehouseAddress, agent_phone: agentPhone }
      : { first_name: firstName, parcel_code: trackingCode, status_label: statusLabel };

    // WhatsApp — sender
    if (sendToSender && existing?.client?.phone) {
      renderWaTemplate(waNotifId, waNotifVars).then(msg => sendWhatsappNotification(
        existing!.client!.phone!, msg, params.id, waNotifId, waNotifVars,
      )).catch(() => {});
    }
    // WhatsApp — recipient / custom
    const targetPhone = (sendToRecipient || sendToCustom) ? notifyPhone : null;
    if (targetPhone) {
      renderWaTemplate(waNotifId, waNotifVars).then(msg => sendWhatsappNotification(
        targetPhone, msg, params.id, waNotifId, waNotifVars,
      )).catch(() => {});
    }
    // Push notification on status change
    if (existing?.clientId) {
      const statusLabel = PARCEL_STATUS_LABELS[status] ?? status;
      const code = existing.trackingCode ?? params.id;
      sendPushToUser(existing.clientId, {
        title: `${statusLabel} — ${code}`,
        body:  eventNote || `Le statut de votre colis ${code} a été mis à jour.`,
        url:   `/client/colis/${params.id}`,
        tag:   `parcel-status-${params.id}`,
      }).catch(() => {});
    }
  }

  // Notify driver when newly assigned
  const newDriverId = driverId !== undefined ? (driverId || null) : undefined;
  const driverChanged = newDriverId !== undefined && newDriverId !== null && newDriverId !== existing?.driverId;
  if (driverChanged) {
    const driver = await prisma.user.findUnique({
      where: { id: newDriverId as string },
      select: { id: true, name: true, phone: true },
    });
    if (driver) {
      const driverFirstName = (driver.name ?? 'Livreur').split(' ')[0];
      const trackCode = existing?.trackingCode ?? params.id;
      const driverVars = {
        first_name:   driverFirstName,
        parcel_code:  trackCode,
        recip_name:   existing?.recipName   ?? 'Non renseigné',
        recip_city:   existing?.recipCity   ?? '',
        recip_address: existing?.recipAddress ?? '',
      };
      if (driver.phone) {
        renderWaTemplate('auto_driver_assigned', driverVars)
          .then(msg => sendWhatsappNotification(driver.phone!, msg, params.id, 'auto_driver_assigned', driverVars))
          .catch(() => {});
      }
      createNotification(
        driver.id,
        'driver_assigned',
        `Nouveau colis — ${trackCode}`,
        `Un colis vous a été assigné : ${trackCode}${existing?.recipCity ? ' — ' + existing.recipCity : ''}.`,
        params.id,
      ).catch(() => {});
    }
  }

  // Notify client of price adjustment via WhatsApp
  if (confirmedPriceXaf !== undefined && existing?.client?.phone) {
    const estimatedPrice = existing.priceXaf ?? 0;
    const diff = Number(confirmedPriceXaf) - estimatedPrice;
    if (diff > 0) {
      const firstName  = (existing.client.name ?? 'Client').split(' ')[0];
      const trackCode  = existing.trackingCode ?? params.id;
      const supplementVars = {
        first_name:      firstName,
        parcel_code:     trackCode,
        estimated_price: estimatedPrice.toLocaleString('fr'),
        confirmed_price: Number(confirmedPriceXaf).toLocaleString('fr'),
        diff:            diff.toLocaleString('fr'),
      };
      renderWaTemplate('auto_supplement', supplementVars)
        .then(msg => sendWhatsappNotification(
          existing!.client!.phone!, msg, params.id,
          'auto_supplement', supplementVars,
        )).catch(() => {});
    }
  }

  // Notify client when admin modifies parcel info (not just status)
  const infoChanged = weightKg !== undefined || priceXaf !== undefined || notes !== undefined || items !== undefined || confirmedPriceXaf !== undefined;
  if (infoChanged && existing?.clientId) {
    const code = existing.trackingCode ?? params.id;
    await createNotification(
      existing.clientId,
      'parcel_modified',
      'Colis modifié',
      `Des informations de votre colis ${code} ont été mises à jour. Vérifiez les détails dans votre espace.`,
      params.id,
    ).catch(() => {});
  }

  return NextResponse.json({ ok: true, parcel });
  } catch (e: any) {
    console.error('[PUT /api/parcels/[id]]', e);
    return NextResponse.json({ error: e?.message ?? 'Erreur serveur' }, { status: 500 });
  }
}

export async function DELETE(_: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await requirePermission('parcels');
  if (error) return error;

  try {
    const parcel = await prisma.parcel.findUnique({
      where: { id: params.id },
      select: { id: true, status: true, trackingCode: true, payment: { select: { status: true } } },
    });

    if (!parcel) {
      return NextResponse.json({ error: 'Colis introuvable' }, { status: 404 });
    }

    // Block only if the parcel is already in transit or delivered
    const BLOCKED = ['exp', 'tra', 'apd', 'dou', 'lib', 'ard', 'pdl', 'liv', 'ok'];
    if (BLOCKED.includes(parcel.status)) {
      return NextResponse.json(
        { error: `Impossible de supprimer — le colis est déjà en transit ou livré (statut "${parcel.status}"). Utilisez l'annulation.` },
        { status: 403 },
      );
    }

    // Block only if money was actually received
    if (parcel.payment?.status === 'completed') {
      return NextResponse.json(
        { error: 'Ce colis a un paiement encaissé. Remboursez le client avant de supprimer.' },
        { status: 403 },
      );
    }

    // Delete any pending/partial payment first to avoid FK constraint on hard delete
    await prisma.payment.deleteMany({
      where: { parcelId: params.id, status: { not: 'completed' } },
    }).catch(() => {});

    try {
      // Soft-delete (preferred) — requires deletedAt column
      await prisma.$executeRawUnsafe(
        `UPDATE parcels SET "deletedAt" = NOW() WHERE id = $1`,
        params.id,
      );
    } catch {
      // deletedAt column not yet migrated — fall back to hard delete
      await prisma.parcel.delete({ where: { id: params.id } });
    }

    return NextResponse.json({ ok: true, trackingCode: parcel.trackingCode });
  } catch (e: any) {
    console.error('[DELETE /api/parcels/[id]]', e);
    return NextResponse.json({ error: e?.message ?? 'Erreur serveur' }, { status: 500 });
  }
}
