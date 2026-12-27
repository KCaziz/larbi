import { informationAge } from './finFreshnessMeasures.service.js';
import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { businessCashPlan } from './finBusiness.service.js';
import { riskMap } from './finRiskMap.service.js';
import { ratiosInAlert } from './finRatios.service.js';

/**
 * test.txt E6 (2026-12-22) — ECR-0317 « Plan des actions » (CFO, tous les publics habilités).
 *   « Actions issues du moteur de règles, saisies ou attribuées ». Règles : valider sur le serveur les types, droits, période,
 *   versions et justifications ; aucune donnée → proposer une saisie guidée ; 409 en cas d'édition concurrente ; notifier
 *   seulement après une mutation confirmée.
 *
 * What this does with those words:
 *   - an action is typed by a member, assigned to a member, with a due date and a priority; it is done or cancelled with a
 *     justification (the outcome) — never deleted, so the plan keeps its history;
 *   - the actions the RULES raise are computed live from the organisation's own figures and never stored: cash in tension,
 *     a ratio past a limit the organisation set, a critical risk with no action plan, a risk review that is late. They
 *     disappear when the cause does; the member turns one into an action of the plan if it is to be followed;
 *   - each stored action carries a version: an edit made on an older version is refused (409), so two people never overwrite
 *     each other;
 *   - the lists are bounded; nothing is notified by this service.
 */

export const PRIORITIES = ['low', 'normal', 'high'];
export const STATUSES = ['open', 'done', 'cancelled'];
const MAX_ACTIONS = 500;
const day = (value) => (value ? new Date(`${value}T00:00:00.000Z`) : null);
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

async function memberNames(prisma, businessId) {
  const rows = await prisma.finOrganizationMember.findMany({ where: { businessId, status: 'active', userId: { not: null } }, include: { user: { select: { id: true, name: true } } } });
  return new Map(rows.map((m) => [m.userId, m.user?.name ?? m.email]));
}

function view(a, names, today) {
  return {
    id: a.id,
    titre: a.title,
    detail: a.detail,
    responsable: a.ownerUserId ? { id: a.ownerUserId, nom: names.get(a.ownerUserId) ?? null } : null,
    echeance: iso(a.dueAt),
    enRetard: a.status === 'open' && a.dueAt ? iso(a.dueAt) < today : false,
    priorite: a.priority,
    statut: a.status,
    resultat: a.outcome,
    termineLe: a.doneAt,
    version: a.version,
  };
}

/** The actions the rules raise, each with the part of the space that holds its cause. Computed, never stored. */
async function raised(prisma, ctx) {
  const out = [];
  const guard = async (fn) => {
    try {
      return await fn();
    } catch (error) {
      if (error instanceof HttpError) return null;
      throw error;
    }
  };
  const plan = await guard(() => businessCashPlan(prisma, ctx, {}));
  if (plan?.premiereTension) out.push({ cle: 'cashTension', source: 'rule', params: { week: plan.premiereTension }, onglet: 'steer' });
  const ratios = await guard(() => ratiosInAlert(prisma, ctx));
  for (const r of ratios?.enAlerte ?? []) out.push({ cle: 'ratioAlert', source: 'rule', params: { ratio: r.id, sens: r.alerte }, onglet: 'analytics' });
  const risks = await guard(() => riskMap(prisma, ctx));
  for (const r of risks?.risques ?? []) {
    if (r.alertes.includes('criticalUntreated')) out.push({ cle: 'criticalRisk', source: 'rule', params: { title: r.titre }, onglet: 'risks' });
    else if (r.revueEnRetard) out.push({ cle: 'riskReviewLate', source: 'rule', params: { title: r.titre }, onglet: 'risks' });
  }
  return out;
}

export async function actionPlan(prisma, ctx, now = new Date()) {
  const { business } = ctx;
  const today = iso(now);
  const [rows, names, suggestions] = await Promise.all([
    prisma.finBusinessAction.findMany({ where: { businessId: business.id }, orderBy: [{ createdAt: 'desc' }], take: MAX_ACTIONS }),
    memberNames(prisma, business.id),
    raised(prisma, ctx),
  ]);
  const order = { high: 0, normal: 1, low: 2 };
  const actions = rows.map((a) => view(a, names, today)).sort((a, b) => (a.statut === 'open' ? 0 : 1) - (b.statut === 'open' ? 0 : 1) || order[a.priorite] - order[b.priorite] || (a.echeance ?? '9999').localeCompare(b.echeance ?? '9999'));
  const open = actions.filter((a) => a.statut === 'open');
  // Point 25 (24/12): the information of the centre is as old as its latest change (CAL-0078).
  const lastChange = rows.reduce((latest, a) => (!latest || a.updatedAt > latest ? a.updatedAt : latest), null);
  return {
    actions,
    collecte: informationAge(lastChange, now),
    declenchees: suggestions,
    synthese: { ouvertes: open.length, enRetard: open.filter((a) => a.enRetard).length, sansResponsable: open.filter((a) => !a.responsable).length, terminees: actions.filter((a) => a.statut === 'done').length },
    membres: [...names].map(([id, nom]) => ({ id, nom })),
    // Nothing yet: the screen proposes the guided entry instead of an empty list.
    aucune: rows.length === 0,
  };
}

async function checkOwner(prisma, businessId, ownerUserId) {
  if (!ownerUserId) return;
  if (!(await memberNames(prisma, businessId)).has(ownerUserId)) throw new HttpError(422, 'The owner is not a member of this organisation', { reason: 'ownerNotMember' });
}

export async function createAction(prisma, ctx, body) {
  await checkOwner(prisma, ctx.business.id, body.ownerUserId);
  const count = await prisma.finBusinessAction.count({ where: { businessId: ctx.business.id } });
  if (count >= MAX_ACTIONS) throw new HttpError(409, 'The plan of actions is full', { reason: 'planFull' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finBusinessAction.create({ data: { businessId: ctx.business.id, title: body.title, detail: body.detail ?? null, ownerUserId: body.ownerUserId ?? null, dueAt: day(body.dueAt), priority: body.priority ?? 'normal', createdById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'actions.added', objectType: 'action', objectId: row.id, details: { priority: row.priority } });
    return row.id;
  });
}

export async function updateAction(prisma, ctx, id, body) {
  const row = await prisma.finBusinessAction.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!row) throw new HttpError(404, 'Action not found', { reason: 'actionNotFound' });
  // 409: the edit was made on an older version of the action.
  if (body.version !== row.version) throw new HttpError(409, 'The action was changed meanwhile', { reason: 'concurrentEdit', version: row.version });
  if (row.status !== 'open' && body.status === undefined) throw new HttpError(409, 'This action is over', { reason: 'actionClosed' });
  if (body.ownerUserId !== undefined) await checkOwner(prisma, ctx.business.id, body.ownerUserId);
  const status = body.status ?? row.status;
  // Done or cancelled: the justification is required (« versions et justifications »).
  if (status !== 'open' && !(body.outcome ?? row.outcome)) throw new HttpError(422, 'An outcome is required to finish an action', { reason: 'outcomeRequired' });
  const data = {
    ...(body.title !== undefined && { title: body.title }),
    ...(body.detail !== undefined && { detail: body.detail }),
    ...(body.ownerUserId !== undefined && { ownerUserId: body.ownerUserId }),
    ...(body.dueAt !== undefined && { dueAt: day(body.dueAt) }),
    ...(body.priority !== undefined && { priority: body.priority }),
    ...(body.outcome !== undefined && { outcome: body.outcome }),
    status,
    doneAt: status === 'open' ? null : (row.doneAt ?? new Date()),
    version: row.version + 1,
  };
  await prisma.$transaction(async (tx) => {
    const done = await tx.finBusinessAction.updateMany({ where: { id, businessId: ctx.business.id, version: row.version }, data });
    if (done.count !== 1) throw new HttpError(409, 'The action was changed meanwhile', { reason: 'concurrentEdit' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'actions.updated', objectType: 'action', objectId: id, details: { status, fields: Object.keys(body).filter((k) => k !== 'version') } });
  });
}
