import { HttpError } from '../utils/httpError.js';
import { beforeAfter } from '../utils/auditDiff.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';
import { frozenTargets } from '../utils/smartRules.js';
import { frozenPlanning } from '../utils/planningRules.js';
import { frozenBmc } from '../utils/hypothesisRules.js';
import { frozenLines } from '../utils/projectBudgetRules.js';

/**
 * test.txt V2-A and V2-C (2026-12-23) — the qualification of a project and its charter (« fiche projet »), from the
 * client's « gestion de projet » V2.
 *
 *   Qualification (SOC-F001 à F006, F008 à F010; GP-F01 à F06): the dated answers that decide what the project asks —
 *   status, activity, residence, partners, employees, context, objective, resources, currency, financing asked and
 *   confirmed, deadline. A draft may keep a field unknown; an action that needs it says so (« à vérifier ») and does
 *   not move. Nothing is made up: an unknown stays unknown, never 0.
 *
 *   Charter (SOC-F010, F028; GP-F17): objective, scope and exclusions, beneficiary, deliverables. Every save is a
 *   version kept in the journal. At the approval (J3) the charter, the budget and the milestones are frozen in the
 *   BASELINE: afterwards the charter no longer changes by a plain edit — only a change request does (V2-S).
 *
 * DEFAULTS (to validate with the client): the eight contexts below; the fields a project must know before it asks
 * for validation (context, objective, activity); the fields of the charter needed to be approved (objective and one
 * deliverable).
 */

export const PROJECT_CONTEXTS = ['creation', 'exploitation', 'croissance', 'changement_statut', 'international', 'financement', 'difficulte', 'cessation'];
export const RESIDENCES = ['algerie', 'etranger', 'mixte'];
export const STATUS_KINDS = ['acquis', 'vise'];
// What a project must know before it asks for validation (J2).
export const REQUIRED_TO_VALIDATE = ['context', 'objective', 'activity'];

const FROZEN_FROM = new Set(['approved', 'running', 'acceptance', 'closed']);
const blank = (value) => value === undefined || value === null || (typeof value === 'string' && value.trim() === '');

/** The fields of the qualification the project does not know yet, among those the validation needs. */
export const unknownFor = (qualification) => REQUIRED_TO_VALIDATE.filter((field) => blank(qualification?.[field]));

/** The fields still unknown, all of them, so a screen can say what is « à vérifier ». */
export const FIELDS = ['statusKind', 'status', 'legalForm', 'activity', 'residence', 'fiscalResidence', 'exchangeResidence', 'partners', 'employees', 'context', 'objective', 'resources', 'currency', 'financingAsked', 'financingConfirmed', 'deadline'];
export const allUnknown = (qualification) => FIELDS.filter((field) => blank(qualification?.[field]));

/**
 * SOC-F040, GP-F06, TR03 (2026-12-23): after a change of status of the organisation (decided by its owner, dated), each
 * project whose qualification is older says it is to requalify. Nothing moves by itself: no migration, no closed period
 * recomputed; the objectives and the planning are revised by the team (a change request once the reference is frozen).
 */
export function requalificationOf(project, change) {
  if (!change || project.phase === 'closed' || project.phase === 'abandoned') return null;
  // Already requalified for this change, or born after it under the new status: nothing to do.
  if (project.qualification?.statusChangeId === change.id) return null;
  if (new Date(project.createdAt) > new Date(change.createdAt)) return null;
  const at = new Date(change.effectiveAt).toISOString().slice(0, 10);
  return { requise: true, changement: { id: change.id, de: change.fromStatus, vers: change.toStatus, effetLe: at, motif: change.reason }, aReviser: ['qualification', 'objectifs', 'planning'], voie: project.baselineAt ? 'demandeDeChangement' : 'dossier', automatique: false };
}

const lastChange = (prisma, ctx) => prisma.finBusinessStatusChange.findFirst({ where: { businessId: ctx.business.id }, orderBy: { effectiveAt: 'desc' } });

function qualificationView(project, change = null) {
  const q = project.qualification ?? null;
  return {
    requalification: requalificationOf(project, change),
    id: project.id,
    qualification: q,
    inconnus: allUnknown(q),
    bloquants: unknownFor(q),
    datee: q?.updatedAt ?? null,
    revision: q?.revision ?? null,
    effetLe: q?.effectiveAt ?? null,
    revisions: (q?.history ?? []).map((h) => ({ revision: h.revision, effetLe: h.effectiveAt, le: h.updatedAt, valeurs: h.values })),
    version: project.version,
  };
}

function charterView(project, history = []) {
  return {
    id: project.id,
    fiche: project.charter ?? null,
    figee: Boolean(project.baselineAt) || FROZEN_FROM.has(project.phase),
    reference: project.baseline ?? null,
    referenceLe: project.baselineAt ?? null,
    versions: history,
    version: project.version,
  };
}

async function historyOf(prisma, ctx, id) {
  const rows = await prisma.finOrganizationJournal.findMany({
    where: { businessId: ctx.business.id, objectType: 'project', objectId: id, action: 'project.charter' },
    orderBy: { createdAt: 'desc' },
    include: { actor: { select: { name: true } } },
    take: 30,
  });
  return rows.map((row) => ({ le: row.createdAt, par: row.actor?.name ?? null, avant: row.details?.before ?? null }));
}

export async function projectQualification(prisma, ctx, id) {
  const { project } = await accessTo(prisma, ctx, id);
  return qualificationView(project, await lastChange(prisma, ctx));
}

/** The answers of the qualification, dated; a field left out stays as it was, a field sent empty becomes unknown. */
export async function saveQualification(prisma, ctx, id, body, ifMatch) {
  const { project, access } = await accessTo(prisma, ctx, id);
  need(access, 'contribute');
  checkVersion(project, ifMatch);
  // SOC-F040: a change of status reopens the qualification of a frozen project (the reference itself does not move).
  const change = await lastChange(prisma, ctx);
  const pending = requalificationOf(project, change);
  if (FROZEN_FROM.has(project.phase) && !pending) throw new HttpError(422, 'The qualification is frozen with the baseline', { reason: 'baselineFrozen' });
  const prev = project.qualification ?? {};
  const next = { ...prev };
  for (const key of FIELDS) if (body[key] !== undefined) next[key] = body[key] === '' ? null : body[key];
  const now = new Date();
  // DATA-08: each save is a new revision of the profile with its effective date; the earlier ones are kept, never rewritten.
  const { history: _h, revision: _r, ...prevValues } = prev;
  next.history = prev.revision ? [...(prev.history ?? []), { revision: prev.revision, effectiveAt: prev.effectiveAt ?? null, updatedAt: prev.updatedAt ?? null, values: Object.fromEntries(FIELDS.map((f) => [f, prevValues[f] ?? null])) }].slice(-30) : [];
  next.revision = (prev.revision ?? 0) + 1;
  next.effectiveAt = body.effectiveAt ?? now.toISOString().slice(0, 10);
  if (prev.effectiveAt && next.effectiveAt < prev.effectiveAt) throw new HttpError(422, 'A new revision does not take effect before the previous one', { reason: 'effectiveBeforePrevious' });
  if (pending) {
    // The requalification takes effect on or after the change of status, never before it.
    if (next.effectiveAt < pending.changement.effetLe) throw new HttpError(422, 'The requalification takes effect from the change of status', { reason: 'effectiveBeforeStatusChange', from: pending.changement.effetLe });
    next.statusChangeId = pending.changement.id;
  } else if (prev.statusChangeId) next.statusChangeId = prev.statusChangeId;
  next.updatedAt = now.toISOString();
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessProject.updateMany({ where: { id, version: project.version }, data: { qualification: next, version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.qualification', objectType: 'project', objectId: id, details: { fields: Object.keys(body), avantApres: beforeAfter(prev, Object.fromEntries(FIELDS.filter((f) => body[f] !== undefined).map((f) => [f, next[f]]))) } });
    return qualificationView(await tx.finBusinessProject.findUnique({ where: { id } }), change);
  });
}

export async function projectCharter(prisma, ctx, id) {
  const { project } = await accessTo(prisma, ctx, id);
  return charterView(project, await historyOf(prisma, ctx, id));
}

/** One save of the charter: kept as a version; refused once the baseline is frozen. */
export async function saveCharter(prisma, ctx, id, body, ifMatch) {
  const { project, access } = await accessTo(prisma, ctx, id);
  need(access, 'contribute');
  checkVersion(project, ifMatch);
  if (project.baselineAt || FROZEN_FROM.has(project.phase)) throw new HttpError(422, 'The charter is frozen at the approval; a change request alters it', { reason: 'baselineFrozen' });
  if (project.phase === 'closed' || project.phase === 'abandoned') throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  const charter = { ...body, updatedAt: new Date().toISOString() };
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessProject.updateMany({ where: { id, version: project.version }, data: { charter, version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.charter', objectType: 'project', objectId: id, details: { before: project.charter ?? null } });
    const next = await tx.finBusinessProject.findUnique({ where: { id } });
    return charterView(next, await historyOf(tx, ctx, id));
  });
}

/** What the approval freezes: the charter, the budget and the milestones as they are at J3. */
export function baselineOf(project) {
  return {
    charter: project.charter ?? null,
    budget: project.budget,
    currency: project.currency,
    budgetApprovedAt: project.budgetApprovedAt ?? null,
    objectifs: frozenTargets(project.dossier?.smart ?? []),
    planning: project.dossier?.chrono ? frozenPlanning(project.dossier.chrono) : null,
    bmc: frozenBmc(project.dossier?.bmc),
    bmcVersion: project.dossier?.bmc ? (project.dossier.bmcVersion ?? 1) : null,
    budgetPlan: project.budgetPlan ? frozenLines(project.budgetPlan) : null,
    jalons: project.milestones.map((m) => ({ id: m.id, label: m.label, dueAt: m.dueAt ?? null, weight: m.weight ?? null })),
    figeLe: new Date().toISOString(),
  };
}
