// Accounts and transfers (P8-03, ARC-04): « les comptes sont la source de
// vérité des soldes ». A balance is never stored — it is PB-F001, computed
// from the opening balance and the realised movements, so it cannot drift from
// them. A transfer is two linked movements written in ONE database
// transaction, and it is neither income nor spending (PB-F004, PB-F005).
import { randomUUID } from 'node:crypto';
import { ACCOUNT_TYPES, CASH_ACCOUNT_TYPE, accountType, isLiability } from '../constants/finAccounts.js';
import { isSubscriber } from './subscription.service.js';
import { TRANSFER_KINDS } from '../constants/finMoney.js';
import { HttpError } from '../utils/httpError.js';
import { computed } from './finance/contract.js';
import { recordChange, recordCorrection } from './finChange.service.js';
import { OFFICIAL_CURRENCY } from '../constants/finCurrencies.js';
import { counterValue, latestRates } from './finExchange.service.js';
import { incomeShifts } from './finSynthesis.service.js';

export const ACCOUNT_ENTITY = 'account';
export const TRANSFER_ENTITY = 'transfer';

const ACCOUNT_SELECT = {
  id: true,
  label: true,
  type: true,
  // 'computed' for the « Espèces » account opened on its own (recette R9-19).
  source: true,
  currency: true,
  openingBalance: true,
  openingDate: true,
  includeInTotal: true,
  includeInNetWorth: true,
  color: true,
  icon: true,
  minBalanceAlert: true,
  maxBalanceInfo: true,
  overdraftAllowed: true,
  note: true,
  status: true,
  version: true,
  archivedAt: true,
};

export function listAccounts(prisma, userId, { includeArchived = false } = {}) {
  return prisma.finAccount.findMany({
    where: { userId, deletedAt: null, ...(includeArchived ? {} : { archivedAt: null }) },
    select: ACCOUNT_SELECT,
    orderBy: [{ archivedAt: 'asc' }, { createdAt: 'asc' }],
  });
}

export async function ownAccount(prisma, userId, id) {
  const row = await prisma.finAccount.findFirst({ where: { id, userId, deletedAt: null }, select: ACCOUNT_SELECT });
  if (!row) throw new HttpError(404, 'Account not found');
  return row;
}

// An account a NEW movement may be written on: this person's, open, and in the
// movement's own currency — the engine never converts implicitly.
export async function usableAccount(prisma, userId, id, currency) {
  const account = await ownAccount(prisma, userId, id);
  if (account.archivedAt) throw new HttpError(422, 'Archived account', { reason: 'archivedAccount' });
  if (account.currency !== currency) throw new HttpError(422, 'Currency differs from the account', { reason: 'accountCurrency' });
  return account;
}

// P12-03 — the client's rule (2026-11-12): without a subscription, ONE account
// of one's own; a second one needs a subscription. Only the accounts the
// person opens count: those the application opens by itself (« Espèces » for
// a movement with no account, a goal's savings, a loan's or an advance's
// account) never do, and an archived account is not counted. Accounts that
// existed before the rule are kept.
export const FREE_OWN_ACCOUNTS = 1;
export const SYSTEM_ACCOUNT_TYPES = ['AC-08', 'AC-09'];

export async function assertMayOpenAccount(prisma, user, { exceptId = null } = {}) {
  if (isSubscriber(user)) return;
  const own = await prisma.finAccount.count({
    where: { userId: user.id, deletedAt: null, archivedAt: null, source: 'manual', type: { notIn: SYSTEM_ACCOUNT_TYPES }, ...(exceptId ? { id: { not: exceptId } } : {}) },
  });
  if (own >= FREE_OWN_ACCOUNTS) throw new HttpError(403, 'Subscription required', { reason: 'subscriptionRequired', feature: 'accounts' });
}

export async function createAccount(prisma, userId, body) {
  const type = accountType(body.type);
  return prisma.$transaction(async (tx) => {
    const created = await tx.finAccount.create({
      data: {
        userId,
        label: body.label,
        type: body.type,
        currency: body.currency,
        openingBalance: body.openingBalance ?? 0,
        openingDate: body.openingDate ?? new Date(),
        // « Selon type » (onglet 04B): the type's default unless chosen.
        includeInTotal: body.includeInTotal ?? type.includeInTotal,
        includeInNetWorth: body.includeInNetWorth ?? type.includeInNetWorth,
        color: body.color ?? null,
        icon: body.icon ?? null,
        minBalanceAlert: body.minBalanceAlert ?? null,
        maxBalanceInfo: body.maxBalanceInfo ?? null,
        overdraftAllowed: body.overdraftAllowed ?? null,
        note: body.note ?? null,
        source: 'manual',
        status: 'declared',
      },
      select: ACCOUNT_SELECT,
    });
    await recordChange(tx, { userId, entity: ACCOUNT_ENTITY, entityId: created.id, action: 'create', after: { type: created.type, label: created.label } });
    return created;
  });
}

export async function updateAccount(prisma, userId, id, body) {
  const before = await ownAccount(prisma, userId, id);
  const { reason, ...fields } = body;
  return prisma.$transaction(async (tx) => {
    const after = await tx.finAccount.update({ where: { id }, data: { ...fields, version: { increment: 1 } }, select: ACCOUNT_SELECT });
    await recordCorrection(tx, { userId, entity: ACCOUNT_ENTITY, entityId: id, before, after, reason: reason ?? null });
    return after;
  });
}

// « Compte archivé conservé dans historique » (onglet 04B): archived, never
// erased — its movements stay readable and its balance stays computable.
export async function setAccountArchived(prisma, userId, id, archived, { reason } = {}) {
  await ownAccount(prisma, userId, id);
  return prisma.$transaction(async (tx) => {
    const after = await tx.finAccount.update({ where: { id }, data: { archivedAt: archived ? new Date() : null }, select: ACCOUNT_SELECT });
    await recordChange(tx, { userId, entity: ACCOUNT_ENTITY, entityId: id, action: archived ? 'archive' : 'restore', field: 'archivedAt', after: archived, reason: reason ?? null });
    return after;
  });
}

/**
 * The account a movement goes on when none was chosen: the person's open
 * « Espèces » account in that currency, created if there is none yet
 * (PB-PR-04). Runs inside the caller's transaction, so the movement and its
 * account are written together or not at all.
 */
export async function ensureCashAccount(tx, userId, currency) {
  const existing = await tx.finAccount.findFirst({
    where: { userId, currency, type: CASH_ACCOUNT_TYPE, deletedAt: null, archivedAt: null },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
  });
  if (existing) return existing.id;
  const type = accountType(CASH_ACCOUNT_TYPE);
  const created = await tx.finAccount.create({
    data: {
      userId,
      label: type.label,
      type: CASH_ACCOUNT_TYPE,
      currency,
      includeInTotal: type.includeInTotal,
      includeInNetWorth: type.includeInNetWorth,
      source: 'computed',
      status: 'declared',
    },
    select: { id: true },
  });
  return created.id;
}

// ---- balances ----------------------------------------------------------------

// What moves an account's balance: realised movements only (« seul Réalisé
// affecte les soldes réels »), from its opening date.
const SIGNS = { income: 1, transfer_in: 1, expense: -1, transfer_out: -1 };

/**
 * PB-F001 for one account, from its grouped movements: opening balance +
 * credits − debits + transfers in − transfers out.
 *
 * A liability (credit card, loan) reads the other way round (PB-F027): its
 * balance is what is OWED, so a purchase on the card raises it and a
 * repayment brings it down.
 */
export function accountBalance(account, groups) {
  const flow = groups.reduce((sum, group) => sum + (SIGNS[group.kind] ?? 0) * (group._sum.value ?? 0), 0);
  return isLiability(account.type) ? account.openingBalance - flow : account.openingBalance + flow;
}

/**
 * Every open account with its balance, and the two totals of screen COM-01:
 * PB-F002 (cash available: included accounts that are assets) and PB-F003
 * (net position: assets in the patrimony minus liabilities). Several
 * currencies are never added together: a total is then computed per currency.
 */
export async function accountsWithBalances(prisma, userId, { includeArchived = false, now = new Date() } = {}) {
  const accounts = await listAccounts(prisma, userId, { includeArchived });
  // P10-05: an account in a foreign currency shows its counter-value in dinars
  // at the official rate of a reference date (only read when one exists).
  const rates = accounts.some((account) => account.currency !== OFFICIAL_CURRENCY) ? await latestRates(prisma, now) : new Map();
  const groups =
    accounts.length === 0
      ? []
      : await prisma.finTransaction.groupBy({
          by: ['accountId', 'kind'],
          where: { userId, deletedAt: null, status: 'real', planned: false, accountId: { in: accounts.map((a) => a.id) }, occurredAt: { lte: now } },
          _sum: { value: true },
        });

  const rows = accounts.map((account) => {
    const own = groups.filter((group) => group.accountId === account.id);
    const type = accountType(account.type);
    const balance = accountBalance(account, own);
    return {
      ...account,
      nature: type.nature,
      liability: isLiability(account.type),
      alertes: accountAlerts(account, balance),
      color: account.color ?? type.color,
      // P10-02: the colour the person chose, null when it is the type's.
      customColor: account.color ?? null,
      icon: account.icon ?? type.icon,
      contreValeur: account.currency === OFFICIAL_CURRENCY ? null : counterValue(balance, account.currency, rates),
      solde: computed('PB-F001', balance, {
        inputs: { compte: account.id, solde_initial: account.openingBalance, date_solde_initial: account.openingDate },
        currency: account.currency,
        now,
      }),
    };
  });

  const currencies = [...new Set(rows.filter((row) => !row.archivedAt).map((row) => row.currency))];
  const totals = currencies.map((currency) => {
    const open = rows.filter((row) => !row.archivedAt && row.currency === currency);
    const value = (row) => row.solde.resultat;
    const cash = open.filter((row) => row.includeInTotal && !isLiability(row.type));
    const assets = open.filter((row) => row.includeInNetWorth && !isLiability(row.type));
    const liabilities = open.filter((row) => row.includeInNetWorth && isLiability(row.type));
    const sum = (list) => list.reduce((acc, row) => acc + value(row), 0);
    return {
      currency,
      soldeTotal: computed('PB-F002', cash.length === 0 ? null : sum(cash), { inputs: { comptes: cash.length }, currency, now }),
      positionNette: computed('PB-F003', assets.length + liabilities.length === 0 ? null : sum(assets) - sum(liabilities), {
        inputs: { actifs: assets.length, passifs: liabilities.length },
        currency,
        now,
      }),
      // Recette R9-13: the two sides of the net position, so the screen can
      // show how it is made.
      actifs: assets.length === 0 ? null : sum(assets),
      passifs: liabilities.length === 0 ? null : sum(liabilities),
    };
  });

  return { accounts: rows, totals, types: ACCOUNT_TYPES, suggestions: await accountSuggestions(prisma, userId, accounts) };
}

/**
 * The alerts of one account (AL-P02, AL-P03): below the threshold the person
 * chose, and in the red. Said in words by the interface, never by colour
 * alone. A liability is a debt: being « negative » means nothing for it.
 */
export function accountAlerts(account, balance) {
  if (isLiability(account.type) || account.archivedAt) return [];
  const alerts = [];
  if (balance < 0) {
    // Beyond the overdraft the bank allows, or simply in the red.
    const beyond = account.overdraftAllowed !== null && account.overdraftAllowed !== undefined && -balance > account.overdraftAllowed;
    alerts.push(beyond ? 'overdraftExceeded' : 'overdrawn');
  }
  if (account.minBalanceAlert !== null && account.minBalanceAlert !== undefined && balance < account.minBalanceAlert) alerts.push('belowMinimum');
  return alerts;
}

// The accounts the person already DECLARED in their real patrimony (P6-11)
// and has not created as accounts yet: offered, never created on their own.
const ASSET_KIND_TO_ACCOUNT = { cash: 'AC-01', account: 'AC-02', ccp: 'AC-03', investment: 'AC-06' };
async function accountSuggestions(prisma, userId, accounts) {
  const assets = await prisma.finAsset.findMany({
    where: { userId, deletedAt: null, archivedAt: null, kind: { in: Object.keys(ASSET_KIND_TO_ACCOUNT) }, status: { not: 'fictional' } },
    select: { id: true, label: true, kind: true, value: true, currency: true, valuedAt: true },
  });
  const taken = new Set(accounts.map((account) => account.label.toLocaleLowerCase('fr')));
  return assets
    .filter((asset) => !taken.has(asset.label.toLocaleLowerCase('fr')))
    .map((asset) => ({ assetId: asset.id, label: asset.label, type: ASSET_KIND_TO_ACCOUNT[asset.kind], currency: asset.currency, openingBalance: asset.value, openingDate: asset.valuedAt }));
}

/**
 * The balance of one account at the end of each of the last `months` months
 * (PB-F001 at each date): the curve of its detail screen (COM-03).
 */
export async function accountBalanceHistory(prisma, userId, id, { months = 6, days = null, now = new Date() } = {}) {
  const account = await ownAccount(prisma, userId, id);
  // One point a day (the end of each day) when asked: recette R10-10.
  const ends = days
    ? Array.from({ length: days }, (_, index) => {
        const daysAgo = days - 1 - index;
        const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo + 1) - 1);
        return end > now ? now : end;
      })
    : Array.from({ length: months }, (_, index) => {
    const monthsAgo = months - 1 - index;
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo + 1, 1) - 1);
    return end > now ? now : end;
  });
  const rows = await prisma.finTransaction.findMany({
    where: { userId, accountId: id, deletedAt: null, status: 'real', planned: false, occurredAt: { lte: now } },
    select: { kind: true, value: true, occurredAt: true },
  });
  // R16 (2026-11-17, « l'évolution des soldes ne marche pas »): the curve starts
  // when the account's money starts — its opening date, or an earlier movement
  // entered on it (an account created today for a month already under way).
  const firstMovement = rows.reduce((first, row) => (first === null || row.occurredAt < first ? row.occurredAt : first), null);
  const start = firstMovement && firstMovement < account.openingDate ? firstMovement : account.openingDate;
  const balanceAt = (end) => {
    const before = rows.filter((row) => row.occurredAt <= end);
    const groups = Object.entries(
      before.reduce((acc, row) => ({ ...acc, [row.kind]: (acc[row.kind] ?? 0) + row.value }), {}),
    ).map(([kind, value]) => ({ kind, _sum: { value } }));
    return accountBalance(account, groups);
  };
  const lastBefore = ends.reduce((found, end, index) => (end < start ? index : found), -1);
  const points = ends.map((end, index) => {
    const month = end.toISOString().slice(0, days ? 10 : 7);
    // The point just before the account existed is its starting balance (`depart`),
    // so even an account opened today draws a line from where it started; earlier
    // points stay empty (the account did not exist: no point, not 0).
    if (end < start) return index === lastBefore ? { month, solde: account.openingBalance, depart: true } : { month, solde: null };
    return { month, solde: balanceAt(end) };
  });
  return { account: { id: account.id, label: account.label, currency: account.currency }, points };
}

// ---- transfers ---------------------------------------------------------------

/**
 * One transfer, written as two movements sharing one `transferId` (PB-PR-06),
 * in a single database transaction: either both sides exist or neither does.
 */
export async function createTransfer(prisma, userId, body) {
  if (body.fromAccountId === body.toAccountId) throw new HttpError(422, 'Same account', { reason: 'sameAccount' });
  const [from, to] = await Promise.all([ownAccount(prisma, userId, body.fromAccountId), ownAccount(prisma, userId, body.toAccountId)]);
  if (from.archivedAt || to.archivedAt) throw new HttpError(422, 'Archived account', { reason: 'archivedAccount' });
  // « Pas de conversion implicite »: a transfer between two currencies would
  // need a dated rate, which the engine never invents.
  if (from.currency !== to.currency) throw new HttpError(422, 'Accounts in different currencies', { reason: 'accountCurrency' });

  const planned = body.planned ?? false;
  // Only a planned transfer may be dated ahead: a realised one has happened.
  if (!planned && body.occurredAt.getTime() > Date.now()) throw new HttpError(422, 'Future date', { reason: 'futureDate' });
  const transferId = randomUUID();
  const side = (kind, accountId) => ({
    userId,
    kind,
    accountId,
    transferId,
    value: body.value,
    currency: from.currency,
    occurredAt: body.occurredAt,
    note: body.note ?? null,
    planned,
    source: 'manual',
    status: planned ? 'declared' : 'real',
  });

  // « Frais » (COM-04): a real expense on the source account, in the client's
  // « Frais de transfert » category — fees are spending, the transfer is not.
  const feeCategory = body.fee
    ? await prisma.finCategory.findFirst({ where: { key: 'variable.frais_de_transfert', userId: null, deletedAt: null }, select: { id: true } })
    : null;

  return prisma.$transaction(async (tx) => {
    await tx.finTransaction.create({ data: side('transfer_out', from.id) });
    await tx.finTransaction.create({ data: side('transfer_in', to.id) });
    if (body.fee) {
      await tx.finTransaction.create({
        data: {
          userId,
          kind: 'expense',
          accountId: from.id,
          value: body.fee,
          currency: from.currency,
          occurredAt: body.occurredAt,
          categoryId: feeCategory?.id ?? null,
          note: body.note ?? null,
          planned,
          source: 'manual',
          status: planned ? 'declared' : 'real',
        },
      });
    }
    await recordChange(tx, {
      userId,
      entity: TRANSFER_ENTITY,
      entityId: transferId,
      action: 'create',
      after: { from: from.id, to: to.id, value: body.value, currency: from.currency },
    });
    return { transferId, from: from.id, to: to.id, value: body.value, currency: from.currency, occurredAt: body.occurredAt, planned };
  });
}

// Both sides together, logically: deleting one side only would leave money
// that left an account and arrived nowhere.
export async function deleteTransfer(prisma, userId, transferId, { reason } = {}) {
  const sides = await prisma.finTransaction.findMany({ where: { userId, transferId, deletedAt: null, kind: { in: TRANSFER_KINDS } }, select: { id: true } });
  if (sides.length === 0) throw new HttpError(404, 'Transfer not found');
  await prisma.$transaction(async (tx) => {
    await tx.finTransaction.updateMany({ where: { userId, transferId }, data: { deletedAt: new Date() } });
    await recordChange(tx, { userId, entity: TRANSFER_ENTITY, entityId: transferId, action: 'delete', field: 'deletedAt', after: true, reason: reason ?? null });
  });
  return { transferId };
}

/**
 * Recette R10-09 / R10-10 — what came into ONE account and what went out of
 * it over a period (the current month by default), transfers INCLUDED: for an
 * account, a transfer moves its balance like any movement. (The global
 * synthesis leaves transfers out, rightly: between two of one's own accounts
 * they are neither income nor spending.) The net flow is « entrées − sorties »,
 * and the planned payments are given apart: not counted until they happen.
 */
export async function accountFlow(prisma, userId, id, { from = null, to = null, now = new Date() } = {}) {
  const account = await ownAccount(prisma, userId, id);
  const start = from ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = to ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1) - 1);
  const rows = await prisma.finTransaction.findMany({
    where: { userId, accountId: id, deletedAt: null, occurredAt: { gte: start, lte: end } },
    select: { id: true, kind: true, value: true, occurredAt: true, note: true, categoryId: true, planned: true, status: true, category: { select: { family: true } } },
    orderBy: { occurredAt: 'desc' },
  });
  // R31: an income that funds the next month counts in the month it funds (as on the Accueil).
  const shifts = await incomeShifts(prisma, userId, { from: start, to: end, accountId: id });
  const leaving = new Set(shifts.outOf.map((row) => row.id));
  const real = rows.filter((row) => !row.planned && row.status === 'real' && row.occurredAt <= now && !leaving.has(row.id));
  // Audit de cohérence: money set aside or taken back through a « goal »
  // category is savings, not spending nor income — as on the Accueil.
  const saving = (row) => row.category?.family === 'goal';
  const sum = (kind, keep = (row) => !saving(row)) => real.filter((row) => row.kind === kind && keep(row)).reduce((total, row) => total + row.value, 0);
  const recusAvant = shifts.into.reduce((total, row) => total + row.montant, 0);
  const revenus = sum('income') + recusAvant;
  const repriseEpargne = sum('income', saving);
  const virementsRecus = sum('transfer_in', () => true);
  const depenses = sum('expense');
  const epargne = sum('expense', saving);
  const virementsEnvoyes = sum('transfer_out', () => true);
  // R16: opened in this period, the account's opening balance is its « revenu
  // initial » — what it brought in, so its first month is never « 0 entrée ».
  const soldeInitial =
    !isLiability(account.type) && account.openingBalance !== 0 && account.openingDate >= start && account.openingDate <= end && account.openingDate <= now ? account.openingBalance : 0;
  const entrees = soldeInitial + revenus + repriseEpargne + virementsRecus;
  const sorties = depenses + epargne + virementsEnvoyes;
  // A liability (card, loan) reads the other way round, like its balance.
  const fluxNet = isLiability(account.type) ? sorties - entrees : entrees - sorties;
  const plannedOut = rows.filter((row) => row.planned && row.kind !== 'income' && row.kind !== 'transfer_in').reduce((total, row) => total + row.value, 0);
  return {
    account: { id: account.id, label: account.label, currency: account.currency },
    periode: { debut: start, fin: end },
    entrees: { soldeInitial, revenus, virementsRecus, total: entrees, ...(repriseEpargne ? { repriseEpargne } : {}) },
    // R31: the incomes counted in this period though received before it, and the reverse.
    revenusAvance: { recusAvant: shifts.into, pourLaSuite: shifts.outOf },
    sorties: { depenses, virementsEnvoyes, total: sorties, ...(epargne ? { epargne } : {}) },
    fluxNet,
    mouvementsReels: real.length,
    sortiesPrevues: plannedOut,
    derniers: rows.slice(0, 10),
  };
}

/**
 * Recette R10-08 — delete an account for good (archiving keeps it). Its
 * movements go with it, and a transfer with another account is removed on
 * both sides, as deleting one transfer does: the other account's balance goes
 * back to what it was without it. Everything is a logical deletion with its
 * journal line, so the correction stays traceable.
 */
export async function deleteAccount(prisma, userId, id, { reason } = {}) {
  await ownAccount(prisma, userId, id);
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const rows = await tx.finTransaction.findMany({ where: { userId, accountId: id, deletedAt: null }, select: { id: true, transferId: true } });
    const transferIds = [...new Set(rows.map((row) => row.transferId).filter(Boolean))];
    const others = transferIds.length === 0 ? [] : await tx.finTransaction.findMany({ where: { userId, transferId: { in: transferIds }, accountId: { not: id }, deletedAt: null }, select: { id: true } });
    const all = [...rows, ...others];
    if (all.length > 0) {
      await tx.finTransaction.updateMany({ where: { id: { in: all.map((row) => row.id) } }, data: { deletedAt: now } });
      // One write for the whole trail (recette R18, C1: « une erreur, au
      // deuxième essai ça a marché »). One insert per movement, one after the
      // other, made an account with many movements outlast the transaction's
      // time on a distant database.
      await tx.finChange.createMany({ data: all.map((row) => ({ userId, entity: 'transaction', entityId: row.id, action: 'delete', field: 'deletedAt', after: true, reason: reason ?? 'account deleted' })) });
    }
    await tx.finAccount.update({ where: { id }, data: { deletedAt: now } });
    // R17-03: what was tied to the account is not left pointing at nothing. A
    // budget or an envelope spent from it goes back to the total balance; a
    // regular income or payment, a goal or a debt simply loses its account.
    const detach = { where: { userId, accountId: id }, data: { accountId: null } };
    await tx.finBudget.updateMany(detach);
    await tx.finEnvelope.updateMany(detach);
    await tx.finRecurrence.updateMany(detach);
    await tx.finGoal.updateMany(detach);
    await tx.finDebt.updateMany(detach);
    await recordChange(tx, { userId, entity: ACCOUNT_ENTITY, entityId: id, action: 'delete', field: 'deletedAt', after: true, reason: reason ?? null });
    return { id, movements: rows.length, transfers: transferIds.length };
  });
}
