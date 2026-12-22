import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R61-8 (2026-12-22): progression of the management capabilities on the dashboard (MES-0170, 0171, 0172, 0174).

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

const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

describe('R61-8 — progression of the management capabilities', () => {
  test('a new organisation: nothing due, said with the reason, never 0', async () => {
    const m = (await call('GET', '/tableau-de-bord')).body.mesuresProgression;
    assert.equal(m.periode.mois, 12);
    for (const [key, reason] of [['discipline', 'noClosingDue'], ['actions', 'noActionDue'], ['projets', 'noMilestoneDue'], ['finance', 'noObjectiveDefinition']]) {
      assert.equal(m[key].resultat, null, key);
      assert.equal(m[key].raison, reason, key);
    }
  });

  test('actions: one late and open, one due today and finished today, one not due yet = 1 on time of 2 due', async () => {
    const make = async (title, dueAt) => (await call('POST', '/plan-actions', { title, dueAt })).body;
    const late = await make('Relancer le fournisseur', day(-1));
    const today = await make('Déclarer la TVA', day(0));
    await make('Plus tard', day(30));
    assert.ok(late.id ?? late.action?.id, JSON.stringify(late).slice(0, 200));
    const done = await call('PUT', `/plan-actions/${today.id}`, { status: 'done', outcome: 'Déclarée', version: 1 });
    assert.equal(done.status, 204, JSON.stringify(done.body).slice(0, 200));
    const m = (await call('GET', '/tableau-de-bord')).body.mesuresProgression.actions;
    assert.deepEqual([m.resultat, m.entrees.actionsTerminees, m.entrees.actionsPrevues], [0.5, 1, 2]);
  });
});
