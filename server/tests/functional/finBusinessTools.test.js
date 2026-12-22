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
