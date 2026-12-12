export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireAdmin } from '@/src/lib/api-auth';
import { sendWhatsappNotification } from '@/src/lib/twilio';
import { writeAudit } from '@/src/lib/audit';
import { Resend } from 'resend';

const TYPE_LABELS: Record<string, string> = {
  retard:    'Retard de livraison',
  endommage: 'Colis endommage',
  perdu:     'Colis perdu',
  autre:     'Autre probleme',
};

const STATUS_LABELS: Record<string, string> = {
  ouverte:  'ouverte',
  en_cours: 'en cours de traitement',
  resolue:  'resolue',
  rejetee:  'rejetee',
};

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await requireAdmin();
  if (error) return error;

  const rows = await prisma.$queryRawUnsafe<{
    id: string; type: string; message: string; status: string;
    trackingCode: string | null; adminNote: string | null;
    createdAt: Date; updatedAt: Date; resolvedAt: Date | null;
    clientId: string; clientName: string; clientEmail: string; clientPhone: string | null;
  }[]>(
    `SELECT r.id, r.type, r.message, r.status, r."trackingCode", r."adminNote",
            r."createdAt", r."updatedAt", r."resolvedAt",
            u.id AS "clientId", u.name AS "clientName", u.email AS "clientEmail", u.phone AS "clientPhone"
     FROM reclamations r
     JOIN users u ON u.id = r."clientId"
     WHERE r.id = $1`,
    params.id,
  );
  if (!rows[0]) return NextResponse.json({ error: 'Introuvable' }, { status: 404 });
  return NextResponse.json({ reclamation: rows[0] });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { error, session } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'Corps invalide' }, { status: 400 });

  const { status, adminNote } = body as { status?: string; adminNote?: string };
  const validStatuses = ['ouverte', 'en_cours', 'resolue', 'rejetee'];
  if (status && !validStatuses.includes(status)) {
    return NextResponse.json({ error: 'Statut invalide' }, { status: 400 });
  }

  // Fetch current
  const rows = await prisma.$queryRawUnsafe<{
    id: string; status: string; type: string;
    clientId: string; clientName: string; clientEmail: string; clientPhone: string | null;
  }[]>(
    `SELECT r.id, r.status, r.type,
            u.id AS "clientId", u.name AS "clientName", u.email AS "clientEmail", u.phone AS "clientPhone"
     FROM reclamations r JOIN users u ON u.id = r."clientId"
     WHERE r.id = $1`,
    params.id,
  );
  const rec = rows[0];
  if (!rec) return NextResponse.json({ error: 'Introuvable' }, { status: 404 });

  const newStatus = status ?? rec.status;
  const resolvedAt = ['resolue', 'rejetee'].includes(newStatus) ? 'NOW()' : 'NULL';

  await prisma.$executeRawUnsafe(
    `UPDATE reclamations
     SET status = $1,
         "adminNote" = $2,
         "resolvedAt" = ${resolvedAt === 'NOW()' ? 'NOW()' : 'NULL'},
         "updatedAt" = NOW()
     WHERE id = $3`,
    newStatus,
    adminNote !== undefined ? adminNote : null,
    params.id,
  );

  // Notify client if status changed
  if (status && status !== rec.status) {
    const typeLabel = TYPE_LABELS[rec.type] ?? rec.type;
    const statusLabel = STATUS_LABELS[status] ?? status;
    const noteText = adminNote ? ` Commentaire de notre equipe : ${adminNote}` : '';

    const waMsg = `Bonjour ${rec.clientName}, votre reclamation "${typeLabel}" sur Jumla Shipping est maintenant ${statusLabel}.${noteText} Pour toute question, contactez-nous.`;

    if (rec.clientPhone) {
      await sendWhatsappNotification(rec.clientPhone, waMsg).catch(() => {});
    }

    if (process.env.RESEND_API_KEY) {
      const resend = new Resend(process.env.RESEND_API_KEY);
      await resend.emails.send({
        from: process.env.RESEND_FROM_EMAIL ?? 'Jumla Shipping <onboarding@resend.dev>',
        to: rec.clientEmail,
        subject: `Mise a jour de votre reclamation - Jumla Shipping`,
        html: `
          <div style="font-family:sans-serif;max-width:560px;margin:0 auto">
            <div style="background:linear-gradient(135deg,#0D2E6E 0%,#1B4FD8 100%);padding:20px 28px;border-radius:12px 12px 0 0">
              <div style="color:#00B4D8;font-size:18px;font-weight:800">Mise a jour de reclamation</div>
              <div style="color:rgba(255,255,255,.5);font-size:12px;margin-top:2px">Jumla Shipping</div>
            </div>
            <div style="background:#fff;padding:28px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 12px 12px">
              <p style="font-size:14px;color:#374151">Bonjour ${rec.clientName},</p>
              <p style="font-size:14px;color:#374151">
                Votre reclamation <strong>${typeLabel}</strong> est desormais <strong>${statusLabel}</strong>.
              </p>
              ${adminNote ? `<div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:16px;font-size:13px;color:#374151;margin-top:16px"><strong>Commentaire :</strong> ${adminNote.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>` : ''}
              <p style="font-size:13px;color:#9ca3af;margin-top:24px">Pour toute question, repondez a cet email ou contactez notre support.</p>
            </div>
          </div>
        `,
      }).catch(() => {});
    }
  }

  writeAudit({
    actorId:    session?.user?.id,
    actorName:  session?.user?.name,
    actorRole:  (session?.user as any)?.role,
    action:     'reclamation.status',
    targetType: 'reclamation',
    targetId:   params.id,
    targetName: rec.clientName,
    meta:       { from: rec.status, to: newStatus, adminNote: adminNote ?? null },
    ip:         req.headers.get('x-forwarded-for') ?? undefined,
  });
  return NextResponse.json({ ok: true });
}
