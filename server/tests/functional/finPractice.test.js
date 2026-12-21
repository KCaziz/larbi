import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R57-2 — ECR-0020 « Paramétrer mon exercice » (profession libérale).

let t;
let call;
let version;
before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Cabinet Dr', currency: 'DZD', publicKey: 'PUB-01' } });
  const headers = { 'X-Organisation': created.body.entreprise.id };
  version = created.body.entreprise.version;
  call = (method, path, json, user = owner, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user, headers: { ...headers, ...extra }, json });
});
after(() => t.close());

describe('ECR-0020 — profil de la pratique', () => {
  test('the missing steps are listed (the profession of the account counts as the specialty); each answer given leaves the list', async () => {
    let p = (await call('GET', '/pratique')).body;
    assert.equal(p.vierge, false, 'the account profession is already the specialty');
    assert.deepEqual(p.manquants, ['forme', 'wilaya', 'regime', 'debut']);
    assert.deepEqual(p.verificationManquante, ['orderNumber'], 'the order number of a regulated profession is missing');
    const saved = await call('PUT', '', { activity: 'Cardiologie', legalForm: 'profession_liberale', wilaya: '16 — Alger' }, undefined, { 'If-Match': String(version) });
    assert.ok(saved.status < 400, JSON.stringify(saved.body).slice(0, 200));
    await call('PUT', '/fiscalite/debut-activite', { startedAt: '2026-03-01' });
    p = (await call('GET', '/pratique')).body;
    assert.equal(p.vierge, false);
    assert.deepEqual(p.manquants, ['regime'], 'the regime is still not declared');
    assert.equal(p.regime.effectif, 'bnc', 'by its public, the regime is the BNC');
    assert.equal(p.regime.aValider, false);
  });

  test('a regime other than the usual one asks for a human check, and the calendar follows the regime', async () => {
    await call('PUT', '/fiscalite/regime', { regime: 'ifu' });
    const p = (await call('GET', '/pratique')).body;
    assert.equal(p.regime.declare, 'ifu');
    assert.equal(p.regime.habituel, 'bnc');
    assert.equal(p.regime.aValider, true);
    assert.ok(Array.isArray(p.obligations));
    assert.ok(p.obligations.length <= 6);
  });

  test('a stranger is refused', async () => {
    const stranger = await t.adult();
    assert.ok([403, 404].includes((await call('GET', '/pratique', undefined, stranger)).status));
  });
});
