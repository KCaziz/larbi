import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// ECR-0086 / ECR-0121 / ECR-0257 (2026-12-07): replenishment plan, supplier offers, variants.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp(publicKey = 'PUB-05') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Épicerie', currency: 'DZD', publicKey } });
  const headers = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
  const ok = async (method, path, json) => {
    const res = await call(method, path, json);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  return { call, ok };
}

describe('ECR-0086 / ECR-0121 — replenishment plan', () => {
  test('threshold = demand × lead time + safety; advised quantity; landed cost decides the supplier; draft order', async () => {
    const { ok, call } = await setUp();
    const item = (await ok('POST', '/stock/articles', { name: 'Farine', unit: 'kg' })).article;
    await ok('POST', '/stock/mouvements', { itemId: item.id, kind: 'in', quantity: 100, movedAt: new Date().toISOString(), totalCost: 1_000_000 });
    const cheap = (await ok('POST', '/tiers', { kind: 'supplier', name: 'Moulin A' })).tiers;
    const far = (await ok('POST', '/tiers', { kind: 'supplier', name: 'Moulin B' })).tiers;

    let plan = (await ok('GET', '/reapprovisionnement')).articles[0];
    assert.deepEqual(plan.manquants, ['ventesMoyennesJour', 'offreFournisseur'], 'not computable, never a 0');

    // 10 kg a day, 5 kg of safety. Offer A: 90 + 30 transport = 120 landed, 7 days; B: 100 + 0 = 100 landed, 9 days.
    await ok('PUT', `/stock/articles/${item.id}/fiche`, { ventesMoyennesJour: 10, stockSecurite: 5 });
    await ok('POST', '/reapprovisionnement/offres', { articleId: item.id, fournisseurId: cheap.id, prix: 9_000, transport: 3_000, delaiJours: 7 });
    await ok('POST', '/reapprovisionnement/offres', { articleId: item.id, fournisseurId: far.id, prix: 10_000, delaiJours: 9 });
    plan = (await ok('GET', '/reapprovisionnement')).articles[0];
    assert.equal(plan.offres[0].fournisseur, 'Moulin B', 'the lowest landed cost first');
    assert.equal(plan.offres[1].ecartAuMeilleur, 2_000);
    assert.equal(plan.plan.seuilCommande, 10 * 9 + 5);
    // 100 available > 95: nothing to order yet; shortage in 10 days.
    assert.equal(plan.plan.aCommander, false);
    assert.equal(plan.plan.ruptureEstimee, new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10));
    assert.equal((await call('POST', '/reapprovisionnement/propositions', { articles: [item.id] })).body.error.details.reason, 'nothingToOrder');

    await ok('PUT', `/stock/articles/${item.id}/fiche`, { ventesMoyennesJour: 20 });
    plan = (await ok('GET', '/reapprovisionnement')).articles[0];
    // Threshold 20 × 9 + 5 = 185; advised = 185 + 20 × 30 − 100 = 685.
    assert.equal(plan.plan.quantiteConseillee, 685);
    assert.equal(plan.plan.impactCash, 685 * 10_000);

    const proposal = await ok('POST', '/reapprovisionnement/propositions', { articles: [item.id] });
    assert.equal(proposal.commandes.length, 1);
    const orders = await t.prisma.finBusinessPurchaseOrder.findMany({ include: { lines: true } });
    assert.equal(orders[0].status, 'draft');
    assert.equal(orders[0].lines[0].quantity, 685);
    // The draft order now counts as coming in: nothing left to order.
    assert.equal((await ok('GET', '/reapprovisionnement')).articles[0].plan.aCommander, false);
  });

  test('a variant is an item of its own, in its model’s unit; a liberal profession has no replenishment plan', async () => {
    const { ok, call } = await setUp();
    const model = (await ok('POST', '/stock/articles', { name: 'T-shirt', unit: 'pièce', category: 'textile' })).article;
    const variant = (await ok('POST', '/stock/articles', { parentId: model.id, variant: 'M / rouge' })).article;
    assert.equal(variant.name, 'T-shirt — M / rouge');
    assert.equal(variant.unit, 'pièce');
    assert.equal(variant.category, 'textile');
    assert.equal((await call('POST', '/stock/articles', { parentId: variant.id, variant: 'X' })).body.error.details.reason, 'variantOfVariant');
    const liberal = await setUp('PUB-01');
    assert.equal((await liberal.call('GET', '/reapprovisionnement')).status, 403);
  });
});
