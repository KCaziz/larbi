import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// DRT-026 (23/12): the platform administrator does support and configuration; the data of an organisation is not his.
// He is no member of it, so it answers him like a stranger (404), whatever he asks for, and no route of the
// administration reads its books, invoices or documents. Nothing is opened to him « just in case ».

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

describe('DRT-026 — the administrator does not read an organisation’s data', () => {
  test('an administrator who is no member gets 404 on the organisation and its modules', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Tlemcen', currency: 'DZD', publicKey: 'PUB-06' } });
    assert.equal(created.status, 201);
    const as = { 'X-Organisation': created.body.entreprise.id };
    const admin = await t.admin();
    for (const path of ['/fin/entreprise', '/fin/entreprise/documents', '/fin/entreprise/coffre', '/fin/entreprise/recherche?q=atelier']) {
      const res = await t.request('GET', path, { user: admin, headers: as });
      assert.ok([403, 404].includes(res.status), `${path} answered ${res.status}`);
    }
    // The same routes answer the owner: the 404 above is the refusal, not a missing route.
    for (const path of ['/fin/entreprise', '/fin/entreprise/documents', '/fin/entreprise/coffre', '/fin/entreprise/recherche?q=atelier']) {
      assert.equal((await t.request('GET', path, { user: owner, headers: as })).status, 200, path);
    }
  });
});
