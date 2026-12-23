import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// Lot P (2026-12-06, public_cible 07_PMI): sites > ateliers > lignes (ECR-0110), versioned bills of
// materials (ECR-0111/0235), manufacturing orders (ECR-0112/0234), consumptions (ECR-0113) and quality
// (ECR-0115/0239) — through the API, with the rights of 22_AUTORISATIONS.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const day = (iso) => `${iso}T08:00:00.000Z`;

async function setUp(publicKey = 'PUB-07') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Biscuiterie Rouiba', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  return { owner, call };
}

async function plant(call) {
  const item = async (name, unit) => (await call('POST', '/stock/articles', { name, unit })).body.article;
  const flour = await item('Farine', 'kg');
  const sugar = await item('Sucre', 'kg');
  const biscuit = await item('Biscuit', 'paquet');
  // 1 000 kg of flour at 100 DA/kg, 200 kg of sugar at 150 DA/kg (minor units).
  const flourLot = (await call('POST', '/stock/mouvements', { itemId: flour.id, kind: 'in', quantity: 1000, totalCost: 10_000_000, lotRef: 'F-01', movedAt: day('2026-11-02') })).body.mouvement;
  const sugarLot = (await call('POST', '/stock/mouvements', { itemId: sugar.id, kind: 'in', quantity: 200, totalCost: 3_000_000, lotRef: 'S-01', movedAt: day('2026-11-02') })).body.mouvement;
  const site = (await call('POST', '/production/sites', { kind: 'site', name: 'Usine Rouiba' })).body.site;
  const workshop = (await call('POST', '/production/sites', { kind: 'workshop', name: 'Atelier cuisson', parentId: site.id, manager: 'K. Meziane', costCenter: 'CC-CUISSON' })).body.site;
  const line = (await call('POST', '/production/sites', { kind: 'line', name: 'Ligne 1', parentId: workshop.id, capacityPerHour: 500, calendar: '2x8' })).body.site;
  return { flour, sugar, biscuit, flourLot, sugarLot, site, workshop, line };
}

describe('sites, ateliers, lignes (ECR-0110)', () => {
  test('the tree is site > atelier > ligne; a line has its capacity; a name is used once per level', async () => {
    const { call } = await setUp();
    const { workshop, site } = await plant(call);
    const orphan = await call('POST', '/production/sites', { kind: 'workshop', name: 'Atelier seul' });
    assert.equal(orphan.status, 422);
    assert.equal(orphan.body.error.details.reason, 'siteParentRequired');
    const wrongParent = await call('POST', '/production/sites', { kind: 'line', name: 'Ligne X', parentId: site.id, capacityPerHour: 10 });
    assert.equal(wrongParent.body.error.details.reason, 'siteParentKind');
    const noCapacity = await call('POST', '/production/sites', { kind: 'line', name: 'Ligne 2', parentId: workshop.id });
    assert.equal(noCapacity.body.error.details.reason, 'capacityRequired');
    const twice = await call('POST', '/production/sites', { kind: 'line', name: 'Ligne 1', parentId: workshop.id, capacityPerHour: 100 });
    assert.equal(twice.status, 409);
    assert.equal(twice.body.error.details.reason, 'duplicateSite');
    const unknownCalendar = await call('POST', '/production/sites', { kind: 'line', name: 'Ligne 3', parentId: workshop.id, capacityPerHour: 100, calendar: '4x6' });
    assert.equal(unknownCalendar.status, 400);
    const view = (await call('GET', '/production')).body;
    assert.deepEqual(view.sites.map((s) => s.kind), ['site', 'workshop', 'line']);
    assert.equal(view.sites[1].responsable, 'K. Meziane');
    assert.equal(view.sites[1].centreCout, 'CC-CUISSON');
  });

  test('the module is the PMI’s: another public is refused', async () => {
    const { call } = await setUp('PUB-05');
    const res = await call('GET', '/production');
    assert.equal(res.status, 403);
    assert.equal(res.body.error.details.reason, 'moduleNotForPublic');
  });
});

describe('nomenclatures (ECR-0111, ECR-0235)', () => {
  test('a version, its standard cost with losses, validated; the next one compared to it', async () => {
    const { call } = await setUp();
    const { flour, sugar, biscuit } = await plant(call);
    const v1 = await call('POST', '/production/nomenclatures', { productId: biscuit.id, version: 'V1', lossRate: 5, lines: [{ componentId: flour.id, quantity: 0.2, standardCost: 10_000 }, { componentId: sugar.id, quantity: 0.05, standardCost: 15_000 }] });
    assert.equal(v1.status, 201, JSON.stringify(v1.body));
    assert.equal(v1.body.nomenclature.status, 'draft');
    assert.equal((await call('POST', '/production/nomenclatures', { productId: biscuit.id, version: 'V1', lines: [{ componentId: flour.id, quantity: 1 }] })).status, 409);
    assert.equal((await call('POST', '/production/nomenclatures', { productId: biscuit.id, version: 'V9', lines: [{ componentId: biscuit.id, quantity: 1 }] })).body.error.details.reason, 'componentIsProduct');
    assert.equal((await call('POST', `/production/nomenclatures/${v1.body.nomenclature.id}/valider`)).status, 200);
    await call('POST', '/production/nomenclatures', { productId: biscuit.id, version: 'V2', lossRate: 5, lines: [{ componentId: flour.id, quantity: 0.18, standardCost: 10_000 }, { componentId: sugar.id, quantity: 0.05, standardCost: 15_000 }] });
    const [first, second] = (await call('GET', '/production')).body.nomenclatures;
    // 0.2 × 100 DA + 0.05 × 150 DA = 27,50 DA, + 5 % of losses.
    assert.deepEqual(first.coutStandard, { matiere: 2750, pertes: 138, total: 2888, manquants: [] });
    assert.equal(first.statut, 'active');
    assert.equal(second.statut, 'draft');
    assert.equal(second.comparaison.versionPrecedente, 'V1');
    assert.deepEqual(second.comparaison.modifies.map((m) => [m.composant, m.quantiteAvant, m.quantiteApres]), [['Farine', 0.2, 0.18]]);
    assert.equal(second.comparaison.ecartCout, second.coutStandard.total - first.coutStandard.total);
  });
});

describe('ordres de fabrication, consommations, qualité (ECR-0112, ECR-0113, ECR-0115, ECR-0234)', () => {
  test('planned, launched, consumed by lot, checked, closed with its proof: the product enters the stock at its material cost', async () => {
    const { call } = await setUp();
    const { flour, sugar, biscuit, flourLot, sugarLot, line } = await plant(call);
    const bom = (await call('POST', '/production/nomenclatures', { productId: biscuit.id, version: 'V1', lossRate: 5, lines: [{ componentId: flour.id, quantity: 0.2, standardCost: 10_000 }, { componentId: sugar.id, quantity: 0.05, standardCost: 15_000 }] })).body.nomenclature;
    await call('POST', `/production/nomenclatures/${bom.id}/valider`);

    const backwards = await call('POST', '/production/ordres', { productId: biscuit.id, workshopId: line.id, targetQuantity: 1000, startAt: day('2026-11-10'), dueAt: day('2026-11-09') });
    assert.equal(backwards.body.error.details.reason, 'dueBeforeStart');
    const first = await call('POST', '/production/ordres', { productId: biscuit.id, workshopId: line.id, targetQuantity: 1000, startAt: day('2026-11-10'), dueAt: day('2026-11-12'), plannedMachineHours: 2 });
    assert.equal(first.status, 201, JSON.stringify(first.body));
    const order = first.body.ordre;
    assert.match(order.numero, /^OF-2026-0001$/);
    assert.equal(order.nomenclature.version, 'V1');
    // 0.2 kg × 1 000 × 1.05 = 210 kg of flour reserved.
    assert.deepEqual(order.matieres.map((m) => [m.composant, m.prevu, m.manque]), [['Farine', 210, 0], ['Sucre', 52.5, 0]]);

    // A second order needs 1 050 kg: the first one already reserves 210 of the 1 000 — the shortage is said.
    const second = (await call('POST', '/production/ordres', { productId: biscuit.id, workshopId: line.id, targetQuantity: 5000, startAt: day('2026-11-11'), dueAt: day('2026-11-20') })).body.ordre;
    const flourRow = second.matieres.find((m) => m.composant === 'Farine');
    assert.deepEqual([flourRow.besoinRestant, flourRow.disponible, flourRow.manque], [1050, 790, 260]);

    const tooEarly = await call('POST', `/production/ordres/${order.id}/consommations`, { lotId: flourLot.id, quantity: 10, movedAt: day('2026-11-10') });
    assert.equal(tooEarly.status, 409);
    assert.equal(tooEarly.body.error.details.reason, 'workOrderNotRunning');
    assert.equal((await call('POST', `/production/ordres/${order.id}/lancer`)).status, 200);

    const consume = (lot, quantity, extra = {}) => call('POST', `/production/ordres/${order.id}/consommations`, { lotId: lot.id, quantity, movedAt: day('2026-11-10'), ...extra });
    assert.equal((await consume(flourLot, 220)).status, 201);
    assert.equal((await consume(sugarLot, 50)).status, 201);
    assert.equal((await consume(flourLot, 10, { retour: true })).status, 201);
    assert.equal((await consume(flourLot, 300, { retour: true })).body.error.details.reason, 'returnExceedsDrawn');
    assert.equal((await consume(flourLot, 5000)).body.error.details.reason, 'lotShortage');

    const noCause = await call('POST', `/production/ordres/${order.id}/controles`, { checkedAt: day('2026-11-11'), processed: 1000, scrap: 30, rework: 20 });
    assert.equal(noCause.body.error.details.reason, 'causeRequired');
    const tooMany = await call('POST', `/production/ordres/${order.id}/controles`, { checkedAt: day('2026-11-11'), processed: 100, scrap: 90, rework: 20, cause: 'machine' });
    assert.equal(tooMany.body.error.details.reason, 'scrapExceedsProcessed');
    assert.equal((await call('POST', `/production/ordres/${order.id}/controles`, { checkedAt: day('2026-11-11'), processed: 1000, scrap: 30, rework: 20, cause: 'machine' })).status, 201);
    // R60-58 (REC-011 « lignes », « incidents »): the check is found by its cause, as an incident of its order; the workshop by its cost centre.
    const incidents = (await call('GET', '/recherche?q=machine&module=production')).body.resultats.filter((r) => r.type === 'qualityCheck');
    assert.deepEqual(incidents.map((r) => [r.title, r.statut]), [['OF-2026-0001', 'incident']]);
    const sites = (await call('GET', '/recherche?q=CC-CUISSON')).body.resultats.filter((r) => r.type === 'productionSite');
    assert.deepEqual(sites.map((r) => [r.title, r.statut]), [['Atelier cuisson', 'actif']]);

    const noProof = await call('POST', `/production/ordres/${order.id}/clore`, { goodQuantity: 970, scrapQuantity: 30 });
    assert.equal(noProof.status, 422);
    const closed = await call('POST', `/production/ordres/${order.id}/clore`, { goodQuantity: 970, scrapQuantity: 30, actualMachineHours: 2.5, proof: 'Bon de fin BF-0001', closedAt: day('2026-11-12') });
    assert.equal(closed.status, 200, JSON.stringify(closed.body));

    const view = (await call('GET', '/production')).body;
    const done = view.ordres.find((o) => o.id === order.id);
    assert.equal(done.statut, 'done');
    // 210 kg × 100 DA + 50 kg × 150 DA = 28 500 DA of materials, for 970 good packets.
    assert.equal(done.coutMatiere, 2_850_000);
    assert.equal(done.coutMatiereUnitaire, Math.round(2_850_000 / 970));
    // Real − standard for the volume made (1 000 = 970 good + 30 scrap): flour on the standard, sugar under.
    assert.deepEqual(done.matieres.map((m) => [m.composant, m.consomme, m.standardVolumeReel, m.ecart]), [['Farine', 210, 210, 0], ['Sucre', 50, 52.5, -2.5]]);
    assert.deepEqual([done.qualite.traites, done.qualite.rebuts, done.qualite.retouches, done.qualite.tauxRebut], [1000, 30, 20, 3]);
    assert.deepEqual(view.qualite.parCause.map((c) => c.cause), ['machine']);
    assert.equal(done.lotProduit.quantite, 970);
    assert.equal(done.lotProduit.coutTotal, 2_850_000);

    const stock = (await call('GET', '/stock')).body.articles;
    assert.equal(stock.find((a) => a.name === 'Biscuit').quantite, 970);
    assert.equal(stock.find((a) => a.name === 'Farine').quantite, 790);

    // The second order, never launched, is cancelled; a closed one is not.
    assert.equal((await call('POST', `/production/ordres/${second.id}/annuler`)).status, 200);
    assert.equal((await call('POST', `/production/ordres/${order.id}/annuler`)).status, 409);
  });

  test('the storekeeper records production and sees quantities, never costs', async () => {
    const { call } = await setUp();
    const { flour, biscuit } = await plant(call);
    const keeper = await t.adult();
    const invited = await call('POST', '/membres', { email: keeper.email, role: 'storekeeper' });
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: keeper });
    const made = await call('POST', '/production/nomenclatures', { productId: biscuit.id, version: 'V1', lines: [{ componentId: flour.id, quantity: 0.2, standardCost: 10_000 }] }, keeper);
    assert.equal(made.status, 201);
    const view = (await call('GET', '/production', undefined, keeper)).body;
    assert.equal(view.nomenclatures[0].coutStandard, undefined);
    assert.equal(view.nomenclatures[0].lignes[0].coutStandard, undefined);
  });
});
