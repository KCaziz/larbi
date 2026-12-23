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
