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
});
