import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { createNotification } from './finNotification.service.js';
import { RISK_SCALE, bandOf } from './finRisk.service.js';
import { residualProblem, riskScores } from '../utils/projectAlertRules.js';

// ECR-0182 (2026-12-07) « Risques, incidents et arbitrages projet », common to every public.
//   Actions : ajouter risque ; assigner action ; clôturer ; escalader.
//   Résultats : risques identifiés ; probabilité ; impact ; mitigation ; propriétaire.
// The scale is the trade register's (ECR-0370): probability and impact 1..5, level = probability × impact,
// bands low / moderate / high / critical. An incident is a risk that happened: its probability is 5.
// Escalating asks for an arbitration; the arbitration is the decision of the owner or the finance manager.
// DEFAULTS (to validate): the categories; closing refused while an action or an escalation is pending;
// a high or critical risk without mitigation is flagged; the escalation notifies the owner and the finance
// managers.

export const PROJECT_RISK_CATEGORIES = ['delai', 'cout', 'qualite', 'ressources', 'fournisseur', 'client', 'reglementaire', 'financement', 'securite', 'autre'];
export const PROJECT_RISK_KINDS = ['risk', 'incident'];
// Who is notified of an escalation: those who decide (`projectrisk.decide`).
const DECIDERS = ['owner', 'finance_manager'];
const include = { actions: { orderBy: { createdAt: 'asc' } } };

const pendingEscalation = (r) => Boolean(r.escalatedAt) && (!r.decidedAt || new Date(r.decidedAt) < new Date(r.escalatedAt));

function view(r, now = new Date()) {
  const level = r.probability * r.impact;
  const band = bandOf(level);
  const open = r.status === 'open';
  return {
    id: r.id,
    nature: r.kind,
    perimetre: r.scope,
    projetId: r.projectId,
    titre: r.title,
    description: r.description,
    categorie: r.category,
    probabilite: r.probability,
    impact: r.impact,
    niveau: level,
    bande: band,
    mitigation: r.mitigation,
    // V2-P: the residual rating counts only with its evidence; a blocker is a mandatory control no score lowers.
    residuel: r.residualProbability ? { probabilite: r.residualProbability, impact: r.residualImpact, niveau: r.residualProbability * r.residualImpact, prouve: riskScores(r).residualConfirmed } : null,
    niveauEffectif: riskScores(r).effective,
    bloquant: r.blocker === true,
    preuve: r.evidence ?? null,
    proprietaire: r.ownerName,
    survenuLe: r.occurredAt,
    revueLe: r.reviewAt,
    statut: r.status,
    // « niveau élevé sans mitigation » — a high or critical risk still open without a measure.
    sansMitigation: open && ['high', 'critical'].includes(band) && !r.mitigation,
    revueEnRetard: open && Boolean(r.reviewAt) && new Date(r.reviewAt) < now,
    escalade: r.escalatedAt ? { le: r.escalatedAt, motif: r.escalationNote, enAttente: pendingEscalation(r) } : null,
    arbitrage: r.decidedAt ? { le: r.decidedAt, decision: r.decision } : null,
    clotureLe: r.closedAt,
    motifCloture: r.closeNote,
    actions: r.actions.map((a) => ({ id: a.id, libelle: a.label, porteur: a.ownerName, echeance: a.dueAt, faiteLe: a.doneAt, enRetard: !a.doneAt && Boolean(a.dueAt) && new Date(a.dueAt) < now })),
    version: r.version,
    creeLe: r.createdAt,
  };
}

export async function projectRisksBoard(prisma, ctx) {
  const businessId = ctx.business.id;
  const [risks, projects] = await Promise.all([
    prisma.finBusinessProjectRisk.findMany({ where: { businessId }, include, orderBy: [{ status: 'desc' }, { updatedAt: 'desc' }] }),
    // A diaspora project is only named to those who manage the projects (CNV-14: shared projects stay private).
    ctx.permissions.includes('project.manage') ? prisma.finBusinessProject.findMany({ where: { businessId }, select: { id: true, name: true }, orderBy: { name: 'asc' } }) : [],
  ]);
  const rows = risks.map((r) => view(r));
  const open = rows.filter((r) => r.statut === 'open');
  // The 5 × 5 matrix of the open risks: rows impact 5..1, columns probability 1..5.
  const matrix = [5, 4, 3, 2, 1].map((impact) => ({ impact, cellules: [1, 2, 3, 4, 5].map((probabilite) => ({ probabilite, nombre: open.filter((r) => r.impact === impact && r.probabilite === probabilite).length, bande: bandOf(impact * probabilite) })) }));
  return {
    echelle: RISK_SCALE,
    references: { categories: PROJECT_RISK_CATEGORIES, natures: PROJECT_RISK_KINDS, projets: projects.map((p) => ({ id: p.id, nom: p.name })) },
    synthese: {
      ouverts: open.filter((r) => r.nature === 'risk').length,
      incidentsOuverts: open.filter((r) => r.nature === 'incident').length,
      critiques: open.filter((r) => r.bande === 'critical').length,
      eleves: open.filter((r) => r.bande === 'high').length,
      sansMitigation: open.filter((r) => r.sansMitigation).length,
      escaladesEnAttente: open.filter((r) => r.escalade?.enAttente).length,
      actionsEnRetard: open.reduce((n, r) => n + r.actions.filter((a) => a.enRetard).length, 0),
      revuesEnRetard: open.filter((r) => r.revueEnRetard).length,
      clos: rows.length - open.length,
    },
    matrice: matrix,
    risques: rows,
    peutArbitrer: ctx.permissions.includes('projectrisk.decide'),
  };
}

async function findRisk(prisma, ctx, id) {
  const risk = await prisma.finBusinessProjectRisk.findFirst({ where: { id, businessId: ctx.business.id }, include });
  if (!risk) throw new HttpError(404, 'Risk not found', { reason: 'riskNotFound' });
  return risk;
}
const assertOpen = (risk) => {
  if (risk.status !== 'open') throw new HttpError(409, 'This risk is closed', { reason: 'riskClosed' });
};
const assertVersion = (risk, version) => {
  if (version !== undefined && version !== risk.version) throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict' });
};

async function assertProject(prisma, ctx, projectId) {
  if (!projectId) return;
  const project = await prisma.finBusinessProject.findFirst({ where: { id: projectId, businessId: ctx.business.id } });
  if (!project) throw new HttpError(404, 'Project not found', { reason: 'projectNotFound' });
}

export async function createProjectRisk(prisma, ctx, body) {
  await assertProject(prisma, ctx, body.projectId);
  const incident = body.kind === 'incident';
  if (incident && !body.occurredAt) throw new HttpError(422, 'An incident has a date', { reason: 'occurredAtRequired' });
  if (body.occurredAt && new Date(body.occurredAt) > new Date()) throw new HttpError(422, 'Not in the future', { reason: 'occurredInFuture' });
  const problem = residualProblem({ ...body, probability: incident ? 5 : body.probability });
  if (problem) throw new HttpError(422, 'The residual rating is not consistent', problem);
  return prisma.$transaction(async (tx) => {
    const risk = await tx.finBusinessProjectRisk.create({
      data: {
        businessId: ctx.business.id,
        kind: body.kind ?? 'risk',
        scope: body.scope,
        projectId: body.projectId ?? null,
        title: body.title,
        description: body.description ?? null,
        category: body.category,
        // An incident happened: its probability is certain.
        probability: incident ? 5 : body.probability,
        impact: body.impact,
        mitigation: body.mitigation ?? null,
        residualProbability: body.residualProbability ?? null,
        residualImpact: body.residualImpact ?? null,
        blocker: body.blocker === true,
        evidence: body.evidence ?? null,
        ownerName: body.ownerName,
        occurredAt: body.occurredAt ?? null,
        reviewAt: body.reviewAt ?? null,
        createdById: ctx.member.userId,
      },
      include,
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: incident ? 'projectrisk.incident' : 'projectrisk.created', objectType: 'projectRisk', objectId: risk.id, details: { level: risk.probability * risk.impact } });
    return view(risk);
  });
}

/** Re-rate, give the mitigation or the owner, move the review. */
export async function updateProjectRisk(prisma, ctx, id, body) {
  const risk = await findRisk(prisma, ctx, id);
  assertOpen(risk);
  assertVersion(risk, body.version);
  const data = {};
  for (const key of ['impact', 'mitigation', 'ownerName', 'reviewAt', 'description', 'residualProbability', 'residualImpact', 'blocker', 'evidence']) if (body[key] !== undefined) data[key] = body[key];
  if (body.probability !== undefined && risk.kind !== 'incident') data.probability = body.probability;
  const problem = residualProblem({ ...risk, ...data });
  if (problem) throw new HttpError(422, 'The residual rating is not consistent', problem);
  const { count } = await prisma.finBusinessProjectRisk.updateMany({ where: { id, version: risk.version }, data: { ...data, version: { increment: 1 } } });
  if (count === 0) throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict' });
  const next = await prisma.finBusinessProjectRisk.findUnique({ where: { id }, include });
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'projectrisk.updated', objectType: 'projectRisk', objectId: id, details: { from: risk.probability * risk.impact, to: next.probability * next.impact } });
  return view(next);
}

/** Assigner action: a measure, who carries it, by when. */
export async function addProjectRiskAction(prisma, ctx, id, body) {
  const risk = await findRisk(prisma, ctx, id);
  assertOpen(risk);
  await prisma.finBusinessProjectRiskAction.create({ data: { riskId: id, label: body.label, ownerName: body.ownerName, dueAt: body.dueAt ?? null } });
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'projectrisk.action', objectType: 'projectRisk', objectId: id, details: { owner: body.ownerName } });
  return view(await findRisk(prisma, ctx, id));
}

export async function completeProjectRiskAction(prisma, ctx, id, actionId) {
  await findRisk(prisma, ctx, id);
  const { count } = await prisma.finBusinessProjectRiskAction.updateMany({ where: { id: actionId, riskId: id, doneAt: null }, data: { doneAt: new Date() } });
  if (count === 0) {
    const exists = await prisma.finBusinessProjectRiskAction.findFirst({ where: { id: actionId, riskId: id } });
    throw exists ? new HttpError(409, 'Already done', { reason: 'actionDone' }) : new HttpError(404, 'Action not found', { reason: 'actionNotFound' });
  }
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'projectrisk.action.done', objectType: 'projectRisk', objectId: id, details: { action: actionId } });
  return view(await findRisk(prisma, ctx, id));
}

/** Escalader: asks the owner and the finance managers for an arbitration. */
export async function escalateProjectRisk(prisma, ctx, id, body) {
  const risk = await findRisk(prisma, ctx, id);
  assertOpen(risk);
  if (pendingEscalation(risk)) throw new HttpError(409, 'Already escalated', { reason: 'escalationPending' });
  const { count } = await prisma.finBusinessProjectRisk.updateMany({
    where: { id, version: risk.version },
    data: { escalatedAt: new Date(), escalationNote: body.note, escalatedById: ctx.member.userId, version: { increment: 1 } },
  });
  if (count === 0) throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict' });
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'projectrisk.escalated', objectType: 'projectRisk', objectId: id, details: { note: body.note } });
  const deciders = await prisma.finOrganizationMember.findMany({ where: { businessId: ctx.business.id, status: 'active', role: { in: DECIDERS }, userId: { not: null } }, select: { userId: true } });
  for (const { userId } of deciders) {
    if (userId === ctx.member.userId) continue;
    await createNotification(prisma, userId, { type: 'risk_escalated', params: { organisation: ctx.business.name, title: risk.title }, link: '/entreprise', referenceId: id });
  }
  return view(await findRisk(prisma, ctx, id));
}

/** Arbitrer: the decision that answers an escalation (owner or finance manager). */
export async function decideProjectRisk(prisma, ctx, id, body) {
  const risk = await findRisk(prisma, ctx, id);
  assertOpen(risk);
  if (!pendingEscalation(risk)) throw new HttpError(409, 'Nothing escalated', { reason: 'nothingEscalated' });
  const { count } = await prisma.finBusinessProjectRisk.updateMany({ where: { id, version: risk.version }, data: { decision: body.decision, decidedAt: new Date(), decidedById: ctx.member.userId, version: { increment: 1 } } });
  if (count === 0) throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict' });
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'projectrisk.decided', objectType: 'projectRisk', objectId: id, details: { decision: body.decision } });
  return view(await findRisk(prisma, ctx, id));
}

/** Clôturer: with its reason; not while an action or an escalation is pending. */
export async function closeProjectRisk(prisma, ctx, id, body) {
  const risk = await findRisk(prisma, ctx, id);
  assertOpen(risk);
  const openActions = risk.actions.filter((a) => !a.doneAt).length;
  if (openActions > 0) throw new HttpError(409, 'Actions still open', { reason: 'openActions', count: openActions });
  if (pendingEscalation(risk)) throw new HttpError(409, 'An arbitration is awaited', { reason: 'escalationPending' });
  const { count } = await prisma.finBusinessProjectRisk.updateMany({ where: { id, version: risk.version }, data: { status: 'closed', closedAt: new Date(), closeNote: body.note, version: { increment: 1 } } });
  if (count === 0) throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict' });
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'projectrisk.closed', objectType: 'projectRisk', objectId: id, details: { note: body.note } });
  return view(await findRisk(prisma, ctx, id));
}
