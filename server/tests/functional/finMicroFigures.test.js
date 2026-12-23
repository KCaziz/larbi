import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R60-47 (23/12): the micro-enterprise reads the financing need (apport relatif, besoin à financer: MES-0330, 0331) and
// its supplier days (MES-0308); the PME its stock value (MES-0501). The figures come from the server for these publics;
// nothing entered gives « non calculé », never 0.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function org(publicKey) {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: `Org ${publicKey}`, currency: 'DZD', publicKey } });
  assert.equal(created.status, 201);
  const headers = { 'X-Organisation': created.body.entreprise.id };
  return (method, path) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers });
}

describe('R60-47 — figures of the micro-enterprise and of the PME', () => {
  test('the micro-enterprise reads its financing need and its supplier days; nothing entered is « not computed »', async () => {
    const call = await org('PUB-05');
    const need = await call('GET', '/besoin-financement');
    assert.equal(need.status, 200, JSON.stringify(need.body).slice(0, 300));
    assert.ok('apportRelatif' in need.body.mesures && 'besoinAFinancer' in need.body.mesures);
    assert.equal(need.body.mesures.apportRelatif.resultat, null);
    const board = await call('GET', '/tableau-de-bord');
    assert.equal(board.status, 200);
    assert.equal(board.body.pilotage.delaiFournisseurs.resultat, null, 'no purchase: not computed, never 0');
  });

  test('the PME reads its stock value', async () => {
    const call = await org('PUB-06');
    const board = await call('GET', '/tableau-de-bord');
    assert.equal(board.status, 200);
    assert.ok('stock' in board.body.pilotage);
    assert.equal(board.body.pilotage.stock.resultat, null, 'no lot: not computed, never 0');
  });
});
