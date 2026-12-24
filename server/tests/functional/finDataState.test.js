import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R60-53 (MES-0062, ECR-0174): the state of the books on the treasury — age of the latest entry, gap of the latest
// bank check — never « 0 days » nor « no gap » when nothing is known.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

describe('R60-53 — state of the books', () => {
  test('nothing entered: not computed with its reason; an outsider is refused', async () => {
    const owner = await t.adult({ spaces: ['professionnel'] });
    const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: { 'X-Espace': 'professionnel' }, json: { name: 'Org état', currency: 'DZD', publicKey: 'PUB-06' } });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 200));
    const headers = { 'X-Espace': 'professionnel', 'X-Organisation': created.body.entreprise.id };
    const res = await t.request('GET', '/fin/entreprise/etat-donnees', { user: owner, headers });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 200));
    assert.equal(res.body.age.resultat, null);
    assert.equal(res.body.age.raison, 'neverCollected');
    assert.equal(res.body.rapprochement.resultat, null);
    assert.ok(res.body.rapprochement.raison);

    const outsider = await t.adult({ spaces: ['professionnel'] });
    const refused = await t.request('GET', '/fin/entreprise/etat-donnees', { user: outsider, headers });
    assert.ok([403, 404].includes(refused.status), String(refused.status));
  });
});

describe('Point 25 — date of collection of the profile and of the action centre', () => {
  test('the profile says when it was last saved; the action centre says when its latest change was, or that nothing was collected', async () => {
    const owner = await t.adult({ spaces: ['professionnel'] });
    const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: { 'X-Espace': 'professionnel' }, json: { name: 'Org collecte', currency: 'DZD', publicKey: 'PUB-06' } });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 200));
    const headers = { 'X-Espace': 'professionnel', 'X-Organisation': created.body.entreprise.id };
    const profile = await t.request('GET', '/fin/entreprise', { user: owner, headers });
    assert.equal(profile.status, 200);
    assert.equal(profile.body.entreprise.collecte.resultat, 0);
    assert.equal(profile.body.entreprise.collecte.raison, null);

    // No action yet: nothing was collected, said with the reason, never « 0 days ».
    const empty = await t.request('GET', '/fin/entreprise/plan-actions', { user: owner, headers });
    assert.equal(empty.status, 200, JSON.stringify(empty.body).slice(0, 200));
    assert.equal(empty.body.collecte.resultat, null);
    assert.equal(empty.body.collecte.raison, 'neverCollected');

    // An action just written: the information is from today.
    const made = await t.request('POST', '/fin/entreprise/plan-actions', { user: owner, headers, json: { title: 'Relancer un client', dueAt: null } });
    assert.equal(made.status, 201, JSON.stringify(made.body).slice(0, 200));
    const filled = await t.request('GET', '/fin/entreprise/plan-actions', { user: owner, headers });
    assert.equal(filled.body.collecte.resultat, 0);
  });
});
