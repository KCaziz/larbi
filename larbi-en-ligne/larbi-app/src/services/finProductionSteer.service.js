import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { pilotFigures, stockLots, stockValue } from './finBusinessPilot.service.js';
import { isIssuedInvoice } from './finBusinessView.service.js';
import { buildProductionView, loadAll } from './finProduction.service.js';
import { CAPEX_KINDS, CAPEX_STATUSES, DOWNTIME_KINDS, PLANNED_DOWNTIME_KINDS, PRODUCTION_CALENDARS, WORKING_DAYS_DEFAULT } from '../constants/finProduction.js';
import { neutralise } from '../utils/csvSafe.js';
import { executionDelay, monthlyMaterialYield } from './finProductionMeasures.service.js';

/**
 * Lot P, 2nd part (2026-12-06): the PMI's steering, on the screens of 07_FINCLUDIA_PMI.xlsx.
 *
 *   ECR-0114 / ECR-0236  capacité — « taux utilisation = temps utilisé / temps disponible », « disponibilité
 *            machine = (heures planifiées − heures arrêt) / heures planifiées », « utilisation capacité =
 *            volumes réels / capacité théorique », « efficacité globale simplifiée = disponibilité ×
 *            performance × qualité »; goulot, charge projetée, capacité libre;
 *   ECR-0116 coûts de non-qualité — « rebut valorisé + heures retouche × coût horaire + coûts réclamation,
 *            sans doubles comptes »; « tester réduction »;
 *   ECR-0118 écarts matières — « réel − standard au volume réel ; séparer prix et quantités »;
 *   ECR-0119 marge industrielle — « ventes nettes − coût des ventes réel affecté »; « simuler prix »;
 *   ECR-0126 énergie — « coût énergie / unité ; économies = consommation évitée × prix unitaire moins coûts
 *            nouveaux », retour sur investissement;
 *   ECR-0240 maintenance et investissement — « coût de maintenance = Σ(pièces + main-d'œuvre +
 *            prestataires) ; durée arrêt = Σ(heures arrêt) », « rendement simple projet = (flux gains prévus −
 *            investissement) / investissement », « récupération = investissement / flux net annuel » (si
 *            flux ≤ 0, pas de retour) — « projection non garantie »;
 *   ECR-0241 pilotage consolidé — marge, capacité, stock, BFR, DIO, cycle de conversion, rotation, projets.
 *
 * Every figure is for one month (« Période : mois »). A figure that lacks its data is null, never zero.
 */

const DAY = 86_400_000;
const round2 = (n) => Math.round(n * 100) / 100;
const round3 = (n) => Math.round(n * 1000) / 1000;
const money = (n) => Math.round(n);
const pct = (part, whole) => (whole > 0 && part !== null && part !== undefined ? round2((part / whole) * 100) : null);
const sum = (rows, pick) => rows.reduce((total, row) => total + (pick(row) ?? 0), 0);

export const currentMonth = (now = new Date()) => now.toISOString().slice(0, 7);
export function monthRange(month) {
  const [y, m] = month.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m, 1));
  return { start, end, days: Math.round((end - start) / DAY) };
}
const inMonth = (date, { start, end }) => date && new Date(date) >= start && new Date(date) < end;
const previousMonth = (month) => {
  const { start } = monthRange(month);
  return new Date(start.getTime() - DAY).toISOString().slice(0, 7);
};

async function loadSteering(prisma, businessId) {
  const [base, downtimes, plans, qualityCosts, energy, projects, documents, payments] = await Promise.all([
    loadAll(prisma, businessId),
    prisma.finBusinessDowntime.findMany({ where: { businessId }, orderBy: { occurredAt: 'desc' } }),
    prisma.finBusinessCapacityPlan.findMany({ where: { businessId } }),
    prisma.finBusinessQualityCost.findMany({ where: { businessId } }),
    prisma.finBusinessEnergyReading.findMany({ where: { businessId } }),
    prisma.finBusinessCapexProject.findMany({ where: { businessId }, orderBy: { createdAt: 'asc' } }),
    prisma.finBusinessDocument.findMany({ where: { businessId, archivedAt: null, deletedAt: null }, include: { lines: true } }),
    prisma.finBusinessPayment.findMany({ where: { businessId, archivedAt: null, deletedAt: null } }),
  ]);
  return { ...base, downtimes, plans, qualityCosts, energy, projects, documents, payments };
}

// ---- ECR-0114 / ECR-0236: capacity ---------------------------------------------------------------

function capacityRows(data, view, month, overrides = {}) {
  const range = monthRange(month);
  const sites = data.sites.filter((s) => s.kind !== 'site' && !s.archivedAt);
  const rows = sites
    .map((site) => {
      const plan = data.plans.find((p) => p.siteId === site.id && p.month === month);
      const available = overrides[site.id] ?? plan?.availableHours ?? null;
      const stops = data.downtimes.filter((d) => d.siteId === site.id && inMonth(d.occurredAt, range));
      const plannedStops = sum(stops.filter((d) => d.planned), (d) => d.hours);
      const unplannedStops = sum(stops.filter((d) => !d.planned), (d) => d.hours);
      const closed = view.ordres.filter((o) => o.workshopId === site.id && o.statut === 'done' && inMonth(o.closLe, range));
      const open = view.ordres.filter((o) => o.workshopId === site.id && ['planned', 'running'].includes(o.statut) && new Date(o.debut) < range.end && new Date(o.finPrevue) >= range.start);
      const used = closed.some((o) => o.heuresMachineReelles !== null) ? sum(closed, (o) => o.heuresMachineReelles) : null;
      const projected = sum(open, (o) => o.heuresMachinePrevues);
      const good = sum(closed, (o) => o.quantiteBonne);
      const volume = sum(closed, (o) => (o.quantiteBonne ?? 0) + (o.quantiteRebut ?? 0));
      const plannedTime = available === null ? null : available - plannedStops;
      const availability = plannedTime > 0 ? (plannedTime - unplannedStops) / plannedTime : null;
      const theoretical = site.capacityPerHour && available ? site.capacityPerHour * available : null;
      const performance = site.capacityPerHour && used ? volume / (site.capacityPerHour * used) : null;
      const quality = volume > 0 ? good / volume : null;
      const net = available === null ? null : available - plannedStops - unplannedStops;
      const load = net > 0 ? ((used ?? 0) + projected) / net : null;
      const calendarHours = site.calendar ? PRODUCTION_CALENDARS[site.calendar] : null;
      return {
        siteId: site.id,
        nom: site.name,
        kind: site.kind,
        capaciteHoraire: site.capacityPerHour,
        heuresDisponibles: available,
        // A proposal, never a figure until confirmed (WORKING_DAYS_DEFAULT).
        heuresProposees: calendarHours ? calendarHours * WORKING_DAYS_DEFAULT : null,
        arretsPlanifies: round2(plannedStops),
        arretsNonPlanifies: round2(unplannedStops),
        heuresUtilisees: used === null ? null : round2(used),
        chargeProjetee: round2(projected),
        capaciteLibre: net === null ? null : round2(net - (used ?? 0) - projected),
        // ECR-0114 « taux utilisation = temps utilisé / temps disponible ».
        tauxUtilisation: used === null ? null : pct(used, available),
        tauxCharge: load === null ? null : round2(load * 100),
        sature: load !== null && load > 1,
        // ECR-0236.
        disponibilite: availability === null ? null : round2(availability * 100),
        volumesReels: round3(volume),
        capaciteTheorique: theoretical,
        utilisationCapacite: theoretical ? pct(volume, theoretical) : null,
        performance: performance === null ? null : round2(performance * 100),
        qualite: quality === null ? null : round2(quality * 100),
        efficaciteGlobale: availability !== null && performance !== null && quality !== null ? round2(availability * performance * quality * 100) : null,
        ordresClos: closed.length,
        ordresOuverts: open.length,
      };
    })
    .filter((row) => row.heuresDisponibles !== null || row.ordresClos > 0 || row.ordresOuverts > 0 || row.kind === 'line');
  // « Goulot »: the most loaded one.
  const loaded = rows.filter((r) => r.tauxCharge !== null).sort((a, b) => b.tauxCharge - a.tauxCharge);
  if (loaded[0]) loaded[0].goulot = true;
  return rows;
}

// ---- ECR-0116: non-quality costs ---------------------------------------------------------------

function nonQuality(data, view, month) {
  const range = monthRange(month);
  const record = data.qualityCosts.find((q) => q.month === month) ?? null;
  const closed = view.ordres.filter((o) => o.statut === 'done' && inMonth(o.closLe, range));
  // A scrapped unit is worth the materials it took: material cost ÷ units made (good + scrap).
  const byProduct = new Map();
  let valued = true;
  for (const o of closed) {
    const made = (o.quantiteBonne ?? 0) + (o.quantiteRebut ?? 0);
    const value = o.coutMatiere === null || made === 0 ? null : (o.coutMatiere / made) * (o.quantiteRebut ?? 0);
    if (value === null && (o.quantiteRebut ?? 0) > 0) valued = false;
    const row = byProduct.get(o.productId) ?? { productId: o.productId, produit: o.produit, rebuts: 0, quantiteBonne: 0, rebutValorise: 0 };
    row.rebuts += o.quantiteRebut ?? 0;
    row.quantiteBonne += o.quantiteBonne ?? 0;
    row.rebutValorise += value ?? 0;
    byProduct.set(o.productId, row);
  }
  const computedScrap = valued ? money(sum([...byProduct.values()], (r) => r.rebutValorise)) : null;
  const scrap = record?.scrapCost ?? computedScrap;
  const rework = record?.reworkHours !== null && record?.reworkHours !== undefined && record?.hourlyCost !== null && record?.hourlyCost !== undefined ? money(record.reworkHours * record.hourlyCost) : null;
  const claims = record?.claimsCost ?? null;
  const parts = [scrap, rework, claims];
  const total = parts.every((p) => p === null) ? null : money(sum(parts, (p) => p));
  const good = sum(closed, (o) => o.quantiteBonne);
  return {
    mois: month,
    saisie: record && { scrapCost: record.scrapCost, reworkHours: record.reworkHours, hourlyCost: record.hourlyCost, claimsCost: record.claimsCost, qualityBudget: record.qualityBudget, note: record.note },
    rebutValorise: scrap,
    // « sans doubles comptes »: the figure typed replaces the one computed, never added to it.
    sourceRebut: record?.scrapCost !== null && record?.scrapCost !== undefined ? 'saisi' : 'ordres',
    retouches: rework,
    reclamations: claims,
    total,
    // ETAT « Sans coûts horaires : estimation partielle ».
    partiel: rework === null || scrap === null,
    coutParProduitBon: total !== null && good > 0 ? money(total / good) : null,
    budget: record?.qualityBudget ?? null,
    depasseBudget: total !== null && record?.qualityBudget !== null && record?.qualityBudget !== undefined && total > record.qualityBudget,
    parProduit: [...byProduct.values()].map((r) => ({ ...r, rebuts: round3(r.rebuts), rebutValorise: money(r.rebutValorise), tauxRebut: pct(r.rebuts, r.rebuts + r.quantiteBonne) })),
  };
}

// ---- ECR-0118: material variances --------------------------------------------------------------

function variances(view, month, { siteId = null, productId = null } = {}) {
  const range = monthRange(month);
  const closed = view.ordres.filter((o) => o.statut === 'done' && inMonth(o.closLe, range) && (!siteId || o.workshopId === siteId) && (!productId || o.productId === productId));
  const rows = [];
  let withoutStandard = 0;
  for (const o of closed) {
    for (const m of o.matieres) {
      if (m.horsNomenclature || m.coutStandard === null || m.coutStandard === undefined || m.valeurConsommee === null || m.standardVolumeReel === null) {
        withoutStandard += 1;
        continue;
      }
      // Quantity effect at the standard price; price effect on the quantity really consumed.
      const quantite = (m.consomme - m.standardVolumeReel) * m.coutStandard;
      const prix = m.valeurConsommee - m.consomme * m.coutStandard;
      rows.push({ ordre: o.numero, workshopId: o.workshopId, atelier: o.atelier, productId: o.productId, produit: o.produit, composant: m.composant, consomme: m.consomme, standard: m.standardVolumeReel, effetQuantite: money(quantite), effetPrix: money(prix), total: money(quantite + prix) });
    }
  }
  const group = (key, label) => {
    const map = new Map();
    for (const r of rows) {
      const g = map.get(r[key]) ?? { id: r[key], nom: r[label], effetQuantite: 0, effetPrix: 0, total: 0 };
      g.effetQuantite += r.effetQuantite;
      g.effetPrix += r.effetPrix;
      g.total += r.total;
      map.set(r[key], g);
    }
    return [...map.values()];
  };
  return {
    mois: month,
    lignes: rows,
    parProduit: group('productId', 'produit'),
    parAtelier: group('workshopId', 'atelier'),
    total: rows.length === 0 ? null : { effetQuantite: sum(rows, (r) => r.effetQuantite), effetPrix: sum(rows, (r) => r.effetPrix), total: sum(rows, (r) => r.total) },
    // ETAT « Absence standard : aucun écart ».
    composantsSansStandard: withoutStandard,
    ordres: closed.length,
  };
}

// ---- ECR-0119: industrial margin ----------------------------------------------------------------

function margin(data, view, month, { costBasis = 'reel', variation = null } = {}) {
  const range = monthRange(month);
  const itemName = new Map(data.items.map((i) => [i.id, i.name]));
  const lots = new Map(stockLots(data.moves).map((lot) => [lot.id, lot]));
  const unitCost = (lot) => (lot && lot.net > 0 ? lot.totalCost / lot.net : null);
  const standardOf = new Map(view.nomenclatures.filter((b) => b.statut === 'active' && b.coutStandard).map((b) => [b.productId, b.coutStandard.total]));
  const sales = data.documents.filter((d) => d.kind === 'sale' && isIssuedInvoice(d) && inMonth(d.issuedAt, range));
  const credits = data.documents.filter((d) => d.kind === 'sale' && d.docType === 'credit_note' && d.state !== 'draft' && inMonth(d.issuedAt, range));
  const docById = new Map(data.documents.map((d) => [d.id, d]));
  const rate = (doc) => (doc.foreignAmountExcl ? doc.amountExcl / doc.foreignAmountExcl : 1);
  const byItem = new Map();
  const rowOf = (itemId) => {
    const row = byItem.get(itemId) ?? { productId: itemId, produit: itemName.get(itemId) ?? '—', quantite: 0, ventes: 0, coutReel: 0, coutComplet: true, factures: new Set(), clients: new Map() };
    byItem.set(itemId, row);
    return row;
  };
  for (const doc of sales) {
    for (const line of doc.lines.filter((l) => l.itemId)) {
      const row = rowOf(line.itemId);
      const amount = line.amount * rate(doc);
      row.quantite += line.quantity;
      row.ventes += amount;
      row.factures.add(doc.number ?? doc.id);
      if (doc.contactId) row.clients.set(doc.contactId, (row.clients.get(doc.contactId) ?? 0) + amount);
      const drawn = data.moves.filter((m) => m.documentId === doc.id && m.kind === 'out' && m.itemId === line.itemId);
      const drawnQty = sum(drawn, (m) => m.quantity);
      row.coutReel += sum(drawn, (m) => (unitCost(lots.get(m.lotId)) ?? 0) * m.quantity);
      // ETAT « Coût des ventes partiel : marge provisoire » — the stock did not give all that was sold.
      if (drawnQty + 1e-9 < line.quantity || drawn.some((m) => unitCost(lots.get(m.lotId)) === null)) row.coutComplet = false;
    }
  }
  // A credit note takes back its share of each item line of its invoice; the goods it put back, their cost.
  for (const credit of credits) {
    const invoice = docById.get(credit.relatedId);
    if (!invoice || invoice.amountExcl <= 0) continue;
    const share = credit.amountExcl / invoice.amountExcl;
    for (const line of (invoice.lines ?? []).filter((l) => l.itemId)) rowOf(line.itemId).ventes -= line.amount * rate(invoice) * share;
    for (const back of data.moves.filter((m) => m.documentId === credit.id && m.kind === 'in')) {
      const row = rowOf(back.itemId);
      row.coutReel -= back.totalCost ?? 0;
      row.quantite -= back.quantity;
    }
  }
  const rows = [...byItem.values()].map((row) => {
    const standard = standardOf.get(row.productId);
    const cost = costBasis === 'standard' ? (standard === undefined ? null : standard * row.quantite) : row.coutReel;
    const sales = variation === null ? row.ventes : row.ventes * (1 + variation / 100);
    const value = cost === null ? null : sales - cost;
    return {
      productId: row.productId,
      produit: row.produit,
      quantite: round3(row.quantite),
      ventesNettes: money(sales),
      coutDesVentes: cost === null ? null : money(cost),
      marge: value === null ? null : money(value),
      tauxMarge: value === null ? null : pct(value, sales),
      provisoire: costBasis === 'reel' && !row.coutComplet,
      factures: [...row.factures],
      clients: [...row.clients.entries()].map(([contactId, amount]) => ({ contactId, ventes: money(amount) })).sort((a, b) => b.ventes - a.ventes),
      // NOT « Référence déficitaire ».
      deficitaire: value !== null && value < 0,
    };
  });
  rows.sort((a, b) => (b.marge ?? -Infinity) - (a.marge ?? -Infinity));
  const totalSales = sum(rows, (r) => r.ventesNettes);
  const known = rows.filter((r) => r.coutDesVentes !== null);
  const top = Math.max(0, ...rows.map((r) => r.ventesNettes));
  return {
    mois: month,
    coutRetenu: costBasis,
    variationPrix: variation,
    produits: rows,
    total: rows.length === 0 ? null : { ventesNettes: totalSales, coutDesVentes: known.length === rows.length ? sum(rows, (r) => r.coutDesVentes) : null, marge: known.length === rows.length ? sum(rows, (r) => r.marge) : null, provisoire: rows.some((r) => r.provisoire) },
    // Concentration: the share of the first product in the sales.
    concentration: totalSales > 0 ? pct(top, totalSales) : null,
  };
}

// ---- ECR-0126: energy -------------------------------------------------------------------------

function siteAndBelow(sites, id) {
  const ids = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const s of sites) if (s.parentId && ids.has(s.parentId) && !ids.has(s.id)) {
      ids.add(s.id);
      grew = true;
    }
  }
  return ids;
}

function energyOf(data, view, month) {
  const range = monthRange(month);
  const readings = data.energy.filter((r) => r.month === month);
  const rows = readings.map((r) => {
    const scope = r.siteId ? siteAndBelow(data.sites, r.siteId) : null;
    const production = sum(view.ordres.filter((o) => o.statut === 'done' && inMonth(o.closLe, range) && (!scope || scope.has(o.workshopId))), (o) => o.quantiteBonne);
    const cost = r.kwh * r.unitPrice;
    return {
      id: r.id,
      siteId: r.siteId,
      site: r.siteId ? (data.sites.find((s) => s.id === r.siteId)?.name ?? '—') : null,
      kwh: r.kwh,
      prixUnitaire: r.unitPrice,
      cout: money(cost),
      production: round3(production),
      // ETAT « Production = 0 : indicateur par unité non calculable ».
      coutParUnite: production > 0 ? round2(cost / production) : null,
      kwhParUnite: production > 0 ? round3(r.kwh / production) : null,
    };
  });
  const totalKwh = sum(rows, (r) => r.kwh);
  const totalCost = sum(rows, (r) => r.cout);
  const plantProduction = sum(view.ordres.filter((o) => o.statut === 'done' && inMonth(o.closLe, range)), (o) => o.quantiteBonne);
  const prev = previousMonth(month);
  const prevReadings = data.energy.filter((r) => r.month === prev);
  const prevRange = monthRange(prev);
  const prevProduction = sum(view.ordres.filter((o) => o.statut === 'done' && inMonth(o.closLe, prevRange)), (o) => o.quantiteBonne);
  const prevCost = sum(prevReadings, (r) => r.kwh * r.unitPrice);
  const perUnit = plantProduction > 0 && rows.length > 0 ? round2(totalCost / plantProduction) : null;
  const prevPerUnit = prevProduction > 0 && prevReadings.length > 0 ? round2(prevCost / prevProduction) : null;
  return {
    mois: month,
    releves: rows,
    total: rows.length === 0 ? null : { kwh: totalKwh, cout: totalCost, production: round3(plantProduction), coutParUnite: perUnit },
    // « Comparer »: the month before.
    moisPrecedent: { mois: prev, coutParUnite: prevPerUnit, ecart: perUnit !== null && prevPerUnit !== null ? round2(perUnit - prevPerUnit) : null },
  };
}

/** « Calculer » (ECR-0126): what a saving of X % would bring a year, and when an investment pays back. */
export function energySimulation(data, month, { economie, capex = 0 }) {
  // The last 12 months read; fewer months are scaled to a year (said: `moisLus`).
  const months = [...new Set(data.energy.map((r) => r.month))].filter((m) => m <= month).sort().slice(-12);
  const readings = data.energy.filter((r) => months.includes(r.month));
  if (readings.length === 0) return { moisLus: 0, kwhAnnuel: null, gainAnnuel: null, retourAnnees: null, rendement: null };
  const kwh = sum(readings, (r) => r.kwh);
  const cost = sum(readings, (r) => r.kwh * r.unitPrice);
  const annualKwh = (kwh / months.length) * 12;
  const avgPrice = cost / kwh;
  const gain = annualKwh * (economie / 100) * avgPrice;
  return {
    moisLus: months.length,
    kwhAnnuel: round2(annualKwh),
    kwhEvites: round2(annualKwh * (economie / 100)),
    gainAnnuel: money(gain),
    capex,
    // « Si flux ≤ 0 pas de retour ».
    retourAnnees: capex > 0 && gain > 0 ? round2(capex / gain) : null,
  };
}

// ---- ECR-0240: maintenance and investments ------------------------------------------------------

function maintenance(data, month) {
  const range = monthRange(month);
  const stops = data.downtimes.filter((d) => inMonth(d.occurredAt, range));
  const site = new Map(data.sites.map((s) => [s.id, s.name]));
  const costOf = (d) => (d.partsCost === null && d.labourCost === null && d.contractorCost === null ? null : (d.partsCost ?? 0) + (d.labourCost ?? 0) + (d.contractorCost ?? 0));
  const bySite = new Map();
  for (const d of stops) {
    const row = bySite.get(d.siteId) ?? { siteId: d.siteId, site: site.get(d.siteId) ?? '—', heuresArret: 0, heuresPanne: 0, cout: null, arrets: 0 };
    row.heuresArret += d.hours;
    if (!d.planned) row.heuresPanne += d.hours;
    if (costOf(d) !== null) row.cout = (row.cout ?? 0) + costOf(d);
    row.arrets += 1;
    bySite.set(d.siteId, row);
  }
  return {
    mois: month,
    arrets: stops.map((d) => ({ id: d.id, siteId: d.siteId, site: site.get(d.siteId) ?? '—', date: d.occurredAt, heures: d.hours, planifie: d.planned, nature: d.kind, pieces: d.partsCost, mainOeuvre: d.labourCost, prestataires: d.contractorCost, cout: costOf(d), note: d.note })),
    parSite: [...bySite.values()].map((r) => ({ ...r, heuresArret: round2(r.heuresArret), heuresPanne: round2(r.heuresPanne), cout: r.cout === null ? null : money(r.cout) })),
    // No cost typed on any stop: not computed, never « 0 ».
    total: { heuresArret: round2(sum(stops, (d) => d.hours)), cout: stops.some((d) => costOf(d) !== null) ? money(sum(stops, (d) => costOf(d))) : null },
  };
}

export function projectFigures(project) {
  const gain = project.annualGain;
  const horizon = project.horizonYears;
  return {
    reste: money(project.budget - project.committed),
    // « Rendement simple projet = (flux gains prévus − coût investissement) / investissement × 100 ».
    rendement: gain !== null && horizon && project.budget > 0 ? round2(((gain * horizon - project.budget) / project.budget) * 100) : null,
    // « Récupération = investissement / flux net annuel stable ; si flux ≤ 0 pas de retour ».
    retourAnnees: gain !== null && gain > 0 && project.budget > 0 ? round2(project.budget / gain) : null,
  };
}

function projectsOf(data) {
  const site = new Map(data.sites.map((s) => [s.id, s.name]));
  return data.projects.map((p) => ({
    id: p.id,
    nom: p.name,
    code: p.code,
    nature: p.kind,
    statut: p.status,
    siteId: p.siteId,
    site: p.siteId ? (site.get(p.siteId) ?? '—') : null,
    budget: p.budget,
    engage: p.committed,
    gainAnnuel: p.annualGain,
    horizonAnnees: p.horizonYears,
    note: p.note,
    version: p.version,
    ...projectFigures(p),
  }));
}

// ---- ECR-0241: consolidated -------------------------------------------------------------------

function consolidated(data, view, month, parts) {
  const range = monthRange(month);
  const before = (date) => data.moves.filter((m) => new Date(m.movedAt) < date);
  const stockStart = stockValue(stockLots(before(range.start)));
  const stockEnd = stockValue(stockLots(before(range.end)));
  const averageStock = stockStart === null && stockEnd === null ? null : ((stockStart ?? 0) + (stockEnd ?? 0)) / 2;
  const cogs = parts.marge.total?.coutDesVentes ?? null;
  const pilot = pilotFigures({ business: data.business, documents: data.documents, payments: data.payments, moves: data.moves, budgets: [], cashPositions: [], from: range.start, to: new Date(range.end.getTime() - 1), now: new Date(Math.min(Date.now(), range.end.getTime() - 1)) });
  const dso = pilot.delaiClients?.resultat ?? null;
  const dpo = pilot.delaiFournisseurs?.resultat ?? null;
  const dio = averageStock !== null && cogs > 0 ? Math.round((averageStock / cogs) * range.days) : null;
  const closed = view.ordres.filter((o) => o.statut === 'done' && inMonth(o.closLe, range));
  const good = sum(closed, (o) => o.quantiteBonne);
  const material = closed.every((o) => o.coutMatiere !== null) ? sum(closed, (o) => o.coutMatiere) : null;
  const checks = data.checks.filter((c) => inMonth(c.checkedAt, range));
  const cap = parts.capacite;
  const theoretical = sum(cap, (r) => r.capaciteTheorique);
  const volumes = sum(cap.filter((r) => r.capaciteTheorique), (r) => r.volumesReels);
  const oee = cap.filter((r) => r.efficaciteGlobale !== null);
  return {
    mois: month,
    margeIndustrielle: parts.marge.total?.marge ?? null,
    ventesNettes: parts.marge.total?.ventesNettes ?? null,
    utilisationCapacite: theoretical > 0 ? pct(volumes, theoretical) : null,
    efficaciteGlobale: oee.length === 0 ? null : round2(sum(oee, (r) => r.efficaciteGlobale) / oee.length),
    tauxRebut: pct(sum(checks, (c) => c.scrap), sum(checks, (c) => c.processed)),
    coutMatiereUnitaire: material !== null && good > 0 ? money(material / good) : null,
    ecartCoutStandard: parts.ecarts.total?.total ?? null,
    stockDebut: stockStart,
    stockFin: stockEnd,
    stockMoyen: averageStock === null ? null : money(averageStock),
    coutDesVentes: cogs,
    // « Rotation stock = coût ventes / stock moyen » ; « Stock jours = stock moyen / coût ventes × jours ».
    rotationStock: averageStock > 0 && cogs !== null ? round2(cogs / averageStock) : null,
    joursDeStock: dio,
    bfr: pilot.bfr?.resultat ?? null,
    delaiClients: dso,
    delaiFournisseurs: dpo,
    // « Cycle conversion cash = DSO + DIO − DPO ».
    cycleConversion: dso !== null && dio !== null && dpo !== null ? dso + dio - dpo : null,
    // « Trésorerie nette = fonds de roulement net − BFR »: the working capital needs the balance sheet,
    // which is not kept here — said, not invented.
    tresorerieNette: null,
    projets: { nombre: data.projects.filter((p) => p.status !== 'abandonne').length, budget: sum(data.projects.filter((p) => p.status !== 'abandonne'), (p) => p.budget), engage: sum(data.projects.filter((p) => p.status !== 'abandonne'), (p) => p.committed) },
    noteNonCalcule: ['tresorerieNette'],
  };
}

// ---- reading ----------------------------------------------------------------------------------

export async function steeringOverview(prisma, ctx, query = {}) {
  const month = query.mois ?? currentMonth();
  const withValues = ctx.permissions.includes('finance.read');
  const data = { ...(await loadSteering(prisma, ctx.business.id)), business: ctx.business };
  const view = buildProductionView(data, { withValues: true });
  const capacite = capacityRows(data, view, month);
  const out = {
    mois: month,
    references: { naturesArret: DOWNTIME_KINDS, arretsPlanifies: PLANNED_DOWNTIME_KINDS, joursOuvresParDefaut: WORKING_DAYS_DEFAULT, naturesProjet: CAPEX_KINDS, statutsProjet: CAPEX_STATUSES },
    capacite,
    maintenance: maintenance(data, month),
    // R61-6 (MES-0407, 0436): quantities and dates only, so they are read by everyone who reads the screen.
    mesures: {
      retardExecution: executionDelay(view.ordres, { from: monthRange(month).start, to: monthRange(month).end }),
      rendementMatiere: monthlyMaterialYield(view.ordres.filter((o) => o.statut === 'done' && inMonth(o.closLe, monthRange(month)))),
    },
  };
  if (!withValues) {
    // DRT-007: hours and quantities, never amounts.
    out.maintenance.arrets = out.maintenance.arrets.map(({ pieces, mainOeuvre, prestataires, cout, ...rest }) => rest);
    out.maintenance.parSite = out.maintenance.parSite.map(({ cout, ...rest }) => rest);
    delete out.maintenance.total.cout;
    return out;
  }
  const parts = {
    capacite,
    nonQualite: nonQuality(data, view, month),
    ecarts: variances(view, month, { siteId: query.atelier ?? null, productId: query.produit ?? null }),
    marge: margin(data, view, month, { costBasis: query.cout ?? 'reel' }),
    energie: energyOf(data, view, month),
    projets: projectsOf(data),
  };
  return { ...out, ...parts, consolide: consolidated(data, view, month, parts) };
}

/** The simulations: « Tester équipe » (capacity), « Tester réduction », « Simuler prix », energy. */
export async function steeringSimulation(prisma, ctx, kind, query) {
  const month = query.mois ?? currentMonth();
  const data = { ...(await loadSteering(prisma, ctx.business.id)), business: ctx.business };
  const view = buildProductionView(data, { withValues: true });
  const money_ = ctx.permissions.includes('finance.read');
  if (kind === 'capacite') {
    const site = data.sites.find((s) => s.id === query.siteId);
    if (!site) throw new HttpError(404, 'Site not found', { reason: 'siteNotFound' });
    const [now] = capacityRows(data, view, month).filter((r) => r.siteId === site.id);
    const [then] = capacityRows(data, view, month, { [site.id]: query.heures }).filter((r) => r.siteId === site.id);
    return { actuel: now ?? null, simule: then ?? null };
  }
  if (!money_) throw new HttpError(403, 'Amounts are for those who read the figures', { reason: 'figuresNotAllowed' });
  if (kind === 'non-qualite') {
    const base = nonQuality(data, view, month);
    const reducible = (base.rebutValorise ?? 0) + (base.retouches ?? 0);
    return { base, reduction: query.reduction, economie: base.total === null ? null : money((reducible * query.reduction) / 100) };
  }
  if (kind === 'prix') {
    const costBasis = query.cout ?? 'reel';
    return { actuel: margin(data, view, month, { costBasis }), simule: margin(data, view, month, { costBasis, variation: query.variation }) };
  }
  return energySimulation(data, month, { economie: query.economie, capex: query.capex ?? 0 });
}

/** « Exporter »: the capacity of the month as CSV (separator « ; », as the other exports). */
export async function capacityCsv(prisma, ctx, query = {}) {
  const month = query.mois ?? currentMonth();
  const data = { ...(await loadSteering(prisma, ctx.business.id)), business: ctx.business };
  const rows = capacityRows(data, buildProductionView(data, { withValues: false }), month);
  const head = ['mois', 'ligne', 'heures_disponibles', 'arrets_planifies', 'arrets_non_planifies', 'heures_utilisees', 'charge_projetee', 'capacite_libre', 'taux_utilisation', 'taux_charge', 'disponibilite', 'utilisation_capacite', 'efficacite_globale', 'goulot'];
  const cell = (v) => { if (v === null || v === undefined) return ''; const s = neutralise(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = rows.map((r) => [month, r.nom, r.heuresDisponibles, r.arretsPlanifies, r.arretsNonPlanifies, r.heuresUtilisees, r.chargeProjetee, r.capaciteLibre, r.tauxUtilisation, r.tauxCharge, r.disponibilite, r.utilisationCapacite, r.efficaciteGlobale, r.goulot ? 'oui' : ''].map(cell).join(';'));
  return `﻿${[head.join(';'), ...lines].join('\n')}\n`;
}

// ---- writing ----------------------------------------------------------------------------------

async function ownSite(prisma, businessId, id) {
  const site = await prisma.finBusinessProductionSite.findFirst({ where: { id, businessId } });
  if (!site) throw new HttpError(404, 'Site not found', { reason: 'siteNotFound' });
  return site;
}
const needFigures = (ctx) => {
  if (!ctx.permissions.includes('finance.read')) throw new HttpError(403, 'Amounts are for those who read the figures', { reason: 'figuresNotAllowed' });
};

/** « Ajouter arrêt » (ECR-0236), with its maintenance costs (ECR-0240). */
export async function createDowntime(prisma, ctx, body) {
  const site = await ownSite(prisma, ctx.business.id, body.siteId);
  if (site.kind === 'site') throw new HttpError(422, 'A stop is on a workshop or a line', { reason: 'downtimeOnSite' });
  const costs = ['partsCost', 'labourCost', 'contractorCost'].some((k) => body[k] !== undefined && body[k] !== null);
  if (costs) needFigures(ctx);
  return prisma.$transaction(async (tx) => {
    const row = await tx.finBusinessDowntime.create({
      data: {
        businessId: ctx.business.id,
        siteId: site.id,
        occurredAt: body.occurredAt,
        hours: body.hours,
        kind: body.kind,
        planned: body.planned ?? PLANNED_DOWNTIME_KINDS.includes(body.kind),
        partsCost: body.partsCost ?? null,
        labourCost: body.labourCost ?? null,
        contractorCost: body.contractorCost ?? null,
        note: body.note ?? null,
        createdById: ctx.member.userId,
      },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'production.downtime.recorded', objectType: 'productionSite', objectId: site.id, details: { hours: body.hours, kind: body.kind } });
    return row;
  });
}

/** « Heures disponibles » of a line for a month (replaces the previous figure). */
export async function setCapacityPlan(prisma, ctx, body) {
  const site = await ownSite(prisma, ctx.business.id, body.siteId);
  if (site.kind === 'site') throw new HttpError(422, 'Capacity is planned for a workshop or a line', { reason: 'capacityOnSite' });
  return prisma.$transaction(async (tx) => {
    const plan = await tx.finBusinessCapacityPlan.upsert({
      where: { siteId_month: { siteId: site.id, month: body.month } },
      create: { businessId: ctx.business.id, siteId: site.id, month: body.month, availableHours: body.availableHours },
      update: { availableHours: body.availableHours },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'production.capacity.set', objectType: 'productionSite', objectId: site.id, details: { month: body.month, hours: body.availableHours } });
    return plan;
  });
}

export async function setQualityCost(prisma, ctx, body) {
  needFigures(ctx);
  const { month, ...fields } = body;
  return prisma.$transaction(async (tx) => {
    const row = await tx.finBusinessQualityCost.upsert({ where: { businessId_month: { businessId: ctx.business.id, month } }, create: { businessId: ctx.business.id, month, ...fields }, update: fields });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'production.qualityCost.set', objectType: 'organisation', objectId: ctx.business.id, details: { month, fields: Object.keys(fields) } });
    return row;
  });
}

/** One reading a month per scope (the plant, or a site): a new one replaces it. */
export async function setEnergyReading(prisma, ctx, body) {
  needFigures(ctx);
  if (body.siteId) await ownSite(prisma, ctx.business.id, body.siteId);
  const where = { businessId: ctx.business.id, month: body.month, siteId: body.siteId ?? null };
  return prisma.$transaction(async (tx) => {
    const existing = await tx.finBusinessEnergyReading.findFirst({ where });
    const row = existing
      ? await tx.finBusinessEnergyReading.update({ where: { id: existing.id }, data: { kwh: body.kwh, unitPrice: body.unitPrice } })
      : await tx.finBusinessEnergyReading.create({ data: { ...where, kwh: body.kwh, unitPrice: body.unitPrice } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'production.energy.set', objectType: 'organisation', objectId: ctx.business.id, details: { month: body.month } });
    return row;
  });
}

export async function createProject(prisma, ctx, body) {
  needFigures(ctx);
  if (body.siteId) await ownSite(prisma, ctx.business.id, body.siteId);
  return prisma.$transaction(async (tx) => {
    const row = await tx.finBusinessCapexProject.create({ data: { businessId: ctx.business.id, ...body, siteId: body.siteId ?? null } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'production.project.created', objectType: 'capexProject', objectId: row.id, details: { name: row.name } });
    return { ...row, ...projectFigures(row) };
  });
}

/** « Relier machine », what is committed, the status. */
export async function updateProject(prisma, ctx, id, body) {
  needFigures(ctx);
  const project = await prisma.finBusinessCapexProject.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!project) throw new HttpError(404, 'Project not found', { reason: 'capexNotFound' });
  if (body.siteId) await ownSite(prisma, ctx.business.id, body.siteId);
  return prisma.$transaction(async (tx) => {
    const row = await tx.finBusinessCapexProject.update({ where: { id }, data: { ...body, version: { increment: 1 } } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'production.project.updated', objectType: 'capexProject', objectId: id, details: { fields: Object.keys(body) } });
    return { ...row, ...projectFigures(row) };
  });
}
