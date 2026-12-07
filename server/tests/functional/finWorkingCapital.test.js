import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// ECR-0084 / ECR-0122 (working capital) and ECR-0124 / ECR-0095 (13 weeks with the orders), 2026-12-07.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString();

async function setUp(publicKey) {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const headers = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
  const ok = async (method, path, json) => {
    const res = await call(method, path, json);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  return { owner, call, ok };
}

describe('ECR-0084 — the working capital', () => {
  test('opening form, declared stock (low confidence), compare, simulate; up while the cash is down: notified', async () => {
    const { ok, call, owner } = await setUp('PUB-05');
    assert.equal((await ok('GET', '/bfr')).vide, true, 'no item: the opening form');

    await ok('POST', '/tresorerie/soldes', { observedAt: daysAgo(2), amount: 5_000_000 });
    await ok('POST', '/bfr/releves', { stockDeclare: 1_000_000 });
    let wc = await ok('GET', '/bfr?baisseStock=20');
    assert.equal(wc.bfr, 1_000_000);
    assert.equal(wc.confiance, 'faible');
    assert.ok(wc.alertes.includes('stockDeclared'));
    assert.equal(wc.simulation.cashLibere, 200_000);

    const client = (await ok('POST', '/tiers', { kind: 'client', name: 'Atlas' })).tiers;
    await ok('POST', '/documents', { docType: 'invoice', kind: 'sale', contactId: client.id, label: 'Vente', issuedAt: daysAgo(3), dueAt: daysAgo(-30), amountExcl: 600_000, taxAmount: 0, currency: 'DZD' });
    await ok('POST', '/tresorerie/soldes', { observedAt: daysAgo(0), amount: 4_000_000 });
    wc = await ok('GET', '/bfr?croissanceVentes=50');
    assert.equal(wc.postes.creances, 600_000);
    assert.equal(wc.bfr, 1_600_000);
    assert.equal(wc.comparaison.variation, 600_000);
    assert.equal(wc.comparaison.impactCash, -600_000);
    assert.equal(wc.facteurs[0].poste, 'stock');
    assert.equal(wc.prevision.besoinCash, 800_000);
    assert.ok(wc.alertes.includes('bfrUpCashDown'));

    await ok('POST', '/bfr/releves', {});
    const notes = await t.prisma.finNotification.findMany({ where: { userId: owner.id, type: 'wc_rise' } });
    assert.equal(notes.length, 1);
    assert.equal((await ok('GET', '/bfr')).historique.length, 2);

    const liberal = await setUp('PUB-01');
    assert.equal((await liberal.call('GET', '/bfr')).status, 403);
    assert.equal((await call('POST', '/bfr/releves', { autresActifs: -1 })).status, 400);
  });
});

describe('ECR-0124 — the 13 weeks with the orders', () => {
  test('an approved order is paid at its terms, estimated; once invoiced it is not counted twice; exported', async () => {
    const { ok, call } = await setUp('PUB-07');
    await ok('POST', '/tresorerie/soldes', { observedAt: daysAgo(1), amount: 5_000_000 });
    const supplier = (await ok('POST', '/tiers', { kind: 'supplier', name: 'Aciérie' })).tiers;
    const order = (await ok('POST', '/achats/commandes', { contactId: supplier.id, orderedAt: daysAgo(1), expectedAt: daysAgo(0), paymentTerms: '30j', category: 'matieres', lines: [{ label: 'Tôles', quantity: 10, unitPrice: 1_000_000 }] })).commande;
    await ok('POST', `/achats/commandes/${order.id}/approuver`, {});

    assert.equal((await ok('GET', '/tresorerie')).commandes, undefined, 'without the option, the plan is unchanged');
    let plan = await ok('GET', '/tresorerie?commandes=true');
    assert.equal(plan.commandes.sorties, 10_000_000);
    const week = plan.semaines.find((w) => w.decaissementsEstimes === 10_000_000);
    assert.ok(week && week.semaine >= 4 && week.semaine <= 6, 'paid about 30 days later');
    assert.ok(plan.premiereTension !== null);
    assert.equal(plan.commandes.evitables[0].numero, order.number, 'an approved order can be pushed back');

    await ok('POST', `/achats/commandes/${order.id}/facture`, { number: 'F-77', issuedAt: daysAgo(0), dueAt: daysAgo(-30), amountExcl: 10_000_000 });
    plan = await ok('GET', '/tresorerie?commandes=true');
    assert.equal(plan.commandes.sorties, 0, 'the invoice replaces the order');

    const csv = await call('GET', '/tresorerie/export?commandes=true&retardProduction=15');
    assert.equal(csv.status, 200);
    assert.match(csv.text ?? String(csv.body), /Semaine;Début/);
  });
});
