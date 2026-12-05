// What a budget period actually looks like (P6-05, screen C06): per envelope the
// planned amount, what was really spent, what is left, how fast it is going; and
// for the whole period the planned total, the resources, what is still free to
// allocate, and the daily budget.
//
// Pure: no database, no clock of its own (`now` is an argument). Every figure
// leaves through the engine's answer contract (P4-09) — a number that cannot say
// which formula produced it, from which inputs and when, is a number nobody can
// explain six months later. "Not computable" is always `null`, never 0.
//
// Nothing here recommends a distribution. The client is explicit: « aucune règle
// type 50/30/20 imposée ».

import { DEFAULT_ALERT_THRESHOLDS } from '../constants/finBudget.js';
import { computed } from './finance/contract.js';
import { isReal } from './finance/dataModel.js';
import { isSavingsMovement } from './finSynthesis.service.js';
import { buildProvisionView } from './finCalendarView.service.js';
import {
  envelopeProjection,
  envelopeUsageRate,
  monthlyAmount,
  netFlow,
  remainingBudget,
  totalExpenses,
  totalIncome,
} from './finance/formulas.js';

const DAY = 24 * 3600 * 1000;

// Whole days in [start, end], both ends included: a budget for the 1st to the
// 31st covers 31 days, not 30.
export const daysInPeriod = (start, end) => Math.max(1, Math.round((end.getTime() - start.getTime()) / DAY) + 1);

// How many days of the period have gone by, as of `now`. Clamped into the
// period: before it starts nothing has elapsed, after it ends everything has.
export function daysElapsed(start, end, now) {
  const total = daysInPeriod(start, end);
  if (now.getTime() < start.getTime()) return 0;
  if (now.getTime() > end.getTime()) return total;
  return Math.min(total, Math.round((now.getTime() - start.getTime()) / DAY) + 1);
}

export const daysRemaining = (start, end, now) => daysInPeriod(start, end) - daysElapsed(start, end, now);

/**
 * The period expressed in WHOLE calendar months, or `null`.
 *
 * Resources are normalised to the month (F001), so comparing them to a budget
 * needs to know how many months the budget covers. A period that is exactly one,
 * three or twelve calendar months gives an exact answer; anything else (a
 * fortnight, the 10th to the 10th) does not, and then the comparison is simply
 * not made instead of being approximated — a "monthly income" stretched over 45
 * days would be a made-up number.
 */
export function wholeCalendarMonths(start, end) {
  if (start.getUTCDate() !== 1) return null;
  const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + (end.getUTCMonth() - start.getUTCMonth()) + 1;
  if (months < 1) return null;
  // The end must be the last day of its own month.
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  return end.getUTCDate() === lastDay ? months : null;
}

// The alert level of one envelope, from the usage rate and the thresholds THIS
// budget declared. Thresholds are arguments, never a hidden coefficient, and
// they travel in the answer so a screen can show what it is comparing against.
//
// `exceeded` is the client's « dépassement ». It is reported, never refused:
// the money is already spent, and refusing the figure would only make it wrong.
export function alertLevel(rate, thresholds = DEFAULT_ALERT_THRESHOLDS) {
  if (rate === null) return 'none';
  if (rate > 1) return 'exceeded';
  const sorted = [...thresholds].sort((a, b) => b - a);
  for (const threshold of sorted) {
    if (rate >= threshold) return threshold >= 1 ? 'reached' : 'warning';
  }
  return 'none';
}

// Real, realised expenses of the period, per category. A planned movement has
// not happened (F009's own input is « dépenses réelles »), and a fictional one
// is never added to a real total — the phase rule.
/**
 * Which envelope each real expense goes to (tab 10B, « le plus spécifique »):
 * the envelope of its own sub-category, otherwise the envelope of its client
 * category group, otherwise none — spending outside every envelope, shown
 * apart. An expense is counted once, in one envelope at most (PB-F026).
 */
// An expense counts for an envelope only if it left the account that envelope is
// spent from (R13-01): its own, else the budget's, else — « tous » — any account
// counted in the total balance. `inTotal` is read from the movement's account
// (absent: counted, as before accounts could be kept apart).
const fromAccount = (row, accountId) => (accountId ? row.accountId === accountId : row.inTotal !== false);

export function assignToEnvelopes(movements, envelopes, scope = {}) {
  const budgetAccountId = scope.accountId ?? null;
  const byCategory = new Map(envelopes.filter((envelope) => envelope.categoryId).map((envelope) => [envelope.categoryId, envelope.id]));
  const byGroup = new Map(envelopes.filter((envelope) => envelope.categoryGroup).map((envelope) => [envelope.categoryGroup, envelope.id]));
  // An envelope on a main category covers its group (R12-04), unless the group
  // has an envelope of its own.
  for (const envelope of envelopes) {
    if (envelope.coversGroup && !byGroup.has(envelope.coversGroup)) byGroup.set(envelope.coversGroup, envelope.id);
  }
  // R16 (2026-11-17, client): « une même catégorie de dépenses est directement
  // liée à son enveloppe ». An expense on a category of a group in which the
  // budget has exactly ONE envelope (typically the main category « Alimentation »
  // against an envelope « Courses alimentaires ») goes to that envelope.
  const perGroup = new Map();
  for (const envelope of envelopes) {
    if (!envelope.inGroup) continue;
    perGroup.set(envelope.inGroup, [...(perGroup.get(envelope.inGroup) ?? []), envelope.id]);
  }
  const spent = new Map(envelopes.map((envelope) => [envelope.id, 0]));
  let outside = 0;
  let outsideCount = 0;
  // R14 (2026-11-15): spent in an envelope's category but from ANOTHER account
  // (typically « Espèces » when no account was chosen): not counted, but said,
  // so a gauge that does not move is explained.
  // R16: an envelope takes its category's spending from every account: nothing is left « on another account » any more.
  const otherAccount = 0;
  const otherAccountCount = 0;
  // R16: where each expense went — an envelope's id, 'outside' (no envelope) or
  // 'otherAccount' — so a movement can say which envelope it is counted in.
  const byMovement = new Map();
  for (const row of movements) {
    // `scope.planned`: the expenses still to come (R13-04, « engagé »), instead of the realised ones.
    if (scope.planned ? row.kind !== 'expense' || !row.planned || row.status === 'fictional' : row.kind !== 'expense' || row.planned || !isReal(row)) continue;
    const single = perGroup.get(row.category?.group ?? null);
    const target = byCategory.get(row.categoryId ?? null) ?? byGroup.get(row.category?.group ?? null) ?? (single?.length === 1 ? single[0] : null);
    if (target) {
      // R16 (2026-11-17, client): the category decides — an expense of the
      // envelope's category is deducted from it whatever account paid it
      // (R14 used to leave it out when it came from another account).
      spent.set(target, spent.get(target) + row.value);
      byMovement.set(row.id, target);
    } else if ((!row.category || row.category.family !== 'goal') && fromAccount(row, budgetAccountId)) {
      outside += row.value;
      outsideCount += 1;
      byMovement.set(row.id, 'outside');
    }
  }
  return { spent, byMovement, outside: outsideCount === 0 ? null : outside, otherAccount: otherAccountCount === 0 ? null : { montant: otherAccount, nombre: otherAccountCount } };
}

/**
 * The spending of a period day by day against the pace that would use the
 * budget evenly (G-04, « dépense cumulée contre le rythme prévu »): for each day
 * the real spending in the envelopes up to its end, and the planned total times
 * the share of the period gone. The real curve stops today (null after, never
 * zero); a period over 62 days is thinned to every seventh day. Empty without
 * envelopes: no plan, no pace.
 */
export function spendingCurve({ period, envelopes, movements, currency, now, accountId = null }) {
  const planned = envelopes.reduce((sum, envelope) => sum + envelope.value, 0);
  if (envelopes.length === 0 || planned <= 0) return [];
  const total = daysInPeriod(period.start, period.end);
  const elapsed = daysElapsed(period.start, period.end, now);
  const first = Date.UTC(period.start.getUTCFullYear(), period.start.getUTCMonth(), period.start.getUTCDate());
  const own = movements.filter((row) => row.currency === currency);
  const points = [];
  for (let day = 1; day <= total; day += 1) {
    if (total > 62 && day % 7 !== 0 && day !== total && day !== elapsed) continue;
    const dayEnd = first + day * DAY;
    const spent = day > elapsed ? null : [...assignToEnvelopes(own.filter((row) => row.occurredAt?.getTime() < dayEnd), envelopes, { accountId }).spent.values()].reduce((sum, value) => sum + value, 0);
    points.push({ jour: new Date(first + (day - 1) * DAY).toISOString().slice(0, 10), reel: spent, rythme: Math.round((planned * day) / total) });
  }
  return points;
}

export function consumedByCategory(movements) {
  const byCategory = new Map();
  for (const row of movements) {
    if (row.kind !== 'expense' || row.planned || !isReal(row)) continue;
    const key = row.categoryId ?? null;
    byCategory.set(key, (byCategory.get(key) ?? 0) + row.value);
  }
  return byCategory;
}

/**
 * One budget period, computed.
 *
 * `budget`    the row (period, currency, alert thresholds)
 * `envelopes` its envelopes (planned amount, kind, optional cap)
 * `movements` the movements dated inside the period
 * `incomes`   the recurring resources active over the period
 * `goals`     the real goals, for their planned monthly contribution — the
 *             « allocations hors budget explicitement planifiées » of PB-F009
 *             (the emergency fund is one of them)
 * `provisions` the active provisions: their monthly amount (F045) is the third
 *             allocation outside the budget (client's answer C2, 2026-10-28)
 */
export function buildBudgetView({ budget, envelopes = [], movements = [], incomes = [], goals = [], provisions = [], carry = null, startBalance = null, carryChoice = null, expectedIncome, shiftedIncome = null, otherBudgets = [], now = new Date() }) {
  const currency = budget.currency;
  const warnings = [];

  // A row in another currency is NOT converted and NOT counted: the engine
  // never converts without a dated rate. It is reported, so the figure on
  // screen is known to be partial rather than quietly wrong.
  const inCurrency = (rows) => rows.filter((row) => row.currency === currency);
  const skippedMovements = movements.length - inCurrency(movements).length;
  const skippedIncomes = incomes.length - inCurrency(incomes).length;
  if (skippedMovements > 0) {
    warnings.push(`${skippedMovements} mouvement(s) dans une autre devise ne sont pas comptés : convertir sans taux daté donnerait un chiffre faux.`);
  }
  if (skippedIncomes > 0) {
    warnings.push(`${skippedIncomes} ressource(s) dans une autre devise ne sont pas comptées : convertir sans taux daté donnerait un chiffre faux.`);
  }

  const period = { start: budget.periodStart, end: budget.periodEnd };
  const totalDays = daysInPeriod(period.start, period.end);
  const elapsed = daysElapsed(period.start, period.end, now);
  const remaining = daysRemaining(period.start, period.end, now);
  const months = wholeCalendarMonths(period.start, period.end);

  const budgetAccountId = budget.accountId ?? null;
  const assigned = assignToEnvelopes(inCurrency(movements), envelopes, { accountId: budgetAccountId });
  const thresholds = Array.isArray(budget.alertThresholds) ? budget.alertThresholds : DEFAULT_ALERT_THRESHOLDS;

  const baseInputs = {
    periode: { debut: period.start.toISOString(), fin: period.end.toISOString() },
    jours_periode: totalDays,
    jours_ecoules: elapsed,
    jours_restants: remaining,
    mois_periode: months,
    seuils_alerte: thresholds,
  };
  const answer = (id, result, extra = {}) => computed(id, result, { inputs: baseInputs, currency, warnings, now, ...extra });

  const lines = envelopes.map((envelope) => {
    const spent = assigned.spent.get(envelope.id) ?? 0;
    // « Ajustements de report » (PB-F008): what was left of the same envelope
    // last period, when this budget carries it over.
    // A carried OVERSPEND (negative, only when the person chose it — answer
    // C1) lowers the envelope, never below zero.
    const asked = carry?.amounts?.[envelope.categoryGroup ? `group:${envelope.categoryGroup}` : `category:${envelope.categoryId}`] ?? 0;
    const allocated = Math.max(0, envelope.value + asked);
    const carried = allocated - envelope.value;
    const rate = envelopeUsageRate(spent, allocated);
    const inputs = { ...baseInputs, enveloppe: envelope.id, prevu: envelope.value, report: carried, reel: spent, plafond: envelope.cap ?? null };
    return {
      id: envelope.id,
      categoryId: envelope.categoryId,
      categoryGroup: envelope.categoryGroup ?? null,
      accountId: envelope.accountId ?? null,
      report: carried,
      kind: envelope.kind,
      recurring: envelope.recurring,
      cap: envelope.cap ?? null,
      note: envelope.note ?? null,
      prevu: envelope.value,
      reel: spent,
      // PB-F008 — what is left of this envelope: allocated minus real
      // spending. Negative is the overspend (« peut être négatif »).
      ecart: computed('PB-F008', remainingBudget(allocated, spent), { inputs, currency, warnings, now }),
      // PB-F010 — consumption rate, a decimal shown × 100.
      tauxConsommation: computed('PB-F010', rate, { inputs, currency, warnings, now }),
      // F011 — where this envelope lands at the end of the period if it keeps
      // going at this pace. A PROJECTION, and the formula's own condition says
      // so; it is not a forecast of what the person will do.
      projection: computed('F011', envelopeProjection({ consumed: spent, daysElapsed: elapsed, daysInPeriod: totalDays }), {
        inputs,
        currency,
        warnings,
        now,
      }),
      alerte: { niveau: alertLevel(rate, thresholds), seuils: thresholds },
      // The optional « plafond ». `null` when none was set: "no ceiling" is not
      // "ceiling respected".
      plafondDepasse: envelope.cap === null || envelope.cap === undefined ? null : spent > envelope.cap,
    };
  });

  const plannedEntries = envelopes.map((envelope) => ({ amount: envelope.value, currency }));
  const carriedTotal = lines.reduce((sum, line) => sum + line.report, 0);
  // PB-F007 — what the period allocates in all. `null` over no envelope at
  // all: an empty budget has no total, it has nothing in it yet.
  const totalPrevu = envelopes.length === 0 ? null : totalExpenses(plannedEntries, { currency });

  // Real, realised movements of the period, savings excluded: PB-F004 and
  // PB-F005 leave transfers out of income and expenses (diagnostic n°2, C2).
  // R13-01: only what left the budget's account(s) — or an envelope's own account — is its spending.
  const envelopeAccounts = new Set(envelopes.map((envelope) => envelope.accountId).filter(Boolean));
  const counted = inCurrency(movements).filter(
    // R16: an expense deducted from an envelope is the budget's spending too, whatever its account.
    // R28: an income received for the next month is the next budget's.
    (row) => !row.planned && isReal(row) && !isSavingsMovement(row) && !(shiftedIncome?.exclus ?? []).includes(row.id) && (fromAccount(row, budgetAccountId) || envelopeAccounts.has(row.accountId) || (row.kind === 'expense' && assigned.byMovement.has(row.id) && assigned.byMovement.get(row.id) !== 'outside')),
  );
  const realExpenseRows = counted.filter((row) => row.kind === 'expense');
  const realIncomeRows = counted.filter((row) => row.kind === 'income');
  const asEntries = (rows) => rows.map((row) => ({ amount: row.value, currency }));
  const totalReel = realExpenseRows.length === 0 ? null : totalExpenses(asEntries(realExpenseRows), { currency });
  // R28: an income for this month received before it began (a salary of the
  // 27th of the month before). R31 (client, 2026-12-03: « le revenu ne s'affiche
  // pas ») — it is ALWAYS shown as received for this budget; when the budget
  // counts the starting balance, it is taken out of that balance, so the total
  // of the resources does not change and nothing is counted twice.
  const receivedBefore = shiftedIncome?.avant ?? 0;
  const advanceInBalance = budget.countBalance === false || startBalance === null ? 0 : receivedBefore;
  const startBalanceShown = startBalance === null ? null : startBalance - advanceInBalance;
  const realIncomeRaw = realIncomeRows.length === 0 ? null : totalIncome(asEntries(realIncomeRows), { currency });
  const realIncome = realIncomeRaw === null && receivedBefore === 0 ? null : (realIncomeRaw ?? 0) + receivedBefore;

  // What the envelopes have really consumed: the « dépenses réelles
  // éligibles » of PB-F008. Spending in a category no envelope covers is not
  // taken from any envelope; it is shown apart, in `horsEnveloppe`.
  const consumedByEnvelopes = lines.reduce((sum, line) => sum + line.reel, 0);

  // R13-04: what each envelope weighs — in the budget (its planned amount over the
  // total planned), in the spending (its real spending over the total spent) — and
  // how much of it is already COMMITTED: spent, plus the planned expenses still to
  // come in its category. Ratios, shown × 100; `null` when there is nothing to divide by.
  const upcoming = assignToEnvelopes(inCurrency(movements), envelopes, { accountId: budgetAccountId, planned: true }).spent;
  for (const line of lines) {
    const toCome = upcoming.get(line.id) ?? 0;
    line.partDuBudget = totalPrevu ? line.prevu / totalPrevu : null;
    line.partDesDepenses = consumedByEnvelopes > 0 ? line.reel / consumedByEnvelopes : null;
    line.aVenir = toCome;
    line.engage = line.reel + toCome;
    const allocated = line.prevu + line.report;
    line.tauxEngage = allocated > 0 ? (line.reel + toCome) / allocated : null;
  }

  // The resources EXPECTED over the period, the « revenus prévus » of
  // PB-F009. Normalised to the month first (F001: a yearly grant is a twelfth
  // of itself), then multiplied by the whole calendar months the period
  // covers. When the period is not a whole number of months the comparison is
  // NOT made: stretching a monthly income over 45 days would be invented.
  const resourceEntries = [];
  for (const income of inCurrency(incomes)) {
    const amount = monthlyAmount(income.value, income.frequency);
    if (amount === null) {
      warnings.push(`Ressource « ${income.label} » : fréquence inutilisable, elle n'est pas comptée.`);
      continue;
    }
    resourceEntries.push({ amount, currency });
  }
  const monthlyResources = resourceEntries.length === 0 ? null : totalIncome(resourceEntries, { currency });
  const periodResources = monthlyResources === null || months === null ? null : monthlyResources * months;
  if (monthlyResources !== null && months === null) {
    warnings.push(
      "La période n'est pas un nombre entier de mois : les ressources mensuelles ne lui sont pas rapportées, donc aucun reste à affecter n'est calculé.",
    );
  }

  // R13-03 — the money already on the budget's account(s) when the period begins
  // counts as a resource too (« revenu en nature »), next to the declared incomes,
  // unless the person switched that off. It is a fact (the accounts' balance), so it is
  // added only to a period whose declared incomes could be added — a period that is
  // not a whole number of months compares nothing, as before.
  // R33: the balance left is shown APART from the income of the month (« le budget se fait sur la base du
  // revenu mensuel en premier, distinct du solde restant »). Negative, it is deducted only when the person
  // chose to settle it with this income (the default), not when they chose to leave it visible or hide it.
  const negativeKept = startBalanceShown !== null && startBalanceShown < 0 && (carryChoice === 'visible' || carryChoice === 'hide');
  const balanceResource = budget.countBalance !== false && startBalanceShown !== null && !negativeKept ? startBalanceShown : null;
  // R17-01 — the income of the period is what has been RECEIVED plus what is
  // still EXPECTED (declared, not received yet), as on the Accueil. Before, it
  // was the declared incomes only: an income received without being declared
  // changed nothing, and the budget looked frozen (client, 2026-11-18). Given
  // when the caller knows what is expected (`expectedIncome`, loadBudgetData);
  // otherwise the declared incomes, as before.
  const liveIncome = expectedIncome === undefined || expectedIncome === null ? undefined : realIncome === null && expectedIncome === 0 ? null : (realIncome ?? 0) + expectedIncome;
  const incomeOfPeriod = liveIncome === undefined ? periodResources : liveIncome;
  const totalResources = incomeOfPeriod === null ? (months !== null && balanceResource !== null ? balanceResource : null) : incomeOfPeriod + (balanceResource ?? 0);

  // « Budget supérieur au revenu : autorisé mais signalé » — the client's own
  // rule. Signalled, never refused: somebody who knows they will dip into their
  // savings this month is not making a mistake.
  const overCommitted = totalResources !== null && totalPrevu !== null && totalPrevu > totalResources;
  if (overCommitted) {
    warnings.push('Le budget prévu dépasse les ressources de la période. C’est autorisé : il est seulement signalé.');
  }

  // PB-F009 — allocated outside the budget, over the same whole months (the
  // client's answer C2, 2026-10-28): the planned monthly contributions to the
  // real goals, the emergency fund included, and the monthly provisions (F045,
  // as of the start of the period). Debt instalments are not taken again: they
  // are already in the budgets.
  const contributions = goals.filter(
    (goal) => goal.currency === currency && Number.isInteger(goal.monthlyContribution) && goal.monthlyContribution > 0,
  );
  const provisionMonthly = inCurrency(provisions)
    .map((provision) => buildProvisionView(provision, { now: budget.periodStart }).provisionMensuelle.resultat)
    .filter((amount) => Number.isInteger(amount) && amount > 0);
  const goalsOutside = contributions.reduce((sum, goal) => sum + goal.monthlyContribution, 0);
  const provisionsOutside = provisionMonthly.reduce((sum, amount) => sum + amount, 0);
  const plannedOutside = months === null ? null : (goalsOutside + provisionsOutside) * months;
  // R28: and what the other budgets of the same account already allocate.
  const otherAllocated = otherBudgets.reduce((sum, row) => sum + row.montant, 0);
  const resteAAffecter = totalResources === null || plannedOutside === null ? null : totalResources - (totalPrevu ?? 0) - plannedOutside - otherAllocated;
  // R17-01 — the client's rule, the same on every screen: « le flux, ce sont les
  // ressources moins les dépenses ». Resources = the balance at the start (when
  // counted) + the income of the period (received + still expected).
  const budgetFlow = liveIncome === undefined ? netFlow(realIncome, totalReel) : totalResources === null ? null : totalResources - (totalReel ?? 0);

  // PB-F008 summed over the envelopes, then PB-F013: what is left per
  // remaining day, never below zero; an overspend is reported apart instead
  // of producing a negative daily budget. The previous version (F012) took
  // the fixed envelopes still to pay away a SECOND time from a remainder that
  // already contained them (diagnostic n°2, C5).
  const restant = totalPrevu === null ? null : remainingBudget(totalPrevu + carriedTotal, consumedByEnvelopes);
  const dailyAvailable = restant === null || remaining <= 0 ? null : Math.floor(Math.max(0, restant) / remaining);
  const overspend = restant === null ? null : Math.max(0, -restant);

  // Spending of the period that no envelope covers. Shown apart, never forced
  // into an envelope: the person decides whether it belongs in one.
  // PB-F011 / PB-F012 — the real spending per elapsed day, and where the
  // period lands at that pace (indicative); PB-F022 — real minus planned.
  const dailyAverage = totalReel === null ? null : Math.round(totalReel / Math.max(1, elapsed));
  const projected = dailyAverage === null ? null : dailyAverage * totalDays;
  const plannedVsReal = totalPrevu === null || totalReel === null ? null : totalReel - totalPrevu;

  return {
    currency,
    periode: { debut: period.start, fin: period.end, jours: totalDays, joursEcoules: elapsed, joursRestants: remaining, mois: months },
    enveloppes: lines,
    courbe: spendingCurve({ period, envelopes, movements, currency, now, accountId: budgetAccountId }),
    totalPrevu: answer('PB-F007', totalPrevu),
    totalReel: answer('PB-F005', totalReel),
    // PB-F006 — income really received minus expenses really paid over the
    // period. It used to be EXPECTED resources minus real expenses, which is
    // neither the client's net flow nor a remaining budget (diagnostic n°2, C1).
    fluxNet: answer('PB-F006', budgetFlow, { inputs: { ...baseInputs, ressources_totales: totalResources, depenses_reelles: totalReel } }),
    // R17-01: what the resources are made of, to show the sum on the page.
    revenusRecus: answer('PB-F004', realIncome),
    revenusAttendus: answer('F001', liveIncome === undefined ? null : expectedIncome),
    // The expected resources of the period (F001 × whole months): the base of
    // PB-F009, shown as « prévu », never as received.
    ressources: answer('F001', incomeOfPeriod),
    // R13-03: the balance the accounts held at the start, and all the resources (incomes + balance).
    soldeDebutChoix: startBalanceShown !== null && startBalanceShown < 0 ? (carryChoice ?? 'settle') : null,
    soldeDebut: answer('PB-F002', startBalanceShown, advanceInBalance > 0 ? { inputs: { ...baseInputs, solde_comptes: startBalance, revenu_recu_avant_periode: advanceInBalance } } : {}),
    // R31: the incomes for this period received before it began, by name and date.
    revenusRecusAvant: receivedBefore > 0 ? { total: receivedBefore, liste: shiftedIncome?.avantListe ?? [] } : null,
    // R28: the other budgets of the account, and the incomes counted for the next month.
    autresBudgets: { total: otherAllocated, liste: otherBudgets },
    revenusMoisSuivant: shiftedIncome?.liste ?? [],
    ressourcesTotales: answer('F001', totalResources, { inputs: { ...baseInputs, revenus_prevus: incomeOfPeriod, solde_debut: balanceResource } }),
    // PB-F009 — still free to allocate, the « Non affecté » of screens JA03 /
    // JA04, which must always remain possible. Planning, not a bank balance;
    // negative means more is planned than expected: the signalled case above.
    resteAAffecter: answer('PB-F009', resteAAffecter, {
      inputs: {
        ...baseInputs,
        revenus_prevus: incomeOfPeriod,
        solde_debut_compte: balanceResource,
        budgets_alloues: totalPrevu,
        allocations_hors_budget: plannedOutside,
        autres_budgets: otherAllocated,
        contributions_objectifs: months === null ? null : goalsOutside * months,
        provisions: months === null ? null : provisionsOutside * months,
        objectifs_contribuant: contributions.length,
        provisions_actives: provisionMonthly.length,
      },
    }),
    ecart: answer('PB-F008', restant),
    budgetJournalier: answer('PB-F013', dailyAvailable, { inputs: { ...baseInputs, budget_restant: restant } }),
    // « Afficher dépassement séparément » (PB-F013): by how much the envelopes
    // are overspent, 0 when they are not, null without a budget.
    depassement: overspend,
    // Collected for the home screen (P6-06): the envelopes that crossed one of
    // their thresholds, worst first.
    alertes: lines
      .filter((line) => line.alerte.niveau !== 'none')
      .sort((a, b) => (b.tauxConsommation.resultat ?? 0) - (a.tauxConsommation.resultat ?? 0))
      .map((line) => ({ enveloppe: line.id, categoryId: line.categoryId, niveau: line.alerte.niveau, taux: line.tauxConsommation.resultat })),
    horsEnveloppe: answer('PB-F005', assigned.outside),
    // R14: spending in the envelopes' categories from an account this budget is not spent from.
    autreCompte: assigned.otherAccount,
    moyenneJournaliere: answer('PB-F011', dailyAverage),
    projectionFinPeriode: answer('PB-F012', projected),
    ecartPrevuReel: answer('PB-F022', plannedVsReal),
    report: carry ? { depuisBudget: carry.fromBudget, total: carriedTotal } : null,
    depassementRessources: overCommitted,
    avertissements: warnings,
  };
}
