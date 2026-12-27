import '../helpers/setup-env.js';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import routes from '../../src/routes/index.js';
import { describeRoutes } from '../../src/services/openapi.service.js';

// SRV-0168 to SRV-0187 (2026-12-24): « services : transactions, validations, permissions, audit… » — every write of every
// space passes through a validation schema: a form has its own, an action (valider, clore, confirmer…) has one that keeps
// no field. The few exceptions are named here with the reason, so a new route without validation fails this test.
const EXCEPTIONS = [
  // A file is received by the upload middleware, which checks its type and size.
  /\/cover$/, /\/media$/, /\/blocks\/upload$/, /\/cloture\/:year(\(\\d\{4\}\))?\/preuves$/,
  // The schema depends on the simulator: it is picked per request from the registry that describes the form.
  /^\/api\/tools\/simulations\/:key$/, /^\/api\/tools\/fiscal-social\//,
  // Checked by the handler with its own schema (the invoice generator; the steps of a work order).
  /^\/api\/tools\/factures\//, /\/production\/ordres\/:id\/:step/,
  // A payment provider's notification: raw bytes, verified by signature before anything is read.
  /^\/api\/payments\/webhook\//,
];

describe('every write is validated', () => {
  test('a POST, PUT or PATCH has a body schema, or is a named exception', () => {
    const writes = describeRoutes(routes.stack, '/api').filter((r) => ['post', 'put', 'patch'].includes(r.method));
    assert.ok(writes.length > 600);
    const missing = writes.filter((r) => !r.body && !EXCEPTIONS.some((re) => re.test(r.path))).map((r) => `${r.method.toUpperCase()} ${r.path}`);
    assert.deepEqual(missing, []);
  });
});
