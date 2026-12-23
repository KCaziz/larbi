import { HttpError } from '../utils/httpError.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { startupLabelOf } from './finTax.service.js';

/**
 * QUESTIONS_AU_CLIENT point 8 (validated 2026-12-22) — two steps apart. The request: filing date, organism, pieces, status
 * (déposée, en instruction, accordée, refusée; stored deposee, instruction, accordee, refusee — the columns are short). The decision: date and number; the label lasts 4 years, renewable 2 years,
 * and a reminder is shown 90 days before its end. A decision granted while a label is in force is its renewal.
 */
export const LABEL_STATUSES = ['deposee', 'instruction', 'accordee', 'refusee'];
const NEXT = { deposee: ['instruction', 'accordee', 'refusee'], instruction: ['accordee', 'refusee'], accordee: [], refusee: [] };
export const LABEL_REMINDER_DAYS = 90;
const DAY = 86_400_000;
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const out = (r) => ({ ...r, filedAt: day(r.filedAt), decidedAt: day(r.decidedAt), pieces: r.pieces ?? [] });

export function labelReminder(label, now = new Date()) {
  if (!label || !label.actif) return null;
  const left = Math.ceil((new Date(`${label.finLe}T23:59:59.999Z`).getTime() - now.getTime()) / DAY);
  return left <= LABEL_REMINDER_DAYS ? { finLe: label.finLe, jours: left } : null;
}

export async function labelView(prisma, ctx, now = new Date()) {
  const business = await prisma.finBusiness.findUnique({ where: { id: ctx.business.id }, select: { startupLabelAt: true, startupLabelRenewed: true } });
  const requests = await prisma.finBusinessLabelRequest.findMany({ where: { businessId: ctx.business.id }, orderBy: { filedAt: 'desc' } });
  const label = startupLabelOf(business, now);
  return { label, rappel: labelReminder(label, now), demandes: requests.map(out) };
}

export async function fileLabelRequest(prisma, ctx, body) {
  const created = await prisma.$transaction(async (tx) => {
    const r = await tx.finBusinessLabelRequest.create({ data: { businessId: ctx.business.id, filedAt: new Date(body.filedAt), organism: body.organism, pieces: body.pieces ?? [], createdById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'label.request', objectType: 'labelRequest', objectId: r.id, details: { organism: body.organism } });
    return r;
  });
  return out(created);
}

export async function decideLabelRequest(prisma, ctx, id, body, now = new Date()) {
  const request = await prisma.finBusinessLabelRequest.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!request) throw new HttpError(404, 'Request not found', { reason: 'labelRequestNotFound' });
  checkVersion(request, body.version);
  if (!NEXT[request.status].includes(body.status)) throw new HttpError(422, 'This step does not follow', { reason: 'labelStepNotAllowed' });
  const decided = body.status === 'accordee' || body.status === 'refusee';
  if (decided && !body.decidedAt) throw new HttpError(422, 'A decision is dated', { reason: 'decisionDateRequired' });
  if (body.status === 'accordee' && !body.decisionNumber) throw new HttpError(422, 'A granted label has its number', { reason: 'decisionNumberRequired' });
  const business = await prisma.finBusiness.findUnique({ where: { id: ctx.business.id }, select: { startupLabelAt: true, startupLabelRenewed: true } });
  const current = startupLabelOf(business, now);
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.finBusinessLabelRequest.update({
      where: { id: request.id },
      data: { status: body.status, decidedAt: decided ? new Date(body.decidedAt) : null, decisionNumber: body.decisionNumber ?? null, version: { increment: 1 } },
    });
    if (body.status === 'accordee') {
      // A label in force (not yet renewed) is renewed for 2 years; otherwise the decision starts a new label of 4 years.
      const renewal = current?.actif && !current.renouvele;
      await tx.finBusiness.update({ where: { id: ctx.business.id }, data: renewal ? { startupLabelRenewed: true } : { startupLabelAt: new Date(body.decidedAt), startupLabelRenewed: false } });
    }
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'label.decision', objectType: 'labelRequest', objectId: request.id, details: { status: body.status, decisionNumber: body.decisionNumber ?? null } });
    return u;
  });
  return out(updated);
}
