import { HttpError } from '../utils/httpError.js';
import { accessTo } from './finDiaspora.service.js';
import { evaluate, frozenViolations } from '../utils/smartRules.js';
import { planningOf } from '../utils/planningRules.js';

/**
 * test.txt V2-G (2026-12-23) — SMART objectives, atomic. The target (operator, value or interval, unit, date, base) is
 * frozen with the baseline at the approval (J3): afterwards only the measure, the status, the owner and the means move.
 * A measure that is missing is « non mesurable », never 0. A change is kept: the earlier SMART list stays in the journal.
 */

/** The objectives of a project with their verdict, and whether the target is frozen. */
export async function listObjectives(prisma, ctx, projectId) {
  const { project } = await accessTo(prisma, ctx, projectId);
  const smart = project.dossier?.smart ?? [];
  const objectives = smart.map((o) => evaluate(o, new Date(), project.dossier?.chrono?.startAt ?? null));
  const measured = objectives.filter((o) => o.resultat !== 'non_mesurable');
  return {
    cibleFigee: Boolean(project.baseline?.objectifs),
    figeLe: project.baseline?.figeLe ?? null,
    objectifs: objectives,
    mesures: measured.length,
    atteints: objectives.filter((o) => o.resultat === 'atteint').length,
    nonMesurables: objectives.length - measured.length,
  };
}

/** V2-H: the internal planning of a project, with the reference frozen at the approval. */
export async function projectPlanning(prisma, ctx, projectId) {
  const { project } = await accessTo(prisma, ctx, projectId);
  return planningOf(project.dossier?.chrono ?? null, project.baseline?.planning ?? null);
}

/** The earlier SMART lists, newest first, with who replaced them and when. */
export async function smartVersions(prisma, ctx, projectId) {
  await accessTo(prisma, ctx, projectId);
  const rows = await prisma.finOrganizationJournal.findMany({
    where: { businessId: ctx.business.id, objectType: 'project', objectId: projectId, action: 'project.dossier' },
    orderBy: { createdAt: 'desc' },
    include: { actor: { select: { name: true } } },
    take: 200,
  });
  return rows.filter((r) => Array.isArray(r.details?.smartAvant)).slice(0, 50).map((r) => ({ remplaceLe: r.createdAt, par: r.actor?.name ?? null, objectifs: r.details.smartAvant }));
}

export function assertSmartNotFrozen(project, body) {
  const ids = frozenViolations(project.baseline?.objectifs, body.smart);
  if (ids.length > 0) throw new HttpError(422, 'The target is frozen since the approval', { reason: 'smartFrozen', ids });
}
