import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { startupLabelOf } from './finTax.service.js';
import { isIssuedInvoice } from './finBusinessView.service.js';
import { stageAndLabel, prospectConversion, pilotProgress, sprintVelocity, projectTaskIndicators } from '../utils/startupIndicatorRules.js';

/** QUESTIONS_AU_CLIENT points 10 to 13 (validated 2026-12-22): the four indicators, read from what the organisation entered. */
const dayStart = (s) => new Date(`${s}T00:00:00.000Z`);
const dayEnd = (s) => new Date(`${s}T23:59:59.999Z`);

export async function startupIndicators(prisma, ctx, { du, au } = {}, now = new Date()) {
  const to = au ? dayEnd(au) : now;
  const from = du ? dayStart(du) : new Date(Date.UTC(to.getUTCFullYear() - 1, to.getUTCMonth(), to.getUTCDate()));
  const businessId = ctx.business.id;
  const [business, prospects, actions] = await Promise.all([
    prisma.finBusiness.findUnique({ where: { id: businessId }, select: { startupStage: true, startupLabelAt: true, startupLabelRenewed: true, createdAt: true } }),
    prisma.finBusinessContact.findMany({ where: { businessId, kind: 'client', prospectAt: { not: null }, deletedAt: null }, select: { id: true, prospectAt: true } }),
    prisma.finBusinessAction.findMany({ where: { businessId }, select: { status: true, doneAt: true } }),
  ]);
  const invoices = prospects.length === 0 ? [] : await prisma.finBusinessDocument.findMany({
    where: { businessId, contactId: { in: prospects.map((p) => p.id) } },
    select: { contactId: true, issuedAt: true, docType: true, state: true, archivedAt: true, deletedAt: true },
  });
  const firstInvoiceOf = new Map();
  for (const d of invoices.filter(isIssuedInvoice)) {
    const seen = firstInvoiceOf.get(d.contactId);
    if (!seen || d.issuedAt < seen) firstInvoiceOf.set(d.contactId, d.issuedAt);
  }
  const doneDates = actions.filter((a) => a.status === 'done' && a.doneAt).map((a) => a.doneAt);
  return {
    periode: { du: from.toISOString().slice(0, 10), au: to.toISOString().slice(0, 10) },
    stadeLabel: stageAndLabel(business.startupStage, startupLabelOf(business, now)),
    prospectsConvertis: prospectConversion(prospects, firstInvoiceOf, from, to),
    progressionPilotage: pilotProgress(actions),
    velociteSprint: sprintVelocity(doneDates, now, business.createdAt),
  };
}

export async function setStartupStage(prisma, ctx, { stage }) {
  const before = await prisma.finBusiness.findUnique({ where: { id: ctx.business.id }, select: { startupStage: true } });
  await prisma.$transaction(async (tx) => {
    await tx.finBusiness.update({ where: { id: ctx.business.id }, data: { startupStage: stage } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'business.startupStage', objectType: 'business', objectId: ctx.business.id, details: { avant: before.startupStage, apres: stage } });
  });
  return { stade: stage };
}

/** A client contact recorded (or no longer) as a prospect; the first day it was recorded is kept while it stays one. */
export async function setProspect(prisma, ctx, contactId, { prospect }, now = new Date()) {
  const contact = await prisma.finBusinessContact.findFirst({ where: { id: contactId, businessId: ctx.business.id, deletedAt: null } });
  if (!contact) throw new HttpError(404, 'Contact not found', { reason: 'contactNotFound' });
  if (contact.kind !== 'client') throw new HttpError(422, 'Only a client contact can be a prospect', { reason: 'notClientContact' });
  const prospectAt = prospect ? contact.prospectAt ?? now : null;
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessContact.update({ where: { id: contactId }, data: { prospectAt } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'contact.prospect', objectType: 'contact', objectId: contactId, details: { prospect } });
  });
  return { id: contactId, prospectDepuis: prospectAt ? prospectAt.toISOString().slice(0, 10) : null };
}

/** The same indicators on one project: its tasks give the progression and the velocity; stage, label and prospects are the organisation's. */
export async function projectIndicators(prisma, ctx, projectId, now = new Date()) {
  const { accessTo } = await import('./finDiaspora.service.js');
  const { project } = await accessTo(prisma, ctx, projectId);
  const tasks = await prisma.finProjectTask.findMany({ where: { projectId: project.id }, select: { status: true, weight: true, acceptedAt: true } });
  const org = await startupIndicators(prisma, ctx, {}, now);
  return { ...projectTaskIndicators(tasks, now, project.createdAt), stadeLabel: org.stadeLabel, prospectsConvertis: org.prospectsConvertis };
}
