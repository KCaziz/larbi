import '../helpers/setup-env.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// SRV-0024 / 0119 / 0156 (2026-12-23) — the description of the API, built from the routes served.

let t;
before(async () => {
  t = await boot();
  await t.reset();
});
after(() => t.close());

describe('OpenAPI', () => {
  test('only an administrator reads it', async () => {
    assert.equal((await t.request('GET', '/admin/openapi.json')).status, 401);
    assert.equal((await t.request('GET', '/admin/openapi.json', { user: await t.user() })).status, 403);
  });

  test('it describes the routes served, their inputs and the shared contracts', async () => {
    const res = await t.request('GET', '/admin/openapi.json', { user: await t.admin() });
    assert.equal(res.status, 200);
    const doc = res.body;
    assert.equal(doc.openapi, '3.1.0');
    assert.ok(Object.keys(doc.paths).length > 500);
    // A route with a validation schema carries its body; its path parameters are named.
    const put = doc.paths['/api/fin/entreprise/plan-actions/{id}'].put;
    assert.equal(put.parameters[0].name, 'id');
    assert.ok(put.requestBody.content['application/json'].schema.properties.version);
    // The shared contracts: stable errors, idempotency key, version, X-Reference.
    assert.ok(doc.components.responses.Error.content['application/json'].schema.properties.error);
    assert.match(doc.info.description, /Idempotency-Key/);
    assert.match(doc.info.description, /If-Match/);
    assert.match(doc.info.description, /X-Reference/);
    // Every operation has its own identifier.
    const ids = Object.values(doc.paths).flatMap((methods) => Object.values(methods).map((op) => op.operationId));
    assert.equal(new Set(ids).size, ids.length);
  });

  // SRV-0024, SRV-0119, SRV-0156 (2026-12-24): the success of each route, the quota of the routes that have one, and the
  // description published to every signed-in account without the administration.
  test('each route says its success and its quota; the description is published to signed-in accounts', async () => {
    const doc = (await t.request('GET', '/admin/openapi.json', { user: await t.admin() })).body;
    const login = doc.paths['/api/auth/login'].post;
    assert.ok(login.responses['201'] && login.responses['200'], 'a post may create or act');
    assert.equal(login['x-rate-limit'][0].name, 'auth');
    assert.ok(login.responses['429'], 'a guarded route says it answers 429');
    assert.match(login.description, /per address/);
    const list = doc.paths['/api/fin/entreprise/plan-actions'].get;
    assert.ok(list.responses['200'].headers.ETag);
    assert.equal(list.responses['429'], undefined, 'no quota of its own, no 429 announced');
    const csv = Object.entries(doc.paths).find(([path]) => path.endsWith('.csv'));
    assert.ok(csv && Object.values(csv[1])[0].responses['200'].content['text/csv'], 'a CSV is a download');

    assert.equal((await t.request('GET', '/openapi.json')).status, 401);
    const shared = await t.request('GET', '/openapi.json', { user: await t.user() });
    assert.equal(shared.status, 200);
    assert.ok(Object.keys(shared.body.paths).length > 500);
    assert.ok(!Object.keys(shared.body.paths).some((path) => path.startsWith('/api/admin')), 'never the administration');
  });
});
