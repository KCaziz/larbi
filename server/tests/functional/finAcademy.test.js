import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// 2026-12-07, the client's remarks: the Académie FINCLUDIA (one parcours per public) and a budgeting method
// usable without income recorded (the amount to distribute is typed).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

describe('Académie FINCLUDIA', () => {
  test('every public has its parcours; the person’s own come first, a business public included', async () => {
    const user = await t.adult({ finPublic: 'SAL' });
    await t.request('POST', '/fin/entreprise', { user, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-07' } });
    const res = await t.request('GET', '/fin/academie', { user });
    assert.equal(res.status, 200);
    assert.equal(res.body.parcours.length, 15, '5 individual profiles with a parcours and 10 business publics');
    assert.deepEqual(res.body.mesParcours.sort(), ['PUB-07', 'SAL']);
    assert.ok(res.body.parcours[0].pourVous && res.body.parcours[1].pourVous);
    assert.equal(res.body.parcours.find((p) => p.code === 'PUB-03').statut, 'en_preparation');
  });
});

describe('budget method without income', () => {
  test('the 50/30/20 distribution on a typed amount, applied', async () => {
    const user = await t.adult();
    const now = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59));
    const budget = (await t.request('POST', '/fin/budgets', { user, json: { label: 'Mois', periodStart: start.toISOString(), periodEnd: end.toISOString(), currency: 'DZD', envelopes: [{ categoryGroup: 'Logement', kind: 'fixed', value: 3_000_000 }] } })).body.budget;
    const none = await t.request('GET', `/fin/budgets/${budget.id}/methode/repartition?methode=M-01`, { user });
    assert.equal(none.body.raison, 'noIncome');
    const typed = await t.request('GET', `/fin/budgets/${budget.id}/methode/repartition?methode=M-01&montant=10000000`, { user });
    assert.equal(typed.body.disponible, true);
    assert.equal(typed.body.baseSaisie, true);
    assert.equal(typed.body.poches.find((p) => p.cle === 'needs').cible, 5_000_000);
    const applied = await t.request('POST', `/fin/budgets/${budget.id}/methode/repartition`, { user, json: { methode: 'M-01', montant: 10_000_000 } });
    assert.equal(applied.status, 200);
    const view = (await t.request('GET', `/fin/budgets/${budget.id}`, { user })).body.vue;
    assert.equal(view.enveloppes.find((e) => e.categoryGroup === 'Logement').prevu, 5_000_000);
  });
});
