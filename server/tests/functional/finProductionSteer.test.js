import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// Lot P, 2nd part (2026-12-06, public_cible 07_PMI): capacity (ECR-0114/0236), non-quality (ECR-0116),
// material variances (ECR-0118), industrial margin (ECR-0119), energy (ECR-0126), maintenance and
// investments (ECR-0240), consolidated steering (ECR-0241) — one month of a biscuit plant, by hand.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const day = (iso) => `${iso}T08:00:00.000Z`;
const M = '2026-11';

async function plant() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Biscuiterie Rouiba', currency: 'DZD', publicKey: 'PUB-07' } });
  const headers = { 'X-Organisation': created.body.entreprise.id };
  const call = async (method, path, json, user = owner, expect = null) => {
    const res = await t.request(method, `/fin/entreprise${path}`, { user, headers, json });
    if (expect === null) assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res;
  };
  const body = async (...args) => (await call(...args)).body;
  const flour = (await body('POST', '/stock/articles', { name: 'Farine', unit: 'kg' })).article;
  const biscuit = (await body('POST', '/stock/articles', { name: 'Biscuit', unit: 'paquet' })).article;
  // 1 000 kg of flour at 100 DA/kg.
  const lot = (await body('POST', '/stock/mouvements', { itemId: flour.id, kind: 'in', quantity: 1000, totalCost: 10_000_000, lotRef: 'F-01', movedAt: day('2026-11-02') })).mouvement;
  const usine = (await body('POST', '/production/sites', { kind: 'site', name: 'Usine' })).site;
  const atelier = (await body('POST', '/production/sites', { kind: 'workshop', name: 'Atelier', parentId: usine.id })).site;
  const line = (await body('POST', '/production/sites', { kind: 'line', name: 'Ligne 1', parentId: atelier.id, capacityPerHour: 500, calendar: '1x8' })).site;
  // Standard: 0.2 kg at 90 DA — the real flour costs 100 DA (price effect), 210 kg used for 200 (quantity effect).
  const bom = (await body('POST', '/production/nomenclatures', { productId: biscuit.id, version: 'V1', lines: [{ componentId: flour.id, quantity: 0.2, standardCost: 9_000 }] })).nomenclature;
  await body('POST', `/production/nomenclatures/${bom.id}/valider`, {});
  const order = (await body('POST', '/production/ordres', { productId: biscuit.id, workshopId: line.id, targetQuantity: 1000, startAt: day('2026-11-10'), dueAt: day('2026-11-12'), plannedMachineHours: 2 })).ordre;
  await body('POST', `/production/ordres/${order.id}/lancer`, {});
  await body('POST', `/production/ordres/${order.id}/consommations`, { lotId: lot.id, quantity: 210, movedAt: day('2026-11-10') });
  await body('POST', `/production/ordres/${order.id}/clore`, { goodQuantity: 970, scrapQuantity: 30, actualMachineHours: 2.5, proof: 'BF-1', closedAt: day('2026-11-12') });
  // A second order still to run this month: 10 machine hours of projected load.
  await body('POST', '/production/ordres', { productId: biscuit.id, workshopId: line.id, targetQuantity: 100, startAt: day('2026-11-20'), dueAt: day('2026-11-25'), plannedMachineHours: 10 });
  return { owner, call, body, flour, biscuit, line, headers };
}

describe('capacity and maintenance (ECR-0114, ECR-0236, ECR-0240)', () => {
  test('available hours, planned and unplanned stops, utilisation, availability, OEE, load and the bottleneck', async () => {
    const { body, call, line } = await plant();
    assert.equal((await call('PUT', '/production/capacite', { siteId: line.id, month: M, availableHours: 160 })).status, 200);
    await body('POST', '/production/arrets', { siteId: line.id, occurredAt: day('2026-11-15'), hours: 4, kind: 'panne', partsCost: 5_000_000, labourCost: 2_000_000 });
    await body('POST', '/production/arrets', { siteId: line.id, occurredAt: day('2026-11-16'), hours: 8, kind: 'preventive' });
    const view = await body('GET', `/production/pilotage?mois=${M}`);
    const row = view.capacite.find((r) => r.siteId === line.id);
    assert.deepEqual(
      [row.heuresDisponibles, row.arretsPlanifies, row.arretsNonPlanifies, row.heuresUtilisees, row.chargeProjetee, row.capaciteLibre],
      [160, 8, 4, 2.5, 10, 135.5],
    );
    // 2.5 h used of 160 h; (152 − 4) / 152 available; 1 000 made of 80 000 possible.
    assert.equal(row.tauxUtilisation, 1.56);
    assert.equal(row.disponibilite, 97.37);
    assert.equal(row.utilisationCapacite, 1.25);
    // Performance 1 000 / (500 × 2.5) = 80 %, quality 970 / 1 000 = 97 %.
    assert.deepEqual([row.performance, row.qualite, row.efficaciteGlobale], [80, 97, 75.56]);
    assert.equal(row.tauxCharge, 8.45);
    assert.equal(row.goulot, true);
    assert.equal(row.heuresProposees, 8 * 22);
    assert.deepEqual([view.maintenance.total.heuresArret, view.maintenance.total.cout], [12, 7_000_000]);

    // « Tester équipe »: 2×8 instead of 1×8.
    const sim = await body('GET', `/production/simulations/capacite?mois=${M}&siteId=${line.id}&heures=320`);
    assert.equal(sim.actuel.heuresDisponibles, 160);
    assert.equal(sim.simule.heuresDisponibles, 320);
    assert.equal(sim.simule.tauxUtilisation, 0.78);

    const csv = await call('GET', `/production/capacite.csv?mois=${M}`);
    assert.match(csv.headers.get('content-type'), /text\/csv/);
    assert.match(csv.text, /Ligne 1;160;8;4;2\.5;10;135\.5/);
  });
});

describe('non-quality, variances (ECR-0116, ECR-0118)', () => {
  test('scrap valued from the orders, rework and claims, the budget passed; quantity and price effects', async () => {
    const { body } = await plant();
    await body('PUT', '/production/non-qualite', { month: M, reworkHours: 5, hourlyCost: 80_000, claimsCost: 100_000, qualityBudget: 500_000 });
    const view = await body('GET', `/production/pilotage?mois=${M}`);
    // 30 scrapped of 1 000 made, at 2 100 000 of materials: 63 000.
    assert.deepEqual([view.nonQualite.rebutValorise, view.nonQualite.retouches, view.nonQualite.reclamations, view.nonQualite.total], [63_000, 400_000, 100_000, 563_000]);
    assert.equal(view.nonQualite.depasseBudget, true);
    assert.equal(view.nonQualite.coutParProduitBon, Math.round(563_000 / 970));
    const sim = await body('GET', `/production/simulations/non-qualite?mois=${M}&reduction=50`);
    assert.equal(sim.economie, 231_500);

    // 210 kg used for a standard of 200 kg at 90 DA; bought at 100 DA.
    assert.deepEqual(view.ecarts.total, { effetQuantite: 90_000, effetPrix: 210_000, total: 300_000 });
    assert.equal(view.ecarts.parProduit[0].nom, 'Biscuit');
  });
});

describe('margin, energy, investments, consolidated (ECR-0119, ECR-0126, ECR-0240, ECR-0241)', () => {
  test('the margin on the real cost of the lots sold; energy per unit; a project’s return; the month in one view', async () => {
    const { body, call, biscuit, line, owner } = await plant();
    const client = (await body('POST', '/tiers', { kind: 'client', name: 'Superette El Baraka' })).tiers;
    await body('POST', '/documents', { docType: 'invoice', kind: 'sale', contactId: client.id, label: 'Vente biscuits', issuedAt: day('2026-11-20'), dueAt: day('2026-12-20'), currency: 'DZD', lines: [{ label: 'Biscuit', quantity: 500, unitPrice: 5_000, itemId: biscuit.id }] });
    await body('PUT', '/production/energie', { month: M, kwh: 5000, unitPrice: 1500 });
    const project = (await body('POST', '/production/projets', { name: 'Four basse consommation', kind: 'energie', siteId: line.id, budget: 10_000_000, annualGain: 4_000_000, horizonYears: 5 })).projet;
    assert.deepEqual([project.rendement, project.retourAnnees, project.reste], [100, 2.5, 10_000_000]);

    const view = await body('GET', `/production/pilotage?mois=${M}`);
    const sold = view.marge.produits.find((p) => p.produit === 'Biscuit');
    // 500 packets of a lot that cost 2 100 000 for 970.
    const cost = Math.round((2_100_000 / 970) * 500);
    assert.deepEqual([sold.quantite, sold.ventesNettes, sold.coutDesVentes, sold.marge, sold.provisoire], [500, 2_500_000, cost, 2_500_000 - cost, false]);
    assert.equal(view.energie.total.coutParUnite, Math.round((7_500_000 / 970) * 100) / 100);
    assert.equal(view.consolide.margeIndustrielle, 2_500_000 - cost);
    assert.equal(view.consolide.coutDesVentes, cost);
    assert.equal(view.consolide.tauxRebut, null);
    assert.ok(view.consolide.rotationStock > 0);
    assert.equal(view.consolide.tresorerieNette, null);

    const price = await body('GET', `/production/simulations/prix?mois=${M}&variation=10`);
    assert.equal(price.simule.produits[0].ventesNettes, 2_750_000);
    const energy = await body('GET', `/production/simulations/energie?mois=${M}&economie=10&capex=3000000`);
    assert.deepEqual([energy.kwhAnnuel, energy.kwhEvites, energy.gainAnnuel, energy.retourAnnees], [60_000, 6_000, 9_000_000, 0.33]);

    // The storekeeper: hours and quantities, never an amount.
    const keeper = await t.adult();
    const invited = await body('POST', '/membres', { email: keeper.email, role: 'storekeeper' });
    await t.request('POST', `/fin/entreprise/invitations/${invited.membre.id}/accepter`, { user: keeper });
    const theirs = await body('GET', `/production/pilotage?mois=${M}`, undefined, keeper);
    assert.equal(theirs.marge, undefined);
    assert.equal(theirs.maintenance.total.cout, undefined);
    assert.ok(Array.isArray(theirs.capacite));
    const refused = await call('GET', `/production/simulations/prix?mois=${M}&variation=10`, undefined, keeper, 403);
    assert.equal(refused.status, 403);
    assert.equal(owner.id !== keeper.id, true);
  });
});
