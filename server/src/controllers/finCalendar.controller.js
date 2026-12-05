import { prisma } from '../config/prisma.js';
import { accountsWithBalances } from '../services/finAccount.service.js';
import { occurrencesWithOutcome, recordOccurrence, settleAutomatic } from '../services/finOccurrence.service.js';
import {
  CALENDAR_EVENT_KINDS,
  CALENDAR_MAX_DAYS,
  CALENDAR_VIEWS,
  DEFAULT_REMINDER_DAYS,
  DEFAULT_TENSION_FLOOR,
  DETECTION_DEFAULTS,
  DETECTION_WINDOW_DAYS,
} from '../constants/finCalendar.js';
import { FREQUENCIES } from '../constants/finance.js';
import { listChanges } from '../services/finChange.service.js';
import {
  PROVISION_ENTITY,
  RECURRENCE_ENTITY,
  confirmCandidate,
  copyPlanFromPreviousMonth,
  createProvision,
  createRecurrence,
  deleteProvision,
  deleteRecurrence,
  detectCandidates,
  listProvisions,
  listRecurrences,
  loadCalendarData,
  markPlannedPaid,
  setRecurrenceArchived,
  updateProvision,
  updateRecurrence,
} from '../services/finCalendar.service.js';
import { buildCalendar, buildProvisionView, collectEvents, recurringCost } from '../services/finCalendarView.service.js';
import { crossingTransfers, incomeShifts, openingIncomes } from '../services/finSynthesis.service.js';
import { describeFormula } from '../services/finance/describe.js';
import { HttpError } from '../utils/httpError.js';
import { ensureIncomeOf, linkedRecurrences } from '../services/finIncomeLink.service.js';
import { deleteIncome, setIncomeArchived, updateIncome } from '../services/finMoney.service.js';

// Financial calendar and recurring expenses (P6-07), screens C23 / SA03 / SA04
// / ET04 / FA04. Session required everywhere, and every read and write is
// scoped to the caller's own rows.

// The month `date` falls in, both ends included. The default period of the
// calendar, like the synthesis of P6-04.
const monthRange = (date = new Date()) => ({
  from: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)),
  to: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) - 1),
});

// The week `date` falls in, Monday to Sunday (the client's « mois / semaine »).
function weekRange(date = new Date()) {
  const day = date.getUTCDay();
  // getUTCDay is 0 on Sunday: Monday is the start of the week here, so Sunday
  // belongs to the week that began six days earlier.
  const back = day === 0 ? 6 : day - 1;
  const from = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - back));
  return { from, to: new Date(from.getTime() + 7 * 24 * 3600 * 1000 - 1) };
}

export function getCalendarReferences(req, res) {
  res.json({
    eventKinds: CALENDAR_EVENT_KINDS,
    views: CALENDAR_VIEWS,
    frequencies: FREQUENCIES,
    defaultReminderDays: DEFAULT_REMINDER_DAYS,
    defaultTensionFloor: DEFAULT_TENSION_FLOOR,
    maxDays: CALENDAR_MAX_DAYS,
    detection: { defaults: DETECTION_DEFAULTS, windowDays: DETECTION_WINDOW_DAYS },
    // The formulas this screen answers with, in the client's own wording.
    formulas: ['F002', 'F003', 'F045', 'F049', 'ALG-04'].map(describeFormula),
  });
}

// ---- the calendar ----------------------------------------------------------

export async function getCalendar(req, res) {
  const currency = req.query.currency ?? req.user.finCurrency;
  const range = req.query.from
    ? { from: req.query.from, to: req.query.to }
    : req.query.vue === 'week'
      ? weekRange()
      : monthRange();

  // « Créer automatiquement comme réalisé »: the due occurrences become real
  // before the calendar is read, so it shows them as done (P8-11).
  await settleAutomatic(prisma, req.user.id);
  // 2026-12-05 (client: « revenu réel de la période non calculé »): the calendar
  // follows the account chosen on the other screens (R17-05). On the total, what
  // is PLANNED on an account kept apart from it is left out too — the « prévu »
  // counted the salary of an account whose « réel » it did not read.
  const { accounts, totals } = await accountsWithBalances(prisma, req.user.id);
  const chosen = req.query.accountId ? accounts.find((account) => account.id === req.query.accountId) ?? null : null;
  if (req.query.accountId && !chosen) throw new HttpError(404, 'Account not found');
  const apart = new Set(accounts.filter((account) => account.archivedAt || !account.includeInTotal).map((account) => account.id));
  const inScope = (row) => (chosen ? row.accountId === chosen.id : !row.accountId || !apart.has(row.accountId));
  const loaded = await loadCalendarData(prisma, req.user.id, { ...range, accountId: chosen?.id ?? null });
  const data = { ...loaded, recurrences: loaded.recurrences.filter(inScope), planned: loaded.planned.filter(inScope) };
  const events = collectEvents({ ...data, from: range.from, to: range.to, currency, occurrencesOf: occurrencesWithOutcome });
  // C23 (in red) and diagnostic n°2, C7: the projected cash starts from the
  // balance of the accounts (PB-F002), never from a figure typed by hand.
  const openingBalance = chosen ? (chosen.solde.resultat ?? null) : (totals.find((total) => total.currency === currency)?.soldeTotal.resultat ?? null);
  const calendar = buildCalendar({
    events,
    from: range.from,
    to: range.to,
    currency,
    openingBalance,
    tensionFloor: req.query.seuilTension ?? DEFAULT_TENSION_FLOOR,
    // Audit 2026-12-03: the real income and spending of the period read as on the
    // Accueil — savings are not spending (RM-31), a salary of the 27th counts in
    // the month it funds (RM-22).
    realised: await realisedAsOnTheAccueil(data.realised, range, req.user.id, chosen?.id ?? null),
    recurrences: data.recurrences,
    outcomes: data.outcomes,
  });

  // The events carry category ids; the labels are joined here so the interface
  // never has to guess what a category is called.
  const ids = [...new Set(events.map((event) => event.categoryId).filter(Boolean))];
  const labels = new Map(
    (await prisma.finCategory.findMany({ where: { id: { in: ids } }, select: { id: true, label: true } })).map((row) => [row.id, row.label]),
  );
  calendar.jours = calendar.jours.map((day) => ({
    ...day,
    evenements: day.evenements.map((event) => ({ ...event, categoryLabel: event.categoryId ? (labels.get(event.categoryId) ?? null) : null })),
  }));

  res.json({ calendrier: calendar });
}

// ---- recurrences -----------------------------------------------------------

export async function postOccurrence(req, res) {
  res.status(201).json({ occurrence: await recordOccurrence(prisma, req.user.id, req.body) });
}

export async function getRecurrences(req, res) {
  const recurrences = await listRecurrences(prisma, req.user.id, { includeArchived: req.query.includeArchived === 'true' });
  res.json({ recurrences });
}

// R29 (2026-12-03): an income followed here is a declared income too — one
// thing, whichever side it is entered or corrected from (finIncomeLink.service.js).
export async function postRecurrence(req, res) {
  const recurrence = await createRecurrence(prisma, req.user.id, req.body);
  res.status(201).json({ recurrence: await ensureIncomeOf(prisma, req.user.id, recurrence) });
}

const INCOME_FIELDS = ['label', 'value', 'frequency', 'endDate'];
async function linkedIncome(userId, id) {
  const row = await prisma.finRecurrence.findFirst({ where: { id, userId, deletedAt: null }, select: { incomeId: true } });
  if (!row?.incomeId) return null;
  return prisma.finIncome.findFirst({ where: { id: row.incomeId, userId, deletedAt: null }, select: { id: true, archivedAt: true } });
}

export async function patchRecurrence(req, res) {
  const recurrence = await updateRecurrence(prisma, req.user.id, req.params.id, req.body);
  const income = await linkedIncome(req.user.id, req.params.id);
  const fields = Object.fromEntries(INCOME_FIELDS.filter((key) => req.body[key] !== undefined).map((key) => [key, req.body[key]]));
  if (income && Object.keys(fields).length > 0) await updateIncome(prisma, req.user.id, income.id, { ...fields, reason: req.body.reason ?? undefined });
  res.json({ recurrence });
}

export async function putRecurrenceArchived(req, res) {
  const { archived, reason } = req.body;
  const income = await linkedIncome(req.user.id, req.params.id);
  const recurrence = await setRecurrenceArchived(prisma, req.user.id, req.params.id, archived, { reason });
  if (income && Boolean(income.archivedAt) !== archived) await setIncomeArchived(prisma, req.user.id, income.id, archived, { reason });
  res.json({ recurrence });
}

export async function removeRecurrence(req, res) {
  // Note for whoever reads the interface text: this stops TRACKING a
  // subscription. It cancels nothing — the client forbids any automatic
  // termination, and FINCLUDIA never contacts a provider.
  const income = await linkedIncome(req.user.id, req.params.id);
  const result = await deleteRecurrence(prisma, req.user.id, req.params.id, { reason: req.body?.reason });
  // R29: no longer followed, no longer declared (unless another recurrence still brings it in).
  if (income && (await linkedRecurrences(prisma, req.user.id, income.id)).length === 0) await deleteIncome(prisma, req.user.id, income.id, { reason: req.body?.reason });
  res.json(result);
}

export async function getRecurrenceHistory(req, res) {
  const row = await prisma.finRecurrence.findFirst({ where: { id: req.params.id, userId: req.user.id }, select: { id: true } });
  if (!row) throw new HttpError(404, 'Recurrence not found');
  const changes = await listChanges(prisma, { userId: req.user.id, entity: RECURRENCE_ENTITY, entityId: req.params.id });
  res.json({ changes });
}

// What the confirmed recurrences cost, per month and per year (the client's
// « coût mensuel / annuel des abonnements »).
export async function getSubscriptionCost(req, res) {
  const currency = req.query.currency ?? req.user.finCurrency;
  const recurrences = await listRecurrences(prisma, req.user.id);
  res.json({ abonnements: recurringCost(recurrences, { currency }) });
}

// ---- detection (ALG-04) ----------------------------------------------------

export async function getDetection(req, res) {
  const { currency, ...options } = req.query;
  const candidates = await detectCandidates(prisma, req.user.id, {
    currency: currency ?? req.user.finCurrency,
    options,
  });
  res.json({
    // CANDIDATES. The client requires « proposée puis confirmée »: this route
    // writes nothing, and every line says `confirmed: false`.
    candidats: candidates,
    fenetreJours: DETECTION_WINDOW_DAYS,
    algorithme: describeFormula('ALG-04'),
  });
}

export async function postRecurrenceConfirmed(req, res) {
  const recurrence = await confirmCandidate(prisma, req.user.id, req.body);
  res.status(201).json({ recurrence: { ...recurrence, ...(await ensureIncomeOf(prisma, req.user.id, recurrence)) } });
}

// ---- provisions ------------------------------------------------------------

export async function getProvisions(req, res) {
  const provisions = await listProvisions(prisma, req.user.id, { includeArchived: req.query.includeArchived === 'true' });
  res.json({
    // Each one computed (F045): what is left to set aside, per month.
    provisions: provisions.map((provision) => buildProvisionView(provision)),
  });
}

export async function postProvision(req, res) {
  res.status(201).json({ provision: await createProvision(prisma, req.user.id, req.body) });
}

export async function patchProvision(req, res) {
  res.json({ provision: await updateProvision(prisma, req.user.id, req.params.id, req.body) });
}

export async function removeProvision(req, res) {
  res.json(await deleteProvision(prisma, req.user.id, req.params.id, { reason: req.body?.reason }));
}

export async function getProvisionHistory(req, res) {
  const row = await prisma.finProvision.findFirst({ where: { id: req.params.id, userId: req.user.id }, select: { id: true } });
  if (!row) throw new HttpError(404, 'Provision not found');
  const changes = await listChanges(prisma, { userId: req.user.id, entity: PROVISION_ENTITY, entityId: req.params.id });
  res.json({ changes });
}

// ---- planned movements -----------------------------------------------------

export async function postMarkPaid(req, res) {
  const { occurredAt, value, reason } = req.body ?? {};
  res.json({ transaction: await markPlannedPaid(prisma, req.user.id, req.params.id, { occurredAt, value, reason }) });
}

export async function postCopyPlan(req, res) {
  const result = await copyPlanFromPreviousMonth(prisma, req.user.id, {
    month: req.body.month,
    currency: req.body.currency ?? req.user.finCurrency,
  });
  res.status(201).json(result);
}

async function realisedAsOnTheAccueil(rows, { from, to }, userId, accountId = null) {
  const shifts = await incomeShifts(prisma, userId, { from, to, accountId });
  const leaving = new Set(shifts.outOf.map((row) => row.id));
  const arriving = shifts.into.map((row) => ({ id: row.id, kind: 'income', value: row.montant, currency: row.currency, planned: false, status: 'real' }));
  // R16: the opening balance of an account opened in the period is its « revenu initial ».
  const openings = (await openingIncomes(prisma, userId, { from, to, accountId })).map((row) => ({ id: `opening-${row.accountId}`, kind: 'income', value: row.value, currency: row.currency, planned: false, status: 'real' }));
  // R33: a transfer that crosses the scope is an income or a spending « Transfert », as on the Accueil.
  const transfers = crossingTransfers(rows.filter((row) => !row.planned && row.status === 'real')).map((row) => ({ ...row, kind: row.kind === 'transfer_in' ? 'income' : 'expense' }));
  return [...rows.filter((row) => !leaving.has(row.id) && row.category?.family !== 'goal' && row.kind !== 'transfer_in' && row.kind !== 'transfer_out'), ...transfers, ...arriving, ...openings];
}
