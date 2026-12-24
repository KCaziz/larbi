import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { clearFlagCache } from '../../src/services/featureFlags.service.js';

// SRV-0165 (2026-12-24): a module switched off for a public (or all) is closed to its organisations, then open again; each
// change is versioned with who, when and why.

let t;
before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  clearFlagCache();
});
after(() => t.close());

describe('feature flags', () => {
  test('off for the public → refused and out of the menu; another public keeps it; on again → open; versioned history', async () => {
    const admin = await t.admin();
    const owner = await t.adult();
    const pme = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } })).body.entreprise.id;
    const call = (path, businessId) => t.request('GET', `/fin/entreprise${path}`, { user: owner, headers: { 'X-Organisation': businessId } });
    assert.equal((await call('/stock', pme)).status, 200);

    const flag = (json, user = admin) => t.request('PUT', '/admin/fonctionnalites', { user, json });
    assert.equal((await flag({ module: 'stock', publicKey: 'PUB-06', enabled: false, note: 'Correction en cours' }, owner)).status, 403, 'administrators only');
    assert.equal((await flag({ module: 'inconnu', enabled: false, note: 'x x x' })).status, 422);
    const off = await flag({ module: 'stock', publicKey: 'PUB-06', enabled: false, note: 'Correction en cours' });
    assert.equal(off.status, 200, JSON.stringify(off.body));
    assert.equal(off.body.drapeau.version, 1);

    const refused = await call('/stock', pme);
    assert.equal(refused.status, 403);
    assert.equal(refused.body.error.details.reason, 'moduleSwitchedOff');
    assert.equal((await flag({ module: 'stock', publicKey: 'PUB-06', enabled: false, note: 'encore' })).status, 409, 'nothing changes');

    const on = await flag({ module: 'stock', publicKey: 'PUB-06', enabled: true, note: 'Corrigé' });
    assert.equal(on.body.drapeau.version, 2);
    assert.equal((await call('/stock', pme)).status, 200);

    const list = (await t.request('GET', '/admin/fonctionnalites', { user: admin })).body;
    const row = list.drapeaux.find((d) => d.module === 'stock');
    assert.deepEqual(row.historique.map((h) => [h.version, h.actif, h.note]), [[2, true, 'Corrigé'], [1, false, 'Correction en cours']]);
    assert.ok(row.historique.every((h) => h.par === admin.id));
  });
});
