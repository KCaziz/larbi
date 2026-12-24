import { businessCashPlan, businessDashboard, listCashPositions } from './finBusiness.service.js';
import { validationBoard } from './finStartupValidation.service.js';
import { depotsOverview } from './finErp.service.js';
import { createNotification } from './finNotification.service.js';

/**
 * R56-14 — ECR-0052 « Cockpit de la start-up », ECR-0264 « Tableau de pilotage ERP », ECR-0324 « Rapports et tendances ».
 * What the workbook says, and what this does with it:
 *   - startup: « cash disponible, consommation nette, autonomie, clients payants et jalons » plus « jalons, courbe de trésorerie,
 *     hypothèses à tester, qualité des preuves » ; « idée seule : bilan de validation plutôt que CA nul trompeur » ; « données
 *     financières trop anciennes : autonomie suspendue » ; « autonomie sous réserve cible : action prioritaire ». The runway is
 *     suspended when the last balance entered is older than STALE_CASH_DAYS, and flagged when under TARGET_RUNWAY_MONTHS. Both are
 *     DEFAULTS of ours (the client gives no number): to be confirmed or changed here.
 *   - ERP: « cycle commandes, réappro, marge, BFR, écarts », « rotation = coût des ventes / stock moyen ; BFR = stock + créances -
 *     dettes » — the figures are those of the dashboards, with their inputs shown so that « voir sources » has something to show;
 *     « aucune donnée : guide en 3 étapes », never an invented zero.
 *   - trends: « période N, N-1, budget et état de progression ». N is the period asked (default: the year so far), N-1 the same
 *     dates a year earlier; the figures are the cash receipts and payments (the base of these dashboards); the budget is the
 *     expenses budgeted for the months of N, set against what was paid out. A comparison with nothing to compare is « null ».
 */
export const STALE_CASH_DAYS = 45;
export const TARGET_RUNWAY_MONTHS = 6;
const DAY = 86_400_000;
const STARTUPS = ['PUB-03', 'PUB-04'];
const ERP = ['PUB-05', 'PUB-06', 'PUB-07'];

const value = (answer) => (answer && typeof answer === 'object' && 'resultat' in answer ? answer.resultat : null);
// The engine's own answers go out whole (formula id, inputs, warnings): the screen shows them with the same card as everywhere else.
const figure = (answer) => answer ?? null;
const round1 = (n) => Math.round(n * 10) / 10;
const ratio = (n, base) => (n === null || base === null || !base ? null : Math.round(((n - base) / Math.abs(base)) * 10000) / 10000);
const state = (variation) => (variation === null ? null : variation > 0.02 ? 'up' : variation < -0.02 ? 'down' : 'steady');

async function notifyRunway(prisma, ctx, months, now) {
  const month = now.toISOString().slice(0, 7);
  const managers = await prisma.finOrganizationMember.findMany({ where: { businessId: ctx.business.id, status: 'active', revokedAt: null, role: { in: ['owner', 'finance_manager'] }, userId: { not: null } }, select: { userId: true } });
  for (const { userId } of managers) {
    await createNotification(prisma, userId, { type: 'runway_low', params: { organisation: ctx.business.name, months, target: TARGET_RUNWAY_MONTHS }, link: '/entreprise', referenceId: `${ctx.business.id}:${month}` }).catch(() => null);
  }
}

async function startupCockpit(prisma, ctx, dashboard, now) {
  const [board, plan, positions, experiments, since] = await Promise.all([
    validationBoard(prisma, ctx),
    businessCashPlan(prisma, ctx),
    listCashPositions(prisma, ctx),
    prisma.finStartupExperiment.findMany({ where: { businessId: ctx.business.id }, select: { target: true, measured: true } }),
    Promise.resolve(new Date(now.getTime() - 90 * DAY)),
  ]);
  const pilot = dashboard.pilotage;
  const payers = await prisma.finBusinessPayment.findMany({ where: { businessId: ctx.business.id, receivedAt: { gte: since, lte: now }, archivedAt: null, deletedAt: null }, select: { documentId: true } });
  const sales = payers.length ? await prisma.finBusinessDocument.findMany({ where: { id: { in: [...new Set(payers.map((p) => p.documentId))] }, kind: 'sale', contactId: { not: null } }, select: { contactId: true } }) : [];
  const clients = new Set(sales.map((d) => d.contactId)).size;
  const observedAt = positions[0]?.observedAt ?? null;
  const age = observedAt ? Math.floor((now.getTime() - new Date(observedAt).getTime()) / DAY) : null;
  const stale = age !== null && age > STALE_CASH_DAYS;
  const runway = stale ? null : value(pilot.autonomie);
  const burn = pilot.autonomie?.entrees_snapshot?.consommation_mensuelle ?? null;
  const decided = experiments.filter((e) => e.target !== null && e.measured !== null);
  const tested = board.hypotheses.filter((h) => ['validee', 'invalidee'].includes(h.status));
  const noRevenue = dashboard.encaissements?.resultat === null || dashboard.encaissements?.resultat === 0 || dashboard.encaissements?.resultat === undefined;
  const next = board.milestones.filter((m) => !m.doneAt).sort((a, b) => String(a.dueDate ?? '9').localeCompare(String(b.dueDate ?? '9')))[0] ?? null;
  // ECR-0052 (24/12): « autonomie sous objectif » is also sent — once a month, to the owner and the finance managers.
  if (runway !== null && runway < TARGET_RUNWAY_MONTHS) await notifyRunway(prisma, ctx, round1(runway), now);
  return {
    tresorerie: figure(pilot.tresorerieDisponible),
    consommationMensuelle: burn,
    autonomie: { mois: runway === null ? null : round1(runway), suspendue: stale, joursDepuisSolde: age, seuilJours: STALE_CASH_DAYS, objectifMois: TARGET_RUNWAY_MONTHS, sousObjectif: runway !== null && runway < TARGET_RUNWAY_MONTHS },
    clientsPayants: clients,
    // A startup with no income yet: the validation, not a revenue figure that would read as zero.
    sansRevenus: noRevenue,
    jalons: { atteints: board.indicateurs.jalonsAtteints, total: board.indicateurs.jalons, prochain: next ? { libelle: next.label, echeance: next.dueDate } : null },
    hypotheses: { aTester: board.hypotheses.filter((h) => h.status === 'a_tester' || h.status === 'en_test').length, testees: tested.length, validees: board.indicateurs.validees, total: board.hypotheses.length },
    // The quality of the proof: tested hypotheses that carry a written result, and the experiments whose criterion has a number.
    preuves: { hypothesesAvecResultat: tested.filter((h) => h.result).length, hypothesesTestees: tested.length, experiencesChiffrees: decided.length, experiencesTotal: experiments.length },
    courbe: (plan.semaines ?? []).map((w) => ({ semaine: w.semaine, solde: w.solde })),
  };
}

async function erpCockpit(prisma, ctx, dashboard) {
  const businessId = ctx.business.id;
  const pilot = dashboard.pilotage;
  const [sales, purchases, depots] = await Promise.all([
    prisma.finBusinessSalesOrder.groupBy({ by: ['status'], where: { businessId }, _count: { _all: true } }),
    prisma.finBusinessPurchaseOrder.groupBy({ by: ['status'], where: { businessId }, _count: { _all: true } }),
    depotsOverview(prisma, ctx),
  ]);
  const counts = (rows) => Object.fromEntries(rows.map((r) => [r.status, r._count._all]));
  const cycle = { ventes: counts(sales), achats: counts(purchases) };
  const empty = !Object.keys(cycle.ventes).length && !Object.keys(cycle.achats).length && depots.articles.length === 0 && value(pilot.stock) === null;
  return {
    vide: empty,
    cycle,
    reappro: { sousMinimum: depots.alertes.sousMinimum, tauxRupture: depots.alertes.tauxRupture, articles: depots.articles.length },
    marge: figure(pilot.contribution),
    bfr: figure(pilot.bfr),
    rotationStock: figure(pilot.rotationStock),
    cycleTresorerie: figure(pilot.cycleTresorerie),
    ecarts: figure(pilot.budget),
  };
}

async function trends(prisma, ctx, { from, to }, now) {
  const end = to ?? now;
  const start = from ?? new Date(Date.UTC(end.getUTCFullYear(), 0, 1));
  const shift = (d) => new Date(Date.UTC(d.getUTCFullYear() - 1, d.getUTCMonth(), d.getUTCDate(), 23, 59, 59));
  const [now_, before] = await Promise.all([businessDashboard(prisma, ctx, { from: start, to: end }), businessDashboard(prisma, ctx, { from: shift(start), to: shift(end) })]);
  const months = [];
  for (let d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1)); d <= end; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) months.push(d.toISOString().slice(0, 7));
  const budgets = await prisma.finBusinessBudget.findMany({ where: { businessId: ctx.business.id, month: { in: months } }, select: { amount: true } });
  const budgeted = budgets.length ? budgets.reduce((s, b) => s + b.amount, 0) : null;
  const pick = (key) => ({ n: value(now_[key]), n1: value(before[key]) });
  const row = (key, extra = {}) => {
    const { n, n1 } = pick(key);
    const variation = ratio(n, n1);
    return { cle: key, n, n1, variation, etat: state(variation), ...extra };
  };
  const outflow = value(now_.decaissements);
  const gap = budgeted !== null && outflow !== null ? outflow - budgeted : null;
  return {
    periode: { du: start.toISOString().slice(0, 10), au: end.toISOString().slice(0, 10) },
    precedente: { du: shift(start).toISOString().slice(0, 10), au: shift(end).toISOString().slice(0, 10) },
    devise: ctx.business.currency,
    lignes: [row('encaissements'), row('decaissements', { budget: budgeted, ecartBudget: gap, etatBudget: gap === null ? null : gap > 0 ? 'over' : 'within' }), row('tresorerie'), row('creances'), row('dettes'), row('echu')],
    // R60-12 (ECR-0324): the month-by-month trend, the last twelve months of the period, each month computed like the period.
    mensuel: await monthlyTrend(prisma, ctx, months.slice(-12)),
    base: 'cash',
  };
}

async function monthlyTrend(prisma, ctx, months) {
  const out = [];
  for (let i = 0; i < months.length; i += 4) {
    const batch = months.slice(i, i + 4);
    const boards = await Promise.all(
      batch.map((month) => {
        const [y, m] = month.split('-').map(Number);
        return businessDashboard(prisma, ctx, { from: new Date(Date.UTC(y, m - 1, 1)), to: new Date(Date.UTC(y, m, 0, 23, 59, 59)) });
      }),
    );
    batch.forEach((month, k) => out.push({ mois: month, encaissements: value(boards[k].encaissements), decaissements: value(boards[k].decaissements), tresorerie: value(boards[k].tresorerie) }));
  }
  // A month with no figure at all is shown as « non calculé » by the screen, never as 0.
  return out;
}

/**
 * R60-15 (ECR-0264): « simulation d'achat ». The amount is quantity × unit cost. The working capital (stock + receivables − payables)
 * rises by that amount when it is paid at once — the stock grows and nothing owed grows with it — and does not move when the
 * supplier gives time to pay: the stock and the debt grow together. The cash falls by the amount at once, or at the due date. A figure
 * the organisation does not hold yet stays null: nothing is assumed.
 */
export async function simulatePurchase(prisma, ctx, { quantite, coutUnitaire, delaiJours = 0 }, now = new Date()) {
  const dashboard = await businessDashboard(prisma, ctx, {});
  const cash = value(dashboard.tresorerie);
  const wc = value(dashboard.pilotage?.bfr);
  const amount = Math.round(quantite * coutUnitaire);
  const paidAtOnce = delaiJours === 0;
  const plus = (base, delta) => (base === null ? null : base + delta);
  return {
    montant: amount,
    delaiJours,
    echeance: paidAtOnce ? null : new Date(now.getTime() + delaiJours * DAY).toISOString().slice(0, 10),
    tresorerie: { avant: cash, apres: paidAtOnce ? plus(cash, -amount) : cash, apresEcheance: plus(cash, -amount) },
    bfr: { avant: wc, apres: paidAtOnce ? plus(wc, amount) : wc },
    devise: ctx.business.currency,
  };
}

export async function cockpit(prisma, ctx, { from, to } = {}) {
  const now = new Date();
  const dashboard = await businessDashboard(prisma, ctx, { from, to });
  const key = ctx.business.publicKey;
  return {
    public: key ?? null,
    devise: ctx.business.currency,
    startup: STARTUPS.includes(key) ? await startupCockpit(prisma, ctx, dashboard, now) : null,
    erp: ERP.includes(key) ? await erpCockpit(prisma, ctx, dashboard) : null,
    tendances: await trends(prisma, ctx, { from, to }, now),
  };
}
