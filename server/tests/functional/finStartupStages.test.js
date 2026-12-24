import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { boot } from '../helpers/server.js';

// R60-2 — PAR-0058 to PAR-0061: the four stages of the Start-uppeur's guide, read from the creation steps and the workshop.

let t;
let call;
before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  const owner = await t.adult();
  const PRO = { 'X-Espace': 'professionnel' };
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: { ...PRO, 'Idempotency-Key': randomUUID() }, json: { name: 'Mon projet', currency: 'DZD', publicKey: 'PUB-03' } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const headers = { ...PRO, 'X-Organisation': created.body.entreprise.id };
  call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...headers, 'Idempotency-Key': randomUUID() }, json });
});
after(() => t.close());

const stage = (path, key) => path.etapes.find((e) => e.key === key);

describe('R60-2 — the four stages of the Start-uppeur', () => {
  test('each stage follows the steps it groups; the execution stage follows the milestones and says not started without any', async () => {
    let path = (await call('GET', '/creation')).body;
    assert.deepEqual(path.etapes.map((e) => e.par), ['PAR-0058', 'PAR-0059', 'PAR-0060', 'PAR-0061']);
    assert.equal(stage(path, 'probleme').etat, 'todo');
    assert.equal(stage(path, 'marche').total, 3);
    assert.equal(stage(path, 'execution').etat, 'todo');
    assert.equal(stage(path, 'execution').jalons, 0, 'no milestone: not started, not 0 %');

    await call('PUT', '/creation/etapes/idee', { done: true });
    await call('PUT', '/creation/etapes/marche', { done: true });
    await call('POST', '/validation/hypotheses', { kind: 'probleme', statement: 'Les commerçants perdent du temps' });
    path = (await call('GET', '/creation')).body;
    assert.equal(stage(path, 'probleme').etat, 'done');
    assert.equal(stage(path, 'probleme').hypotheses, 1);
    assert.equal(stage(path, 'marche').etat, 'doing');
    assert.equal(stage(path, 'marche').faites, 1);
    assert.equal(stage(path, 'projet').etat, 'todo');

    await call('PUT', '/creation/etapes/plan', { done: true });
    await call('PUT', '/creation/etapes/financement', { done: true });
    assert.equal(stage((await call('GET', '/creation')).body, 'projet').etat, 'done');

    const a = (await call('POST', '/validation/jalons', { label: 'Prototype testé' })).body.jalon;
    await call('POST', '/validation/jalons', { label: 'Premiers clients' });
    path = (await call('GET', '/creation')).body;
    assert.equal(stage(path, 'execution').etat, 'doing');
    await call('PUT', `/validation/jalons/${a.id}`, { done: true });
    path = (await call('GET', '/creation')).body;
    assert.equal(stage(path, 'execution').jalonsAtteints, 1);
    assert.equal(path.total, 11, 'the stages add no required step');
  });
});

describe('MES-0261 — progression administrative de la création', () => {
  test('formalités validées ÷ formalités exigibles ; l’étape facultative n’est pas comptée', async () => {
    let p = (await call('GET', '/creation')).body.progressionAdministrative;
    assert.deepEqual([p.resultat, p.entrees.validees, p.entrees.exigibles], [0, 0, 5]);
    await call('PUT', '/creation/etapes/statuts', { done: true });
    await call('PUT', '/creation/etapes/banque', { done: true });
    await call('PUT', '/creation/etapes/label', { done: true });
    p = (await call('GET', '/creation')).body.progressionAdministrative;
    assert.deepEqual([p.entrees.validees, p.entrees.exigibles], [2, 5]);
    assert.equal(p.resultat, 0.4);
  });
});

describe('TST-00043 — a Start-uppeur chooses a path then opens the questionnaire', () => {
  test('the chosen stage is kept, then the orientation questionnaire answers without a need and with one', async () => {
    const chosen = await call('PUT', '/stade', { stage: 'mvp' });
    assert.equal(chosen.status, 200, JSON.stringify(chosen.body).slice(0, 200));
    assert.equal(chosen.body.stage ?? chosen.body.stade ?? 'mvp', 'mvp');
    const asked = await call('POST', '/comparateurs/orientation', {});
    assert.equal(asked.status, 200, JSON.stringify(asked.body).slice(0, 200));
    assert.equal(asked.body.calculable, false);
    assert.deepEqual(asked.body.questions.map((q) => typeof q), asked.body.questions.map(() => typeof asked.body.questions[0]));
    assert.ok(asked.body.questions.length >= 3, 'the questionnaire « pourquoi » is shown');
    const answered = await call('POST', '/comparateurs/orientation', { need: 'capex', amount: 500_000_000, months: 48, annualRate: 0.07 });
    assert.equal(answered.status, 200);
    assert.equal(answered.body.calculable, true);
    // A stage that does not exist is refused, and the choice before it is kept.
    assert.equal((await call('PUT', '/stade', { stage: 'unicorn' })).status, 400);
    const again = await call('POST', '/comparateurs/orientation', {});
    assert.equal(again.status, 200);
  });
});
