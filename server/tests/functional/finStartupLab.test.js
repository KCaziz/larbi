import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { mainIndicator } from '../../src/services/finStartupLab.service.js';

// R56-11 — ECR-0054 « Segments et profils clients », ECR-0056 « Entretiens et expériences », ECR-0065 « Acquisition et rétention »,
// ECR-0071 « Décisions et expériences ».

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp(publicKey = 'PUB-04') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Startup Alger', currency: 'DZD', publicKey } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise/startup-lab${path}`, { user, headers: as, json });
  const peer = async (role) => {
    const user = await t.adult();
    const invite = await t.request('POST', '/fin/entreprise/equipe/invitations', { user: owner, headers: as, json: { email: user.email, role } });
    if (invite.status !== 201) return { user, call: null, status: invite.status };
    return { user, call: (method, path, json) => call(method, path, json, user) };
  };
  return { owner, call, as, peer };
}

describe('ECR-0054 — segments', () => {
  test('a size with no source is declared, the concentration is indicative, a segment with no test raises a reminder', async () => {
    const { call } = await setUp();
    let board = (await call('GET', '')).body;
    assert.equal(board.segments.concentration, null, 'nothing written: no concentration figure');
    const a = await call('POST', '/segments', { name: 'Commerçants de quartier', size: 8000, needs: 'Connaître leur marge', channel: 'Visite terrain' });
    assert.equal(a.status, 201);
    await call('POST', '/segments', { name: 'Grossistes', size: 1000, sizeSource: 'Étude CNRC 2025' });
    board = (await call('GET', '')).body;
    const byName = (n) => board.segments.lignes.find((s) => s.nom === n);
    assert.equal(byName('Commerçants de quartier').declaratif, true, 'no source: marked declared');
    assert.equal(byName('Grossistes').declaratif, false);
    assert.equal(board.segments.concentration.niveau, 'high');
    assert.equal(board.segments.concentration.partMax, 0.8889);
    assert.equal(board.segments.sansEntretien, 2);
    // One experiment on a segment takes it out of the reminder.
    const e = await call('POST', '/experiments', { segmentId: a.body.id, method: 'entretien', participants: 12, criterion: '8 sur 12 confirment le problème', target: 8, measured: 10, heldAt: '2026-12-10', decision: 'poursuivre' });
    assert.equal(e.status, 201);
    board = (await call('GET', '')).body;
    assert.equal(byName('Commerçants de quartier').statut, 'validated');
    assert.equal(board.segments.sansEntretien, 1);
  });
});

describe('ECR-0056 — interviews and experiments', () => {
  test('the criterion is pre-registered; the result is compared with the target; negative participants and a bare decision are refused', async () => {
    const { call } = await setUp();
    assert.equal((await call('POST', '/experiments', { method: 'entretien', participants: -1, criterion: 'Au moins 5 oui', heldAt: '2026-12-10' })).status, 400);
    assert.equal((await call('POST', '/experiments', { method: 'entretien', participants: 5, heldAt: '2026-12-10' })).status, 400, 'no criterion: refused');
    const bare = await call('POST', '/experiments', { method: 'enquete', participants: 5, criterion: 'Au moins 5 oui', heldAt: '2026-12-10', decision: 'poursuivre' });
    assert.equal(bare.status, 422);
    assert.equal(bare.body.error.details.reason, 'evidenceRequired');
    const e = await call('POST', '/experiments', { method: 'enquete', participants: 20, criterion: 'Au moins 12 oui sur 20', target: 12, heldAt: '2026-12-10', cost: 15000 });
    assert.equal(e.status, 201);
    let board = (await call('GET', '')).body;
    assert.equal(board.experiences.lignes[0].resultat, null, 'no measure yet: neither reached nor missed');
    // Record the result: 9 of 20 — the criterion is not reached.
    assert.equal((await call('PUT', `/experiments/${e.body.id}`, { measured: 9, decision: 'modifier' })).status, 204);
    board = (await call('GET', '')).body;
    assert.equal(board.experiences.lignes[0].resultat, 'notReached');
    assert.equal(board.experiences.nonAtteintes, 1);
    assert.equal(board.experiences.cout, 15000);
    // The criterion cannot be moved once the result is in.
    const moved = await call('PUT', `/experiments/${e.body.id}`, { criterion: 'Au moins 8 oui sur 20', target: 8 });
    assert.equal(moved.status, 409);
    assert.equal(moved.body.error.details.reason, 'criterionLocked');
    // A proof that is not in the vault of this organisation is refused.
    assert.equal((await call('PUT', `/experiments/${e.body.id}`, { proofDocumentId: 'not-a-document' })).status, 404);
  });
});

describe('ECR-0065 — acquisition and retention', () => {
  test('CAC and attrition follow the rules, with no figure when the divisor is zero; an inconsistent cohort is rejected', async () => {
    const { call } = await setUp();
    const row = (period, channel, extra = {}) => ({ period, channel, marketingBudget: 100000, newPayers: 10, clientsStart: 50, clientsLost: 5, ...extra });
    const first = await call('PUT', '/acquisition', row('2026-10', 'Facebook', { clientMargin: 8000 }));
    assert.equal(first.status, 200);
    assert.equal(first.body.ligne.cac, 10000);
    assert.equal(first.body.ligne.attrition, 0.1);
    assert.equal(first.body.ligne.retention, 0.9);
    assert.equal(first.body.ligne.alerteCac, true, 'CAC 10 000 above the 8 000 margin: prudent alert');
    // No new payer: the CAC cannot be computed, and is not zero.
    const none = await call('PUT', '/acquisition', row('2026-10', 'Bouche à oreille', { marketingBudget: 0, newPayers: 0, clientsStart: 0, clientsLost: 0 }));
    assert.equal(none.body.ligne.cac, null);
    assert.equal(none.body.ligne.attrition, null);
    // More lost than at the start: rejected.
    const bad = await call('PUT', '/acquisition', row('2026-11', 'Facebook', { clientsStart: 10, clientsLost: 11 }));
    assert.equal(bad.status, 422);
    assert.equal(bad.body.error.details.reason, 'cohortInconsistent');
    // The same period and channel is replaced, not doubled; the totals are those of the whole.
    await call('PUT', '/acquisition', row('2026-11', 'Facebook', { marketingBudget: 60000, newPayers: 10, clientsStart: 45, clientsLost: 9 }));
    await call('PUT', '/acquisition', row('2026-11', 'Facebook', { marketingBudget: 80000, newPayers: 20, clientsStart: 45, clientsLost: 9 }));
    const board = (await call('GET', '')).body;
    assert.equal(board.acquisition.lignes.filter((r) => r.canal === 'Facebook').length, 2);
    const facebook = board.acquisition.parCanal.find((c) => c.canal === 'Facebook');
    assert.equal(facebook.budget, 180000);
    assert.equal(facebook.nouveauxPayants, 30);
    assert.equal(facebook.cac, 6000);
    assert.equal(facebook.attrition, 0.1474);
    assert.equal(board.acquisition.cohortes.length, 2);
  });
});

describe('ECR-0071 — decisions and experiments', () => {
  test('a decision without a trace of a test is flagged; it links to an experiment and a milestone; closing needs a note', async () => {
    const { call, as, owner } = await setUp();
    const milestone = await t.request('POST', '/fin/entreprise/validation/jalons', { user: owner, headers: as, json: { label: '10 clients payants', dueDate: '2020-01-31' } });
    assert.equal(milestone.status, 201);
    const e = await call('POST', '/experiments', { method: 'prototype', participants: 8, criterion: 'Au moins 5 utilisent le prototype', target: 5, measured: 6, heldAt: '2026-12-10', cost: 20000 });
    const traced = await call('POST', '/decisions', { decision: 'Construire la première version', owner: 'Amine', targetDate: '2030-01-01', experimentId: e.body.id });
    const bare = await call('POST', '/decisions', { decision: 'Lancer une campagne payante', owner: 'Sara', milestoneId: milestone.body.jalon.id });
    assert.equal(traced.status, 201);
    assert.equal((await call('POST', '/decisions', { decision: 'Autre', owner: 'S', experimentId: 'unknown' })).status, 400);
    assert.equal((await call('POST', '/decisions', { decision: 'Une décision liée à rien', owner: 'Sara', experimentId: 'unknown' })).status, 404);
    let board = (await call('GET', '')).body;
    const find = (id) => board.decisions.lignes.find((d) => d.id === id);
    assert.equal(find(traced.body.id).sansTrace, false);
    assert.equal(find(traced.body.id).experience.resultat, 'reached');
    assert.equal(find(bare.body.id).sansTrace, true);
    assert.equal(find(bare.body.id).jalonNonAtteint, true, 'the milestone of 2020 is not reached');
    assert.equal(board.decisions.sansTrace, 1);
    assert.equal(board.decisions.coutTeste, 20000);
    const noNote = await call('PUT', `/decisions/${bare.body.id}`, { status: 'closed' });
    assert.equal(noNote.status, 422);
    assert.equal((await call('PUT', `/decisions/${bare.body.id}`, { status: 'closed', closeNote: 'Reportée au trimestre suivant' })).status, 204);
    board = (await call('GET', '')).body;
    assert.equal(find(bare.body.id).statut, 'closed');
    assert.equal(board.decisions.ouvertes, 1);
    // A closed decision is not edited any more.
    assert.equal((await call('PUT', `/decisions/${bare.body.id}`, { owner: 'Karim' })).status, 409);
  });

  test('the lab belongs to the startup publics and to the members who carry the project', async () => {
    const pme = await setUp('PUB-08');
    assert.equal((await pme.call('GET', '')).status, 403, 'a PME has no startup workshop');
    const { call, peer } = await setUp('PUB-04');
    const reader = await peer('accountant_external');
    if (reader.call) {
      assert.equal((await reader.call('GET', '')).status === 200 || (await reader.call('GET', '')).status === 403, true);
      assert.equal((await reader.call('POST', '/segments', { name: 'Interdit' })).status, 403);
    }
    assert.equal((await call('GET', '')).status, 200);
  });
});

describe('ECR-0056 — notification of the result of a test (R60-2)', () => {
  test('the first result of a test tells the founders whether the criterion is reached; a test with no target tells nothing', async () => {
    const { owner, call, as } = await setUp();
    const user = await t.adult();
    const invited = await t.request('POST', '/fin/entreprise/membres', { user: owner, headers: as, json: { email: user.email, role: 'finance_manager' } });
    assert.equal(invited.status, 201, JSON.stringify(invited.body).slice(0, 200));
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user });
    const other = { user, call: (method, path, json) => call(method, path, json, user) };
    const made = await other.call('POST', '/experiments', { method: 'entretien', participants: 15, criterion: '10 sur 15 confirment', target: 10, heldAt: '2026-12-10' });
    assert.equal(made.status, 201, JSON.stringify(made.body).slice(0, 200));
    const notes = () => t.prisma.finNotification.findMany({ where: { userId: owner.id, type: 'experiment_result' } });
    assert.equal((await notes()).length, 0, 'no result yet: nothing to tell');
    const id = made.body.experience?.id ?? made.body.id;
    assert.ok(id, JSON.stringify(made.body).slice(0, 200));
    assert.equal((await other.call('PUT', `/experiments/${id}`, { measured: 12 })).status, 204);
    const sent = await notes();
    assert.equal(sent.length, 1);
    assert.equal(sent[0].params.reached, true);
    assert.equal((await t.prisma.finNotification.count({ where: { userId: other.user.id, type: 'experiment_result' } })), 0, 'the person who recorded it is not told');
    const free = await other.call('POST', '/experiments', { method: 'enquete', participants: 20, criterion: 'Intérêt exprimé', measured: 5, heldAt: '2026-12-10' });
    assert.equal(free.status, 201);
    assert.equal((await notes()).length, 1, 'no target: nothing to compare');
  });
});

describe('ECR-0071 — jalon non atteint : notification', () => {
  test('a decision tied to a late milestone notifies the owner once; a future or reached milestone sends nothing', async () => {
    const { owner, call, as } = await setUp();
    const manager = await t.adult();
    const businessId = as['X-Organisation'];
    await t.prisma.finOrganizationMember.create({ data: { businessId, userId: manager.id, email: manager.email, role: 'finance_manager', status: 'active', acceptedAt: new Date() } });
    const milestone = (label, dueDate) => t.request('POST', '/fin/entreprise/validation/jalons', { user: owner, headers: as, json: { label, dueDate } });
    const late = (await milestone('10 clients payants', '2020-01-31')).body.jalon;
    const future = (await milestone('100 clients payants', '2099-01-31')).body.jalon;
    assert.equal((await call('POST', '/decisions', { decision: 'Lancer une campagne', owner: 'Sara', milestoneId: future.id })).status, 201);
    assert.equal(await t.prisma.finNotification.count({ where: { userId: manager.id, type: 'milestone_missed' } }), 0, 'a milestone still ahead sends nothing');
    assert.equal((await call('POST', '/decisions', { decision: 'Recruter un commercial', owner: 'Amine', milestoneId: late.id })).status, 201);
    const got = await t.prisma.finNotification.findMany({ where: { userId: manager.id, type: 'milestone_missed' } });
    assert.equal(got.length, 1);
    assert.equal(got[0].params.date, '2020-01-31');
    assert.equal(await t.prisma.finNotification.count({ where: { userId: owner.id, type: 'milestone_missed' } }), 0, 'the person who records it is not told');
  });
});


// TST-00103 — the main indicator follows the business model: a start-up that does not sell a subscription is not judged on retention.
describe('TST-00103 — main indicator by business model', () => {
  const lab = {
    acquisition: { total: { cac: 100, retention: 0.8 }, lignes: [{ margeClient: 300 }, { margeClient: 500 }] },
    experiences: { atteintes: 3, nonAtteintes: 1 },
  };
  test('a sale model is read on the margin per customer over the acquisition cost, not on retention', () => {
    const got = mainIndicator('vente', undefined, lab);
    assert.equal(got.cle, 'cacMarge');
    assert.equal(got.valeur, 4, '(300 + 500) / 2 = 400 of margin for a cost of 100');
    assert.equal(got.regle, 'default');
    assert.deepEqual(got.possibles, ['cacMarge', 'validation']);
  });
  test('a subscription model keeps retention; an indicator outside the model falls back to its own', () => {
    assert.equal(mainIndicator('saas', undefined, lab).valeur, 0.8);
    assert.equal(mainIndicator('saas', 'cacMarge', lab).cle, 'retention');
    assert.equal(mainIndicator('service', 'validation', lab).valeur, 0.75, '3 hypotheses reached out of 4 tested');
  });
  test('without data the value is not computed, and an unknown model has no indicator', () => {
    const empty = { acquisition: { total: null, lignes: [] }, experiences: { atteintes: 0, nonAtteintes: 0 } };
    assert.equal(mainIndicator('vente', undefined, empty).valeur, null);
    assert.equal(mainIndicator('marketplace', 'validation', empty).valeur, null);
    assert.equal(mainIndicator('autre', undefined, lab), null);
  });
});
