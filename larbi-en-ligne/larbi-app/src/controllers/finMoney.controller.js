import { saveCarryChoice } from '../services/finCarry.service.js';
import { prisma } from '../config/prisma.js';
import { CLEARING_STATES, EXPORT_COLUMNS, PAYMENT_METHODS, TRANSACTION_KINDS, TRANSACTION_SORTS } from '../constants/finMoney.js';
import { PAYMENT_METHODS_REFERENCE } from '../constants/finAccounts.js';
import { clearingView, createTag, deleteTag, listTags, setClearing, updateTag } from '../services/finMovement.service.js';
import { FREQUENCIES } from '../constants/finance.js';
import { listChanges } from '../services/finChange.service.js';
import {
  INCOME_ENTITY,
  TRANSACTION_ENTITY,
  allTransactionsFor,
  createIncome,
  createTransaction,
  deleteIncome,
  deleteTransaction,
  findDuplicates,
  getTransaction,
  listIncomes,
  listTransactions,
  setIncomeArchived,
  updateIncome,
  updateTransaction,
} from '../services/finMoney.service.js';
import { findRecurrenceMatches } from '../services/finOccurrence.service.js';
import { describeFormula } from '../services/finance/describe.js';
import { monthlyAmount } from '../services/finance/formulas.js';
import { buildSynthesis, currentMonth, loadSynthesisData, monthlyMoneyHistory, stepMoneyHistory } from '../services/finSynthesis.service.js';
import { sendStoredMedia } from '../services/mediaResponse.js';
import { discardTemp, ingestUpload, removeStored } from '../services/storage.service.js';
import { HttpError } from '../utils/httpError.js';
import { archiveRecurrences, attachRecurrence, deleteRecurrences, syncRecurrence } from '../services/finIncomeLink.service.js';
import { occurrencesWithOutcome } from '../services/finOccurrence.service.js';

// "Mon argent" (P6-04). Session required everywhere, and every read and write
// is scoped to the caller's own rows: there is no administration side to
// somebody's money.

export function getMoneyReferences(req, res) {
  res.json({
    kinds: TRANSACTION_KINDS,
    paymentMethods: PAYMENT_METHODS,
    // The client's own labels, icons and colours (PM-01 to PM-10, P8-07).
    paymentMethodReference: PAYMENT_METHODS_REFERENCE,
    clearingStates: CLEARING_STATES,
    frequencies: FREQUENCIES,
    sorts: TRANSACTION_SORTS,
    exportColumns: EXPORT_COLUMNS,
    // The formulas the synthesis answers with, in the client's own wording, so
    // the "Pourquoi ?" panel explains them without a second source of truth.
    formulas: ['F002', 'F003', 'F004'].map(describeFormula),
  });
}

// ---- resources -------------------------------------------------------------

export async function getIncomes(req, res) {
  const incomes = await listIncomes(prisma, req.user.id, { includeArchived: req.query.includeArchived === 'true' });
  // Recette R10-05: each income with the recurrence that brings it in.
  const recurrences = await prisma.finRecurrence.findMany({
    where: { userId: req.user.id, deletedAt: null, incomeId: { in: incomes.map((income) => income.id) } },
    select: { id: true, incomeId: true, accountId: true, nextDate: true, creationMode: true, frequency: true, weekendRule: true, endDate: true, fundsNextMonth: true },
  });
  // The NEXT payment still to come: one already confirmed (or said missed) is
  // past, whatever the recurrence's first date says.
  const outcomes = await prisma.finOccurrence.findMany({ where: { recurrenceId: { in: recurrences.map((row) => row.id) } }, select: { recurrenceId: true, dueDate: true, outcome: true, postponedTo: true, transactionId: true } });
  const horizon = new Date(Date.now() + 400 * 24 * 3600 * 1000);
  const nextOf = (row) => occurrencesWithOutcome(row, outcomes, row.nextDate, horizon).find((occurrence) => !['confirmed', 'missed', 'included'].includes(occurrence.outcome))?.date ?? null;
  const byIncome = new Map(recurrences.map((row) => [row.incomeId, { accountId: row.accountId, creationMode: row.creationMode, nextDate: nextOf(row), fundsNextMonth: row.fundsNextMonth }]));
  // The monthly equivalent (F001) is the engine's; the screen draws the share of each source from it.
  res.json({
    incomes: incomes.map((income) => ({ ...income, monthlyValue: monthlyAmount(income.value, income.frequency), versement: byIncome.get(income.id) ?? null })),
  });
}

export async function postIncome(req, res) {
  const { accountId, nextDate, received, autoCredit, fundsNextMonth, ...body } = req.body;
  const income = await createIncome(prisma, req.user.id, body);
  // Recette R10-05: a declared income always comes with its recurrence.
  const recurrence = await attachRecurrence(prisma, req.user.id, income, { accountId: accountId ?? null, nextDate: nextDate ?? null, received: received ?? false, creationMode: autoCredit ? 'auto_real' : 'confirm', fundsNextMonth });
  res.status(201).json({ income, recurrence });
}

export async function patchIncome(req, res) {
  const { accountId, nextDate, autoCredit, fundsNextMonth, ...body } = req.body;
  const income = Object.keys(body).some((key) => key !== 'reason') ? await updateIncome(prisma, req.user.id, req.params.id, body) : await ownIncomeRow(req.user.id, req.params.id);
  await syncRecurrence(prisma, req.user.id, income, { accountId, nextDate, fundsNextMonth, creationMode: autoCredit === undefined ? undefined : autoCredit ? 'auto_real' : 'confirm' });
  res.json({ income });
}

async function ownIncomeRow(userId, id) {
  const row = await prisma.finIncome.findFirst({ where: { id, userId, deletedAt: null } });
  if (!row) throw new HttpError(404, 'Resource not found');
  return row;
}

export async function putIncomeArchived(req, res) {
  const { archived, reason } = req.body;
  const income = await setIncomeArchived(prisma, req.user.id, req.params.id, archived, { reason });
  await archiveRecurrences(prisma, req.user.id, req.params.id, archived);
  res.json({ income });
}

export async function removeIncome(req, res) {
  const result = await deleteIncome(prisma, req.user.id, req.params.id, { reason: req.body?.reason });
  await deleteRecurrences(prisma, req.user.id, req.params.id);
  res.json(result);
}

// ---- transactions ----------------------------------------------------------

export async function getTransactions(req, res) {
  res.json(await listTransactions(prisma, req.user.id, req.query));
}

export async function postTransaction(req, res) {
  const { transaction, duplicates } = await createTransaction(prisma, req.user.id, req.body);
  // The suspected duplicate travels with the created row: the client asks for
  // it to be SIGNALLED. Blocking would refuse two identical real movements.
  res.status(201).json({ transaction, duplicates });
}

// « Doublon suspect demandé en confirmation » (P8-07): checked BEFORE the
// movement is written, so the person decides; nothing is ever removed for them.
export async function postDuplicateCheck(req, res) {
  const duplicates = await findDuplicates(prisma, req.user.id, { ...req.body, categoryId: req.body.categoryId ?? null });
  // R13-06: and the declared payments this could be — asked in the same breath.
  const recurrenceMatches = req.body.kind === 'income' || req.body.kind === 'expense' ? await findRecurrenceMatches(prisma, req.user.id, { ...req.body, categoryId: req.body.categoryId ?? null }) : [];
  res.json({ duplicates, recurrenceMatches });
}

export async function putClearing(req, res) {
  res.json(await setClearing(prisma, req.user.id, req.params.id, req.body.clearing));
}

export async function getClearing(req, res) {
  res.json(await clearingView(prisma, req.user.id, { from: req.query.from ?? null, to: req.query.to ?? null }));
}

export async function getTags(req, res) {
  res.json({ tags: await listTags(prisma, req.user.id) });
}

export async function postTag(req, res) {
  res.status(201).json({ tag: await createTag(prisma, req.user.id, req.body) });
}

export async function patchTag(req, res) {
  res.json({ tag: await updateTag(prisma, req.user.id, req.params.id, req.body) });
}

export async function removeTag(req, res) {
  res.json(await deleteTag(prisma, req.user.id, req.params.id, { reason: req.body?.reason }));
}

export async function patchTransaction(req, res) {
  res.json({ transaction: await updateTransaction(prisma, req.user.id, req.params.id, req.body) });
}

export async function removeTransaction(req, res) {
  res.json(await deleteTransaction(prisma, req.user.id, req.params.id, { reason: req.body?.reason }));
}

// One movement, for its own screen (TRX-03, P8-25). Someone else's is a 404,
// like every other verb on it.
export async function getOneTransaction(req, res) {
  const { userId, ...transaction } = await getTransaction(prisma, req.user.id, req.params.id);
  res.json({ transaction });
}

export async function getTransactionHistory(req, res) {
  // Ownership first: the trail of a row that is not the caller's is a 404, like
  // every other verb on it.
  await getTransaction(prisma, req.user.id, req.params.id);
  const changes = await listChanges(prisma, { userId: req.user.id, entity: TRANSACTION_ENTITY, entityId: req.params.id });
  res.json({ changes });
}

export async function getIncomeHistory(req, res) {
  const income = await prisma.finIncome.findFirst({ where: { id: req.params.id, userId: req.user.id }, select: { id: true } });
  if (!income) throw new HttpError(404, 'Resource not found');
  const changes = await listChanges(prisma, { userId: req.user.id, entity: INCOME_ENTITY, entityId: req.params.id });
  res.json({ changes });
}

// ---- export ----------------------------------------------------------------

// One CSV cell. Quoted always, and a value that starts like a formula is
// prefixed with a quote: a spreadsheet would otherwise EXECUTE `=...` from a
// note somebody typed. The person's own data must not become a payload.
function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function exportTransactions(req, res) {
  const rows = await allTransactionsFor(prisma, req.user.id, req.query);
  const lines = [EXPORT_COLUMNS.map(csvCell).join(',')];
  for (const row of rows) {
    lines.push(
      [
        row.occurredAt.toISOString().slice(0, 10),
        row.kind,
        // Centimes, as stored: an export that rounded would not add up to the
        // totals shown on screen.
        row.value,
        row.currency,
        row.category?.label ?? '',
        row.subcategory ?? '',
        row.paymentMethod ?? '',
        row.status,
        row.source,
        row.shared ? 'oui' : 'non',
        row.planned ? 'oui' : 'non',
        row.note ?? '',
      ]
        .map(csvCell)
        .join(','),
    );
  }
  // A BOM so Excel reads the accents; CRLF, which is what the CSV convention
  // asks for.
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="mon-argent.csv"');
  res.set('Cache-Control', 'private, no-store');
  res.send(`﻿${lines.join('\r\n')}\r\n`);
}

// ---- receipts --------------------------------------------------------------
// Private storage (P2-06), never a public URL: a receipt is served only to the
// account that owns the transaction, and only through this route.

export async function postReceipt(req, res) {
  let transaction;
  try {
    transaction = await getTransaction(prisma, req.user.id, req.params.id);
  } catch (err) {
    // The temporary upload is dropped before anything else: a refused request
    // must not leave a file behind.
    await discardTemp(req.file);
    throw err;
  }

  const stored = await ingestUpload(req.file, ['image', 'document']);
  // A replaced receipt: its row and its file both go, but only AFTER the new
  // one is in place — a failed replacement must not leave the movement without
  // the receipt it had.
  const previous = await prisma.media.findUnique({ where: { finTransactionId: transaction.id }, select: { id: true, storageKey: true } });
  const media = await prisma.$transaction(async (tx) => {
    // The old row goes first: `finTransactionId` is unique, so two receipts
    // cannot point at the same movement even for an instant.
    if (previous) await tx.media.delete({ where: { id: previous.id } });
    return tx.media.create({ data: { ...stored, uploadedById: req.user.id, finTransactionId: transaction.id } });
  });
  if (previous) await removeStored([previous.storageKey]);
  res.status(201).json({ receipt: { id: media.id, originalName: media.originalName, kind: media.kind, sizeBytes: media.sizeBytes } });
}

export async function getReceipt(req, res) {
  const transaction = await prisma.finTransaction.findFirst({
    where: { id: req.params.id, userId: req.user.id, deletedAt: null },
    select: { receipt: { select: { storageKey: true, mimeType: true, originalName: true, kind: true } } },
  });
  if (!transaction?.receipt) throw new HttpError(404, 'No receipt');
  sendStoredMedia(res, transaction.receipt);
  return undefined;
}

export async function removeReceipt(req, res) {
  const transaction = await getTransaction(prisma, req.user.id, req.params.id);
  const media = await prisma.media.findUnique({ where: { finTransactionId: transaction.id }, select: { id: true, storageKey: true } });
  if (!media) throw new HttpError(404, 'No receipt');
  await prisma.media.delete({ where: { id: media.id } });
  await removeStored([media.storageKey]);
  res.json({ id: req.params.id });
}

// ---- synthesis -------------------------------------------------------------

export async function getSynthesis(req, res) {
  const period = req.query.from ? { start: req.query.from, end: req.query.to } : currentMonth();
  const { incomes, movements, previous, openings, advances } = await loadSynthesisData(prisma, req.user.id, period, { accountId: req.query.accountId ?? null });

  const synthesis = buildSynthesis({ incomes, movements, previous, openings, advances, fallbackCurrency: req.user.finCurrency, period });

  // The breakdown carries category ids; the labels are joined here so the
  // interface never has to guess what a category is called.
  const ids = synthesis.repartition.map((row) => row.categoryId).filter(Boolean);
  const labels = new Map(
    (await prisma.finCategory.findMany({ where: { id: { in: ids } }, select: { id: true, label: true } })).map((row) => [row.id, row.label]),
  );
  synthesis.repartition = synthesis.repartition.map((row) => ({ ...row, label: row.transfer ? 'Transferts' : row.categoryId ? (labels.get(row.categoryId) ?? null) : null }));

  res.json({ periode: { debut: period.start, fin: period.end }, synthese: synthesis });
}

// Revenus vs dépenses, one point per month (P6-23). Capped at 12: a longer
// window would be a different screen (a yearly report), not the curve the
// client asked for on "Mon argent". `pas` (G-05): by day or by week instead.
export async function getMoneySynthesisHistory(req, res) {
  const step = req.query.pas ?? 'mois';
  const currency = req.user.finCurrency;
  const points =
    step === 'mois'
      ? await monthlyMoneyHistory(prisma, req.user.id, { months: req.query.months ?? 6, currency, accountId: req.query.accountId ?? null, until: req.query.fin ?? null })
      : await stepMoneyHistory(prisma, req.user.id, { step, currency, accountId: req.query.accountId ?? null });
  res.json({ currency, pas: step, points });
}

// R33 (2026-12-05): what to do with a negative balance left from the period before — settle it with the
// income of the period, leave it visible, or hide it. Kept per period and scope.
export async function putCarryChoice(req, res) {
  await saveCarryChoice(prisma, req.user.id, { key: req.body.cle, choice: req.body.choix });
  res.json({ cle: req.body.cle, choix: req.body.choix });
}
