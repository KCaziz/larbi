// The "Mon argent" synthesis (P6-04, screen C05): resources, expenses, net
// flow, breakdown, trend, planned versus real.
//
// Every figure leaves through the engine's answer contract (P4-09): a number in
// a response that cannot say which formula produced it, from which inputs, in
// which version and when, is a number nobody can explain six months later. So
// nothing here returns a bare total, and "not computable" is always `null`,
// never 0.

import { computed } from './finance/contract.js';
import { monthlyAmount, netFlow, savingsRate, totalExpenses, totalIncome } from './finance/formulas.js';
import { isFictional, isReal } from './finance/dataModel.js';
import { markedSavingsInPeriod } from './finSavings.service.js';
import { isLiability } from '../constants/finAccounts.js';

/**
 * Recette R16 (2026-11-17), the client's rule repeated since the 6th pass:
 * « tous les calculs se font via le solde initial du compte, puis on rajoute
 * les revenus et on recalcule ». The money an account holds when it is
 * created is its « revenu initial »: an income of the period of its opening
 * date — counted in revenus, the net flow, the savings rate — so a new account
 * is never « solde 150 000, revenus non calculé ». Later incomes add to it in
 * their own period. A salary declared « déjà dans le solde de départ » has
 * already been taken out of the opening balance (R12-03): never twice.
 * Only real asset accounts counted in the total (or THE account chosen); a
 * negative opening balance (an overdraft) is a negative revenu initial.
 */
export async function openingIncomes(prisma, userId, { from, to, accountId = null, currency = null } = {}) {
  const rows = await prisma.finAccount.findMany({
    where: {
      userId,
      deletedAt: null,
      status: { not: 'fictional' },
      // R16 (2026-11-17, client): a negative starting balance is a negative revenu initial.
      openingBalance: { not: 0 },
      ...(from || to ? { openingDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
      ...(accountId ? { id: accountId } : { includeInTotal: true, archivedAt: null }),
      ...(currency ? { currency } : {}),
    },
    select: { id: true, label: true, type: true, openingBalance: true, openingDate: true, currency: true },
  });
  return rows.filter((row) => !isLiability(row.type)).map((row) => ({ accountId: row.id, label: row.label, value: row.openingBalance, currency: row.currency, openingDate: row.openingDate }));
}

// First and last instant of a month, and of the month before it (the trend).
const monthRange = (reference) => {
  const start = new Date(Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth(), 1));
  const end = new Date(Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth() + 1, 1) - 1);
  return { start, end };
};

export function previousMonth(reference) {
  return monthRange(new Date(Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth() - 1, 1)));
}

export const currentMonth = (reference = new Date()) => monthRange(reference);

// The currency the figures are expressed in. One account may hold rows in
// several currencies; the synthesis then refuses to total rather than convert
// without a dated rate, and says so instead of showing a wrong number.
function resolveCurrency(rows, fallback) {
  const currencies = [...new Set(rows.map((row) => row.currency))];
  if (currencies.length === 0) return { currency: fallback, mixed: false };
  if (currencies.length === 1) return { currency: currencies[0], mixed: false };
  return { currency: fallback, mixed: true };
}

// Resources active over a period, normalised to the month (F001): a yearly
// grant is a twelfth of itself per month, never its whole amount.
function monthlyResources(incomes, { currency }) {
  const entries = [];
  const warnings = [];
  for (const income of incomes) {
    const amount = monthlyAmount(income.value, income.frequency);
    if (amount === null) {
      // The client's own error case for screen ET01. Reported, not guessed.
      warnings.push(`Ressource « ${income.label} » : fréquence inutilisable, elle n'est pas comptée.`);
      continue;
    }
    entries.push({ amount, currency: income.currency });
  }
  // Resources were declared but NONE of them could be normalised: the total is
  // not zero, it is unknown. Returning 0 here would show « vous n'avez aucune
  // ressource » to someone who declared one with a frequency we cannot use.
  if (entries.length === 0) return { total: null, warnings };
  return { total: totalIncome(entries, { currency }), warnings };
}

// Money set aside for a goal, or taken back out of it (family `goal`, see
// finSavings.service.js). It moves between the person's own pockets: PB-F004
// and PB-F005 exclude transfers from income and expenses, so it is neither
// (diagnostic n°2, C2). It is still counted where it belongs — F007, the
// reserve, the goals — through finSavings.service.js.
export const isSavingsMovement = (row) => row.category?.family === 'goal';

const asEntries = (rows) => rows.map((row) => ({ amount: row.value, currency: row.currency }));

// A total over NO row is not zero: we cannot tell "spent nothing" from
// "recorded nothing", and the client's rule is « non calculé plutôt que 0 ».
// So an empty set answers null, and the formula's own condition explains it.
const totalOrNull = (rows, total, { currency }) => (rows.length === 0 ? null : total(asEntries(rows), { currency }));

/**
 * The synthesis of one period for one account.
 *
 * `incomes`   recurring resources (normalised to the month)
 * `movements` the dated movements of the period
 * `previous`  the movements of the month before, for the trend
 *
 * Real and fictional are computed side by side and NEVER added: the client's
 * rule, and the reason the fictional block is a separate object carrying its
 * own badge rather than a line in the same total.
 */
// R33: the transfer legs that cross the scope of `rows` — one side only in it. Both sides in it (two
// accounts of the total) move nothing out of the scope: left out, never counted twice. Shared by every
// screen that counts income and spending (« il faut une synchronisation »).
export function crossingTransfers(rows) {
  const legs = rows.filter((row) => row.kind === 'transfer_in' || row.kind === 'transfer_out');
  const count = new Map();
  for (const row of legs) if (row.transferId) count.set(row.transferId, (count.get(row.transferId) ?? 0) + 1);
  return legs.filter((row) => !row.transferId || count.get(row.transferId) < 2);
}

export function buildSynthesis({ incomes = [], movements = [], previous = [], openings = [], advances = null, fallbackCurrency = 'DZD', period, now = new Date() }) {
  // Audit 2026-12-03: one account in euros made EVERY figure of the total
  // « non calculé ». Now, as the total balance does (one total per currency):
  // the figures are those of the person's currency, the other currencies are
  // counted apart — never converted, never added — and said so.
  const present = [...new Set([...incomes, ...movements, ...openings].map((row) => row.currency))];
  const otherCurrencies = present.length > 1 ? present.filter((code) => code !== fallbackCurrency) : [];
  if (otherCurrencies.length > 0) {
    const keep = (row) => row.currency === fallbackCurrency;
    [incomes, movements, previous, openings] = [incomes.filter(keep), movements.filter(keep), previous.filter(keep), openings.filter(keep)];
  }
  const resolved = resolveCurrency([...incomes, ...movements, ...openings], fallbackCurrency);
  const currency = resolved.currency;
  const warnings = [];
  if (otherCurrencies.length > 0) {
    warnings.push(`Les mouvements en ${otherCurrencies.join(', ')} ne sont pas additionnés à ceux en ${fallbackCurrency} (aucune conversion) : choisissez leur compte pour les voir.`);
  }

  const realMovements = movements.filter(isReal);
  const fictionalMovements = movements.filter(isFictional);
  const unreadable = movements.length - realMovements.length - fictionalMovements.length;
  if (unreadable > 0) {
    warnings.push(`${unreadable} mouvement(s) au statut illisible ne sont comptés ni en réel ni en fictif.`);
  }

  // Planned expenses are declared, not realised: F004's own condition is
  // "dépenses réalisées de la période", so the net flow uses realised rows and
  // the planned ones are reported beside it (the client's "prévu / réel").
  const realised = realMovements.filter((row) => !row.planned);
  const planned = movements.filter((row) => row.planned);

  // Income and expenses are what REALLY happened (PB-F004, PB-F005), savings
  // movements excluded.
  const counted = realised.filter((row) => !isSavingsMovement(row));
  const realExpenses = counted.filter((row) => row.kind === 'expense');
  const realIncome = counted.filter((row) => row.kind === 'income');
  // R33 (client, 2026-12-05): « le compte débité, c'est un moins : ça doit figurer dans les flux et dans
  // les dépenses ; le compte crédité, c'est un plus : ça doit s'afficher sur le revenu, mais comme un
  // transfert » — and « éviter les doublons ». A transfer whose two sides are both in the scope (two
  // accounts of the total) moves nothing out of it: it is neither. One side only in the scope (one
  // account chosen, or an account kept apart from the total) is a spending or an income « Transfert ».
  const external = crossingTransfers(realised);
  const transfersIn = external.filter((row) => row.kind === 'transfer_in');
  const transfersOut = external.filter((row) => row.kind === 'transfer_out');
  // Declared resources are split like movements: a lycéen's fictional pocket
  // money is never part of the real « prévu », which also feeds the debt ratio.
  const resourcesOf = (rows) => (resolved.mixed || rows.length === 0 ? { total: null, warnings: [] } : monthlyResources(rows, { currency }));
  const fictionalIncomes = incomes.filter(isFictional);
  const resources = resourcesOf(incomes.filter(isReal));
  // The activity alone (no transfer): what the health index, the savings rate and the debt ratio read.
  const activityExpenses = resolved.mixed ? null : totalOrNull(realExpenses, totalExpenses, { currency });
  const expenses = resolved.mixed ? null : totalOrNull([...realExpenses, ...transfersOut], totalExpenses, { currency });

  // Diagnostic n°2, C1: this used to ADD the declared resources to the income
  // actually received. A salary declared once and recorded on arrival counted
  // twice; a salary declared but never received counted as received. The
  // client's rule is « Σ transactions type=Revenu et statut=Réalisé »: a
  // declared resource is what is EXPECTED, shown beside as `revenusPrevus`,
  // never added to the real.
  // R16: the « revenu initial » of the accounts opened in the period is income too.
  const activityIncome = resolved.mixed ? null : totalOrNull([...realIncome, ...openings], totalIncome, { currency });
  const income = resolved.mixed ? null : totalOrNull([...realIncome, ...openings, ...transfersIn], totalIncome, { currency });
  const initial = resolved.mixed || openings.length === 0 ? null : totalIncome(asEntries(openings), { currency });

  const inputs = {
    periode: period ? { debut: period.start.toISOString(), fin: period.end.toISOString() } : null,
    revenu_initial: initial,
    ressources_recurrentes: incomes.length,
    mouvements_reels: realised.length,
    mouvements_planifies: planned.length,
    mouvements_fictifs: fictionalMovements.length,
  };
  const allWarnings = [...warnings, ...resources.warnings];
  const answer = (id, result, extra = {}) => computed(id, result, { inputs, currency, warnings: allWarnings, now, ...extra });

  // R32 (client, 2026-12-05): « le flux doit traduire toutes les opérations qui entrent et sortent du
  // compte » — the net flow now counts, beside income and spending, the transfers (in and out of the
  // scope: two accounts of the total cancel out, an account kept apart does not) and the money set
  // aside for a goal or taken back. Income and spending themselves stay without them (PB-F004, PB-F005).
  const sumOf = (rows) => rows.reduce((sum, row) => sum + row.value, 0);
  // R33: only the transfers that cross the scope — two accounts of the total cancel out, never shown twice.
  const virementsEntrants = sumOf(transfersIn);
  const virementsSortants = sumOf(transfersOut);
  const epargneReprise = sumOf(realised.filter((row) => row.kind === 'income' && isSavingsMovement(row)));
  const epargneMise = sumOf(realised.filter((row) => row.kind === 'expense' && isSavingsMovement(row)));
  const otherMoves = external.length > 0 || realised.some((row) => isSavingsMovement(row));
  const mouvementsHorsActivite = virementsEntrants - virementsSortants + epargneReprise - epargneMise;
  const activityFlow = activityIncome === null && activityExpenses === null ? null : netFlow(activityIncome ?? 0, activityExpenses ?? 0);
  // Income and spending now carry the transfers that cross the scope: the flux adds the savings only.
  const flow = resolved.mixed ? null : income === null && expenses === null && !otherMoves ? null : netFlow((income ?? 0) + epargneReprise, (expenses ?? 0) + epargneMise);

  const previousRows = previous.filter((row) => isReal(row) && !row.planned && row.kind === 'expense' && !isSavingsMovement(row));
  const previousExpenses = resolved.mixed ? null : totalOrNull(previousRows, totalExpenses, { currency });

  return {
    currency,
    mixedCurrencies: resolved.mixed,
    // PB-F004, PB-F005, PB-F006 — the client's final rules for the three
    // figures of the synthesis (they supersede F002 to F004, P8-01 point 1).
    revenus: answer('PB-F004', income),
    // R16: the part of `revenus` that is the opening balance of the accounts
    // opened in the period (null when none was), and which accounts.
    revenuInitial: initial === null ? null : { montant: initial, comptes: openings.map((row) => ({ id: row.accountId, label: row.label, montant: row.value })) },
    depenses: answer('PB-F005', expenses),
    // Recette R10-12: encaissements − décaissements. With only one side known, the
    // other is zero (spending and no income yet is a negative flow, not unknown).
    // R32: everything that came in and went out of the scope (see above).
    fluxNet: answer('PB-F006', flow, { inputs: { ...inputs, virements_entrants: virementsEntrants, virements_sortants: virementsSortants, epargne_mise: epargneMise, epargne_reprise: epargneReprise } }),
    // What makes it, to say on screen; and the flow of the activity alone (income − spending), which the
    // health index reads — setting money aside must not lower a health score.
    fluxDetail: resolved.mixed ? null : { revenus: income ?? 0, depenses: expenses ?? 0, virementsEntrants, virementsSortants, epargneMise, epargneReprise, horsActivite: mouvementsHorsActivite },
    fluxActivite: answer('PB-F006', activityFlow),
    // R33: income and spending WITHOUT the transfers — the base of the health index, the savings rate,
    // the debt ratio (a transfer between one's own accounts is neither earned nor spent).
    revenusActivite: answer('PB-F004', activityIncome),
    depensesActivite: answer('PB-F005', activityExpenses),
    // R33: the transfers counted in income and spending, said apart (« comme un transfert »).
    transferts: { recus: virementsEntrants, emis: virementsSortants },
    // What the declared recurring resources add up to over a month (F001).
    // EXPECTED, not received: shown as « prévu », never added to `revenus`.
    revenusPrevus: answer('F001', resources.total),
    // The breakdown and the trend are descriptive, not formulas of the client's
    // catalogue: they are shown as plain data, without pretending to be a
    // computed indicator with a version.
    // R33: the transfers sent out of the scope, one slice of their own (« comme un transfert »).
    repartition: resolved.mixed ? [] : [...breakdown(realExpenses), ...(virementsSortants > 0 ? [{ categoryId: null, total: virementsSortants, transfer: true }] : [])],
    tendance: {
      moisPrecedent: previousExpenses,
      // The difference, not a percentage: a percentage of a month with no
      // expense would divide by zero, and "+infinity %" explains nothing.
      variation: previousExpenses === null || expenses === null ? null : expenses - previousExpenses,
    },
    prevuReel: {
      prevu: resolved.mixed ? null : totalOrNull(planned.filter((row) => row.kind === 'expense' && !isSavingsMovement(row)), totalExpenses, { currency }),
      reel: expenses,
    },
    // The fictional side, apart and badged. `null` when there is nothing
    // fictional at all: an empty simulation block would suggest one exists.
    simulation:
      fictionalMovements.length === 0 && fictionalIncomes.length === 0
        ? null
        : {
            badge: 'SIMULATION',
            depenses: resolved.mixed ? null : totalOrNull(fictionalMovements.filter((row) => row.kind === 'expense'), totalExpenses, { currency }),
            revenus: resolved.mixed ? null : totalOrNull(fictionalMovements.filter((row) => row.kind === 'income'), totalIncome, { currency }),
            revenusPrevus: resourcesOf(fictionalIncomes).total,
          },
    // R31: a transfer has no category by nature — it is never « à catégoriser »
    // (the Accueil sent the person to an empty list of expenses).
    autresDevises: otherCurrencies,
    nonCategorisees: counted.filter((row) => row.categoryId === null && (row.kind === 'income' || row.kind === 'expense')).length,
    // R31: the incomes counted in this period although received before it, and
    // the ones received in it that fund the next month — to explain the figures.
    revenusAvance: advances && (advances.into.length > 0 || advances.outOf.length > 0) ? { recusAvant: advances.into, pourLaSuite: advances.outOf } : null,
  };
}

/**
 * Everything one period's synthesis needs, from the database.
 *
 * Extracted so the "Mon argent" screen (P6-04) and the "Aujourd'hui" home
 * screen (P6-06) read the same rows with the same filters. Two callers each
 * writing their own query is how two screens end up disagreeing about the same
 * month.
 */
// R9-06: an account kept apart (includeInTotal false) is not part of the global
// figures; with accountId, only that account is read, and the declared
// resources (not tied to an account) are left out.
// ---- incomes that fund the next month (R28, R31) ------------------------------

const firstOfNextMonth = (date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));

/**
 * R31 (client, 2026-12-03): « le solde a augmenté tandis que rien n'a été porté
 * ni sur le revenu ni sur le flux » — a salary of the 27th marked « finance le
 * mois suivant » (R28) was the next month's resource in the budget, but the
 * Accueil, the Synthèse and the report still counted it in the month it fell.
 * The same rule everywhere now: such an income counts in the month it FUNDS,
 * from its first day. Received after that day (late), it simply counts when it
 * arrived.
 *
 * For the period [from, to]: `into` the received incomes that fund it but fell
 * before it; `outOf` the ones that fell in it but fund a month after it.
 */
export async function incomeShifts(prisma, userId, { from, to, accountId = null }) {
  const none = { into: [], outOf: [] };
  const recurrences = await prisma.finRecurrence.findMany({
    where: { userId, deletedAt: null, kind: 'income', fundsNextMonth: true },
    select: { id: true, label: true },
  });
  if (recurrences.length === 0) return none;
  const label = new Map(recurrences.map((row) => [row.id, row.label]));
  const occurrences = await prisma.finOccurrence.findMany({
    where: {
      userId,
      recurrenceId: { in: [...label.keys()] },
      outcome: 'confirmed',
      transactionId: { not: null },
      dueDate: { gte: new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() - 2, 1)), lte: to },
    },
    select: { recurrenceId: true, dueDate: true, transactionId: true },
  });
  if (occurrences.length === 0) return none;
  const scope = accountId ? { accountId } : { OR: [{ accountId: null }, { account: { includeInTotal: true, archivedAt: null } }] };
  const txs = await prisma.finTransaction.findMany({
    where: { userId, deletedAt: null, kind: 'income', planned: false, ...scope, id: { in: occurrences.map((row) => row.transactionId) } },
    select: { id: true, value: true, currency: true, occurredAt: true },
  });
  const txById = new Map(txs.map((tx) => [tx.id, tx]));
  const into = [];
  const outOf = [];
  for (const occurrence of occurrences) {
    const tx = txById.get(occurrence.transactionId);
    if (!tx) continue;
    const funds = firstOfNextMonth(occurrence.dueDate);
    if (tx.occurredAt >= funds) continue;
    const row = { id: tx.id, libelle: label.get(occurrence.recurrenceId) ?? null, montant: tx.value, currency: tx.currency, recuLe: tx.occurredAt, compteA: funds };
    if (funds >= from && funds <= to && tx.occurredAt < from) into.push(row);
    else if (tx.occurredAt >= from && tx.occurredAt <= to && funds > to) outOf.push(row);
  }
  return { into, outOf };
}

export async function loadSynthesisData(prisma, userId, period, { accountId = null } = {}) {
  const before = previousMonth(period.start);
  const scope = accountId ? { accountId } : { OR: [{ accountId: null }, { account: { includeInTotal: true, archivedAt: null } }] };
  const shifts = await incomeShifts(prisma, userId, { from: period.start, to: period.end, accountId });
  const leaving = new Set(shifts.outOf.map((row) => row.id));
  const [incomes, inPeriod, arriving, previous, openings] = await Promise.all([
    // Resources active during the period: one that ended before it started, or
    // starts after it ended, is not part of it.
    accountId ? [] : prisma.finIncome.findMany({
      where: {
        userId,
        deletedAt: null,
        archivedAt: null,
        startDate: { lte: period.end },
        OR: [{ endDate: null }, { endDate: { gte: period.start } }],
      },
      select: { id: true, label: true, value: true, currency: true, frequency: true, status: true, categoryId: true, category: { select: { key: true, family: true } } },
    }),
    prisma.finTransaction.findMany({
      where: { userId, deletedAt: null, ...scope, occurredAt: { gte: period.start, lte: period.end } },
      select: { id: true, kind: true, value: true, currency: true, categoryId: true, planned: true, status: true, transferId: true, accountId: true, category: { select: { family: true, group: true, essential: true } } },
    }),
    shifts.into.length === 0
      ? []
      : prisma.finTransaction.findMany({
          where: { userId, deletedAt: null, id: { in: shifts.into.map((row) => row.id) } },
          select: { id: true, kind: true, value: true, currency: true, categoryId: true, planned: true, status: true, transferId: true, accountId: true, category: { select: { family: true, group: true, essential: true } } },
        }),
    prisma.finTransaction.findMany({
      where: { userId, deletedAt: null, ...scope, occurredAt: { gte: before.start, lte: before.end } },
      select: { kind: true, value: true, currency: true, planned: true, status: true, transferId: true, category: { select: { family: true, group: true, essential: true } } },
    }),
    openingIncomes(prisma, userId, { from: period.start, to: period.end, accountId }),
  ]);
  const movements = [...inPeriod.filter((row) => !leaving.has(row.id)), ...arriving];
  return { incomes, movements, previous, openings, advances: shifts };
}

// Expenses per category, biggest first. Returns the category id; the caller
// joins the labels it already has, so this stays a pure function.
export function breakdown(rows) {
  const byCategory = new Map();
  for (const row of rows) {
    const key = row.categoryId ?? null;
    byCategory.set(key, (byCategory.get(key) ?? 0) + row.value);
  }
  return [...byCategory.entries()]
    .map(([categoryId, total]) => ({ categoryId, total }))
    .sort((a, b) => b.total - a.total);
}

// ---- history (P6-23) --------------------------------------------------------

/**
 * Revenus vs dépenses, one point per month, for the last `months` calendar
 * months (this one included) — read the same way as "Mon argent"'s own
 * figures (`loadSynthesisData` + `buildSynthesis`), never a parallel count
 * that could drift from the screen that already shows the current month.
 *
 * A month resolved in another currency than the account's own is reported as
 * `null` for both figures rather than converted or silently summed with the
 * rest — the same rule `buildSynthesis` itself applies within one month.
 */
// Recette R19 (2026-11-22, « les graphes ne bougent pas »): `until`
// (`YYYY-MM`) ends the window on the month the Synthèse shows, so choosing
// another month moves the curves with the figures; the current month otherwise.
export async function monthlyMoneyHistory(prisma, userId, { months = 6, currency, accountId = null, until = null } = {}) {
  const now = until ? new Date(`${until}-01T00:00:00Z`) : new Date();
  const periods = Array.from({ length: months }, (_, index) => {
    const monthsAgo = months - 1 - index;
    return currentMonth(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, 1)));
  });
  return historyOf(prisma, userId, periods, currency, (period) => period.start.toISOString().slice(0, 7), accountId);
}

/**
 * The same figures by day or by week (G-05 « jour, semaine ou mois », G-03 the
 * net flow): the last `count` days, or the last `count` weeks — a week starting
 * on Sunday, the first working day in Algeria (the weekend is Friday-Saturday).
 * Each point is named by its first day (`YYYY-MM-DD`).
 */
export const HISTORY_STEPS = { jour: 31, semaine: 12 };
export async function stepMoneyHistory(prisma, userId, { step, count = HISTORY_STEPS[step], currency, accountId = null } = {}) {
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const DAY = 86_400_000;
  const length = step === 'semaine' ? 7 : 1;
  // The first day of the current step: today, or the Sunday of this week.
  const current = step === 'semaine' ? today - new Date(today).getUTCDay() * DAY : today;
  const periods = Array.from({ length: count }, (_, index) => {
    const start = current - (count - 1 - index) * length * DAY;
    return { start: new Date(start), end: new Date(start + length * DAY - 1) };
  });
  return historyOf(prisma, userId, periods, currency, (period) => period.start.toISOString().slice(0, 10), accountId);
}

// R17-05: `accountId` — the history of one account, as the Accueil and the
// Synthèse show it when an account is chosen; without it, the total.
async function historyOf(prisma, userId, periods, currency, name, accountId = null) {
  // Audit 2026-12-03: one account's curve is in that account's currency (an
  // account in euros drew an empty curve in dinars).
  if (accountId) currency = (await prisma.finAccount.findFirst({ where: { id: accountId, userId }, select: { currency: true } }))?.currency ?? currency;
  const points = await Promise.all(
    periods.map(async (period) => {
      const { incomes, movements, openings, advances } = await loadSynthesisData(prisma, userId, period, { accountId });
      const synthesis = buildSynthesis({ incomes, movements, openings, advances, previous: [], fallbackCurrency: currency, period });
      const inCurrency = !synthesis.mixedCurrencies && synthesis.currency === currency;
      // F008 — the net savings of the month over its income, as on the
      // Accueil: nothing set aside on record is « not computed », never 0 %.
      const saved = inCurrency ? await markedSavingsInPeriod(prisma, userId, currency, { from: period.start, to: period.end }) : null;
      return {
        month: name(period),
        inCurrency,
        revenus: inCurrency ? synthesis.revenus.resultat : null,
        depenses: inCurrency ? synthesis.depenses.resultat : null,
        // G-03: the net flow of the month, as the engine computed it.
        fluxNet: inCurrency ? synthesis.fluxNet?.resultat ?? null : null,
        tauxEpargne: saved === null ? null : savingsRate(saved.net, (synthesis.revenusActivite ?? synthesis.revenus).resultat),
        // R31 (« flux net passe de 100 850 à 0 sans aucune justification »): what
        // each point is made of — the revenu initial and the incomes received
        // before the month for it, the number of movements recorded.
        detail: inCurrency
          ? {
              revenuInitial: synthesis.revenuInitial?.montant ?? 0,
              recusAvant: (advances?.into ?? []).map((row) => ({ libelle: row.libelle, montant: row.montant, recuLe: row.recuLe })),
              mouvements: movements.filter((row) => isReal(row) && !row.planned && (row.kind === 'income' || row.kind === 'expense')).length,
              // R32: the transfers and savings counted in the flux (in − out).
              horsActivite: synthesis.fluxDetail?.horsActivite ?? 0,
            }
          : null,
      };
    }),
  );
  // Recette R19 (2026-11-22): once the person has started recording, a month
  // with no income (or no spending) received NOTHING — 0, a point on the
  // curve — not « not computed », which broke the line into lone dots and
  // made the charts look still. Before the first recorded month, and for a
  // month in another currency, it stays a gap.
  const first = points.findIndex((point) => point.revenus !== null || point.depenses !== null);
  return points.map(({ inCurrency, ...point }, index) => {
    if (first === -1 || index < first || !inCurrency) return point;
    const revenus = point.revenus ?? 0;
    const depenses = point.depenses ?? 0;
    return { ...point, revenus, depenses, fluxNet: point.fluxNet ?? revenus - depenses };
  });
}

// The net monthly income a DEBT RATIO is divided by (PB-F020). A ratio of
// effort is structural: it asks what share of a normal month the instalments
// take, so the declared recurring resources are the right base — this month's
// receipts, before the salary has arrived, would make the same debt look
// unbearable on the 5th and harmless on the 30th. Without any declared
// resource, the income actually received is the only base there is.
export const debtRatioIncome = (synthesis) => synthesis.revenusPrevus?.resultat ?? (synthesis.revenusActivite ?? synthesis.revenus)?.resultat ?? null;
