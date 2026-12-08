import { journal } from './finOrganization.service.js';
import { createNotification } from './finNotification.service.js';
import { cashAvailable, stockLots } from './finBusinessPilot.service.js';
import { documentSettlement, documentTotal, isIssuedInvoice } from './finBusinessView.service.js';

// ECR-0084 « BFR simplifié » (Micro-entreprise) and ECR-0122 « BFR et cycle industriel » (PMI), 2026-12-07.
//   « BFR simplifié = stock + créances − dettes fournisseurs ; les autres postes ajoutables en avancé. »
//   « BFR = matières + encours + finis + créances − fournisseurs et autres postes explicites. »
//   Sorties : montant immobilisé, facteurs dominants, historique ; variation par étape, impact cash, DIO, CCC.
//   Actions : calculer, comparer, prévoir ; recalculer, simuler une baisse du stock, prévoir le cash.
//   « Aucun poste : formulaire d'ouverture. » « Valeur stock invérifiable : confiance faible. »
//   « Encours non évalué : BFR partiel. » « Stocks valorisés à deux méthodes : avertir. »
//   « BFR en hausse vs cash : notification. » « BFR augmente malgré volume stable : alerte. »
// Every figure is measured from the organisation's own records; `null` is « non calculable », never 0.
// Amounts: minor units of the organisation's currency.

const DAY = 86_400_000;
const PERIOD_DAYS = 90;
const round = (v) => (v === null || v === undefined ? null : Math.round(v));
const active = (row) => !row.archivedAt && !row.deletedAt;
// DEFAULT, to be confirmed: a stable volume is within 10 %; two valuations differ beyond 10 %.
const STABLE_VOLUME = 0.1;
const VALUATION_GAP = 0.1;

async function loadInputs(prisma, businessId) {
  const [documents, payments, moves, cashPositions, items, boms, workOrders, snapshots] = await Promise.all([
    prisma.finBusinessDocument.findMany({ where: { businessId, archivedAt: null, deletedAt: null } }),
    prisma.finBusinessPayment.findMany({ where: { businessId, archivedAt: null, deletedAt: null } }),
    prisma.finBusinessStockMove.findMany({ where: { businessId } }),
    prisma.finBusinessCashPosition.findMany({ where: { businessId } }),
    prisma.finBusinessItem.findMany({ where: { businessId, archivedAt: null }, select: { id: true, name: true, standardCost: true } }),
    prisma.finBusinessBom.findMany({ where: { businessId }, select: { productId: true } }),
    prisma.finBusinessWorkOrder.findMany({ where: { businessId }, select: { id: true, productId: true, status: true } }),
    prisma.finBusinessWcSnapshot.findMany({ where: { businessId }, orderBy: { takenAt: 'desc' }, take: 24 }),
  ]);
  return { documents, payments, moves, cashPositions, items, boms, workOrders, snapshots };
}

/** The working capital measured now, item by item. Pure: rows in, figures out. */
export function measure({ business, documents, payments, moves, cashPositions, items, boms, workOrders, industrial, now = new Date() }) {
  const currency = business.currency;
  const all = documents.filter(active).filter((d) => d.currency === currency);
  const livePayments = payments.filter(active).filter((p) => p.currency === currency);
  const invoices = all.filter(isIssuedInvoice);
  const open = (kind) => invoices.filter((d) => d.kind === kind).map((d) => documentSettlement(d, livePayments, all).outstanding).filter((v) => v > 0);
  const openSales = open('sale');
  const openPurchases = open('purchase');
  const receivables = invoices.some((d) => d.kind === 'sale') ? round(openSales.reduce((a, v) => a + v, 0)) : null;
  const payables = invoices.some((d) => d.kind === 'purchase') ? round(openPurchases.reduce((a, v) => a + v, 0)) : null;

  // Stock, lot by lot at its own cost (CNV-16).
  const lots = stockLots(moves);
  const valueOf = (pred) => {
    const mine = lots.filter((l) => pred(l.itemId) && l.remaining > 0);
    if (mine.some((l) => l.value === null)) return { value: round(mine.reduce((a, l) => a + (l.value ?? 0), 0)), partial: true };
    return { value: round(mine.reduce((a, l) => a + l.value, 0)), partial: false };
  };
  const stockAll = lots.length === 0 ? null : valueOf(() => true);

  // Industry: finished = what a BOM or an order makes; raw materials = the rest; work in progress = what the
  // running orders consumed, at its lots' cost, net of what they gave back.
  let stages = null;
  if (industrial && lots.length > 0) {
    const made = new Set([...boms.map((b) => b.productId), ...workOrders.map((o) => o.productId)]);
    const finished = valueOf((id) => made.has(id));
    const raw = valueOf((id) => !made.has(id));
    const running = new Set(workOrders.filter((o) => o.status === 'running').map((o) => o.id));
    const unitCost = new Map(lots.map((l) => [l.id, l.unitCost]));
    let wip = 0;
    let wipValued = true;
    for (const m of moves) {
      if (!m.workOrderId || !running.has(m.workOrderId) || !['out', 'return'].includes(m.kind)) continue;
      const cost = unitCost.get(m.lotId);
      if (cost === null || cost === undefined) wipValued = false;
      else wip += (m.kind === 'out' ? 1 : -1) * m.quantity * cost;
    }
    stages = { matieres: raw.value, encours: wipValued ? round(Math.max(0, wip)) : null, finis: finished.value, partiel: raw.partial || finished.partial || !wipValued };
  }

  // « Stocks valorisés à deux méthodes : avertir » — an item whose lots and standard cost disagree.
  const twoValuations = items
    .filter((it) => it.standardCost > 0)
    .map((it) => {
      const own = lots.filter((l) => l.itemId === it.id && l.unitCost !== null && l.remaining > 0);
      if (own.length === 0) return null;
      const avg = own.reduce((a, l) => a + l.unitCost * l.remaining, 0) / own.reduce((a, l) => a + l.remaining, 0);
      return Math.abs(avg - it.standardCost) / it.standardCost > VALUATION_GAP ? { article: it.name, coutLots: round(avg), coutStandard: it.standardCost } : null;
    })
    .filter(Boolean);

  // Days, on the last 90 days: DSO, DPO on the invoices (tax included, like what is owed); DIO on the cost of
  // what left the stock (sales and deliveries, not the consumptions of an order).
  const since = new Date(now.getTime() - PERIOD_DAYS * DAY);
  const inPeriod = (d) => new Date(d) >= since && new Date(d) <= now;
  const sales = invoices.filter((d) => d.kind === 'sale' && inPeriod(d.issuedAt)).reduce((a, d) => a + documentTotal(d), 0);
  const purchases = invoices.filter((d) => d.kind === 'purchase' && inPeriod(d.issuedAt)).reduce((a, d) => a + documentTotal(d), 0);
  const lotCost = new Map(lots.map((l) => [l.id, l.unitCost]));
  const cogs = moves.filter((m) => m.kind === 'out' && !m.workOrderId && inPeriod(m.movedAt)).reduce((a, m) => a + m.quantity * (lotCost.get(m.lotId) ?? 0), 0);
  const stockValue = stages ? (stages.matieres ?? 0) + (stages.encours ?? 0) + (stages.finis ?? 0) : (stockAll?.value ?? null);
  const dso = receivables !== null && sales > 0 ? Math.round((receivables / sales) * PERIOD_DAYS) : null;
  const dpo = payables !== null && purchases > 0 ? Math.round((payables / purchases) * PERIOD_DAYS) : null;
  const dio = stockValue !== null && cogs > 0 ? Math.round((stockValue / cogs) * PERIOD_DAYS) : null;
  const sales30 = round(invoices.filter((d) => d.kind === 'sale' && new Date(d.issuedAt) >= new Date(now.getTime() - 30 * DAY) && new Date(d.issuedAt) <= now).reduce((a, d) => a + d.amountExcl, 0));

  const cash = cashAvailable({ cashPositions, payments: livePayments, invoices: all, now });
  return {
    stock: stockValue,
    stockPartiel: stages ? stages.partiel : (stockAll?.partial ?? false),
    etapes: stages,
    creances: receivables,
    fournisseurs: payables,
    jours: { clients: dso, stock: dio, fournisseurs: dpo, cycle: dso !== null && dio !== null && dpo !== null ? dso + dio - dpo : null },
    deuxValorisations: twoValuations,
    ventes30: sales30,
    tresorerie: cash.amount,
  };
}

function snapshotView(s) {
  return {
    id: s.id,
    le: s.takenAt,
    stock: s.stock,
    stockDeclare: s.stockDeclared,
    matieres: s.rawMaterials,
    encours: s.workInProgress,
    finis: s.finishedGoods,
    creances: s.receivables,
    fournisseurs: s.payables,
    autresActifs: s.otherAssets,
    autresPassifs: s.otherLiabilities,
    bfr: s.total,
    tresorerie: s.cash,
    ventes30: s.sales30,
    note: s.note,
  };
}

/** The view, with the options of the screen: a lower stock (%), a sales growth (%) — simulations only. */
function compose(m, snapshots, { baisseStock = 0, croissanceVentes = 0 } = {}) {
  const last = snapshots[0] ? snapshotView(snapshots[0]) : null;
  // « Valeur stock invérifiable : confiance faible » — no lot: the stock last declared by hand.
  let stock = m.stock;
  let declared = false;
  if (stock === null && last?.stockDeclare && last.stock !== null) {
    stock = last.stock;
    declared = true;
  }
  const others = { actifs: last?.autresActifs ?? 0, passifs: last?.autresPassifs ?? 0 };
  const known = [stock, m.creances, m.fournisseurs].some((v) => v !== null) || others.actifs > 0 || others.passifs > 0;
  // « Aucun poste : formulaire d'ouverture. »
  if (!known) return { vide: true, bfr: null, historique: snapshots.map(snapshotView), alertes: [], confiance: null };
  const bfr = round((stock ?? 0) + (m.creances ?? 0) - (m.fournisseurs ?? 0) + others.actifs - others.passifs);

  // « Facteurs dominants »: each item's weight in what is tied up.
  const items = [
    ...(m.etapes ? [['matieres', m.etapes.matieres], ['encours', m.etapes.encours], ['finis', m.etapes.finis]] : [['stock', stock]]),
    ['creances', m.creances],
    ['autresActifs', others.actifs || null],
    ['fournisseurs', m.fournisseurs === null ? null : -m.fournisseurs],
    ['autresPassifs', others.passifs ? -others.passifs : null],
  ].filter(([, v]) => v !== null);
  const gross = items.filter(([, v]) => v > 0).reduce((a, [, v]) => a + v, 0);
  const facteurs = items.map(([poste, montant]) => ({ poste, montant, part: gross > 0 && montant > 0 ? Math.round((montant / gross) * 1000) / 1000 : null })).sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant));

  // « Comparer »: the change by item since the last snapshot; « impact cash » = − the change.
  let comparaison = null;
  if (last && last.bfr !== null) {
    const delta = (now, before) => (now === null || before === null || before === undefined ? null : round(now - before));
    const variations = m.etapes
      ? { matieres: delta(m.etapes.matieres, last.matieres), encours: delta(m.etapes.encours, last.encours), finis: delta(m.etapes.finis, last.finis) }
      : { stock: delta(stock, last.stock) };
    Object.assign(variations, { creances: delta(m.creances, last.creances), fournisseurs: delta(m.fournisseurs, last.fournisseurs) });
    comparaison = { depuis: last.le, variation: bfr - last.bfr, impactCash: last.bfr - bfr, variations };
  }

  const alertes = [];
  if (declared) alertes.push('stockDeclared');
  if (m.stockPartiel) alertes.push(m.etapes?.encours === null ? 'wipNotValued' : 'stockPartlyValued');
  if (m.deuxValorisations.length > 0) alertes.push('twoValuations');
  if (comparaison && comparaison.variation > 0 && m.tresorerie !== null && last.tresorerie !== null && m.tresorerie < last.tresorerie) alertes.push('bfrUpCashDown');
  if (comparaison && comparaison.variation > 0 && last.ventes30 > 0 && Math.abs(m.ventes30 - last.ventes30) / last.ventes30 <= STABLE_VOLUME && last.bfr > 0 && comparaison.variation / last.bfr > STABLE_VOLUME) alertes.push('bfrUpVolumeStable');

  // « Simuler baisse stock »: the cash a lower stock frees. « Prévoir »: the working capital the sales growth
  // needs — stock and receivables follow the activity, and so do the suppliers.
  const simulation = baisseStock > 0 && stock !== null ? { baisseStock, stockApres: round(stock * (1 - baisseStock / 100)), cashLibere: round((stock * baisseStock) / 100) } : null;
  const prevision =
    croissanceVentes !== 0
      ? (() => {
          const k = 1 + croissanceVentes / 100;
          const future = round(((stock ?? 0) + (m.creances ?? 0) - (m.fournisseurs ?? 0)) * k + others.actifs - others.passifs);
          return { croissanceVentes, bfr: future, besoinCash: future - bfr };
        })()
      : null;

  return {
    vide: false,
    bfr,
    // « BFR partiel » when an item is unknown or partly valued.
    partiel: stock === null || m.creances === null || m.fournisseurs === null || m.stockPartiel,
    confiance: declared ? 'faible' : m.stockPartiel ? 'moyenne' : 'normale',
    postes: { stock, stockDeclare: declared, etapes: m.etapes ? { matieres: m.etapes.matieres, encours: m.etapes.encours, finis: m.etapes.finis } : null, creances: m.creances, fournisseurs: m.fournisseurs, autresActifs: others.actifs, autresPassifs: others.passifs },
    jours: m.jours,
    joursDeVentes: m.ventes30 > 0 ? Math.round((bfr / m.ventes30) * 30) : null,
    facteurs,
    comparaison,
    simulation,
    prevision,
    tresorerie: m.tresorerie,
    deuxValorisations: m.deuxValorisations,
    alertes,
    historique: snapshots.map(snapshotView),
  };
}

const isIndustrial = (ctx) => ctx.business.publicKey === 'PUB-07';

export async function workingCapital(prisma, ctx, query = {}) {
  const inputs = await loadInputs(prisma, ctx.business.id);
  const m = measure({ business: ctx.business, ...inputs, industrial: isIndustrial(ctx) });
  return { devise: ctx.business.currency, industriel: isIndustrial(ctx), periodeJours: PERIOD_DAYS, ...compose(m, inputs.snapshots, query) };
}

/**
 * « Calculer » and keep it: a snapshot of what is measured now, with the items added by hand (other assets,
 * other liabilities) and a stock declared when no lot measures it. Compared with the last one; a working
 * capital up while the cash is down notifies the owner and the finance managers.
 */
export async function recordSnapshot(prisma, ctx, body) {
  const { business } = ctx;
  const inputs = await loadInputs(prisma, business.id);
  const m = measure({ business, ...inputs, industrial: isIndustrial(ctx) });
  // No lot measures the stock: the value given now, else the one last declared (still « confiance faible »).
  const lastDeclared = inputs.snapshots[0]?.stockDeclared ? inputs.snapshots[0].stock : null;
  const given = body.stockDeclare ?? lastDeclared;
  const declared = m.stock === null && given !== null && given !== undefined;
  const stock = declared ? given : m.stock;
  const others = { actifs: body.autresActifs ?? inputs.snapshots[0]?.otherAssets ?? 0, passifs: body.autresPassifs ?? inputs.snapshots[0]?.otherLiabilities ?? 0 };
  const any = [stock, m.creances, m.fournisseurs].some((v) => v !== null) || others.actifs > 0 || others.passifs > 0;
  const total = any ? round((stock ?? 0) + (m.creances ?? 0) - (m.fournisseurs ?? 0) + others.actifs - others.passifs) : null;
  const saved = await prisma.$transaction(async (tx) => {
    const s = await tx.finBusinessWcSnapshot.create({
      data: {
        businessId: business.id,
        takenAt: new Date(),
        stock,
        stockDeclared: declared,
        rawMaterials: m.etapes?.matieres ?? null,
        workInProgress: m.etapes?.encours ?? null,
        finishedGoods: m.etapes?.finis ?? null,
        receivables: m.creances,
        payables: m.fournisseurs,
        otherAssets: others.actifs,
        otherLiabilities: others.passifs,
        total,
        cash: m.tresorerie,
        sales30: m.ventes30 ?? 0,
        note: body.note ?? null,
        createdById: ctx.member.userId,
      },
    });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'wc.recorded', objectType: 'wcSnapshot', objectId: s.id, details: { total, declared } });
    return s;
  });
  const before = inputs.snapshots[0];
  if (before && before.total !== null && total !== null && total > before.total && before.cash !== null && m.tresorerie !== null && m.tresorerie < before.cash) {
    const managers = await prisma.finOrganizationMember.findMany({ where: { businessId: business.id, status: 'active', role: { in: ['owner', 'finance_manager'] }, userId: { not: null } }, select: { userId: true } });
    const riseText = `${((total - before.total) / 100).toLocaleString('fr-FR')} ${business.currency}`;
    for (const { userId } of managers) {
      await createNotification(prisma, userId, { type: 'wc_rise', params: { organisation: business.name, riseText }, link: '/entreprise', referenceId: saved.id });
    }
  }
  return snapshotView(saved);
}
