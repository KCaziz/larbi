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
