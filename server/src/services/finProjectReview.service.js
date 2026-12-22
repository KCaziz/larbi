import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';
import { GRAVE_DECISIONS, cadenceOf, reviewProblem, reviewSummary } from '../utils/projectReviewRules.js';

/**
 * test.txt V2-Q (2026-12-23): the reviews and decisions of a project. Each review is one row: author, date, reason,
 * evidence, impacts, actions. It is never rewritten; a correction is a new review. A decision that changes the course
 * (pivot, defer, stop) asks for the right to manage; recording « stop » abandons nothing, the sponsor does that.
 */

const present = (r) => ({ id: r.id, type: r.kind, decision: r.decision, motif: r.reason, preuve: r.evidence ?? null, impacts: r.impacts ?? {}, actions: r.actions ?? [], auteur: r.authorId, decideLe: r.decidedAt });

async function list(prisma, projectId) {
  return prisma.finProjectReview.findMany({ where: { projectId }, orderBy: [{ decidedAt: 'desc' }, { createdAt: 'desc' }] });
}

export async function reviewsView(prisma, ctx, projectId, now = new Date()) {
  const { project } = await accessTo(prisma, ctx, projectId);
  const rows = await list(prisma, projectId);
  const mode = project.dossier?.mode ?? null;
  return {
    revues: rows.map(present),
    synthese: reviewSummary(rows),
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
  return prisma.$transaction(async (tx) => {
    const row = await tx.finProjectReview.create({
      data: { projectId, kind: body.kind, decision: body.decision, reason: body.reason, evidence: body.evidence ?? null, impacts: body.impacts ?? {}, actions: (body.actions ?? []).map((a) => ({ label: a.label, owner: a.owner ?? null, dueAt: a.dueAt ?? null, doneAt: null })), authorId: ctx.member.userId, decidedAt },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.review', objectType: 'project', objectId: projectId, details: { decision: body.decision, type: body.kind, reviewId: row.id } });
    return present(row);
  });
}
