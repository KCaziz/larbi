import { isIssuedInvoice } from './finBusinessView.service.js';
import { stockLots } from './finBusinessPilot.service.js';

/**
 * TST-00109 and TST-00118 (2026-12-24): the margin of a sale by product and by client, from what the books and the stock hold.
 * The cost of a product sold is what the stock drew for the invoice, lot by lot, at the cost of the lot; nothing is estimated.
 * A line that sells a service has no stock cost: the margin is read on the goods only, and says so. A lot whose cost is unknown
 * leaves its product « non calculé » instead of showing a margin of 100 %.
 */
const r = (n) => Math.round(n);
const rate = (margin, revenue) => (revenue > 0 ? Math.round((margin / revenue) * 10000) / 10000 : null);

export function marginsOf({ invoices = [], moves = [], items = [], contacts = [] }) {
  const lots = new Map(stockLots(moves).map((lot) => [lot.id, lot]));
  const outsByDocItem = new Map();
  for (const m of moves) {
    if (m.kind !== 'out' || !m.documentId) continue;
    const key = `${m.documentId}:${m.itemId}`;
    const lot = lots.get(m.lotId);
    // A lot received without its cost is unknown, whatever unitCost says (null over a quantity reads as 0).
    const unit = lot && lot.totalCost !== null && lot.totalCost !== undefined ? lot.unitCost ?? null : null;
    const slot = outsByDocItem.get(key) ?? { cost: 0, known: true };
    if (unit === null) slot.known = false;
    else slot.cost += m.quantity * unit;
    outsByDocItem.set(key, slot);
  }
  const itemName = new Map(items.map((i) => [i.id, i.name]));
  const contactName = new Map(contacts.map((c) => [c.id, c.name]));
  const products = new Map();
  const clients = new Map();
  for (const inv of invoices) {
    const goodsByItem = new Map();
    for (const line of inv.lines ?? []) if (line.itemId) goodsByItem.set(line.itemId, (goodsByItem.get(line.itemId) ?? 0) + line.amount);
    const client = clients.get(inv.contactId ?? 'none') ?? { id: inv.contactId ?? null, name: inv.contactId ? contactName.get(inv.contactId) ?? null : null, revenue: 0, goodsRevenue: 0, goodsCost: 0, unknown: 0 };
    client.revenue += inv.amountExcl;
    for (const [itemId, revenue] of goodsByItem) {
      const out = outsByDocItem.get(`${inv.id}:${itemId}`);
      const p = products.get(itemId) ?? { id: itemId, name: itemName.get(itemId) ?? null, revenue: 0, cost: 0, unknown: 0 };
      p.revenue += revenue;
      client.goodsRevenue += revenue;
      if (out && out.known) { p.cost += out.cost; client.goodsCost += out.cost; } else { p.unknown += 1; client.unknown += 1; }
      products.set(itemId, p);
    }
    clients.set(inv.contactId ?? 'none', client);
  }
  const productRows = [...products.values()].map((p) => ({
    id: p.id, produit: p.name, chiffreAffaires: r(p.revenue),
    cout: p.unknown > 0 ? null : r(p.cost), marge: p.unknown > 0 ? null : r(p.revenue - p.cost), tauxMarge: p.unknown > 0 ? null : rate(p.revenue - p.cost, p.revenue),
  })).sort((a, b) => b.chiffreAffaires - a.chiffreAffaires);
  const known = [...clients.values()].filter((c) => c.goodsRevenue > 0 && c.unknown === 0);
  const totalRevenue = known.reduce((s, c) => s + c.goodsRevenue, 0);
  const totalMargin = known.reduce((s, c) => s + c.goodsRevenue - c.goodsCost, 0);
  const overall = rate(totalMargin, totalRevenue);
  const meanRevenue = clients.size > 0 ? [...clients.values()].reduce((s, c) => s + c.revenue, 0) / clients.size : 0;
  const clientRows = [...clients.values()].map((c) => {
    const computed = c.goodsRevenue > 0 && c.unknown === 0;
    const taux = computed ? rate(c.goodsRevenue - c.goodsCost, c.goodsRevenue) : null;
    return {
      id: c.id, client: c.name, chiffreAffaires: r(c.revenue), chiffreAffairesMarchandises: r(c.goodsRevenue),
      marge: computed ? r(c.goodsRevenue - c.goodsCost) : null, tauxMarge: taux,
      // « gros CA, faible marge »: above the mean revenue of the clients and under the margin rate of all of them together.
      grosCaFaibleMarge: taux !== null && overall !== null && c.revenue > meanRevenue && taux < overall,
    };
  }).sort((a, b) => b.chiffreAffaires - a.chiffreAffaires);
  return { produits: productRows, clients: clientRows, tauxMargeGlobal: overall, base: 'marchandises vendues sur stock' };
}

export async function marginsView(prisma, { business }, { from, to } = {}) {
  const documents = await prisma.finBusinessDocument.findMany({
    where: { businessId: business.id, kind: 'sale', currency: business.currency, ...(from || to ? { issuedAt: { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}) } } : {}) },
    select: { id: true, docType: true, state: true, archivedAt: true, deletedAt: true, contactId: true, amountExcl: true, lines: { select: { itemId: true, amount: true } } },
  });
  const invoices = documents.filter(isIssuedInvoice);
  const [moves, items, contacts] = await Promise.all([
    prisma.finBusinessStockMove.findMany({ where: { businessId: business.id }, orderBy: { movedAt: 'asc' } }),
    prisma.finBusinessItem.findMany({ where: { businessId: business.id }, select: { id: true, name: true } }),
    prisma.finBusinessContact.findMany({ where: { businessId: business.id, id: { in: [...new Set(invoices.map((d) => d.contactId).filter(Boolean))] } }, select: { id: true, name: true } }),
  ]);
  return { devise: business.currency, ...marginsOf({ invoices, moves, items, contacts }) };
}
