import { HttpError } from '../utils/httpError.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';
import { changeProblem, compareBaselines, nextBaseline, officialDueTouched, unknownActivities } from '../utils/changeRules.js';
import { approvalCheck, approvalRule, changeImpact, delegationProblem } from '../utils/changeDelegationRules.js';
import { PERMISSIONS } from '../constants/finOrganization.js';
import { CHRONO_WINDOW_MAX } from '../constants/finProjectDossier.js';

/**
 * test.txt V2-S (2026-12-23): the change requests of a project. A request names its reason and its impacts; it changes
 * nothing until someone with the right decides. An approval writes a new reference (the old one is kept in the history),
 * moves no official due date and erases no actual date. Without an approved reference (before J3) the project is edited
 * directly: there is nothing to change yet.
 */

const over = (project) => project.phase === 'closed' || project.phase === 'abandoned';
const present = (c) => ({ id: c.id, approbations: (c.approvals ?? []).map((a) => ({ par: a.userId, le: a.at, note: a.note ?? null })), numero: c.number, titre: c.title, motif: c.reason, impacts: c.impacts ?? {}, proposition: c.proposal ?? null, statut: c.status, demandePar: c.requestedById, decidePar: c.decidedById ?? null, decideLe: c.decidedAt ?? null, noteDecision: c.decisionNote ?? null, versionAvant: c.oldVersion, versionApres: c.newVersion ?? null, creeLe: c.createdAt });

/**
 * SOC-F036: the people who manage the project — the roles that manage every project, and the members it is shared with
 * for managing. They are the only possible delegates and committee members.
 */
async function managersOf(prisma, ctx, projectId, now = new Date()) {
  const roles = PERMISSIONS['project.manage'];
  const members = await prisma.finOrganizationMember.findMany({ where: { businessId: ctx.business.id, status: 'active', userId: { not: null } }, select: { id: true, userId: true, email: true, role: true, user: { select: { name: true } } } });
  const shares = await prisma.finBusinessProjectShare.findMany({ where: { projectId, access: 'manage', revokedAt: null, OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, select: { memberId: true } });
  const shared = new Set(shares.map((x) => x.memberId));
  return members.filter((m) => roles.includes(m.role) || shared.has(m.id)).map((m) => ({ userId: m.userId, nom: m.user?.name ?? m.email, role: m.role }));
}

const ruleOf = (project, ctx) => approvalRule({ mode: project.dossier?.mode ?? null, publicKey: ctx.business.publicKey ?? null, delegation: project.delegation ?? null });

export async function changesView(prisma, ctx, projectId) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  const rows = await prisma.finProjectChange.findMany({ where: { projectId }, orderBy: { number: 'desc' } });
  const baseline = project.baseline ?? null;
  const rule = ruleOf(project, ctx);
  const managers = await managersOf(prisma, ctx, projectId);
  const me = { userId: ctx.member.userId, role: ctx.member.role };
  // Each pending request says what it changes and whether the person reading may approve it, and why not.
  const decision = (c) => {
    if (c.status !== 'submitted') return {};
    const impact = changeImpact(baseline, c.proposal);
    const check = approvalCheck({ rule, member: me, access, impact, approvals: c.approvals ?? [], requestedById: c.requestedById });
    return { impact, peutApprouver: check.ok, motifRefus: check.ok ? null : check.reason, approbationFinale: Boolean(check.complete) };
  };
  return {
    regle: { ...rule, delegues: rule.delegues?.map((d) => ({ ...d, nom: managers.find((m) => m.userId === d.userId)?.nom ?? null })) },
    delegation: project.delegation ?? null,
    gestionnaires: managers,
    peutDeleguer: access === 'manage',
    version: project.version,
    changements: rows.map((c) => ({ ...present(c), ...decision(c) })),
    ...summary(rows, baseline),
  };
}

function summary(rows, baseline) {
  return { referenceVersion: baseline ? (baseline.version ?? 1) : null, reference: baseline ? { budget: baseline.budget, figeLe: baseline.figeLe, versionPlanning: baseline.planning ? (baseline.planning.version ?? 1) : null, historique: (baseline.historique ?? []).map((h) => ({ version: h.version, versionPlanning: h.planning ? (h.planning.version ?? 1) : null, budget: h.budget, figeLe: h.figeLe, changement: h.changeId ?? null })) } : null, enAttente: rows.filter((r) => r.status === 'submitted').length };
}

export async function submitChange(prisma, ctx, projectId, body) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'contribute');
  if (over(project)) throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  if (!project.baseline) throw new HttpError(422, 'There is no approved reference to change yet', { reason: 'noBaseline' });
  const problem = changeProblem(body);
  if (problem) throw new HttpError(422, 'The request is not complete', problem);
  const frozen = project.baseline.planning?.items ?? [];
  const official = officialDueTouched(body.proposal, frozen);
  if (official.length > 0) throw new HttpError(422, 'An official due date is never moved by the planning', { reason: 'officialDueFrozen', ids: official });
  const unknown = unknownActivities(body.proposal, frozen);
  if (unknown.length > 0) throw new HttpError(422, 'These activities are not in the reference', { reason: 'unknownActivity', ids: unknown });
  for (const p of body.proposal?.planning ?? []) {
    const old = frozen.find((i) => i.id === p.id);
    if ((p.to ?? old.to) < (p.from ?? old.from)) throw new HttpError(422, 'The end comes after the start', { reason: 'windowInverted', id: p.id });
    // GP-F15: never past the last window of the reference's unit (730 days, 104 weeks or 104 months).
    const last = CHRONO_WINDOW_MAX[project.baseline.planning?.unit] ?? 104;
    if ((p.to ?? old.to) > last || (p.from ?? old.from) > last) throw new HttpError(422, 'A window goes beyond the last one of the unit', { reason: 'windowBeyondUnit', id: p.id, max: last });
  }
  return prisma.$transaction(async (tx) => {
    const last = await tx.finProjectChange.findFirst({ where: { projectId }, orderBy: { number: 'desc' }, select: { number: true } });
    const row = await tx.finProjectChange.create({
      data: { projectId, number: (last?.number ?? 0) + 1, title: body.title, reason: body.reason, impacts: body.impacts ?? {}, proposal: body.proposal ?? null, requestedById: ctx.member.userId, oldVersion: project.baseline.version ?? 1 },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.change.submitted', objectType: 'project', objectId: projectId, details: { changeId: row.id, number: row.number } });
    return present(row);
  });
}

export async function decideChange(prisma, ctx, projectId, changeId, body, now = new Date()) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'manage');
  // An auto-entrepreneur's holder decides alone, like the approval of the project itself.
  if (ctx.business.publicKey === 'PUB-02' && ctx.member.role !== 'owner') throw new HttpError(403, 'Only the holder decides this for an auto-entrepreneur', { reason: 'holderOnly' });
  const rule = ruleOf(project, ctx);
  if (over(project)) throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  const change = await prisma.finProjectChange.findFirst({ where: { id: changeId, projectId } });
  if (!change) throw new HttpError(404, 'Change not found', { reason: 'changeNotFound' });
  if (change.status !== 'submitted') throw new HttpError(422, 'This request is already decided', { reason: 'alreadyDecided' });
  // SOC-F036: a delegate refuses only what they could approve; a committee member refuses for the committee.
  const impact = changeImpact(project.baseline, change.proposal);
  const check = approvalCheck({ rule, member: { userId: ctx.member.userId, role: ctx.member.role }, access, impact, approvals: change.approvals ?? [], requestedById: change.requestedById });
  if (!check.ok && !(body.decision === 'rejected' && rule.type === 'comite' && check.reason === 'alreadyApprovedByYou')) {
    throw new HttpError(403, 'This decision is outside your delegation', { reason: check.reason, rule: rule.type, impact });
  }
  // Two decisions at the same time: the request is locked, read again, and the second one sees what the first did.
  const lock = async (tx) => {
    await tx.$queryRaw`SELECT id FROM fin_project_changes WHERE id = ${changeId} FOR UPDATE`;
    const fresh = await tx.finProjectChange.findUnique({ where: { id: changeId } });
    if (fresh.status !== 'submitted') throw new HttpError(422, 'This request is already decided', { reason: 'alreadyDecided' });
    if (JSON.stringify(fresh.approvals ?? []) !== JSON.stringify(change.approvals ?? [])) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
  };
  if (body.decision === 'rejected') {
    return prisma.$transaction(async (tx) => {
      await lock(tx);
      const row = await tx.finProjectChange.update({ where: { id: changeId }, data: { status: 'rejected', decidedById: ctx.member.userId, decidedAt: now, decisionNote: body.note ?? null } });
      await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.change.rejected', objectType: 'project', objectId: projectId, details: { changeId, number: change.number } });
      return present(row);
    });
  }
  const baseline = project.baseline;
  if (!baseline) throw new HttpError(422, 'There is no approved reference to change yet', { reason: 'noBaseline' });
  const approvals = [...(change.approvals ?? []), { userId: ctx.member.userId, at: now.toISOString(), note: body.note ?? null }];
  // A committee approval that is not the last one is kept; the request stays submitted and the reference does not move.
  if (!check.complete) {
    return prisma.$transaction(async (tx) => {
      await lock(tx);
      await tx.finProjectChange.update({ where: { id: changeId }, data: { approvals } });
      await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.change.approval', objectType: 'project', objectId: projectId, details: { changeId, number: change.number, approbations: approvals.length, requises: rule.taille } });
      return present(await tx.finProjectChange.findUnique({ where: { id: changeId } }));
    });
  }
  if ((baseline.version ?? 1) !== change.oldVersion) throw new HttpError(409, 'The reference changed since this request', { reason: 'baselineMoved' });
  const touches = Boolean(change.proposal && (change.proposal.budget !== undefined || (change.proposal.planning ?? []).length > 0));
  return prisma.$transaction(async (tx) => {
    await lock(tx);
    let newVersion = null;
    let proposal = change.proposal;
    if (touches) {
      const { baseline: next, windows } = nextBaseline(baseline, change.proposal, { changeId, number: change.number, at: now.toISOString() });
      newVersion = next.version;
      proposal = { ...change.proposal, comparaison: compareBaselines(baseline, next) };
      const data = { baseline: next, version: { increment: 1 } };
      if (next.budget !== project.budget) data.budget = next.budget;
      if (windows.size > 0 && project.dossier?.chrono) {
        data.dossier = { ...project.dossier, chrono: { ...project.dossier.chrono, items: project.dossier.chrono.items.map((i) => (windows.has(i.id) ? { ...i, from: windows.get(i.id).from ?? i.from, to: windows.get(i.id).to ?? i.to } : i)) } };
      }
      const { count } = await tx.finBusinessProject.updateMany({ where: { id: projectId, version: project.version }, data });
      if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
    }
    const row = await tx.finProjectChange.update({ where: { id: changeId }, data: { status: 'approved', decidedById: ctx.member.userId, decidedAt: now, decisionNote: body.note ?? null, newVersion, proposal, approvals } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.change.approved', objectType: 'project', objectId: projectId, details: { changeId, number: change.number, avant: change.oldVersion, apres: newVersion, regle: rule.type, approbations: approvals.map((a) => a.userId) } });
    return present(row);
  });
}

/**
 * SOC-F036: the delegation of a project — the delegates with their amount and delay, and the size of the committee. Only
 * those who manage the project write it; every delegate is one of them. Each save is in the journal with what it replaced.
 */
export async function saveDelegation(prisma, ctx, projectId, body, ifMatch) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'manage');
  checkVersion(project, ifMatch);
  if (over(project)) throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  const managers = await managersOf(prisma, ctx, projectId);
  const problem = delegationProblem(body, new Set(managers.map((m) => m.userId)));
  if (problem) throw new HttpError(422, 'The delegation is not consistent', problem);
  const delegation = {
    approvers: (body.approvers ?? []).map((a) => ({ userId: a.userId, maxAmount: a.maxAmount ?? null, maxDelayDays: a.maxDelayDays ?? null })),
    committeeSize: body.committeeSize ?? null,
  };
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessProject.updateMany({ where: { id: projectId, version: project.version }, data: { delegation, version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.delegation', objectType: 'project', objectId: projectId, details: { avant: project.delegation ?? null, apres: delegation } });
    return { delegation, regle: approvalRule({ mode: project.dossier?.mode ?? null, publicKey: ctx.business.publicKey ?? null, delegation }) };
  });
}
