import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';

// test.txt D1 (2026-12-16), SCF manual chapter 09 « Comptabilité analytique et contrôle de gestion »: « coût
// d'achat = prix net + frais d'approche + quote-part des charges indirectes d'approvisionnement ; coût de production
// = matières consommées + main-d'œuvre directe + charges indirectes de production ; coût de production vendu = stock
// initial + production − stock final ; coût de revient = coût de production vendu + coûts de distribution ; résultat
// analytique = chiffre d'affaires − coût de revient », with the auxiliary centres distributed to the principal ones
// (répartition secondaire, « aucune charge perdue ») and each principal centre charged by its unit of work. A
// management calculation, kept per year and reconciled with the books (« table des charges non incorporables,
// supplétives, différences »); it never posts an entry. Amounts in the organisation's currency units (not cents).

export const COST_CENTRE_KINDS = ['auxiliaire', 'principal'];
export const COST_CENTRE_ROLES = ['approvisionnement', 'production', 'distribution', 'administration'];
export const COST_BASES = ['usage', 'produced', 'sold', 'revenue'];

const r2 = (v) => Math.round(v * 100) / 100;
const sum = (rows, pick) => rows.reduce((total, row) => total + pick(row), 0);
const EMPTY = { products: [], centres: [], activities: [], reconciliation: { nonIncorporables: 0, supplementaires: 0, autresDifferences: 0 } };

// test.txt I.9 (2026-12-16, the client: « oui »), SCF manual 9.3 « Méthode ABC — coût par activité »: each indirect
// activity costs its resources and is charged by its cost driver (« inducteur ») — « coût unitaire = coût de
// l'activité / volume de l'inducteur », each product carrying its use of the driver; « contrôle : 28 000 + 32 000 =
// 60 000 DA ». A driver volume declared above what the products use leaves an unused capacity, shown and not charged.
// A distinct calculation beside the centres: it never changes them, it is compared with them.
export function computeAbc(products, activities = []) {
  const warnings = [];
  const rows = activities.map((a) => {
    const used = sum(products, (p) => Number(a.usage?.[p.id] ?? 0));
    const volume = a.volume !== null && a.volume !== undefined && a.volume > used ? a.volume : used;
    const unitCost = volume > 0 ? a.cost / volume : null;
    if (a.cost > 0 && !(used > 0)) warnings.push({ code: 'activityNotUsed', activity: a.id });
    const byProduct = Object.fromEntries(products.map((p) => [p.id, unitCost === null ? 0 : r2(Number(a.usage?.[p.id] ?? 0) * unitCost)]));
    return { id: a.id, name: a.name, driver: a.driver ?? null, cost: r2(a.cost), volume: r2(volume), used: r2(used), unitCost: unitCost === null ? null : r2(unitCost), byProduct, unused: unitCost === null ? r2(a.cost) : r2((volume - used) * unitCost) };
  });
  const productRows = products.map((p) => {
    const abc = r2(sum(rows, (a) => a.byProduct[p.id] ?? 0));
    const direct = r2(p.materials + p.labour + (p.otherDirect ?? 0));
    return { id: p.id, name: p.name, abc, direct, total: r2(direct + abc), unitCost: p.produced > 0 ? r2((direct + abc) / p.produced) : null };
  });
  const total = r2(sum(rows, (a) => a.cost));
  const charged = r2(sum(productRows, (p) => p.abc));
  const unused = r2(sum(rows, (a) => a.unused));
  return { activities: rows, products: productRows, total, charged, unused, noChargeLost: Math.abs(total - charged - unused) < 0.05 && !warnings.length, warnings };
}

/** The calculation of one year's model: the centres' distribution, each product's costs, the reconciliation. */
export function computeCostModel(data) {
  const { products, centres } = data;
  const warnings = [];
  const principal = centres.filter((c) => c.kind === 'principal');
  // Secondary distribution: each auxiliary centre goes entirely to the principal ones, by its key.
  const received = Object.fromEntries(centres.map((c) => [c.id, 0]));
  const lost = [];
  for (const aux of centres.filter((c) => c.kind === 'auxiliaire')) {
    const keys = Object.entries(aux.keys ?? {}).filter(([to, w]) => w > 0 && principal.some((p) => p.id === to));
    const weight = sum(keys, ([, w]) => w);
    if (weight <= 0) {
      if (aux.primary) lost.push(aux.id);
      continue;
    }
    for (const [to, w] of keys) received[to] += (aux.primary * w) / weight;
  }
  const baseOf = (centre, product) => {
    if (centre.basis === 'produced') return product.produced;
    if (centre.basis === 'sold') return product.sold;
    if (centre.basis === 'revenue') return product.sold * product.price;
    return Number(centre.usage?.[product.id] ?? 0);
  };
  const centreRows = centres.map((c) => {
    const secondary = c.kind === 'auxiliaire' ? (lost.includes(c.id) ? 0 : -c.primary) : received[c.id];
    const total = c.primary + secondary;
    const units = c.kind === 'principal' ? sum(products, (p) => baseOf(c, p)) : null;
    if (c.kind === 'principal' && total > 0 && !(units > 0)) lost.push(c.id);
    return { id: c.id, name: c.name, kind: c.kind, role: c.role, unit: c.unit ?? null, primary: r2(c.primary), secondary: r2(secondary), total: r2(total), units: units === null ? null : r2(units), unitCost: units > 0 ? r2(total / units) : null };
  });
  const imputed = (role, product) =>
    sum(
      centres.filter((c) => c.kind === 'principal' && c.role === role),
      (c) => {
        const row = centreRows.find((x) => x.id === c.id);
        const units = sum(products, (p) => baseOf(c, p));
        return units > 0 ? (row.total * baseOf(c, product)) / units : 0;
      },
    );
  const productRows = products.map((p) => {
    const purchase = p.materials + imputed('approvisionnement', p);
    const production = purchase + p.labour + (p.otherDirect ?? 0) + imputed('production', p);
    const units = (p.openingUnits ?? 0) + p.produced;
    const average = units > 0 ? ((p.openingValue ?? 0) + production) / units : null;
    const finalUnits = units - p.sold;
    if (finalUnits < 0) warnings.push({ code: 'soldMoreThanAvailable', product: p.id });
    const finalStock = average === null ? 0 : Math.max(0, finalUnits) * average;
    const soldCost = (p.openingValue ?? 0) + production - finalStock;
    const distribution = imputed('distribution', p) + imputed('administration', p);
    const revient = soldCost + distribution;
    const revenue = p.sold * p.price;
    return {
      id: p.id,
      name: p.name,
      materials: r2(p.materials),
      labour: r2(p.labour),
      otherDirect: r2(p.otherDirect ?? 0),
      indirectPurchase: r2(purchase - p.materials),
      purchaseCost: r2(purchase),
      indirectProduction: r2(production - purchase - p.labour - (p.otherDirect ?? 0)),
      productionCost: r2(production),
      produced: p.produced,
      unitProductionCost: p.produced > 0 ? r2(production / p.produced) : null,
      sold: p.sold,
      soldProductionCost: r2(soldCost),
      openingStock: r2(p.openingValue ?? 0),
      finalUnits: r2(finalUnits),
      finalStock: r2(finalStock),
      distribution: r2(distribution),
      revient: r2(revient),
      revenue: r2(revenue),
      result: r2(revenue - revient),
      marginRate: revenue > 0 ? Math.round(((revenue - revient) / revenue) * 10000) / 10000 : null,
    };
  });
  const totals = Object.fromEntries(['materials', 'labour', 'otherDirect', 'purchaseCost', 'productionCost', 'soldProductionCost', 'openingStock', 'finalStock', 'distribution', 'revient', 'revenue', 'result'].map((k) => [k, r2(sum(productRows, (p) => p[k]))]));
  totals.marginRate = totals.revenue > 0 ? Math.round((totals.result / totals.revenue) * 10000) / 10000 : null;
  // « Contrôle : aucune charge perdue » — what the centres hold is entirely charged to the products.
  const centresTotal = r2(sum(centres, (c) => c.primary));
  const charged = r2(sum(productRows, (p) => p.indirectPurchase + p.indirectProduction + p.distribution));
  // « Contrôle comptable : ventes + production stockée − charges = résultat analytique ».
  const incorporated = r2(totals.materials + totals.labour + totals.otherDirect + centresTotal);
  const stockVariation = r2(totals.finalStock - totals.openingStock);
  const rec = data.reconciliation ?? EMPTY.reconciliation;
  return {
    centres: centreRows,
    products: productRows,
    totals,
    controls: {
      centresTotal,
      charged,
      noChargeLost: Math.abs(centresTotal - charged) < 0.05 && lost.length === 0,
      notCharged: [...new Set(lost)],
      incorporated,
      stockVariation,
      analyticFromAccounts: r2(totals.revenue + stockVariation - incorporated),
      consistent: Math.abs(totals.revenue + stockVariation - incorporated - totals.result) < 0.05,
    },
    // « Les coûts de gestion sont rapprochés du résultat comptable » — résultat analytique − charges non incorporables
    // + charges supplétives ± autres différences.
    reconciliation: {
      analytic: totals.result,
      nonIncorporables: r2(rec.nonIncorporables ?? 0),
      supplementaires: r2(rec.supplementaires ?? 0),
      autresDifferences: r2(rec.autresDifferences ?? 0),
      accounting: r2(totals.result - (rec.nonIncorporables ?? 0) + (rec.supplementaires ?? 0) + (rec.autresDifferences ?? 0)),
    },
    warnings,
    abc: computeAbc(products, data.activities ?? []),
  };
}

/** The validated books of the year, classes 6 and 7, to compare (in currency units). */
async function booksOfYear(prisma, businessId, year) {
  const lines = await prisma.finLedgerLine.findMany({
    where: { entry: { businessId, status: 'validated', date: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } }, OR: [{ account: { startsWith: '6' } }, { account: { startsWith: '7' } }] },
    select: { account: true, debit: true, credit: true },
  });
  if (lines.length === 0) return null;
  const charges = sum(lines.filter((l) => l.account.startsWith('6')), (l) => l.debit - l.credit) / 100;
  const produits = sum(lines.filter((l) => l.account.startsWith('7')), (l) => l.credit - l.debit) / 100;
  return { charges: r2(charges), produits: r2(produits), resultat: r2(produits - charges) };
}

function present(row, year, books) {
  const data = row?.data ?? EMPTY;
  const result = computeCostModel(data);
  return {
    annee: year,
    version: row?.version ?? 0,
    donnees: data,
    calcul: result,
    livres: books,
    ecartLivres: books ? r2(result.reconciliation.accounting - books.resultat) : null,
  };
}

export async function getCostModel(prisma, ctx, year) {
  const row = await prisma.finBusinessCostModel.findUnique({ where: { businessId_year: { businessId: ctx.business.id, year } } });
  return present(row, year, await booksOfYear(prisma, ctx.business.id, year));
}

export async function saveCostModel(prisma, ctx, year, body) {
  const ids = new Set(body.data.centres.map((c) => c.id));
  const productIds = new Set(body.data.products.map((p) => p.id));
  for (const a of body.data.activities ?? []) {
    for (const to of Object.keys(a.usage ?? {})) if (!productIds.has(to)) throw new HttpError(422, 'A driver names an unknown product', { reason: 'unknownProduct' });
  }
  for (const c of body.data.centres) {
    for (const to of Object.keys(c.keys ?? {})) if (!ids.has(to) || to === c.id) throw new HttpError(422, 'A key names an unknown centre', { reason: 'unknownCentre' });
  }
  const current = await prisma.finBusinessCostModel.findUnique({ where: { businessId_year: { businessId: ctx.business.id, year } } });
  if (current && body.version !== current.version) throw new HttpError(409, 'The model changed meanwhile', { reason: 'versionConflict' });
  const row = await prisma.$transaction(async (tx) => {
    const saved = current
      ? await tx.finBusinessCostModel.update({ where: { id: current.id }, data: { data: body.data, version: { increment: 1 }, updatedById: ctx.member.userId } })
      : await tx.finBusinessCostModel.create({ data: { businessId: ctx.business.id, year, data: body.data, updatedById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'analytics.costModelSaved', objectType: 'costModel', objectId: saved.id, details: { annee: year, centres: body.data.centres.length, produits: body.data.products.length, activites: (body.data.activities ?? []).length } });
    return saved;
  });
  return present(row, year, await booksOfYear(prisma, ctx.business.id, year));
}
