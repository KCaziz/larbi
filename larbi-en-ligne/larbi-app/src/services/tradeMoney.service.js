import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { IMPORT_CIRCUITS, SERVICE_CIRCUITS, VERIFY_ROLES } from '../constants/tradePro.js';
import { overpayment, remainingDue } from '../utils/tradeCalc.js';
import { MESSAGE_FORMATS, detectFormat, normalise, parseMessage, sha256Of } from '../utils/tradeMessages.js';
import { checkProof, qualifiedOperation } from './tradeFile.service.js';
import { assertNoBankDetailsIncident, openIncident } from './tradeClose.service.js';

/**
 * plan.txt lot L2 (2026-12-24): the money of the international-trade file (cahier, parts TLI, TLS, RBE, RSE).
 *   - TLI-F004 / TLS-F007 the transfer order: amount, currency, beneficiary account (verified), purpose, fees (OUR, SHA, BEN),
 *     signed by another person than its author, by a signatory in force. An order is never a debit (T-020);
 *   - TLI-F006 / RBE-F007 the flows: only a flow confirmed by a bank advice counts (debit, credit, fee, return); a bank
 *     reference is recorded once — the same advice replayed is the same flow, never a second one (T-022);
 *   - TLI-F007 a return is tied to the debit it returns, never a new sale (T-023, CAL-019);
 *   - the balances: due, paid, remaining, overpayment (CAL-016 to CAL-019), in the currency of the contract; fees apart;
 *   - the allocations of a flow to invoices or charges, never above the flow, with an idempotency key;
 *   - D6 the bank messages imported as text with their hash and their key fields.
 * Amounts are in minor units.
 */
const userOf = (ctx) => ctx.member?.userId ?? null;
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const dayOf = (text) => (text ? new Date(`${text}T00:00:00.000Z`) : null);
const manages = (ctx) => VERIFY_ROLES.includes(ctx.role ?? ctx.member?.role);
export const paysOut = (operation) => IMPORT_CIRCUITS.includes(operation.circuit);
const CHARGE_KINDS = ['fee', 'commission', 'tax', 'deposit'];
const OPEN_ORDERS = ['draft', 'signed', 'sent'];

export const withholdingsOf = (tx, operationId) => tx.finTradeWithholding.findMany({ where: { operationId }, orderBy: { createdAt: 'asc' } });

async function stateOf(tx, operationId, axis) {
  return (await tx.finTradeAxisState.findUnique({ where: { operationId_axis: { operationId, axis } } }))?.state ?? null;
}

/** The validated contract of the file: what is due, in which currency. */
export async function contractOf(tx, operationId, { required = true } = {}) {
  const contract = await tx.finTradeContract.findFirst({ where: { operationId, status: 'validated' }, orderBy: { version: 'desc' } });
  if (!contract && required) throw new HttpError(409, 'The file has no validated contract', { reason: 'contractRequired' });
  return contract;
}

/** CAL-016 to CAL-019: what was paid (or received) net of returns, what remains, the overpayment; fees per currency. */
export function balancesOf(operation, contract, flows, withholdings = []) {
  const main = paysOut(operation) ? 'debit' : 'credit';
  const total = (dir) => flows.filter((f) => f.direction === dir).reduce((s, f) => s + f.amount, 0);
  // CAL-024 / CAL-025: a justified withholding settles its part of the invoice; one only computed settles nothing (T-034).
  const inCurrency = withholdings.filter((w) => !contract || w.currency === contract.currency);
  const withheld = inCurrency.filter((w) => w.status === 'justified').reduce((s, w) => s + w.amount, 0);
  const toJustify = inCurrency.filter((w) => w.status !== 'justified').reduce((s, w) => s + w.amount, 0);
  const net = total(main) - total('return') + withheld;
  const due = contract?.amount ?? null;
  const fees = {};
  for (const f of flows.filter((x) => x.direction === 'fee')) fees[f.currency] = (fees[f.currency] ?? 0) + f.amount;
  return {
    sens: main, devise: contract?.currency ?? operation.currency, du: due, regle: net, retours: total('return'), retenues: withheld, retenuesAJustifier: toJustify,
    reste: due == null ? null : Math.max(0, remainingDue(due, net)), surpaiement: due == null ? 0 : overpayment(due, net),
    frais: Object.entries(fees).map(([devise, montant]) => ({ devise, montant })),
  };
}

// The finance axis follows the confirmed flows (it is a result, never a choice).
function financeState(b) {
  if (b.du == null) return null;
  if (b.regle > b.du) return 'overpaid';
  if (b.regle === b.du && b.regle > 0) return 'paid';
  if (b.retours > 0) return 'returned';
  return b.regle > 0 ? 'partial' : 'unpaid';
}

async function syncFinance(tx, ctx, operation, bankRef) {
  const contract = await contractOf(tx, operation.id, { required: false });
  const flows = await tx.finTradeFlow.findMany({ where: { operationId: operation.id } });
  const b = balancesOf(operation, contract, flows, await withholdingsOf(tx, operation.id));
  const to = financeState(b);
  const row = await tx.finTradeAxisState.findUnique({ where: { operationId_axis: { operationId: operation.id, axis: 'finance' } } });
  if (to && row && row.state !== 'not_applicable' && row.state !== to) {
    await tx.finTradeAxisState.update({ where: { id: row.id }, data: { state: to, since: new Date(), version: { increment: 1 } } });
    await tx.finTradeTransition.create({ data: { operationId: operation.id, axis: 'finance', fromState: row.state, toState: to, actorId: userOf(ctx), reason: 'flows', externalRef: bankRef } });
  }
  // Lot L3: an overpayment is an incident to review (CAL-018); a file fully settled closes its repatriation limits.
  if (b.surpaiement > 0) await openIncident(tx, operation.id, 'overpayment', 'balance', { actorId: userOf(ctx), businessId: ctx.business.id, description: `${b.surpaiement} ${b.devise}` });
  if (['paid', 'overpaid'].includes(to)) await tx.finTradeClock.updateMany({ where: { operationId: operation.id, kind: 'repatriation', closedAt: null }, data: { closedAt: new Date() } });
  if (b.surpaiement > 0) await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.overpayment', objectType: 'operation', objectId: operation.id, details: { surpaiement: b.surpaiement, devise: b.devise } });
  return b;
}

// ---- views -----------------------------------------------------------------------------------------------------------

const orderView = (o) => ({ id: o.id, compte: o.accountId, montant: o.amount, devise: o.currency, motif: o.purpose, frais: o.fees, statut: o.status, document: o.docId, creePar: o.createdById, signePar: o.signedById, signeLe: o.signedAt, envoyeLe: o.sentAt, motifAnnulation: o.cancelReason });
const flowView = (f) => ({
  id: f.id, sens: f.direction, montant: f.amount, devise: f.currency, valeur: iso(f.valueDate), referenceBanque: f.bankRef, uetr: f.uetr, ordre: f.orderId, origine: f.originalFlowId,
  message: f.messageId, cours: f.rate, coursLe: iso(f.rateDate), coursSource: f.rateSource, equivalentDa: f.rate ? Math.round(f.amount * f.rate) : null, preuve: f.docId, note: f.note,
  alloue: (f.allocations ?? []).reduce((s, a) => s + a.amount, 0), allocations: (f.allocations ?? []).map((a) => ({ id: a.id, facture: a.documentId, charge: a.chargeKind, montant: a.amount })),
});
const withholdingView = (w) => ({
  id: w.id, facture: w.documentId, impot: w.tax, devise: w.currency, base: w.baseAmount, montant: w.amount, taux: w.ratePct, note: w.noteRef, noteDocument: w.noteDocId,
  statut: w.status, payeDa: w.paidDa, payeLe: iso(w.paidAt), quittance: w.receiptRef, quittanceDocument: w.receiptDocId, creePar: w.createdById, justifiePar: w.justifiedById, justifieLe: w.justifiedAt,
});
const messageView = (m) => ({ id: m.id, format: m.format, empreinte: m.sha256, champs: m.parsed, lie: m.linkedType ? { type: m.linkedType, id: m.linkedId } : null, importeLe: m.createdAt });

export async function moneyView(prisma, ctx, operation) {
  const [contract, orders, flows, messages] = await Promise.all([
    contractOf(prisma, operation.id, { required: false }),
    prisma.finTradeOrder.findMany({ where: { operationId: operation.id }, orderBy: { createdAt: 'asc' } }),
    prisma.finTradeFlow.findMany({ where: { operationId: operation.id }, include: { allocations: true }, orderBy: [{ valueDate: 'asc' }, { createdAt: 'asc' }] }),
    prisma.finTradeBankMessage.findMany({ where: { businessId: ctx.business.id, operationId: operation.id }, orderBy: { createdAt: 'asc' } }),
  ]);
  const withholdings = await withholdingsOf(prisma, operation.id);
  // The invoices of the file, to allocate a flow or a withholding to (in their own currency when foreign).
  const invoices = await prisma.finBusinessDocument.findMany({
    where: { businessId: ctx.business.id, operationId: operation.id, docType: 'invoice', deletedAt: null, archivedAt: null },
    select: { id: true, number: true, label: true, kind: true, currency: true, amountExcl: true, taxAmount: true, foreignCurrency: true, foreignAmountExcl: true, foreignTaxAmount: true },
    orderBy: { issuedAt: 'asc' },
  });
  return {
    factures: invoices.map((d) => ({
      id: d.id, numero: d.number, libelle: d.label, sens: d.kind, devise: d.foreignCurrency ?? d.currency,
      montant: d.foreignCurrency ? (d.foreignAmountExcl ?? 0) + (d.foreignTaxAmount ?? 0) : d.amountExcl + d.taxAmount,
    })),
    ordres: orders.map(orderView), flux: flows.map(flowView), soldes: balancesOf(operation, contract, flows, withholdings), messages: messages.map(messageView),
    retenues: withholdings.map(withholdingView), retenuesOuvertes: SERVICE_CIRCUITS.includes(operation.circuit) && paysOut(operation),
  };
}

// ---- orders ----------------------------------------------------------------------------------------------------------

/** TLI-F004: an order is prepared once the file is domiciliated (or dispensed), within what may still be transferred. */
export async function addOrder(prisma, ctx, operationId, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  if (!paysOut(operation)) throw new HttpError(422, 'An export receives funds, it orders no transfer', { reason: 'orderNotForExport' });
  if (!['visaed', 'dispensed'].includes(await stateOf(prisma, operationId, 'domiciliation'))) throw new HttpError(409, 'No order before the domiciliation is stamped or dispensed', { reason: 'domiciliationRequired' });
  const contract = await contractOf(prisma, operationId);
  if (body.currency !== contract.currency) throw new HttpError(422, 'The order is in the currency of the contract', { reason: 'currencyMismatch' });
  const account = await prisma.finContactBankAccount.findFirst({ where: { id: body.accountId, businessId: ctx.business.id, contactId: operation.counterpartyId ?? '' } });
  if (!account || account.status !== 'verified') throw new HttpError(422, 'The order goes to a verified account of the counterparty', { reason: 'accountNotVerified' });
  await checkProof(prisma, ctx, body.docId);
  return prisma.$transaction(async (tx) => {
    const flows = await tx.finTradeFlow.findMany({ where: { operationId } });
    const b = balancesOf(operation, contract, flows, await withholdingsOf(tx, operationId));
    const open = await tx.finTradeOrder.findMany({ where: { operationId, status: { in: OPEN_ORDERS } }, select: { id: true, amount: true } });
    const executed = new Set(flows.filter((f) => f.orderId).map((f) => f.orderId));
    const pending = open.filter((o) => !executed.has(o.id)).reduce((s, o) => s + o.amount, 0);
    const transferable = b.reste - pending;
    if (body.amount > transferable) throw new HttpError(409, 'The order exceeds what may still be transferred', { reason: 'overTransferable', transferable: Math.max(0, transferable) });
    const row = await tx.finTradeOrder.create({ data: { operationId, accountId: account.id, amount: body.amount, currency: body.currency, purpose: body.purpose, fees: body.fees, docId: body.docId ?? null, createdById: userOf(ctx) } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.orderCreated', objectType: 'operation', objectId: operationId, details: { orderId: row.id, amount: row.amount } });
    return orderView(row);
  });
}

async function orderOf(tx, operationId, id) {
  const row = await tx.finTradeOrder.findFirst({ where: { id, operationId } });
  if (!row) throw new HttpError(404, 'Order not found', { reason: 'orderNotFound' });
  return row;
}

/** The order is signed by another person than its author, a manager, on behalf of a signatory in force, with the signed copy. */
export async function signOrder(prisma, ctx, operationId, id, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  const row = await orderOf(prisma, operationId, id);
  if (row.status !== 'draft') throw new HttpError(409, 'Only a draft order is signed', { reason: 'orderNotDraft' });
  if (row.createdById === userOf(ctx)) throw new HttpError(409, 'The author of an order does not sign it', { reason: 'fourEyes' });
  if (!manages(ctx)) throw new HttpError(403, 'Only the owner or the finance manager signs an order', { reason: 'notFileManager' });
  const signatory = operation.signatoryId ? await prisma.finTradeSignatory.findUnique({ where: { id: operation.signatoryId } }) : null;
  const now = dayOf(new Date().toISOString().slice(0, 10));
  if (!signatory || signatory.revokedAt || (signatory.validTo && signatory.validTo < now)) throw new HttpError(409, 'The signatory of the file is not in force', { reason: 'signatoryExpired' });
  if (!body.docId) throw new HttpError(422, 'The signed order is attached', { reason: 'proofRequired' });
  await checkProof(prisma, ctx, body.docId);
  return prisma.$transaction(async (tx) => {
    await assertNoBankDetailsIncident(tx, operationId);
    const done = await tx.finTradeOrder.updateMany({ where: { id, status: 'draft' }, data: { status: 'signed', signedById: userOf(ctx), signedAt: new Date(), signatoryId: signatory.id, docId: body.docId } });
    if (done.count !== 1) throw new HttpError(409, 'The order changed meanwhile', { reason: 'staleVersion' });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.orderSigned', objectType: 'operation', objectId: operationId, details: { orderId: id } });
    return orderView(await tx.finTradeOrder.findUnique({ where: { id } }));
  });
}

/** Handed to the bank: still not a debit (T-021). */
export async function sendOrder(prisma, ctx, operationId, id) {
  await qualifiedOperation(prisma, ctx, operationId);
  const row = await orderOf(prisma, operationId, id);
  if (row.status !== 'signed') throw new HttpError(409, 'Only a signed order is handed to the bank', { reason: 'orderNotSigned' });
  return prisma.$transaction(async (tx) => {
    await assertNoBankDetailsIncident(tx, operationId);
    const updated = await tx.finTradeOrder.update({ where: { id }, data: { status: 'sent', sentAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.orderSent', objectType: 'operation', objectId: operationId, details: { orderId: id } });
    return orderView(updated);
  });
}

export async function cancelOrder(prisma, ctx, operationId, id, body) {
  await qualifiedOperation(prisma, ctx, operationId);
  const row = await orderOf(prisma, operationId, id);
  if (!['draft', 'signed', 'sent'].includes(row.status)) throw new HttpError(409, 'This order is already closed', { reason: 'orderClosed' });
  if (await prisma.finTradeFlow.count({ where: { orderId: id } })) throw new HttpError(409, 'A debit was confirmed on this order', { reason: 'orderExecuted' });
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finTradeOrder.update({ where: { id }, data: { status: 'cancelled', cancelReason: body.reason } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.orderCancelled', objectType: 'operation', objectId: operationId, details: { orderId: id, reason: body.reason } });
    return orderView(updated);
  });
}

// ---- flows -----------------------------------------------------------------------------------------------------------

const sameFlow = (row, data) => row.operationId === data.operationId && row.direction === data.direction && row.amount === data.amount && row.currency === data.currency && iso(row.valueDate) === iso(data.valueDate);

/**
 * A flow confirmed by its bank advice (the proof). The same advice replayed returns the flow already recorded; the same
 * bank reference with other figures is refused.
 */
export async function addFlow(prisma, ctx, operationId, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  let fields = { ...body };
  let message = null;
  if (body.messageId) {
    message = await prisma.finTradeBankMessage.findFirst({ where: { id: body.messageId, businessId: ctx.business.id } });
    if (!message) throw new HttpError(422, 'Unknown bank message', { reason: 'messageNotFound' });
    const p = message.parsed ?? {};
    fields = { bankRef: p.reference ?? p.endToEnd, uetr: p.uetr, amount: p.amount, currency: p.currency, valueDate: p.valueDate, ...Object.fromEntries(Object.entries(body).filter(([, v]) => v != null)) };
  }
  const { direction } = fields;
  if (!fields.bankRef || !(fields.amount > 0) || !fields.currency || !fields.valueDate) throw new HttpError(422, 'A flow states its bank reference, amount, currency and value date', { reason: 'flowIncomplete' });
  const out = paysOut(operation);
  if ((direction === 'debit' || direction === 'return') && !out) throw new HttpError(422, 'An export is credited', { reason: 'directionNotForCircuit' });
  if (direction === 'credit' && out) throw new HttpError(422, 'An import is debited', { reason: 'directionNotForCircuit' });
  const contract = direction === 'fee' ? null : await contractOf(prisma, operationId);
  if (contract && fields.currency !== contract.currency) throw new HttpError(422, 'The flow is in the currency of the contract', { reason: 'currencyMismatch' });
  const rateParts = [fields.rate, fields.rateDate, fields.rateSource].filter((v) => v != null && v !== '').length;
  if (rateParts !== 0 && rateParts !== 3) throw new HttpError(422, 'An equivalent in DA states its rate, its date and its source', { reason: 'rateIncomplete' });
  if (!fields.docId) throw new HttpError(422, 'A flow is confirmed by its bank advice', { reason: 'proofRequired' });
  await checkProof(prisma, ctx, fields.docId);
  const data = {
    businessId: ctx.business.id, operationId, direction, amount: fields.amount, currency: fields.currency, valueDate: dayOf(fields.valueDate), bankRef: fields.bankRef, uetr: fields.uetr ?? null,
    orderId: fields.orderId ?? null, originalFlowId: fields.originalFlowId ?? null, messageId: message?.id ?? null, rate: fields.rate ?? null, rateDate: dayOf(fields.rateDate), rateSource: fields.rateSource ?? null,
    docId: fields.docId, note: fields.note ?? null, createdById: userOf(ctx),
  };
  const existing = await prisma.finTradeFlow.findUnique({ where: { businessId_bankRef: { businessId: ctx.business.id, bankRef: data.bankRef } }, include: { allocations: true } });
  if (existing) {
    if (sameFlow(existing, data)) return { flux: flowView(existing), doublon: true };
    throw new HttpError(409, 'This bank reference is already recorded with other figures', { reason: 'bankRefConflict' });
  }
  if (data.orderId) {
    const order = await prisma.finTradeOrder.findFirst({ where: { id: data.orderId, operationId } });
    if (!order || order.status !== 'sent' || direction !== 'debit') throw new HttpError(422, 'A debit executes an order handed to the bank', { reason: 'orderNotSent' });
  }
  return prisma.$transaction(async (tx) => {
    if (direction === 'return') {
      const original = data.originalFlowId ? await tx.finTradeFlow.findFirst({ where: { id: data.originalFlowId, operationId, direction: 'debit' } }) : null;
      if (!original) throw new HttpError(422, 'A return is tied to the debit it returns', { reason: 'originalRequired' });
      const returned = (await tx.finTradeFlow.findMany({ where: { originalFlowId: original.id } })).reduce((s, f) => s + f.amount, 0);
      if (returned + data.amount > original.amount) throw new HttpError(409, 'More is returned than was debited', { reason: 'overReturn' });
    } else data.originalFlowId = null;
    const row = await tx.finTradeFlow.create({ data });
    if (direction === 'return') await openIncident(tx, operationId, 'transfer_returned', `flow:${row.id}`, { actorId: userOf(ctx), businessId: ctx.business.id }); // INC-F007
    if (message) await tx.finTradeBankMessage.update({ where: { id: message.id }, data: { linkedType: 'flow', linkedId: row.id, operationId } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.flowRecorded', objectType: 'operation', objectId: operationId, details: { flowId: row.id, direction, amount: row.amount, bankRef: row.bankRef } });
    const soldes = await syncFinance(tx, ctx, operation, row.bankRef);
    return { flux: flowView({ ...row, allocations: [] }), soldes, doublon: false };
  });
}

/** A flow allocated to invoices or charges, never above its amount; the same key replayed is the same allocation. */
export async function allocateFlow(prisma, ctx, operationId, flowId, body) {
  await qualifiedOperation(prisma, ctx, operationId);
  const flow = await prisma.finTradeFlow.findFirst({ where: { id: flowId, operationId }, include: { allocations: true } });
  if (!flow) throw new HttpError(404, 'Flow not found', { reason: 'flowNotFound' });
  const prior = await prisma.finTradeAllocation.findUnique({ where: { idempotencyKey: body.idempotencyKey } });
  if (prior) {
    if (prior.flowId === flowId && prior.amount === body.amount) return { allocation: { id: prior.id, facture: prior.documentId, charge: prior.chargeKind, montant: prior.amount }, doublon: true };
    throw new HttpError(409, 'This key is already used for another allocation', { reason: 'idempotencyConflict' });
  }
  if (Boolean(body.documentId) === Boolean(body.chargeKind)) throw new HttpError(422, 'An allocation goes to an invoice or to a charge', { reason: 'allocationTarget' });
  if (body.chargeKind && !CHARGE_KINDS.includes(body.chargeKind)) throw new HttpError(422, 'Unknown charge', { reason: 'unknownCharge' });
  if (body.documentId && !(await prisma.finBusinessDocument.count({ where: { id: body.documentId, businessId: ctx.business.id } }))) throw new HttpError(422, 'The invoice is not a document of this organisation', { reason: 'documentNotFound' });
  return prisma.$transaction(async (tx) => {
    const used = (await tx.finTradeAllocation.findMany({ where: { flowId } })).reduce((s, a) => s + a.amount, 0);
    if (used + body.amount > flow.amount) throw new HttpError(409, 'More is allocated than the flow', { reason: 'overAllocated', available: flow.amount - used });
    const row = await tx.finTradeAllocation.create({ data: { flowId, documentId: body.documentId ?? null, chargeKind: body.chargeKind ?? null, amount: body.amount, idempotencyKey: body.idempotencyKey, createdById: userOf(ctx) } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.flowAllocated', objectType: 'operation', objectId: operationId, details: { flowId, allocationId: row.id, amount: row.amount } });
    return { allocation: { id: row.id, facture: row.documentId, charge: row.chargeKind, montant: row.amount }, doublon: false };
  });
}

// ---- bank messages (D6) ----------------------------------------------------------------------------------------------

export async function importMessage(prisma, ctx, operationId, body) {
  await qualifiedOperation(prisma, ctx, operationId);
  const content = normalise(body.content);
  if (!content) throw new HttpError(422, 'The message is empty', { reason: 'messageEmpty' });
  const format = body.format ?? detectFormat(content);
  if (!format || !MESSAGE_FORMATS.includes(format)) throw new HttpError(422, 'The format of the message is not recognised; state it', { reason: 'formatUnknown' });
  const sha256 = sha256Of(content);
  const existing = await prisma.finTradeBankMessage.findUnique({ where: { businessId_sha256: { businessId: ctx.business.id, sha256 } } });
  if (existing) return { message: messageView(existing), doublon: true };
  return prisma.$transaction(async (tx) => {
    const row = await tx.finTradeBankMessage.create({ data: { businessId: ctx.business.id, operationId, format, sha256, content, parsed: parseMessage(format, content), importedById: userOf(ctx) } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.messageImported', objectType: 'operation', objectId: operationId, details: { messageId: row.id, format, sha256 } });
    return { message: messageView(row), doublon: false };
  });
}

// ---- withholdings of an import of services (TLS-F003, F005, F007, F009) -------------------------------------------------

/**
 * TLS-F003: a withholding (or another justified deduction) on a validated tax note, in the currency of the contract; one tax
 * per invoice (T-028: no double tax). The rate is the adviser's, never a default of the application.
 */
export async function addWithholding(prisma, ctx, operationId, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  if (!SERVICE_CIRCUITS.includes(operation.circuit) || !paysOut(operation)) throw new HttpError(422, 'A withholding belongs to an import of services', { reason: 'withholdingNotService' });
  const contract = await contractOf(prisma, operationId);
  if (body.currency !== contract.currency) throw new HttpError(422, 'The withholding is in the currency of the contract', { reason: 'currencyMismatch' });
  if (body.amount > body.baseAmount) throw new HttpError(422, 'A withholding never exceeds its base', { reason: 'withholdingAboveBase' });
  if (body.documentId) {
    const doc = await prisma.finBusinessDocument.findFirst({ where: { id: body.documentId, businessId: ctx.business.id, operationId }, select: { id: true } });
    if (!doc) throw new HttpError(404, 'Invoice not found in this file', { reason: 'documentNotFound' });
  }
  await checkProof(prisma, ctx, body.noteDocId);
  const scope = body.documentId ?? 'contract';
  const same = await prisma.finTradeWithholding.findFirst({ where: { operationId, scope, tax: body.tax } });
  if (same) throw new HttpError(409, 'This tax is already withheld on this invoice', { reason: 'doubleTax' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finTradeWithholding.create({
      data: { operationId, documentId: body.documentId ?? null, scope, tax: body.tax, currency: body.currency, baseAmount: body.baseAmount, amount: body.amount, ratePct: body.ratePct ?? null, noteRef: body.noteRef, noteDocId: body.noteDocId, createdById: userOf(ctx) },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.withholdingAdded', objectType: 'operation', objectId: operationId, details: { withholdingId: row.id, tax: row.tax, amount: row.amount } });
    return withholdingView(row);
  });
}

async function withholdingOf(tx, operationId, id) {
  const row = await tx.finTradeWithholding.findFirst({ where: { id, operationId } });
  if (!row) throw new HttpError(404, 'Withholding not found', { reason: 'withholdingNotFound' });
  return row;
}

/** TLS-F009: justified by the receipt of its payment to the tax office, checked by another person than its author. */
export async function justifyWithholding(prisma, ctx, operationId, id, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  const row = await withholdingOf(prisma, operationId, id);
  if (row.status === 'justified') throw new HttpError(409, 'The withholding is already justified', { reason: 'withholdingJustified' });
  if (row.createdById === userOf(ctx)) throw new HttpError(409, 'The author of a withholding does not justify it', { reason: 'fourEyes' });
  await checkProof(prisma, ctx, body.receiptDocId);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finTradeWithholding.update({
      where: { id }, data: { status: 'justified', paidDa: body.paidDa, paidAt: dayOf(body.paidAt), receiptRef: body.receiptRef, receiptDocId: body.receiptDocId, justifiedById: userOf(ctx), justifiedAt: new Date() },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.withholdingJustified', objectType: 'operation', objectId: operationId, details: { withholdingId: id, receiptRef: body.receiptRef } });
    await syncFinance(tx, ctx, operation, body.receiptRef);
    return withholdingView(updated);
  });
}

/** A withholding still to justify may be withdrawn (a wrong entry); a justified one stays, it settled part of the invoice. */
export async function removeWithholding(prisma, ctx, operationId, id) {
  await qualifiedOperation(prisma, ctx, operationId);
  const row = await withholdingOf(prisma, operationId, id);
  if (row.status === 'justified') throw new HttpError(409, 'A justified withholding is kept', { reason: 'withholdingJustified' });
  return prisma.$transaction(async (tx) => {
    await tx.finTradeWithholding.delete({ where: { id } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.withholdingRemoved', objectType: 'operation', objectId: operationId, details: { withholdingId: id } });
    return { supprime: true };
  });
}
