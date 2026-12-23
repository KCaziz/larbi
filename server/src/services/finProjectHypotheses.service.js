import { HttpError } from '../utils/httpError.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { accessTo, activeShare, need } from './finDiaspora.service.js';
import { frozenBmc, hypothesisSummary, reusedHypotheses } from '../utils/hypothesisRules.js';

/**
 * test.txt V2-L (2026-12-23): the Canvas of a project and the state of its hypotheses. The hypotheses are saved with the
 * dossier (one version, one journal); this reads them, with what the approval froze.
 */
export async function hypothesesView(prisma, ctx, projectId, now = new Date()) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'read');
  const dossier = project.dossier;
  if (!dossier) return { applicable: false };
  const hypotheses = dossier.hypotheses ?? [];
  return {
    applicable: true,
    figee: Boolean(project.baseline?.bmc),
    figeeLe: project.baselineAt ?? null,
    bmc: dossier.bmc,
    // GP-F14: the approved Canvas this one was taken from, if any.
    repriseDe: dossier.bmcSource ?? null,
    hypotheses,
    synthese: hypothesisSummary({ bmc: dossier.bmc, hypotheses, mode: dossier.mode, now }),
  };
}

const over = (project) => project.phase === 'closed' || project.phase === 'abandoned';

/**
 * GP-F14 (2026-12-23): the approved Canvases this project may start from — those frozen by the approval (J3) of another
 * project of the organisation that the person reads. A Canvas still in draft is never offered: it was validated by nobody.
 */
export async function canvasSources(prisma, ctx, projectId) {
  await accessTo(prisma, ctx, projectId);
  const manage = ctx.permissions.includes('project.manage');
  const rows = await prisma.finBusinessProject.findMany({
    where: { businessId: ctx.business.id, id: { not: projectId }, ...(manage ? {} : { shares: { some: activeShare(ctx.member.id) } }) },
    select: { id: true, name: true, code: true, baseline: true, baselineAt: true, dossier: true },
    orderBy: { baselineAt: 'desc' },
  });
  return {
    sources: rows
      .filter((p) => p.baseline?.bmc)
      .map((p) => ({ id: p.id, nom: p.name, code: p.code ?? null, modele: p.dossier?.model ?? null, figeLe: p.baselineAt, versionReference: p.baseline.version ?? 1, blocsRemplis: Object.values(p.baseline.bmc).filter((v) => String(v ?? '').trim() !== '').length, hypotheses: (p.dossier?.hypotheses ?? []).length })),
  };
}

/**
 * GP-F14: take the approved Canvas of another project as the start of this one. The nine blocks are copied as the approval
 * froze them; on request, the hypotheses come too, each to be tested again here (a test done for another project proves
 * nothing for this one): its decision goes back to « à tester », its proof and result stay with the source and are only
 * quoted. The copy is a draft of this project: nothing is frozen until its own approval, and its Canvas, once frozen, is
 * never replaced by a copy.
 */
export async function reuseCanvas(prisma, ctx, projectId, body, ifMatch, now = new Date()) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'contribute');
  checkVersion(project, ifMatch);
  if (over(project)) throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  if (!project.dossier) throw new HttpError(422, 'The project has no dossier yet', { reason: 'dossierRequired' });
  if (project.baseline?.bmc) throw new HttpError(422, 'The Canvas is frozen since the approval', { reason: 'bmcFrozen', blocks: [] });
  if (body.sourceId === projectId) throw new HttpError(422, 'A project does not start from itself', { reason: 'canvasSameProject' });
  const { project: source } = await accessTo(prisma, ctx, body.sourceId);
  if (!source.baseline?.bmc) throw new HttpError(422, 'Only an approved Canvas is taken', { reason: 'canvasNotApproved' });
  const bmc = frozenBmc(source.baseline.bmc);
  const added = body.withHypotheses ? reusedHypotheses(project.dossier.hypotheses ?? [], source.dossier?.hypotheses ?? [], source.id) : [];
  const dossier = {
    ...project.dossier,
    bmc,
    hypotheses: [...(project.dossier.hypotheses ?? []), ...added],
    bmcSource: { projectId: source.id, nom: source.name, versionReference: source.baseline.version ?? 1, figeLe: source.baselineAt, reprisLe: now.toISOString(), par: ctx.member.userId, hypothesesReprises: added.length },
  };
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessProject.updateMany({ where: { id: projectId, version: project.version }, data: { dossier, version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.canvasReused', objectType: 'project', objectId: projectId, details: { source: source.id, versionReference: source.baseline.version ?? 1, bmcAvant: project.dossier.bmc ?? null, hypothesesReprises: added.map((h) => h.id) } });
    return { repriseDe: dossier.bmcSource, bmc, hypothesesReprises: added.length };
  });
}
