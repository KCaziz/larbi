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

const COMMON_TABS = ['home', 'company', 'steer', 'documents', 'reports', 'risks', 'tools', 'watch', 'team'];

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
    // R41-05 (2026-12-09): the detailed journey, PAR-0142 to PAR-0154; 2026-12-26: and the import-export file.
    assert.deepEqual(fresh.etapes.map((s) => s.key), ['espace', 'import', 'ventes', 'importexport', 'resultat', 'ratios', 'tresorerie', 'bfr', 'budget', 'projets', 'risques', 'factures', 'financement', 'passeport']);
    assert.equal(fresh.etapes.find((s) => s.key === 'projets').tab, 'projects', 'the financial projects open the projects');
    assert.deepEqual([fresh.faites, fresh.total, fresh.termine], [0, 14, false]);
    assert.equal(fresh.etapes.find((s) => s.key === 'importexport').tab, 'trade', 'the import-export file opens the operations');

    const ticked = await call('PUT', '/parcours/etapes/import', { done: true });
    assert.equal(ticked.status, 200);
    assert.equal(ticked.body.etapes.find((s) => s.key === 'import').done, true);
    assert.equal(ticked.body.faites, 1);
    assert.equal((await call('PUT', '/parcours/etapes/import', { done: false })).body.faites, 0);
    assert.equal((await call('PUT', '/parcours/etapes/inconnue', { done: true })).status, 404);
    assert.equal((await call('PUT', '/parcours/etapes/espace', { done: 'oui' })).status, 400);

    for (const key of fresh.etapes.map((s) => s.key)) await call('PUT', `/parcours/etapes/${key}`, { done: true });
    assert.equal((await call('GET', '/parcours')).body.termine, true);

    const reader = await t.adult();
    await t.prisma.finOrganizationMember.create({ data: { businessId, userId: reader.id, email: reader.email, role: 'reader', status: 'active', acceptedAt: new Date() } });
    assert.equal((await call('GET', '/parcours', undefined, reader)).status, 200);
    assert.equal((await call('PUT', '/parcours/etapes/espace', { done: false }, reader)).status, 403);
  });

  test('the Commerce international guide leads to the file of an operation (2026-12-26)', () => {
    const keys = PUBLIC_JOURNEYS['PUB-09'].map((s) => s.key);
    // The stages of 09_PARCOURS, in their order, and the four of the file among them.
    assert.deepEqual(keys, ['operation', 'dossier', 'partenaire', 'socle', 'incoterms', 'paiement', 'exposition', 'change', 'transport', 'banque', 'reglements', 'douane', 'marge', 'risques', 'cloture', 'pilotage']);
    for (const publicKey of ['PUB-06', 'PUB-07']) assert.ok(PUBLIC_JOURNEYS[publicKey].some((s) => s.key === 'importexport' && s.tab === 'trade'), publicKey);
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
