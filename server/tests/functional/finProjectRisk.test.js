import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// ECR-0182 (2026-12-07): « Risques, incidents et arbitrages projet », common to every public.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp(publicKey = 'PUB-02') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Amine', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const businessId = created.body.entreprise.id;
  const headers = { 'X-Organisation': businessId };
  const as = (user) => (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });
  const call = as(owner);
  const okAs = (who) => async (method, path, json) => {
    const res = await who(method, path, json);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  const member = async (role) => {
    const user = await t.adult();
    await t.prisma.finOrganizationMember.create({ data: { businessId, userId: user.id, email: user.email, role, status: 'active', acceptedAt: new Date() } });
    return { user, call: as(user), ok: okAs(as(user)) };
  };
  return { owner, call, ok: okAs(call), member };
}

const risk = (extra = {}) => ({ scope: 'Chantier Bab Ezzouar', title: 'Retard de livraison du ciment', category: 'fournisseur', probability: 4, impact: 4, ownerName: 'Karim', ...extra });

describe('ECR-0182 — risks, incidents and arbitrations', () => {
  test('rated on the 5 × 5 scale; flagged without mitigation; actions; escalated, arbitrated, then closed', async () => {
    const { ok, call, owner, member } = await setUp();
    const staff = await member('collaborator');

    const created = (await staff.ok('POST', '/risques-projets', risk())).risque;
    // 4 × 4 = 16: high, and without any mitigation.
    assert.deepEqual([created.niveau, created.bande, created.sansMitigation], [16, 'high', true]);
    assert.equal((await call('POST', '/risques-projets', risk({ probability: undefined }))).status, 400, 'a risk needs its probability');

    const incident = (await ok('POST', '/risques-projets', { ...risk({ probability: undefined, impact: 3 }), kind: 'incident', title: 'Panne bétonnière', occurredAt: '2026-12-01T08:00:00.000Z' })).risque;
    assert.deepEqual([incident.probabilite, incident.niveau, incident.bande], [5, 15, 'high'], 'an incident happened: probability 5');
    assert.equal((await call('POST', '/risques-projets', { ...risk(), kind: 'incident' })).body.error.details.reason, 'occurredAtRequired');

    // The mitigation lowers nothing by itself; the re-rating does, from the version read.
    const rated = (await staff.ok('PUT', `/risques-projets/${created.id}`, { mitigation: 'Deuxième fournisseur consulté', probability: 2, version: created.version })).risque;
    assert.deepEqual([rated.niveau, rated.bande, rated.sansMitigation], [8, 'moderate', false]);
    assert.equal((await call('PUT', `/risques-projets/${created.id}`, { impact: 5, version: created.version })).body.error.details.reason, 'versionConflict');

    const withAction = (await staff.ok('POST', `/risques-projets/${created.id}/actions`, { label: 'Commander chez Lafarge', ownerName: 'Nadia', dueAt: '2026-01-10T08:00:00.000Z' })).risque;
    assert.equal(withAction.actions[0].enRetard, true);
    assert.deepEqual((await call('POST', `/risques-projets/${created.id}/cloturer`, { note: 'Livré' })).body.error.details, { reason: 'openActions', count: 1 });

    // Escalated by the collaborator: the owner is notified, only the owner or the finance manager decides.
    await staff.ok('POST', `/risques-projets/${created.id}/escalader`, { note: 'Le chantier attend, faut-il payer le surcoût ?' });
    assert.equal((await staff.call('POST', `/risques-projets/${created.id}/escalader`, { note: 'Encore' })).body.error.details.reason, 'escalationPending');
    assert.equal((await staff.call('POST', `/risques-projets/${created.id}/arbitrer`, { decision: 'Oui' })).status, 403);
    const notes = await t.prisma.finNotification.findMany({ where: { userId: owner.id, type: 'risk_escalated' } });
    assert.equal(notes.length, 1);
    let board = await ok('GET', '/risques-projets');
    assert.equal(board.synthese.escaladesEnAttente, 1);
    assert.equal(board.peutArbitrer, true);

    const decided = (await ok('POST', `/risques-projets/${created.id}/arbitrer`, { decision: 'Payer le surcoût de 5 %, plafonné' })).risque;
    assert.deepEqual([decided.escalade.enAttente, decided.arbitrage.decision], [false, 'Payer le surcoût de 5 %, plafonné']);
    assert.equal((await call('POST', `/risques-projets/${created.id}/arbitrer`, { decision: 'Bis' })).body.error.details.reason, 'nothingEscalated');

    await staff.ok('POST', `/risques-projets/${created.id}/actions/${withAction.actions[0].id}/faite`);
    const closed = (await staff.ok('POST', `/risques-projets/${created.id}/cloturer`, { note: 'Ciment livré le 5' })).risque;
    assert.equal(closed.statut, 'closed');
    assert.equal((await call('POST', `/risques-projets/${created.id}/actions`, { label: 'x', ownerName: 'y' })).body.error.details.reason, 'riskClosed');

    board = await ok('GET', '/risques-projets');
    assert.deepEqual([board.synthese.ouverts, board.synthese.incidentsOuverts, board.synthese.eleves, board.synthese.clos], [0, 1, 1, 1]);
    // The incident sits in the matrix at impact 3, probability 5.
    assert.equal(board.matrice.find((r) => r.impact === 3).cellules[4].nombre, 1);
    const log = await t.prisma.finOrganizationJournal.findMany({ where: { objectId: created.id }, orderBy: { createdAt: 'asc' } });
    assert.deepEqual(
      log.map((l) => l.action),
      ['projectrisk.created', 'projectrisk.updated', 'projectrisk.action', 'projectrisk.escalated', 'projectrisk.decided', 'projectrisk.action.done', 'projectrisk.closed'],
    );
  });

  test('every public has it; a reader reads, a storekeeper cannot write', async () => {
    for (const publicKey of ['PUB-01', 'PUB-07', 'PUB-10']) {
      const { ok } = await setUp(publicKey);
      assert.ok(Array.isArray((await ok('GET', '/risques-projets')).risques), publicKey);
    }
    const { ok, member } = await setUp();
    const created = (await ok('POST', '/risques-projets', risk())).risque;
    const reader = await member('reader');
    assert.equal((await reader.ok('GET', '/risques-projets')).risques.length, 1);
    assert.equal((await reader.ok('GET', '/risques-projets')).peutArbitrer, false);
    const keeper = await member('storekeeper');
    assert.equal((await keeper.call('POST', `/risques-projets/${created.id}/escalader`, { note: 'Pas mon rôle' })).status, 403);
  });
});
