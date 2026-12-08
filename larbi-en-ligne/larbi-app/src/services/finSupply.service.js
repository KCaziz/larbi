import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { stockLots } from './finBusinessPilot.service.js';
import { createPurchaseOrder } from './finPurchasing.service.js';
import { COVERAGE_WINDOW_DAYS, RESERVING_STATUSES } from '../constants/finPurchasing.js';

// ECR-0086 (Micro-entreprise) « Plan de réapprovisionnement » and ECR-0121 (PMI) « Approvisionnement industriel ».
//   Champs : article / matière ; ventes moyennes jour ; délai fournisseur ; stock sécurité ; fournisseur ; prix.
//   Sorties : quantité conseillée, rupture estimée, impact cash ; calendrier de commandes, coût total,
//             dépendance fournisseur.
//   Règles : seuil de commande = consommation pendant le délai + stock de sécurité ;
//            coût rendu = prix + transport + coûts documentés.
//   Actions : calculer ; comparer fournisseurs / offres ; créer proposition d'achat ; planifier commandes ; voir cash.
// DEFAULTS, to be confirmed: a replenishment covers 30 days of demand beyond the threshold; the orders already
// placed (draft or approved) count as coming in; a supplier above half of the planned purchases is a dependency.

export const REORDER_COVER_DAYS = 30;
const DEPENDENCY_SHARE = 0.5;
const OPEN_PURCHASE = ['draft', 'approved'];
const DAY = 86_400_000;
const round3 = (n) => Math.round(n * 1000) / 1000;
const sum = (rows, pick) => rows.reduce((total, row) => total + (pick(row) ?? 0), 0);
const iso = (date) => new Date(date).toISOString().slice(0, 10);

const landed = (o) => o.unitPrice + o.transport + o.otherCosts;
const offerView = (o, best) => ({
  id: o.id,
  fournisseurId: o.contactId,
  fournisseur: o.contact?.name ?? null,
  prix: o.unitPrice,
  transport: o.transport,
  autresCouts: o.otherCosts,
  coutRendu: landed(o),
  ecartAuMeilleur: best ? landed(o) - landed(best) : 0,
  delaiJours: o.leadDays,
  quantiteMin: o.minQty,
  valableJusquau: o.validUntil ? iso(o.validUntil) : null,
  note: o.note,
});

/** The plan of every item followed (now = the day of the calculation). */
export async function supplyPlan(prisma, ctx, now = new Date()) {
  const businessId = ctx.business.id;
  const [items, moves, sales, purchases] = await Promise.all([
    prisma.finBusinessItem.findMany({ where: { businessId, archivedAt: null }, include: { supplyOffers: { include: { contact: { select: { name: true } } } } }, orderBy: { name: 'asc' } }),
    prisma.finBusinessStockMove.findMany({ where: { businessId }, orderBy: { movedAt: 'asc' } }),
    prisma.finBusinessSalesOrder.findMany({ where: { businessId, status: { in: RESERVING_STATUSES } }, include: { lines: true } }),
    prisma.finBusinessPurchaseOrder.findMany({ where: { businessId, status: { in: OPEN_PURCHASE } }, include: { lines: true } }),
  ]);
  const lots = stockLots(moves);
  const since = new Date(now.getTime() - COVERAGE_WINDOW_DAYS * DAY);
  const today = new Date(`${iso(now)}T00:00:00.000Z`);
  const rows = items.map((item) => {
    const stock = round3(sum(lots.filter((l) => l.itemId === item.id), (l) => Math.max(0, l.remaining)));
    const reserved = round3(sum(sales.flatMap((o) => o.lines.filter((l) => l.itemId === item.id)), (l) => l.quantity - l.delivered));
    const incoming = round3(sum(purchases.flatMap((o) => o.lines.filter((l) => l.itemId === item.id)), (l) => l.quantity));
    const outflow = sum(moves.filter((m) => m.itemId === item.id && m.kind === 'out' && new Date(m.movedAt) >= since), (m) => m.quantity);
    const demand = item.dailyDemand ?? (outflow > 0 ? round3(outflow / COVERAGE_WINDOW_DAYS) : null);
    const valid = item.supplyOffers.filter((o) => !o.validUntil || new Date(o.validUntil) >= today);
    const best = [...valid].sort((a, b) => landed(a) - landed(b) || a.leadDays - b.leadDays)[0] ?? null;
    const available = round3(stock - reserved + incoming);
    const missing = [...(demand === null ? ['ventesMoyennesJour'] : []), ...(best === null ? ['offreFournisseur'] : [])];
    let plan = null;
    if (missing.length === 0) {
      const safety = item.safetyStock ?? 0;
      // « Seuil de commande = consommation pendant délai + stock sécurité »
      const threshold = round3(demand * best.leadDays + safety);
      const need = available <= threshold ? Math.ceil(threshold + demand * REORDER_COVER_DAYS - available) : 0;
      const quantity = need > 0 ? Math.max(need, Math.ceil(best.minQty ?? 0)) : 0;
      const daysLeft = demand > 0 ? Math.floor(Math.max(0, available - safety) / demand) : null;
      const shortage = demand > 0 ? new Date(today.getTime() + Math.floor(Math.max(0, available) / demand) * DAY) : null;
      // Order so that the goods arrive before the safety stock is touched.
      const orderOn = daysLeft === null ? null : new Date(today.getTime() + Math.max(0, daysLeft - best.leadDays) * DAY);
      plan = {
        seuilCommande: threshold,
        quantiteConseillee: quantity,
        ruptureEstimee: shortage ? iso(shortage) : null,
        commanderLe: quantity > 0 ? iso(today) : orderOn ? iso(orderOn) : null,
        aCommander: quantity > 0,
        impactCash: quantity > 0 ? Math.round(quantity * landed(best)) : 0,
        fournisseurId: best.contactId,
        fournisseur: best.contact?.name ?? null,
        livraisonPrevue: quantity > 0 ? iso(new Date(today.getTime() + best.leadDays * DAY)) : null,
      };
    }
    return {
      id: item.id,
      nom: item.name,
      unite: item.unit,
      variante: item.variant,
      stock,
      reserve: reserved,
      commandesEnCours: incoming,
      disponible: available,
      stockSecurite: item.safetyStock,
      ventesMoyennesJour: demand,
      sourceVentes: item.dailyDemand !== null ? 'saisie' : demand !== null ? 'calculee' : null,
      // « Incomplet » : the fields that keep the result from being computed.
      manquants: missing,
      plan,
      offres: item.supplyOffers.map((o) => offerView(o, best)).sort((a, b) => a.coutRendu - b.coutRendu),
    };
  });
  const toOrder = rows.filter((r) => r.plan?.aCommander);
  const total = sum(toOrder, (r) => r.plan.impactCash);
  // « Dépendance fournisseur » : the share of the planned purchases each supplier takes.
  const bySupplier = new Map();
  for (const r of toOrder) {
    const row = bySupplier.get(r.plan.fournisseurId) ?? { fournisseurId: r.plan.fournisseurId, fournisseur: r.plan.fournisseur, montant: 0, articles: 0 };
    row.montant += r.plan.impactCash;
    row.articles += 1;
    bySupplier.set(r.plan.fournisseurId, row);
  }
  const dependance = [...bySupplier.values()].map((s) => ({ ...s, part: total > 0 ? s.montant / total : null, dependance: total > 0 && bySupplier.size > 0 && s.montant / total > DEPENDENCY_SHARE && toOrder.length > 1 })).sort((a, b) => b.montant - a.montant);
  // « Planifier commandes » / « Voir cash » : the orders by date, and their cash by month.
  const calendrier = rows.filter((r) => r.plan?.commanderLe).map((r) => ({ id: r.id, nom: r.nom, date: r.plan.commanderLe, quantite: r.plan.quantiteConseillee, fournisseur: r.plan.fournisseur, montant: r.plan.impactCash, maintenant: r.plan.aCommander })).sort((a, b) => a.date.localeCompare(b.date));
  const cash = {};
  for (const c of calendrier) if (c.montant > 0) cash[c.date.slice(0, 7)] = (cash[c.date.slice(0, 7)] ?? 0) + c.montant;
  return {
    articles: rows,
    indicateurs: { aCommander: toOrder.length, coutTotal: total, ruptureSous7Jours: rows.filter((r) => r.plan?.ruptureEstimee && new Date(r.plan.ruptureEstimee) - today <= 7 * DAY).length, incomplets: rows.filter((r) => r.manquants.length).length },
    dependance,
    calendrier,
    cash: Object.entries(cash).map(([mois, montant]) => ({ mois, montant })),
    couvertureJours: REORDER_COVER_DAYS,
    devise: ctx.business.currency,
  };
}

async function ownItem(prisma, businessId, id) {
  const item = await prisma.finBusinessItem.findFirst({ where: { id, businessId, archivedAt: null } });
  if (!item) throw new HttpError(404, 'Item not found', { reason: 'itemNotFound' });
  return item;
}

/** The item's catalogue and replenishment settings (ECR-0257 « classer », ECR-0086 fields). */
export async function updateItemSettings(prisma, ctx, id, body) {
  await ownItem(prisma, ctx.business.id, id);
  const data = {
    ...(body.categorie !== undefined ? { category: body.categorie } : {}),
    ...(body.coutStandard !== undefined ? { standardCost: body.coutStandard } : {}),
    ...(body.prixIndicatif !== undefined ? { listPrice: body.prixIndicatif } : {}),
    ...(body.stockSecurite !== undefined ? { safetyStock: body.stockSecurite } : {}),
    ...(body.ventesMoyennesJour !== undefined ? { dailyDemand: body.ventesMoyennesJour } : {}),
  };
  return prisma.$transaction(async (tx) => {
    const item = await tx.finBusinessItem.update({ where: { id }, data: { ...data, version: { increment: 1 } } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'item.settings', objectType: 'item', objectId: id, details: { fields: Object.keys(data) } });
    return item;
  });
}

export async function saveOffer(prisma, ctx, body) {
  await ownItem(prisma, ctx.business.id, body.articleId);
  const supplier = await prisma.finBusinessContact.findFirst({ where: { id: body.fournisseurId, businessId: ctx.business.id, archivedAt: null, deletedAt: null } });
  if (!supplier) throw new HttpError(404, 'Contact not found', { reason: 'contactNotFound' });
  if (supplier.kind !== 'supplier') throw new HttpError(422, 'An offer comes from a supplier', { reason: 'contactKindMismatch', expected: 'supplier' });
  const data = { unitPrice: body.prix, transport: body.transport ?? 0, otherCosts: body.autresCouts ?? 0, leadDays: body.delaiJours, minQty: body.quantiteMin ?? null, validUntil: body.valableJusquau ? new Date(`${body.valableJusquau}T00:00:00.000Z`) : null, note: body.note ?? null };
  return prisma.$transaction(async (tx) => {
    // One offer per item and supplier: a new one replaces the old.
    const offer = await tx.finBusinessSupplyOffer.upsert({ where: { itemId_contactId: { itemId: body.articleId, contactId: supplier.id } }, create: { businessId: ctx.business.id, itemId: body.articleId, contactId: supplier.id, ...data }, update: data });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'supply.offer.saved', objectType: 'supplyOffer', objectId: offer.id, details: { itemId: body.articleId, landed: landed(offer) } });
    return offer;
  });
}

export async function deleteOffer(prisma, ctx, id) {
  const offer = await prisma.finBusinessSupplyOffer.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!offer) throw new HttpError(404, 'Not found');
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessSupplyOffer.delete({ where: { id } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'supply.offer.deleted', objectType: 'supplyOffer', objectId: id });
  });
  return { deleted: true };
}

/**
 * « Créer proposition achat » : the advised quantities of the chosen items become DRAFT purchase orders, one per
 * supplier, at the offer's price (transport and other costs as a line of their own). Approved in Purchasing.
 */
export async function proposePurchase(prisma, ctx, { articles }, now = new Date()) {
  const plan = await supplyPlan(prisma, ctx, now);
  const chosen = plan.articles.filter((a) => articles.includes(a.id));
  if (chosen.length !== articles.length) throw new HttpError(404, 'Item not found', { reason: 'itemNotFound' });
  const blocked = chosen.filter((a) => !a.plan?.aCommander);
  if (blocked.length) throw new HttpError(422, 'Nothing to order for these items', { reason: 'nothingToOrder', articles: blocked.map((a) => a.nom) });
  const bySupplier = new Map();
  for (const a of chosen) bySupplier.set(a.plan.fournisseurId, [...(bySupplier.get(a.plan.fournisseurId) ?? []), a]);
  const orders = [];
  for (const [contactId, list] of bySupplier) {
    const lines = list.flatMap((a) => {
      const offer = a.offres.find((o) => o.fournisseurId === contactId);
      const extra = offer.transport + offer.autresCouts;
      return [
        { itemId: a.id, label: a.nom.slice(0, 200), quantity: a.plan.quantiteConseillee, unitPrice: offer.prix },
        ...(extra > 0 ? [{ itemId: null, label: `Transport et frais — ${a.nom}`.slice(0, 200), quantity: a.plan.quantiteConseillee, unitPrice: extra }] : []),
      ];
    });
    const order = await createPurchaseOrder(prisma, ctx, { contactId, orderedAt: new Date(`${iso(now)}T00:00:00.000Z`), expectedAt: new Date(`${list.map((a) => a.plan.livraisonPrevue).sort().at(-1)}T00:00:00.000Z`), note: 'Proposition du plan de réapprovisionnement', lines });
    orders.push({ id: order.id, numero: order.number, fournisseurId: contactId });
  }
  return { commandes: orders };
}
