import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { PUBLIC_JOURNEYS } from '../../src/constants/finPublicJourneys.js';
import { PUBLIC_MODULES } from '../../src/constants/finPublicModules.js';

// R22-03 (2026-12-08): each professional public's start guide (tab 09_PARCOURS).

let t;
before(async () => {
  t = await boot({ subscribers: true });
});
beforeEach(() => t.reset());
after(() => t.close());

const COMMON_TABS = ['company', 'steer', 'documents', 'reports', 'risks'];

describe('R22-03 — the journey of each professional public', () => {
  test('every step leads to a part its public has', () => {
    for (const [publicKey, steps] of Object.entries(PUBLIC_JOURNEYS)) {
      assert.equal(new Set(steps.map((s) => s.key)).size, steps.length, `${publicKey}: duplicate step`);
      for (const step of steps) assert.ok(COMMON_TABS.includes(step.tab) || PUBLIC_MODULES[publicKey].includes(step.tab), `${publicKey}.${step.key} → ${step.tab}`);
    }
    assert.equal(PUBLIC_JOURNEYS['PUB-03'], undefined, 'the Start-uppeur keeps its creation path');
  });

  test('a PME reads its journey, ticks a step, a reader cannot tick', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const businessId = created.body.entreprise.id;
    const headers = { 'X-Organisation': businessId };
    const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });

    const fresh = (await call('GET', '/parcours')).body;
    assert.deepEqual(fresh.etapes.map((s) => s.key), ['fiche', 'importer', 'analyser', 'financer', 'projets', 'cloturer']);
    assert.deepEqual([fresh.faites, fresh.total, fresh.termine], [0, 6, false]);

    const ticked = await call('PUT', '/parcours/etapes/importer', { done: true });
    assert.equal(ticked.status, 200);
    assert.equal(ticked.body.etapes.find((s) => s.key === 'importer').done, true);
    assert.equal(ticked.body.faites, 1);
    assert.equal((await call('PUT', '/parcours/etapes/importer', { done: false })).body.faites, 0);
    assert.equal((await call('PUT', '/parcours/etapes/inconnue', { done: true })).status, 404);
    assert.equal((await call('PUT', '/parcours/etapes/fiche', { done: 'oui' })).status, 400);

    for (const key of fresh.etapes.map((s) => s.key)) await call('PUT', `/parcours/etapes/${key}`, { done: true });
    assert.equal((await call('GET', '/parcours')).body.termine, true);

    const reader = await t.adult();
    await t.prisma.finOrganizationMember.create({ data: { businessId, userId: reader.id, email: reader.email, role: 'reader', status: 'active', acceptedAt: new Date() } });
    assert.equal((await call('GET', '/parcours', undefined, reader)).status, 200);
    assert.equal((await call('PUT', '/parcours/etapes/fiche', { done: false }, reader)).status, 403);
  });

  test('a start-upper has no journey here (its creation path is its home)', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Idée', currency: 'DZD', publicKey: 'PUB-03' } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const journey = (await t.request('GET', '/fin/entreprise/parcours', { user: owner, headers })).body;
    assert.deepEqual([journey.etapes, journey.total, journey.termine], [[], 0, false]);
  });
});
