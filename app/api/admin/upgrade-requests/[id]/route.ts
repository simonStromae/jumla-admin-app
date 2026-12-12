export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireAdmin } from '@/src/lib/api-auth';
import { sendWhatsappNotification } from '@/src/lib/twilio';
import { writeAudit } from '@/src/lib/audit';
import { sendUpgradeDecisionEmail } from '@/src/lib/email';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { error, session } = await requireAdmin();
  if (error) return error;

  const { decision, adminNote } = await req.json() as { decision: 'approved' | 'rejected'; adminNote?: string };
  if (!['approved', 'rejected'].includes(decision)) {
    return NextResponse.json({ error: 'Decision invalide' }, { status: 400 });
  }

  // Fetch the request
  const rows = await prisma.$queryRawUnsafe<{
    id: string; userId: string; requestedType: string; status: string;
    companyName: string | null; billingAddress: string | null;
  }[]>(
    `SELECT id, "userId", "requestedType", status, "companyName", "billingAddress"
     FROM client_upgrade_requests WHERE id = $1`,
    params.id,
  );
  const request = rows[0];
  if (!request) return NextResponse.json({ error: 'Demande introuvable' }, { status: 404 });
  if (request.status !== 'pending') {
    return NextResponse.json({ error: 'Demande déjà traitée' }, { status: 409 });
  }

  // Update request status
  await prisma.$executeRawUnsafe(
    `UPDATE client_upgrade_requests
     SET status = $1, "adminNote" = $2, "updatedAt" = NOW()
     WHERE id = $3`,
    decision, adminNote ?? null, params.id,
  );

  // If approved, update the user's clientType
  if (decision === 'approved') {
    await prisma.$executeRawUnsafe(
      `UPDATE users SET "clientType" = $1, "clientTypeChosen" = true,
        "companyName" = COALESCE($2, "companyName"),
        "billingAddress" = COALESCE($3, "billingAddress")
       WHERE id = $4`,
      request.requestedType,
      request.companyName,
      request.billingAddress,
      request.userId,
    );
  }

  // Fetch user info for notification
  const userRows = await prisma.$queryRawUnsafe<{
    name: string; email: string; phone: string | null;
  }[]>(`SELECT name, email, phone FROM users WHERE id = $1`, request.userId);
  const user = userRows[0];

  if (user) {
    const typeLabel = request.requestedType === 'partenaire' ? 'Partenaire / Groupeur' : 'Commercial';
    const approved = decision === 'approved';

    const waMessage = approved
      ? `Bonjour ${user.name}, votre demande de compte ${typeLabel} sur Jumla Shipping a ete approuvee. Vous pouvez maintenant profiter de toutes les fonctionnalites associees. Bienvenue !`
      : `Bonjour ${user.name}, votre demande de compte ${typeLabel} sur Jumla Shipping a ete refusee.${adminNote ? ` Motif : ${adminNote}` : ''} Pour plus d'informations, contactez-nous.`;

    // Try WhatsApp first, fallback to email
    if (user.phone) {
      await sendWhatsappNotification(user.phone, waMessage).catch(() => {});
    }

    // Always send email too
    await sendUpgradeDecisionEmail(user.email, user.name, typeLabel, approved, adminNote).catch(() => {});
  }

  writeAudit({
    actorId:    session?.user?.id,
    actorName:  session?.user?.name,
    actorRole:  (session?.user as any)?.role,
    action:     decision === 'approved' ? 'upgrade.approved' : 'upgrade.refused',
    targetType: 'upgrade_request',
    targetId:   params.id,
    targetName: user?.name ?? request.userId,
    meta:       { requestedType: request.requestedType, adminNote: adminNote ?? null },
    ip:         req.headers.get('x-forwarded-for') ?? undefined,
  });
  return NextResponse.json({ ok: true });
}
