import { randomUUID } from 'node:crypto';
import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { stockLots } from './finBusinessPilot.service.js';
import { creditNotesOf, documentSettlement, documentTotal, isIssuedInvoice } from './finBusinessView.service.js';
import { lockItems, trackingOf } from './finBusiness.service.js';
import { allocateByKey, marginOf, suggestedPrice } from './finMicroLedger.js';
import { createNotification } from './finNotification.service.js';
import { neutralise } from '../utils/csvSafe.js';

// R63 (2026-12-27): the micro-importer's lots, third parties and simplified entries
// (FINCLUDIA_PRO_Micro_importation_Correctifs, MI-15, MI-16, MI-20, MI-21, MI-23, MI-25, MI-26). The other
// activities use the same routes: nothing here is reserved to the micro-import, only its rules come from it.

const active = { archivedAt: null, deletedAt: null };
const LOT_COST_KINDS = ['duty', 'direct', 'common'];

async function lotOf(prisma, businessId, lotId) {
  const lot = await prisma.finBusinessStockMove.findFirst({ where: { id: lotId, businessId, kind: 'in' }, include: { item: { select: { id: true, name: true, unit: true } } } });
  if (!lot) throw new HttpError(404, 'Lot not found', { reason: 'lotNotFound' });
  return lot;
}

/** What the lot's purchase cost was: its total less the costs added to it since. */
const purchaseOf = (lot, costs) => (lot.totalCost ?? 0) - costs.filter((c) => c.lotId === lot.id).reduce((s, c) => s + c.amount, 0);

async function assertUntouched(tx, lot) {
  const drawn = await tx.finBusinessStockMove.count({ where: { lotId: lot.id } });
  if (drawn > 0) throw new HttpError(409, 'Units of this lot already left: its cost is fixed', { reason: 'lotAlreadyDrawn' });
}

/**
 * MI-15: a cost of one lot (its duties, a direct cost). It enters the lot's landed cost now. A positive amount
 * with no proof is kept and flagged « à justifier »; an explicit zero is accepted (T-23).
 */
export async function addLotCost(prisma, ctx, lotId, body) {
  const { business } = ctx;
  if (!['duty', 'direct'].includes(body.kind)) throw new HttpError(422, 'A lot cost is a duty or a direct cost', { reason: 'unknownLotCost' });
  const lot = await lotOf(prisma, business.id, lotId);
  return prisma.$transaction(async (tx) => {
    await lockItems(tx, [lot.itemId]);
    await assertUntouched(tx, lot);
    const row = await tx.finBusinessLotCost.create({ data: { businessId: business.id, lotId: lot.id, kind: body.kind, label: body.label, amount: body.amount, proofRef: body.proofRef ?? null, createdById: ctx.member.userId } });
    if (body.amount !== 0) await tx.finBusinessStockMove.update({ where: { id: lot.id }, data: { totalCost: (lot.totalCost ?? 0) + body.amount } });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'stock.lotCost', objectType: 'item', objectId: lot.itemId, details: { lot: lot.id, kind: body.kind, amount: body.amount } });
    return { ...row, aJustifier: body.amount > 0 && !body.proofRef };
  });
}

/**
 * MI-15 « Répartir les frais communs documentés selon une clé enregistrée ». The key is the purchase value of the
 * lots (proposed by default) or their quantity; the last lot absorbs the rounding remainder once. Each share is a
 * cost line of its lot, tied to the same allocation, so the detail always shows where it came from.
 */
export async function allocateCommonCost(prisma, ctx, body) {
  const { business } = ctx;
  const key = body.cle ?? 'valeur';
  // 31/12 (client, sheet Lots): the duties of a trip are shared the same way — by purchase value, last lot by difference.
  const nature = body.nature === 'duty' ? 'duty' : 'common';
  const ids = [...new Set(body.lotIds)];
  if (ids.length !== body.lotIds.length) throw new HttpError(422, 'A lot is named once', { reason: 'lotTwice' });
  const lots = [];
  for (const id of ids) lots.push(await lotOf(prisma, business.id, id));
  const costs = await prisma.finBusinessLotCost.findMany({ where: { businessId: business.id, lotId: { in: ids } } });
  const weights = lots.map((lot) => (key === 'quantite' ? lot.quantity : purchaseOf(lot, costs)));
  const shared = allocateByKey(body.amount, weights);
  if (!shared.ok) throw new HttpError(422, 'This key shares nothing', { reason: shared.reason === 'keyIsZero' ? 'allocationKeyZero' : 'allocationKeyInvalid' });
  const allocationId = randomUUID();
  return prisma.$transaction(async (tx) => {
    await lockItems(tx, lots.map((l) => l.itemId));
    for (const lot of lots) await assertUntouched(tx, lot);
    const parts = [];
    for (const [i, lot] of lots.entries()) {
      const amount = shared.shares[i];
      await tx.finBusinessLotCost.create({ data: { businessId: business.id, lotId: lot.id, kind: nature, label: body.label, amount, proofRef: body.proofRef ?? null, allocationId, allocationKey: key, weight: shared.poids[i], createdById: ctx.member.userId } });
      if (amount !== 0) await tx.finBusinessStockMove.update({ where: { id: lot.id }, data: { totalCost: (lot.totalCost ?? 0) + amount } });
      parts.push({ lotId: lot.id, lot: lot.lotRef, article: lot.item.name, poids: shared.poids[i], part: amount });
    }
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'stock.commonCost', objectType: 'item', objectId: lots[0].itemId, details: { allocationId, amount: body.amount, key, nature, lots: ids.length } });
    return { allocationId, cle: key, nature, montant: body.amount, parts, aJustifier: body.amount > 0 && !body.proofRef };
  });
}

/**
 * The full path of a lot (« traçabilité »): where it came from, what made its landed cost, every unit that left it
 * (sale, loss with its cause, return to the supplier) and every unit that came back.
 */
export async function lotHistory(prisma, ctx, lotId) {
  const { business } = ctx;
  const lot = await lotOf(prisma, business.id, lotId);
  const [costs, drawn, reception] = await Promise.all([
    prisma.finBusinessLotCost.findMany({ where: { businessId: business.id, lotId: lot.id }, orderBy: { createdAt: 'asc' } }),
    prisma.finBusinessStockMove.findMany({ where: { lotId: lot.id }, orderBy: { movedAt: 'asc' } }),
    prisma.finBusinessReceptionLine.findFirst({ where: { stockMoveId: lot.id }, include: { reception: true } }),
  ]);
  const docIds = [...new Set([lot.documentId, ...drawn.map((m) => m.documentId)].filter(Boolean))];
  const documents = docIds.length ? await prisma.finBusinessDocument.findMany({ where: { id: { in: docIds }, businessId: business.id }, select: { id: true, number: true, docType: true, kind: true, contactId: true } }) : [];
  const docOf = new Map(documents.map((d) => [d.id, d]));
  const operation = lot.operationId ? await prisma.finBusinessOperation.findFirst({ where: { id: lot.operationId, businessId: business.id }, select: { id: true, reference: true, label: true } }) : null;
  const [state] = stockLots([lot, ...drawn]);
  const part = (kind) => costs.filter((c) => c.kind === kind).reduce((s, c) => s + c.amount, 0);
  const purchase = purchaseOf(lot, costs);
  return {
    lot: { id: lot.id, reference: lot.lotRef, article: lot.item, recuLe: lot.movedAt, quantite: lot.quantity, voyage: operation },
    origine: reception ? { reception: reception.reception.number, bon: reception.reception.proof, recu: reception.received, accepte: reception.accepted, enAttente: reception.held - reception.releasedQty } : lot.documentId ? { piece: docOf.get(lot.documentId)?.number ?? null } : null,
    coutRendu: {
      achat: purchase,
      droits: part('duty'),
      fraisCommuns: part('common'),
      fraisDirects: part('direct'),
      total: lot.totalCost ?? 0,
      unitaire: lot.quantity > 0 && lot.totalCost !== null ? Math.round((lot.totalCost / lot.quantity) * 100) / 100 : null,
      lignes: costs.map((c) => ({ id: c.id, nature: c.kind, libelle: c.label, montant: c.amount, justificatif: c.proofRef, aJustifier: c.amount > 0 && !c.proofRef, repartition: c.allocationId ? { id: c.allocationId, cle: c.allocationKey, poids: c.weight } : null })),
    },
    mouvements: drawn.map((m) => ({ id: m.id, sens: m.kind, quantite: m.quantity, date: m.movedAt, piece: m.documentId ? (docOf.get(m.documentId)?.number ?? null) : null, cause: m.lossCause, justificatif: m.proofRef, confirmeLe: m.confirmedAt })),
    restant: state?.remaining ?? lot.quantity,
  };
}

/** MI-16: the suggested price of a full cost at a target markup rate, and the margin of a price really charged. */
export function priceSimulation(body) {
  const r = suggestedPrice(body.cout, body.taux);
  if (!r.ok) throw new HttpError(422, 'This markup rate is outside 0 % to less than 100 %', { reason: r.reason });
  const real = body.prix === undefined || body.prix === null ? null : marginOf(body.prix, body.cout);
  return {
    prixConseille: Math.round(r.prix),
    tauxDeMarque: body.taux,
    base: 'prix de vente',
    prixReel: body.prix ?? null,
    marge: real ? real.marge : null,
    tauxReel: real ? real.tauxDeMarque : null,
    margeNegative: real ? real.negative : false,
    // « Une marge fiscale de 30 % ne fixe aucun prix commercial. »
    note: 'Le prix conseillé est une aide : la majoration de 30 % de la base de l’IFU ne fixe aucun prix de vente.',
  };
}

/**
 * MI-20 / MI-21: per client and per supplier, net of credit notes, what was settled, what is due, the share left,
 * and the advance not yet applied. A zero balance wins over the delay.
 */
export async function thirdPartyBalances(prisma, ctx, { now = new Date() } = {}) {
  const { business } = ctx;
  const [contacts, documents, payments, advances] = await Promise.all([
    prisma.finBusinessContact.findMany({ where: { businessId: business.id, ...active }, select: { id: true, name: true, kind: true } }),
    prisma.finBusinessDocument.findMany({ where: { businessId: business.id, docType: { in: ['invoice', 'credit_note'] }, state: 'issued', ...active } }),
    prisma.finBusinessPayment.findMany({ where: { businessId: business.id, ...active } }),
    prisma.finBusinessAdvance.findMany({ where: { businessId: business.id } }),
  ]);
  const invoices = documents.filter((d) => isIssuedInvoice(d) && d.docType === 'invoice');
  return contacts.map((c) => {
    const mine = invoices.filter((d) => d.contactId === c.id);
    const rows = mine.map((d) => {
      const s = documentSettlement(d, payments, documents);
      return { id: d.id, numero: d.number, total: s.total, avoirs: s.credited, net: s.net, regle: s.settled, ...trackingOf(d, s, now) };
    });
    const net = rows.reduce((s, r) => s + r.net, 0);
    const due = rows.reduce((s, r) => s + r.resteDu, 0);
    const advance = advances.filter((a) => a.contactId === c.id).reduce((s, a) => s + a.value, 0);
    return {
      id: c.id,
      nom: c.name,
      sens: c.kind,
      net,
      affecte: rows.reduce((s, r) => s + r.regle, 0),
      resteDu: due,
      creditTiers: rows.reduce((s, r) => s + r.creditTiers, 0),
      partRestante: net > 0 ? due / net : null,
      enRetard: rows.filter((r) => r.joursRetard > 0).reduce((s, r) => s + r.resteDu, 0),
      avance: advance,
      pieces: rows,
    };
  });
}

/**
 * MI-23: the internal reminders of a due date, at J − before, J and J + after (7 and 1 by default). Each is made once
 * per invoice and milestone; nothing is made for an invoice settled, cancelled by its credit notes, or in dispute.
 */
export async function runDueReminders(prisma, ctx, { avant = 7, apres = 1, now = new Date() } = {}) {
  const { business } = ctx;
  const day = 86_400_000;
  const [documents, payments] = await Promise.all([
    prisma.finBusinessDocument.findMany({ where: { businessId: business.id, docType: { in: ['invoice', 'credit_note'] }, state: 'issued', ...active } }),
    prisma.finBusinessPayment.findMany({ where: { businessId: business.id, ...active } }),
  ]);
  const owners = await prisma.finOrganizationMember.findMany({ where: { businessId: business.id, status: 'active', role: { in: ['owner', 'finance_manager'] }, userId: { not: null } }, select: { userId: true } });
  const made = [];
  const suspended = [];
  for (const d of documents.filter((x) => x.docType === 'invoice' && x.dueAt)) {
    const s = documentSettlement(d, payments, documents);
    if (d.disputedAt || s.state === 'cancelled' || s.outstanding <= 0) {
      suspended.push({ id: d.id, numero: d.number, raison: d.disputedAt ? 'litige' : s.state === 'cancelled' ? 'annulee' : 'soldee' });
      continue;
    }
    const due = new Date(d.dueAt).getTime();
    const milestones = [
      { cle: `J-${avant}`, at: due - avant * day },
      { cle: 'J', at: due },
      { cle: `J+${apres}`, at: due + apres * day },
    ].filter((m) => now.getTime() >= m.at);
    // Only the latest milestone reached is worth a reminder; the earlier ones are not made after the fact.
    const m = milestones.at(-1);
    if (!m) continue;
    try {
      await prisma.finBusinessDueAlert.create({ data: { businessId: business.id, documentId: d.id, milestone: m.cle, dueAt: d.dueAt } });
    } catch (err) {
      if (err?.code === 'P2002') continue;
      throw err;
    }
    made.push({ id: d.id, numero: d.number, jalon: m.cle, resteDu: s.outstanding });
    for (const { userId } of owners) {
      await createNotification(prisma, userId, { type: 'due_reminder', params: { organisation: business.name, number: d.number, milestone: m.cle, sale: d.kind === 'sale', date: new Date(d.dueAt).toISOString().slice(0, 10) }, link: `/entreprise?onglet=sales&document=${d.id}`, referenceId: `${d.id}:${m.cle}` });
    }
  }
  return { faits: made, suspendus: suspended };
}

/**
 * MI-25 « Produire les registres à partir des événements validés ». One line per event, identified uniquely
 * (`doc:`, `pay:`, `adv:`, `stock:`), tied to its piece and to its trip; a credit note is the inverse line of the
 * invoice it corrects. It prepares the holder's numbered and initialled register: it is not an accounting entry.
 */
export async function simplifiedEntries(prisma, ctx, { from, to } = {}) {
  const { business } = ctx;
  const range = from || to ? { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } : undefined;
  const [documents, payments, advances, moves, operations] = await Promise.all([
    prisma.finBusinessDocument.findMany({ where: { businessId: business.id, docType: { in: ['invoice', 'credit_note'] }, state: 'issued', ...active } }),
    prisma.finBusinessPayment.findMany({ where: { businessId: business.id, ...active, ...(range ? { receivedAt: range } : {}) } }),
    prisma.finBusinessAdvance.findMany({ where: { businessId: business.id, ...(range ? { receivedAt: range } : {}) } }),
    prisma.finBusinessStockMove.findMany({ where: { businessId: business.id, ...(range ? { movedAt: range } : {}) }, include: { item: { select: { name: true } } } }),
    prisma.finBusinessOperation.findMany({ where: { businessId: business.id }, select: { id: true, reference: true } }),
  ]);
  const voyage = new Map(operations.map((o) => [o.id, o.reference]));
  const byId = new Map(documents.map((d) => [d.id, d]));
  const inRange = (date) => (!from || new Date(date) >= new Date(from)) && (!to || new Date(date) <= new Date(to));
  const lines = [];
  for (const d of documents.filter((x) => inRange(x.issuedAt))) {
    const original = d.relatedId ? byId.get(d.relatedId) : null;
    const sign = d.docType === 'credit_note' ? -1 : 1;
    lines.push({
      evenement: `doc:${d.id}`,
      date: d.issuedAt,
      type: d.docType === 'credit_note' ? (d.kind === 'sale' ? 'avoir_client' : 'avoir_fournisseur') : d.kind === 'sale' ? 'vente' : 'achat',
      piece: d.number,
      voyage: voyage.get(d.operationId ?? original?.operationId) ?? null,
      montant: sign * documentTotal(d),
      tresorerie: 0,
      original: original ? { evenement: `doc:${original.id}`, piece: original.number } : null,
      motif: d.creditReason ?? null,
    });
  }
  // One cash line per real receipt or payment: the shares of a grouped payment are one flow, settled on several pieces.
  const groups = new Map();
  for (const p of payments) {
    const doc = byId.get(p.documentId);
    if (!doc) continue;
    const key = p.sourceRef?.startsWith('grp:') || p.sourceRef?.startsWith('ref:') ? p.sourceRef : `pay:${p.id}`;
    const g = groups.get(key) ?? { evenement: key.startsWith('pay:') ? key : `pay:${key}`, date: p.receivedAt, pieces: [], montant: 0, sale: doc.kind === 'sale', refund: doc.docType === 'credit_note' };
    g.pieces.push(doc.number);
    g.montant += p.value;
    g.voyage = g.voyage ?? voyage.get(doc.operationId) ?? null;
    groups.set(key, g);
  }
  for (const a of advances) {
    const key = a.sourceRef;
    const g = groups.get(key) ?? { evenement: `pay:${key}`, date: a.receivedAt, pieces: [], montant: 0, sale: a.kind === 'sale', refund: false };
    g.montant += a.value;
    g.avance = (g.avance ?? 0) + a.value;
    groups.set(key, g);
  }
  for (const g of groups.values()) {
    const inflow = g.sale !== g.refund;
    lines.push({ evenement: g.evenement, date: g.date, type: g.refund ? 'remboursement' : g.sale ? 'encaissement' : 'reglement_fournisseur', piece: g.pieces.join(', ') || null, voyage: g.voyage ?? null, montant: g.montant, tresorerie: inflow ? g.montant : -g.montant, avance: g.avance ?? 0, original: null, motif: null });
  }
  for (const m of moves) {
    const doc = m.documentId ? byId.get(m.documentId) : null;
    const type = m.kind === 'loss' ? (m.lossCause === 'retour_fournisseur' ? 'retour_fournisseur' : 'perte') : m.kind === 'in' ? (doc?.docType === 'credit_note' ? 'retour_client' : 'reception') : 'sortie';
    lines.push({ evenement: `stock:${m.id}`, date: m.movedAt, type, piece: doc?.number ?? m.lotRef ?? null, voyage: voyage.get(m.operationId) ?? null, montant: m.kind === 'in' ? (m.totalCost ?? null) : null, quantite: m.quantity, article: m.item?.name ?? null, tresorerie: 0, original: null, motif: m.lossCause ?? null });
  }
  lines.sort((a, b) => new Date(a.date) - new Date(b.date) || a.evenement.localeCompare(b.evenement));
  return { lignes: lines, synthese: tripSummary(documents, payments, moves), avertissement: 'Préparation du registre coté et paraphé : ce ne sont pas des écritures comptables.' };
}

/**
 * MI-26: delivered sales net of credit notes, what was collected, the cost of the units sold (net of returns),
 * the margin on them and the losses. Unsold purchases are never deducted, and the customs IFU stays apart
 * (on the trip), deducted once in the trip's own result.
 */
function tripSummary(documents, payments, moves) {
  const sales = documents.filter((d) => d.kind === 'sale' && isIssuedInvoice(d) && d.docType === 'invoice');
  const credits = documents.filter((d) => d.kind === 'sale' && d.docType === 'credit_note');
  const net = sales.reduce((s, d) => s + d.amountExcl - creditNotesOf(d, documents).reduce((x, c) => x + c.amountExcl, 0), 0);
  const costKnown = sales.every((d) => d.costExcl !== null && d.costExcl !== undefined);
  const costOfSold = costKnown ? sales.reduce((s, d) => s + d.costExcl, 0) - credits.reduce((s, c) => s + (c.costExcl ?? 0), 0) : null;
  const saleIds = new Set([...sales, ...credits].map((d) => d.id));
  const collected = payments.filter((p) => saleIds.has(p.documentId)).reduce((s, p) => s + (documents.find((d) => d.id === p.documentId)?.docType === 'credit_note' ? -p.value : p.value), 0);
  const lots = new Map(moves.filter((m) => m.kind === 'in').map((m) => [m.id, m]));
  const lossOf = (m) => {
    const lot = lots.get(m.lotId);
    return lot && lot.quantity > 0 && lot.totalCost !== null ? (lot.totalCost / lot.quantity) * m.quantity : 0;
  };
  const losses = Math.round(moves.filter((m) => m.kind === 'loss' && m.lossCause !== 'retour_fournisseur').reduce((s, m) => s + lossOf(m), 0));
  const receivables = sales.reduce((s, d) => s + Math.max(0, documentSettlement(d, payments, documents).outstanding), 0);
  // The client's Lots sheet values the closing stock at the landed unit cost, with losses valued apart.
  const stockFinal = Math.round(stockLots(moves).reduce((s, l) => {
    const entry = lots.get(l.id);
    return entry && entry.quantity > 0 && entry.totalCost !== null ? s + (entry.totalCost / entry.quantity) * l.remaining : s;
  }, 0));
  return {
    ventesNettes: net,
    stockFinal,
    encaisse: collected,
    creances: receivables,
    coutVendu: costOfSold,
    marge: costOfSold === null ? null : net - costOfSold,
    pertes: losses,
    ifu: 'à part : payé en douane, déduit une seule fois dans le résultat du voyage',
  };
}

const csvCell = (v) => {
  if (v === null || v === undefined) return '';
  const text = v instanceof Date ? v.toISOString().slice(0, 10) : neutralise(String(v));
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const units = (minor) => (minor === null || minor === undefined ? '' : (minor / 100).toFixed(2));

export async function simplifiedEntriesCsv(prisma, ctx, query) {
  const { lignes } = await simplifiedEntries(prisma, ctx, query);
  const head = ['evenement', 'date', 'type', 'piece', 'voyage', 'montant', 'tresorerie', 'quantite', 'article', 'original', 'motif'];
  const rows = lignes.map((l) => [l.evenement, l.date, l.type, l.piece, l.voyage, units(l.montant), units(l.tresorerie), l.quantite ?? '', l.article ?? '', l.original?.piece ?? '', l.motif ?? ''].map(csvCell).join(';'));
  return [head.join(';'), ...rows].join('\r\n');
}

export { LOT_COST_KINDS };
