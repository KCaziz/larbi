import { runFormula } from './finFormulas.js';
import { financeObjectives } from './finRatios.service.js';

/**
 * R61-8 (2026-12-22) — « Progression des capacités de gestion » (ECR-0190), the four measures of the client's tab
 * « Calculs d'écran » (MES) that the data of the application can give:
 *   - discipline (CAL-0153): monthly closings done ÷ closings due, never counting a month that is not over;
 *   - actions (CAL-0154): actions finished by their due date ÷ actions due, an action not due yet is out of the count;
 *   - projects (CAL-0155): ACCEPTED milestones ÷ milestones due in the period (an accepted milestone, not a physical progress);
 *   - finance (CAL-0157): financial objectives reached ÷ objectives due. The client gave no list of objectives per profile, so
 *     the objectives are the limits the organisation sets itself on its ratios (24/12): reached = the ratio is inside its limit.
 *     No limit set, or no validated entries: not computable, with that reason, never 0.
 *
 * PURE functions; every figure goes through `runFormula`; a missing input gives `resultat: null` and a `raison`, never 0.
 * The period is the last 12 months up to today (our choice, shown on the screen); a closing is due from the month the
 * organisation was created.
 */

const WINDOW_MONTHS = 12;
const monthOf = (date) => new Date(date).toISOString().slice(0, 7);
const endOfDay = (date) => new Date(new Date(date).setUTCHours(23, 59, 59, 999));

function measure(code, entrees, raison, shown = {}) {
  const run = runFormula(code, entrees);
  const value = typeof run.resultat === 'number' ? run.resultat : null;
  return {
    formule_id: run.formule_id,
    nom: run.nom,
    unite: 'ratio',
    // The engine's « % » becomes a ratio, as every rate the screens read.
    resultat: value === null ? null : Math.round(value * 10) / 1000,
    raison: value === null ? raison : null,
    entrees: shown,
  };
}

const rate = (code, numeratorKey, denominatorKey, done, due, raison) =>
  measure(code, due > 0 ? { [numeratorKey]: done, [denominatorKey]: due } : { [numeratorKey]: null, [denominatorKey]: null }, raison, { [numeratorKey]: done, [denominatorKey]: due });

/** The months of the window that are over: from the month of the creation (or the window start) to last month. */
export function dueMonths({ createdAt, now }) {
  const current = monthOf(now);
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - WINDOW_MONTHS, 1));
  const first = monthOf(new Date(createdAt) > start ? createdAt : start);
  const months = [];
  for (let d = new Date(`${first}-01T00:00:00Z`); monthOf(d) < current; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) months.push(monthOf(d));
  return months;
}

export function progressionMeasures({ createdAt, closedPeriods = [], actions = [], milestones = [], objectives = { objectifsAtteints: 0, objectifsExigibles: 0 }, now = new Date() }) {
  const months = dueMonths({ createdAt, now });
  // A closed period is its month « AAAA-MM », or { period, closedAt } when the date of the closing is known.
  const periodOf = (p) => (typeof p === 'string' ? p : p.period);
  const closed = new Set(closedPeriods.map(periodOf));
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - WINDOW_MONTHS, 1));
  const inWindow = (date) => date && new Date(date) >= from && new Date(date) <= now;

  // An action is due when its date has come (the whole of that day is the delay) and it was not cancelled.
  const dueActions = actions.filter((a) => a.status !== 'cancelled' && a.dueAt && inWindow(a.dueAt) && endOfDay(a.dueAt) <= endOfDay(now));
  const onTime = dueActions.filter((a) => a.status === 'done' && a.doneAt && new Date(a.doneAt) <= endOfDay(a.dueAt));
  const dueMilestones = milestones.filter((m) => m.dueAt && inWindow(m.dueAt));
  const accepted = dueMilestones.filter((m) => m.status === 'accepted');

  return {
    periode: { debut: from.toISOString().slice(0, 10), fin: now.toISOString().slice(0, 10), mois: WINDOW_MONTHS },
    discipline: rate('CAL-0153', 'cloturesFaites', 'cloturesDues', months.filter((m) => closed.has(m)).length, months.length, 'noClosingDue'),
    actions: rate('CAL-0154', 'actionsTerminees', 'actionsPrevues', onTime.length, dueActions.length, 'noActionDue'),
    projets: rate('CAL-0155', 'jalonsAcceptes', 'jalonsPrevus', accepted.length, dueMilestones.length, 'noMilestoneDue'),
    cloture: closingDelay(closedPeriods.filter((p) => typeof p !== 'string' && p.closedAt && months.includes(p.period))),
    finance: rate('CAL-0157', 'objectifsAtteints', 'objectifsExigibles', objectives.objectifsAtteints, objectives.objectifsExigibles, 'noObjectiveSet'),
  };
}

/**
 * R61-21 (CAL-0217, MES-0469): average number of days between the end of a month and its closing, over the months of the
 * window that are closed. A closing made before the month is over counts 0 days. No dated closing: « non calculé ».
 */
export function closingDelay(periods) {
  const delais = periods.map((p) => {
    const [y, m] = p.period.split('-').map(Number);
    const end = Date.UTC(y, m, 1);
    return Math.max(0, Math.floor((new Date(p.closedAt).getTime() - end) / 86_400_000));
  });
  const run = runFormula('CAL-0217', { delaisJours: delais });
  const value = typeof run.resultat === 'number' ? Math.round(run.resultat * 10) / 10 : null;
  return { formule_id: run.formule_id, nom: run.nom, unite: 'jours', resultat: value, raison: value === null ? 'noDatedClosing' : null, entrees: { clotures: delais.length } };
}

/** Reads what the measures need for one organisation. Only reads. */
export async function loadProgression(prisma, business, ctx = null, now = new Date()) {
  const [periods, actions, milestones, objectives] = await Promise.all([
    prisma.finLedgerPeriod.findMany({ where: { businessId: business.id, status: 'closed' }, select: { period: true, closedAt: true } }),
    prisma.finBusinessAction.findMany({ where: { businessId: business.id }, select: { status: true, dueAt: true, doneAt: true } }),
    prisma.finBusinessProjectMilestone.findMany({ where: { project: { businessId: business.id } }, select: { status: true, dueAt: true } }),
    ctx ? financeObjectives(prisma, ctx) : { objectifsAtteints: 0, objectifsExigibles: 0 },
  ]);
  return progressionMeasures({ createdAt: business.createdAt, closedPeriods: periods, actions, milestones, objectives, now });
}
