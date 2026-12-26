import { prisma } from '../config/prisma.js';
import { accountsWithBalances } from '../services/finAccount.service.js';
import { buildBudgetView } from '../services/finBudgetView.service.js';
import { currentBudgets, loadBudgetData } from '../services/finBudget.service.js';
import { loadCalendarData } from '../services/finCalendar.service.js';
import { collectEvents } from '../services/finCalendarView.service.js';
import { buildGoalView, goalsWithCapital, listGoals } from '../services/finGoal.service.js';
import { occurrencesWithOutcome } from '../services/finOccurrence.service.js';
import { buildSafetyReserveView } from '../services/finReserve.service.js';
import { breakdown, buildSynthesis, currentMonth, isSavingsMovement, loadSynthesisData } from '../services/finSynthesis.service.js';
import { isReal } from '../services/finance/dataModel.js';
import { chosenColors } from '../services/finCategory.service.js';
import { carryOver } from '../services/finCarry.service.js';

// The Accueil of the application (P8-06, tab 03_Accueil_Synthese): ONE screen,
// the same for every profile (ARC-01), in one request. Every figure comes from
// the module that owns it — this controller computes nothing of its own, it
// gathers: accounts (PB-F001 to PB-F003), the period's synthesis (PB-F004 to
// PB-F006) with its breakdowns, the current budget, the three priority goals,
// the emergency fund and the next due dates.
export async function getHome(req, res) {
  const now = new Date();
  const currency = req.user.finCurrency;
  const period = req.query.from ? { start: req.query.from, end: req.query.to } : currentMonth(now);

  // Recette R14: ONE account chosen → every card of the page is that account's.
  const oneAccount = req.query.accountId || null;
  // 2026-12-05 (« il est des fois très long »): the calendar readings start with
  // the others instead of waiting for them (online, every round trip costs).
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const to = new Date(from.getTime() + 30 * 24 * 3600 * 1000);
  const calendarAhead = loadCalendarData(prisma, req.user.id, { from, to });
  const periodAhead = loadCalendarData(prisma, req.user.id, { from: period.start, to: period.end });
  const [accounts, synthesisData, currentBudgetRows, goalRows, reserve] = await Promise.all([
    accountsWithBalances(prisma, req.user.id, { now }),
    loadSynthesisData(prisma, req.user.id, period, { accountId: oneAccount }),
    currentBudgets(prisma, req.user.id, now),
    // Audit 2026-12-03: a goal tied to an account holds what the account holds (as on the goals page).
    listGoals(prisma, req.user.id).then((rows) => goalsWithCapital(prisma, req.user.id, rows)),
    buildSafetyReserveView(prisma, req.user.id, { currency, now, accountId: oneAccount }),
  ]);
  // A budget is tied to one account or to the total balance (accountId null).
  // On one account: that account's budget. On the total: the one tied to the
  // total balance first, else the most recent.
  const budget = oneAccount
    ? currentBudgetRows.find((row) => row.accountId === oneAccount) ?? null
    : currentBudgetRows.find((row) => !row.accountId) ?? currentBudgetRows[0] ?? null;

  const synthesis = buildSynthesis({ ...synthesisData, fallbackCurrency: currency, period, now });
  // R33: the balance left from the period before, apart from its income (another colour), and what the
  // person chose for a negative one — the same number as the report's « solde de début ».
  const soldeRestant = synthesis.mixedCurrencies ? null : await carryOver(prisma, req.user, { period, accountId: oneAccount, currency: synthesis.currency, openings: synthesisData.openings, advances: synthesisData.advances });
  // R33: « le principe est de consommer le revenu mensuel ; un dépassement doit être signalé » — spending
  // beyond the income of the period (less a negative balance settled with it).
  const incomeAvailable = (synthesis.revenus.resultat ?? 0) - (soldeRestant?.deduit ?? 0);
  const spent = synthesis.depenses.resultat ?? 0;
  const depassement = synthesis.revenus.resultat === null && synthesis.depenses.resultat === null ? null : { montant: Math.max(0, spent - incomeAvailable), reste: Math.max(0, incomeAvailable - spent), entameSoldeRestant: spent > incomeAvailable && (soldeRestant?.montant ?? 0) > 0 };
  // The income side of the ring (ACC-04): realised income per category, the
  // same rule as PB-F004 (money taken back from savings is not income).
  const incomeRows = synthesisData.movements.filter((row) => row.kind === 'income' && !row.planned && isReal(row) && !isSavingsMovement(row) && row.currency === synthesis.currency);
  const incomeBreakdown = synthesis.mixedCurrencies ? [] : breakdown(incomeRows);
  // R16: the « revenu initial » (opening balance of the accounts opened in the period) is a slice of its own.
  if (synthesis.revenuInitial?.montant > 0) incomeBreakdown.unshift({ categoryId: null, total: synthesis.revenuInitial.montant, initial: true });
  // R33: the transfers received from outside the scope, « sur le revenu, mais comme un transfert ».
  if (synthesis.transferts?.recus > 0) incomeBreakdown.push({ categoryId: null, total: synthesis.transferts.recus, transfer: true });

  // Category labels, icons and colours, joined once for both breakdowns.
  const declared = synthesisData.incomes.filter((row) => !row.archivedAt && row.currency === synthesis.currency);
  const ids = [...new Set([...synthesis.repartition, ...incomeBreakdown, ...declared].map((row) => row.categoryId).filter(Boolean))];
  const categories = new Map(
    (await prisma.finCategory.findMany({ where: { id: { in: ids } }, select: { id: true, label: true, icon: true, color: true, group: true } })).map((row) => [row.id, row]),
  );
  const colors = await chosenColors(prisma, req.user.id, ids);
  const describe = (row) => {
    const category = categories.get(row.categoryId) ?? null;
    return { ...row, label: category?.label ?? null, icon: category?.icon ?? null, color: colors.get(row.categoryId) ?? category?.color ?? null, group: category?.group ?? null };
  };

  // The declared resources, the salary FIRST (P8-24, P8-11): « Salaire & emploi »
  // before any other group, then the largest. The figure of each is what the
  // person declared; the total of the month is `revenusPrevus` (PB-F002).
  const salaryFirst = (row) => (categories.get(row.categoryId)?.group === 'Salaire & emploi' ? 0 : 1);
  const revenusDeclares = [...declared]
    .sort((a, b) => salaryFirst(a) - salaryFirst(b) || b.value - a.value)
    .slice(0, 3)
    .map((row) => ({ id: row.id, label: row.label ?? categories.get(row.categoryId)?.label ?? null, value: row.value, frequency: row.frequency, currency: row.currency, salary: salaryFirst(row) === 0 }));

  // The budget of the moment, as cards (« Nos budgets »).
  let budgetCard = null;
  if (budget) {
    const view = buildBudgetView({ budget, ...(await loadBudgetData(prisma, req.user.id, budget)), now });
    budgetCard = {
      id: budget.id,
      label: budget.label,
      currency: budget.currency,
      accountId: budget.accountId ?? null,
      totalPrevu: view.totalPrevu,
      restant: view.ecart,
      budgetJournalier: view.budgetJournalier,
      // ACC-10: « prévu, réel, reste, % consommé, moyenne/jour » — the budget's own figures.
      totalReel: view.totalReel,
      moyenneJournaliere: view.moyenneJournaliere,
      // R13: what was spent that no envelope covers, said on the home page too.
      horsEnveloppe: view.horsEnveloppe,
      enveloppes: view.enveloppes.map((line) => ({ id: line.id, categoryId: line.categoryId, categoryGroup: line.categoryGroup, prevu: line.prevu, reel: line.reel, reste: line.ecart, taux: line.tauxConsommation, alerte: line.alerte.niveau })),
    };
    const lineIds = budgetCard.enveloppes.map((line) => line.categoryId).filter(Boolean);
    const lineLabels = new Map((await prisma.finCategory.findMany({ where: { id: { in: lineIds } }, select: { id: true, label: true } })).map((row) => [row.id, row.label]));
    budgetCard.enveloppes = budgetCard.enveloppes.map((line) => ({ ...line, label: line.categoryGroup ?? lineLabels.get(line.categoryId) ?? null }));
  }

  // Recette R9-10: « prévu / réel » of the spending. The plan of the month is
  // the budget when there is one (its envelopes are what the person planned to
  // spend); otherwise the payments marked as planned. One account chosen: the
  // budget covers every account, so only the planned payments apply.
  const budgetPlan = (!oneAccount || budget?.accountId === oneAccount) && budgetCard?.totalPrevu?.resultat !== null && budgetCard?.totalPrevu?.resultat !== undefined && budget.currency === synthesis.currency;
  const prevuReel = budgetPlan
    ? { prevu: budgetCard.totalPrevu.resultat, reel: synthesis.prevuReel.reel, source: 'budget' }
    : { ...synthesis.prevuReel, source: synthesis.prevuReel.prevu === null ? null : 'planned' };

  // At most three priority goals (tab 04): the highest priority first.
  const goals = goalRows
    .filter((goal) => goal.status !== 'fictional' && (!oneAccount || goal.accountId === oneAccount))
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))
    .slice(0, 3)
    .map((goal) => ({ id: goal.id, label: goal.label, view: buildGoalView(goal, { now }) }));

  // The next due dates, over the coming 30 days, from the calendar itself.
  const calendarData = await calendarAhead;
  const upcoming = collectEvents({ ...calendarData, from, to, currency, occurrencesOf: occurrencesWithOutcome })
    .filter((event) => !oneAccount || event.accountId === oneAccount)
    .slice(0, 5);

  // Recette R10-05: the regular income of the period not confirmed yet — what
  // is still expected (never added to « revenus », which is what arrived).
  const periodData = await periodAhead;
  // R31: an income that funds the next month (a salary of the 27th) is not
  // « encore attendu » for this one — it will count in the month it funds.
  const fundsNext = new Set((periodData.recurrences ?? []).filter((row) => row.fundsNextMonth).map((row) => row.id));
  const expected = collectEvents({ ...periodData, from: period.start, to: period.end, currency, occurrencesOf: occurrencesWithOutcome })
    .filter((event) => event.kind === 'recurrence' && event.inflow && !fundsNext.has(event.sourceId) && (!req.query.accountId || event.accountId === req.query.accountId));
  const revenusAttendus = { total: expected.reduce((sum, event) => sum + event.value, 0), count: expected.length };

  res.json({
    periode: { debut: period.start, fin: period.end },
    comptes: accounts,
    synthese: {
      currency: synthesis.currency,
      revenus: synthesis.revenus,
      revenuInitial: synthesis.revenuInitial,
      // R31: a salary received at the end of the month before, counted in this one.
      revenusAvance: synthesis.revenusAvance,
      // Audit 2026-12-03: the currencies counted apart (an account in euros).
      autresDevises: synthesis.autresDevises ?? [],
      depenses: synthesis.depenses,
      fluxNet: synthesis.fluxNet,
      fluxDetail: synthesis.fluxDetail,
      transferts: synthesis.transferts,
      // R32/R33: the activity alone (no transfer, no savings) — what the health index reads.
      revenusActivite: synthesis.revenusActivite,
      fluxActivite: synthesis.fluxActivite,
      soldeRestant,
      depassement,
      revenusPrevus: synthesis.revenusPrevus,
      revenusDeclares,
      revenusAttendus,
      prevuReel,
      tendance: synthesis.tendance,
      depensesParCategorie: synthesis.repartition.map(describe),
      revenusParCategorie: incomeBreakdown.map(describe),
    },
    budget: budgetCard,
    objectifs: goals,
    // The safety reserve, as a card of its own (R14): the months covered, the
    // target and what is still missing. R31: measured on ALL the liquid savings
    // (screen C12), not on the emergency-fund goal.
    reserve: {
      // 2026-12-05: the safety reserve in months of SALARY (a goal of its own).
      moisReserve: reserve.moisReserve,
      cibleMois: reserve.cibleMois,
      cibleMontant: reserve.cibleMontant,
      manque: reserve.manque,
      capital: reserve.capital,
      salaireMensuel: reserve.salaireMensuel,
      hasReserve: reserve.hasReserve,
      // 2026-12-05: the method the person chose (months of salary, or the savings ratio).
      methode: reserve.methode,
      objectifs: reserve.objectifs,
      currency: reserve.currency,
    },
    echeances: upcoming,
  });
}
