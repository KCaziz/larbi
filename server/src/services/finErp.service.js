import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { createDocument, lockItems } from './finBusiness.service.js';
import { stockLots } from './finBusinessPilot.service.js';
import { creditNotesOf, isIssuedInvoice } from './finBusinessView.service.js';
import { COST_CENTER_KINDS, COVERAGE_WINDOW_DAYS, INVENTORY_SURPLUS_COST, MAIN_DEPOT, RESERVING_STATUSES } from '../constants/finPurchasing.js';

/**
 * Lot Q, 2nd part (2026-12-06), from the client's public_cible files:
 *
 *   ECR-0261  « Stock et mouvements multi-dépôts » — transférer ; inventaire ; rapprocher — « Stock final ;
 *             valorisation ; alertes rupture » ; « Stock final = stock initial + entrées − sorties validées ± ajustements
 *             tracés » ; « Valeur stock CUMP » ; « Couverture stock = stock vendable / ventes moyennes par période » ;
 *             « Taux rupture stock = références en rupture / références suivies × 100 ».
 *   ECR-0262  « Ventes et commandes clients » — créer ; réserver ; livrer ; facturer — « Commandes ouvertes ; à
 *             livrer ; marge attendue » ; « CA commandes = somme des lignes nettes, distinct du CA facturé » ; « Temps
 *             cycle commande = date livraison − date validation commande ».
 *   ECR-0263 / ECR-0230  « Coûts et centres analytiques » — créer centre ; affecter ; comparer ; recalculer —
 *             « Coût alloué = coût commun × clé validée » ; « Coût par centre = charges directes + Σ charges communes
 *             × clés validées » ; « Marge brute = CA net − coûts directs ».
 *
 * The lots stay the one source of the stock: a transfer takes from a lot (kind `transfer`) and makes a lot of
 * the same unit cost in the other depot; a delivery takes from the lots (kind `out`) and the invoice made from
 * the order takes those very movements — never the stock a second time.
 */

const DAY = 86_400_000;
const round2 = (n) => Math.round(n * 100) / 100;
const round3 = (n) => Math.round(n * 1000) / 1000;
const money = (n) => Math.round(n);
const pct = (part, whole) => (whole > 0 ? round2((part / whole) * 100) : null);
const sum = (rows, pick) => rows.reduce((total, row) => total + (pick(row) ?? 0), 0);
const monthOf = (date) => new Date(date).toISOString().slice(0, 7);

async function nextNumber(tx, model, businessId, prefix, date) {
  const head = `${prefix}-${new Date(date).getUTCFullYear()}-`;
  const last = await tx[model].findFirst({ where: { businessId, number: { startsWith: head } }, orderBy: { number: 'desc' }, select: { number: true } });
  const n = last ? Number(last.number.slice(head.length)) + 1 : 1;
  return `${head}${String(n).padStart(4, '0')}`;
}

/** The lots with their depot. */
export function lotsWithDepot(moves) {
  const depotOf = new Map(moves.filter((m) => m.kind === 'in').map((m) => [m.id, m.depotId ?? null]));
  return stockLots(moves).map((lot) => ({ ...lot, depotId: depotOf.get(lot.id) ?? null }));
}

const average = (lots) => {
  // « Valeur stock CUMP = Σ coût / Σ quantités disponibles », over the lots whose cost is known.
  const known = lots.filter((l) => l.unitCost !== null && l.remaining > 0);
  const qty = sum(known, (l) => l.remaining);
  return qty > 0 ? sum(known, (l) => l.value) / qty : null;
};

// ---- ECR-0261: depots ----------------------------------------------------------------------------------

export async function depotsOverview(prisma, ctx) {
  const businessId = ctx.business.id;
  const withValues = ctx.permissions.includes('finance.read');
  const [depots, items, moves, inventories, orders] = await Promise.all([
    prisma.finBusinessDepot.findMany({ where: { businessId }, orderBy: { name: 'asc' } }),
    prisma.finBusinessItem.findMany({ where: { businessId, archivedAt: null }, orderBy: { name: 'asc' } }),
    prisma.finBusinessStockMove.findMany({ where: { businessId }, orderBy: { movedAt: 'asc' } }),
    prisma.finBusinessInventory.findMany({ where: { businessId }, orderBy: { countedAt: 'desc' }, include: { lines: true }, take: 20 }),
    prisma.finBusinessSalesOrder.findMany({ where: { businessId, status: { in: RESERVING_STATUSES } }, include: { lines: true } }),
  ]);
  const lots = lotsWithDepot(moves);
  const since = new Date(Date.now() - COVERAGE_WINDOW_DAYS * DAY);
  const places = [{ id: null, nom: MAIN_DEPOT }, ...depots.filter((d) => !d.archivedAt).map((d) => ({ id: d.id, nom: d.name, code: d.code }))];
  const rows = items.map((item) => {
    const mine = lots.filter((l) => l.itemId === item.id);
    const quantity = round3(sum(mine, (l) => Math.max(0, l.remaining)));
    const sold = sum(moves.filter((m) => m.itemId === item.id && m.kind === 'out' && new Date(m.movedAt) >= since), (m) => m.quantity);
    const monthlySales = sold > 0 ? (sold / COVERAGE_WINDOW_DAYS) * 30 : null;
    const reserved = round3(sum(orders.flatMap((o) => o.lines.filter((l) => l.itemId === item.id)), (l) => l.quantity - l.delivered));
    const cump = average(mine);
    return {
      id: item.id,
      nom: item.name,
      unite: item.unit,
      stockMinimum: item.minStock,
      quantite: quantity,
      reserve: reserved,
      disponible: round3(quantity - reserved),
      parDepot: places.map((p) => ({ depotId: p.id, quantite: round3(sum(mine.filter((l) => l.depotId === p.id), (l) => Math.max(0, l.remaining))) })).filter((x) => x.quantite > 0),
      // « Couverture stock »: months of sales the stock covers, from the sales of the last 90 days.
      couvertureMois: monthlySales ? round2(quantity / monthlySales) : null,
      rupture: quantity <= 0,
      sousMinimum: item.minStock !== null && quantity < item.minStock,
      ...(withValues ? { cump: cump === null ? null : round2(cump), valeur: mine.some((l) => l.value !== null) ? money(sum(mine, (l) => (l.remaining > 0 ? l.value : 0))) : null } : {}),
    };
  });
  const followed = rows.filter((r) => r.stockMinimum !== null);
  return {
    depots: places.map((p) => ({ ...p, articles: rows.filter((r) => r.parDepot.some((x) => x.depotId === p.id)).length, ...(withValues ? { valeur: money(sum(lots.filter((l) => l.depotId === p.id && l.remaining > 0), (l) => l.value)) } : {}) })),
    articles: rows,
    lots: lots.filter((l) => l.remaining > 0).map((l) => ({ id: l.id, itemId: l.itemId, depotId: l.depotId, lotRef: l.lotRef, reste: l.remaining, entreLe: l.movedAt })),
    alertes: {
      // NOT-01077 « Stock disponible < seuil paramétré ».
      sousMinimum: rows.filter((r) => r.sousMinimum).map((r) => ({ id: r.id, nom: r.nom, quantite: r.quantite, minimum: r.stockMinimum })),
      // « Taux rupture stock = références en rupture / références suivies × 100 ».
      tauxRupture: pct(followed.filter((r) => r.quantite < r.stockMinimum).length, followed.length),
    },
    inventaires: inventories.map((inv) => ({
      id: inv.id,
      numero: inv.number,
      depotId: inv.depotId,
      date: inv.countedAt,
      lignes: inv.lines.map((l) => ({ itemId: l.itemId, theorique: l.theoretical, compte: l.counted, ecart: round3(l.counted - l.theoretical), ...(withValues ? { valeurEcart: l.gapValue } : {}) })),
    })),
    ...(withValues ? { valeurTotale: money(sum(rows, (r) => r.valeur ?? 0)) } : {}),
  };
}

export async function createDepot(prisma, ctx, body) {
  const businessId = ctx.business.id;
  if (await prisma.finBusinessDepot.findFirst({ where: { businessId, name: body.name } })) throw new HttpError(409, 'This depot exists', { reason: 'duplicateDepot' });
  return prisma.$transaction(async (tx) => {
    const depot = await tx.finBusinessDepot.create({ data: { businessId, name: body.name, code: body.code ?? null } });
    await journal(tx, { businessId, actorId: ctx.member.userId, action: 'depot.created', objectType: 'depot', objectId: depot.id, details: { name: depot.name } });
    return depot;
  });
}

export async function ownDepot(prisma, businessId, id) {
  if (!id) return null;
  const depot = await prisma.finBusinessDepot.findFirst({ where: { id, businessId, archivedAt: null } });
  if (!depot) throw new HttpError(404, 'Depot not found', { reason: 'depotNotFound' });
  return depot;
}

/** The minimum stock of an item (NOT-01077). */
export async function setMinStock(prisma, ctx, itemId, body) {
  const item = await prisma.finBusinessItem.findFirst({ where: { id: itemId, businessId: ctx.business.id } });
  if (!item) throw new HttpError(404, 'Item not found', { reason: 'itemNotFound' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finBusinessItem.update({ where: { id: item.id }, data: { minStock: body.minStock, version: { increment: 1 } } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'item.minStock', objectType: 'item', objectId: item.id, details: { minStock: body.minStock } });
    return row;
  });
}

/** « Transférer »: from the lots of one depot, oldest first, to another — the value goes with the goods. */
export async function transferStock(prisma, ctx, body) {
  const businessId = ctx.business.id;
  const from = body.fromDepotId ?? null;
  const to = body.toDepotId ?? null;
  if (from === to) throw new HttpError(422, 'Two different depots', { reason: 'sameDepot' });
  await ownDepot(prisma, businessId, from);
  await ownDepot(prisma, businessId, to);
  const item = await prisma.finBusinessItem.findFirst({ where: { id: body.itemId, businessId } });
  if (!item) throw new HttpError(404, 'Item not found', { reason: 'itemNotFound' });
  return prisma.$transaction(async (tx) => {
    const moves = await tx.finBusinessStockMove.findMany({ where: { businessId, itemId: item.id }, orderBy: { movedAt: 'asc' } });
    const source = lotsWithDepot(moves).filter((l) => l.depotId === from && l.remaining > 0 && new Date(l.movedAt) <= new Date(body.movedAt));
    let left = body.quantity;
    if (sum(source, (l) => l.remaining) + 1e-9 < left) throw new HttpError(422, 'Not enough in this depot', { reason: 'notEnoughInDepot', available: round3(sum(source, (l) => l.remaining)) });
    for (const lot of source) {
      if (left <= 1e-9) break;
      const qty = round3(Math.min(left, lot.remaining));
      await tx.finBusinessStockMove.create({ data: { businessId, itemId: item.id, kind: 'transfer', lotId: lot.id, quantity: qty, movedAt: body.movedAt, note: body.note ?? 'Transfert' } });
      await tx.finBusinessStockMove.create({
        data: { businessId, itemId: item.id, kind: 'in', quantity: qty, totalCost: lot.unitCost === null ? 0 : money(lot.unitCost * qty), movedAt: body.movedAt, lotRef: lot.lotRef, depotId: to, note: body.note ?? 'Transfert' },
      });
      left = round3(left - qty);
    }
    await journal(tx, { businessId, actorId: ctx.member.userId, action: 'stock.transfer', objectType: 'item', objectId: item.id, details: { quantity: body.quantity, from, to } });
    return { transfere: body.quantity };
  });
}

/**
 * « Inventaire ; rapprocher »: the counted quantities of a depot against the theoretical ones; each gap is booked
 * (a shortfall as a loss of the oldest lots, a surplus as a lot at the average cost) and kept on the count.
 */
export async function recordInventory(prisma, ctx, body) {
  const businessId = ctx.business.id;
  const depotId = body.depotId ?? null;
  await ownDepot(prisma, businessId, depotId);
  return prisma.$transaction(async (tx) => {
    const number = await nextNumber(tx, 'finBusinessInventory', businessId, 'INV', body.countedAt);
    const inventory = await tx.finBusinessInventory.create({ data: { businessId, depotId, number, countedAt: body.countedAt, note: body.note ?? null, createdById: ctx.member.userId } });
    for (const row of body.lines) {
      const item = await tx.finBusinessItem.findFirst({ where: { id: row.itemId, businessId } });
      if (!item) throw new HttpError(404, 'Item not found', { reason: 'itemNotFound' });
      const moves = await tx.finBusinessStockMove.findMany({ where: { businessId, itemId: item.id }, orderBy: { movedAt: 'asc' } });
      const here = lotsWithDepot(moves).filter((l) => l.depotId === depotId && new Date(l.movedAt) <= new Date(body.countedAt));
      const theoretical = round3(sum(here, (l) => Math.max(0, l.remaining)));
      const gap = round3(row.counted - theoretical);
      const cump = average(here);
      if (gap < 0) {
        let left = -gap;
        for (const lot of here.filter((l) => l.remaining > 0)) {
          if (left <= 1e-9) break;
          const qty = round3(Math.min(left, lot.remaining));
          await tx.finBusinessStockMove.create({ data: { businessId, itemId: item.id, kind: 'loss', lotId: lot.id, quantity: qty, movedAt: body.countedAt, note: `Inventaire ${number}` } });
          left = round3(left - qty);
        }
      } else if (gap > 0) {
        await tx.finBusinessStockMove.create({
          data: { businessId, itemId: item.id, kind: 'in', quantity: gap, totalCost: INVENTORY_SURPLUS_COST === 'average' && cump !== null ? money(cump * gap) : 0, movedAt: body.countedAt, lotRef: number, depotId, note: `Inventaire ${number}` },
        });
      }
      await tx.finBusinessInventoryLine.create({ data: { inventoryId: inventory.id, itemId: item.id, theoretical, counted: row.counted, gapValue: cump === null ? null : money(cump * gap) } });
    }
    await journal(tx, { businessId, actorId: ctx.member.userId, action: 'stock.inventory', objectType: 'inventory', objectId: inventory.id, details: { number, lines: body.lines.length } });
    return inventory;
  });
}

// ---- ECR-0262: customer orders -------------------------------------------------------------------------

function salesOrderView(order, { contacts, lots, documents }) {
  const client = contacts.find((c) => c.id === order.contactId);
  const lines = order.lines.map((l) => {
    const cump = l.itemId ? average(lots.filter((x) => x.itemId === l.itemId)) : null;
    return {
      id: l.id,
      itemId: l.itemId,
      label: l.label,
      quantite: l.quantity,
      prixUnitaire: l.unitPrice,
      remise: l.discountRate,
      montantNet: l.amount,
      livre: l.delivered,
      facture: l.invoiced,
      aLivrer: order.status === 'cancelled' ? 0 : round3(l.quantity - l.delivered),
      aFacturer: round3(l.delivered - l.invoiced),
      // « marge attendue »: the net line less its quantity at today's average cost (null without a known cost).
      margeAttendue: !l.itemId ? null : cump === null ? null : money(l.amount - cump * l.quantity),
    };
  });
  const invoices = documents.filter((d) => d.salesOrderId === order.id && isIssuedInvoice(d));
  const firstDelivery = order.deliveries.map((d) => new Date(d.deliveredAt)).sort((a, b) => a - b)[0];
  return {
    id: order.id,
    numero: order.number,
    statut: order.status,
    contactId: order.contactId,
    client: client?.name ?? '—',
    commandeLe: order.orderedAt,
    souhaiteLe: order.wantedAt,
    transporteur: order.carrier,
    projet: order.project,
    note: order.note,
    motifAnnulation: order.cancelReason,
    enRetard: RESERVING_STATUSES.includes(order.status) && order.wantedAt !== null && new Date(order.wantedAt) < new Date(),
    lignes: lines,
    // « CA commandes = somme des lignes nettes, distinct du CA facturé ».
    montantNet: money(sum(lines, (l) => l.montantNet)),
    factureHT: money(sum(invoices, (d) => d.amountExcl - sum(creditNotesOf(d, documents), (c) => c.amountExcl))),
    margeAttendue: lines.some((l) => l.itemId && l.margeAttendue === null) ? null : money(sum(lines, (l) => l.margeAttendue ?? 0)),
    // « Temps cycle commande = date livraison − date validation commande ».
    cycleJours: firstDelivery ? round2((firstDelivery - new Date(order.orderedAt)) / DAY) : null,
    livraisons: order.deliveries.map((d) => ({ id: d.id, numero: d.number, date: d.deliveredAt, lignes: d.lines, transporteur: d.carrier })),
    factures: invoices.map((d) => ({ id: d.id, numero: d.number, date: d.issuedAt, montantHT: d.amountExcl })),
    version: order.version,
  };
}

export async function salesOrdersOverview(prisma, ctx) {
  const businessId = ctx.business.id;
  const withValues = ctx.permissions.includes('finance.read');
  const [orders, contacts, moves, documents] = await Promise.all([
    prisma.finBusinessSalesOrder.findMany({ where: { businessId }, orderBy: { number: 'desc' }, include: { lines: { orderBy: { position: 'asc' } }, deliveries: { orderBy: { deliveredAt: 'asc' } } } }),
    prisma.finBusinessContact.findMany({ where: { businessId, kind: 'client', deletedAt: null }, orderBy: { name: 'asc' } }),
    prisma.finBusinessStockMove.findMany({ where: { businessId } }),
    prisma.finBusinessDocument.findMany({ where: { businessId, kind: 'sale', deletedAt: null } }),
  ]);
  const lots = lotsWithDepot(moves);
  const rows = orders.map((o) => salesOrderView(o, { contacts, lots, documents }));
  const open = rows.filter((o) => RESERVING_STATUSES.includes(o.statut));
  const strip = (o) => ({ ...o, lignes: o.lignes.map(({ prixUnitaire, montantNet, margeAttendue, ...rest }) => rest), montantNet: undefined, factureHT: undefined, margeAttendue: undefined, factures: undefined });
  return {
    clients: contacts.map((c) => ({ id: c.id, nom: c.name })),
    indicateurs: {
      ouvertes: open.length,
      aLivrer: open.filter((o) => o.lignes.some((l) => l.aLivrer > 0)).length,
      aFacturer: rows.filter((o) => o.lignes.some((l) => l.aFacturer > 0)).length,
      enRetard: open.filter((o) => o.enRetard).length,
      ...(withValues ? { caCommandes: money(sum(open, (o) => o.montantNet)), margeAttendue: open.some((o) => o.margeAttendue === null) ? null : money(sum(open, (o) => o.margeAttendue)) } : {}),
    },
    commandes: withValues ? rows : rows.map(strip),
  };
}

async function ownSalesOrder(prisma, businessId, id) {
  const order = await prisma.finBusinessSalesOrder.findFirst({ where: { id, businessId }, include: { lines: { orderBy: { position: 'asc' } } } });
  if (!order) throw new HttpError(404, 'Customer order not found', { reason: 'salesOrderNotFound' });
  return order;
}

export async function createSalesOrder(prisma, ctx, body) {
  const businessId = ctx.business.id;
  const client = await prisma.finBusinessContact.findFirst({ where: { id: body.contactId, businessId, deletedAt: null } });
  if (!client) throw new HttpError(404, 'Contact not found', { reason: 'contactNotFound' });
  if (client.kind !== 'client') throw new HttpError(422, 'This contact is not a client', { reason: 'contactKindMismatch', expected: 'client' });
  if (body.wantedAt && new Date(body.wantedAt) < new Date(body.orderedAt)) throw new HttpError(422, 'Wanted before ordered', { reason: 'expectedBeforeOrder' });
  const itemIds = [...new Set(body.lines.map((l) => l.itemId).filter(Boolean))];
  if (itemIds.length && (await prisma.finBusinessItem.count({ where: { businessId, id: { in: itemIds } } })) !== itemIds.length) throw new HttpError(404, 'Item not found', { reason: 'itemNotFound' });
  return prisma.$transaction(async (tx) => {
    const order = await tx.finBusinessSalesOrder.create({
      data: {
        businessId,
        contactId: client.id,
        number: await nextNumber(tx, 'finBusinessSalesOrder', businessId, 'CC', body.orderedAt),
        orderedAt: body.orderedAt,
        wantedAt: body.wantedAt ?? null,
        carrier: body.carrier ?? null,
        project: body.project ?? null,
        note: body.note ?? null,
        createdById: ctx.member.userId,
        lines: {
          create: body.lines.map((l, position) => ({ position, itemId: l.itemId ?? null, label: l.label, quantity: l.quantity, unitPrice: l.unitPrice, discountRate: l.discountRate ?? 0, amount: money(l.quantity * l.unitPrice * (1 - (l.discountRate ?? 0) / 100)) })),
        },
      },
    });
    await journal(tx, { businessId, actorId: ctx.member.userId, action: 'salesorder.created', objectType: 'salesOrder', objectId: order.id, details: { number: order.number } });
    return order;
  });
}

/** « Réserver » (confirm: the undelivered quantities are reserved) and « annuler ». */
export async function moveSalesOrder(prisma, ctx, id, step, body = {}) {
  const order = await ownSalesOrder(prisma, ctx.business.id, id);
  let data;
  if (step === 'confirmer') {
    if (order.status !== 'draft') throw new HttpError(409, 'Only a draft is confirmed', { reason: 'orderNotDraft' });
    data = { status: 'confirmed', confirmedAt: new Date() };
  } else {
    if (!['draft', 'confirmed'].includes(order.status)) throw new HttpError(409, 'This order cannot be cancelled', { reason: order.status === 'partial' ? 'orderPartlyDelivered' : 'orderClosed' });
    if (!body.reason) throw new HttpError(422, 'Say why', { reason: 'cancelReasonRequired' });
    data = { status: 'cancelled', cancelledAt: new Date(), cancelReason: body.reason };
  }
  return prisma.$transaction(async (tx) => {
    const moved = await tx.finBusinessSalesOrder.updateMany({ where: { id, version: order.version }, data: { ...data, version: { increment: 1 } } });
    if (moved.count === 0) throw new HttpError(409, 'The order changed meanwhile', { reason: 'versionConflict' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: step === 'confirmer' ? 'salesorder.confirmed' : 'salesorder.cancelled', objectType: 'salesOrder', objectId: id, details: { number: order.number } });
    return tx.finBusinessSalesOrder.findUnique({ where: { id } });
  });
}

/** « Livrer »: the goods leave the lots (of the depot chosen, oldest first) with their delivery note. */
export async function deliverSalesOrder(prisma, ctx, id, body) {
  const businessId = ctx.business.id;
  const order = await ownSalesOrder(prisma, businessId, id);
  if (!RESERVING_STATUSES.includes(order.status)) throw new HttpError(409, 'Only a confirmed order is delivered', { reason: order.status === 'draft' ? 'orderNotConfirmed' : 'orderClosed' });
  if (new Date(body.deliveredAt) < new Date(order.orderedAt)) throw new HttpError(422, 'Delivered before ordered', { reason: 'deliveryBeforeOrder' });
  const depotId = body.depotId ?? null;
  await ownDepot(prisma, businessId, depotId);
  const byId = new Map(order.lines.map((l) => [l.id, l]));
  const rows = body.lines.filter((r) => r.quantity > 0);
  if (rows.length === 0) throw new HttpError(422, 'Nothing delivered', { reason: 'nothingDelivered' });
  for (const r of rows) {
    const line = byId.get(r.lineId);
    if (!line) throw new HttpError(404, 'Order line not found', { reason: 'orderLineNotFound' });
    if (line.delivered + r.quantity > line.quantity + 1e-9) throw new HttpError(422, 'More than ordered', { reason: 'overDelivery', line: line.label, left: round3(line.quantity - line.delivered) });
  }
  return prisma.$transaction(async (tx) => {
    // R63-06 (MI-18, T-28): two deliveries of the same goods at the same moment — the items are locked, and what
    // the order still has to deliver is read again once the lock is held.
    await lockItems(tx, rows.map((r) => byId.get(r.lineId).itemId));
    for (const r of rows) {
      const fresh = await tx.finBusinessSalesOrderLine.findUnique({ where: { id: r.lineId } });
      if (fresh.delivered + r.quantity > fresh.quantity + 1e-9) throw new HttpError(422, 'More than ordered', { reason: 'overDelivery', line: fresh.label, left: round3(fresh.quantity - fresh.delivered) });
    }
    const number = await nextNumber(tx, 'finBusinessSalesDelivery', businessId, 'BL', body.deliveredAt);
    const delivery = await tx.finBusinessSalesDelivery.create({ data: { businessId, orderId: order.id, number, deliveredAt: body.deliveredAt, lines: rows.map((r) => ({ lineId: r.lineId, quantity: r.quantity })), carrier: body.carrier ?? order.carrier ?? null, createdById: ctx.member.userId } });
    for (const r of rows) {
      const line = byId.get(r.lineId);
      if (line.itemId) {
        const moves = await tx.finBusinessStockMove.findMany({ where: { businessId, itemId: line.itemId }, orderBy: { movedAt: 'asc' } });
        const here = lotsWithDepot(moves).filter((l) => l.depotId === depotId && l.remaining > 0 && new Date(l.movedAt) <= new Date(body.deliveredAt));
        let left = r.quantity;
        if (sum(here, (l) => l.remaining) + 1e-9 < left) throw new HttpError(422, 'Not enough in stock', { reason: 'notEnoughStock', item: line.label, missing: round3(left - sum(here, (l) => l.remaining)) });
        for (const lot of here) {
          if (left <= 1e-9) break;
          const qty = round3(Math.min(left, lot.remaining));
          await tx.finBusinessStockMove.create({ data: { businessId, itemId: line.itemId, kind: 'out', lotId: lot.id, quantity: qty, movedAt: body.deliveredAt, deliveryId: delivery.id, note: `Livraison ${number} — ${order.number}` } });
          left = round3(left - qty);
        }
      }
      await tx.finBusinessSalesOrderLine.update({ where: { id: line.id }, data: { delivered: { increment: r.quantity } } });
    }
    const lines = await tx.finBusinessSalesOrderLine.findMany({ where: { orderId: order.id } });
    const complete = lines.every((l) => l.delivered + 1e-9 >= l.quantity);
    await tx.finBusinessSalesOrder.update({ where: { id: order.id }, data: { status: complete ? 'delivered' : 'partial', version: { increment: 1 } } });
    await journal(tx, { businessId, actorId: ctx.member.userId, action: 'salesorder.delivered', objectType: 'salesOrder', objectId: order.id, details: { number, order: order.number } });
    return delivery;
  });
}

/**
 * « Facturer »: one invoice for what is delivered and not yet invoiced, at the order's net prices. The goods
 * left with their deliveries: the invoice takes those movements (its cost of sales), never the stock again.
 */
export async function invoiceSalesOrder(prisma, ctx, id, body) {
  if (!ctx.permissions.includes('documents.write')) throw new HttpError(403, 'Invoicing needs the documents right', { reason: 'documentsNotAllowed' });
  const businessId = ctx.business.id;
  const order = await ownSalesOrder(prisma, businessId, id);
  const due = order.lines.filter((l) => l.delivered - l.invoiced > 1e-9);
  if (due.length === 0) throw new HttpError(422, 'Nothing delivered to invoice', { reason: 'nothingToInvoice' });
  const lines = due.map((l) => {
    const qty = round3(l.delivered - l.invoiced);
    const unit = money(l.unitPrice * (1 - l.discountRate / 100));
    return { label: l.discountRate ? `${l.label} (remise ${l.discountRate} %)` : l.label, quantity: qty, unitPrice: unit, ...(l.itemId ? { itemId: l.itemId } : {}) };
  });
  const document = await createDocument(prisma, ctx, {
    kind: 'sale',
    docType: 'invoice',
    label: body.label ?? `Commande ${order.number}`,
    contactId: order.contactId,
    issuedAt: body.issuedAt,
    dueAt: body.dueAt ?? null,
    lines,
    taxAmount: body.taxAmount ?? 0,
    currency: ctx.business.currency,
    salesOrderId: order.id,
    stockMoved: true,
  });
  return prisma.$transaction(async (tx) => {
    const deliveries = await tx.finBusinessSalesDelivery.findMany({ where: { orderId: order.id }, select: { id: true } });
    const moves = await tx.finBusinessStockMove.findMany({ where: { businessId, deliveryId: { in: deliveries.map((d) => d.id) }, documentId: null } });
    if (moves.length > 0) {
      await tx.finBusinessStockMove.updateMany({ where: { id: { in: moves.map((m) => m.id) } }, data: { documentId: document.id } });
      // The cost of sales of the invoice: what its movements took from their lots.
      const all = await tx.finBusinessStockMove.findMany({ where: { businessId, itemId: { in: [...new Set(moves.map((m) => m.itemId))] } } });
      const unit = new Map(stockLots(all).map((l) => [l.id, l.unitCost]));
      const cost = moves.every((m) => unit.get(m.lotId) !== null && unit.get(m.lotId) !== undefined) ? money(sum(moves, (m) => unit.get(m.lotId) * m.quantity)) : null;
      if (cost !== null) await tx.finBusinessDocument.update({ where: { id: document.id }, data: { costExcl: cost } });
    }
    for (const l of due) await tx.finBusinessSalesOrderLine.update({ where: { id: l.id }, data: { invoiced: l.delivered } });
    await journal(tx, { businessId, actorId: ctx.member.userId, action: 'salesorder.invoiced', objectType: 'salesOrder', objectId: order.id, details: { number: order.number, invoice: document.number } });
    return document;
  });
}

// ---- ECR-0263 / ECR-0230: cost centres ------------------------------------------------------------------

export async function analyticsOverview(prisma, ctx, { mois } = {}) {
  const businessId = ctx.business.id;
  const month = mois ?? monthOf(new Date());
  const [centers, keys, documents] = await Promise.all([
    prisma.finBusinessCostCenter.findMany({ where: { businessId, archivedAt: null }, orderBy: { name: 'asc' } }),
    prisma.finBusinessAllocationKey.findMany({ where: { businessId, month } }),
    prisma.finBusinessDocument.findMany({ where: { businessId, deletedAt: null } }),
  ]);
  const ofMonth = documents.filter((d) => isIssuedInvoice(d) && monthOf(d.issuedAt) === month);
  const net = (d) => d.amountExcl - sum(creditNotesOf(d, documents), (c) => c.amountExcl);
  const sales = ofMonth.filter((d) => d.kind === 'sale');
  const purchases = ofMonth.filter((d) => d.kind === 'purchase');
  const common = purchases.filter((d) => !d.costCenterId);
  const commonTotal = money(sum(common, net));
  const keyed = keys.length > 0 && Math.abs(sum(keys, (k) => k.share) - 100) < 0.01;
  const directTotal = sum(purchases.filter((d) => d.costCenterId), net);
  const rows = centers.map((c) => {
    const revenue = money(sum(sales.filter((d) => d.costCenterId === c.id), net));
    const direct = money(sum(purchases.filter((d) => d.costCenterId === c.id), net));
    const key = keys.find((k) => k.costCenterId === c.id);
    // « Coût alloué = coût commun × clé validée »: without a validated key for the month, not computed.
    const allocated = !keyed ? null : money((commonTotal * (key?.share ?? 0)) / 100);
    const full = allocated === null ? null : direct + allocated;
    return {
      id: c.id,
      nom: c.name,
      code: c.code,
      nature: c.kind,
      budget: c.monthlyBudget,
      ventes: revenue,
      coutsDirects: direct,
      cle: key?.share ?? null,
      baseCle: key?.basis ?? null,
      coutsAlloues: allocated,
      coutComplet: full,
      // « Marge brute = CA net − coûts directs »; the margin after the common costs allocated.
      margeBrute: revenue - direct,
      tauxMargeBrute: pct(revenue - direct, revenue),
      margeNette: full === null ? null : revenue - full,
      ecartBudget: c.monthlyBudget === null || full === null ? null : full - c.monthlyBudget,
      // « Répartition des dépenses par projet = Σ dépenses affectées / Σ dépenses affectées du périmètre × 100 ».
      partDepenses: pct(direct, directTotal),
    };
  });
  const revenueAll = money(sum(sales, net));
  const costsAll = money(sum(purchases, net));
  return {
    mois: month,
    references: { natures: COST_CENTER_KINDS },
    centres: rows,
    cles: { valide: keyed, total: round2(sum(keys, (k) => k.share)) },
    chargesCommunes: commonTotal,
    nonAffecte: { ventes: money(sum(sales.filter((d) => !d.costCenterId), net)), achats: commonTotal },
    // « État de résultat de gestion = CA net − coûts directs imputés − charges affectées »: the documents of the
    // month only (payroll and depreciation are not in the documents — said on screen).
    resultatGestion: { ventes: revenueAll, charges: costsAll, resultat: revenueAll - costsAll },
    documents: ofMonth.map((d) => ({ id: d.id, sens: d.kind, numero: d.number, libelle: d.label, date: d.issuedAt, montantHT: net(d), centreId: d.costCenterId })),
  };
}

export async function createCostCenter(prisma, ctx, body) {
  const businessId = ctx.business.id;
  if (await prisma.finBusinessCostCenter.findFirst({ where: { businessId, name: body.name } })) throw new HttpError(409, 'This centre exists', { reason: 'duplicateCostCenter' });
  return prisma.$transaction(async (tx) => {
    const center = await tx.finBusinessCostCenter.create({ data: { businessId, name: body.name, code: body.code ?? null, kind: body.kind, monthlyBudget: body.monthlyBudget ?? null } });
    await journal(tx, { businessId, actorId: ctx.member.userId, action: 'analytics.center.created', objectType: 'costCenter', objectId: center.id, details: { name: center.name } });
    return center;
  });
}

/** « Affecter »: a sale or a purchase to a centre (or back to the common costs). */
export async function assignDocument(prisma, ctx, body) {
  const businessId = ctx.business.id;
  const doc = await prisma.finBusinessDocument.findFirst({ where: { id: body.documentId, businessId, deletedAt: null } });
  if (!doc) throw new HttpError(404, 'Document not found', { reason: 'documentNotFound' });
  if (body.costCenterId && !(await prisma.finBusinessCostCenter.findFirst({ where: { id: body.costCenterId, businessId, archivedAt: null } }))) throw new HttpError(404, 'Centre not found', { reason: 'costCenterNotFound' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finBusinessDocument.update({ where: { id: doc.id }, data: { costCenterId: body.costCenterId ?? null } });
    await journal(tx, { businessId, actorId: ctx.member.userId, action: 'analytics.assigned', objectType: 'document', objectId: doc.id, details: { costCenterId: body.costCenterId ?? null } });
    return row;
  });
}

/** The keys of a month, validated together: their shares make 100 %. */
export async function setAllocationKeys(prisma, ctx, body) {
  const businessId = ctx.business.id;
  const total = sum(body.shares, (s) => s.share);
  if (Math.abs(total - 100) >= 0.01) throw new HttpError(422, 'The shares make 100 %', { reason: 'keysNot100', total: round2(total) });
  const ids = body.shares.map((s) => s.costCenterId);
  if (new Set(ids).size !== ids.length) throw new HttpError(422, 'A centre appears once', { reason: 'centerTwice' });
  if ((await prisma.finBusinessCostCenter.count({ where: { businessId, id: { in: ids } } })) !== ids.length) throw new HttpError(404, 'Centre not found', { reason: 'costCenterNotFound' });
  return prisma.$transaction(async (tx) => {
    await tx.finBusinessAllocationKey.deleteMany({ where: { businessId, month: body.month } });
    for (const s of body.shares) await tx.finBusinessAllocationKey.create({ data: { businessId, costCenterId: s.costCenterId, month: body.month, share: s.share, basis: body.basis ?? null, validatedById: ctx.member.userId } });
    await journal(tx, { businessId, actorId: ctx.member.userId, action: 'analytics.keys.validated', objectType: 'organisation', objectId: businessId, details: { month: body.month, shares: body.shares } });
    return { mois: body.month, total: 100 };
  });
}
