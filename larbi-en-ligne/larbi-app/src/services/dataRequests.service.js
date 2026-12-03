import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';
import { mailAvailable, sendMail } from './mail.service.js';

// R25-06 (2026-12-02): les demandes sur ses données (loi 18-07). Anyone can
// send one — signed in or not; it is kept with its date and a reference, the
// person gets an acknowledgement, and an administrator follows it to its answer.

const toRequest = (row) => ({
  id: row.id,
  reference: row.reference,
  name: row.name,
  email: row.email,
  kind: row.kind,
  message: row.message,
  status: row.status,
  answer: row.answer,
  answeredAt: row.answeredAt,
  createdAt: row.createdAt,
  account: Boolean(row.userId),
});

async function nextReference(tx) {
  const year = new Date().getUTCFullYear();
  const count = await tx.dataRequest.count({ where: { reference: { startsWith: `DD-${year}-` } } });
  return `DD-${year}-${String(count + 1).padStart(4, '0')}`;
}

export async function createDataRequest(prisma, user, body) {
  let row = null;
  for (let attempt = 0; attempt < 3 && !row; attempt += 1) {
    try {
      row = await prisma.$transaction(async (tx) => tx.dataRequest.create({ data: { ...body, reference: await nextReference(tx), userId: user?.id ?? null } }));
    } catch (err) {
      if (err.code !== 'P2002') throw err;
    }
  }
  if (!row) throw new HttpError(409, 'Try again', { reason: 'busy' });
  if (mailAvailable()) {
    await sendMail({
      to: row.email,
      subject: `FINCLUDIA · Votre demande ${row.reference} est enregistrée`,
      text: [
        `Bonjour ${row.name},`,
        `Votre demande concernant vos données personnelles est enregistrée sous la référence ${row.reference}, le ${row.createdAt.toISOString().slice(0, 10)}.`,
        'Nous vous répondrons à cette adresse. Gardez la référence : elle permet de suivre votre demande.',
        `Suivre vos demandes : ${env.publicUrl}/mes-donnees`,
      ].join('\n\n'),
    }).catch(() => null);
  }
  return toRequest(row);
}

export async function myDataRequests(prisma, user) {
  const rows = await prisma.dataRequest.findMany({ where: { OR: [{ userId: user.id }, { email: user.email }] }, orderBy: { createdAt: 'desc' }, take: 50 });
  return rows.map(toRequest);
}

export async function listDataRequests(prisma, { status } = {}) {
  const rows = await prisma.dataRequest.findMany({ where: status ? { status } : {}, orderBy: { createdAt: 'desc' }, take: 500 });
  const counts = await prisma.dataRequest.groupBy({ by: ['status'], _count: { _all: true } });
  return { requests: rows.map(toRequest), counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
}

export async function answerDataRequest(prisma, admin, id, { status, answer }) {
  const row = await prisma.dataRequest.findUnique({ where: { id } });
  if (!row) throw new HttpError(404, 'Request not found');
  const closing = ['answered', 'rejected'].includes(status);
  const updated = await prisma.dataRequest.update({
    where: { id },
    data: { status, answer: answer ?? row.answer, ...(closing ? { answeredAt: new Date(), answeredById: admin.id } : {}) },
  });
  if (closing && mailAvailable()) {
    await sendMail({
      to: row.email,
      subject: `FINCLUDIA · Réponse à votre demande ${row.reference}`,
      text: [`Bonjour ${row.name},`, updated.answer, `Référence : ${row.reference}.`].join('\n\n'),
    }).catch(() => null);
  }
  return toRequest(updated);
}
