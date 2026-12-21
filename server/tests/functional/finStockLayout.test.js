import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { compareStockLayouts } from '../../src/services/finStockLayout.service.js';

// test.txt CMP-055 (2026-12-22) — « Stocks centralisés ». Worked by hand: demand 36 500 units a year (100 a day).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const central = { label: 'Central', layout: 'central', sites: 1, stockLevel: 3000, unitCost: 100_000, holdingRate: 0.2, leadTimeDays: 10, suppliers: 2, orderQuantity: 5000, orderCost: 2_000_000, transportPerOrder: 500_000, fixedAnnualCost: 1_000_000, source: 'Devis A', sourceDate: '2026-12-01' };
const perSite = { label: 'Par site', layout: 'perSite', sites: 3, stockLevel: 700, unitCost: 100_000, holdingRate: 0.2, leadTimeDays: 10, suppliers: 1, orderQuantity: 5000, orderCost: 2_000_000, transportPerOrder: 500_000 };

describe('stock layouts, by hand', () => {
  test('central against one stock per site', () => {
    const r = compareStockLayouts({ currency: 'DZD', annualDemand: 36_500, scenarios: [central, perSite] });
    const [c, s] = r.scenarios;
    // 3 000 × 100 000 = 300 000 000 ; × 20 % = 60 000 000 ; 36 500 ÷ 5 000 = 7,3 orders × 2 500 000 = 18 250 000 ; + 1 000 000 fixed
    assert.equal(c.valeurStock, 300_000_000);
    assert.equal(c.coutPossession, 60_000_000);
    assert.equal(c.coutReappro, 18_250_000);
    assert.equal(c.coutTotal, 79_250_000);
    assert.equal(c.couvertureJours, 30);
    assert.equal(c.rupture, false);
    // 3 sites × 700 = 2 100 units ; each site sells 100 ÷ 3 a day, so 700 covers 21 days
    assert.equal(s.valeurStock, 210_000_000);
    assert.equal(s.coutTotal, 42_000_000 + 18_250_000);
    assert.equal(s.couvertureJours, 21);
    assert.ok(s.risques.includes('singleSupplier'), 'one supplier is flagged');
    assert.ok(s.avertissements.includes('sourceMissing'), 'no dated source is flagged');
    assert.equal(r.meilleurs.coutTotal, 1);
    assert.equal(r.meilleurs.couverture, 0);
    assert.equal(r.meilleurs.manque, null, 'no shortage in either: nothing to name');
  });

  test('a stock that does not last the lead time is a shortage, with the missing units', () => {
    const r = compareStockLayouts({ currency: 'DZD', annualDemand: 36_500, scenarios: [{ ...central, stockLevel: 600, leadTimeDays: 10 }, { ...central, label: 'Autre', stockLevel: 1200 }] });
    // need = 100 × 10 = 1 000 : 600 is 400 short, 1 200 is not
    assert.equal(r.scenarios[0].rupture, true);
    assert.equal(r.scenarios[0].manque, 400);
    assert.equal(r.scenarios[1].rupture, false);
    assert.equal(r.meilleurs.manque, 1);
  });

  test('a missing figure stays null and is said — never 0', () => {
    const r = compareStockLayouts({ currency: 'DZD', annualDemand: 36_500, scenarios: [{ label: 'Seul', layout: 'other', stockLevel: 100 }] });
    const s = r.scenarios[0];
    assert.equal(s.valeurStock, null);
    assert.equal(s.coutTotal, null);
    assert.equal(s.rupture, null);
    for (const w of ['unitCostMissing', 'orderQuantityMissing', 'leadTimeMissing', 'sourceMissing']) assert.ok(s.avertissements.includes(w), w);
    assert.equal(compareStockLayouts({ currency: 'DZD', scenarios: [central] }).calculable, false, 'no demand, no comparison');
  });
});

describe('the route', () => {
  test('answers, refuses a wrong shape and a stranger', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Stocks', currency: 'DZD', publicKey: 'PUB-05' } });
    assert.equal(created.status, 201);
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const ok = await t.request('POST', '/fin/entreprise/comparateurs/stocks-centralises', { user: owner, headers, json: { currency: 'DZD', annualDemand: 36_500, scenarios: [central, perSite] } });
    assert.equal(ok.status, 200, JSON.stringify(ok.body).slice(0, 300));
    assert.equal(ok.body.scenarios[0].coutTotal, 79_250_000);
    const bad = await t.request('POST', '/fin/entreprise/comparateurs/stocks-centralises', { user: owner, headers, json: { currency: 'DZD', annualDemand: 100, scenarios: [{ ...central, layout: 'orbit' }] } });
    assert.equal(bad.status, 400);
    const none = await t.request('POST', '/fin/entreprise/comparateurs/stocks-centralises', { user: owner, headers, json: { currency: 'DZD', annualDemand: 100, scenarios: [] } });
    assert.equal(none.status, 400, 'at least one scenario');
    const stranger = await t.adult();
    const denied = await t.request('POST', '/fin/entreprise/comparateurs/stocks-centralises', { user: stranger, headers, json: { currency: 'DZD', annualDemand: 100, scenarios: [central] } });
    assert.equal(denied.status, 404);
  });
});
