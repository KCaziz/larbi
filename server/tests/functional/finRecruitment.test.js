import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// TST-00165 (2026-12-24): recruitment — a position to fill, its candidates, the stages, the hire that fills it.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  return { owner, call };
}

const POSITION = { title: 'Comptable', department: 'Finance', contract: 'cdi', openedAt: '2026-12-01' };

describe('TST-00165 — recruitment', () => {
  test('a position is opened, candidates apply, one is hired: the position is filled and the journal says each step', async () => {
    const { call } = await setUp();
    const opened = await call('POST', '/rh/postes', POSITION);
    assert.equal(opened.status, 201, JSON.stringify(opened.body));
    const id = opened.body.poste.id;
    assert.equal(opened.body.poste.status, 'open');
    const a = (await call('POST', `/rh/postes/${id}/candidats`, { fullName: 'Amel K.', note: 'CV reçu' })).body.candidat ?? null;
    const b = await call('POST', `/rh/postes/${id}/candidats`, { fullName: 'Yacine M.' });
    assert.equal(b.status, 201, JSON.stringify(b.body));
    const candidates = await t.prisma.finBusinessCandidate.findMany({ where: { vacancyId: id }, orderBy: { createdAt: 'asc' } });
    assert.equal(candidates.length, 2);
    assert.ok(candidates.every((c) => c.stage === 'applied'), 'everyone starts as applied');
    assert.ok(a === null || a.fullName);

    for (const stage of ['interview', 'offer']) {
      assert.equal((await call('PUT', `/rh/postes/${id}/candidats/${candidates[0].id}`, { stage })).status, 200);
    }
    assert.equal((await t.prisma.finBusinessVacancy.findUnique({ where: { id } })).status, 'open', 'an offer does not fill the position');
    assert.equal((await call('PUT', `/rh/postes/${id}/candidats/${candidates[1].id}`, { stage: 'rejected', note: 'profil trop junior' })).status, 200);
    assert.equal((await call('PUT', `/rh/postes/${id}/candidats/${candidates[0].id}`, { stage: 'hired' })).status, 200);
    assert.equal((await t.prisma.finBusinessVacancy.findUnique({ where: { id } })).status, 'filled', 'the hire fills the position');

    const overview = (await call('GET', '/rh')).body;
    assert.equal(overview.postes.find((p) => p.id === id).status, 'filled');
    const actions = (await t.prisma.finOrganizationJournal.findMany({ where: { objectId: id }, orderBy: { createdAt: 'asc' } })).map((j) => j.action);
    for (const expected of ['vacancy.opened', 'candidate.added', 'candidate.interview', 'candidate.offer', 'candidate.rejected', 'candidate.hired']) assert.ok(actions.includes(expected), `${expected} is in the journal`);
  });

  test('a filled or cancelled position takes no more candidate; a wrong stage or a stranger is refused', async () => {
    const { owner, call } = await setUp();
    const id = (await call('POST', '/rh/postes', POSITION)).body.poste.id;
    assert.equal((await call('PUT', `/rh/postes/${id}`, { status: 'cancelled' })).status, 200);
    const late = await call('POST', `/rh/postes/${id}/candidats`, { fullName: 'Trop tard' });
    assert.equal(late.status, 409);
    assert.equal(late.body.error.details.reason, 'vacancyClosed');

    const open = (await call('POST', '/rh/postes', { ...POSITION, title: 'Technicien' })).body.poste.id;
    const cand = (await call('POST', `/rh/postes/${open}/candidats`, { fullName: 'Nadir S.' })).body.candidat;
    const candidateId = cand?.id ?? (await t.prisma.finBusinessCandidate.findFirst({ where: { vacancyId: open } })).id;
    assert.equal((await call('PUT', `/rh/postes/${open}/candidats/${candidateId}`, { stage: 'promoted' })).status, 400);
    assert.equal((await call('PUT', `/rh/postes/${open}/candidats/${'00000000-0000-4000-8000-000000000000'}`, { stage: 'interview' })).status, 404);
    const stranger = await t.adult();
    assert.equal((await call('POST', `/rh/postes/${open}/candidats`, { fullName: 'X' }, stranger)).status, 404);
    assert.ok(owner);
  });

  test('a candidate’s record is removed on request; another organisation’s position is out of reach', async () => {
    const a = await setUp();
    const b = await setUp();
    const id = (await a.call('POST', '/rh/postes', POSITION)).body.poste.id;
    await a.call('POST', `/rh/postes/${id}/candidats`, { fullName: 'Lina B.' });
    const [candidate] = await t.prisma.finBusinessCandidate.findMany({ where: { vacancyId: id } });
    assert.equal((await b.call('DELETE', `/rh/postes/${id}/candidats/${candidate.id}`)).status, 404, 'not another organisation’s record');
    assert.equal((await a.call('DELETE', `/rh/postes/${id}/candidats/${candidate.id}`)).status, 200);
    assert.equal(await t.prisma.finBusinessCandidate.count({ where: { vacancyId: id } }), 0, 'the data is really gone');
    const removed = await t.prisma.finOrganizationJournal.findFirst({ where: { action: 'candidate.removed' } });
    assert.ok(removed, 'the removal itself is recorded, without the candidate’s name');
    assert.ok(!JSON.stringify(removed.details ?? {}).includes('Lina'));
  });
});
