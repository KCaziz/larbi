import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { stageAndLabel, prospectConversion, pilotProgress, sprintVelocity, projectTaskIndicators } from '../../src/utils/startupIndicatorRules.js';

// QUESTIONS_AU_CLIENT points 10 to 13 (validated 2026-12-22): stage and label, prospects converted, pilot progress, sprint velocity.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const D = (s) => new Date(`${s}T12:00:00.000Z`);

describe('the rules of the four indicators', () => {
  test('stage and label; no stage is « non calculé »', () => {
    assert.deepEqual(stageAndLabel('mvp', { actif: true, finLe: '2030-03-01', annees: 4 }), { stade: 'mvp', label: { actif: true, finLe: '2030-03-01' }, calcule: true });
    assert.equal(stageAndLabel(null, null).calcule, false);
    assert.deepEqual(stageAndLabel(null, null).label, { actif: false, finLe: null });
  });

  test('prospects converted: 4 created in the period, 1 invoiced → 25 %; an invoice before the prospect day does not count', () => {
    const prospects = [
      { id: 'a', prospectAt: D('2026-03-01') },
      { id: 'b', prospectAt: D('2026-04-01') },
      { id: 'c', prospectAt: D('2026-05-01') },
      { id: 'd', prospectAt: D('2026-06-01') },
      { id: 'e', prospectAt: D('2025-06-01') },
    ];
    const first = new Map([['a', D('2026-03-10')], ['b', D('2026-03-15')], ['e', D('2026-02-01')]]);
    assert.deepEqual(prospectConversion(prospects, first, D('2026-01-01'), D('2026-12-31')), { prospects: 4, convertis: 1, taux: 0.25 });
    assert.equal(prospectConversion([], first, D('2026-01-01'), D('2026-12-31')).taux, null);
  });

  test('pilot progress: 3 done out of 4, a cancelled step not counted → 75 %', () => {
    const r = pilotProgress([{ status: 'done' }, { status: 'done' }, { status: 'done' }, { status: 'open' }, { status: 'cancelled' }]);
    assert.deepEqual(r, { terminees: 3, total: 4, taux: 0.75 });
    assert.equal(pilotProgress([{ status: 'cancelled' }]).taux, null);
  });

  test('sprint velocity: 3 sprints of 2 weeks with 4, 2 and 0 steps → 2; younger than a sprint → « non calculé »', () => {
    const now = D('2026-12-23');
    const done = [D('2026-12-22'), D('2026-12-20'), D('2026-12-15'), D('2026-12-10'), D('2026-12-05'), D('2026-11-30'), D('2026-11-01')];
    const r = sprintVelocity(done, now, D('2025-01-01'));
    assert.deepEqual(r.sprints.map((s) => s.terminees), [4, 2, 0]);
    assert.equal(r.velocite, 2);
    const young = sprintVelocity(done, now, D('2026-12-15'));
    assert.deepEqual(young, { sprints: [], velocite: null });
    assert.equal(sprintVelocity(done, now, D('2026-11-30')).sprints.length, 1, 'only the sprint after the creation counts');
  });
});

describe('the indicators through the API', () => {
  test('a declared stage, a prospect and a step done show up; a supplier cannot be a prospect', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Jeune pousse', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
    assert.equal((await call('PUT', '/stade', { stage: 'prototype' })).status, 200);
    assert.equal((await call('PUT', '/stade', { stage: 'licorne' })).status, 400);
    const client = await call('POST', '/tiers', { kind: 'client', name: 'Prospect SARL' });
    const supplier = await call('POST', '/tiers', { kind: 'supplier', name: 'Fournisseur SARL' });
    const idOf = (r) => (r.body.tiers ?? r.body.contact ?? r.body).id;
    const p = await call('PUT', `/tiers/${idOf(client)}/prospect`, { prospect: true });
    assert.equal(p.status, 200, JSON.stringify(p.body));
    assert.ok(p.body.prospectDepuis);
    const bad = await call('PUT', `/tiers/${idOf(supplier)}/prospect`, { prospect: true });
    assert.equal(bad.status, 422);
    assert.equal(bad.body.error.details.reason, 'notClientContact');
    const r = await call('GET', '/indicateurs-pilotage');
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.stadeLabel.stade, 'prototype');
    assert.equal(r.body.stadeLabel.label.actif, false);
    assert.deepEqual(r.body.prospectsConvertis, { prospects: 1, convertis: 0, taux: 0 });
    assert.equal(r.body.progressionPilotage.taux, null, 'no step yet: « non calculé »');
    assert.equal(r.body.velociteSprint.velocite, null, 'created today: younger than a sprint');
  });
});

describe('the same indicators on a project and in the copilot', () => {
  test('a project: weights are points; 3 of 5 points accepted → 60 %; 3 points in the last sprint, 0 before → 1', () => {
    const now = D('2026-12-23');
    const tasks = [
      { status: 'accepted', weight: 2, acceptedAt: D('2026-12-20') },
      { status: 'accepted', weight: 1, acceptedAt: D('2026-12-15') },
      { status: 'doing', weight: 2, acceptedAt: null },
    ];
    const r = projectTaskIndicators(tasks, now, D('2026-01-01'));
    assert.equal(r.progression.taux, 0.6);
    assert.deepEqual(r.velocite.sprints.map((s) => s.points), [3, 0, 0]);
    assert.equal(r.velocite.points, 1);
    assert.equal(projectTaskIndicators([], now, D('2026-01-01')).progression.taux, null);
  });

  test('the routes answer: the project indicators and the copilot question', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Pousse', currency: 'DZD', publicKey: 'PUB-03' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
    const project = (await call('POST', '/projets', { name: 'MVP', nature: 'construction', budget: 1_000_000, currency: 'DZD' })).body.projet;
    const r = await call('GET', `/projets/${project.id}/indicateurs`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.progression.taux, null);
    assert.equal(r.body.velocite.points, null, 'a project created today is younger than a sprint');
    const bot = (await call('POST', '/copilote', { question: 'Où en est ma vélocité de sprint ?' })).body;
    assert.equal(bot.intent, 'steering', JSON.stringify(bot).slice(0, 300));
    assert.equal(bot.steering.velociteSprint.velocite, null);
  });
});

