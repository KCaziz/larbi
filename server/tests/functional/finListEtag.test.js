import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { listTag } from '../../src/middleware/versionHeaders.js';

// SRV-0007 / 0046 / 0080 / 0130 / 0206 (2026-12-24): a list carries a weak ETag of its content; an issued invoice is versioned.
let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const DA = (n) => n * 100;

test('listTag: only a list has one, and the same content gives the same tag', () => {
  assert.equal(listTag({ document: { id: 'a' } }), null);
  assert.equal(listTag({ a: [1], b: [2] }), null, 'two lists are not one list');
  const tag = listTag({ documents: [{ id: 'a' }] });
  assert.match(tag, /^W\/"[0-9a-f]{16}"$/);
  assert.equal(listTag({ documents: [{ id: 'a' }] }), tag);
  assert.notEqual(listTag({ documents: [{ id: 'b' }] }), tag);
});

test('the list of documents carries a weak ETag that changes with its content; an issued invoice has its version', async () => {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Cabinet Ait', currency: 'DZD', publicKey: 'PUB-01' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, headers = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...headers }, json });

  const empty = await call('GET', '/documents');
  const first = empty.headers.get('etag');
  assert.match(first, /^W\//);
  assert.equal((await call('GET', '/documents')).headers.get('etag'), first, 'same content, same tag');

  const made = await call('POST', '/documents', { kind: 'sale', label: 'A', issuedAt: '2026-01-10T00:00:00.000Z', amountExcl: DA(1000), currency: 'DZD' });
  assert.equal(made.status, 201);
  const doc = made.body.document;
  assert.equal(made.headers.get('etag'), `"${doc.version}"`, 'an issued invoice says its version');
  const second = (await call('GET', '/documents')).headers.get('etag');
  assert.notEqual(second, first, 'the list changed, its tag too');

  const updated = await call('PUT', `/documents/${doc.id}`, { costExcl: DA(400) }, { 'If-Match': String(doc.version) });
  assert.equal(updated.status, 200);
  assert.equal(updated.headers.get('etag'), `"${updated.body.document.version}"`);
  const stale = await call('PUT', `/documents/${doc.id}`, { costExcl: DA(500) }, { 'If-Match': String(doc.version) });
  assert.equal(stale.status, 412, 'a change on the old version of an issued invoice is refused');
});
