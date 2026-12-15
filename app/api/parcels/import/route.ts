export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireAdmin } from '@/src/lib/api-auth';

function genTrackingCode() {
  return 'JMS-' + String(Math.floor(10000 + Math.random() * 90000));
}

// POST /api/parcels/import
// Body: { campaignId, rows: [{ clientPhone, clientName?, description?, weightKg?, priceXaf?, notes? }] }
export async function POST(req: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { campaignId, rows } = await req.json();
  if (!campaignId || !Array.isArray(rows) || rows.length === 0) {
    return NextResponse.json({ error: 'campaignId et rows sont requis.' }, { status: 400 });
  }

  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId }, select: { id: true, status: true } });
  if (!campaign) return NextResponse.json({ error: 'Cargaison introuvable.' }, { status: 404 });
  if (campaign.status !== 'enr') {
    return NextResponse.json({ error: "L'import CSV n'est possible que sur une cargaison en statut Enregistré." }, { status: 400 });
  }

  const created: string[] = [];
  const errors: { row: number; error: string }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    try {
      const phone = (row.clientPhone || '').trim();
      if (!phone) { errors.push({ row: i + 1, error: 'Numéro de téléphone manquant.' }); continue; }

      let client = await prisma.user.findFirst({ where: { phone } });
      if (!client && row.clientName) {
        const name = (row.clientName || '').trim() || phone;
        client = await prisma.user.create({
          data: {
            phone,
            name,
            email: `import+${Date.now()}_${i}@jumla.local`,
            passwordHash: '',
            role: 'client' as any,
          },
        });
      }
      if (!client) { errors.push({ row: i + 1, error: `Client introuvable pour le numéro ${phone}.` }); continue; }

      const tracking = genTrackingCode();
      await prisma.parcel.create({
        data: {
          trackingCode:  tracking,
          clientId:      client.id,
          campaignId,
          description:   (row.description || '').trim() || null,
          weightKg:      row.weightKg ? Number(row.weightKg) : 0,
          priceXaf:      row.priceXaf ? Number(row.priceXaf) : null,
          notes:         (row.notes || '').trim() || null,
          status:        'enr',
        },
      });
      created.push(tracking);
    } catch (e: any) {
      errors.push({ row: i + 1, error: e?.message ?? 'Erreur inconnue.' });
    }
  }

  return NextResponse.json({ created: created.length, errors });
}
