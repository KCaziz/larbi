import { prisma } from '../config/prisma.js';
import {
  ACTIONS_MAX,
  ACTION_PRIORITIES,
  DASHBOARDS,
  DATA_AGE_WARNING_DAYS,
  HEALTH_INDEX_NOT_FOR_YOUTH,
  KPI_KEYS,
  KPI_MAX,
  KPI_MIN,
  PERSONAL_INCOME_CATEGORY_KEYS,
  PERSONAL_INCOME_DEFINITION_VERSION,
  UPCOMING_DAYS,
  dashboardFor,
} from '../constants/finDashboard.js';
import { HEALTH_BANDS, HEALTH_DIMENSIONS, HEALTH_VERSION, REFERENTIAL_DIVERGENCES } from '../constants/finHealth.js';
import { questionsForPublic } from '../constants/finOnboarding.js';
import { isAdultAgeRange } from '../constants/finPublics.js';
import { currentBudget, loadBudgetData } from '../services/finBudget.service.js';
import { buildBudgetView } from '../services/finBudgetView.service.js';
import { loadCalendarData } from '../services/finCalendar.service.js';
import { collectEvents, recurringCost } from '../services/finCalendarView.service.js';
import { generateAlerts } from '../services/finAlerts.service.js';
import { clearingView } from '../services/finMovement.service.js';
import { occurrencesWithOutcome } from '../services/finOccurrence.service.js';

import { buildDebtSynthesis, listDebts } from '../services/finDebt.service.js';
import { buildGoalView, goalsWithCapital, listGoals } from '../services/finGoal.service.js';
import { completeness } from '../services/finOnboarding.service.js';
import { firstStepsState } from '../services/finFirstSteps.service.js';
import { buildReserveView } from '../services/finReserve.service.js';
import { markedSavingsInPeriod } from '../services/finSavings.service.js';
import { buildSynthesis, currentMonth, debtRatioIncome, loadSynthesisData } from '../services/finSynthesis.service.js';
import { autonomy, buildDashboard, dataQuality } from '../services/finDashboard.service.js';
import { dataQualityMeasures, goalLinesOf } from '../services/finHealthMeasures.service.js';
import { recordHealthSnapshot } from '../services/finSnapshot.service.js';
import { describeFormula } from '../services/finance/describe.js';
import { monthlyAmount } from '../services/finance/formulas.js';

// How far back an unconfirmed income or payment is still asked about.
const CONFIRM_LOOKBACK_DAYS = 31;

// The "Aujourd'hui" home screen (P6-06), screens C04 / LY02 / ET02 / JA02 /
// SA02. One request, one answer: the question is « où j'en suis, que faire
// maintenant ? », and a screen that needed six round trips could not answer it
// in ten seconds.
//
// Everything is READ. This route writes nothing at all, which is also why it is
// safe to load it on every visit.

export function getDashboardReferences(req, res) {
  res.json({
    kpis: KPI_KEYS,
    limits: { kpiMin: KPI_MIN, kpiMax: KPI_MAX, actionsMax: ACTIONS_MAX, upcomingDays: UPCOMING_DAYS },
    priorities: ACTION_PRIORITIES,
    dashboards: Object.fromEntries(Object.entries(DASHBOARDS).map(([code, dashboard]) => [code, dashboard.title])),
    dataAgeWarningDays: DATA_AGE_WARNING_DAYS,
    // L'indice de santé financière n'attend plus rien (P6-22, chantier 2) :
    // ses pondérations sont dans le référentiel maître du client. Ce qui est
    // publié ici, c'est le barème retenu, ses dimensions et leurs poids —
    // « sous-scores cliquables, pondérations visibles » est la demande du
    // client — plus la seule règle d'affichage qui reste.
    santeFinanciere: {
      version: HEALTH_VERSION,
      dimensions: HEALTH_DIMENSIONS,
      bandes: HEALTH_BANDS.map((row) => ({ min: row.min, max: row.max, label: row.label })),
      compteJeune: HEALTH_INDEX_NOT_FOR_YOUTH,
    },
    // Les divergences que le client signale dans son propre référentiel, et le
    // choix fait en attendant sa réponse. Publiées plutôt que notées : un
    // barème choisi par le prestataire parce qu'il fallait bien en choisir un
    // devient une décision du client par usure s'il ne se voit pas.
    divergencesReferentiel: REFERENTIAL_DIVERGENCES,
    definitionRevenusPersonnels: { version: PERSONAL_INCOME_DEFINITION_VERSION, categories: PERSONAL_INCOME_CATEGORY_KEYS },
    formulas: ['F002', 'F003', 'F004', 'F008', 'F009', 'F012', 'F014', 'F018', 'F025', 'F047', 'F049', 'F055'].map(describeFormula),
  });
}

export async function getToday(req, res) {
  const now = new Date();
  const currency = req.user.finCurrency;
  const period = currentMonth(now);
  // The alerts (P8-18) are raised when the day's list is read, too: it is the
  // screen people open most.
  await generateAlerts(prisma, req.user, { now });

  // 2026-12-05 (client: « il est des fois très long ») — the readings that do
  // not depend on one another are all started at once: online, every database
  // round trip costs, and this screen used to wait for them one after another.
  // The figures are computed exactly as before, from the same readings.
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const horizon = new Date(startOfToday.getTime() + UPCOMING_DAYS * 24 * 3600 * 1000);
  const lookBack = new Date(startOfToday.getTime() - CONFIRM_LOOKBACK_DAYS * 24 * 3600 * 1000);
  const endOfToday = new Date(startOfToday.getTime() + 24 * 3600 * 1000 - 1);
  const early = {
    synthesis: loadSynthesisData(prisma, req.user.id, period),
    budget: currentBudget(prisma, req.user.id, now).then(async (row) => (row ? { row, data: await loadBudgetData(prisma, req.user.id, row) } : null)),
    calendar: loadCalendarData(prisma, req.user.id, { from: startOfToday, to: horizon }),
    reserve: buildReserveView(prisma, req.user.id, { currency, targetMonths: req.user.finReserveTargetMonths ?? null, now }),
    goals: listGoals(prisma, req.user.id).then((rows) => goalsWithCapital(prisma, req.user.id, rows)),
    debts: listDebts(prisma, req.user.id),
    savings: markedSavingsInPeriod(prisma, req.user.id, currency, { from: period.start, to: period.end }),
    onboarding: prisma.finOnboarding.findUnique({ where: { userId: req.user.id }, select: { answers: true, completedAt: true } }),
    firstSteps: firstStepsState(prisma, req.user.id),
    latest: prisma.finTransaction.findFirst({ where: { userId: req.user.id, deletedAt: null }, select: { collectedAt: true }, orderBy: { collectedAt: 'desc' } }),
    goalLines: goalLinesOf(prisma, req.user.id, { now }),
    past: loadCalendarData(prisma, req.user.id, { from: lookBack, to: endOfToday }),
    rest: endOfToday < period.end ? loadCalendarData(prisma, req.user.id, { from: new Date(endOfToday.getTime() + 1), to: period.end }) : Promise.resolve(null),
    clearing: clearingView(prisma, req.user.id, { now }),
    courses: prisma.enrollment.findMany({ where: { userId: req.user.id, completedAt: null, status: 'active' }, select: { id: true, formation: { select: { title: true, slug: true } } }, orderBy: { enrolledAt: 'desc' }, take: 5 }),
    paid: prisma.finDebtPayment.findMany({ where: { userId: req.user.id, deletedAt: null, paidAt: { gte: period.start } }, select: { debtId: true } }),
  };
  const ready = Object.fromEntries(await Promise.all(Object.entries(early).map(async ([key, promise]) => [key, await promise])));

  // ---- the money of the month (P6-04) -------------------------------------
  const { incomes, movements, previous, openings, advances } = ready.synthesis;
  const synthesis = buildSynthesis({ incomes, movements, previous, openings, advances, fallbackCurrency: currency, period, now });

  // ---- the budget of the period (P6-05) -----------------------------------
  const budget = ready.budget?.row ?? null;
  let budgetView = null;
  if (budget) budgetView = buildBudgetView({ budget, ...ready.budget.data, now });

  // ---- the calendar of the coming days (P6-07) ----------------------------
  // From the START of today, not from this instant: a payment planned for this
  // morning and not yet confirmed is exactly the thing this screen should be
  // reminding somebody about.
  const calendarData = ready.calendar;
  // With what was said about each occurrence (P8-11): a salary already
  // confirmed is not « coming up » any more.
  const upcoming = collectEvents({ ...calendarData, from: startOfToday, to: horizon, currency, occurrencesOf: occurrencesWithOutcome }).slice(0, 5);
  const subscriptions = recurringCost(calendarData.recurrences, { currency, now });

  // ---- reserve (P6-09), goals (P6-08), debts (P6-10) ----------------------
  // The health index's « Réserve / résilience » is « mois de dépenses essentielles
  // couverts » (tab 21): the EMERGENCY FUND (PB-F018). Since 2026-12-05 the
  // safety reserve is counted in months of salary, a different measure.
  const reserve = ready.reserve;
  // Audit 2026-12-03: a goal tied to an account holds what the account holds (as on the goals page).
  const goalRows = ready.goals;
  const goals = goalRows.map((goal) => ({ id: goal.id, label: goal.label, priority: goal.priority, view: buildGoalView(goal, { now }) }));
  const debtRows = ready.debts;
  const debts = debtRows.length === 0 ? null : buildDebtSynthesis(debtRows, { netMonthlyIncome: debtRatioIncome(synthesis), currency, now });

  // ---- F047, for the student dashboard ------------------------------------
  // The monthly amount of each resource, with the category key the versioned
  // definition of "personal income" is read against.
  const normalised = incomes
    .map((income) => ({ categoryKey: income.category?.key ?? null, monthly: monthlyAmount(income.value, income.frequency) }))
    .filter((income) => income.monthly !== null);
  const autonomyAnswer = autonomy({ incomes: normalised, totalExpenses: synthesis.depenses.resultat, currency, now });

  // ---- F008, over the same period as the income it is divided by ----------
  const periodSavings = ready.savings;

  // ---- where the onboarding stands (P6-03) --------------------------------
  const onboardingRow = ready.onboarding;
  const questions = questionsForPublic(req.user.finPublic, { minor: isAdultAgeRange(req.user.finAgeRange) === false });
  const onboarding = onboardingRow ? completeness(questions, onboardingRow.answers ?? {}) : { applicable: questions.length, answered: 0, skipped: 0, remaining: questions.length, ratio: 0 };
  // What « Premiers pas » still offers (recette R1-08): the steps neither done
  // nor set aside. The former questionnaire above still measures how complete
  // the profile is, but it is no longer what the person is asked to finish —
  // reminding them of it said « 7 questions left » to someone who had done
  // every step.
  const firstSteps = ready.firstSteps;
  const firstStepsLeft = firstSteps.steps.filter((step) => !step.done && !step.skipped).length;

  // ---- the quality banner (F055) ------------------------------------------
  // The most recent thing the person actually recorded, across the tables that
  // feed this screen. Nothing at all means the empty state, not stale data.
  const latest = ready.latest;
  const quality = dataQuality(latest?.collectedAt ?? null, { now });

  const dashboard = buildDashboard({
    publicCode: req.user.finPublic ?? null,
    ageRange: req.user.finAgeRange ?? null,
    synthesis,
    budget,
    budgetView,
    reserve,
    goals,
    debts,
    subscriptions,
    autonomyAnswer,
    periodSavings,
    upcoming,
    onboarding: { remaining: firstStepsLeft },
    uncategorised: synthesis.nonCategorisees,
    quality,
    healthMeasures: { goalLines: ready.goalLines, dataQuality: await dataQualityMeasures(prisma, req.user.id, { onboarding, now }), noDebt: debtRows.length === 0 },
    currency,
    now,
  });
  dashboard.periode = { debut: period.start, fin: period.end };

  // The labels the cards need, joined here so the interface never guesses what
  // a category or an envelope is called.
  const ids = [...new Set([...dashboard.alertes.map((alert) => alert.categoryId), ...dashboard.echeances.map((event) => event.categoryId)].filter(Boolean))];
  const labels = new Map(
    (await prisma.finCategory.findMany({ where: { id: { in: ids } }, select: { id: true, label: true } })).map((row) => [row.id, row.label]),
  );
  dashboard.alertes = dashboard.alertes.map((alert) => ({ ...alert, categoryLabel: alert.categoryId ? (labels.get(alert.categoryId) ?? null) : null }));
  dashboard.echeances = dashboard.echeances.map((event) => ({ ...event, categoryLabel: event.categoryId ? (labels.get(event.categoryId) ?? null) : null }));

  // ---- « Aujourd'hui », the list of what is left to do (answer D3) ----------
  // The client's own list: actions to finish, income to confirm, movements to
  // clear, due dates, missing answers, alerts and courses to go on with. The
  // Accueil shows the figures; this is the to-do list, with its count.
  const pastData = ready.past;
  const toConfirm = collectEvents({ ...pastData, from: lookBack, to: endOfToday, currency, occurrencesOf: occurrencesWithOutcome }).filter(
    (event) => event.confirmable && !event.informational,
  );
  // R26 (2026-12-02): « Encore attendu ce mois… Confirmer à réception » led to
  // a page with nothing to confirm when the date (the 27th) had not come. The
  // regular incomes still expected this month are listed too: a salary paid
  // early is confirmed the day it arrives.
  const restOfMonth = ready.rest;
  const expectedLater = restOfMonth
    ? collectEvents({ ...restOfMonth, from: new Date(endOfToday.getTime() + 1), to: period.end, currency, occurrencesOf: occurrencesWithOutcome }).filter(
        (event) => event.kind === 'recurrence' && event.inflow && event.confirmable && !event.informational,
      )
    : [];
  // Audit 2026-12-03 (R31): a salary of the 27th that funds the next month is
  // still to confirm on arrival, but is said to count for the next month — as
  // the Accueil, which does not count it as « encore attendu » this month.
  const fundsNext = new Set((restOfMonth?.recurrences ?? []).filter((row) => row.fundsNextMonth).map((row) => row.id));
  for (const event of expectedLater) event.pourMoisSuivant = fundsNext.has(event.sourceId);
  const { clearing, courses } = ready;
  // Recette R9-11: loans and borrowings in the list. A monthly instalment not
  // yet paid this month, or a due date in the next 30 days, is something to do:
  // repay (what I owe) or get repaid (what I lent).
  const paidThisMonth = new Set(
    ready.paid.map((row) => row.debtId),
  );
  const dueSoon = new Date(startOfToday.getTime() + 30 * 24 * 3600 * 1000);
  const remboursements = debtRows
    .filter((debt) => debt.outstandingPrincipal > 0 && debt.currency === currency)
    .filter((debt) => (debt.monthlyInstalment > 0 && !paidThisMonth.has(debt.id)) || (debt.dueDate && debt.dueDate <= dueSoon))
    .map((debt) => ({
      id: debt.id,
      label: debt.label,
      direction: debt.direction,
      montant: debt.monthlyInstalment > 0 ? Math.min(debt.monthlyInstalment, debt.outstandingPrincipal) : debt.outstandingPrincipal,
      restant: debt.outstandingPrincipal,
      echeance: debt.dueDate ?? null,
    }));
  const healthToComplete = (dashboard.santeFinanciere?.dimensions ?? []).filter((dimension) => dimension.score === null).map((dimension) => dimension.key);
  const aFaire = {
    actions: dashboard.actions,
    revenusAConfirmer: toConfirm.filter((event) => event.inflow),
    revenusAttendus: expectedLater,
    paiementsAConfirmer: toConfirm.filter((event) => !event.inflow),
    aPointer: clearing.counts.unchecked + clearing.counts.to_verify,
    echeances: dashboard.echeances,
    questions: { premiersPas: firstStepsLeft, sante: healthToComplete },
    alertes: dashboard.alertes,
    remboursements,
    formations: courses.map((row) => ({ id: row.id, title: row.formation.title, slug: row.formation.slug })),
  };
  // The count of the menu badge: things to do, not things to read.
  aFaire.total =
    aFaire.actions.length +
    aFaire.revenusAConfirmer.length +
    aFaire.paiementsAConfirmer.length +
    (aFaire.aPointer > 0 ? 1 : 0) +
    aFaire.alertes.length +
    aFaire.remboursements.length +
    (aFaire.questions.premiersPas > 0 ? 1 : 0);
  dashboard.aFaire = aFaire;

  // The month's health index is KEPT as it is read (P8-24), so it has a history.
  // A minor is shown no index, and nothing of it is kept.
  if (!dashboard.minor && dashboard.santeFinanciere?.answer) await recordHealthSnapshot(prisma, req.user.id, period.start.toISOString().slice(0, 7), dashboard.santeFinanciere).catch(() => null);

  // ACC-17 « indice + variation »: the index against the last month kept before
  // this one. Only two readings of the SAME version are compared (a new version
  // of the score is not a change of the person's health); otherwise no variation.
  if (!dashboard.minor && dashboard.santeFinanciere?.answer) {
    const current = dashboard.santeFinanciere.answer.resultat;
    const before = current === null || current === undefined
      ? null
      : await prisma.finSnapshot
          .findFirst({ where: { userId: req.user.id, kind: 'health', period: { lt: period.start.toISOString().slice(0, 7) } }, orderBy: { period: 'desc' }, select: { period: true, payload: true } })
          .catch(() => null);
    const comparable = before && typeof before.payload?.valeur === 'number' && before.payload.version === dashboard.santeFinanciere.version;
    dashboard.santeFinanciere.variation = comparable ? { depuis: before.period, valeur: current - before.payload.valeur } : null;
  }

  res.json({
    aujourdhui: dashboard,
    // The formulas the cards answer with, so the "Pourquoi ?" panel explains
    // them without a second source of truth.
    formulas: [...new Set(dashboard.kpis.map((kpi) => kpi.formule).filter(Boolean))].map(describeFormula),
    // What the person would gain by picking a public, when they have not.
    tableauxDisponibles: req.user.finPublic ? null : Object.keys(DASHBOARDS),
    tableau: dashboardFor(req.user.finPublic ?? null).title,
  });
}
