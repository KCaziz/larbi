import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// P13-05, lot F (2026-11-24): simulators (client's cases), search, copilot.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Cabinet Ait', currency: 'DZD', publicKey: 'PUB-01' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  return (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
}

describe('lot F', () => {
  test('the simulators: the client’s cases, and the 180 rows of the workbook each placed', async () => {
    const call = await setUp();
    const loan = await call('POST', '/simulateurs/loan', { inputs: { principal: 100_000_000, annualRate: 0.06, months: 60 } });
    assert.equal(loan.body.outputs.find((o) => o.key === 'monthlyPayment').value, 1_933_280);
    // ECR-0030 / 0031 / 0125: an equipment of 10 000 000 DA, 2 000 000 own contribution, 1 000 000 subsidy, the rest at 6 % over 60 months
    // (7 000 000 → 135 329,61 per month, interest 1 119 776,64), bringing 3 000 000 a year.
    const equipment = await call('POST', '/simulateurs/equipmentFunding', { inputs: { price: 1_000_000_000, downPayment: 200_000_000, subsidy: 100_000_000, annualRate: 0.06, months: 60, annualGain: 300_000_000 } });
    const eq = (key) => equipment.body.outputs.find((o) => o.key === key).value;
    assert.equal(eq('financed'), 700_000_000);
    assert.equal(eq('monthlyPayment'), 13_532_961);
    assert.equal(eq('creditCost'), 111_977_664);
    assert.equal(eq('netCost'), 1_011_977_664);
    assert.equal(Math.round(eq('paybackMonths') * 100) / 100, 40.48);
    // Contribution and subsidy above the price: nothing to finance — not computable, never a negative credit.
    const over = await call('POST', '/simulateurs/equipmentFunding', { inputs: { price: 100, downPayment: 80, subsidy: 50, annualRate: 0.06, months: 12, annualGain: 10 } });
    assert.equal(over.body.outputs.find((o) => o.key === 'financed').value, null);
    const factoring = await call('POST', '/simulateurs/invoiceFinancing', { inputs: { eligible: 800_000_000, advanceRate: 0.8, feeRate: 0.01 } });
    assert.equal(factoring.body.outputs.find((o) => o.key === 'net').value, 632_000_000);
    const tax = await call('POST', '/simulateurs/regulatoryProvision', { inputs: { base: 1000 } });
    assert.equal(tax.body.regleNonPubliee !== undefined, true);
    const catalogue = (await call('GET', '/simulateurs')).body.catalogue;
    assert.ok(catalogue.length >= 178);
    assert.ok(catalogue.every((row) => row.code || row.reason));
  });

  test('search and copilot read the organisation’s own data', async () => {
    const call = await setUp();
    const client = (await call('POST', '/tiers', { kind: 'client', name: 'Société Atlas' })).body.tiers;
    await call('POST', '/documents', { kind: 'sale', label: 'Mission', contactId: client.id, issuedAt: '2026-11-01T00:00:00.000Z', amountExcl: 8_500_000, currency: 'DZD' });
    const found = (await call('GET', '/recherche?q=atlas')).body.resultats;
    assert.ok(found.some((r) => r.type === 'contact' && r.title === 'Société Atlas'));
    assert.ok((await call('GET', '/recherche?q=FAC-')).body.resultats.some((r) => r.type === 'document'));

    const answer = (await call('POST', '/copilote', { question: 'Combien me doit la société Atlas ?' })).body;
    assert.equal(answer.intent, 'clientBalance');
    assert.equal(answer.values.amount, 8_500_000);
    assert.equal((await call('POST', '/copilote', { question: 'Quel temps fera-t-il ?' })).body.intent, null, 'unknown: the menu, never an invented answer');
  });
});

describe('R60-14 — ECR-0031, several offers of equipment side by side', () => {
  test('the catalogue offers three options of the equipment simulator; each option is run by the same simulator, so the screen compares real results', async () => {
    const call = await setUp();
    const catalogue = (await call('GET', '/simulateurs')).body;
    const entry = catalogue.comparateurs.find((c) => c.code === 'equipmentOffers');
    assert.deepEqual([entry.simulator, entry.options], ['equipmentFunding', 3]);
    const run = async (inputs) => (await call('POST', '/simulateurs/equipmentFunding', { inputs })).body.outputs;
    const net = (outputs) => outputs.find((o) => o.key === 'netCost').value;
    const cash = await run({ price: 1_000_000_000, downPayment: 1_000_000_000, subsidy: 0, annualRate: 0.06, months: 60, annualGain: 300_000_000 });
    const credit = await run({ price: 1_000_000_000, downPayment: 200_000_000, subsidy: 0, annualRate: 0.06, months: 60, annualGain: 300_000_000 });
    const grant = await run({ price: 1_000_000_000, downPayment: 200_000_000, subsidy: 100_000_000, annualRate: 0.06, months: 60, annualGain: 300_000_000 });
    assert.equal(net(cash), 1_000_000_000, 'paid cash: no interest');
    assert.ok(net(credit) > net(cash), 'a credit costs interest');
    assert.ok(net(grant) < net(credit), 'a subsidy lowers the net cost');
  });
});

describe('R60-17 — the search finds the documents of the vault', () => {
  test('an active, non confidential document is found by its title; a revoked one is not', async () => {
    const call = await setUp();
    const doc = (await call('POST', '/coffre', { type: 'juridique', titre: 'Statuts de la société Zéphyr' })).body.document;
    const found = (await call('GET', '/recherche?q=Zéphyr')).body.resultats;
    assert.ok(found.some((r) => r.type === 'vaultDoc' && r.id === doc.id), 'found by its title');
    await call('POST', `/coffre/${doc.id}/revoquer`, { motif: 'Remplacés par de nouveaux statuts' });
    assert.ok(!(await call('GET', '/recherche?q=Zéphyr')).body.resultats.some((r) => r.type === 'vaultDoc'), 'a revoked document is not offered');
  });
});

describe('REC — contrat générique de recherche : module, période, pages', () => {
  test('le module restreint les types, la période filtre sur la dernière mise à jour, les pages découpent un total stable', async () => {
    const call = await setUp();
    for (const name of ['Atlas A', 'Atlas B', 'Atlas C']) await call('POST', '/tiers', { kind: 'client', name });
    const all = (await call('GET', '/recherche?q=atlas')).body;
    assert.equal(all.total, 3);
    assert.equal(all.page, 1);
    assert.ok(all.resultats[0].misAJourLe, 'the last update is returned');
    const first = (await call('GET', '/recherche?q=atlas&taille=2&page=1')).body;
    const second = (await call('GET', '/recherche?q=atlas&taille=2&page=2')).body;
    assert.deepEqual([first.resultats.length, second.resultats.length, first.total], [2, 1, 3]);
    assert.equal(new Set([...first.resultats, ...second.resultats].map((r) => r.id)).size, 3, 'no result twice, none lost');
    assert.equal((await call('GET', '/recherche?q=atlas&module=tiers')).body.total, 3);
    assert.equal((await call('GET', '/recherche?q=atlas&module=stock')).body.total, 0);
    assert.equal((await call('GET', '/recherche?q=atlas&periode=2001-01')).body.total, 0, 'another period: nothing');
    const month = new Date().toISOString().slice(0, 7);
    assert.equal((await call('GET', `/recherche?q=atlas&periode=${month}`)).body.total, 3);
    // « statut »: only the objects that carry that status; a contact has none.
    assert.equal((await call('GET', '/recherche?q=atlas&statut=brouillon')).body.total, 0);
    assert.equal((await call('GET', '/recherche?q=atlas&module=inconnu')).status, 400);
    assert.equal((await call('GET', '/recherche?q=atlas&taille=500')).status, 400);
  });
});

// R60-58 (REC « filtres statut, période ou montant », « tri », « pagination »): the amount, the order and the status of each result.
describe('REC — montant, tri et statut des résultats', () => {
  test('le montant garde les pièces de la devise dans la fourchette, le tri suit le choix, le statut est rendu', async () => {
    const call = await setUp();
    const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    const sale = (label, amount, currency = 'DZD', extra = {}) => call('POST', '/documents', { kind: 'sale', label, issuedAt: day(-3), amountExcl: amount, taxAmount: 0, currency, ...extra });
    for (const [label, amount] of [['Mission Orion 1', 100_000], ['Mission Orion 2', 500_000], ['Mission Orion 3', 2_000_000]]) assert.ok((await sale(label, amount)).status < 400);
    await call('POST', '/tiers', { kind: 'client', name: 'Orion SARL' });
    const all = (await call('GET', '/recherche?q=orion')).body;
    assert.equal(all.total, 4);
    assert.equal(all.pages, 1);
    const doc = all.resultats.find((r) => r.type === 'document');
    assert.equal(doc.devise, 'DZD');
    assert.equal(doc.statut, 'issued', 'the status the filter reads is returned');
    assert.equal(all.resultats.find((r) => r.type === 'contact').statut, null, 'a contact carries no status');
    // A range: only the documents with an amount in it; the contact has no amount and is not « 0 ».
    const mid = (await call('GET', '/recherche?q=orion&montantMin=200000&montantMax=1000000')).body;
    assert.deepEqual(mid.resultats.map((r) => r.montant), [500_000]);
    assert.equal((await call('GET', '/recherche?q=orion&montantMin=0')).body.total, 3, 'an amount filter keeps only what carries an amount');
    // The largest first, then the rest; the contact without an amount comes last.
    const big = (await call('GET', '/recherche?q=orion&tri=montant')).body.resultats;
    assert.deepEqual(big.map((r) => r.montant ?? null), [2_000_000, 500_000, 100_000, null]);
    assert.equal((await call('GET', '/recherche?q=orion&tri=recent')).body.tri, 'recent');
    // Inverted range: refused with its reason; an unknown order: refused.
    const inverted = await call('GET', '/recherche?q=orion&montantMin=5&montantMax=1');
    assert.equal(inverted.status, 422);
    assert.equal(inverted.body.error.details.reason, 'amountRangeInverted');
    assert.equal((await call('GET', '/recherche?q=orion&tri=hasard')).status, 400);
    // Pages: the count of pages follows the size.
    const paged = (await call('GET', '/recherche?q=orion&taille=3&page=2')).body;
    assert.deepEqual([paged.pages, paged.resultats.length], [2, 1]);
  });
});

// R60-58 (REC-010, 138 « lots, ruptures, réceptions »; REC-009, 212 « jalons »): the lots and what is left, the milestones.
describe('REC — lots, ruptures et jalons', () => {
  async function org(publicKey) {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Nour', currency: 'DZD', publicKey } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    return (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
  }
  test('un article dont les lots sont épuisés est « en rupture », un lot se trouve par sa référence ; un jalon par son libellé', async () => {
    const call = await org('PUB-07');
    const now = new Date().toISOString();
    const used = (await call('POST', '/stock/articles', { name: 'Semoule fine', unit: 'kg' })).body.article;
    const kept = (await call('POST', '/stock/articles', { name: 'Semoule grosse', unit: 'kg' })).body.article;
    await call('POST', '/stock/articles', { name: 'Semoule extra', unit: 'kg' });
    const lot = (await call('POST', '/stock/mouvements', { itemId: used.id, kind: 'in', quantity: 10, movedAt: now, totalCost: 100_000, lotRef: 'LOT-SEM-1' })).body.mouvement;
    assert.ok((await call('POST', '/stock/mouvements', { itemId: used.id, kind: 'out', lotId: lot.id, quantity: 10, movedAt: now })).status < 400);
    await call('POST', '/stock/mouvements', { itemId: kept.id, kind: 'in', quantity: 5, movedAt: now, totalCost: 50_000 });
    const items = (await call('GET', '/recherche?q=semoule&type=item')).body.resultats;
    const status = Object.fromEntries(items.map((r) => [r.title, r.statut]));
    assert.deepEqual(status, { 'Semoule fine': 'rupture', 'Semoule grosse': 'disponible', 'Semoule extra': null }, 'never received: no stock status');
    assert.equal((await call('GET', '/recherche?q=semoule&statut=rupture')).body.total, 1, 'only the item out of stock');
    const lots = (await call('GET', '/recherche?q=LOT-SEM&module=stock')).body.resultats;
    assert.deepEqual(lots.map((r) => [r.type, r.statut]), [['stockLot', 'epuise']]);

    const startup = await org('PUB-03');
    assert.ok((await startup('POST', '/validation/jalons', { label: 'Premier pilote signé' })).status < 400);
    const found = (await startup('GET', '/recherche?q=pilote&module=validation')).body.resultats;
    assert.deepEqual(found.map((r) => [r.type, r.statut]), [['startupMilestone', 'a_venir']]);
  });
});

describe('REC — objets de projet dans la recherche', () => {
  test('lots et tâches d’un projet accessible sont trouvés, avec le projet comme contexte, et filtrables par module', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Société Orion', currency: 'DZD', publicKey: 'PUB-06' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
    const project = (await call('POST', '/projets', { name: 'Entrepôt Nord', nature: 'construction', budget: 400_000_000, currency: 'DZD', fundsConfirmed: 100_000_000 })).body.projet;
    const lot = await t.prisma.finProjectWorkPackage.create({ data: { projectId: project.id, title: 'Fondations Zéphyr' } });
    await t.prisma.finProjectTask.create({ data: { projectId: project.id, workPackageId: lot.id, title: 'Coulage Zéphyr' } });
    const found = (await call('GET', '/recherche?q=Zéphyr')).body.resultats;
    assert.ok(found.some((r) => r.type === 'projectLot' && r.id === lot.id), 'the work package is found');
    assert.ok(found.some((r) => r.type === 'projectTask'), 'the task is found');
    assert.equal((await call('GET', '/recherche?q=Zéphyr&module=projects')).body.total, 2);
    assert.equal((await call('GET', '/recherche?q=Zéphyr&module=tiers')).body.total, 0);
  });
});

// MES-0605 (R60-59): the route takes the person's limits and answers the compatibility of each offer.
describe('MES-0605 — comparateur d’offres et limites', () => {
  test('les limites sont acceptées et chaque offre est contrôlée ; une limite inconnue est refusée', async () => {
    const call = await setUp();
    const body = (constraints) => ({ kind: 'software', currency: 'DZD', horizonMonths: 12, constraints, offers: [{ label: 'A', monthlyCost: 500_000, commitmentMonths: 12, source: 'Grille', sourceDate: '2026-12-01' }, { label: 'B', monthlyCost: 2_000_000, commitmentMonths: 24, source: 'Grille', sourceDate: '2026-12-01' }] });
    const r = await call('POST', '/comparateurs/offres', body({ maxPerMonth: 1_000_000, maxCommitmentMonths: 12 }));
    assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200));
    assert.deepEqual(r.body.offres.map((o) => o.compatibilite.etat), ['compatible', 'incompatible']);
    assert.deepEqual(r.body.compatibles, [0]);
    assert.equal((await call('POST', '/comparateurs/offres', body({ maxDebt: 1 }))).status, 400);
  });
});

describe('TST-00114, TST-00128 — financing a tool, justifying a machine', () => {
  test('a micro-enterprise examines the financing of a tool', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Boulangerie', currency: 'DZD', publicKey: 'PUB-05' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
    const catalogue = (await call('GET', '/simulateurs')).body;
    assert.ok(catalogue.comparateurs.some((c) => c.code === 'equipmentOffers'), 'the micro-enterprise has the equipment comparator');
    // A kneader of 600 000 DA: 100 000 own funds, a 2-year credit at 8 %, it saves 25 000 DA a month.
    const res = await call('POST', '/simulateurs/equipmentFunding', { inputs: { price: 60_000_000, downPayment: 10_000_000, subsidy: 0, annualRate: 0.08, months: 24, annualGain: 30_000_000 } });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 200));
    const v = Object.fromEntries(res.body.outputs.map((o) => [o.key, o.value]));
    assert.equal(v.financed, 50_000_000);
    assert.ok(Math.abs(v.monthlyPayment - 2_261_365) < 2, `monthly ${v.monthlyPayment}`);
    assert.ok(v.paybackMonths > 24 && v.paybackMonths < 26);
  });

  test('a PMI justifies a machine by its recurring stoppages', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Usine', currency: 'DZD', publicKey: 'PUB-07' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
    // 4 stoppages a month, 6 h each, 20 000 DA of margin an hour, 30 000 DA of repair: 600 000 DA a month.
    // The new machine (12 000 000 DA) removes 80 %: 480 000 a month → 25 months; justified within 36, not within 24.
    const run = async (months) => Object.fromEntries((await call('POST', '/simulateurs/machineDowntime', { inputs: { stopsPerMonth: 4, hoursPerStop: 6, marginPerHour: 2_000_000, repairPerStop: 3_000_000, price: 1_200_000_000, reduction: 0.8, months } })).body.outputs.map((o) => [o.key, o.value]));
    const in36 = await run(36);
    assert.equal(in36.downtimeCost, 720_000_000);
    assert.equal(in36.annualGain, 576_000_000);
    assert.equal(in36.paybackMonths, 25);
    assert.equal(in36.justified, 1);
    assert.equal((await run(24)).justified, 0);
    const none = Object.fromEntries((await call('POST', '/simulateurs/machineDowntime', { inputs: { stopsPerMonth: 0, hoursPerStop: 6, marginPerHour: 2_000_000, repairPerStop: 0, price: 1_200_000_000, reduction: 0.8, months: 36 } })).body.outputs.map((o) => [o.key, o.value]));
    assert.equal(none.paybackMonths, null, 'no stoppage, no payback: never invented');
  });
});
