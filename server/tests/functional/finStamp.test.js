import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { HOSTILE, PDF, PNG } from '../helpers/fixtures.js';

// G1 (2026-12-21) — the stamp of an organisation: image only (content sniffed), kept by the owner, replaced or removed
// without erasing the stamp of the documents already issued, never readable by another organisation.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const PRO = { 'X-Espace': 'professionnel' };
const form = (bytes, { name = 'cachet.png', type = 'image/png' } = {}) => {
  const f = new FormData();
  f.append('file', new Blob([bytes], { type }), name);
  return f;
};
async function company(name = 'Atelier Kaci') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name, currency: 'DZD', publicKey: 'PUB-06' } });
  return { owner, as: { ...PRO, 'X-Organisation': created.body.entreprise.id } };
}

describe('G1 — the stamp', () => {
  test('image only, replaced without losing the old one, removed, and private to its organisation', async () => {
    const c = await company();
    assert.deepEqual((await t.request('GET', '/fin/entreprise/cachet', { user: c.owner, headers: c.as })).body, { current: null, history: [] });

    for (const bad of [{ bytes: PDF, name: 'a.pdf', type: 'application/pdf' }, HOSTILE['SVG with a script']]) {
      const refused = await t.request('POST', '/fin/entreprise/cachet', { user: c.owner, headers: c.as, form: form(bad.bytes, bad) });
      assert.equal(refused.status, 415);
    }

    const first = (await t.request('POST', '/fin/entreprise/cachet', { user: c.owner, headers: c.as, form: form(PNG) })).body;
    assert.ok(first.current.id);
    const image = await t.request('GET', `/fin/entreprise/cachet/${first.current.id}/image`, { user: c.owner, headers: c.as, raw: false });
    assert.equal(image.status, 200);
    assert.match(image.headers.get('content-type'), /image\/png/);

    const second = (await t.request('POST', '/fin/entreprise/cachet', { user: c.owner, headers: c.as, form: form(Buffer.concat([PNG, Buffer.from('x')])) })).body;
    assert.notEqual(second.current.id, first.current.id);
    assert.equal(second.history.length, 2);
    assert.ok(second.history.find((s) => s.id === first.current.id).validTo, 'the replaced stamp is closed, not erased');
    // A document issued under the first stamp can still print it.
    assert.equal((await t.request('GET', `/fin/entreprise/cachet/${first.current.id}/image`, { user: c.owner, headers: c.as, raw: false })).status, 200);

    // Another organisation never reads it.
    const other = await company('Autre société');
    assert.equal((await t.request('GET', `/fin/entreprise/cachet/${second.current.id}/image`, { user: other.owner, headers: other.as })).status, 404);

    const removed = (await t.request('DELETE', '/fin/entreprise/cachet', { user: c.owner, headers: c.as })).body;
    assert.equal(removed.current, null);
    assert.equal(removed.history.length, 2);
    assert.equal((await t.request('DELETE', '/fin/entreprise/cachet', { user: c.owner, headers: c.as })).status, 404);

    const journal = (await t.request('GET', '/fin/entreprise/journal', { user: c.owner, headers: c.as })).body;
    const actions = JSON.stringify(journal);
    for (const a of ['stamp.added', 'stamp.replaced', 'stamp.removed']) assert.match(actions, new RegExp(a.replace('.', '\\.')));
  });
});
