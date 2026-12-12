export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { requireAdmin } from '@/src/lib/api-auth';
import { getTwilioSettings, twilioSendWhatsapp, formatWhatsappNumber } from '@/src/lib/twilio';

export async function POST(req: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { clientIds, message } = await req.json() as { clientIds: string[]; message: string };
  if (!clientIds?.length || !message?.trim()) {
    return NextResponse.json({ error: 'clientIds et message sont requis' }, { status: 400 });
  }

  const { accountSid, authToken, fromNumber } = await getTwilioSettings();
  if (!accountSid || !authToken || !fromNumber) {
    return NextResponse.json({ error: 'API Twilio non configuree' }, { status: 503 });
  }

  const clients = await prisma.user.findMany({
    where: { id: { in: clientIds }, role: 'client', status: 'active' },
    select: { id: true, name: true, phone: true },
  });

  let sent = 0, skipped = 0, failed = 0;
  for (const client of clients) {
    if (!client.phone) { skipped++; continue; }
    try {
      const firstName = client.name.split(' ')[0];
      const body = message.replace('{prenom}', firstName);
      const to = formatWhatsappNumber(client.phone);
      await twilioSendWhatsapp(accountSid, authToken, fromNumber, to, body);
      sent++;
    } catch {
      failed++;
    }
  }

  return NextResponse.json({ sent, skipped, failed, total: clients.length });
}
