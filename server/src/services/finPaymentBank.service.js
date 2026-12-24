import { HttpError } from '../utils/httpError.js';
import { DOCUMENT_DIRECTION } from '../constants/finBusiness.js';
import { computed } from './finance/contract.js';
import { journal } from './finOrganization.service.js';
import { isIssuedInvoice } from './finBusinessView.service.js';

/**
 * IND-0623 (2026-12-24) — a receipt is "confirmed" when a line of the bank
 * statement of the same amount stands behind it. The platform only PROPOSES the
 * pairs (same amount, at most 3 days apart); a person confirms each one. Nothing
 * is entered in the books by this, and a statement is optional: without one the
 * figure is "not calculated", never 0 %.
 */
const WINDOW_DAYS = 3;
const log = (tx, ctx, action, objectId, details = {}) =>
  journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action, objectType: 'ledger', objectId, details });

const live = (row) => !row.archivedAt && !row.deletedAt;
const dayGap = (a, b) => Math.abs(new Date(a) - new Date(b)) / 86400000;

/** The receipts of sales (not refunds): payments of an issued sales invoice, in the books' currency. */
async function saleReceipts(prisma, business) {
  const payments = await prisma.finBusinessPayment.findMany({
    where: { businessId: business.id, archivedAt: null, deletedAt: null, currency: business.currency },
    include: { document: true, bankLine: { select: { id: true } } },
    orderBy: { receivedAt: 'desc' },
    take: 2000,
  });
  return payments.filter((p) => p.document && live(p.document) && p.document.docType !== 'credit_note' && DOCUMENT_DIRECTION[p.document.kind] === 'in' && isIssuedInvoice(p.document));
}

const shape = (p) => ({
  id: p.id,
  montant: p.value,
  date: p.receivedAt,
  document: p.document ? { id: p.document.id, numero: p.document.number ?? null } : null,
  rapprochee: Boolean(p.bankLine),
});

/** Statement lines of money in not yet confirmed, receipts not yet confirmed, and the pairs we suggest. */
export async function paymentMatchView(prisma, ctx, { account = '512' } = {}) {
  const { business } = ctx;
  const [receipts, lines] = await Promise.all([
    saleReceipts(prisma, business),
    prisma.finLedgerBankLine.findMany({ where: { businessId: business.id, account }, orderBy: { date: 'desc' }, take: 500, include: { matchedPayment: { select: { id: true, value: true, receivedAt: true } } } }),
  ]);
  const freeReceipts = receipts.filter((p) => !p.bankLine);
  const freeLines = lines.filter((l) => l.amount > 0 && !l.matchedPaymentId);
  const taken = new Set();
  const propositions = [];
  for (const line of [...freeLines].reverse()) {
    let best = null;
    let gap = Infinity;
    for (const p of freeReceipts) {
      if (taken.has(p.id) || Math.round(p.value) !== Math.round(line.amount)) continue;
      const d = dayGap(p.receivedAt, line.date);
      if (d <= WINDOW_DAYS && d < gap) {
        gap = d;
        best = p;
      }
    }
    if (best) {
      taken.add(best.id);
      propositions.push({ ligne: line.id, reglement: best.id, ecartJours: Math.round(gap) });
    }
  }
  return {
    compte: account,
    fenetreJours: WINDOW_DAYS,
    lignes: freeLines.map((l) => ({ id: l.id, date: l.date, libelle: l.label, montant: l.amount })),
    reglementsLibres: freeReceipts.map(shape),
    propositions,
    confirmes: lines.filter((l) => l.matchedPaymentId).map((l) => ({ ligne: l.id, date: l.date, libelle: l.label, montant: l.amount, reglement: l.matchedPaymentId })),
    resume: { lignesReleve: lines.length, confirmes: lines.filter((l) => l.matchedPaymentId).length, reglementsNonConfirmes: freeReceipts.length },
  };
}

/** Confirms (or, with a null paymentId, releases) the link between one statement line and one receipt. */
export async function matchPayment(prisma, ctx, lineId, { paymentId }) {
  const { business } = ctx;
  const line = await prisma.finLedgerBankLine.findFirst({ where: { id: lineId, businessId: business.id } });
  if (!line) throw new HttpError(404, 'Statement line not found', { reason: 'bankLineNotFound' });
  if (paymentId) {
    if (line.amount <= 0) throw new HttpError(422, 'Only a line of money in can confirm a receipt', { reason: 'notMoneyIn' });
    const payment = (await saleReceipts(prisma, business)).find((p) => p.id === paymentId);
    if (!payment) throw new HttpError(404, 'Receipt not found', { reason: 'paymentNotFound' });
    if (payment.bankLine) throw new HttpError(409, 'Already confirmed', { reason: 'alreadyMatched' });
    if (Math.round(payment.value) !== Math.round(line.amount)) throw new HttpError(422, 'The amounts differ', { reason: 'amountDiffers', montantLigne: line.amount, montantReglement: payment.value });
    if (line.matchedPaymentId) throw new HttpError(409, 'This line already confirms another receipt', { reason: 'lineAlreadyMatched' });
  }
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finLedgerBankLine.update({ where: { id: lineId }, data: { matchedPaymentId: paymentId ?? null } });
    await log(tx, ctx, paymentId ? 'ledger.paymentMatched' : 'ledger.paymentUnmatched', lineId, { paymentId: paymentId ?? line.matchedPaymentId });
    return updated;
  });
}

/** The share of the year's sale receipts confirmed by the statement (E164). */
export async function reconciledReceipts(prisma, ctx, { now = new Date() } = {}) {
  const { business } = ctx;
  const year = now.getUTCFullYear();
  const [receipts, statement] = await Promise.all([
    saleReceipts(prisma, business),
    prisma.finLedgerBankLine.count({ where: { businessId: business.id } }),
  ]);
  const ofYear = receipts.filter((p) => new Date(p.receivedAt).getUTCFullYear() === year);
  const total = ofYear.reduce((sum, p) => sum + p.value, 0);
  const confirmed = ofYear.filter((p) => p.bankLine).reduce((sum, p) => sum + p.value, 0);
  const known = statement > 0 && total > 0;
  return computed('E164', known ? confirmed / total : null, {
    inputs: { annee: year, lignes_releve: statement, reglements: ofYear.length, reglements_confirmes: ofYear.filter((p) => p.bankLine).length },
    currency: business.currency,
    now,
  });
}
