import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R61-7 (2026-12-22): the first amount of a budget line is kept; variation and landing gap on the dashboard.

let t;
let call;
before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Épicerie Oran', currency: 'DZD', publicKey: 'PUB-06' } });
  const headers = { 'X-Organisation': created.body.entreprise.id };
  call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
});
after(() => t.close());

describe('R61-7 — budget measures on the dashboard', () => {
  test('no budget: said, not 0', async () => {
    const m = (await call('GET', '/tableau-de-bord?to=2026-12-28T00:00:00.000Z')).body.mesuresBudget;
    assert.equal(m.variationMois.resultat, null);
    assert.equal(m.variationMois.raison, 'noBudget');
    assert.equal(m.ecartAtterrissage.raison, 'noBudget');
  });

  test('a line set at 200 000 then revised to 250 000: +50 000 on the month and the year; the first amount is never overwritten', async () => {
    assert.equal((await call('PUT', '/budgets', { category: 'loyer', month: '2026-12', amount: 20_000_000 })).status, 200);
    let m = (await call('GET', '/tableau-de-bord?to=2026-12-28T00:00:00.000Z')).body.mesuresBudget;
    assert.equal(m.variationMois.resultat, 0, 'set once: nothing revised, a real 0');
    assert.equal((await call('PUT', '/budgets', { category: 'loyer', month: '2026-12', amount: 25_000_000 })).status, 200);
    assert.equal((await call('PUT', '/budgets', { category: 'loyer', month: '2026-12', amount: 25_000_000 })).status, 200);
    m = (await call('GET', '/tableau-de-bord?to=2026-12-28T00:00:00.000Z')).body.mesuresBudget;
    assert.equal(m.variationMois.resultat, 5_000_000);
    assert.equal(m.variationAnnee.resultat, 5_000_000);
    // Landing: December is the current month (revised budget counts) against the first annual budget.
    assert.equal(m.ecartAtterrissage.resultat, 5_000_000);
    const row = (await call('GET', '/budgets?mois=2026-12')).body.budgets[0];
    assert.equal(row.initialAmount, 20_000_000);
    assert.equal(row.amount, 25_000_000);
  });
});
