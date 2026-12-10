import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R42-04 (2026-12-10): the « Démarches » of the auto-entrepreneur (ECR-0036 to ECR-0038, ECR-0201) — a checklist it
// validates by hand, the activity it declares (never confirmed: no official list is loaded) and its card's dates.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function organisation(publicKey) {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: `Org ${publicKey}`, currency: 'DZD', publicKey } });
  assert.equal(created.status, 201);
  const headers = { 'X-Organisation': created.body.entreprise.id };
  return (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
}
const reason = (response) => response.body?.error?.details?.reason;
const inDays = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

describe('R42-04 — the formalities of an auto-entrepreneur', () => {
  test('steps ticked by hand with their date, the activity stays declared, the card warns before it ends', async () => {
    const call = await organisation('PUB-02');
    const empty = (await call('GET', '/demarches')).body;
    assert.equal(empty.total, 6);
    assert.equal(empty.faites, 0);
    assert.equal(empty.carte.statut, 'absente');
    assert.equal(empty.listeOfficielle, false);

    const step = await call('PUT', '/demarches/etapes/depot', { done: true });
    assert.equal(step.status, 200);
    assert.equal(step.body.faites, 1);
    assert.match(step.body.etapes.find((s) => s.key === 'depot').faiteLe, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal((await call('PUT', '/demarches/etapes/inconnue', { done: true })).status, 404);

    const saved = await call('PUT', '/demarches', { residence: 'resident', activite: { code: '  ', intitule: 'Développement web' }, carte: { delivreeLe: inDays(-300), expireLe: inDays(30) } });
    assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 300));
    assert.equal(saved.body.activite.statut, 'declaree');
    assert.equal(saved.body.carte.statut, 'expire_bientot');
    assert.equal(saved.body.carte.joursRestants, 30);
    assert.equal(saved.body.faites, 1, 'saving the profile keeps the ticked steps');

    assert.equal((await call('PUT', '/demarches', { carte: { delivreeLe: inDays(10), expireLe: inDays(5) } })).body.error.details.reason, 'cardEndsBeforeIssue');
    assert.equal((await call('PUT', '/demarches', { carte: { expireLe: inDays(-1) } })).body.carte.statut, 'expiree');

    const undone = await call('PUT', '/demarches/etapes/depot', { done: false });
    assert.equal(undone.body.faites, 0);
  });

  test('another public has no formalities screen', async () => {
    const call = await organisation('PUB-06');
    const refused = await call('GET', '/demarches');
    assert.equal(refused.status, 403);
    assert.equal(reason(refused), 'moduleNotForPublic');
  });
});
