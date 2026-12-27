import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { createDocument } from './finBusiness.service.js';
import { documentSettlement, isIssuedInvoice } from './finBusinessView.service.js';
import { COMMITTED_STATUSES, LATE_TOLERANCE_DAYS, PAYMENT_TERMS, PAYMENT_TERMS_VERSION, OVER_RECEPTION_POLICY, SUPPLIER_SCORE_WEIGHTS } from '../constants/finPurchasing.js';

/**
 * Lot Q (2026-12-06): the purchasing chain, on the screens of the client's public_cible files.
 *
 *   ECR-0259  « Demande et commande d'achat » — créer ; approuver ; recevoir ; annuler — « Commande ; engagé ;
 *             livraison attendue ; budget restant » ; « Engagement = quantité commandée × coût engagé ».
 *   ECR-0260  « Réception, retour et contrôle » — réceptionner ; refuser ; rattacher pièce — « Réception validée ;
 *             stock ; écart commande ; retour » ; « Écart quantité = commandé − accepté ».
 *   ECR-0258  « Fournisseurs et évaluations » — ajouter ; comparer ; signaler risque — « Score fournisseur
 *             explicable ; retards ; exposition » ; « Taux livraison conforme = livraisons conformes / reçues ».
 *
 * « Une source de donnée ne produit qu'un événement financier reconnu »: the RECEPTION brings the accepted
 * goods into the stock (one lot per line, at the ordered price); the supplier's invoice recorded from the
 * order is tied to it and brings nothing in — the stock is never counted twice.
 */

const DAY = 86_400_000;
const round2 = (n) => Math.round(n * 100) / 100;
const round3 = (n) => Math.round(n * 1000) / 1000;
const money = (n) => Math.round(n);
const pct = (part, whole) => (whole > 0 ? round2((part / whole) * 100) : null);
const sum = (rows, pick) => rows.reduce((total, row) => total + (pick(row) ?? 0), 0);
const monthOf = (date) => new Date(date).toISOString().slice(0, 7);
const active = (row) => !row.deletedAt;

// ---- reading -------------------------------------------------------------------------------------

async function loadPurchasing(prisma, businessId) {
  const [suppliers, orders, items, documents, payments, budgets] = await Promise.all([
    prisma.finBusinessContact.findMany({ where: { businessId, kind: 'supplier', deletedAt: null }, orderBy: { name: 'asc' } }),
    prisma.finBusinessPurchaseOrder.findMany({
      where: { businessId },
      orderBy: { number: 'desc' },
      include: { lines: { orderBy: { position: 'asc' }, include: { receptions: true } }, receptions: { orderBy: { receivedAt: 'asc' }, include: { lines: true } } },
    }),
    prisma.finBusinessItem.findMany({ where: { businessId, archivedAt: null }, orderBy: { name: 'asc' } }),
    prisma.finBusinessDocument.findMany({ where: { businessId, kind: 'purchase', deletedAt: null } }),
    prisma.finBusinessPayment.findMany({ where: { businessId, deletedAt: null } }),
    prisma.finBusinessBudget.findMany({ where: { businessId } }),
  ]);
  return { suppliers, orders, items, documents, payments, budgets };
}

function orderView(order, { suppliers, items, documents }, now) {
  const supplier = suppliers.find((s) => s.id === order.contactId);
  const itemName = new Map(items.map((i) => [i.id, i.name]));
  const closed = ['received', 'cancelled'].includes(order.status);
  const lines = order.lines.map((line) => {
    const received = sum(line.receptions, (r) => r.received);
    // What was isolated and later released is available too; what is still isolated waits.
    const accepted = sum(line.receptions, (r) => r.accepted + (r.releasedQty ?? 0));
    const held = sum(line.receptions, (r) => (r.held ?? 0) - (r.releasedQty ?? 0));
    const left = closed || order.status === 'draft' ? (order.status === 'draft' ? line.quantity : 0) : Math.max(0, line.quantity - accepted);
    return {
      id: line.id,
      itemId: line.itemId,
      article: line.itemId ? (itemName.get(line.itemId) ?? null) : null,
      label: line.label,
      quantite: line.quantity,
      prixUnitaire: line.unitPrice,
      montant: line.amount,
      recu: round3(received),
      accepte: round3(accepted),
      refuse: round3(received - accepted - held),
      enAttente: round3(held),
      // T-21 « 2 manquantes »: ordered and never received.
      manquant: round3(Math.max(0, line.quantity - received)),
      reste: round3(left),
      // ECR-0260 « Écart quantité = commandé − accepté ».
      ecart: round3(line.quantity - accepted),
    };
  });
  const invoices = documents.filter((d) => d.purchaseOrderId === order.id && active(d) && isIssuedInvoice(d));
  const total = sum(order.lines, (l) => l.amount);
  // ECR-0259 « Engagement = quantité commandée × coût engagé »: what is ordered and not yet received.
  const engaged = COMMITTED_STATUSES.includes(order.status) ? money(sum(lines, (l) => l.reste * l.prixUnitaire)) : 0;
  const receivedValue = money(sum(lines, (l) => l.accepte * l.prixUnitaire));
  const invoiced = invoices.length === 0 ? null : money(sum(invoices, (d) => d.amountExcl));
  // What this order still weighs on the budget: what it will cost (accepted + still awaited) and is not invoiced.
  const toInvoice = order.status === 'draft' || order.status === 'cancelled' ? 0 : Math.max(0, receivedValue + engaged - (invoiced ?? 0));
  const receptions = order.receptions.map((r) => {
    const rows = r.lines.map((rl) => {
      const line = order.lines.find((l) => l.id === rl.orderLineId);
      return { id: rl.id, label: line?.label ?? '—', recu: rl.received, accepte: rl.accepted, enAttente: round3((rl.held ?? 0) - (rl.releasedQty ?? 0)), libere: rl.releasedQty ?? 0, lot: rl.lotRef, defaut: rl.defect };
    });
    return { id: r.id, numero: r.number, date: r.receivedAt, piece: r.proof, note: r.note, lignes: rows, conforme: rows.every((x) => x.accepte === x.recu) };
  });
  return {
    id: order.id,
    numero: order.number,
    statut: order.status,
    contactId: order.contactId,
    fournisseur: supplier?.name ?? '—',
    commandeLe: order.orderedAt,
    attendueLe: order.expectedAt,
    // NOT-01079 « Date réelle > échéance »: an open order whose expected date has passed.
    enRetard: COMMITTED_STATUSES.includes(order.status) && order.expectedAt !== null && new Date(order.expectedAt).getTime() + LATE_TOLERANCE_DAYS * DAY < now.getTime(),
    conditions: order.paymentTerms,
    categorie: order.category,
    projet: order.project,
    projetId: order.projectId ?? null,
    centreCout: order.costCenter,
    note: order.note,
    approuveLe: order.approvedAt,
    annuleLe: order.cancelledAt,
    motifAnnulation: order.cancelReason,
    version: order.version,
    lignes: lines,
    total: money(total),
    engage: engaged,
    valeurRecue: receivedValue,
    facture: invoiced,
    // Invoice ≠ what was received: said, never corrected by the application.
    ecartFacture: invoiced === null ? null : invoiced - receivedValue,
    aFacturer: money(toInvoice),
    factures: invoices.map((d) => ({ id: d.id, numero: d.number, date: d.issuedAt, montantHT: d.amountExcl, taxe: d.taxAmount })),
    receptions,
    // NOT-01078 « Quantité reçue ≠ commandée : écart réception ».
    ecartReception: receptions.some((r) => !r.conforme) || (order.status === 'received' && lines.some((l) => l.ecart > 0)),
  };
}

function supplierView(supplier, orders, { documents, payments }) {
  const own = orders.filter((o) => o.contactId === supplier.id);
  const receptions = own.flatMap((o) => o.receptions.map((r) => ({ ...r, order: o })));
  const conform = receptions.filter((r) => r.conforme);
  const timed = receptions.filter((r) => r.order.attendueLe);
  const lateDays = (r) => Math.ceil((new Date(r.date) - new Date(r.order.attendueLe)) / DAY);
  const late = timed.filter((r) => lateDays(r) > LATE_TOLERANCE_DAYS);
  // ECR-0262 « Temps cycle commande = date livraison − date validation commande »: from the order's date (the
  // date the person gives it; the approval click may come later than a delivery typed afterwards).
  const cycles = receptions.map((r) => (new Date(r.date) - new Date(r.order.commandeLe)) / DAY);
  const conformRate = pct(conform.length, receptions.length);
  const onTimeRate = pct(timed.length - late.length, timed.length);
  const score = conformRate === null || onTimeRate === null ? null : Math.round(conformRate * SUPPLIER_SCORE_WEIGHTS.conformite + onTimeRate * SUPPLIER_SCORE_WEIGHTS.ponctualite);
  const invoices = documents.filter((d) => d.contactId === supplier.id && active(d) && isIssuedInvoice(d));
  const due = sum(invoices, (d) => Math.max(0, documentSettlement(d, payments.filter(active), documents).outstanding));
  const engaged = sum(own, (o) => o.engage);
  return {
    id: supplier.id,
    nom: supplier.name,
    conditions: supplier.paymentTerms,
    delaiHabituel: supplier.leadTimeDays,
    risque: supplier.riskFlaggedAt ? { le: supplier.riskFlaggedAt, note: supplier.riskNote } : null,
    evaluation: {
      commandes: own.filter((o) => o.statut !== 'draft' && o.statut !== 'cancelled').length,
      receptions: receptions.length,
      conformes: conform.length,
      tauxConformite: conformRate,
      aLHeure: timed.length - late.length,
      enRetard: late.length,
      tauxPonctualite: onTimeRate,
      retardMoyenJours: late.length === 0 ? null : round2(sum(late, lateDays) / late.length),
      delaiMoyenJours: cycles.length === 0 ? null : round2(sum(cycles, (c) => c) / cycles.length),
      score,
    },
    engage: money(engaged),
    du: money(due),
    // « exposition »: what is committed and not received, plus what is owed and not paid.
    exposition: money(engaged + due),
  };
}

function budgetRows(budgets, orders, documents, month) {
  return budgets
    .filter((b) => b.month === month)
    .map((b) => {
      const real = sum(
        documents.filter((d) => active(d) && isIssuedInvoice(d) && d.category === b.category && monthOf(d.issuedAt) === month),
        (d) => d.amountExcl,
      );
      const committed = sum(
        orders.filter((o) => o.categorie === b.category && monthOf(o.commandeLe) === month),
        (o) => o.aFacturer,
      );
      return { categorie: b.category, mois: month, budget: b.amount, reel: money(real), engage: money(committed), reste: money(b.amount - real - committed) };
    });
}

const stripAmounts = (order) => ({
  ...order,
  lignes: order.lignes.map(({ prixUnitaire, montant, ...rest }) => rest),
  total: undefined,
  engage: undefined,
  valeurRecue: undefined,
  facture: undefined,
  ecartFacture: undefined,
  aFacturer: undefined,
  factures: undefined,
});

/**
 * GP06-F002, GP06-F003, GP08-F003, GP09-F003 (2026-12-23): the real purchases of a project — the orders linked to it, each with
 * its receptions and supplier invoices, as the purchases screen computes them (order, reception, invoice: the gaps said,
 * never corrected). Without « finance.read » the amounts are left out, as on the purchases screen.
 */
export async function projectPurchases(prisma, ctx, projectId) {
  const data = await loadPurchasing(prisma, ctx.business.id);
  const now = new Date();
  const orders = data.orders.filter((o) => o.projectId === projectId).map((o) => orderView(o, data, now));
  const withValues = ctx.permissions.includes('finance.read');
  const rapproche = (o) => o.statut === 'received' && !o.ecartReception && o.ecartFacture === 0;
  return {
    commandes: withValues ? orders : orders.map(stripAmounts),
    synthese: {
      commandes: orders.length,
      rapprochees: orders.filter(rapproche).length,
      ecartsReception: orders.filter((o) => o.ecartReception).length,
      ecartsFacture: orders.filter((o) => o.ecartFacture !== null && o.ecartFacture !== 0).length,
      sansFacture: orders.filter((o) => o.facture === null && o.statut !== 'draft' && o.statut !== 'cancelled').length,
      ...(withValues ? { total: money(sum(orders, (o) => o.total)), recu: money(sum(orders, (o) => o.valeurRecue)), facture: money(sum(orders, (o) => o.facture ?? 0)) } : {}),
    },
  };
}

export async function purchasingOverview(prisma, ctx, { mois } = {}) {
  const now = new Date();
  const month = mois ?? monthOf(now);
  const data = await loadPurchasing(prisma, ctx.business.id);
  const orders = data.orders.map((o) => orderView(o, data, now));
  const withValues = ctx.permissions.includes('finance.read');
  const open = orders.filter((o) => COMMITTED_STATUSES.includes(o.statut));
  const out = {
    mois: month,
    references: { conditions: PAYMENT_TERMS, conditionsVersion: PAYMENT_TERMS_VERSION, surReception: OVER_RECEPTION_POLICY, poidsScore: SUPPLIER_SCORE_WEIGHTS },
    articles: data.items.map((i) => ({ id: i.id, name: i.name, unit: i.unit })),
    indicateurs: {
      brouillons: orders.filter((o) => o.statut === 'draft').length,
      ouvertes: open.length,
      enRetard: open.filter((o) => o.enRetard).length,
      ecartsReception: orders.filter((o) => o.ecartReception).length,
      ...(withValues ? { engage: money(sum(open, (o) => o.engage)), aFacturer: money(sum(orders, (o) => o.aFacturer)) } : {}),
    },
    commandes: withValues ? orders : orders.map(stripAmounts),
  };
  if (!withValues) {
    // DRT-007: the storekeeper sees what to receive, never a price or a supplier's exposure.
    out.fournisseurs = data.suppliers.map((s) => ({ id: s.id, nom: s.name, delaiHabituel: s.leadTimeDays }));
    return out;
  }
  out.fournisseurs = data.suppliers.map((s) => supplierView(s, orders, data));
  out.budgets = budgetRows(data.budgets, orders, data.documents, month);
  return out;
}

// ---- writing -------------------------------------------------------------------------------------

async function ownSupplier(prisma, businessId, id) {
  const supplier = await prisma.finBusinessContact.findFirst({ where: { id, businessId, deletedAt: null } });
  if (!supplier) throw new HttpError(404, 'Supplier not found', { reason: 'contactNotFound' });
  if (supplier.kind !== 'supplier') throw new HttpError(422, 'This contact is not a supplier', { reason: 'contactKindMismatch', expected: 'supplier' });
  return supplier;
}

async function ownOrder(prisma, businessId, id, include = undefined) {
  const order = await prisma.finBusinessPurchaseOrder.findFirst({ where: { id, businessId }, include });
  if (!order) throw new HttpError(404, 'Purchase order not found', { reason: 'purchaseOrderNotFound' });
  return order;
}

async function nextNumber(tx, model, businessId, prefix, date) {
  const head = `${prefix}-${new Date(date).getUTCFullYear()}-`;
  const last = await tx[model].findFirst({ where: { businessId, number: { startsWith: head } }, orderBy: { number: 'desc' }, select: { number: true } });
  const n = last ? Number(last.number.slice(head.length)) + 1 : 1;
  return `${head}${String(n).padStart(4, '0')}`;
}

/** ECR-0258: a supplier's terms and usual lead time. */
export async function updateSupplier(prisma, ctx, id, body) {
  const supplier = await ownSupplier(prisma, ctx.business.id, id);
  return prisma.$transaction(async (tx) => {
    const row = await tx.finBusinessContact.update({ where: { id: supplier.id }, data: { ...body, version: { increment: 1 } } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'purchase.supplier.updated', objectType: 'contact', objectId: id, details: { fields: Object.keys(body) } });
    return row;
  });
}

/** ECR-0258 « signaler risque »: flagged by hand, with why; lifted the same way. */
export async function flagSupplierRisk(prisma, ctx, id, { flagged, note }) {
  const supplier = await ownSupplier(prisma, ctx.business.id, id);
  if (flagged && !note) throw new HttpError(422, 'Say why the supplier is a risk', { reason: 'riskNoteRequired' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finBusinessContact.update({ where: { id: supplier.id }, data: flagged ? { riskFlaggedAt: new Date(), riskNote: note } : { riskFlaggedAt: null, riskNote: null } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: flagged ? 'purchase.supplier.riskFlagged' : 'purchase.supplier.riskLifted', objectType: 'contact', objectId: id, details: flagged ? { note } : {} });
    return row;
  });
}

/** ECR-0259 « Créer »: a draft order — it commits nothing until approved. */
export async function createPurchaseOrder(prisma, ctx, body) {
  const { business } = ctx;
  const supplier = await ownSupplier(prisma, business.id, body.contactId);
  if (body.expectedAt && new Date(body.expectedAt) < new Date(body.orderedAt)) throw new HttpError(422, 'Expected before ordered', { reason: 'expectedBeforeOrder' });
  const itemIds = [...new Set(body.lines.map((l) => l.itemId).filter(Boolean))];
  if (itemIds.length > 0) {
    const found = await prisma.finBusinessItem.count({ where: { businessId: business.id, id: { in: itemIds } } });
    if (found !== itemIds.length) throw new HttpError(404, 'Item not found', { reason: 'itemNotFound' });
  }
  // test.txt B5: the project named is one of this organisation's.
  const linked = body.projectId ? await prisma.finBusinessProject.findFirst({ where: { id: body.projectId, businessId: business.id }, select: { id: true, name: true } }) : null;
  if (body.projectId && !linked) throw new HttpError(422, 'This project is not one of the organisation', { reason: 'projectNotFound' });
  return prisma.$transaction(async (tx) => {
    const order = await tx.finBusinessPurchaseOrder.create({
      data: {
        businessId: business.id,
        contactId: supplier.id,
        number: await nextNumber(tx, 'finBusinessPurchaseOrder', business.id, 'BC', body.orderedAt),
        orderedAt: body.orderedAt,
        expectedAt: body.expectedAt ?? null,
        // The supplier's usual terms, unless the order says otherwise.
        paymentTerms: body.paymentTerms ?? supplier.paymentTerms ?? null,
        category: body.category ?? null,
        project: body.project ?? linked?.name ?? null,
        projectId: linked?.id ?? null,
        costCenter: body.costCenter ?? null,
        note: body.note ?? null,
        createdById: ctx.member.userId,
        lines: { create: body.lines.map((l, position) => ({ position, itemId: l.itemId ?? null, label: l.label, quantity: l.quantity, unitPrice: l.unitPrice, amount: money(l.quantity * l.unitPrice) })) },
      },
    });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'purchase.order.created', objectType: 'purchaseOrder', objectId: order.id, details: { number: order.number } });
    return order;
  });
}

/** ECR-0259 « approuver » / « annuler ». */
export async function movePurchaseOrder(prisma, ctx, id, step, body = {}) {
  const order = await ownOrder(prisma, ctx.business.id, id, { receptions: true });
  if (step === 'approuver') {
    if (!ctx.permissions.includes('purchase.approve')) throw new HttpError(403, 'Approving is for the managers', { reason: 'approvalNotAllowed' });
    if (order.status !== 'draft') throw new HttpError(409, 'Only a draft is approved', { reason: 'orderNotDraft' });
  } else {
    if (!['draft', 'approved'].includes(order.status)) throw new HttpError(409, 'This order cannot be cancelled', { reason: order.status === 'partial' ? 'orderPartlyReceived' : 'orderClosed' });
    if (!body.reason) throw new HttpError(422, 'Say why the order is cancelled', { reason: 'cancelReasonRequired' });
  }
  return prisma.$transaction(async (tx) => {
    const data = step === 'approuver' ? { status: 'approved', approvedAt: new Date(), approvedById: ctx.member.userId } : { status: 'cancelled', cancelledAt: new Date(), cancelReason: body.reason };
    const moved = await tx.finBusinessPurchaseOrder.updateMany({ where: { id, version: order.version }, data: { ...data, version: { increment: 1 } } });
    // « Un autre utilisateur a modifié cet élément »: never written over.
    if (moved.count === 0) throw new HttpError(409, 'The order changed meanwhile', { reason: 'versionConflict' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: step === 'approuver' ? 'purchase.order.approved' : 'purchase.order.cancelled', objectType: 'purchaseOrder', objectId: id, details: { number: order.number, ...(body.reason ? { reason: body.reason } : {}) } });
    return tx.finBusinessPurchaseOrder.findUnique({ where: { id } });
  });
}

/**
 * ECR-0260 « Réceptionner ; refuser ; rattacher pièce »: what came (received), what is kept (accepted), the
 * rest refused with its defect. The accepted goods of a stock item enter the stock as a lot, at the price
 * of the order. Refusing a whole delivery is a reception where nothing is accepted.
 */
export async function receivePurchaseOrder(prisma, ctx, id, body) {
  const { business } = ctx;
  const order = await ownOrder(prisma, business.id, id, { lines: { include: { receptions: true } } });
  if (!['approved', 'partial'].includes(order.status)) throw new HttpError(409, 'Only an approved order is received', { reason: order.status === 'draft' ? 'orderNotApproved' : 'orderClosed' });
  if (new Date(body.receivedAt) < new Date(order.orderedAt)) throw new HttpError(422, 'Received before ordered', { reason: 'receptionBeforeOrder' });
  if (body.depotId && !(await prisma.finBusinessDepot.findFirst({ where: { id: body.depotId, businessId: business.id, archivedAt: null } }))) throw new HttpError(404, 'Depot not found', { reason: 'depotNotFound' });
  const byId = new Map(order.lines.map((l) => [l.id, l]));
  const seen = new Set();
  for (const row of body.lines) {
    const line = byId.get(row.orderLineId);
    if (!line) throw new HttpError(404, 'Order line not found', { reason: 'orderLineNotFound' });
    if (seen.has(row.orderLineId)) throw new HttpError(422, 'A line is received once per reception', { reason: 'lineTwice' });
    seen.add(row.orderLineId);
    // R63-02 (MI-14): received = accepted (available) + held (isolated, waiting) + refused.
    const held = row.held ?? 0;
    if (row.accepted + held > row.received + 1e-9) throw new HttpError(422, 'Accepted more than received', { reason: 'acceptedExceedsReceived' });
    if (row.accepted + held < row.received && !row.defect) throw new HttpError(422, 'Say what was wrong with what is refused', { reason: 'defectRequired', line: line.label });
    const already = sum(line.receptions, (r) => r.accepted);
    if (OVER_RECEPTION_POLICY === 'refuse' && already + row.accepted > line.quantity + 1e-9) {
      throw new HttpError(422, 'More accepted than ordered', { reason: 'overReception', line: line.label, left: round3(line.quantity - already) });
    }
  }
  if (body.lines.every((r) => r.received === 0)) throw new HttpError(422, 'Nothing received', { reason: 'nothingReceived' });
  return prisma.$transaction(async (tx) => {
    const number = await nextNumber(tx, 'finBusinessReception', business.id, 'REC', body.receivedAt);
    const reception = await tx.finBusinessReception.create({ data: { businessId: business.id, orderId: order.id, number, receivedAt: body.receivedAt, proof: body.proof, note: body.note ?? null, createdById: ctx.member.userId } });
    for (const row of body.lines.filter((r) => r.received > 0)) {
      const line = byId.get(row.orderLineId);
      let stockMoveId = null;
      if (line.itemId && row.accepted > 0) {
        const move = await tx.finBusinessStockMove.create({
          data: { businessId: business.id, itemId: line.itemId, kind: 'in', quantity: row.accepted, totalCost: money(row.accepted * line.unitPrice), movedAt: body.receivedAt, depotId: body.depotId ?? null, lotRef: row.lotRef ?? number, note: `Réception ${number} — ${order.number}` },
        });
        stockMoveId = move.id;
      }
      await tx.finBusinessReceptionLine.create({ data: { receptionId: reception.id, orderLineId: line.id, received: row.received, accepted: row.accepted, held: row.held ?? 0, lotRef: row.lotRef ?? null, defect: row.defect ?? null, stockMoveId } });
    }
    const lines = await tx.finBusinessPurchaseOrderLine.findMany({ where: { orderId: order.id }, include: { receptions: true } });
    const complete = lines.every((l) => sum(l.receptions, (r) => r.accepted) + 1e-9 >= l.quantity);
    await tx.finBusinessPurchaseOrder.update({ where: { id: order.id }, data: { status: complete ? 'received' : 'partial', version: { increment: 1 } } });
    const refused = body.lines.some((r) => r.accepted + (r.held ?? 0) < r.received);
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: refused ? 'purchase.reception.withGap' : 'purchase.reception.recorded', objectType: 'purchaseOrder', objectId: order.id, details: { number, order: order.number, proof: body.proof } });
    return reception;
  });
}

/**
 * R63-02 (MI-14): releasing what a reception isolated. The released units enter the stock as a lot of their own,
 * at the order's price; never more than what is still isolated.
 */
export async function releaseHeld(prisma, ctx, lineId, body) {
  const { business } = ctx;
  const row = await prisma.finBusinessReceptionLine.findFirst({ where: { id: lineId, reception: { businessId: business.id } }, include: { reception: true, orderLine: true } });
  if (!row) throw new HttpError(404, 'Reception line not found', { reason: 'receptionLineNotFound' });
  const waiting = round3((row.held ?? 0) - (row.releasedQty ?? 0));
  if (body.quantity > waiting + 1e-9) throw new HttpError(422, 'More released than isolated', { reason: 'releaseExceedsHeld', max: waiting });
  if (new Date(body.releasedAt) < new Date(row.reception.receivedAt)) throw new HttpError(422, 'Released before received', { reason: 'releaseBeforeReception' });
  return prisma.$transaction(async (tx) => {
    const moved = await tx.finBusinessReceptionLine.updateMany({ where: { id: row.id, releasedQty: row.releasedQty }, data: { releasedQty: { increment: body.quantity } } });
    if (moved.count === 0) throw new HttpError(409, 'The reception changed meanwhile', { reason: 'versionConflict' });
    let lot = null;
    if (row.orderLine.itemId) {
      lot = await tx.finBusinessStockMove.create({ data: { businessId: business.id, itemId: row.orderLine.itemId, kind: 'in', quantity: body.quantity, totalCost: money(body.quantity * row.orderLine.unitPrice), movedAt: body.releasedAt, lotRef: row.lotRef ?? row.reception.number, note: `Libération — ${row.reception.number}` } });
    }
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'purchase.reception.released', objectType: 'purchaseOrder', objectId: row.orderLine.orderId, details: { reception: row.reception.number, quantity: body.quantity, proof: body.proof ?? null } });
    return { released: body.quantity, lotId: lot?.id ?? null, enAttente: round3(waiting - body.quantity) };
  });
}

/** « Solder »: the rest of a partly received order will not come — closed, the commitment released. */
export async function closePurchaseOrder(prisma, ctx, id, body) {
  const order = await ownOrder(prisma, ctx.business.id, id);
  if (order.status !== 'partial') throw new HttpError(409, 'Only a partly received order is closed this way', { reason: 'orderNotPartial' });
  if (!body.reason) throw new HttpError(422, 'Say why the rest will not come', { reason: 'cancelReasonRequired' });
  return prisma.$transaction(async (tx) => {
    const moved = await tx.finBusinessPurchaseOrder.updateMany({ where: { id, version: order.version }, data: { status: 'received', cancelReason: body.reason, version: { increment: 1 } } });
    if (moved.count === 0) throw new HttpError(409, 'The order changed meanwhile', { reason: 'versionConflict' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'purchase.order.closed', objectType: 'purchaseOrder', objectId: id, details: { number: order.number, reason: body.reason } });
    return tx.finBusinessPurchaseOrder.findUnique({ where: { id } });
  });
}

/**
 * The supplier's invoice for an order: a purchase document of the supplier, tied to the order, that brings
 * NOTHING into the stock (the receptions did). Its amount is the supplier's; a gap with what was received is
 * shown on the order, never corrected.
 */
export async function invoicePurchaseOrder(prisma, ctx, id, body) {
  if (!ctx.permissions.includes('documents.write')) throw new HttpError(403, 'Recording an invoice needs the documents right', { reason: 'documentsNotAllowed' });
  const order = await ownOrder(prisma, ctx.business.id, id);
  if (!['approved', 'partial', 'received'].includes(order.status)) throw new HttpError(409, 'Only an approved order is invoiced', { reason: order.status === 'draft' ? 'orderNotApproved' : 'orderClosed' });
  return createDocument(prisma, ctx, {
    kind: 'purchase',
    docType: 'invoice',
    number: body.number,
    label: body.label ?? `Facture ${order.number}`,
    contactId: order.contactId,
    issuedAt: body.issuedAt,
    dueAt: body.dueAt ?? null,
    amountExcl: body.amountExcl,
    taxAmount: body.taxAmount ?? 0,
    currency: ctx.business.currency,
    category: order.category ?? null,
    purchaseOrderId: order.id,
  });
}
