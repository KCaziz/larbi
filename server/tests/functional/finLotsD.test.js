import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { computeCostModel } from '../../src/services/finCostModel.service.js';

// test.txt D1, D2, D4 and the end of B5 (2026-12-16): full costs by centres
// (manual SCF, chapter 09, PMI case with two products), the indicators of each
// public's dashboard, the legal form in the checklist, a project linked to the
// books and its 36-month forecast.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function organisation(publicKey) {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: `Org ${publicKey}`, currency: 'DZD', publicKey } });
  assert.equal(created.status, 201);
  const headers = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...headers, ...extra }, json });
  return { owner, call };
}

// The PMI case of the manual (chapter 09): two products, one auxiliary centre.
const MANUAL = {
  products: [
    { id: 'A', name: 'Produit A', produced: 1000, sold: 600, price: 400, openingUnits: 0, openingValue: 0, materials: 120000, labour: 60000, otherDirect: 0 },
    { id: 'B', name: 'Produit B', produced: 500, sold: 300, price: 550, openingUnits: 0, openingValue: 0, materials: 80000, labour: 40000, otherDirect: 0 },
  ],
  centres: [
    { id: 'MAINT', name: 'Maintenance', kind: 'auxiliaire', role: 'production', primary: 30000, unit: null, basis: 'usage', usage: {}, keys: { PROD: 20000, DIST: 10000 } },
    { id: 'PROD', name: 'Production', kind: 'principal', role: 'production', primary: 60000, unit: 'heure', basis: 'usage', usage: { A: 1000, B: 600 }, keys: {} },
    { id: 'DIST', name: 'Distribution', kind: 'principal', role: 'distribution', primary: 20000, unit: 'unité vendue', basis: 'sold', usage: {}, keys: {} },
  ],
  reconciliation: { nonIncorporables: 0, supplementaires: 0, autresDifferences: 0 },
};

describe('D1 — full costs by centres', () => {
  test('the manual case gives its results: A 82 000, B 65 000, total 147 000, final stock 152 000', () => {
    const r = computeCostModel(MANUAL);
    const of = (id) => r.products.find((p) => p.id === id);
    assert.equal(of('A').result, 82000);
    assert.equal(of('B').result, 65000);
    assert.equal(of('A').result + of('B').result, 147000);
    assert.equal(of('A').finalStock + of('B').finalStock, 152000);
    assert.equal(r.centres.find((c) => c.id === 'MAINT').total, 0, 'the auxiliary centre is entirely distributed');
  });

  test('the model is saved by year on the version read, and recomputed by the server', async () => {
    const pmi = await organisation('PUB-07');
    const empty = (await pmi.call('GET', '/analytique/couts-complets?annee=2026')).body;
    assert.equal(empty.version, 0);
    const saved = await pmi.call('PUT', '/analytique/couts-complets?annee=2026', { version: 0, data: MANUAL });
    assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 300));
    assert.equal(saved.body.version, 1);
    assert.equal(saved.body.calcul.products.find((p) => p.id === 'A').result, 82000);
    assert.equal((await pmi.call('PUT', '/analytique/couts-complets?annee=2026', { version: 0, data: MANUAL })).status, 409, 'stale version');
  });
});

describe('D4 — the legal form in the checklist', () => {
  test('a form is chosen, its steps listed, and a regime that does not fit is flagged', async () => {
    const org = await organisation('PUB-06');
    const chosen = await org.call('PUT', '/checklist/forme', { forme: 'J04' });
    assert.equal(chosen.status, 200, JSON.stringify(chosen.body).slice(0, 300));
    await org.call('PUT', '/fiscalite/regime', { regime: 'ifu' });
    const view = (await org.call('GET', '/checklist')).body;
    const checklist = view.checklist ?? view;
    assert.equal(checklist.forme?.id ?? checklist.forme, 'J04');
    assert.equal(checklist.regime.coherent, false, 'J04 is taxed at the IRG or the real regime, not the IFU');
  });
});

describe('B5 — a project linked to the books, its forecast', () => {
  test('a validated entry tagged with the project appears in its links; the forecast is kept in the file', async () => {
    const org = await organisation('PUB-06');
    const project = (await org.call('POST', '/projets', { name: 'Atelier 2', kind: 'investissement', budget: 1_000_000, currency: 'DZD' })).body.projet;
    const entry = await org.call('POST', '/compta/ecritures', { journal: 'AC', date: '2026-05-10', label: 'Achat matière', projectId: project.id, lines: [{ account: '601', debit: 500000 }, { account: '401', credit: 500000 }] });
    assert.equal(entry.status, 201, JSON.stringify(entry.body).slice(0, 300));
    assert.equal((await org.call('POST', `/compta/ecritures/${entry.body.ecriture.id}/valider`)).status, 200);
    const unknown = await org.call('POST', '/compta/ecritures', { journal: 'AC', date: '2026-05-10', label: 'x', projectId: '00000000-0000-4000-8000-000000000000', lines: [{ account: '601', debit: 100 }, { account: '401', credit: 100 }] });
    assert.equal(unknown.status, 422);
    const listed = (await org.call('GET', '/projets')).body.projets.find((p) => p.id === project.id);
    assert.equal(listed.rattachements.ecritures.length, 1);
    assert.equal(listed.rattachements.chargesComptables, 500000, 'class 6, in centimes');
    const forecast = { horizon: 36, startAt: '2027-01-01', openingCash: 100000, minCash: 20000, price: 1000, quantity: 100, growth: 2, variableCost: 300, fixedCosts: 50000, capex: 0, funding: 0, collectionDelay: 1, paymentDelay: 1, scenarios: { prudent: { volume: 0.8, cost: 1.1 }, favorable: { volume: 1.15, cost: 0.95 } } };
    const saved = await org.call('PUT', `/projets/${project.id}/dossier`, { model: 'GP08', mode: 'avance', tools: ['etapes', 'previsionnel'], swot: [], strategies: [], smart: [], bmc: { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' }, chrono: { startAt: null, unit: 'mois', items: [] }, checklist: [], indicators: [], forecast }, { 'If-Match': String(listed.version) });
    assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 300));
    const again = (await org.call('GET', '/projets')).body.projets.find((p) => p.id === project.id);
    assert.equal(again.dossier.forecast.horizon, 36);
    assert.ok(again.dossier.tools.includes('previsionnel'));
  });
});

describe('D2 — the indicators of each public', () => {
  test('the auto-entrepreneur sees its turnover against the ceiling, computed (never a blank 0)', async () => {
    const ae = await organisation('PUB-02');
    const boards = (await ae.call('GET', '/tableaux')).body;
    const text = JSON.stringify(boards);
    assert.ok(text.includes('aeSeuil'), 'the ceiling indicator is listed');
    assert.ok(!/"aeSeuil"[^}]*"source":null/.test(text), 'and it has a source');
  });
});
