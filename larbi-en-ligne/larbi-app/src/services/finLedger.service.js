import { createHash } from 'node:crypto';
import { createNotification } from './finNotification.service.js';
import { emitFirmEvent } from './finFirmApi.service.js';
import { HttpError } from '../utils/httpError.js';
import { ASSET_THRESHOLD, AUTO_ACCOUNTS, EXPENSE_ACCOUNT_OF, SCF_CODES } from '../constants/finEmployerRules.js';
import { computed } from './finance/contract.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { correctionRate, entryGap, ledgerMeasures } from './finLedgerMeasures.service.js';
import { neutralise } from '../utils/csvSafe.js';
import { formulaVersions } from '../constants/finBusiness.js';
import { employerRules } from './finPayrollEngine.js';
import { tradeProposals } from './tradeLedger.service.js';
import { balanceCheck, chartOf, entryTotals, generalLedger, isValidAccount, ledgerAnomalies, parseChartFile, parseEntriesFile, statements, suggestAccount, trialBalance } from './finLedgerView.js';

/**
 * P13-05, lot G, second part — accounting (ECR-0108, 0243 to 0250, 0330), on
 * the default SCF chart until the administration confirms it. Entries are
 * drafts until validated; a validated entry is never changed, it is reversed.
 * The statements are « présentation simplifiée, non certifiée ».
 */

const PROVISIONAL = 'Plan de comptes et présentation par défaut, à valider : états non certifiés.';
const periodOf = (date) => new Date(date).toISOString().slice(0, 7);
const lineInclude = { lines: { orderBy: { position: 'asc' } } };

/**
 * Lot H: once a fiscal year is closed, its balances live on in the opening
 * entry (AN) of the next year. For a view that ends after a closed year, the
 * entries of that year and before are left out: counting both would double them.
 */
export async function cutDate(prisma, businessId, to) {
  const until = to ? new Date(to) : new Date();
  const years = await prisma.finLedgerYear.findMany({ where: { businessId }, select: { year: true } });
  const closed = years.map((y) => y.year).filter((y) => new Date(Date.UTC(y, 11, 31)) < until);
  return closed.length ? new Date(Date.UTC(Math.max(...closed), 11, 31)) : null;
}
export const afterCut = (entries, cut) => (cut ? entries.filter((e) => new Date(e.date) > cut) : entries);

async function closedPeriods(prisma, businessId) {
  const rows = await prisma.finLedgerPeriod.findMany({ where: { businessId, status: 'closed' } });
  return rows.map((r) => r.period);
}

async function assertOpen(prisma, businessId, date) {
  if ((await closedPeriods(prisma, businessId)).includes(periodOf(date))) throw new HttpError(409, 'This month is closed', { reason: 'periodClosed' });
}

function checkLines(lines) {
  for (const l of lines) {
    if (!isValidAccount(l.account)) throw new HttpError(422, 'Unknown account', { reason: 'unknownAccount', account: l.account });
    if ((l.debit ?? 0) > 0 && (l.credit ?? 0) > 0) throw new HttpError(422, 'A debit or a credit', { reason: 'debitOrCredit' });
    if ((l.debit ?? 0) + (l.credit ?? 0) <= 0) throw new HttpError(422, 'An amount per line', { reason: 'debitOrCredit' });
  }
}

async function nextNumber(tx, businessId, journalCode, date) {
  const year = new Date(date).getUTCFullYear();
  const prefix = `${journalCode}-${year}-`;
  const count = await tx.finLedgerEntry.count({ where: { businessId, number: { startsWith: prefix } } });
  return `${prefix}${String(count + 1).padStart(4, '0')}`;
}

const linesData = (lines) => lines.map((l, i) => ({ position: i + 1, account: l.account, label: l.label ?? null, debit: l.debit ?? 0, credit: l.credit ?? 0 }));

// ---- overview, balance, ledger, statements ------------------------------------------------

/**
 * MES-0473 (R60-59): the journal of the anomalies — each one the checks find is written once, closed when it is no longer
 * found, reopened if it comes back; the correction rate (CAL-0262) is read from it. Returns the journal's rows.
 */
export async function syncAnomalyLog(prisma, businessId, anomalies, now = new Date()) {
  const keyOf = (a) => `${a.kind}:${a.entryId ?? a.period ?? a.number ?? ''}`;
  const current = new Map(anomalies.map((a) => [keyOf(a), a]));
  const keys = [...current.keys()];
  if (keys.length) {
    await prisma.finLedgerAnomalyLog.createMany({ data: keys.map((key) => ({ businessId, key, kind: current.get(key).kind, entryId: current.get(key).entryId ?? null, number: current.get(key).number ?? null })), skipDuplicates: true });
    await prisma.finLedgerAnomalyLog.updateMany({ where: { businessId, key: { in: keys }, resolvedAt: { not: null } }, data: { resolvedAt: null } });
  }
  await prisma.finLedgerAnomalyLog.updateMany({ where: { businessId, resolvedAt: null, ...(keys.length ? { key: { notIn: keys } } : {}) }, data: { resolvedAt: now } });
  return prisma.finLedgerAnomalyLog.findMany({ where: { businessId }, orderBy: { firstSeenAt: 'asc' }, take: 5000 });
}

/** The accounting screen: chart, mapping coverage, balance, statements, anomalies, closings, reconciliations. */
export async function ledgerOverview(prisma, ctx, { from, to } = {}) {
  const businessId = ctx.business.id;
  const currency = ctx.business.currency;
  const [rules, own, mappings, periods, checks, entries] = await Promise.all([
    employerRules(),
    prisma.finLedgerAccount.findMany({ where: { businessId }, orderBy: { code: 'asc' } }),
    prisma.finLedgerMapping.findMany({ where: { businessId }, orderBy: { sourceCode: 'asc' } }),
    prisma.finLedgerPeriod.findMany({ where: { businessId }, orderBy: { period: 'desc' } }),
    prisma.finLedgerBankCheck.findMany({ where: { businessId }, orderBy: { checkedAt: 'desc' }, take: 12 }),
    prisma.finLedgerEntry.findMany({ where: { businessId }, include: lineInclude }),
  ]);
  const chart = chartOf(own);
  const cut = await cutDate(prisma, businessId, to);
  const validated = afterCut(entries.filter((e) => e.status === 'validated'), cut);
  const years = await prisma.finLedgerYear.findMany({ where: { businessId }, orderBy: { year: 'desc' } });
  const balance = trialBalance(validated, { from, to }, chart);
  const states = statements(trialBalance(validated, { to }, chart));
  const warnings = rules.comptaProvisoire ? [PROVISIONAL] : [];
  const mapped = mappings.filter((m) => m.account).length;
  const closed = periods.filter((p) => p.status === 'closed').map((p) => p.period);
  const anomalies = ledgerAnomalies(entries, { closedPeriods: closed });
  const log = await syncAnomalyLog(prisma, businessId, anomalies);
  return {
    provisoire: rules.comptaProvisoire,
    plan: chart,
    correspondances: mappings,
    couverture: computed('E044', mappings.length ? mapped / mappings.length : null, { inputs: { comptes_importes: mappings.length, comptes_mappes: mapped } }),
    balance,
    etats: {
      ...states,
      resultatNet: computed('E046', validated.length ? states.resultat.resultat : null, { inputs: { periode_fin: to ?? null }, currency, warnings }),
      bfr: computed('E047', validated.length ? states.gestion.bfr : null, { inputs: { periode_fin: to ?? null }, currency, warnings }),
    },
    anomalies,
    periodes: withMonthOnMonth(periods),
    exercices: years,
    rapprochements: checks.map((c) => ({ ...c, ecart: computed('E045', c.statementBalance - c.bookBalance, { inputs: { compte: c.account, date: c.checkedAt }, currency }) })),
    compteurs: { brouillons: entries.length - validated.length, validees: validated.length },
    // R61-2: the checks of the books shown above every view (CAL-0256, 0259, 0255, 0215), on what the view reads.
    mesures: { ...ledgerMeasures({ entries: afterCut(entries, cut), checks, mappings, currency }), ensemble: balanceCheck(balance, states, validated, { from, to }), tauxCorrection: correctionRate(log.map((r) => ({ status: r.resolvedAt ? 'closed' : 'open' }))) },
  };
}

export async function listEntries(prisma, ctx, { from, to, journal: journalCode, status, account } = {}) {
  const entries = await prisma.finLedgerEntry.findMany({
    where: {
      businessId: ctx.business.id,
      ...(journalCode ? { journal: journalCode } : {}),
      ...(status ? { status } : {}),
      ...(from || to ? { date: { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) } } : {}),
      ...(account ? { lines: { some: { account: { startsWith: account } } } } : {}),
    },
    include: lineInclude,
    orderBy: [{ date: 'desc' }, { number: 'desc' }],
    take: 300,
  });
  // R61-2 (CAL-0211): the gap of each entry, Σ debits − Σ credits, said in amount and not only « unbalanced ».
  return entries.map((e) => ({ ...e, ...entryTotals(e.lines), ecart: entryGap(e.lines, ctx.business.currency) }));
}

export async function ledgerOfAccount(prisma, ctx, { account, from, to }) {
  const entries = await prisma.finLedgerEntry.findMany({ where: { businessId: ctx.business.id, status: 'validated', lines: { some: { account: { startsWith: account } } } }, include: lineInclude });
  return generalLedger(afterCut(entries, await cutDate(prisma, ctx.business.id, to)), account, { from, to });
}

// ---- chart and correspondences (ECR-0243) ----------------------------------------------------

export async function createAccount(prisma, ctx, { code, label }) {
  if (!isValidAccount(code) || SCF_CODES.includes(code)) throw new HttpError(422, 'A sub-account under an SCF account', { reason: 'invalidAccount' });
  const exists = await prisma.finLedgerAccount.findFirst({ where: { businessId: ctx.business.id, code } });
  if (exists) throw new HttpError(409, 'This account exists', { reason: 'accountExists' });
  return prisma.$transaction(async (tx) => {
    const account = await tx.finLedgerAccount.create({ data: { businessId: ctx.business.id, code, label } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'ledger.accountCreated', objectType: 'ledgerAccount', objectId: account.id, details: { code } });
    return account;
  });
}

/** Imports the chart of another software; each account gets its own code as a suggestion when it is an SCF account. */
export async function importChart(prisma, ctx, { content }) {
  const rows = parseChartFile(content);
  if (rows.length === 0) throw new HttpError(422, 'Nothing to read', { reason: 'emptyFile' });
  let created = 0;
  await prisma.$transaction(async (tx) => {
    for (const row of rows) {
      const exists = await tx.finLedgerMapping.findFirst({ where: { businessId: ctx.business.id, sourceCode: row.sourceCode } });
      if (exists) continue;
      await tx.finLedgerMapping.create({ data: { businessId: ctx.business.id, ...row, account: suggestAccount(row.sourceCode) } });
      created += 1;
    }
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'ledger.chartImported', objectType: 'ledgerMapping', objectId: ctx.business.id, details: { read: rows.length, created } });
  });
  return { lus: rows.length, crees: created };
}

export async function setMapping(prisma, ctx, id, { account }) {
  const mapping = await prisma.finLedgerMapping.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!mapping) throw new HttpError(404, 'Correspondence not found', { reason: 'mappingNotFound' });
  if (account && !isValidAccount(account)) throw new HttpError(422, 'Unknown account', { reason: 'unknownAccount' });
  return prisma.finLedgerMapping.update({ where: { id }, data: { account: account || null } });
}

// ---- entries (ECR-0244, 0247) ------------------------------------------------------------------

// test.txt B5: an entry may name the project it concerns — one of this organisation's.
async function checkProject(prisma, ctx, projectId) {
  if (!projectId) return;
  const found = await prisma.finBusinessProject.count({ where: { id: projectId, businessId: ctx.business.id } });
  if (!found) throw new HttpError(422, 'This project is not one of the organisation', { reason: 'projectNotFound' });
}

export async function createEntry(prisma, ctx, body, { source = 'manual', sourceKey = null, tx: outer = null } = {}) {
  checkLines(body.lines);
  await assertOpen(outer ?? prisma, ctx.business.id, body.date);
  await checkProject(outer ?? prisma, ctx, body.projectId);
  const write = async (tx) => {
    const number = body.number?.trim() || (await nextNumber(tx, ctx.business.id, body.journal, body.date));
    const entry = await tx.finLedgerEntry.create({
      data: { businessId: ctx.business.id, journal: body.journal, number, date: new Date(body.date), label: body.label, status: 'draft', source, sourceKey, projectId: body.projectId ?? null, createdById: ctx.member.userId, lines: { create: linesData(body.lines) } },
      include: lineInclude,
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: `ledger.${source}Entry`, objectType: 'ledgerEntry', objectId: entry.id, details: { journal: body.journal, number } });
    return entry;
  };
  if (outer) return write(outer);
  const entry = await prisma.$transaction(write);
  // complement 3, part 06: « entry.created » to the firms' webhooks.
  emitFirmEvent(prisma, 'entry.created', { businessId: ctx.business.id, data: { entryId: entry.id, journal: entry.journal, number: entry.number, date: entry.date, source } });
  return entry;
}

async function findEntry(prisma, ctx, id) {
  const entry = await prisma.finLedgerEntry.findFirst({ where: { id, businessId: ctx.business.id }, include: lineInclude });
  if (!entry) throw new HttpError(404, 'Entry not found', { reason: 'entryNotFound' });
  return entry;
}

export async function updateEntry(prisma, ctx, id, body, ifMatch) {
  const entry = await findEntry(prisma, ctx, id);
  checkVersion(entry, ifMatch);
  if (entry.status !== 'draft') throw new HttpError(409, 'A validated entry is reversed, not changed', { reason: 'entryLocked' });
  if (body.lines) checkLines(body.lines);
  await assertOpen(prisma, ctx.business.id, body.date ?? entry.date);
  await checkProject(prisma, ctx, body.projectId);
  return prisma.$transaction(async (tx) => {
    if (body.lines) await tx.finLedgerLine.deleteMany({ where: { entryId: id } });
    const updated = await tx.finLedgerEntry.update({
      where: { id },
      data: {
        ...(body.journal ? { journal: body.journal } : {}),
        ...(body.number ? { number: body.number } : {}),
        ...(body.date ? { date: new Date(body.date) } : {}),
        ...(body.label ? { label: body.label } : {}),
        ...(body.lines ? { lines: { create: linesData(body.lines) } } : {}),
        ...(body.projectId !== undefined ? { projectId: body.projectId } : {}),
        version: { increment: 1 },
      },
      include: lineInclude,
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'ledger.entryUpdated', objectType: 'ledgerEntry', objectId: id, details: {} });
    return updated;
  });
}

export async function discardEntry(prisma, ctx, id) {
  const entry = await findEntry(prisma, ctx, id);
  if (entry.status !== 'draft') throw new HttpError(409, 'A validated entry is reversed, not deleted', { reason: 'entryLocked' });
  return prisma.$transaction(async (tx) => {
    await tx.finLedgerEntry.delete({ where: { id } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'ledger.entryDiscarded', objectType: 'ledgerEntry', objectId: id, details: { number: entry.number } });
    return { id };
  });
}

/** valider: balanced, in an open month. contrepasser: a reversing draft of a validated entry (dated today). */
export async function moveEntry(prisma, ctx, id, step) {
  const entry = await findEntry(prisma, ctx, id);
  if (step === 'valider') {
    if (entry.status !== 'draft') throw new HttpError(409, 'Already validated', { reason: 'invalidTransition' });
    if (!entryTotals(entry.lines).balanced) throw new HttpError(422, 'Debits and credits differ', { reason: 'unbalanced' });
    await assertOpen(prisma, ctx.business.id, entry.date);
    const validated = await prisma.$transaction(async (tx) => {
      const { count } = await tx.finLedgerEntry.updateMany({ where: { id, status: 'draft' }, data: { status: 'validated', validatedById: ctx.member.userId, validatedAt: new Date(), version: { increment: 1 } } });
      if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'stateChanged' });
      await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'ledger.entryValidated', objectType: 'ledgerEntry', objectId: id, details: { number: entry.number } });
      return tx.finLedgerEntry.findUnique({ where: { id }, include: lineInclude });
    });
    emitFirmEvent(prisma, 'entry.validated', { businessId: ctx.business.id, data: { entryId: id, journal: entry.journal, number: entry.number, date: entry.date } });
    return validated;
  }
  if (entry.status !== 'validated') throw new HttpError(409, 'Only a validated entry is reversed', { reason: 'invalidTransition' });
  const reversed = await prisma.finLedgerEntry.findFirst({ where: { businessId: ctx.business.id, sourceKey: `reverse:${id}` } });
  if (reversed) throw new HttpError(409, 'Already reversed', { reason: 'alreadyReversed' });
  const today = new Date().toISOString().slice(0, 10);
  return createEntry(
    prisma,
    ctx,
    { journal: entry.journal, date: today, label: `Contrepassation ${entry.number}`.slice(0, 200), projectId: entry.projectId ?? null, lines: entry.lines.map((l) => ({ account: l.account, label: l.label, debit: l.credit, credit: l.debit })) },
    { source: 'manual', sourceKey: `reverse:${id}` },
  );
}

// ---- automatic entries (ECR-0247) ----------------------------------------------------------------

const settlementAccount = (method) => (method === 'especes' ? AUTO_ACCOUNTS.cash : AUTO_ACCOUNTS.bank);
const journalOfSettlement = (method) => (method === 'especes' ? 'CA' : 'BQ');

/** The entry an event of the application calls for, by default (null when it calls for none). */
export function proposalFor(event) {
  // Mise en service: an entry the international-trade file already built (services/tradeLedger.service.js).
  if (event.type === 'trade') return event.proposal;
  if (event.type === 'document') {
    const d = event.document;
    const total = d.amountExcl + d.taxAmount;
    const credit = d.docType === 'credit_note';
    const sale = d.kind === 'sale';
    const label = `${credit ? 'Avoir' : 'Facture'} ${d.number ?? ''} ${d.contact?.name ?? ''}`.trim().slice(0, 200);
    const third = sale ? AUTO_ACCOUNTS.customers : AUTO_ACCOUNTS.suppliers;
    const asset = !sale && d.category === 'equipement' && d.amountExcl >= ASSET_THRESHOLD;
    const main = sale ? AUTO_ACCOUNTS.sales : asset ? '218' : (EXPENSE_ACCOUNT_OF[d.category] ?? '628');
    const vat = sale ? AUTO_ACCOUNTS.vatCollected : AUTO_ACCOUNTS.vatDeductible;
    // A sale debits the customer; a purchase credits the supplier; a credit note does the opposite.
    const thirdDebit = sale !== credit;
    const lines = [
      { account: third, label, debit: thirdDebit ? total : 0, credit: thirdDebit ? 0 : total },
      { account: main, label, debit: thirdDebit ? 0 : d.amountExcl, credit: thirdDebit ? d.amountExcl : 0 },
    ];
    if (d.taxAmount > 0) lines.push({ account: vat, label, debit: thirdDebit ? 0 : d.taxAmount, credit: thirdDebit ? d.taxAmount : 0 });
    return { sourceKey: `doc:${d.id}`, journal: sale ? 'VT' : 'AC', date: d.issuedAt, label, lines: lines.filter((l) => l.debit + l.credit > 0) };
  }
  if (event.type === 'payment') {
    const p = event.payment;
    const sale = p.document.kind === 'sale';
    const label = `Règlement ${p.document.number ?? p.document.label}`.slice(0, 200);
    const money = settlementAccount(p.method);
    const third = sale ? AUTO_ACCOUNTS.customers : AUTO_ACCOUNTS.suppliers;
    // Lot D bis (FAC-015): a payment in another currency settles the third party
    // at the INVOICE's rate (what was booked); the gap with the cash at the day's
    // rate is an exchange gain (766) or loss (666).
    const booked = p.foreignValue && p.document.bookingRate ? Math.round(p.foreignValue * p.document.bookingRate) : p.value;
    const gap = p.value - booked;
    const lines = sale
      ? [
          { account: money, label, debit: p.value, credit: 0 },
          { account: third, label, debit: 0, credit: booked },
        ]
      : [
          { account: third, label, debit: booked, credit: 0 },
          { account: money, label, debit: 0, credit: p.value },
        ];
    // Sale: more cash than booked is a gain. Purchase: paying more than booked is a loss.
    const gain = sale ? gap : -gap;
    if (gain > 0) lines.push({ account: '766', label, debit: 0, credit: gain });
    if (gain < 0) lines.push({ account: '666', label, debit: -gain, credit: 0 });
    return { sourceKey: `pay:${p.id}`, journal: journalOfSettlement(p.method), date: p.receivedAt, label, lines };
  }
  if (event.type === 'payroll') {
    // 2026-12-20: as the client's manual E089–E092 — 635 / 431 for the employer contributions only (15 000 on 60 000);
    // the 0,5 % social-works fund is not added automatically (its circuit, 422 or 431, depends on how it is financed).
    const run = event.run;
    const t = run.slips.reduce(
      (acc, s) => ({ gross: acc.gross + s.gross, employee: acc.employee + s.employeeContrib, irg: acc.irg + s.irg + (s.irgIrregular ?? 0), net: acc.net + s.net, deductions: acc.deductions + s.netDeductions, employer: acc.employer + s.employerContrib }),
      { gross: 0, employee: 0, irg: 0, net: 0, deductions: 0, employer: 0 },
    );
    const [year, month] = run.period.split('-').map(Number);
    const label = `Paie ${run.period}`;
    const lines = [
      { account: AUTO_ACCOUNTS.wages, label, debit: t.gross, credit: 0 },
      { account: AUTO_ACCOUNTS.socialCharges, label, debit: t.employer, credit: 0 },
      { account: AUTO_ACCOUNTS.social, label, debit: 0, credit: t.employee + t.employer },
      { account: AUTO_ACCOUNTS.withheldTax, label, debit: 0, credit: t.irg },
      { account: AUTO_ACCOUNTS.staffAdvances, label, debit: 0, credit: t.deductions },
      { account: AUTO_ACCOUNTS.staffDue, label, debit: 0, credit: t.net },
    ].filter((l) => l.debit + l.credit > 0);
    return { sourceKey: `payroll:${run.id}`, journal: 'PA', date: new Date(Date.UTC(year, month, 0)), label, lines };
  }
  return null;
}

/**
 * Proposes the entries of what happened in the application and is not yet in
 * the books: issued invoices and credit notes, payments, validated payroll
 * runs. One event, one entry (sourceKey); all drafts, to be validated.
 */
export async function proposeEntries(prisma, ctx) {
  const businessId = ctx.business.id;
  const [documents, payments, runs, known, closed] = await Promise.all([
    prisma.finBusinessDocument.findMany({ where: { businessId, archivedAt: null, deletedAt: null, docType: { in: ['invoice', 'credit_note'] }, state: 'issued' }, include: { contact: { select: { name: true } } } }),
    prisma.finBusinessPayment.findMany({ where: { businessId, archivedAt: null, deletedAt: null, status: 'active' }, include: { document: { select: { kind: true, number: true, label: true, bookingRate: true } } } }),
    prisma.finPayrollRun.findMany({ where: { businessId, status: { in: ['validated', 'closed'] } }, include: { slips: true } }),
    prisma.finLedgerEntry.findMany({ where: { businessId, sourceKey: { not: null } }, select: { sourceKey: true } }),
    closedPeriods(prisma, businessId),
  ]);
  const trade = await tradeProposals(prisma, businessId);
  const seen = new Set(known.map((k) => k.sourceKey));
  const events = [
    ...documents.map((document) => ({ type: 'document', document })), ...payments.map((payment) => ({ type: 'payment', payment })), ...runs.map((run) => ({ type: 'payroll', run })),
    ...trade.proposals.map((proposal) => ({ type: 'trade', proposal })),
  ];
  let created = 0;
  let skipped = 0;
  await prisma.$transaction(async (tx) => {
    for (const event of events) {
      const proposal = proposalFor(event);
      if (!proposal || seen.has(proposal.sourceKey)) continue;
      if (closed.includes(periodOf(proposal.date)) || proposal.lines.length < 2) {
        skipped += 1;
        continue;
      }
      const { sourceKey, ...body } = proposal;
      await createEntry(prisma, ctx, { ...body, date: new Date(body.date).toISOString().slice(0, 10) }, { source: 'auto', sourceKey, tx });
      created += 1;
    }
  });
  return { creees: created, ignorees: skipped, commerceSansCours: trade.aside.sansCours, commerceDejaRegle: trade.aside.dejaRegle };
}

// ---- import (ECR-0108, 0330) ------------------------------------------------------------------------

/** Checks a file of entries (preview) or imports it as drafts when it is entirely valid. */
export async function importEntries(prisma, ctx, { content, apply }) {
  const businessId = ctx.business.id;
  const mappings = await prisma.finLedgerMapping.findMany({ where: { businessId, account: { not: null } } });
  const report = parseEntriesFile(content, { mapping: Object.fromEntries(mappings.map((m) => [m.sourceCode, m.account])), closedPeriods: await closedPeriods(prisma, businessId) });
  if (!apply) return { ...report, applique: false };
  if (!report.valide) throw new HttpError(422, 'The file has errors', { reason: 'importInvalid', rejets: report.rejets.slice(0, 50) });
  const keys = report.pieces.map((p) => `import:${p.journal}|${p.number}|${p.date}`.slice(0, 80));
  const known = new Set((await prisma.finLedgerEntry.findMany({ where: { businessId, sourceKey: { in: keys } }, select: { sourceKey: true } })).map((k) => k.sourceKey));
  let created = 0;
  await prisma.$transaction(async (tx) => {
    for (const [i, piece] of report.pieces.entries()) {
      if (known.has(keys[i])) continue;
      await createEntry(prisma, ctx, { journal: piece.journal, number: piece.number.slice(0, 40), date: piece.date, label: piece.label, lines: piece.lines }, { source: 'import', sourceKey: keys[i], tx });
      created += 1;
    }
  });
  return { ...report, applique: true, creees: created, dejaImportees: report.pieces.length - created };
}

/**
 * TST-00144: the books for another accounting software. One line per entry line, in the very columns the import
 * reads (journal;piece;date;compte;libelle;debit;credit): what leaves here goes back in unchanged. Validated entries
 * only unless a status is asked; amounts in dinars with two decimals; a label never carries a separator or a formula.
 */
export async function exportEntries(prisma, ctx, { from, to, journal: journalCode, status = 'validated' } = {}) {
  const entries = await prisma.finLedgerEntry.findMany({
    where: {
      businessId: ctx.business.id,
      status,
      ...(journalCode ? { journal: journalCode } : {}),
      ...(from || to ? { date: { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) } } : {}),
    },
    include: lineInclude,
    orderBy: [{ date: 'asc' }, { journal: 'asc' }, { number: 'asc' }],
  });
  const money = (v) => (v > 0 ? (v / 100).toFixed(2) : '');
  const cell = (text) => neutralise(String(text ?? '')).replace(/[;\r\n]+/g, ' ').trim();
  const rows = entries.flatMap((e) => e.lines.map((l) => [e.journal, cell(e.number), e.date.toISOString().slice(0, 10), l.account, cell(l.label ?? e.label), money(l.debit), money(l.credit)].join(';')));
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'ledger.exported', objectType: 'ledger', details: { entries: entries.length, lines: rows.length, status, journal: journalCode ?? null } });
  return `\uFEFF${['journal;piece;date;compte;libelle;debit;credit', ...rows].join('\r\n')}\r\n`;
}

// ---- closing (ECR-0248) and reconciliation (ECR-0246) ---------------------------------------------------

/** The figures of a month as they stand when it is closed (R57-6, ECR-0348): validated entries only, in minor units. */
export async function periodSnapshot(prisma, businessId, period) {
  const [year, month] = period.split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));
  const entries = await prisma.finLedgerEntry.findMany({ where: { businessId, status: 'validated', date: { lt: end } }, include: lineInclude });
  const sum = (lines, prefix, sign) => lines.filter((l) => l.account.startsWith(prefix)).reduce((t, l) => t + sign * (l.debit - l.credit), 0);
  const inMonth = entries.filter((e) => e.date >= start).flatMap((e) => e.lines);
  const upTo = entries.flatMap((e) => e.lines);
  const produits = sum(inMonth, '7', -1);
  const charges = sum(inMonth, '6', 1);
  const figures = {
    produits,
    charges,
    resultat: produits - charges,
    tresorerie: sum(upTo, '5', 1),
    creances: sum(upTo, '411', 1),
    dettes: -sum(upTo, '401', 1),
    ecritures: entries.filter((e) => e.date >= start).length,
    // SRV-0031 (2026-12-24): the version of each formula this snapshot was computed with; a later change never rewrites it.
    formules: formulaVersions(),
  };
  const hash = createHash('sha256').update(JSON.stringify({ period, figures })).digest('hex');
  return { figures, hash };
}

/** Each closed month with its own snapshot compared to the previous month's (null when that one has none). */
export function withMonthOnMonth(periods) {
  const byPeriod = new Map(periods.map((p) => [p.period, p]));
  return periods.map((p) => {
    if (!p.snapshot) return { ...p, ecartN1: null };
    const [y, m] = p.period.split('-').map(Number);
    const prev = byPeriod.get(m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`);
    if (!prev?.snapshot) return { ...p, ecartN1: null };
    const diff = {};
    for (const k of ['produits', 'charges', 'resultat', 'tresorerie', 'creances', 'dettes']) diff[k] = (p.snapshot[k] ?? 0) - (prev.snapshot[k] ?? 0);
    return { ...p, ecartN1: { periode: prev.period, ...diff } };
  });
}

export async function closePeriod(prisma, ctx, period) {
  const businessId = ctx.business.id;
  const [year, month] = period.split('-').map(Number);
  const range = { gte: new Date(Date.UTC(year, month - 1, 1)), lt: new Date(Date.UTC(year, month, 1)) };
  const drafts = await prisma.finLedgerEntry.count({ where: { businessId, status: 'draft', date: range } });
  if (drafts > 0) throw new HttpError(409, 'Drafts remain in this month', { reason: 'draftsRemain', drafts });
  const existing = await prisma.finLedgerPeriod.findFirst({ where: { businessId, period } });
  if (existing?.status === 'closed') throw new HttpError(409, 'Already closed', { reason: 'periodClosed' });
  const closed = await prisma.$transaction(async (tx) => {
    const snap = await periodSnapshot(tx, businessId, period);
    const data = { status: 'closed', closedById: ctx.member.userId, closedAt: new Date(), snapshot: snap.figures, snapshotHash: snap.hash, snapshotVersion: (existing?.snapshotVersion ?? 0) + 1 };
    const row = existing ? await tx.finLedgerPeriod.update({ where: { id: existing.id }, data }) : await tx.finLedgerPeriod.create({ data: { businessId, period, ...data } });
    await journal(tx, { businessId, actorId: ctx.member.userId, action: 'ledger.periodClosed', objectType: 'ledgerPeriod', objectId: row.id, details: { period, hash: snap.hash, version: data.snapshotVersion } });
    return row;
  });
  emitFirmEvent(prisma, 'period.closed', { businessId, data: { period } });
  // R60-27 (ECR-0348): the owner and the finance managers learn that the month is closed and which version of its snapshot.
  const managers = await prisma.finOrganizationMember.findMany({ where: { businessId, status: 'active', role: { in: ['owner', 'finance_manager'] }, userId: { not: null } }, select: { userId: true } });
  for (const { userId } of managers) {
    if (userId !== ctx.member.userId) await createNotification(prisma, userId, { type: 'period_closed', params: { organisation: ctx.business.name, period, version: closed.snapshotVersion }, link: '/entreprise', referenceId: `${closed.id}:v${closed.snapshotVersion}` });
  }
  return closed;
}

export async function reopenPeriod(prisma, ctx, period, { reason }) {
  const row = await prisma.finLedgerPeriod.findFirst({ where: { businessId: ctx.business.id, period, status: 'closed' } });
  if (!row) throw new HttpError(404, 'This month is not closed', { reason: 'periodNotClosed' });
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finLedgerPeriod.update({ where: { id: row.id }, data: { status: 'open', reopenReason: reason, reopenedById: ctx.member.userId, reopenedAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'ledger.periodReopened', objectType: 'ledgerPeriod', objectId: row.id, details: { period, reason } });
    return updated;
  });
}

/** Solde banque − solde comptable = écart, at a date, on a bank or cash account (validated entries). */
export async function createBankCheck(prisma, ctx, { account, checkedAt, statementBalance, note }) {
  if (!/^5/.test(account) || !isValidAccount(account)) throw new HttpError(422, 'A bank or cash account', { reason: 'notCashAccount' });
  const all = await prisma.finLedgerEntry.findMany({ where: { businessId: ctx.business.id, status: 'validated', date: { lte: new Date(checkedAt) }, lines: { some: { account: { startsWith: account } } } }, include: lineInclude });
  const entries = afterCut(all, await cutDate(prisma, ctx.business.id, checkedAt));
  const book = entries
    .flatMap((e) => e.lines)
    .filter((l) => l.account.startsWith(account))
    .reduce((sum, l) => sum + l.debit - l.credit, 0);
  return prisma.$transaction(async (tx) => {
    const check = await tx.finLedgerBankCheck.create({ data: { businessId: ctx.business.id, account, checkedAt: new Date(checkedAt), statementBalance, bookBalance: book, note: note ?? null, createdById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'ledger.reconciled', objectType: 'ledgerBankCheck', objectId: check.id, details: { account, gap: statementBalance - book } });
    return check;
  });
}
