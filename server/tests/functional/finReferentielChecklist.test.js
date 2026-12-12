import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R44-07 (2026-12-12): the checklists of the « Référentiel Algérie 2026 » kept on the company file — publics
// retained (a default from the organisation's public), each action « À faire », done or N/A with its reason, and the
// progress of the tab Suivi (done / applicable).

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
  return (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
}
const reason = (response) => response.body?.error?.details?.reason;

describe('R44-07 — the checklists of the référentiel', () => {
  test('the default publics, N/A with a reason only, and the progress on the applicable actions', async () => {
    const call = await organisation('PUB-09');
    const start = (await call('GET', '/checklist')).body;
    assert.deepEqual(start.publics, ['P13', 'P14'], 'import-export: professional importer and exporter');
    assert.equal(start.parDefaut, true);
    assert.deepEqual(start.suivi.map((row) => [row.public, row.total, row.avancement]), [['P13', 10, 0], ['P14', 11, 0]]);

    assert.equal((await call('PUT', '/checklist/actions/P13-01', { etat: 'fait' })).status, 200);
    const refused = await call('PUT', '/checklist/actions/P13-02', { etat: 'na', note: '  ' });
    assert.equal(refused.status, 422);
    assert.equal(reason(refused), 'naNeedsReason');
    const na = await call('PUT', '/checklist/actions/P13-02', { etat: 'na', note: 'Pas de domiciliation pour cette opération' });
    assert.equal(na.status, 200);
    assert.equal(na.body.actions['P13-02'].note, 'Pas de domiciliation pour cette opération');
    const p13 = na.body.suivi.find((row) => row.public === 'P13');
    assert.deepEqual([p13.faites, p13.na, p13.applicables, p13.avancement], [1, 1, 9, 11]);

    const back = await call('PUT', '/checklist/actions/P13-01', { etat: 'a_faire' });
    assert.equal(back.body.actions['P13-01'], undefined, 'an action to do is not stored');

    assert.equal((await call('PUT', '/checklist/actions/P13-11', { etat: 'fait' })).status, 404, 'P13 has 10 actions');
    assert.equal((await call('PUT', '/checklist/actions/X01-01', { etat: 'fait' })).status, 404);
    assert.equal((await call('PUT', '/checklist/actions/P13-03', { etat: 'oui' })).status, 400);
  });

  test('the publics chosen replace the default; the states of a public taken out come back with it', async () => {
    const call = await organisation('PUB-06');
    assert.deepEqual((await call('GET', '/checklist')).body.publics, ['P05']);
    await call('PUT', '/checklist/actions/P05-01', { etat: 'fait' });

    const chosen = await call('PUT', '/checklist/publics', { publics: ['P14', 'P10'] });
    assert.equal(chosen.status, 200);
    assert.deepEqual(chosen.body.publics, ['P10', 'P14']);
    assert.equal(chosen.body.parDefaut, false);
    assert.equal(chosen.body.actions['P05-01'], undefined);

    const again = await call('PUT', '/checklist/publics', { publics: ['P05'] });
    assert.equal(again.body.actions['P05-01'].etat, 'fait');

    assert.equal((await call('PUT', '/checklist/publics', { publics: [] })).status, 400);
    assert.equal((await call('PUT', '/checklist/publics', { publics: ['P22'] })).status, 400);
    assert.equal((await call('PUT', '/checklist/publics', { publics: ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07'] })).status, 400);
  });
});
