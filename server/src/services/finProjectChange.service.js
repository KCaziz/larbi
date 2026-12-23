import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';
import { changeProblem, compareBaselines, nextBaseline, officialDueTouched, unknownActivities } from '../utils/changeRules.js';

/**
 * test.txt V2-S (2026-12-23): the change requests of a project. A request names its reason and its impacts; it changes
 * nothing until someone with the right decides. An approval writes a new reference (the old one is kept in the history),
 * moves no official due date and erases no actual date. Without an approved reference (before J3) the project is edited
 * directly: there is nothing to change yet.
 */

const over = (project) => project.phase === 'closed' || project.phase === 'abandoned';
const present = (c) => ({ id: c.id, numero: c.number, titre: c.title, motif: c.reason, impacts: c.impacts ?? {}, proposition: c.proposal ?? null, statut: c.status, demandePar: c.requestedById, decidePar: c.decidedById ?? null, decideLe: c.decidedAt ?? null, noteDecision: c.decisionNote ?? null, versionAvant: c.oldVersion, versionApres: c.newVersion ?? null, creeLe: c.createdAt });

export async function changesView(prisma, ctx, projectId) {
  const { project } = await accessTo(prisma, ctx, projectId);
  const rows = await prisma.finProjectChange.findMany({ where: { projectId }, orderBy: { number: 'desc' } });
  const baseline = project.baseline ?? null;
  return { referenceVersion: baseline ? (baseline.version ?? 1) : null, reference: baseline ? { budget: baseline.budget, figeLe: baseline.figeLe, versionPlanning: baseline.planning ? (baseline.planning.version ?? 1) : null, historique: (baseline.historique ?? []).map((h) => ({ version: h.version, versionPlanning: h.planning ? (h.planning.version ?? 1) : null, budget: h.budget, figeLe: h.figeLe, changement: h.changeId ?? null })) } : null, changements: rows.map(present), enAttente: rows.filter((r) => r.status === 'submitted').length };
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
  if (over(project)) throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  const change = await prisma.finProjectChange.findFirst({ where: { id: changeId, projectId } });
  if (!change) throw new HttpError(404, 'Change not found', { reason: 'changeNotFound' });
  if (change.status !== 'submitted') throw new HttpError(422, 'This request is already decided', { reason: 'alreadyDecided' });
  if (body.decision === 'rejected') {
    return prisma.$transaction(async (tx) => {
      const row = await tx.finProjectChange.update({ where: { id: changeId }, data: { status: 'rejected', decidedById: ctx.member.userId, decidedAt: now, decisionNote: body.note ?? null } });
      await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.change.rejected', objectType: 'project', objectId: projectId, details: { changeId, number: change.number } });
      return present(row);
    });
  }
  const baseline = project.baseline;
  if (!baseline) throw new HttpError(422, 'There is no approved reference to change yet', { reason: 'noBaseline' });
  if ((baseline.version ?? 1) !== change.oldVersion) throw new HttpError(409, 'The reference changed since this request', { reason: 'baselineMoved' });
  const touches = Boolean(change.proposal && (change.proposal.budget !== undefined || (change.proposal.planning ?? []).length > 0));
  return prisma.$transaction(async (tx) => {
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
    const row = await tx.finProjectChange.update({ where: { id: changeId }, data: { status: 'approved', decidedById: ctx.member.userId, decidedAt: now, decisionNote: body.note ?? null, newVersion, proposal } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.change.approved', objectType: 'project', objectId: projectId, details: { changeId, number: change.number, avant: change.oldVersion, apres: newVersion } });
    return present(row);
  });
}
