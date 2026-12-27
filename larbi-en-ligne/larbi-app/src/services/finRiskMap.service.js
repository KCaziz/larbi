import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { businessCashPlan, businessDashboard } from './finBusiness.service.js';

/**
 * test.txt E3 (2026-12-22) — ECR-0102 « Cartographie des risques » (PME, Pilotage / Risques).
 *   Entrées : famille, probabilité, impact, responsable, plan d'action.
 *   Résultat : « radar clients, liquidité, change, stock, conformité, fournisseurs ».
 *   Règles du client : exposition = probabilité numérique documentée × impact estimé ; matrice sans seuil universel ;
 *   aucun risque → montrer les catégories à évaluer ; risque sans propriétaire → action à affecter ; risque critique non
 *   traité → alerte.
 *
 * What this does with those words:
 *   - the probability is a number from 0 to 100 and its BASIS is required (« documentée ») — no silent default;
 *   - the impact is an amount in the organisation's currency; the exposure is their product, never an invented figure;
 *   - there is no universal threshold: the organisation says from which exposure a risk is critical for it. Until it
 *     does, nothing is called critical and the screen says so;
 *   - the matrix places each risk by probability and by its impact RELATIVE to the organisation's largest one;
 *   - the figures the application already observes (overdue receivables, the weeks of cash in tension, the exposure to
 *     the exchange, the stock) are shown as hints to evaluate — they never create a risk by themselves.
 */

export const RISK_FAMILIES = ['customers', 'liquidity', 'exchange', 'stock', 'compliance', 'suppliers', 'other'];
export const RISK_STATUSES = ['open', 'treated', 'closed'];
// The six families of the radar, in the client's words; « other » stays outside the radar but inside the register.
export const RADAR_FAMILIES = RISK_FAMILIES.filter((f) => f !== 'other');
const PROBABILITY_BANDS = [
  { key: 'low', from: 0, to: 24 },
  { key: 'moderate', from: 25, to: 49 },
  { key: 'high', from: 50, to: 74 },
  { key: 'veryHigh', from: 75, to: 100 },
];
const bandOf = (probability) => PROBABILITY_BANDS.find((b) => probability >= b.from && probability <= b.to).key;
const exposureOf = (e) => Math.round((e.probability / 100) * e.impactAmount);
const day = (value) => (value ? new Date(`${value}T00:00:00.000Z`) : null);
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

async function members(prisma, businessId) {
  const rows = await prisma.finOrganizationMember.findMany({ where: { businessId, status: 'active', userId: { not: null } }, include: { user: { select: { id: true, name: true } } } });
  return new Map(rows.map((m) => [m.userId, m.user?.name ?? m.email]));
}

function view(e, names, critical, now) {
  const exposure = exposureOf(e);
  const open = e.status === 'open';
  const isCritical = critical !== null && open && exposure >= critical;
  return {
    id: e.id,
    famille: e.family,
    titre: e.title,
    probabilite: e.probability,
    base: e.basis,
    impact: e.impactAmount,
    exposition: exposure,
    responsable: e.ownerUserId ? { id: e.ownerUserId, nom: names.get(e.ownerUserId) ?? null } : null,
    planAction: e.actionPlan,
    statut: e.status,
    revueLe: iso(e.reviewAt),
    revueEnRetard: open && e.reviewAt ? new Date(e.reviewAt) < now : false,
    critique: isCritical,
    // The two alerts of the client: no owner (an action to assign); critical and not treated (no plan, still open).
    alertes: [...(open && !e.ownerUserId ? ['noOwner'] : []), ...(isCritical && !e.actionPlan ? ['criticalUntreated'] : [])],
    version: e.updatedAt,
  };
}

/** What the application already observes, per family, as a hint to evaluate. Never a risk by itself. */
async function observed(prisma, ctx) {
  const [board, plan] = await Promise.all([businessDashboard(prisma, ctx, {}), businessCashPlan(prisma, ctx, {})]);
  const value = (answer) => answer?.resultat ?? null;
  return {
    customers: { cle: 'overdue', valeur: value(board.echu) },
    liquidity: plan.depart ? { cle: 'lowestCash', valeur: plan.plusBas ?? null, semaine: plan.premiereTension ?? null } : { cle: 'lowestCash', valeur: null, semaine: null },
    exchange: { cle: 'exposed', valeur: value(board.pilotage?.exposeChange) },
    stock: { cle: 'stockValue', valeur: value(board.pilotage?.stock) },
  };
}

export async function riskMap(prisma, ctx, now = new Date()) {
  const { business } = ctx;
  const [rows, setting, names] = await Promise.all([
    prisma.finRiskMapEntry.findMany({ where: { businessId: business.id }, orderBy: [{ createdAt: 'desc' }] }),
    prisma.finRiskMapSetting.findUnique({ where: { businessId: business.id } }),
    members(prisma, business.id),
  ]);
  const critical = setting?.criticalAmount ?? null;
  const risks = rows.map((e) => view(e, names, critical, now)).sort((a, b) => b.exposition - a.exposition);
  const open = risks.filter((r) => r.statut === 'open');
  const total = open.reduce((s, r) => s + r.exposition, 0);

  // The radar: per family, the open risks and their exposure; a family nobody evaluated is listed as « to assess ».
  const radar = RADAR_FAMILIES.map((family) => {
    const mine = open.filter((r) => r.famille === family);
    const exposure = mine.reduce((s, r) => s + r.exposition, 0);
    return { famille: family, risques: mine.length, exposition: exposure, part: total > 0 ? Math.round((exposure / total) * 1000) / 1000 : null, aEvaluer: rows.filter((r) => r.family === family).length === 0 };
  });

  // The matrix: the probability bands, and the impact in thirds of the organisation's own largest impact — no universal threshold.
  const maxImpact = Math.max(0, ...open.map((r) => r.impact));
  const impactBand = (impact) => (maxImpact > 0 ? (impact < maxImpact / 3 ? 'low' : impact < (2 * maxImpact) / 3 ? 'medium' : 'high') : 'low');
  const matrix = PROBABILITY_BANDS.map((b) => ({
    probabilite: b.key,
    cases: ['low', 'medium', 'high'].map((band) => ({ impact: band, risques: open.filter((r) => bandOf(r.probabilite) === b.key && impactBand(r.impact) === band).map((r) => r.id) })),
  }));

  return {
    devise: business.currency,
    seuilCritique: critical,
    risques: risks,
    radar,
    matrice: { lignes: matrix, impactMax: maxImpact || null },
    synthese: { ouverts: open.length, expositionTotale: open.length ? total : null, critiques: risks.filter((r) => r.critique).length, sansResponsable: open.filter((r) => !r.responsable).length },
    // Nothing evaluated yet: the screen lists the families to assess, never an empty chart.
    aEvaluer: radar.filter((r) => r.aEvaluer).map((r) => r.famille),
    observe: await observed(prisma, ctx),
    avertissement: critical === null ? 'noThreshold' : null,
    membres: [...names].map(([id, nom]) => ({ id, nom })),
  };
}

async function checkOwner(prisma, businessId, ownerUserId) {
  if (!ownerUserId) return;
  if (!(await members(prisma, businessId)).has(ownerUserId)) throw new HttpError(422, 'The owner is not a member of this organisation', { reason: 'ownerNotMember' });
}

export async function createRisk(prisma, ctx, body) {
  await checkOwner(prisma, ctx.business.id, body.ownerUserId);
  return prisma.$transaction(async (tx) => {
    const row = await tx.finRiskMapEntry.create({
      data: { businessId: ctx.business.id, family: body.family, title: body.title, probability: body.probability, basis: body.basis, impactAmount: body.impactAmount, ownerUserId: body.ownerUserId ?? null, actionPlan: body.actionPlan ?? null, reviewAt: day(body.reviewAt), createdById: ctx.member.userId },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'riskmap.added', objectType: 'risk', objectId: row.id, details: { family: row.family, exposure: exposureOf(row) } });
    return row.id;
  });
}

export async function updateRisk(prisma, ctx, id, body) {
  const row = await prisma.finRiskMapEntry.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!row) throw new HttpError(404, 'Risk not found', { reason: 'riskNotFound' });
  if (row.status === 'closed') throw new HttpError(409, 'A closed risk is not changed', { reason: 'riskClosed' });
  if (body.ownerUserId) await checkOwner(prisma, ctx.business.id, body.ownerUserId);
  const data = {};
  for (const key of ['title', 'probability', 'basis', 'impactAmount', 'actionPlan']) if (body[key] !== undefined) data[key] = body[key];
  if (body.family !== undefined) data.family = body.family;
  if (body.ownerUserId !== undefined) data.ownerUserId = body.ownerUserId;
  if (body.reviewAt !== undefined) data.reviewAt = day(body.reviewAt);
  // A new probability needs its new basis: the number stays documented.
  if (body.probability !== undefined && body.probability !== row.probability && body.basis === undefined) throw new HttpError(422, 'A new probability needs its basis', { reason: 'basisRequired' });
  if (body.status !== undefined) {
    data.status = body.status;
    data.closedAt = body.status === 'closed' ? new Date() : null;
  }
  await prisma.$transaction(async (tx) => {
    await tx.finRiskMapEntry.update({ where: { id }, data });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'riskmap.updated', objectType: 'risk', objectId: id, details: { fields: Object.keys(data) } });
  });
}

export async function deleteRisk(prisma, ctx, id) {
  const row = await prisma.finRiskMapEntry.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!row) throw new HttpError(404, 'Risk not found', { reason: 'riskNotFound' });
  await prisma.$transaction(async (tx) => {
    await tx.finRiskMapEntry.delete({ where: { id } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'riskmap.removed', objectType: 'risk', objectId: id, details: { family: row.family } });
  });
}

/** The amount from which a risk is critical FOR THIS ORGANISATION; null takes the threshold away. */
export async function saveThreshold(prisma, ctx, { criticalAmount }) {
  await prisma.$transaction(async (tx) => {
    await tx.finRiskMapSetting.upsert({ where: { businessId: ctx.business.id }, create: { businessId: ctx.business.id, criticalAmount, updatedById: ctx.member.userId }, update: { criticalAmount, updatedById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'riskmap.threshold', objectType: 'organisation', objectId: ctx.business.id, details: { criticalAmount } });
  });
}
