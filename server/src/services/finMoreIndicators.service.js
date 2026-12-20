// test.txt « partiel » (2026-12-19): indicators of the public dashboards that were still « non suivi » although
// the data they need is already entered elsewhere in the space — invoices and their payments, purchase families,
// cash positions, work orders, stock minimums, trade costs, the risk register, the project milestones, the firm's
// piece requests. Each is read from what is recorded; nothing is estimated, and an indicator with nothing behind it
// answers « non calculé », never 0 (NULL ≠ 0).
import { computed } from './finance/contract.js';
import { DEFAULT_REGIME_OF_PUBLIC } from '../constants/finTaxRules.js';
import { depotsOverview } from './finErp.service.js';
import { steeringOverview } from './finProductionSteer.service.js';

const DAY = 86_400_000;
const sum = (rows, fn) => rows.reduce((total, row) => total + (fn(row) ?? 0), 0);
const share = (a, b) => (b > 0 ? Math.round((a / b) * 10000) / 10000 : null);
const signed = (d) => (d.docType === 'credit_note' ? -d.amountExcl : d.amountExcl);

// The sources this module answers, so the caller only reads what a dashboard asks for.
export const MORE_SOURCES = [
  'honorairesMoyens',
  'volumeVentes',
  'partClientsRecurrents',
  'paiementsPartiels',
  'litiges',
  'avoirs',
  'chargesParFamille',
  'coutsVariables',
  'poidsCoutsFixes',
  'partCoutsPersonnel',
  'resultatGestion',
  'reserveMois',
  'stabiliteEncaissement',
  'cac',
  'fournisseurDependant',
  'coutsMaintenance',
  'economiesEnergie',
  'piecesManquantes',
  'tauxClotureActions',
  'livrables',
  'heuresLigne',
  'cadence',
  'capaciteLibre',
  'rupturesCritiques',
  'coutPertes',
  'coutReglementInternational',
  'coutTransportPrevu',
  'patrimoineBrut',
];

export async function moreIndicators(prisma, ctx, needed, { modules, operations = [], patrimony = null, now = new Date() }) {
  const want = (...keys) => keys.some((k) => needed.has(k));
  if (!want(...MORE_SOURCES)) return {};
  const { business } = ctx;
  const currency = business.currency;
  const businessId = business.id;
  const yearAgo = new Date(now.getTime() - 365 * DAY);
  const twoYearsAgo = new Date(now.getTime() - 730 * DAY);
  const out = {};
  const window = { devise: currency, depuis: yearAgo.toISOString().slice(0, 10) };

  // Issued documents of the last two years in the organisation's currency, with their payments.
  const docs = await prisma.finBusinessDocument.findMany({
    where: { businessId, docType: { in: ['invoice', 'credit_note'] }, state: 'issued', deletedAt: null, issuedAt: { gte: twoYearsAgo }, currency },
    select: { id: true, kind: true, docType: true, amountExcl: true, taxAmount: true, issuedAt: true, contactId: true, category: true, costNature: true, disputedAt: true, payments: { where: { deletedAt: null }, select: { value: true, receivedAt: true } } },
  });
  const recent = docs.filter((d) => new Date(d.issuedAt) >= yearAgo);
  const sales = recent.filter((d) => d.kind === 'sale' && d.docType === 'invoice');
  const purchases = recent.filter((d) => d.kind === 'purchase');
  // 2026-12-20 (the client: « quand on achète on intègre la TVA et elle est non remboursable »): under the IFU the VAT
  // paid on a purchase is part of its cost, so the charges count TTC; under the real regime it is deductible (HT).
  const ifu = (business.taxRegime ?? DEFAULT_REGIME_OF_PUBLIC[business.publicKey] ?? null) === 'ifu';
  const charge = (d) => (ifu ? (d.docType === 'credit_note' ? -1 : 1) * (d.amountExcl + (d.taxAmount ?? 0)) : signed(d));
  const purchaseTotal = sum(purchases, charge);

  if (want('honorairesMoyens', 'volumeVentes')) {
    out.honorairesMoyens = computed('E135', sales.length ? Math.round(sum(sales, (d) => d.amountExcl) / sales.length) : null, { inputs: { ...window, factures: sales.length }, currency, now });
    out.volumeVentes = computed('E136', sales.length ? sales.length : null, { inputs: window, currency, now });
  }
  if (want('partClientsRecurrents', 'cac')) {
    const byClient = new Map();
    for (const d of sales.filter((x) => x.contactId)) byClient.set(d.contactId, (byClient.get(d.contactId) ?? 0) + 1);
    out.partClientsRecurrents = computed('E137', share([...byClient.values()].filter((n) => n >= 2).length, byClient.size), { inputs: { ...window, clients_factures: byClient.size }, currency, now });
    // CAC: marketing spend of the year / clients invoiced for the first time this year.
    const earlier = new Set(docs.filter((d) => d.kind === 'sale' && d.contactId && new Date(d.issuedAt) < yearAgo).map((d) => d.contactId));
    const newClients = [...byClient.keys()].filter((id) => !earlier.has(id)).length;
    const marketing = sum(
      purchases.filter((d) => d.category === 'marketing'),
      signed,
    );
    out.cac = computed('E138', newClients > 0 && marketing > 0 ? Math.round(marketing / newClients) : null, { inputs: { ...window, depenses_marketing: marketing, nouveaux_clients: newClients }, currency, now });
  }
  if (want('paiementsPartiels', 'litiges', 'avoirs')) {
    const open = docs.filter((d) => d.kind === 'sale' && d.docType === 'invoice');
    const partial = open.filter((d) => {
      const paid = sum(d.payments, (p) => p.value);
      return paid > 0 && paid < d.amountExcl + d.taxAmount - 0.5;
    });
    out.paiementsPartiels = computed('E139', open.length ? partial.length : null, { inputs: { factures: open.length }, currency, now });
    out.litiges = computed('E140', open.length ? open.filter((d) => d.disputedAt).length : null, { inputs: { factures: open.length }, currency, now });
    const credits = recent.filter((d) => d.kind === 'sale' && d.docType === 'credit_note');
    out.avoirs = computed('E141', sales.length || credits.length ? sum(credits, (d) => d.amountExcl) : null, { inputs: { ...window, avoirs: credits.length }, currency, now });
  }
  if (want('chargesParFamille', 'coutsVariables', 'poidsCoutsFixes', 'partCoutsPersonnel', 'fournisseurDependant', 'coutsMaintenance', 'economiesEnergie')) {
    const families = {};
    for (const d of purchases) families[d.category ?? 'autre'] = (families[d.category ?? 'autre'] ?? 0) + charge(d);
    const known = purchases.length > 0;
    out.chargesParFamille = computed('E142', known ? purchaseTotal : null, { inputs: { ...window, familles: families, base: ifu ? 'ttc' : 'ht' }, currency, now });
    const variable = sum(
      purchases.filter((d) => d.costNature === 'variable'),
      signed,
    );
    const fixed = sum(
      purchases.filter((d) => d.costNature === 'fixed'),
      signed,
    );
    const classified = purchases.filter((d) => d.costNature).length;
    out.coutsVariables = computed('E143', classified ? variable : null, { inputs: { ...window, achats_classes: classified, achats: purchases.length }, currency, now });
    out.poidsCoutsFixes = computed('E144', classified ? share(fixed, fixed + variable) : null, { inputs: { ...window, fixes: fixed, variables: variable }, currency, now });
    const staff = (families.salaires ?? 0) + (families.charges_sociales ?? 0);
    out.partCoutsPersonnel = computed('E145', known ? share(staff, purchaseTotal) : null, { inputs: { ...window, salaires_et_charges: staff, charges_totales: purchaseTotal }, currency, now });
    const bySupplier = new Map();
    for (const d of purchases.filter((x) => x.contactId)) bySupplier.set(d.contactId, (bySupplier.get(d.contactId) ?? 0) + signed(d));
    const top = Math.max(0, ...bySupplier.values());
    out.fournisseurDependant = computed('E146', bySupplier.size ? share(top, sum([...bySupplier.values()], (v) => v)) : null, { inputs: { ...window, fournisseurs: bySupplier.size }, currency, now });
    out.coutsMaintenance = computed('E147', known ? (families.entretien ?? 0) : null, { inputs: window, currency, now });
    const energyBefore = sum(
      docs.filter((d) => d.kind === 'purchase' && d.category === 'energie' && new Date(d.issuedAt) < yearAgo),
      signed,
    );
    const energyNow = families.energie ?? 0;
    out.economiesEnergie = computed('E148', energyBefore > 0 ? energyBefore - energyNow : null, { inputs: { ...window, energie_annee: energyNow, energie_annee_precedente: energyBefore }, currency, now });
  }
  if (want('resultatGestion', 'reserveMois', 'stabiliteEncaissement')) {
    const paymentsOf = (kind) => docs.filter((d) => d.kind === kind).flatMap((d) => d.payments.map((p) => ({ value: d.docType === 'credit_note' ? -p.value : p.value, at: new Date(p.receivedAt) })));
    const inflows = paymentsOf('sale').filter((p) => p.at >= yearAgo);
    const outflows = paymentsOf('purchase').filter((p) => p.at >= yearAgo);
    const known = inflows.length + outflows.length > 0;
    out.resultatGestion = computed('E149', known ? sum(inflows, (p) => p.value) - sum(outflows, (p) => p.value) : null, { inputs: { ...window, encaissements: inflows.length, decaissements: outflows.length }, currency, now });
    const position = await prisma.finBusinessCashPosition.findFirst({ where: { businessId }, orderBy: { observedAt: 'desc' } });
    const monthly = sum(outflows, (p) => p.value) / 12;
    out.reserveMois = computed('E150', position && monthly > 0 ? Math.round((position.amount / monthly) * 10) / 10 : null, { inputs: { ...window, tresorerie: position?.amount ?? null, charges_mensuelles_moyennes: Math.round(monthly) }, currency, now });
    // Stability: 1 − coefficient of variation of the receipts of the last 6 complete months.
    const months = [];
    for (let i = 6; i >= 1; i -= 1) {
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 1));
      months.push(sum(inflows.filter((p) => p.at >= start && p.at < end), (p) => p.value));
    }
    const mean = sum(months, (v) => v) / months.length;
    const sd = Math.sqrt(sum(months, (v) => (v - mean) ** 2) / months.length);
    const active = months.filter((v) => v > 0).length;
    out.stabiliteEncaissement = computed('E151', active >= 3 && mean > 0 ? Math.max(0, Math.round((1 - sd / mean) * 10000) / 10000) : null, { inputs: { devise: currency, encaissements_mensuels: months.map(Math.round) }, currency, now });
  }
  if (want('piecesManquantes')) {
    const [firm, trade] = await Promise.all([
      prisma.finFirmPiece.count({ where: { status: 'requested', mandate: { businessId, revokedAt: null } } }),
      modules.includes('trade') ? prisma.finBusinessOperationPiece.count({ where: { status: 'missing', operation: { businessId, status: { not: 'cancelled' } } } }) : 0,
    ]);
    const followed = (await prisma.finFirmMandate.count({ where: { businessId, revokedAt: null } })) > 0 || operations.length > 0;
    out.piecesManquantes = computed('E152', followed ? firm + trade : null, { inputs: { demandees_par_le_cabinet: firm, pieces_d_operations: trade }, currency, now });
  }
  if (want('tauxClotureActions') && modules.includes('projects')) {
    const actions = await prisma.finBusinessProjectRiskAction.findMany({ where: { risk: { businessId } }, select: { doneAt: true } });
    out.tauxClotureActions = computed('E153', share(actions.filter((a) => a.doneAt).length, actions.length), { inputs: { actions: actions.length }, currency, now });
  }
  if (want('livrables') && modules.includes('projects')) {
    const milestones = await prisma.finBusinessProjectMilestone.findMany({ where: { project: { businessId }, status: { not: 'rejected' } }, select: { status: true } });
    out.livrables = computed('E154', share(milestones.filter((m) => m.status === 'accepted').length, milestones.length), { inputs: { jalons: milestones.length }, currency, now });
  }
  if (want('heuresLigne', 'cadence', 'capaciteLibre', 'coutPertes') && modules.includes('production')) {
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const closed = await prisma.finBusinessWorkOrder.findMany({ where: { businessId, status: 'done', closedAt: { gte: yearAgo } }, select: { closedAt: true, actualMachineHours: true, goodQuantity: true, scrapQuantity: true, productId: true } });
    const month = closed.filter((o) => new Date(o.closedAt) >= monthStart);
    const hours = sum(month, (o) => o.actualMachineHours);
    const timed = month.filter((o) => o.actualMachineHours);
    out.heuresLigne = computed('E155', timed.length ? Math.round(hours * 10) / 10 : null, { inputs: { ordres_clotures_du_mois: month.length }, currency, now });
    out.cadence = computed('E156', hours > 0 ? Math.round((sum(timed, (o) => o.goodQuantity) / hours) * 100) / 100 : null, { inputs: { heures: hours, unites_conformes: sum(timed, (o) => o.goodQuantity) }, currency, now });
    const steer = await steeringOverview(prisma, ctx);
    const used = steer.consolide?.utilisationCapacite;
    out.capaciteLibre = computed('E157', used === null || used === undefined ? null : Math.max(0, Math.round((100 - used) * 100) / 10000), { inputs: { mois: steer.mois, utilisation_pct: used ?? null }, currency, now });
    const items = await prisma.finBusinessItem.findMany({ where: { businessId, id: { in: [...new Set(closed.map((o) => o.productId))] } }, select: { id: true, standardCost: true } });
    const costOf = new Map(items.map((i) => [i.id, i.standardCost]));
    const scrapped = closed.filter((o) => (o.scrapQuantity ?? 0) > 0);
    const costed = scrapped.filter((o) => costOf.get(o.productId) != null);
    out.coutPertes = computed('E158', closed.length && costed.length === scrapped.length ? Math.round(sum(costed, (o) => o.scrapQuantity * costOf.get(o.productId))) : null, { inputs: { ...window, ordres_avec_rebut: scrapped.length, sans_cout_standard: scrapped.length - costed.length }, currency, now });
  }
  if (want('rupturesCritiques') && modules.includes('stock')) {
    const depots = await depotsOverview(prisma, { ...ctx, permissions: [] });
    const followed = depots.articles.filter((a) => a.stockMinimum !== null);
    out.rupturesCritiques = computed('E159', followed.length ? depots.alertes.sousMinimum.length : null, { inputs: { articles_suivis: followed.length }, currency, now });
  }
  if (want('coutReglementInternational', 'coutTransportPrevu') && modules.includes('trade')) {
    const rows = await prisma.finBusinessOperationCost.findMany({ where: { operation: { businessId, status: { not: 'cancelled' } } }, select: { kind: true, amount: true, currency: true, rate: true, createdAt: true, paidAt: true } });
    const local = (c) => (c.currency === currency ? c.amount : c.rate ? c.amount * c.rate : null);
    const bank = rows.filter((c) => c.kind === 'bank' && new Date(c.paidAt ?? c.createdAt) >= yearAgo);
    const bankMissing = bank.filter((c) => local(c) === null).length;
    out.coutReglementInternational = computed('E160', bank.length && !bankMissing ? Math.round(sum(bank, local)) : null, { inputs: { ...window, frais_bancaires: bank.length, cours_manquants: bankMissing }, currency, now });
    const transport = rows.filter((c) => ['transport', 'local_transport'].includes(c.kind) && !c.paidAt);
    const tMissing = transport.filter((c) => local(c) === null).length;
    out.coutTransportPrevu = computed('E161', transport.length && !tMissing ? Math.round(sum(transport, local)) : null, { inputs: { couts_de_transport_non_payes: transport.length, cours_manquants: tMissing }, currency, now });
  }
  if (want('patrimoineBrut') && patrimony) {
    const assets = patrimony.lignes.filter((r) => r.latest && r.kind === 'asset');
    const missing = assets.filter((r) => r.converted === null).length;
    out.patrimoineBrut = computed('E162', assets.length && !missing ? Math.round(sum(assets, (r) => r.converted)) : null, { inputs: { devise: currency, biens: assets.length, cours_manquants: missing }, currency, now });
  }
  return out;
}
