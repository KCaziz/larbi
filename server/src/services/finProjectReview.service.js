import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';
import { recordMeasures } from './finProjectBudget.service.js';
import { GRAVE_DECISIONS, cadenceOf, reviewProblem, reviewSummary } from '../utils/projectReviewRules.js';

/**
 * test.txt V2-Q (2026-12-23): the reviews and decisions of a project. Each review is one row: author, date, reason,
 * evidence, impacts, actions. It is never rewritten; a correction is a new review. A decision that changes the course
 * (pivot, defer, stop) asks for the right to manage; recording « stop » abandons nothing, the sponsor does that.
 */

// SOC-F038: each action shows whether it was carried out, by whom, when and with what proof, and whether it is late.
const actionView = (a, i, now) => ({ index: i, label: a.label, owner: a.owner ?? null, dueAt: a.dueAt ?? null, faite: Boolean(a.doneAt), faiteLe: a.doneAt ?? null, faitePar: a.doneBy ?? null, preuve: a.proof ?? null, enRetard: !a.doneAt && Boolean(a.dueAt) && a.dueAt < now.toISOString().slice(0, 10) });
const present = (r, now = new Date()) => ({ id: r.id, type: r.kind, decision: r.decision, motif: r.reason, preuve: r.evidence ?? null, impacts: r.impacts ?? {}, actions: (r.actions ?? []).map((a, i) => actionView(a, i, now)), changement: r.changeId ?? null, auteur: r.authorId, decideLe: r.decidedAt });

async function list(prisma, projectId) {
  return prisma.finProjectReview.findMany({ where: { projectId }, orderBy: [{ decidedAt: 'desc' }, { createdAt: 'desc' }] });
}

export async function reviewsView(prisma, ctx, projectId, now = new Date()) {
  const { project } = await accessTo(prisma, ctx, projectId);
  const rows = await list(prisma, projectId);
  const mode = project.dossier?.mode ?? null;
  return {
    revues: rows.map((r) => present(r, now)),
    actionsEnRetard: rows.reduce((n, r) => n + (r.actions ?? []).filter((a) => !a.doneAt && a.dueAt && a.dueAt < now.toISOString().slice(0, 10)).length, 0),
    synthese: reviewSummary(rows, now),
    rythme: cadenceOf({ mode, days: project.alertConfig?.thresholds?.reviewDays ?? null, reviews: rows, milestones: project.milestones, now }),
  };
}

export async function addReview(prisma, ctx, projectId, body, now = new Date()) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'contribute');
  if (GRAVE_DECISIONS.includes(body.decision)) need(access, 'manage');
  if (project.phase === 'closed' || project.phase === 'abandoned') throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  const problem = reviewProblem(body);
  if (problem) throw new HttpError(422, 'The review is not complete', problem);
  const decidedAt = body.decidedAt ? new Date(`${body.decidedAt}T12:00:00Z`) : now;
  if (decidedAt.getTime() > now.getTime() + 86_400_000) throw new HttpError(422, 'A review is not recorded in the future', { reason: 'decidedInFuture' });
  if (body.changeId) {
    const change = await prisma.finProjectChange.findFirst({ where: { id: body.changeId, projectId }, select: { id: true } });
    if (!change) throw new HttpError(422, 'This change request is not one of the project', { reason: 'changeUnknown' });
  }
  return prisma.$transaction(async (tx) => {
    const row = await tx.finProjectReview.create({
      data: { projectId, kind: body.kind, decision: body.decision, reason: body.reason, evidence: body.evidence ?? null, impacts: body.impacts ?? {}, actions: (body.actions ?? []).map((a) => ({ label: a.label, owner: a.owner ?? null, dueAt: a.dueAt ?? null, doneAt: null })), changeId: body.changeId ?? null, authorId: ctx.member.userId, decidedAt },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.review', objectType: 'project', objectId: projectId, details: { decision: body.decision, type: body.kind, reviewId: row.id, changeId: body.changeId ?? null } });
    // DATA-50: a review decides on figures; they are recorded with it, each with the version of its formula.
    await recordMeasures(tx, ctx, project, 'revue', now);
    return present(row, now);
  });
}

/**
 * SOC-F038: mark one action of a review carried out (with its proof) or open again. The decision itself is never
 * rewritten; only the follow-up of its actions moves, and each move is in the journal.
 */
export async function setReviewAction(prisma, ctx, projectId, reviewId, index, body, now = new Date()) {
  const { access } = await accessTo(prisma, ctx, projectId);
  need(access, 'contribute');
  const review = await prisma.finProjectReview.findFirst({ where: { id: reviewId, projectId } });
  if (!review) throw new HttpError(404, 'Review not found');
  const actions = Array.isArray(review.actions) ? [...review.actions] : [];
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i >= actions.length) throw new HttpError(404, 'Action not found');
  const proof = (body.proof ?? '').trim();
  if (body.done && !proof) throw new HttpError(422, 'A carried-out action names its proof', { reason: 'actionProofRequired' });
  actions[i] = body.done ? { ...actions[i], doneAt: now.toISOString().slice(0, 10), doneBy: ctx.member.userId, proof } : { ...actions[i], doneAt: null, doneBy: null, proof: null };
  return prisma.$transaction(async (tx) => {
    const row = await tx.finProjectReview.update({ where: { id: reviewId }, data: { actions } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: body.done ? 'project.review.action.done' : 'project.review.action.reopened', objectType: 'project', objectId: projectId, details: { reviewId, index: i, proof: body.done ? proof : null } });
    return present(row, now);
  });
}
