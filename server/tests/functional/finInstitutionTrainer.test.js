import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// QUESTIONS_AU_CLIENT point 2 (2026-12-23): the « trainer » role of an institution. He sees only his own sessions, marks the
// attendance and reads the pseudonymised follow-up; programmes, courses, places and invitations are closed to him (server side).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

describe('formateur d’une institution', () => {
  test('ses séances seulement, la présence, le suivi anonymisé ; rien d’autre', async () => {
    const admin = await t.admin();
    const manager = await t.adult();
    const trainer = await t.adult();
    const otherTrainer = await t.adult();
    const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Université', kind: 'institution', licences: 0, anonymityThreshold: 2 } })).body.espace;
    const add = (u, role) => t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: u.email, role } });
    await add(manager);
    assert.equal((await add(trainer, 'trainer')).status, 201);
    assert.equal((await add(otherTrainer, 'trainer')).status, 201);
    const base = `/fin/partenaire/espaces/${space.id}`;
    const call = (user, method, path, json) => t.request(method, `${base}${path}`, { user, json });
    const ok = async (user, method, path, json) => {
      const res = await call(user, method, path, json);
      assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
      return res.body;
    };
    const program = (await ok(manager, 'POST', '/programmes', { name: 'Gestion', startsAt: '2026-11-01', milestones: [] })).programme;
    const cohort = (await ok(manager, 'POST', `/programmes/${program.id}/cohortes`, { name: 'Promo 1' })).cohorte;
    const day = '2026-12-01T09:00:00.000Z';
    const end = '2026-12-01T11:00:00.000Z';
    // The manager names the trainer who runs each session; a person who is not a trainer is refused.
    const refused = await call(manager, 'POST', '/sessions', { cohortId: cohort.id, title: 'Séance X', trainerName: 'M. X', trainerUserId: (await t.adult()).id, startsAt: day, endsAt: end });
    assert.equal(refused.status, 422);
    assert.equal(refused.body.error.details.reason, 'notATrainer');
    await ok(manager, 'POST', '/sessions', { cohortId: cohort.id, title: 'Séance 1', trainerName: 'Mme A', trainerUserId: trainer.id, startsAt: day, endsAt: end });
    const all = (await ok(manager, 'POST', '/sessions', { cohortId: cohort.id, title: 'Séance 2', trainerName: 'M. B', trainerUserId: otherTrainer.id, startsAt: day, endsAt: end })).sessions;
    assert.equal(all.length, 2, 'the manager sees every session');

    // The trainer sees his own session only.
    const mine = (await ok(trainer, 'GET', '/sessions')).sessions;
    assert.deepEqual(mine.map((s) => s.title), ['Séance 1']);
    const theirs = all.find((s) => s.title === 'Séance 2');
    assert.equal((await call(trainer, 'PUT', `/sessions/${theirs.id}/presence`, { memberId: '00000000-0000-4000-8000-000000000000', present: true })).status, 404, 'another trainer’s session does not exist for him');
    assert.equal((await call(trainer, 'GET', `/sessions/${theirs.id}/suivi.csv`)).status, 404);

    // He marks the attendance of his own session.
    const a = await t.adult();
    const b = await t.adult();
    await ok(manager, 'POST', `/cohortes/${cohort.id}/invitations`, { emails: [a.email, b.email] });
    for (const u of [a, b]) {
      const [inv] = (await t.request('GET', '/fin/mes-cohortes', { user: u })).body.cohortes;
      assert.equal((await t.request('POST', `/fin/mes-cohortes/${inv.id}/accepter`, { user: u })).status, 200);
    }
    const sheet = (await ok(trainer, 'GET', '/sessions')).sessions[0].feuille;
    assert.equal(sheet.length, 2);
    const marked = (await ok(trainer, 'PUT', `/sessions/${mine[0].id}/presence`, { memberId: sheet[0].memberId, present: true })).sessions;
    assert.equal(marked.length, 1, 'still only his own session');
    assert.equal((await call(trainer, 'GET', `/sessions/${mine[0].id}/suivi.csv`)).status, 200, 'the pseudonymised follow-up of his own session');

    // Everything else of the institution is closed to him.
    const closed = [
      ['GET', '/institution'],
      ['GET', '/places'],
      ['GET', '/formations'],
      ['POST', '/formations', { title: 'Cours', description: 'x' }],
      ['POST', '/programmes', { name: 'P', startsAt: '2026-11-01', milestones: [] }],
      ['POST', `/cohortes/${cohort.id}/invitations`, { emails: [(await t.adult()).email] }],
      ['PUT', `/sessions/${mine[0].id}`, { status: 'done' }],
      ['POST', '/sessions', { cohortId: cohort.id, title: 'Séance 3', trainerName: 'Moi', startsAt: day, endsAt: end }],
    ];
    for (const [method, path, json] of closed) {
      const res = await call(trainer, method, path, json);
      assert.equal(res.status, 403, `${method} ${path} → ${res.status}`);
      assert.equal(res.body.error.details.reason, 'trainerNotAllowed');
    }
  });
});
