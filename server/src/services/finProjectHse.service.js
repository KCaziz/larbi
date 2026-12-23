import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';

/**
 * QUESTIONS_AU_CLIENT point 7 (validated 2026-12-22) — the HSE and technical register of a project: the risks and their
 * measures, the dated inspections and their result, the non-conformities and their corrective actions, the authorizations
 * with their expiry. An authorization is flagged 30 days before it expires; an open major non-conformity blocks the reception.
 */
export const HSE_KINDS = ['risque', 'inspection', 'non_conformite', 'autorisation'];
export const HSE_CATEGORIES = ['incendie', 'electrique', 'chimique', 'chute', 'mecanique', 'bruit', 'environnement', 'autre'];
export const EXPIRY_NOTICE_DAYS = 30;
const DAY = 86_400_000;
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

export function hseSummary(items, now = new Date()) {
  const alerts = [];
  for (const i of items) {
    if (i.kind === 'autorisation' && i.status === 'open' && i.expiresAt) {
      const left = Math.ceil((new Date(i.expiresAt).getTime() - now.getTime()) / DAY);
      if (left < 0) alerts.push({ id: i.id, cle: 'authorizationExpired', label: i.label, date: day(i.expiresAt) });
      else if (left <= EXPIRY_NOTICE_DAYS) alerts.push({ id: i.id, cle: 'authorizationExpiring', label: i.label, date: day(i.expiresAt), jours: left });
    }
  }
  const majorOpen = items.filter((i) => i.kind === 'non_conformite' && i.severity === 'majeur' && i.status === 'open').length;
  if (majorOpen > 0) alerts.push({ cle: 'majorNonConformity', n: majorOpen });
  return { alertes: alerts, nonConformitesMajeuresOuvertes: majorOpen, receptionBloquee: majorOpen > 0 };
}

const out = (i) => ({ ...i, heldAt: day(i.heldAt), expiresAt: day(i.expiresAt), closedAt: day(i.closedAt) });

export async function hseView(prisma, ctx, projectId, now = new Date()) {
  const { project } = await accessTo(prisma, ctx, projectId);
  const items = await prisma.finProjectHseItem.findMany({ where: { projectId: project.id }, orderBy: [{ kind: 'asc' }, { createdAt: 'asc' }] });
  return { elements: items.map(out), ...hseSummary(items, now) };
}

export async function addHseItem(prisma, ctx, projectId, body) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'contribute');
  if (body.kind === 'inspection' && !body.heldAt) throw new HttpError(422, 'An inspection is dated', { reason: 'inspectionDateRequired' });
  if (body.kind === 'non_conformite' && !body.severity) throw new HttpError(422, 'A non-conformity has a severity', { reason: 'severityRequired' });
  if (body.kind === 'autorisation' && !body.expiresAt) throw new HttpError(422, 'An authorization has an expiry date', { reason: 'expiryRequired' });
  const item = await prisma.$transaction(async (tx) => {
    const created = await tx.finProjectHseItem.create({
      data: {
        projectId: project.id,
        kind: body.kind,
        label: body.label,
        category: body.category ?? null,
        measure: body.measure ?? null,
        heldAt: body.heldAt ? new Date(body.heldAt) : null,
        result: body.result ?? null,
        severity: body.kind === 'non_conformite' ? body.severity : null,
        correctiveAction: body.correctiveAction ?? null,
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
        createdById: ctx.member.userId,
      },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.hse.add', objectType: 'project', objectId: project.id, details: { kind: body.kind, label: body.label } });
    return created;
  });
  return out(item);
}

/** Closing a non-conformity needs its corrective action; nothing is deleted, a closed line stays in the register. */
export async function closeHseItem(prisma, ctx, projectId, itemId, body, now = new Date()) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'contribute');
  const item = await prisma.finProjectHseItem.findFirst({ where: { id: itemId, projectId: project.id } });
  if (!item) throw new HttpError(404, 'Line not found', { reason: 'hseItemNotFound' });
  if (item.status === 'closed') throw new HttpError(422, 'Already closed', { reason: 'alreadyClosed' });
  const corrective = body.correctiveAction ?? item.correctiveAction;
  if (item.kind === 'non_conformite' && !corrective) throw new HttpError(422, 'A non-conformity closes with its corrective action', { reason: 'correctiveActionRequired' });
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.finProjectHseItem.update({ where: { id: item.id }, data: { status: 'closed', closedAt: now, correctiveAction: corrective ?? null } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.hse.close', objectType: 'project', objectId: project.id, details: { id: item.id, kind: item.kind } });
    return u;
  });
  return out(updated);
}
