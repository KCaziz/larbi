import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';

/**
 * QUESTIONS_AU_CLIENT point 9 (validated 2026-12-22) — the organisation gives an accounting firm a mandate limited to one
 * project: its purpose, its start and end dates. The firm sees that project only, and the mandate stops by itself at its end
 * date (nothing to run: every reading checks the dates).
 */
export const PROJECT_MANDATE_PURPOSES = ['montage_financement', 'suivi_comptable', 'revue'];
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const inForce = (now) => ({ revokedAt: null, startsAt: { lte: now }, endsAt: { gt: now } });
const state = (m, now) => (m.revokedAt ? 'revoque' : m.endsAt <= now ? 'termine' : m.startsAt > now ? 'a_venir' : 'en_vigueur');
const out = (m, now) => ({ id: m.id, cabinet: m.space?.name ?? null, spaceId: m.spaceId, purpose: m.purpose, startsAt: day(m.startsAt), endsAt: day(m.endsAt), etat: state(m, now) });

export async function projectMandates(prisma, ctx, projectId, now = new Date()) {
  const { project } = await accessTo(prisma, ctx, projectId);
  const list = await prisma.finProjectFirmMandate.findMany({ where: { projectId: project.id }, include: { space: { select: { name: true } } }, orderBy: { startsAt: 'desc' } });
  return { mandats: list.map((m) => out(m, now)) };
}

export async function grantProjectMandate(prisma, ctx, projectId, body, now = new Date()) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'manage');
  if (body.consent !== true) throw new HttpError(422, 'A mandate needs explicit consent', { reason: 'consentRequired' });
  // test.txt MOD22 / DATA-48: an auto-entrepreneur's project never goes to a firm.
  if (ctx.business.publicKey === 'PUB-02') throw new HttpError(422, 'An auto-entrepreneur project has no firm mandate', { reason: 'noFirmForAutoEntrepreneur' });
  const space = await prisma.finPartnerSpace.findFirst({ where: { id: body.spaceId, kind: 'accounting', active: true } });
  if (!space) throw new HttpError(404, 'Accounting firm not found', { reason: 'firmNotFound' });
  const startsAt = new Date(body.startsAt);
  const endsAt = new Date(body.endsAt);
  if (endsAt <= startsAt) throw new HttpError(422, 'The mandate ends before it starts', { reason: 'datesOutOfOrder' });
  if (endsAt <= now) throw new HttpError(422, 'The mandate would already be over', { reason: 'mandateAlreadyOver' });
  const clash = await prisma.finProjectFirmMandate.findFirst({ where: { projectId: project.id, spaceId: space.id, revokedAt: null, endsAt: { gt: now } } });
  if (clash) throw new HttpError(409, 'A mandate is already in force for this firm on this project', { reason: 'mandateExists' });
  const created = await prisma.$transaction(async (tx) => {
    const m = await tx.finProjectFirmMandate.create({ data: { projectId: project.id, spaceId: space.id, purpose: body.purpose, startsAt, endsAt, grantedById: ctx.member.userId }, include: { space: { select: { name: true } } } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.mandate.grant', objectType: 'project', objectId: project.id, details: { spaceId: space.id, purpose: body.purpose, endsAt: day(endsAt) } });
    return m;
  });
  return out(created, now);
}

export async function revokeProjectMandate(prisma, ctx, projectId, mandateId, now = new Date()) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'manage');
  const m = await prisma.finProjectFirmMandate.findFirst({ where: { id: mandateId, projectId: project.id, revokedAt: null } });
  if (!m) throw new HttpError(404, 'Mandate not found', { reason: 'mandateNotFound' });
  await prisma.$transaction(async (tx) => {
    await tx.finProjectFirmMandate.update({ where: { id: m.id }, data: { revokedAt: now } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.mandate.revoke', objectType: 'project', objectId: project.id, details: { id: m.id } });
  });
  return { id: m.id, etat: 'revoque' };
}

// ---- the firm's side: only the projects of a mandate in force -----------------------------------------------------------

async function firmMember(prisma, spaceId, userId) {
  const member = await prisma.finPartnerSpaceMember.findFirst({ where: { spaceId, userId, space: { active: true, kind: 'accounting' } } });
  // 404, not 403: a space one is not a member of does not exist for them.
  if (!member) throw new HttpError(404, 'Space not found', { reason: 'spaceNotFound' });
  return member;
}

// DATA-48 (2026-12-23): once the firm's manager assigns a mandate to named collaborators, only they (and the managers)
// see the project; a mandate with no assignment stays open to every member of the firm.
const sees = (m, member) => member.role === 'manager' || !Array.isArray(m.assignees) || m.assignees.includes(member.userId);

export async function firmProjects(prisma, spaceId, userId, now = new Date()) {
  const member = await firmMember(prisma, spaceId, userId);
  const list = await prisma.finProjectFirmMandate.findMany({
    where: { spaceId, ...inForce(now) },
    include: { project: { select: { id: true, name: true, phase: true, currency: true, business: { select: { name: true } } } } },
    orderBy: { endsAt: 'asc' },
  });
  return { projets: list.filter((m) => sees(m, member)).map((m) => ({ mandat: m.id, collaborateurs: Array.isArray(m.assignees) ? m.assignees : null, purpose: m.purpose, endsAt: day(m.endsAt), projet: { id: m.project.id, nom: m.project.name, phase: m.project.phase, entreprise: m.project.business?.name ?? null } })) };
}

export async function firmProject(prisma, spaceId, userId, mandateId, now = new Date()) {
  const member = await firmMember(prisma, spaceId, userId);
  const m = await prisma.finProjectFirmMandate.findFirst({
    where: { id: mandateId, spaceId, ...inForce(now) },
    include: { project: { include: { milestones: { orderBy: { dueAt: 'asc' } }, expenses: { orderBy: { spentAt: 'desc' } }, fundings: { orderBy: { createdAt: 'asc' } } } } },
  });
  // A mandate over, revoked or not yet started is not found: the firm sees nothing outside the dates.
  if (!m || !sees(m, member)) throw new HttpError(404, 'Mandate not found', { reason: 'mandateNotFound' });
  const p = m.project;
  return {
    purpose: m.purpose,
    endsAt: day(m.endsAt),
    projet: { id: p.id, nom: p.name, phase: p.phase, devise: p.currency, budget: p.budget },
    jalons: p.milestones.map((j) => ({ label: j.label, dueAt: day(j.dueAt), status: j.status })),
    depenses: p.expenses.map((e) => ({ label: e.label, amount: e.amount, currency: e.currency, spentAt: day(e.spentAt), paidAt: day(e.paidAt), status: e.status })),
    financements: p.fundings.map((f) => ({ kind: f.kind, label: f.label, amount: f.amount, currency: f.currency, status: f.status })),
  };
}

/** DATA-48: the firm's manager assigns a project mandate to collaborators of the firm (an empty list = managers only). */
export async function assignFirmProject(prisma, spaceId, userId, mandateId, body, now = new Date()) {
  const member = await firmMember(prisma, spaceId, userId);
  if (member.role !== 'manager') throw new HttpError(403, 'Only a manager of the firm assigns a mandate', { reason: 'managerOnly' });
  const m = await prisma.finProjectFirmMandate.findFirst({ where: { id: mandateId, spaceId, ...inForce(now) }, include: { project: { select: { businessId: true } } } });
  if (!m) throw new HttpError(404, 'Mandate not found', { reason: 'mandateNotFound' });
  const ids = [...new Set(body.userIds)];
  const found = await prisma.finPartnerSpaceMember.count({ where: { spaceId, userId: { in: ids } } });
  if (found !== ids.length) throw new HttpError(422, 'Each collaborator is a member of the firm', { reason: 'notAFirmMember' });
  await prisma.$transaction(async (tx) => {
    await tx.finProjectFirmMandate.update({ where: { id: m.id }, data: { assignees: ids } });
    await tx.finFirmEvent.create({ data: { spaceId, businessId: m.project.businessId, actorId: userId, action: 'project.assign', objectId: m.id, details: { userIds: ids } } });
  });
  return { mandat: m.id, collaborateurs: ids };
}
