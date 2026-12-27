import { invoiceMentions } from './finInvoiceMentions.service.js';
import { randomUUID } from 'node:crypto';
import { assertAeOpen } from './finAeClosing.service.js';
import { BUSINESS_BLOCKED_STATEMENTS, BUSINESS_CONTACT_KINDS, BUSINESS_DOCUMENT_KINDS, CASH_BASIS_NOTICE, DEFAULT_COST_NATURE, DOCUMENT_NUMBER_PREFIX, QUOTE_LIKE } from '../constants/finBusiness.js';
import { cashPlan, orderFlows, pilotFigures, stockLots } from './finBusinessPilot.service.js';
import { HttpError } from '../utils/httpError.js';
import { documentFingerprint } from '../utils/documentFingerprint.js';
import { buildBusinessDashboard, creditNotesOf, documentSettlement, documentTotal, foreignTotal, isIssuedInvoice } from './finBusinessView.service.js';
import { invoiceMeasures, salesMeasures } from './finSalesMeasures.service.js';
import { budgetMeasures } from './finBudgetMeasures.service.js';
import { loadProgression } from './finProgressionMeasures.service.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { checkCreditLimit, journalCreditOverride } from './finCustomers.service.js';
import { DEFAULT_REGIME_OF_PUBLIC } from '../constants/finTaxRules.js';
import { neutralise } from '../utils/csvSafe.js';
import { invoiceTracking } from './finMicroLedger.js';

/**
 * L'espace entreprise (P7-02) : accès à la base.
 *
 * Les calculs vivent dans finBusinessView.service.js, sans base ; ici on lit,
 * on écrit, et on refuse ce qui n'a pas de sens — en DISANT pourquoi, ce
 * qu'une violation de contrainte SQL ne saurait pas faire.
 *
 * P13-05, lot A (2026-11-23) : chaque fonction reçoit `ctx`, l'organisation
 * déjà RÉSOLUE et contrôlée (membre actif, rôle, mandat) par
 * `resolveOrganization`. Aucune route ne prend d'identifiant d'organisation
 * dans son adresse : l'organisation vient de l'en-tête et de l'appartenance
 * de la personne, jamais d'un identifiant qu'on pourrait changer.
 * Chaque écriture laisse une ligne au journal de l'organisation.
 *
 * P13-05, lot B (2026-11-23) : le cycle de facturation du client
 * (19_CYCLE_FACTURE) — devis, facture en brouillon puis émise avec son numéro,
 * avoir, relance, export. Un document émis ne se réécrit jamais : il se
 * corrige par un avoir (CNV-02).
 */

const activeFilter = { archivedAt: null, deletedAt: null };

export async function updateBusiness(prisma, ctx, body, ifMatch) {
  // If-Match (DEC-005) : une correction faite sur une version périmée est
  // refusée (412) plutôt que d'écraser celle de quelqu'un d'autre.
  checkVersion(ctx.business, ifMatch);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finBusiness.update({
      where: { id: ctx.business.id },
      // La version s'incrémente à chaque correction : le socle de P6-02 veut une
      // modification traçable, pas un écrasement silencieux.
      data: { ...body, version: { increment: 1 } },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'organisation.updated', objectType: 'organisation', objectId: ctx.business.id, details: { fields: Object.keys(body) } });
    return updated;
  });
}

// ---- tiers ----------------------------------------------------------------

export async function listContacts(prisma, { business }, { kind } = {}) {
  return prisma.finBusinessContact.findMany({
    where: { businessId: business.id, ...(kind ? { kind } : {}), ...activeFilter },
    orderBy: { name: 'asc' },
  });
}

export async function createContact(prisma, ctx, body, { origin = 'declared' } = {}) {
  const { business } = ctx;
  if (!BUSINESS_CONTACT_KINDS.includes(body.kind)) {
    throw new HttpError(422, 'Unknown contact kind', { reason: 'unknownKind' });
  }
  // ECR-0075: a category and a credit limit belong to a client; the limit is a credit decision.
  if ((body.category != null || body.creditLimit != null) && body.kind !== 'client') {
    throw new HttpError(422, 'Only a client has a category and a credit limit', { reason: 'clientOnly' });
  }
  if (body.creditLimit != null && !(ctx.permissions ?? []).includes('customers.credit')) {
    throw new HttpError(403, 'Your role cannot set a credit limit', { reason: 'creditApprovalForbidden' });
  }
  return prisma.$transaction(async (tx) => {
    const contact = await tx.finBusinessContact.create({
      data: { businessId: business.id, ...body, source: origin, status: 'active' },
    });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'contact.created', objectType: 'contact', objectId: contact.id, details: { kind: contact.kind, name: contact.name } });
    return contact;
  });
}

// ---- documents ------------------------------------------------------------

const documentInclude = {
  contact: { select: { id: true, name: true, kind: true, email: true, phone: true, address: true, taxId: true } },
  lines: { orderBy: { position: 'asc' }, select: { id: true, position: true, label: true, quantity: true, unitPrice: true, amount: true } },
  related: { select: { id: true, number: true, docType: true } },
  reminders: { orderBy: { sentAt: 'desc' }, select: { id: true, channel: true, sentAt: true, note: true, nextActionAt: true } },
  // R32-08: the scan of the paper invoice, when one is attached (never its storage key).
  attachment: { select: { id: true, originalName: true, kind: true, sizeBytes: true } },
};

const startOfToday = (now = new Date()) => new Date(now.toISOString().slice(0, 10));
const isExpired = (document, now = new Date()) =>
  QUOTE_LIKE.includes(document.docType) && ['draft', 'sent', 'accepted'].includes(document.state) && Boolean(document.validUntil) && new Date(document.validUntil) < startOfToday(now);

/** R63-05 (MI-20): the three readings of an issued invoice at today's date (client's sheet Factures). */
export function trackingOf(document, settlement, now = new Date()) {
  const disputed = Boolean(document.disputedAt);
  const t = invoiceTracking({ net: settlement.net, settled: settlement.settled - (settlement.refunded ?? 0), dueAt: document.dueAt ?? document.issuedAt, controlAt: now });
  return { ...t, modalite: !document.dueAt || new Date(document.dueAt).getTime() === new Date(document.issuedAt).getTime() ? 'comptant' : 'a_terme', litige: disputed };
}

/** Ce que l'API rend d'un document : la pièce, et ce qui en est DÉDUIT. */
function documentView(document, payments, documents, business = null) {
  const { reminders = [], ...rest } = document;
  const issued = isIssuedInvoice(document);
  return {
    ...rest,
    total: documentTotal(document),
    // L'état de règlement est TOUJOURS déduit, jamais stocké : un document que
    // l'on peut marquer « payé » à la main ment dès que quelqu'un se trompe.
    // Seule une facture émise en a un : un devis n'appelle aucun paiement.
    reglement: issued ? documentSettlement(document, payments, documents) : null,
    avoirs: issued
      ? creditNotesOf(document, documents).map((c) => ({ id: c.id, number: c.number, issuedAt: c.issuedAt, total: documentTotal(c) }))
      : [],
    expire: isExpired(document),
    relances: reminders,
    // Point 16 (24/12): the mentions of a sale invoice that are missing — a warning, never a block.
    mentions: business ? invoiceMentions({ business, document }) : null,
    // R61-1: days late, collected, unpaid and recovered rates of an issued sale invoice (MES of the invoice sheet).
    // R63-05 (MI-20): settlement, due date and delay read separately, with the share still due.
    suivi: issued ? trackingOf(document, documentSettlement(document, payments, documents)) : null,
    mesures: issued && document.kind === 'sale' ? invoiceMeasures(document, documentSettlement(document, payments, documents), { creditNotes: documents, payments }) : null,
    // R25-04: the down payments of its quote, deducted from a final invoice.
    acomptes:
      document.docType === 'invoice' && !document.deposit && document.relatedId
        ? documents.filter((d) => d.deposit && d.relatedId === document.relatedId && d.id !== document.id).map((d) => ({ id: d.id, number: d.number, amountExcl: d.amountExcl, total: documentTotal(d) }))
        : [],
  };
}

export async function listDocuments(prisma, { business }, { kind, docType, from, to } = {}) {
  const documents = await prisma.finBusinessDocument.findMany({
    where: {
      businessId: business.id,
      ...(kind ? { kind } : {}),
      ...(docType ? { docType } : {}),
      ...(from || to ? { issuedAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
      ...activeFilter,
    },
    orderBy: [{ issuedAt: 'desc' }, { createdAt: 'desc' }],
    include: documentInclude,
  });
  // Les avoirs d'une facture comptent pour son solde, quelle que soit la
  // période ou le type demandé.
  const creditNotes = await prisma.finBusinessDocument.findMany({
    where: { businessId: business.id, docType: 'credit_note', ...activeFilter },
  });
  const payments = await prisma.finBusinessPayment.findMany({
    where: { businessId: business.id, documentId: { in: documents.map((d) => d.id) }, ...activeFilter },
  });
  return documents.map((document) => documentView(document, payments, creditNotes, business));
}

async function findDocument(prisma, businessId, id) {
  const document = await prisma.finBusinessDocument.findFirst({ where: { id, businessId, ...activeFilter }, include: { lines: true } });
  if (!document) throw new HttpError(404, 'Document not found', { reason: 'documentNotFound' });
  return document;
}

/**
 * Le numéro suivant d'une séquence de l'organisation (FAC-003) :
 * FAC-2026-0001, DEV-2026-0001, AV-2026-0001. Seuls les documents que
 * l'organisation ÉMET en reçoivent un ; un achat garde celui du fournisseur.
 */
// R63-04 (MI-17, 2026-12-27): the micro-importer has its own internal series, per type and year, on six
// digits (MI-V-2026-000001 for an invoice), distinct from the other activities' numbering.
export const MICRO_IMPORT_SERIES = { invoice: 'MI-V', credit_note: 'MI-AV', quote: 'MI-DV', proforma: 'MI-PF' };
async function nextNumber(tx, businessId, docType, date) {
  const owner = await tx.finBusiness.findUnique({ where: { id: businessId }, select: { publicKey: true } });
  const micro = owner?.publicKey === 'PUB-08' && MICRO_IMPORT_SERIES[docType];
  const prefix = `${micro || DOCUMENT_NUMBER_PREFIX[docType]}-${new Date(date).getUTCFullYear()}-`;
  const taken = await tx.finBusinessDocument.findMany({
    where: { businessId, kind: 'sale', docType, number: { startsWith: prefix } },
    select: { number: true },
  });
  const highest = taken.reduce((max, { number }) => Math.max(max, Number(number.slice(prefix.length)) || 0), 0);
  return `${prefix}${String(highest + 1).padStart(micro ? 6 : 4, '0')}`;
}

/**
 * Deux émissions simultanées peuvent viser le même numéro : l'unicité en base
 * en refuse une, qui est rejouée avec le numéro suivant. Un numéro saisi par
 * la personne n'est jamais rejoué : son doublon est une erreur à lui dire.
 */
async function withFreshNumber(work, numbered) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await work();
    } catch (err) {
      if (err?.code !== 'P2002') throw err;
      if (!numbered || attempt >= 9) throw new HttpError(409, 'This document number already exists', { reason: 'duplicateNumber' });
      // 2026-12-20 (recette en ligne): 8 invoices issued at the same moment, one was refused after 5 tries. A short
      // random pause lets the next try see the numbers just taken.
      await new Promise((resolve) => setTimeout(resolve, 5 + Math.random() * 15 * (attempt + 1)));
    }
  }
}

const linesData = (lines) =>
  lines.map((line, index) => ({
    position: index + 1,
    label: line.label,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    // En centimes entiers, comme tout montant du moteur.
    amount: Math.round(line.quantity * line.unitPrice),
    // Nested in the document's creation: the item is connected, not written as a column.
    ...(line.itemId ? { item: { connect: { id: line.itemId } } } : {}),
  }));

// ---- R25-04 (2026-12-02) : la facture fait bouger le stock ----------------------
// « Facturation sans effet sur le stock » : une ligne peut nommer un article.
// À l'émission, une vente le sort du stock, lot le plus ancien d'abord
// (CNV-16), et le coût de ces lots devient le coût direct de la facture, donc
// sa marge. Un achat fait entrer un lot au coût de la pièce. Un avoir total
// fait le mouvement inverse. Le règlement, lui, alimente la trésorerie comme
// avant : la facture n'est pas un encaissement.

async function assertStockItems(prisma, business, rows) {
  const ids = [...new Set((rows ?? []).map((row) => row.itemId).filter(Boolean))];
  if (ids.length === 0) return;
  const { actionOpenTo } = await import('../constants/finPublicModules.js');
  if (!actionOpenTo('stock.write', business.publicKey ?? null)) throw new HttpError(403, 'This module is not part of this public', { reason: 'moduleNotForPublic', module: 'stock' });
  const found = await prisma.finBusinessItem.count({ where: { id: { in: ids }, businessId: business.id, archivedAt: null } });
  if (found !== ids.length) throw new HttpError(404, 'Item not found', { reason: 'itemNotFound' });
}

/**
 * R63-06 (MI-18, T-28): two people delivering the same lot at the same moment. The item rows are locked for the
 * transaction (SELECT … FOR UPDATE): the second waits, then reads what the first left, and is refused if it is
 * not enough. The stock is never negative.
 */
export async function lockItems(tx, ids) {
  const unique = [...new Set(ids.filter(Boolean))].sort();
  for (const id of unique) await tx.$queryRaw`SELECT id FROM fin_business_items WHERE id = ${id} FOR UPDATE`;
}

/** Draws each item line of a sale from the stock, oldest lot first; returns the cost drawn. */
async function drawSaleFromStock(tx, business, document, lines) {
  const wanted = lines.filter((line) => line.itemId);
  if (wanted.length === 0) return null;
  await lockItems(tx, wanted.map((line) => line.itemId));
  let cost = 0;
  let costKnown = true;
  for (const line of wanted) {
    const moves = await tx.finBusinessStockMove.findMany({ where: { businessId: business.id, itemId: line.itemId }, orderBy: { movedAt: 'asc' } });
    const lots = stockLots(moves).filter((lot) => lot.remaining > 0 && new Date(lot.movedAt) <= new Date(document.issuedAt));
    let left = line.quantity;
    for (const lot of lots) {
      if (left <= 0) break;
      const take = Math.min(left, lot.remaining);
      await tx.finBusinessStockMove.create({
        data: { businessId: business.id, itemId: line.itemId, kind: 'out', quantity: take, movedAt: document.issuedAt, lotId: lot.id, documentId: document.id, note: document.number ? `Facture ${document.number}` : null },
      });
      if (lot.unitCost === null) costKnown = false;
      else cost += take * lot.unitCost;
      left = Math.round((left - take) * 1000) / 1000;
    }
    if (left > 0) {
      const item = await tx.finBusinessItem.findUnique({ where: { id: line.itemId }, select: { name: true } });
      throw new HttpError(422, 'Not enough stock for this invoice', { reason: 'notEnoughStock', item: item?.name ?? null, missing: left });
    }
  }
  return costKnown ? Math.round(cost) : null;
}

/** A purchase brings one lot into the stock, at the cost of the invoice (excluding tax). */
async function receivePurchase(tx, business, document, entry) {
  if (!entry) return;
  await tx.finBusinessStockMove.create({
    data: { businessId: business.id, itemId: entry.itemId, kind: 'in', quantity: entry.quantity, totalCost: document.amountExcl, movedAt: document.issuedAt, lotRef: entry.lotRef ?? document.number ?? null, documentId: document.id },
  });
}

/** A full credit note puts the stock back as it was before its invoice. */
async function reverseStock(tx, business, invoice, credit) {
  const moves = await tx.finBusinessStockMove.findMany({ where: { businessId: business.id, documentId: invoice.id } });
  if (moves.length === 0) return;
  for (const move of moves) {
    if (move.kind === 'out') {
      // The goods come back: a lot of their own, at the cost they left with.
      const lot = move.lotId ? await tx.finBusinessStockMove.findUnique({ where: { id: move.lotId } }) : null;
      const drawn = lot ? await tx.finBusinessStockMove.findMany({ where: { lotId: lot.id } }) : [];
      const [state] = lot ? stockLots([lot, ...drawn]) : [null];
      const unitCost = state?.unitCost ?? null;
      await tx.finBusinessStockMove.create({
        data: { businessId: business.id, itemId: move.itemId, kind: 'in', quantity: move.quantity, totalCost: unitCost === null ? 0 : Math.round(unitCost * move.quantity), movedAt: credit.issuedAt, lotRef: lot?.lotRef ?? null, documentId: credit.id, note: `Retour — avoir ${credit.number ?? ''}`.trim() },
      });
    } else if (move.kind === 'in') {
      // The goods go back to the supplier: what is left of the lot leaves it.
      const drawn = await tx.finBusinessStockMove.findMany({ where: { lotId: move.id } });
      const [state] = stockLots([move, ...drawn]);
      if (state && state.remaining > 0) {
        await tx.finBusinessStockMove.create({
          data: { businessId: business.id, itemId: move.itemId, kind: 'out', quantity: state.remaining, movedAt: credit.issuedAt, lotId: move.id, documentId: credit.id, note: `Retour fournisseur — avoir ${credit.number ?? ''}`.trim() },
        });
      }
    }
  }
}
/**
 * R63-06 (MI-22, T-34): an accepted return brings the units back into stock, each at the cost of the lot it left,
 * never more than the invoice delivered less what earlier returns already brought back.
 */
async function returnUnits(tx, business, invoice, credit, rows) {
  if (invoice.kind !== 'sale') throw new HttpError(422, 'A return of goods applies to a sale here', { reason: 'returnForSalesOnly' });
  await lockItems(tx, rows.map((r) => r.itemId));
  const outs = await tx.finBusinessStockMove.findMany({ where: { businessId: business.id, documentId: invoice.id, kind: 'out' }, orderBy: { movedAt: 'asc' } });
  const credits = await tx.finBusinessDocument.findMany({ where: { businessId: business.id, relatedId: invoice.id, docType: 'credit_note' }, select: { id: true } });
  const back = await tx.finBusinessStockMove.findMany({ where: { businessId: business.id, kind: 'in', documentId: { in: credits.map((c) => c.id) } } });
  let costBack = 0;
  for (const row of rows) {
    const delivered = outs.filter((m) => m.itemId === row.itemId);
    const already = back.filter((m) => m.itemId === row.itemId).reduce((s, m) => s + m.quantity, 0);
    const deliveredQty = delivered.reduce((s, m) => s + m.quantity, 0);
    if (row.quantity > deliveredQty - already + 1e-9) throw new HttpError(422, 'More units returned than delivered', { reason: 'returnExceedsDelivered', itemId: row.itemId, max: Math.round((deliveredQty - already) * 1000) / 1000 });
    // The units come back at the cost they left with, lot by lot, the most recent exit first.
    let left = row.quantity;
    for (const move of [...delivered].reverse()) {
      if (left <= 0) break;
      const take = Math.min(left, move.quantity);
      const lot = move.lotId ? await tx.finBusinessStockMove.findUnique({ where: { id: move.lotId } }) : null;
      const drawn = lot ? await tx.finBusinessStockMove.findMany({ where: { lotId: lot.id } }) : [];
      const [state] = lot ? stockLots([lot, ...drawn]) : [null];
      const unitCost = state?.unitCost ?? null;
      const cost = unitCost === null ? 0 : Math.round(unitCost * take);
      costBack += cost;
      await tx.finBusinessStockMove.create({ data: { businessId: business.id, itemId: row.itemId, kind: 'in', quantity: take, totalCost: cost, movedAt: credit.issuedAt, lotRef: lot?.lotRef ?? null, documentId: credit.id, note: `Retour — avoir ${credit.number}` } });
      left = Math.round((left - take) * 1000) / 1000;
    }
  }
  // The cost of the units back comes off the cost of sales of the invoice, once.
  await tx.finBusinessDocument.update({ where: { id: credit.id }, data: { costExcl: costBack } });
}

const linesTotal = (rows) => rows.reduce((sum, row) => sum + row.amount, 0);

// Under the IFU (general or auto-entrepreneur), the organisation is outside the VAT: its sales carry none
// (manual 11.1 « factures TTC », référentiel J12 / F01). A purchase keeps the VAT it was charged: an expense.
// MI-11: the micro-importer (PUB-08) never invoices VAT, whatever regime it declares.
export const underIfu = (business) => business.publicKey === 'PUB-08' || (business.taxRegime ?? DEFAULT_REGIME_OF_PUBLIC[business.publicKey] ?? null) === 'ifu';
// 2026-12-20 (the client): a ceiling on one document, 100 milliards DA TTC (in centimes). Above it, the amount is a
// typing error (a few zeros too many), not an invoice.
export const MAX_DOCUMENT_AMOUNT = 100_000_000_000 * 100;
function assertDocumentCeiling(amountExcl, taxAmount) {
  if ((amountExcl ?? 0) + (taxAmount ?? 0) > MAX_DOCUMENT_AMOUNT) {
    throw new HttpError(422, 'This amount is above the ceiling of a document', { reason: 'amountTooLarge', plafond: MAX_DOCUMENT_AMOUNT });
  }
}

function assertNoVatUnderIfu(business, kind, taxAmount) {
  if (kind === 'sale' && underIfu(business) && Number(taxAmount ?? 0) > 0) {
    throw new HttpError(422, 'A sale under the IFU carries no VAT', { reason: 'noVatUnderIfu' });
  }
}

/**
 * R63-01 (MI-13, T-20): a supplier invoice already recorded comes back under another file name, or typed a little
 * differently (« FA-001 », « fa 001 », « FA001 »). Same supplier, same year and the same normalised number: it is
 * the same invoice, refused before it doubles the purchase, the debt or the stock.
 */
export const normaliseNumber = (number) =>
  String(number ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/(^|[A-Z])0+(?=\d)/g, '$1');
async function assertSupplierInvoiceNew(prisma, businessId, fields) {
  const year = new Date(fields.issuedAt).getUTCFullYear();
  const key = normaliseNumber(fields.number);
  const same = await prisma.finBusinessDocument.findMany({
    where: { businessId, kind: 'purchase', docType: 'invoice', contactId: fields.contactId ?? null, issuedAt: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) }, ...activeFilter },
    select: { id: true, number: true },
  });
  const twin = same.find((d) => normaliseNumber(d.number) === key);
  if (twin) throw new HttpError(409, 'This supplier invoice is already recorded', { reason: 'duplicateSupplierInvoice', documentId: twin.id, number: twin.number });
}

/**
 * R63-04 (MI-19): « Comptant » (the default) is due the day of the invoice; « À terme » needs its due date, after
 * the invoice. Neither says anything about payment: an unpaid cash sale stays due.
 */
function applyTerms(fields, modalite, docType) {
  if (!modalite || docType !== 'invoice') return;
  if (modalite === 'comptant') {
    if (fields.dueAt && new Date(fields.dueAt).getTime() !== new Date(fields.issuedAt).getTime()) throw new HttpError(422, 'A cash invoice is due the day it is issued', { reason: 'cashDueToday' });
    fields.dueAt = fields.issuedAt;
  } else if (!fields.dueAt || new Date(fields.dueAt) <= new Date(fields.issuedAt)) {
    throw new HttpError(422, 'An invoice on terms needs its due date, after the invoice', { reason: 'termDueRequired' });
  }
}

async function assertNumberFree(prisma, businessId, kind, docType, number) {
  const existing = await prisma.finBusinessDocument.findFirst({ where: { businessId, kind, docType, number } });
  if (existing) throw new HttpError(409, 'This document number already exists', { reason: 'duplicateNumber' });
}

export async function createDocument(prisma, ctx, body, { creditCheck = false, origin = 'declared' } = {}) {
  const { business } = ctx;
  // `stockMoved` (internal, never from a request: the route's schema is strict): the goods already left the
  // stock with their delivery (Lot Q, ECR-0262) — the invoice must not draw them a second time.
  const { docType = 'invoice', draft = false, lines, reglement, exchange, stockEntry, stockMoved = false, approbationPlafond = false, modalite, ...fields } = body;
  // AE correctifs T11: nothing is recorded in a closed year of an auto-entrepreneur.
  if (!draft) await assertAeOpen(prisma, business, fields.issuedAt, reglement?.receivedAt);
  if (!BUSINESS_DOCUMENT_KINDS.includes(fields.kind)) {
    throw new HttpError(422, 'Unknown document kind', { reason: 'unknownKind' });
  }
  assertNoVatUnderIfu(business, fields.kind, fields.taxAmount);
  // La devise du document est celle de l'entreprise : le moteur ne convertit
  // jamais sans taux daté, et un tableau de bord mêlant deux devises ne
  // pourrait additionner rien du tout. Le refus le dit, plutôt que de laisser
  // une contrainte SQL parler à sa place.
  // Lot D bis (FAC-013, FAC-014) : une facture dans une autre devise est
  // acceptée AVEC son cours daté. Elle garde sa devise et ses montants ; ce que
  // le moteur additionne est sa contre-valeur à ce cours. Sans cours, rien
  // n'est émis (« règle absente : aucune émission »).
  let foreign = null;
  if (fields.currency !== business.currency) {
    if (!exchange) {
      throw new HttpError(422, 'A document in another currency needs its dated rate', { reason: 'rateRequired', expected: business.currency });
    }
    if (docType !== 'invoice' || draft) throw new HttpError(422, 'Only an issued invoice is in another currency', { reason: 'foreignInvoiceOnly' });
    if (reglement) throw new HttpError(422, 'A foreign-currency invoice is paid with its own rate', { reason: 'foreignPaidSeparately' });
    if (fields.kind === 'sale' && !fields.contactId) throw new HttpError(422, 'An export invoice names its client', { reason: 'clientRequired' });
    if (new Date(exchange.rateDate) > new Date(fields.issuedAt)) throw new HttpError(422, 'The rate cannot be later than the invoice', { reason: 'rateAfterIssue' });
    foreign = { ...exchange, currency: fields.currency };
    fields.currency = business.currency;
  }
  // FAC-001 : un devis s'adresse à un client et dit ce qu'il propose.
  if (QUOTE_LIKE.includes(docType) && !fields.contactId) throw new HttpError(422, 'A quote needs its client', { reason: 'clientRequired' });
  if (QUOTE_LIKE.includes(docType) && !lines) throw new HttpError(422, 'A quote needs its lines', { reason: 'linesRequired' });
  // Un achat est une pièce REÇUE : elle a déjà son numéro, celui du
  // fournisseur, et n'a pas de brouillon.
  if (fields.kind === 'purchase' && !fields.number) throw new HttpError(422, 'A purchase keeps its supplier number', { reason: 'supplierNumberRequired' });
  if (fields.kind === 'purchase' && draft) throw new HttpError(422, 'A purchase is received, not drafted', { reason: 'purchaseIsReceived' });
  if (fields.contactId) await assertContactBelongs(prisma, business.id, fields.contactId, fields.kind);
  if (fields.number) await assertNumberFree(prisma, business.id, fields.kind, docType, fields.number);
  if (fields.kind === 'purchase' && docType === 'invoice') await assertSupplierInvoiceNew(prisma, business.id, fields);
  applyTerms(fields, modalite, docType);
  // R25-04: the items a line sells, and what a purchase brings in, are the organisation's.
  if (stockEntry && fields.kind !== 'purchase') throw new HttpError(422, 'Only a purchase brings goods in', { reason: 'stockEntryPurchaseOnly' });
  await assertStockItems(prisma, business, [...(lines ?? []), ...(stockEntry ? [stockEntry] : [])]);
  if (fields.operationId) {
    const operation = await prisma.finBusinessOperation.findFirst({ where: { id: fields.operationId, businessId: business.id } });
    if (!operation) throw new HttpError(404, 'Operation not found', { reason: 'operationNotFound' });
  }
  // Lot C : une famille de dépense classe un achat, et sa nature (fixe ou
  // variable) vient de la famille quand la personne ne la précise pas.
  if (fields.ifuNature && fields.kind !== 'sale') throw new HttpError(422, 'Only a sale has an IFU nature', { reason: 'ifuNatureForSales' });
  if ((fields.category || fields.costNature) && fields.kind !== 'purchase') {
    throw new HttpError(422, 'Only a purchase has an expense family', { reason: 'categoryForPurchases' });
  }
  if (fields.category && !fields.costNature) fields.costNature = DEFAULT_COST_NATURE[fields.category];
  // « Payée comptant » : la pièce et son règlement complet, en un seul geste
  // (une dépense de caisse, une vente au comptant). Seulement pour une pièce émise.
  if (reglement && (docType !== 'invoice' || draft)) {
    throw new HttpError(422, 'Only an issued invoice is paid', { reason: 'notIssued' });
  }
  if (reglement && new Date(reglement.receivedAt) < new Date(fields.issuedAt)) {
    throw new HttpError(422, 'A payment cannot predate its document', { reason: 'paymentBeforeIssue' });
  }

  const state = QUOTE_LIKE.includes(docType) ? 'draft' : draft ? 'draft' : 'issued';
  // ECR-0075: an invoice issued on credit to a client may not take it beyond its limit without an approval.
  let creditOverride = null;
  if (creditCheck && docType === 'invoice' && state === 'issued' && fields.kind === 'sale' && fields.contactId && !reglement) {
    const total = (lines ? linesTotal(linesData(lines)) : fields.amountExcl ?? 0) + (fields.taxAmount ?? 0);
    creditOverride = await checkCreditLimit(prisma, ctx, { contactId: fields.contactId, amount: foreign ? Math.round(total * foreign.rate) : total, approved: approbationPlafond });
  }
  // Une facture en brouillon attend son numéro jusqu'à l'émission ; un devis
  // en a un dès sa création (il s'envoie, il s'exporte).
  const numbered = !fields.number && !(docType === 'invoice' && state === 'draft');
  let rows = lines ? linesData(lines) : null;
  let amounts = rows ? { amountExcl: linesTotal(rows) } : {};
  if (foreign) {
    const foreignExcl = rows ? linesTotal(rows) : fields.amountExcl;
    const foreignTax = fields.taxAmount ?? 0;
    const at = (value) => Math.round(value * foreign.rate);
    if (rows) rows = rows.map((row) => ({ ...row, unitPrice: at(row.unitPrice), amount: at(row.amount) }));
    amounts = {
      amountExcl: rows ? linesTotal(rows) : at(foreignExcl),
      taxAmount: at(foreignTax),
      foreignCurrency: foreign.currency,
      foreignAmountExcl: foreignExcl,
      foreignTaxAmount: foreignTax,
      bookingRate: foreign.rate,
      rateDate: foreign.rateDate,
      rateSource: foreign.rateSource ?? null,
    };
  }
  assertDocumentCeiling(amounts.amountExcl ?? fields.amountExcl, amounts.taxAmount ?? fields.taxAmount);

  return withFreshNumber(
    () =>
      prisma.$transaction(async (tx) => {
        const number = fields.number ?? (numbered ? await nextNumber(tx, business.id, docType, fields.issuedAt) : null);
        let document = await tx.finBusinessDocument.create({
          data: {
            businessId: business.id,
            ...fields,
            number,
            docType,
            state,
            ...amounts,
            ...(rows ? { lines: { create: rows } } : {}),
            // ECR-0193: what came from an imported file says so.
            source: origin,
            status: 'active',
          },
        });
        // R25-04: an issued invoice moves the stock now; a draft or a quote waits.
        if (docType === 'invoice' && state === 'issued') {
          if (document.kind === 'sale' && rows && !stockMoved) {
            const drawnCost = await drawSaleFromStock(tx, business, document, lines ?? []);
            if (drawnCost !== null && fields.costExcl === undefined) document = await tx.finBusinessDocument.update({ where: { id: document.id }, data: { costExcl: drawnCost } });
          }
          if (document.kind === 'purchase') await receivePurchase(tx, business, document, stockEntry);
        }
        const action = QUOTE_LIKE.includes(docType) ? 'quote.created' : state === 'draft' ? 'invoice.drafted' : 'document.created';
        await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action, objectType: 'document', objectId: document.id, details: { kind: document.kind, number: document.number } });
        await journalCreditOverride(tx, ctx, creditOverride, document.id, document.number);
        if (reglement) {
          const total = documentTotal(document);
          if (reglement.value && reglement.value > total) throw new HttpError(422, 'This payment exceeds what is still due', { reason: 'overpayment', outstanding: total });
          if (total > 0) {
            const payment = await tx.finBusinessPayment.create({
              data: { businessId: business.id, documentId: document.id, value: reglement.value ?? total, currency: document.currency, receivedAt: reglement.receivedAt, method: reglement.method ?? null, source: 'declared', status: 'active' },
            });
            await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'payment.created', objectType: 'payment', objectId: payment.id, details: { document: document.number } });
            await linkedMovement(tx, business, document, payment);
          }
        }
        return document;
      }),
    numbered,
  );
}

/**
 * Un tiers appartient à l'entreprise, et son sens correspond au document : une
 * vente va à un client, un achat vient d'un fournisseur. Sans cette règle, le
 * total des créances clients compterait des fournisseurs.
 */
async function assertContactBelongs(prisma, businessId, contactId, documentKind) {
  const contact = await prisma.finBusinessContact.findFirst({ where: { id: contactId, businessId, ...activeFilter } });
  if (!contact) throw new HttpError(404, 'Contact not found', { reason: 'contactNotFound' });
  const expected = documentKind === 'sale' ? 'client' : 'supplier';
  if (contact.kind !== expected) {
    throw new HttpError(422, 'This contact does not match the document kind', {
      reason: 'contactKindMismatch',
      expected,
    });
  }
}

const isEditable = (document) =>
  (document.docType === 'invoice' && document.state === 'draft') || (QUOTE_LIKE.includes(document.docType) && ['draft', 'sent'].includes(document.state));

/**
 * Corriger un brouillon (facture en brouillon, devis pas encore accepté). Une
 * pièce émise ne se réécrit pas : elle se corrige par un avoir (CNV-02). Seul
 * son coût direct, qui n'est pas sur la pièce, peut toujours être complété.
 */
export async function updateDocument(prisma, ctx, id, body, ifMatch) {
  const { business } = ctx;
  const document = await findDocument(prisma, business.id, id);
  checkVersion(document, ifMatch);
  const fields = Object.keys(body);
  if (!isEditable(document) && fields.some((field) => field !== 'costExcl')) {
    throw new HttpError(409, 'An issued document is corrected by a credit note', { reason: 'documentIsFinal' });
  }
  if (body.contactId) await assertContactBelongs(prisma, business.id, body.contactId, document.kind);
  if ('taxAmount' in body) assertNoVatUnderIfu(business, document.kind, body.taxAmount);
  const merged = { ...document, ...body };
  if ((merged.dueAt && merged.dueAt < merged.issuedAt) || (merged.validUntil && merged.validUntil < merged.issuedAt)) {
    throw new HttpError(422, 'A due or validity date cannot precede the issue date', { reason: 'datesOutOfOrder' });
  }
  const { lines, ...rest } = body;
  const rows = lines ? linesData(lines) : null;
  assertDocumentCeiling(rows ? linesTotal(rows) : body.amountExcl ?? document.amountExcl, body.taxAmount ?? document.taxAmount);
  if (QUOTE_LIKE.includes(document.docType) && body.contactId === null) throw new HttpError(422, 'A quote needs its client', { reason: 'clientRequired' });

  return prisma.$transaction(async (tx) => {
    if (rows) await tx.finBusinessDocumentLine.deleteMany({ where: { documentId: document.id } });
    // Un document qui avait des lignes garde un hors taxe qui en est la somme.
    if (body.amountExcl !== undefined && document.lines.length > 0 && !rows) {
      await tx.finBusinessDocumentLine.deleteMany({ where: { documentId: document.id } });
    }
    const updated = await tx.finBusinessDocument.update({
      where: { id: document.id },
      data: {
        ...rest,
        ...(rows ? { amountExcl: linesTotal(rows), lines: { create: rows } } : {}),
        version: { increment: 1 },
      },
    });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'document.updated', objectType: 'document', objectId: document.id, details: { number: document.number, fields } });
    return updated;
  });
}

/** Abandonner un brouillon. Il est archivé, pas effacé : le journal y renvoie. */
export async function discardDocument(prisma, ctx, id) {
  const { business } = ctx;
  const document = await findDocument(prisma, business.id, id);
  if (document.state !== 'draft') {
    throw new HttpError(409, 'An issued document is corrected by a credit note', { reason: 'documentIsFinal' });
  }
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessDocument.update({ where: { id: document.id }, data: { archivedAt: new Date(), version: { increment: 1 } } });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'document.discarded', objectType: 'document', objectId: document.id, details: { docType: document.docType, number: document.number } });
  });
}

// Les étapes du cycle : d'où l'on part, où l'on arrive (19_CYCLE_FACTURE).
const TRANSITIONS = {
  envoyer: { docType: 'quote', from: ['draft'], to: 'sent', action: 'quote.sent' },
  accepter: { docType: 'quote', from: ['draft', 'sent'], to: 'accepted', action: 'quote.accepted' },
  refuser: { docType: 'quote', from: ['draft', 'sent'], to: 'refused', action: 'quote.refused' },
  facturer: { docType: 'quote', from: ['accepted'], to: 'invoiced', action: 'quote.invoiced' },
  emettre: { docType: 'invoice', from: ['draft'], to: 'issued', action: 'invoice.issued' },
};
export const DOCUMENT_TRANSITIONS = Object.keys(TRANSITIONS);

/**
 * Faire avancer un document dans son cycle. Le changement d'état est
 * CONDITIONNEL en base (état et version attendus) : deux clics simultanés ne
 * facturent pas deux fois le même devis (« jamais d'impact à double »).
 */
export async function moveDocument(prisma, ctx, id, step, body = {}, ifMatch) {
  const { business } = ctx;
  const rule = TRANSITIONS[step];
  const document = await findDocument(prisma, business.id, id);
  checkVersion(document, ifMatch);
  const sameType = rule.docType === 'quote' ? QUOTE_LIKE.includes(document.docType) : document.docType === rule.docType;
  if (!sameType || !rule.from.includes(document.state)) {
    throw new HttpError(409, 'This step does not apply to this document now', { reason: 'invalidTransition', state: document.state });
  }
  // FAC-002 : un devis expiré ne s'accepte plus.
  if (step === 'accepter' && isExpired(document)) throw new HttpError(409, 'This quote has expired', { reason: 'quoteExpired' });

  const issuedAt = body.issuedAt ?? (step === 'facturer' ? startOfToday() : document.issuedAt);
  const dueAt = body.dueAt === undefined ? document.dueAt : body.dueAt;
  if (dueAt && dueAt < issuedAt) throw new HttpError(422, 'A due date cannot precede the issue date', { reason: 'datesOutOfOrder' });

  const claim = async (tx, extra = {}) => {
    const { count } = await tx.finBusinessDocument.updateMany({
      where: { id: document.id, state: document.state, version: document.version },
      data: { state: rule.to, ...extra, version: { increment: 1 } },
    });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'stateChanged' });
  };

  if (step === 'facturer') {
    // Le devis accepté devient une facture EN BROUILLON, avec ses lignes : elle
    // se relit avant d'être émise et de créer la créance (FAC-002 → FAC-003).
    // R25-04: the down payments already invoiced on this quote are deducted.
    const deposits = await prisma.finBusinessDocument.findMany({ where: { businessId: business.id, relatedId: document.id, deposit: true, docType: 'invoice', state: 'issued', ...activeFilter } });
    const depositExcl = deposits.reduce((sum, d) => sum + d.amountExcl, 0);
    const depositTax = deposits.reduce((sum, d) => sum + d.taxAmount, 0);
    return prisma.$transaction(async (tx) => {
      await claim(tx);
      const invoice = await tx.finBusinessDocument.create({
        data: {
          businessId: business.id,
          kind: 'sale',
          docType: 'invoice',
          state: 'draft',
          number: null,
          relatedId: document.id,
          contactId: document.contactId,
          label: document.label,
          issuedAt,
          dueAt,
          amountExcl: Math.max(0, document.amountExcl - depositExcl),
          taxAmount: Math.max(0, document.taxAmount - depositTax),
          costExcl: document.costExcl,
          currency: document.currency,
          note: document.note,
          // The lines of the quote; the down payments are deducted from the
          // amounts and listed with the invoice (`acomptes`), never as a negative line.
          lines: { create: document.lines.map(({ position, label, quantity, unitPrice, amount, itemId }) => ({ position, label, quantity, unitPrice, amount, ...(itemId ? { item: { connect: { id: itemId } } } : {}) })) },
          source: 'declared',
          status: 'active',
        },
      });
      await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: rule.action, objectType: 'document', objectId: document.id, details: { number: document.number, invoice: invoice.id } });
      return invoice;
    });
  }

  if (step === 'emettre') {
    const numbered = !document.number;
    // ECR-0075: issuing a draft sale creates the debt — the client's limit is checked now.
    const creditOverride = document.kind === 'sale' ? await checkCreditLimit(prisma, ctx, { contactId: document.contactId, amount: documentTotal(document), approved: body.approbationPlafond === true }) : null;
    return withFreshNumber(
      () =>
        prisma.$transaction(async (tx) => {
          // Le numéro arrive AVEC l'émission : une facture émise sans numéro
          // n'existe pas, même un instant.
          const number = document.number ?? (await nextNumber(tx, business.id, 'invoice', issuedAt));
          await claim(tx, { number, issuedAt, dueAt });
          let issued = await tx.finBusinessDocument.findUnique({ where: { id: document.id } });
          // R25-04: the sale leaves the stock the day it is issued, and its cost becomes the invoice's.
          if (issued.kind === 'sale' && document.lines?.length) {
            const drawnCost = await drawSaleFromStock(tx, business, issued, document.lines);
            if (drawnCost !== null && issued.costExcl === null) issued = await tx.finBusinessDocument.update({ where: { id: document.id }, data: { costExcl: drawnCost } });
          }
          // RGL-0023 (24/12): the issued invoice is sealed in the journal (append-only, dated): its content fingerprint.
          const sealed = await tx.finBusinessDocument.findUnique({ where: { id: document.id }, include: { lines: true } });
          await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: rule.action, objectType: 'document', objectId: document.id, details: { number, fingerprint: documentFingerprint(sealed) } });
          await journalCreditOverride(tx, ctx, creditOverride, document.id, number);
          return issued;
        }),
      numbered,
    );
  }

  return prisma.$transaction(async (tx) => {
    await claim(tx);
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: rule.action, objectType: 'document', objectId: document.id, details: { number: document.number } });
    return tx.finBusinessDocument.findUnique({ where: { id: document.id } });
  });
}

/**
 * Un avoir (FAC-007) : il corrige une facture émise sans la toucher. Jamais au
 * delà de ce qu'elle vaut encore, déduction faite des avoirs déjà émis ; s'il
 * dépasse ce qui reste dû parce qu'elle est déjà réglée, l'excédent est « à
 * rembourser » au client (E014), pas effacé.
 */
export async function createCreditNote(prisma, ctx, invoiceId, body) {
  const { business } = ctx;
  const invoice = await findDocument(prisma, business.id, invoiceId);
  if (!isIssuedInvoice(invoice)) throw new HttpError(409, 'A credit note corrects an issued invoice', { reason: 'notIssued' });
  await assertAeOpen(prisma, business, body.issuedAt);
  if (new Date(body.issuedAt) < new Date(invoice.issuedAt)) {
    throw new HttpError(422, 'A credit note cannot predate its invoice', { reason: 'creditBeforeInvoice' });
  }
  if (invoice.kind === 'purchase' && !body.number) throw new HttpError(422, 'A supplier credit note keeps its number', { reason: 'supplierNumberRequired' });
  if (body.number) await assertNumberFree(prisma, business.id, invoice.kind, 'credit_note', body.number);

  const previous = await prisma.finBusinessDocument.findMany({ where: { businessId: business.id, docType: 'credit_note', relatedId: invoice.id, ...activeFilter } });
  // FAC-016 : l'avoir d'une facture en devise est dans cette devise, au cours
  // de la facture, sans la modifier.
  const valueOf = invoice.foreignCurrency ? foreignTotal : documentTotal;
  const remaining = valueOf(invoice) - previous.reduce((sum, c) => sum + valueOf(c), 0);
  const amount = body.amountExcl + (body.taxAmount ?? 0);
  if (amount > remaining) {
    throw new HttpError(422, 'A credit note cannot exceed what the invoice is still worth', { reason: 'creditExceedsInvoice', max: remaining });
  }
  const at = (value) => (invoice.foreignCurrency ? Math.round(value * invoice.bookingRate) : value);
  const foreignFields = invoice.foreignCurrency
    ? { foreignCurrency: invoice.foreignCurrency, foreignAmountExcl: body.amountExcl, foreignTaxAmount: body.taxAmount ?? 0, bookingRate: invoice.bookingRate, rateDate: invoice.rateDate, rateSource: invoice.rateSource }
    : {};

  const numbered = !body.number;
  return withFreshNumber(
    () =>
      prisma.$transaction(async (tx) => {
        const number = body.number ?? (await nextNumber(tx, business.id, 'credit_note', body.issuedAt));
        const credit = await tx.finBusinessDocument.create({
          data: {
            creditReason: body.motif ?? null,
            businessId: business.id,
            kind: invoice.kind,
            docType: 'credit_note',
            state: 'issued',
            number,
            relatedId: invoice.id,
            contactId: invoice.contactId,
            label: body.label ?? invoice.label,
            issuedAt: body.issuedAt,
            amountExcl: at(body.amountExcl),
            taxAmount: at(body.taxAmount ?? 0),
            currency: invoice.currency,
            ...foreignFields,
            note: body.note ?? null,
            source: 'declared',
            status: 'active',
          },
        });
        await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'creditNote.issued', objectType: 'document', objectId: credit.id, details: { number, invoice: invoice.number } });
        // R25-04: a credit note for everything the invoice was still worth puts its goods back.
        // R63-06 (MI-22): a discount never moves goods; a return brings back exactly the units it names.
        if (body.motif === 'retour') await returnUnits(tx, business, invoice, credit, body.retour);
        else if (!body.motif && amount === remaining && previous.length === 0) await reverseStock(tx, business, invoice, credit);
        return credit;
      }),
    numbered,
  );
}

// ---- règlements -----------------------------------------------------------

// R32-09 (2026-12-05, the client's « compte spécial professionnel », answered « lien avec un compte perso »):
// when the owner linked one of their personal accounts to the organisation, every payment of an invoice is
// written there too — a sale received is an income, a purchase paid an expense — in the same database
// transaction as the payment. Choices flagged in REGLES_METIER RM-117: the categories « Autre revenu » and
// « Autre dépense variable » (the person can recategorise); nothing is written when the account is
// archived, in another currency than the payment, or when the payment is dated in the future.
const LINKED_CATEGORY = { sale: 'income.autre_revenu', purchase: 'variable.autre_depense_variable' };
async function linkedMovement(tx, business, document, payment) {
  const own = await tx.finBusiness.findUnique({ where: { id: business.id }, select: { linkedAccountId: true, name: true, tradeName: true } });
  if (!own?.linkedAccountId) return null;
  const account = await tx.finAccount.findFirst({ where: { id: own.linkedAccountId, archivedAt: null, deletedAt: null }, select: { id: true, userId: true, currency: true } });
  if (!account || account.currency !== payment.currency || new Date(payment.receivedAt) > new Date()) return null;
  const category = await tx.finCategory.findFirst({ where: { key: LINKED_CATEGORY[document.kind], userId: null }, select: { id: true } });
  const sale = document.kind === 'sale';
  const row = await tx.finTransaction.create({
    data: {
      userId: account.userId,
      kind: sale ? 'income' : 'expense',
      accountId: account.id,
      value: payment.value,
      currency: payment.currency,
      occurredAt: payment.receivedAt,
      categoryId: category?.id ?? null,
      note: `${sale ? 'Encaissement' : 'Paiement'} ${document.number ?? ''} — ${own.tradeName || own.name}`.replace(/\s+/g, ' ').slice(0, 300),
      source: 'document',
      sourceRef: `business-payment:${payment.id}`,
      status: 'real',
    },
    select: { id: true },
  });
  return row.id;
}

async function settlementOf(prisma, businessId, document) {
  const credits = await prisma.finBusinessDocument.findMany({ where: { businessId, docType: 'credit_note', relatedId: document.id, ...activeFilter } });
  // The refunds paid on its credit notes count too (2026-12-20).
  const payments = await prisma.finBusinessPayment.findMany({ where: { businessId, documentId: { in: [document.id, ...credits.map((c) => c.id)] }, ...activeFilter } });
  return documentSettlement(document, payments, credits);
}

async function createRefund(prisma, ctx, credit, body, sourceRef = null) {
  const { business } = ctx;
  const invoice = await findDocument(prisma, business.id, credit.relatedId);
  if (invoice.foreignCurrency || body.rate || body.rateDate) throw new HttpError(422, 'A refund in another currency is not supported', { reason: 'rateNotApplicable' });
  if (body.currency !== invoice.currency) throw new HttpError(422, 'A payment uses the currency of its document', { reason: 'currencyMismatch', expected: invoice.currency });
  if (new Date(body.receivedAt) < new Date(credit.issuedAt)) throw new HttpError(422, 'A refund cannot predate its credit note', { reason: 'paymentBeforeIssue' });
  const settlement = await settlementOf(prisma, business.id, invoice);
  const refundable = Math.max(0, -settlement.outstanding);
  if (body.value > refundable) throw new HttpError(422, 'This refund exceeds what is owed back', { reason: 'refundTooLarge', outstanding: refundable });
  return prisma.$transaction(async (tx) => {
    const payment = await tx.finBusinessPayment.create({ data: { businessId: business.id, documentId: credit.id, ...body, source: 'declared', sourceRef, status: 'active' } });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'payment.created', objectType: 'payment', objectId: payment.id, details: { document: credit.number, refund: true } });
    return { ...payment, linkedTransactionId: null };
  });
}

/**
 * AE correctifs §3 (2026-12-20): « paiement confirmé une seule fois par ID et référence rapprochée ; ne pas compter le
 * relevé importé et le paiement manuel comme deux flux ». A payment may carry its bank reference (virement, chèque…):
 * the same reference is refused a second time.
 */
async function assertNewReference(prisma, businessId, sourceRef) {
  const used = await prisma.finBusinessPayment.findFirst({ where: { businessId, sourceRef, status: 'active', archivedAt: null, deletedAt: null }, select: { id: true, documentId: true } });
  if (used) throw new HttpError(409, 'This reference is already recorded', { reason: 'duplicatePayment', paymentId: used.id, documentId: used.documentId });
}
const referenceRef = (reference) => (reference && reference.trim() ? `ref:${reference.trim()}` : null);

export async function createPayment(prisma, ctx, documentId, body) {
  const { reference, ...rest } = body;
  const sourceRef = referenceRef(reference);
  if (sourceRef) await assertNewReference(prisma, ctx.business.id, sourceRef);
  return paymentOf(prisma, ctx, documentId, rest, sourceRef);
}

/**
 * AE correctifs §3 (2026-12-20): « un règlement peut couvrir plusieurs factures ; somme des affectations ≤ montant ».
 * One payment received (or made) shared between several invoices: every share is checked against what its invoice
 * still owes before anything is recorded, then one settlement per invoice, all bearing the same reference.
 */
export async function createGroupedPayment(prisma, ctx, body) {
  const { business } = ctx;
  const { allocations, reference, value, ...common } = body;
  const ownRef = referenceRef(reference);
  if (ownRef) await assertNewReference(prisma, business.id, ownRef);
  const kinds = new Set();
  const contacts = new Set();
  for (const a of allocations) {
    const document = await findDocument(prisma, business.id, a.documentId);
    contacts.add(document.contactId ?? null);
    if (!isIssuedInvoice(document) || document.foreignCurrency) throw new HttpError(409, 'Only an issued invoice in the organisation currency is shared in a payment', { reason: 'notIssued', documentId: a.documentId });
    if (common.currency !== document.currency) throw new HttpError(422, 'A payment uses the currency of its document', { reason: 'currencyMismatch', expected: document.currency });
    if (new Date(common.receivedAt) < new Date(document.issuedAt)) throw new HttpError(422, 'A payment cannot predate its document', { reason: 'paymentBeforeIssue', documentId: a.documentId });
    const settlement = await settlementOf(prisma, business.id, document);
    if (a.value > settlement.outstanding) throw new HttpError(422, 'This payment exceeds what is still due', { reason: 'overpayment', documentId: a.documentId, outstanding: settlement.outstanding });
    kinds.add(document.kind);
  }
  if (kinds.size > 1) throw new HttpError(422, 'A payment is either received or made', { reason: 'mixedDirections' });
  // R63-05 (MI-21): « un paiement peut solder plusieurs pièces du même tiers et de la même devise ».
  if (contacts.size > 1) throw new HttpError(422, 'A payment settles the documents of one third party', { reason: 'mixedThirdParties' });
  const allocated = allocations.reduce((sum, a) => sum + a.value, 0);
  const left = value - allocated;
  const [contactId] = [...contacts];
  if (left > 0 && !contactId) throw new HttpError(422, 'An advance belongs to a named third party', { reason: 'advanceNeedsContact' });
  const sourceRef = ownRef ?? `grp:${randomUUID()}`;
  const reglements = [];
  for (const a of allocations) reglements.push(await paymentOf(prisma, ctx, a.documentId, { ...common, value: a.value }, sourceRef));
  // What settles no document stays the third party's advance: received once, applied later, never a sale.
  let avance = null;
  if (left > 0) {
    avance = await prisma.$transaction(async (tx) => {
      const row = await tx.finBusinessAdvance.create({ data: { businessId: business.id, contactId, kind: [...kinds][0], value: left, currency: common.currency, receivedAt: common.receivedAt, sourceRef, method: common.method ?? null, createdById: ctx.member.userId } });
      await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'advance.recorded', objectType: 'contact', objectId: contactId, details: { value: left, reference: sourceRef } });
      return row;
    });
  }
  return { reference: sourceRef, total: value, affecte: allocated, avance: avance ? { id: avance.id, value: avance.value, currency: avance.currency } : null, reglements };
}

async function paymentOf(prisma, ctx, documentId, body, sourceRef = null) {
  const { business } = ctx;
  await assertAeOpen(prisma, business, body.receivedAt);
  const document = await findDocument(prisma, business.id, documentId);
  // FAC-001/FAC-003 : un devis ou un brouillon n'appelle aucun paiement ; un
  // avoir se règle par sa facture.
  // 2026-12-20 (the client): a refund to a customer (or from a supplier) is paid on its credit note, for what the
  // invoice had collected beyond its new value — never more.
  if (document.docType === 'credit_note' && document.relatedId && !document.archivedAt && !document.deletedAt) return createRefund(prisma, ctx, document, body, sourceRef);
  if (!isIssuedInvoice(document)) throw new HttpError(409, 'Only an issued invoice is paid', { reason: 'notIssued' });

  // « Le règlement est dans la devise de son document » référence une colonne
  // de clé étrangère : MariaDB refuse une telle CHECK (erreur 1901). La règle
  // vit donc ici, et le test de sécurité la vérifie par l'API.
  // FAC-015 : une facture en devise se règle dans sa devise, avec le cours daté
  // de la conversion ; l'encaissement est la contre-valeur à ce cours.
  const expectedCurrency = document.foreignCurrency ?? document.currency;
  if (body.currency !== expectedCurrency) {
    throw new HttpError(422, 'A payment uses the currency of its document', {
      reason: 'currencyMismatch',
      expected: expectedCurrency,
    });
  }
  if (document.foreignCurrency && (!body.rate || !body.rateDate)) {
    throw new HttpError(422, 'A payment in another currency needs its dated rate', { reason: 'rateRequired' });
  }
  if (!document.foreignCurrency && (body.rate || body.rateDate)) {
    throw new HttpError(422, 'A rate only applies to a foreign-currency invoice', { reason: 'rateNotApplicable' });
  }
  if (new Date(body.receivedAt) < new Date(document.issuedAt)) {
    throw new HttpError(422, 'A payment cannot predate its document', { reason: 'paymentBeforeIssue' });
  }

  const settlement = await settlementOf(prisma, business.id, document);
  if (document.foreignCurrency) {
    if (body.value > settlement.devise.outstanding) {
      throw new HttpError(422, 'This payment exceeds what is still due', { reason: 'overpayment', outstanding: settlement.devise.outstanding, currency: document.foreignCurrency });
    }
    return prisma.$transaction(async (tx) => {
      const payment = await tx.finBusinessPayment.create({
        data: {
          businessId: business.id,
          documentId,
          value: Math.round(body.value * body.rate),
          currency: document.currency,
          foreignValue: body.value,
          rate: body.rate,
          rateDate: body.rateDate,
          receivedAt: body.receivedAt,
          method: body.method ?? null,
          note: body.note ?? null,
          source: 'declared',
          sourceRef,
          status: 'active',
        },
      });
      await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'payment.created', objectType: 'payment', objectId: payment.id, details: { document: document.number, currency: document.foreignCurrency } });
      return { ...payment, linkedTransactionId: await linkedMovement(tx, business, document, payment) };
    });
  }
  // Le trop-perçu est refusé plutôt que toléré : il vient presque toujours
  // d'une saisie en double, et le laisser passer fausse les créances sans que
  // personne ne s'en aperçoive. Un vrai trop-perçu se traite par un avoir,
  // c'est-à-dire un document, pas par un règlement excédentaire.
  if (body.value > settlement.outstanding) {
    throw new HttpError(422, 'This payment exceeds what is still due', {
      reason: 'overpayment',
      outstanding: settlement.outstanding,
    });
  }

  return prisma.$transaction(async (tx) => {
    const payment = await tx.finBusinessPayment.create({
      data: { businessId: business.id, documentId, ...body, source: 'declared', sourceRef, status: 'active' },
    });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'payment.created', objectType: 'payment', objectId: payment.id, details: { document: document.number } });
    return { ...payment, linkedTransactionId: await linkedMovement(tx, business, document, payment) };
  });
}

// ---- relances (FAC-008) ---------------------------------------------------

export async function listReminders(prisma, { business }, documentId) {
  await findDocument(prisma, business.id, documentId);
  const rows = await prisma.finBusinessReminder.findMany({ where: { businessId: business.id, documentId }, orderBy: { sentAt: 'desc' } });
  const names = await reminderOwners(prisma, business.id);
  return rows.map((r) => ({ ...r, responsable: r.ownerUserId ? { id: r.ownerUserId, nom: names.get(r.ownerUserId) ?? null } : null }));
}

/** TST-00054: the active members of the organisation, to entrust a reminder to one of them (id → name). */
export async function reminderOwners(prisma, businessId) {
  const rows = await prisma.finOrganizationMember.findMany({ where: { businessId, status: 'active', userId: { not: null } }, include: { user: { select: { name: true } } } });
  return new Map(rows.map((m) => [m.userId, m.user?.name ?? m.email]));
}

/**
 * Enregistrer une relance. FINCLUDIA n'envoie rien : la personne relance par
 * son propre canal, et l'historique dit quand, comment, et la prochaine
 * action. Aucun solde ne change.
 */
export async function createReminder(prisma, ctx, documentId, body) {
  const { business } = ctx;
  const document = await findDocument(prisma, business.id, documentId);
  if (!isIssuedInvoice(document) || document.kind !== 'sale') {
    throw new HttpError(409, 'Only an issued sale invoice is followed up', { reason: 'notIssued' });
  }
  const settlement = await settlementOf(prisma, business.id, document);
  if (settlement.outstanding <= 0) throw new HttpError(409, 'Nothing is due on this invoice', { reason: 'nothingDue' });
  const sentAt = body.sentAt ?? new Date();
  if (body.nextActionAt && body.nextActionAt < sentAt) {
    throw new HttpError(422, 'The next action follows the reminder', { reason: 'datesOutOfOrder' });
  }
  // TST-00054: the reminder is entrusted to a member of this organisation, never to an outsider.
  if (body.ownerUserId && !(await reminderOwners(prisma, business.id)).has(body.ownerUserId)) {
    throw new HttpError(422, 'The owner is not a member of this organisation', { reason: 'ownerNotMember' });
  }
  return prisma.$transaction(async (tx) => {
    const reminder = await tx.finBusinessReminder.create({
      data: { businessId: business.id, documentId, channel: body.channel, sentAt, note: body.note ?? null, nextActionAt: body.nextActionAt ?? null, ownerUserId: body.ownerUserId ?? null },
    });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'reminder.recorded', objectType: 'document', objectId: document.id, details: { number: document.number, channel: body.channel, ...(body.ownerUserId ? { ownerUserId: body.ownerUserId } : {}) } });
    return reminder;
  });
}

// ---- export (FAC-009) -----------------------------------------------------

const csvCell = (value) => {
  if (value === null || value === undefined) return '';
  const text = value instanceof Date ? value.toISOString().slice(0, 10) : neutralise(value);
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const toUnits = (minor) => (minor / 100).toFixed(2);

/**
 * Les pièces émises, en lignes de GESTION avec leurs identifiants, pour le
 * comptable de l'organisation. Ce ne sont pas des écritures comptables : la
 * correspondance avec le plan comptable (SCF) lui appartient (CNV-06), et
 * l'export ne clôt rien.
 */
export async function exportDocuments(prisma, ctx, { from, to } = {}) {
  const { business } = ctx;
  const all = await prisma.finBusinessDocument.findMany({
    where: { businessId: business.id, ...activeFilter },
    orderBy: [{ issuedAt: 'asc' }, { createdAt: 'asc' }],
    include: { contact: { select: { name: true } }, related: { select: { number: true } } },
  });
  const payments = await prisma.finBusinessPayment.findMany({ where: { businessId: business.id, ...activeFilter } });
  const inPeriod = (d) => (!from || d.issuedAt >= from) && (!to || d.issuedAt <= to);
  const rows = all.filter((d) => (isIssuedInvoice(d) || d.docType === 'credit_note') && inPeriod(d));

  const header = ['id', 'type', 'sens', 'numero', 'date', 'echeance', 'tiers', 'hors_taxe', 'taxe', 'total', 'devise', 'avoirs', 'regle', 'reste_du', 'piece_liee'];
  const lines = rows.map((d) => {
    const settlement = isIssuedInvoice(d) ? documentSettlement(d, payments, all) : null;
    return [
      d.id,
      d.docType === 'credit_note' ? 'avoir' : 'facture',
      d.kind === 'sale' ? 'vente' : 'achat',
      d.number,
      d.issuedAt,
      d.dueAt,
      d.contact?.name,
      toUnits(d.amountExcl),
      toUnits(d.taxAmount),
      toUnits(documentTotal(d)),
      d.currency,
      settlement ? toUnits(settlement.credited) : '',
      settlement ? toUnits(settlement.settled) : '',
      settlement ? toUnits(settlement.outstanding) : '',
      d.related?.number,
    ]
      .map(csvCell)
      .join(';');
  });

  await journal(prisma, { businessId: business.id, actorId: ctx.member.userId, action: 'documents.exported', objectType: 'organisation', objectId: business.id, details: { lignes: rows.length } });
  // BOM : un tableur ouvre alors les accents correctement.
  return `﻿${[header.join(';'), ...lines].join('\r\n')}\r\n`;
}

// ---- tableau de bord ------------------------------------------------------

async function pilotInputs(prisma, businessId) {
  const [documents, payments, moves, budgets, cashPositions] = await Promise.all([
    prisma.finBusinessDocument.findMany({ where: { businessId, ...activeFilter } }),
    prisma.finBusinessPayment.findMany({ where: { businessId, ...activeFilter } }),
    prisma.finBusinessStockMove.findMany({ where: { businessId } }),
    prisma.finBusinessBudget.findMany({ where: { businessId } }),
    prisma.finBusinessCashPosition.findMany({ where: { businessId } }),
  ]);
  return { documents, payments, moves, budgets, cashPositions };
}

/**
 * test.txt E8 / TST-00005 (2026-12-22): a liberal profession (PUB-01) whose order or authorisation number is not given
 * is shown « status to verify ». Nothing is certified by the application: the number is the person's declaration.
 */
async function statusToVerify(prisma, business) {
  if (business.publicKey !== 'PUB-01') return null;
  const owner = await prisma.finOrganizationMember.findFirst({ where: { businessId: business.id, role: 'owner', status: 'active' }, select: { userId: true } });
  const identity = owner?.userId ? await prisma.userProIdentity.findUnique({ where: { userId: owner.userId }, select: { profile: true } }) : null;
  const number = identity?.profile?.orderNumber;
  return typeof number === 'string' && number.trim() ? null : { raison: 'authorizationUnconfirmed', certification: false };
}

export async function businessDashboard(prisma, ctx, { from, to } = {}) {
  const { business } = ctx;
  const inputs = await pilotInputs(prisma, business.id);
  const { documents } = inputs;
  const payments = await prisma.finBusinessPayment.findMany({
    where: {
      businessId: business.id,
      ...(from || to ? { receivedAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
      ...activeFilter,
    },
  });

  return {
    entreprise: { id: business.id, nom: business.name, devise: business.currency },
    periode: from && to ? { debut: from, fin: to } : null,
    ...buildBusinessDashboard({ business, documents, payments, from, to }),
    // Lot C : les chiffres de pilotage, sur TOUS les règlements (un solde ne
    // dépend pas de la période regardée).
    pilotage: pilotFigures({ business, ...inputs, from, to }),
    // R61-8 (MES-0170, 0171, 0172, 0174, 0235): progression of the management capabilities on the last 12 months.
    mesuresProgression: await loadProgression(prisma, business, ctx),
    // R61-7 (MES-0018, 0073, 0380, 0391): budget variation (revised − initial) and landing gap, on the month the board looks at.
    mesuresBudget: budgetMeasures({ rows: inputs.budgets, documents, creditNotesOf, year: Number((to ?? new Date()).toISOString().slice(0, 4)), month: (to ?? new Date()).toISOString().slice(0, 7) }),
    // R61-1: the sales measures (CAL-0080, 0086, 0099, 0100, 0103, 0266) on ALL payments: a balance does not depend on
    // the period, the turnover and the collections do.
    mesuresVentes: salesMeasures({
      rows: documents.filter(isIssuedInvoice).map((document) => ({ document, settlement: documentSettlement(document, inputs.payments, documents) })),
      creditNotes: documents,
      payments: inputs.payments,
      currency: business.currency,
      from,
      to,
    }),
    // Les états que le contrat annonce et que nous ne produisons pas, nommés
    // avec ce qui manque. Un écran qui dirait seulement « indisponible » se
    // lirait comme une fonction oubliée plutôt que comme une donnée attendue.
    etatsNonProduits: BUSINESS_BLOCKED_STATEMENTS,
    statutAVerifier: await statusToVerify(prisma, business),
    avertissement: CASH_BASIS_NOTICE,
  };
}

// ---- lot C : trésorerie à 13 semaines ------------------------------------------

export async function businessCashPlan(prisma, { business }, { retardClients = 0, commandes = false, retardProduction = 0 } = {}) {
  const inputs = await pilotInputs(prisma, business.id);
  // ECR-0124 / ECR-0095: with the orders not invoiced yet (purchases programmed, sales foreseen), and a
  // production delay that pushes the sales back — a scenario: nothing is created nor changed.
  let flows = null;
  if (commandes) {
    const [purchaseOrders, salesOrders] = await Promise.all([
      prisma.finBusinessPurchaseOrder.findMany({ where: { businessId: business.id, status: { in: ['approved', 'partial'] } }, include: { lines: true } }),
      prisma.finBusinessSalesOrder.findMany({ where: { businessId: business.id, status: { in: ['confirmed', 'partial'] } }, include: { lines: true } }),
    ]);
    flows = orderFlows({ purchaseOrders, salesOrders, invoices: inputs.documents, productionDelayDays: retardProduction });
  }
  const plan = cashPlan({ business, ...inputs, clientDelayDays: retardClients, flows });
  return { ...plan, scenario: { retardClients, retardProduction, commandes }, hypotheses: commandes ? ['ordersExclTax', 'ordersNotInvoicedOnly', 'salesAtWantedDate'] : [] };
}

/** ECR-0124 « Exporter »: the 13 weeks, as a spreadsheet (semicolons, the figures in currency units). */
export async function businessCashPlanCsv(prisma, ctx, query = {}) {
  const plan = await businessCashPlan(prisma, ctx, query);
  const unit = (v) => (v === null || v === undefined ? '' : (v / 100).toFixed(2).replace('.', ','));
  const header = ['Semaine', 'Début', 'Fin', 'Encaissements', 'dont estimés', 'Décaissements', 'dont estimés', 'Solde', 'Tension'];
  const lines = plan.semaines.map((w) => [w.semaine, w.debut.toISOString().slice(0, 10), w.fin.toISOString().slice(0, 10), unit(w.encaissements), unit(w.encaissementsEstimes), unit(w.decaissements), unit(w.decaissementsEstimes), unit(w.solde), w.tension ? 'oui' : 'non'].join(';'));
  return `﻿${[header.join(';'), ...lines].join('\r\n')}\r\n`;
}

export async function listCashPositions(prisma, { business }) {
  return prisma.finBusinessCashPosition.findMany({ where: { businessId: business.id }, orderBy: { observedAt: 'desc' }, take: 24 });
}

/** Un solde constaté : ce que l'organisation détient réellement, à une date. */
export async function createCashPosition(prisma, ctx, body) {
  const { business } = ctx;
  if (new Date(body.observedAt) > new Date()) throw new HttpError(422, 'A balance is observed, not foreseen', { reason: 'futureBalance' });
  return prisma.$transaction(async (tx) => {
    const position = await tx.finBusinessCashPosition.create({ data: { businessId: business.id, observedAt: body.observedAt, amount: body.amount, note: body.note ?? null } });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'cash.observed', objectType: 'organisation', objectId: business.id, details: { observedAt: body.observedAt } });
    return position;
  });
}

// ---- lot C : budgets ------------------------------------------------------------

export async function listBudgets(prisma, ctx, { mois } = {}) {
  const { business } = ctx;
  const rows = await prisma.finBusinessBudget.findMany({ where: { businessId: business.id, ...(mois ? { month: mois } : {}) }, orderBy: [{ month: 'asc' }, { category: 'asc' }] });
  // Point 18: whoever may approve a pending revision is told so, except for the author of that very revision.
  const approver = ctx.permissions?.includes('budget.approve');
  return rows.map((row) => ({ ...row, peutApprouver: Boolean(approver && row.revisionAmount !== null && row.revisionById !== ctx.member?.userId) }));
}

const BUDGET_APPROVER_ROLES = ['owner', 'finance_manager'];

/**
 * Fixer le budget d'une famille pour un mois. Point 18 (24/12):
 *   - the first amount of a line is its initial version, set at once;
 *   - a REVISION is a new version that another person approves (owner or finance manager, never its author): until then
 *     `amount` stays the last approved amount and the proposal waits in `revisionAmount`;
 *   - when nobody else holds the right to approve (a sole holder), the revision is applied at once and marked
 *     `selfApproved`, so the line says it was not seen by anyone else;
 *   - giving back the amount already in force withdraws a pending revision.
 */
export async function setBudget(prisma, ctx, body) {
  const { business } = ctx;
  const me = ctx.member.userId;
  return prisma.$transaction(async (tx) => {
    const where = { businessId_category_month: { businessId: business.id, category: body.category, month: body.month } };
    const existing = await tx.finBusinessBudget.findUnique({ where });
    const log = (budget, action, details = {}) => journal(tx, { businessId: business.id, actorId: me, action, objectType: 'budget', objectId: budget.id, details: { category: body.category, month: body.month, ...details } });
    if (!existing) {
      // R61-7: the first amount is kept for good.
      const created = await tx.finBusinessBudget.create({ data: { businessId: business.id, category: body.category, month: body.month, amount: body.amount, initialAmount: body.amount } });
      await log(created, 'budget.set');
      return created;
    }
    if (body.amount === existing.amount) {
      if (existing.revisionAmount === null) return existing;
      const withdrawn = await tx.finBusinessBudget.update({ where: { id: existing.id }, data: { revisionAmount: null, revisionById: null, revisionAt: null } });
      await log(withdrawn, 'budget.revision.withdrawn');
      return withdrawn;
    }
    const approvers = await tx.finOrganizationMember.findMany({ where: { businessId: business.id, status: 'active', role: { in: BUDGET_APPROVER_ROLES }, userId: { not: null } }, select: { userId: true } });
    if (!approvers.some((a) => a.userId !== me)) {
      const applied = await tx.finBusinessBudget.update({
        where: { id: existing.id },
        data: { amount: body.amount, version: { increment: 1 }, approvedById: me, approvedAt: new Date(), selfApproved: true, revisionAmount: null, revisionById: null, revisionAt: null },
      });
      await log(applied, 'budget.set', { selfApproved: true });
      return applied;
    }
    const proposed = await tx.finBusinessBudget.update({ where: { id: existing.id }, data: { revisionAmount: body.amount, revisionById: me, revisionAt: new Date() } });
    await log(proposed, 'budget.revision.proposed', { amount: body.amount });
    return proposed;
  });
}

/** Approve or refuse the pending revision of a budget line: never by its author. */
export async function decideBudgetRevision(prisma, ctx, id, { decision }) {
  const { business } = ctx;
  const me = ctx.member.userId;
  return prisma.$transaction(async (tx) => {
    const line = await tx.finBusinessBudget.findFirst({ where: { id, businessId: business.id } });
    if (!line) throw new HttpError(404, 'Budget line not found', { reason: 'budgetNotFound' });
    if (line.revisionAmount === null) throw new HttpError(409, 'No revision is waiting on this line', { reason: 'noRevision' });
    if (line.revisionById === me) throw new HttpError(403, 'The author of a revision does not approve it', { reason: 'sameAuthor' });
    const clear = { revisionAmount: null, revisionById: null, revisionAt: null };
    const updated = await tx.finBusinessBudget.update({
      where: { id: line.id },
      data: decision === 'approve' ? { amount: line.revisionAmount, version: { increment: 1 }, approvedById: me, approvedAt: new Date(), selfApproved: false, ...clear } : clear,
    });
    await journal(tx, { businessId: business.id, actorId: me, action: decision === 'approve' ? 'budget.revision.approved' : 'budget.revision.refused', objectType: 'budget', objectId: line.id, details: { category: line.category, month: line.month, amount: line.revisionAmount } });
    return updated;
  });
}

// ---- lot C : stock (CNV-16) -----------------------------------------------------

/**
 * Les articles et leurs lots. Les quantités pour tout rôle qui lit le stock ;
 * les VALEURS seulement pour qui lit les chiffres (DRT-007 : le magasinier ne
 * voit pas les montants).
 */
export async function listStock(prisma, ctx) {
  const { business } = ctx;
  const withValues = ctx.permissions.includes('finance.read');
  const items = await prisma.finBusinessItem.findMany({ where: { businessId: business.id, archivedAt: null }, orderBy: { name: 'asc' } });
  const moves = await prisma.finBusinessStockMove.findMany({ where: { businessId: business.id }, orderBy: { movedAt: 'asc' } });
  const lots = stockLots(moves);
  return items.map((item) => {
    const mine = lots.filter((lot) => lot.itemId === item.id);
    const strip = ({ totalCost, unitCost, value, ...rest }) => (withValues ? { ...rest, totalCost, unitCost, value } : rest);
    // DRT-007: the storekeeper sees quantities, never the costs and prices of the catalogue (ECR-0257).
    const { standardCost, listPrice, ...fields } = item;
    return {
      ...fields,
      ...(withValues ? { standardCost, listPrice } : {}),
      quantite: Math.round(mine.reduce((sum, lot) => sum + Math.max(0, lot.remaining), 0) * 1000) / 1000,
      ...(withValues ? { valeur: mine.some((lot) => lot.value !== null) ? mine.reduce((sum, lot) => sum + (lot.value ?? 0), 0) : null } : {}),
      lots: mine.map(strip),
    };
  });
}

export async function createItem(prisma, ctx, body) {
  const { business } = ctx;
  // ECR-0257: a variant (size, colour…) is an item of its own, named after its model, in the model's unit.
  let parent = null;
  if (body.parentId) {
    parent = await prisma.finBusinessItem.findFirst({ where: { id: body.parentId, businessId: business.id, archivedAt: null } });
    if (!parent) throw new HttpError(404, 'Item not found', { reason: 'itemNotFound' });
    if (parent.parentId) throw new HttpError(422, 'A variant has no variants', { reason: 'variantOfVariant' });
  }
  const name = parent ? `${parent.name} — ${body.variant}`.slice(0, 160) : body.name;
  const existing = await prisma.finBusinessItem.findFirst({ where: { businessId: business.id, name } });
  if (existing) throw new HttpError(409, 'This item already exists', { reason: 'duplicateItem' });
  return prisma.$transaction(async (tx) => {
    const item = await tx.finBusinessItem.create({
      data: {
        businessId: business.id,
        name,
        unit: parent ? parent.unit : body.unit,
        reference: body.reference ?? null,
        parentId: parent?.id ?? null,
        variant: parent ? body.variant : null,
        category: body.category ?? parent?.category ?? null,
        standardCost: body.standardCost ?? parent?.standardCost ?? null,
        listPrice: body.listPrice ?? parent?.listPrice ?? null,
      },
    });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'item.created', objectType: 'item', objectId: item.id, details: { name: item.name } });
    return item;
  });
}

/**
 * Un mouvement de stock. Une entrée crée un lot (quantité reçue, coût total).
 * Une perte ou une sortie nomme son lot, et ne prend jamais plus que ce qu'il
 * en reste : un stock négatif est une erreur de saisie, pas un stock.
 */
export async function createStockMove(prisma, ctx, body) {
  const { business } = ctx;
  const item = await prisma.finBusinessItem.findFirst({ where: { id: body.itemId, businessId: business.id, archivedAt: null } });
  if (!item) throw new HttpError(404, 'Item not found', { reason: 'itemNotFound' });
  if (body.documentId) await findDocument(prisma, business.id, body.documentId);

  const { lossCause, proofRef, confirme, ...rest } = body;
  body = rest;
  // R63-07 (MI-24): a loss of the micro-importer says its cause and is confirmed by the holder himself.
  const micro = business.publicKey === 'PUB-08';
  if (lossCause && body.kind !== 'loss') throw new HttpError(422, 'Only a loss has a cause', { reason: 'causeForLossOnly' });
  if (body.kind === 'loss' && micro) {
    if (!lossCause) throw new HttpError(422, 'Say why the goods are lost', { reason: 'lossCauseRequired' });
    if (ctx.member.role !== 'owner') throw new HttpError(403, 'Only the holder confirms a loss', { reason: 'lossOwnerOnly' });
    if (confirme !== true) throw new HttpError(422, 'The holder confirms the loss', { reason: 'lossConfirmationRequired' });
  }
  if (body.kind === 'in') {
    if (body.totalCost === undefined || body.totalCost === null) throw new HttpError(422, 'A lot has its total cost', { reason: 'lotCostRequired' });
    if (body.lotId) throw new HttpError(422, 'An entry is a lot of its own', { reason: 'entryHasNoLot' });
  } else {
    if (body.totalCost !== undefined && body.totalCost !== null) throw new HttpError(422, 'Only an entry carries a cost', { reason: 'costOnEntryOnly' });
    if (!body.lotId) throw new HttpError(422, 'Say which lot it comes from', { reason: 'lotRequired' });
  }

  return prisma.$transaction(async (tx) => {
    if (body.kind !== 'in') {
      // Checked inside the transaction, the item locked: two exits at the same moment never both take the last units.
      await lockItems(tx, [item.id]);
      const lot = await tx.finBusinessStockMove.findFirst({ where: { id: body.lotId, businessId: business.id, itemId: item.id, kind: 'in' } });
      if (!lot) throw new HttpError(404, 'Lot not found', { reason: 'lotNotFound' });
      if (new Date(body.movedAt) < new Date(lot.movedAt)) throw new HttpError(422, 'A movement cannot predate its lot', { reason: 'moveBeforeLot' });
      const drawn = await tx.finBusinessStockMove.findMany({ where: { lotId: lot.id } });
      const [state] = stockLots([lot, ...drawn]);
      if (body.quantity > state.remaining) {
        throw new HttpError(422, 'More than what is left of this lot', { reason: 'notEnoughStock', remaining: state.remaining });
      }
    }
    const move = await tx.finBusinessStockMove.create({
      data: {
        businessId: business.id,
        itemId: item.id,
        kind: body.kind,
        quantity: body.quantity,
        movedAt: body.movedAt,
        lotId: body.kind === 'in' ? null : body.lotId,
        lotRef: body.kind === 'in' ? (body.lotRef ?? null) : null,
        totalCost: body.kind === 'in' ? body.totalCost : null,
        documentId: body.documentId ?? null,
        note: body.note ?? null,
        ...(body.kind === 'loss' ? { lossCause: lossCause ?? null, proofRef: proofRef ?? null, ...(micro ? { confirmedById: ctx.member.userId, confirmedAt: new Date() } : {}) } : {}),
      },
    });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: `stock.${body.kind}`, objectType: 'item', objectId: item.id, details: { quantity: body.quantity } });
    return move;
  });
}

/**
 * R25-04 (2026-12-02): une facture d'acompte sur un devis ou une pro forma
 * accepté. C'est une vraie facture émise (créance, règlement, relances) ; la
 * facture finale la déduit. Jamais plus que ce que le devis vaut encore.
 */
export async function createDeposit(prisma, ctx, quoteId, body) {
  const { business } = ctx;
  const quote = await findDocument(prisma, business.id, quoteId);
  if (!QUOTE_LIKE.includes(quote.docType) || quote.state !== 'accepted') throw new HttpError(409, 'A down payment is invoiced on an accepted quote', { reason: 'quoteNotAccepted' });
  const previous = await prisma.finBusinessDocument.findMany({ where: { businessId: business.id, relatedId: quote.id, deposit: true, ...activeFilter } });
  const left = quote.amountExcl - previous.reduce((sum, d) => sum + d.amountExcl, 0);
  if (body.amountExcl > left) throw new HttpError(422, 'More than what the quote is still worth', { reason: 'depositExceedsQuote', max: left });
  // The tax of the down payment: the quote's own rate, unless it is said.
  const taxAmount = body.taxAmount ?? (quote.amountExcl > 0 ? Math.round((body.amountExcl * quote.taxAmount) / quote.amountExcl) : 0);
  assertNoVatUnderIfu(business, quote.kind, taxAmount);
  const issuedAt = body.issuedAt ?? startOfToday();
  return withFreshNumber(
    () =>
      prisma.$transaction(async (tx) => {
        const number = await nextNumber(tx, business.id, 'invoice', issuedAt);
        const label = `Acompte sur ${quote.docType === 'proforma' ? 'la pro forma' : 'le devis'} ${quote.number ?? ''}`.trim();
        const invoice = await tx.finBusinessDocument.create({
          data: {
            businessId: business.id,
            kind: 'sale',
            docType: 'invoice',
            state: 'issued',
            deposit: true,
            number,
            relatedId: quote.id,
            contactId: quote.contactId,
            label,
            issuedAt,
            dueAt: body.dueAt ?? null,
            amountExcl: body.amountExcl,
            taxAmount,
            currency: quote.currency,
            lines: { create: [{ position: 1, label, quantity: 1, unitPrice: body.amountExcl, amount: body.amountExcl }] },
            source: 'declared',
            status: 'active',
          },
        });
        await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'deposit.issued', objectType: 'document', objectId: invoice.id, details: { number, quote: quote.number } });
        return invoice;
      }),
    true,
  );
}


/** RGL-0023 (24/12): the issuance seal of an invoice — its fingerprint when issued, now, and whether they are the same. */
export async function issuanceProof(prisma, ctx, id) {
  const document = await findDocument(prisma, ctx.business.id, id);
  const row = await prisma.finOrganizationJournal.findFirst({ where: { businessId: ctx.business.id, objectType: 'document', objectId: document.id, action: 'invoice.issued' }, orderBy: { createdAt: 'asc' } });
  const withLines = await prisma.finBusinessDocument.findUnique({ where: { id: document.id }, include: { lines: true } });
  const now = documentFingerprint(withLines);
  const atIssue = row?.details?.fingerprint ?? null;
  return { emiseLe: row?.createdAt ?? null, empreinteEmission: atIssue, empreinteActuelle: now, inchangee: atIssue === null ? null : atIssue === now };
}
