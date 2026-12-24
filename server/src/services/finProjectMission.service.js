import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';
import { documentSettlement, isIssuedInvoice } from './finBusinessView.service.js';

/**
 * TST-00084 (24/12): « Un architecte rattache factures et jalons à une mission ». A mission is a project of the
 * practice; an issued sale invoice is tied to one mission only, and optionally to the milestone it bills.
 * Default rules, to be confirmed by the client:
 *  - only an issued sale invoice of the organisation can be tied (no quote, no draft, no purchase);
 *  - an invoice tied to a milestone not accepted yet is flagged « facturé avant acceptation »;
 *  - an accepted milestone with no invoice is flagged « à facturer »;
 *  - what is received is read on the invoices' own payments, never typed again.
 */
async function missionOf(prisma, ctx, projectId, wanted) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, wanted);
  return project;
}

export async function missionView(prisma, ctx, projectId) {
  const project = await missionOf(prisma, ctx, projectId, 'read');
  const [links, milestones] = await Promise.all([
    prisma.finProjectMissionInvoice.findMany({ where: { projectId }, include: { document: true }, orderBy: { createdAt: 'asc' } }),
    prisma.finBusinessProjectMilestone.findMany({ where: { projectId }, orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }] }),
  ]);
  const docIds = links.map((l) => l.documentId);
  const [payments, credits] = await Promise.all([
    prisma.finBusinessPayment.findMany({ where: { documentId: { in: docIds } } }),
    prisma.finBusinessDocument.findMany({ where: { relatedId: { in: docIds }, docType: 'credit_note' } }),
  ]);
  const creditIds = credits.map((c) => c.id);
  const refunds = creditIds.length ? await prisma.finBusinessPayment.findMany({ where: { documentId: { in: creditIds } } }) : [];
  const factures = links.map((l) => {
    const st = documentSettlement(l.document, [...payments, ...refunds], credits);
    const ms = milestones.find((m) => m.id === l.milestoneId) ?? null;
    return {
      id: l.id,
      documentId: l.documentId,
      numero: l.document.number,
      libelle: l.document.label,
      emiseLe: l.document.issuedAt,
      devise: l.document.currency,
      total: st.net,
      encaisse: st.settled - st.refunded,
      reste: st.outstanding,
      etat: st.state,
      jalonId: l.milestoneId,
      factureAvantAcceptation: Boolean(ms && ms.status !== 'accepted'),
    };
  });
  // TST-00107 (24/12): each milestone tied to the budget — its planned share (budget × cumulated weights) and what
  // was spent by its date (accepted: the day it was accepted; otherwise its due date, or today). Paid or not,
  // rejected expenses excluded, in the project's currency only. A default rule, to be confirmed.
  const expenses = await prisma.finBusinessProjectExpense.findMany({ where: { projectId, currency: project.currency, status: { not: 'rejected' } }, select: { amount: true, spentAt: true } });
  const now = new Date();
  let cumul = 0;
  const jalons = milestones.map((m) => {
    const mine = factures.filter((f) => f.jalonId === m.id);
    cumul += m.weight;
    const at = m.status === 'accepted' && m.decidedAt ? new Date(m.decidedAt) : m.dueAt && new Date(m.dueAt) < now ? new Date(m.dueAt) : now;
    const planned = project.budget ? Math.round((project.budget * Math.min(cumul, 100)) / 100) : null;
    const spent = expenses.filter((e) => new Date(e.spentAt) <= at).reduce((a, e) => a + e.amount, 0);
    return {
      id: m.id,
      libelle: m.label,
      poids: m.weight,
      echeance: m.dueAt,
      statut: m.status,
      factures: mine.map((f) => f.id),
      aFacturer: m.status === 'accepted' && mine.length === 0,
      budget: { prevuCumule: planned, depenseALaDate: spent, ecart: planned === null ? null : planned - spent, depassement: planned !== null && spent > planned, date: at.toISOString().slice(0, 10) },
    };
  });
  const same = factures.filter((f) => f.devise === project.currency);
  const sum = (rows, k) => rows.reduce((a, r) => a + r[k], 0);
  return {
    devise: project.currency,
    factures,
    jalons,
    totaux: { facture: sum(same, 'total'), encaisse: sum(same, 'encaisse'), reste: sum(same, 'reste'), autresDevises: factures.length - same.length },
    alertes: { aFacturer: jalons.filter((j) => j.aFacturer).length, factureAvantAcceptation: factures.filter((f) => f.factureAvantAcceptation).length },
    regle: 'default',
  };
}

export async function linkMissionInvoice(prisma, ctx, projectId, body) {
  await missionOf(prisma, ctx, projectId, 'manage');
  const document = await prisma.finBusinessDocument.findFirst({ where: { id: body.documentId, businessId: ctx.business.id } });
  if (!document) throw new HttpError(404, 'Document not found', { reason: 'documentNotFound' });
  if (document.kind !== 'sale' || !isIssuedInvoice(document)) throw new HttpError(422, 'Only an issued sale invoice', { reason: 'notAnIssuedInvoice' });
  if (body.milestoneId) {
    const ms = await prisma.finBusinessProjectMilestone.findFirst({ where: { id: body.milestoneId, projectId } });
    if (!ms) throw new HttpError(422, 'This milestone is not of the mission', { reason: 'milestoneNotOfProject' });
  }
  const taken = await prisma.finProjectMissionInvoice.findUnique({ where: { documentId: document.id } });
  if (taken && taken.projectId !== projectId) throw new HttpError(409, 'This invoice is tied to another mission', { reason: 'invoiceAlreadyLinked' });
  return prisma.$transaction(async (tx) => {
    const row = taken
      ? await tx.finProjectMissionInvoice.update({ where: { id: taken.id }, data: { milestoneId: body.milestoneId ?? null } })
      : await tx.finProjectMissionInvoice.create({ data: { projectId, documentId: document.id, milestoneId: body.milestoneId ?? null, createdById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'mission.invoiceLinked', objectType: 'project', objectId: projectId, details: { documentId: document.id, number: document.number, milestoneId: body.milestoneId ?? null } });
    return row;
  });
}

export async function unlinkMissionInvoice(prisma, ctx, projectId, id) {
  await missionOf(prisma, ctx, projectId, 'manage');
  const row = await prisma.finProjectMissionInvoice.findFirst({ where: { id, projectId } });
  if (!row) throw new HttpError(404, 'Link not found', { reason: 'linkNotFound' });
  return prisma.$transaction(async (tx) => {
    await tx.finProjectMissionInvoice.delete({ where: { id } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'mission.invoiceUnlinked', objectType: 'project', objectId: projectId, details: { documentId: row.documentId } });
    return { id };
  });
}
