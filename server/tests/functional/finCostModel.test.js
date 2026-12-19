import '../helpers/setup-env.js';
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// test.txt D1 (2026-12-16): full costs by centres, on the case of the SCF manual (chapter 9.2, « cas d'une PMI, deux
// produits »): maintenance 30 000 distributed 20 000 / 10 000, production 80 000 at 50 DA/h, distribution 30 000 by
// units sold; A: production cost 230 000, cost of goods sold 138 000, final stock 92 000, cost 158 000, result 82 000;
// B: 150 000, 90 000, 60 000, 100 000, 65 000; total result 147 000 = 405 000 + 152 000 − 410 000.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const year = new Date().getUTCFullYear();
const MANUAL = {
  products: [
    { id: 'A', name: 'Produit A', produced: 1000, sold: 600, price: 400, materials: 120000, labour: 60000 },
    { id: 'B', name: 'Produit B', produced: 500, sold: 300, price: 550, materials: 80000, labour: 40000 },
  ],
  centres: [
    { id: 'maint', name: 'Maintenance', kind: 'auxiliaire', role: 'production', primary: 30000, keys: { prod: 2, dist: 1 } },
    { id: 'prod', name: 'Production', kind: 'principal', role: 'production', primary: 60000, unit: 'heure', basis: 'usage', usage: { A: 1000, B: 600 } },
    { id: 'dist', name: 'Distribution', kind: 'principal', role: 'distribution', primary: 20000, unit: 'unité vendue', basis: 'sold' },
  ],
  reconciliation: { nonIncorporables: 0, supplementaires: 0, autresDifferences: 0 },
};

async function pmi() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'PMI Atlas', currency: 'DZD', publicKey: 'PUB-07' } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const headers = { 'X-Organisation': created.body.entreprise.id };
  let n = 0;
  const call = (method, path, json) => t.request(method, path, { user: owner, headers: { ...headers, 'Idempotency-Key': `cm-${n++}` }, json });
  return { owner, call };
}

test('D1: the PMI case of the manual — centres, costs, results and the accounting control', async () => {
  const { call } = await pmi();
  const empty = await call('GET', `/fin/entreprise/analytique/couts-complets?annee=${year}`);
  assert.equal(empty.status, 200, JSON.stringify(empty.body));
  assert.equal(empty.body.version, 0);

  const saved = await call('PUT', `/fin/entreprise/analytique/couts-complets?annee=${year}`, { version: 0, data: MANUAL });
  assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 400));
  const { centres, products, totals, controls } = saved.body.calcul;
  const centre = (id) => centres.find((c) => c.id === id);
  assert.equal(centre('maint').total, 0);
  assert.equal(centre('prod').total, 80000);
  assert.equal(centre('prod').unitCost, 50);
  assert.equal(centre('dist').total, 30000);
  assert.equal(centre('dist').unitCost, 33.33, 'manual: 33,333 DA, kept to the cent');

  const [a, b] = ['A', 'B'].map((id) => products.find((p) => p.id === id));
  assert.deepEqual([a.productionCost, a.unitProductionCost, a.soldProductionCost, a.finalStock, a.distribution, a.revient, a.revenue, a.result], [230000, 230, 138000, 92000, 20000, 158000, 240000, 82000]);
  assert.deepEqual([b.productionCost, b.unitProductionCost, b.soldProductionCost, b.finalStock, b.distribution, b.revient, b.revenue, b.result], [150000, 300, 90000, 60000, 10000, 100000, 165000, 65000]);
  assert.equal(totals.result, 147000);
  assert.equal(totals.marginRate, 0.363);
  assert.equal(controls.noChargeLost, true, 'aucune charge perdue');
  assert.equal(controls.incorporated, 410000);
  assert.equal(controls.stockVariation, 152000);
  assert.equal(controls.analyticFromAccounts, 147000, '405 000 + 152 000 − 410 000');
  assert.equal(controls.consistent, true);
  assert.equal(saved.body.version, 1);

  // A second save on the old version is refused; a key to an unknown centre too.
  const stale = await call('PUT', `/fin/entreprise/analytique/couts-complets?annee=${year}`, { version: 0, data: MANUAL });
  assert.equal(stale.status, 409);
  const unknown = await call('PUT', `/fin/entreprise/analytique/couts-complets?annee=${year}`, { version: 1, data: { ...MANUAL, centres: [{ ...MANUAL.centres[0], keys: { nowhere: 1 } }, ...MANUAL.centres.slice(1)] } });
  assert.equal(unknown.status, 422);
});

test('D1: a public without the analytics module cannot read the model', async () => {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'AE Nour', currency: 'DZD', publicKey: 'PUB-02' } });
  const res = await t.request('GET', `/fin/entreprise/analytique/couts-complets?annee=${year}`, { user: owner, headers: { 'X-Organisation': created.body.entreprise.id } });
  assert.ok(res.status === 403 || res.status === 404, String(res.status));
});

// test.txt I.9 (2026-12-16): the ABC method of the manual (9.3) — settings 24 000 DA for 12 settings, orders 36 000 DA
// for 120 orders; A uses 8 settings and 40 orders, B 4 and 80 → 2 000 and 300 DA per driver; A 28 000, B 32 000.
test('ABC: the manual case — cost per driver, cost per product, 28 000 + 32 000 = 60 000', async () => {
  const { call } = await pmi();
  const activities = [
    { id: 'REG', name: 'Réglages', cost: 24000, driver: 'réglage', usage: { A: 8, B: 4 } },
    { id: 'CMD', name: 'Commandes', cost: 36000, driver: 'commande', usage: { A: 40, B: 80 } },
  ];
  const saved = await call('PUT', `/fin/entreprise/analytique/couts-complets?annee=${year}`, { version: 0, data: { ...MANUAL, activities } });
  assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 400));
  const { abc } = saved.body.calcul;
  assert.deepEqual(abc.activities.map((a) => [a.id, a.volume, a.unitCost, a.byProduct.A, a.byProduct.B]), [['REG', 12, 2000, 16000, 8000], ['CMD', 120, 300, 12000, 24000]]);
  assert.deepEqual(abc.products.map((p) => [p.id, p.abc]), [['A', 28000], ['B', 32000]]);
  assert.deepEqual([abc.total, abc.charged, abc.unused, abc.noChargeLost], [60000, 60000, 0, true]);
  // The centres are unchanged by the ABC activities: a distinct calculation.
  assert.equal(saved.body.calcul.totals.result, 147000);

  // A driver volume above the use: the unused capacity is shown, not charged (settings: 16 possible, 12 used).
  const capacity = await call('PUT', `/fin/entreprise/analytique/couts-complets?annee=${year}`, { version: 1, data: { ...MANUAL, activities: [{ ...activities[0], volume: 16 }, activities[1]] } });
  const reg = capacity.body.calcul.abc.activities[0];
  assert.deepEqual([reg.unitCost, reg.byProduct.A, reg.unused], [1500, 12000, 6000]);
  assert.equal(capacity.body.calcul.abc.noChargeLost, true);

  // A driver for a product that does not exist is refused; an older model without activities still reads.
  const unknown = await call('PUT', `/fin/entreprise/analytique/couts-complets?annee=${year}`, { version: 2, data: { ...MANUAL, activities: [{ ...activities[0], usage: { Z: 1 } }] } });
  assert.equal(unknown.status, 422);
  const old = await call('PUT', `/fin/entreprise/analytique/couts-complets?annee=${year}`, { version: 2, data: MANUAL });
  assert.deepEqual(old.body.calcul.abc.activities, []);
});
