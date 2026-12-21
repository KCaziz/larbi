import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// test.txt E3 (2026-12-22) — ECR-0102, the risk map of the PME.
// exposure = documented probability × estimated impact; no universal threshold; a risk with no owner is an action to assign.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Blida', currency: 'DZD', publicKey: 'PUB-09' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  return { owner, call };
}

describe('E3 — the risk map', () => {
  test('an empty map shows the categories to assess, and nothing is invented', async () => {
    const { call } = await setUp();
    const map = await call('GET', '/cartographie-risques');
    assert.equal(map.status, 200, JSON.stringify(map.body).slice(0, 300));
    assert.equal(map.body.risques.length, 0);
    assert.deepEqual(map.body.aEvaluer.slice().sort(), ['compliance', 'customers', 'exchange', 'liquidity', 'stock', 'suppliers']);
    assert.equal(map.body.seuilCritique, null);
  });

  test('exposure is probability × impact, the basis is required, and without a threshold nothing is critical', async () => {
    const { call } = await setUp();
    const bad = await call('POST', '/cartographie-risques', { family: 'customers', title: 'Client principal', probability: 30, impactAmount: C(2_000_000) });
    assert.equal(bad.status, 400, 'the probability is documented: no basis, no risk');
    const made = await call('POST', '/cartographie-risques', { family: 'customers', title: 'Client principal', probability: 30, basis: 'Deux retards de paiement en 2026', impactAmount: C(2_000_000) });
    assert.equal(made.status, 201, JSON.stringify(made.body).slice(0, 300));
    const map = await call('GET', '/cartographie-risques');
    const risk = map.body.risques[0];
    assert.equal(risk.exposition, C(600_000), '30 % × 2 000 000 = 600 000');
    assert.equal(risk.critique, false);
    assert.equal(map.body.avertissement, 'noThreshold');
    assert.ok(!map.body.aEvaluer.includes('customers'));
    // Own threshold: from 500 000 the risk is critical for this organisation.
    assert.equal((await call('PUT', '/cartographie-risques/seuil', { criticalAmount: C(500_000) })).status, 204);
    const after = (await call('GET', '/cartographie-risques')).body;
    assert.equal(after.risques[0].critique, true);
    assert.equal(after.seuilCritique, C(500_000));
  });

  test('a risk with no owner is an action to assign, a critical untreated one raises an alert, a treated one does not', async () => {
    const { call } = await setUp();
    await call('PUT', '/cartographie-risques/seuil', { criticalAmount: C(100_000) });
    const made = await call('POST', '/cartographie-risques', { family: 'stock', title: 'Rupture matière', probability: 50, basis: 'Fournisseur unique', impactAmount: C(1_000_000) });
    let risk = (await call('GET', '/cartographie-risques')).body.risques[0];
    assert.ok(risk.alertes.includes('noOwner'));
    assert.ok(risk.alertes.includes('criticalUntreated'));
    await call('PUT', `/cartographie-risques/${made.body.id}`, { status: 'treated' });
    risk = (await call('GET', '/cartographie-risques')).body.risques[0];
    assert.ok(!risk.alertes.includes('criticalUntreated'));
  });

  test('the owner must be a member of the organisation; a new probability needs its new basis', async () => {
    const { call } = await setUp();
    const stranger = '7c1d5b1e-2f0a-4c3e-9a55-0d6f7a1b2c3d';
    const refused = await call('POST', '/cartographie-risques', { family: 'exchange', title: 'Euro', probability: 40, basis: 'Achats en euros', impactAmount: C(300_000), ownerUserId: stranger });
    assert.equal(refused.status, 422);
    assert.equal(refused.body.error.details.reason, 'ownerNotMember');
    const made = await call('POST', '/cartographie-risques', { family: 'exchange', title: 'Euro', probability: 40, basis: 'Achats en euros', impactAmount: C(300_000) });
    const noBasis = await call('PUT', `/cartographie-risques/${made.body.id}`, { probability: 60 });
    assert.equal(noBasis.status, 422);
    assert.equal(noBasis.body.error.details.reason, 'basisRequired');
    assert.equal((await call('PUT', `/cartographie-risques/${made.body.id}`, { probability: 60, basis: 'Taux en hausse' })).status, 204);
  });

  test('another organisation cannot read or touch the map', async () => {
    const { call } = await setUp();
    const made = await call('POST', '/cartographie-risques', { family: 'compliance', title: 'Déclaration', probability: 20, basis: 'Dossier en retard', impactAmount: C(100_000) });
    const intruder = await t.adult();
    const other = await t.request('POST', '/fin/entreprise', { user: intruder, json: { name: 'Autre SARL', currency: 'DZD', publicKey: 'PUB-09' } });
    const as = { 'X-Organisation': other.body.entreprise.id };
    const seen = await t.request('GET', '/fin/entreprise/cartographie-risques', { user: intruder, headers: as });
    assert.equal(seen.body.risques.length, 0);
    const touched = await t.request('PUT', `/fin/entreprise/cartographie-risques/${made.body.id}`, { user: intruder, headers: as, json: { status: 'closed' } });
    assert.equal(touched.status, 404);
  });
});
