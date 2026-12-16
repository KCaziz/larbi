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

describe('R44-07 / R45-0 — the checklists of the référentiel', () => {
  test('the default publics, N/A with a reason only, and the progress on the applicable actions', async () => {
    const call = await organisation('PUB-09');
    const start = (await call('GET', '/checklist')).body;
    assert.deepEqual(start.publics, ['P12', 'P13'], 'import-export: professional importer and exporter');
    assert.equal(start.parDefaut, true);
    assert.deepEqual(start.suivi.map((row) => [row.public, row.total, row.avancement]), [['P12', 10, 0], ['P13', 11, 0]]);

    assert.equal((await call('PUT', '/checklist/actions/P12-01', { etat: 'fait' })).status, 200);
    const refused = await call('PUT', '/checklist/actions/P12-02', { etat: 'na', note: '  ' });
    assert.equal(refused.status, 422);
    assert.equal(reason(refused), 'naNeedsReason');
    const na = await call('PUT', '/checklist/actions/P12-02', { etat: 'na', note: 'Pas de domiciliation pour cette opération' });
    assert.equal(na.status, 200);
    assert.equal(na.body.actions['P12-02'].note, 'Pas de domiciliation pour cette opération');
    const p12 = na.body.suivi.find((row) => row.public === 'P12');
    assert.deepEqual([p12.faites, p12.na, p12.applicables, p12.avancement], [1, 1, 9, 11]);

    const back = await call('PUT', '/checklist/actions/P12-01', { etat: 'a_faire' });
    assert.equal(back.body.actions['P12-01'], undefined, 'an action to do is not stored');

    assert.equal((await call('PUT', '/checklist/actions/P12-11', { etat: 'fait' })).status, 404, 'P12 has 10 actions');
    assert.equal((await call('PUT', '/checklist/actions/X01-01', { etat: 'fait' })).status, 404);
    assert.equal((await call('PUT', '/checklist/actions/P12-03', { etat: 'oui' })).status, 400);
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
    assert.equal((await call('PUT', '/checklist/publics', { publics: ['P18'] })).status, 400);
    assert.equal((await call('PUT', '/checklist/publics', { publics: ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07'] })).status, 400);
  });

  test('R45-0: a state saved in the former numbering is carried over to the new one', async () => {
    const call = await organisation('PUB-06');
    const business = await t.prisma.finBusiness.findFirst({ where: { publicKey: 'PUB-06' }, orderBy: { createdAt: 'desc' } });
    // 0.7.0: « Grande entreprise » (P06) and « Profession libérale » (P07) retained, the first action of each done.
    await t.prisma.finBusiness.update({
      where: { id: business.id },
      data: { checklist: { publics: ['P06', 'P07'], actions: { 'P06-01': { etat: 'fait', le: '2026-12-13' }, 'P07-02': { etat: 'na', le: '2026-12-13', note: 'Sans objet' } } } },
    });
    const moved = (await call('GET', '/checklist')).body;
    assert.deepEqual(moved.publics, ['P04', 'P05'], 'large company -> P05, liberal profession -> P04');
    assert.equal(moved.parDefaut, false);
    assert.equal(moved.actions['P04-02'].etat, 'na');
    assert.equal(Object.values(moved.actions).filter((a) => a.etat === 'fait').length, 1);
    // The next change writes the new numbering.
    await call('PUT', '/checklist/actions/P04-01', { etat: 'fait' });
    const saved = await t.prisma.finBusiness.findUnique({ where: { id: business.id }, select: { checklist: true } });
    assert.equal(saved.checklist.v, 2);
    assert.deepEqual(saved.checklist.publics, ['P04', 'P05']);
  });

  // test.txt D4 (2026-12-16): the legal form of the référentiel on the company file, its 6 steps, and the tax regime.
  test('D4: a legal form retained, its creation steps followed, the regime that does not match it said', async () => {
    const call = await organisation('PUB-06');
    const start = (await call('GET', '/checklist')).body;
    assert.equal(start.forme, null, 'no form declared at registration');
    assert.equal(start.suiviForme, null);

    const refused = await call('PUT', '/checklist/forme', { forme: 'J99' });
    assert.equal(refused.status, 400, 'J99 is not a form');
    const chosen = await call('PUT', '/checklist/forme', { forme: 'J06' });
    assert.equal(chosen.status, 200, JSON.stringify(chosen.body).slice(0, 300));
    assert.equal(chosen.body.forme, 'J06');
    assert.deepEqual([chosen.body.suiviForme.total, chosen.body.suiviForme.faites], [6, 0]);

    assert.equal((await call('PUT', '/checklist/actions/J06-01', { etat: 'fait' })).status, 200);
    const seventh = await call('PUT', '/checklist/actions/J06-07', { etat: 'fait' });
    assert.ok(seventh.status >= 400 && seventh.status < 500, `a form has 6 steps: ${seventh.status}`);
    const after1 = (await call('GET', '/checklist')).body;
    assert.deepEqual([after1.suiviForme.faites, after1.suiviForme.avancement], [1, 17]);
    assert.equal(after1.regime.coherent, true, 'no regime declared: nothing to say');
    assert.deepEqual(after1.regime.attendus, ['reel']);
    // An SPA declared at the IFU: the calendar would follow the IFU, the checklist says it does not match the form.
    assert.equal((await call('PUT', '/fiscalite/regime', { regime: 'ifu' })).status, 200);
    const mismatch = (await call('GET', '/checklist')).body.regime;
    assert.deepEqual([mismatch.declare, mismatch.coherent], ['ifu', false]);

    // The form removed, then chosen again: its steps' states are kept.
    assert.equal((await call('PUT', '/checklist/forme', { forme: null })).body.forme, null);
    assert.equal((await call('PUT', '/checklist/forme', { forme: 'J06' })).body.suiviForme.faites, 1);
  });
});
