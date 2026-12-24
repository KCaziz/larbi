import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R60-8 (SRV-0142, 0164): the follow-up of a session leaves the institution as a pseudonymised file, never below the
// anonymity threshold; a learner who withdraws leaves the follow-up.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp() {
  const admin = await t.admin();
  const manager = await t.adult();
  const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Université', kind: 'institution', licences: 0, anonymityThreshold: 2 } })).body.espace;
  await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: manager.email } });
  const base = `/fin/partenaire/espaces/${space.id}`;
  const ok = async (method, path, json, user = manager) => {
    const res = await t.request(method, `${base}${path}`, { user, json });
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  const program = (await ok('POST', '/programmes', { name: 'Gestion', startsAt: '2026-11-01', milestones: [] })).programme;
  const cohort = (await ok('POST', `/programmes/${program.id}/cohortes`, { name: 'Promo 1' })).cohorte;
  const session = (await ok('POST', '/sessions', { cohortId: cohort.id, title: 'Séance 1', trainerName: 'M. Benali', startsAt: '2026-12-01T09:00:00.000Z', endsAt: '2026-12-01T11:00:00.000Z' })).sessions[0];
  return { manager, base, ok, cohort, session };
}

describe('pseudonymised follow-up of a session', () => {
  test('refused below the threshold; then a code per participant, no e-mail, the same code each time; a withdrawal leaves the file', async () => {
    const { manager, base, ok, cohort, session } = await setUp();
    const a = await t.adult();
    const b = await t.adult();
    await ok('POST', `/cohortes/${cohort.id}/invitations`, { emails: [a.email, b.email] });
    const answer = async (user, step) => {
      const [inv] = (await t.request('GET', '/fin/mes-cohortes', { user })).body.cohortes;
      return t.request('POST', `/fin/mes-cohortes/${inv.id}/${step}`, { user });
    };
    const file = () => t.request('GET', `${base}/sessions/${session.id}/suivi.csv`, { user: manager });

    assert.equal((await answer(a, 'accepter')).status, 200);
    const small = await file();
    assert.equal(small.status, 422);
    assert.equal(small.body.error.details.reason, 'groupTooSmall');
    assert.equal(small.body.error.details.threshold, 2);

    assert.equal((await answer(b, 'accepter')).status, 200);
    const sheet = (await ok('GET', '/sessions')).sessions[0].feuille;
    await ok('PUT', `/sessions/${session.id}/presence`, { memberId: sheet[0].memberId, present: true });
    const first = await file();
    assert.equal(first.status, 200);
    assert.match(first.headers.get('content-type'), /text\/csv/);
    const text = first.text ?? String(first.body);
    assert.ok(!text.includes(a.email) && !text.includes(b.email), 'no e-mail in the file');
    const lines = text.replace(/^\uFEFF/, '').trim().split('\r\n');
    assert.equal(lines.length, 3);
    assert.equal(lines[0], 'Participant;Présence;Formation commencée;Formation terminée;Score du quiz (%)');
    assert.ok(lines.slice(1).every((l) => /^P-[0-9A-F]{8};/.test(l)));
    assert.equal(lines.filter((l) => l.includes(';oui;')).length, 1, 'one present, the other not marked');
    assert.equal(lines.slice(1).filter((l) => l.split(';')[1] === '').length, 1);
    assert.equal((await file()).text ?? String((await file()).body), text, 'the same codes on every export');

    assert.ok([403, 404].includes((await t.request('GET', `${base}/sessions/${session.id}/suivi.csv`, { user: await t.adult() })).status), 'a third party gets no file');

    // A learner who withdraws leaves the follow-up; the group falls under the threshold again.
    const bMember = (await t.prisma.finPartnerCohortMember.findFirst({ where: { userId: b.id } })).id;
    await ok('PUT', `/sessions/${session.id}/presence`, { memberId: bMember, present: true });
    assert.equal((await answer(b, 'refuser')).status, 200);
    assert.equal((await file()).status, 422);
    // SRV-0163 / SRV-0164 (24/12): leaving deletes the institution's marks on the person and cuts the link to the account.
    assert.equal(await t.prisma.finInstitutionAttendance.count({ where: { memberId: bMember } }), 0);
    assert.equal((await t.prisma.finPartnerCohortMember.findUnique({ where: { id: bMember } })).userId, null);
  });
});

// SRV-0026, SRV-0100, SRV-0142 (2026-12-24): across cohorts, a small cohort is a masked cell left out of the total;
// an employer reads only the cohorts opened to it, and only their aggregates.
describe('cohorts across the institution and for an employer', () => {
  test('synthesis without the masked cohort; an employer sees an opened cohort only, as aggregates', async () => {
    const { manager, base, ok, cohort, session } = await setUp();
    const program = (await ok('POST', '/programmes', { name: 'Export', startsAt: '2026-11-01', milestones: [] })).programme;
    const small = (await ok('POST', `/programmes/${program.id}/cohortes`, { name: 'Promo 2' })).cohorte;
    const [a, b, c] = [await t.adult(), await t.adult(), await t.adult()];
    await ok('POST', `/cohortes/${cohort.id}/invitations`, { emails: [a.email, b.email] });
    await ok('POST', `/cohortes/${small.id}/invitations`, { emails: [c.email] });
    for (const user of [a, b, c]) {
      const invitations = (await t.request('GET', '/fin/mes-cohortes', { user })).body.cohortes;
      for (const inv of invitations) await t.request('POST', `/fin/mes-cohortes/${inv.id}/accepter`, { user });
    }
    const sheet = (await ok('GET', '/sessions')).sessions[0].feuille;
    await ok('PUT', `/sessions/${session.id}/presence`, { memberId: sheet[0].memberId, present: true });
    await ok('PUT', `/sessions/${session.id}/presence`, { memberId: sheet[1].memberId, present: false });

    const synthesis = await ok('GET', '/cohortes/synthese');
    const big = synthesis.cohortes.find((x) => x.id === cohort.id);
    assert.deepEqual([big.participants, big.tauxPresence], [2, 0.5]);
    const masked = synthesis.cohortes.find((x) => x.id === small.id);
    assert.deepEqual([masked.masque, masked.participants, masked.raison], [true, null, 'sousSeuil']);
    assert.equal(synthesis.ensemble.participants, 2, 'the masked cohort is left out of the total');
    assert.equal(synthesis.cohortesMasquees, 1);

    // An employer: its owner's address names it; nothing before the opening, aggregates after, nothing after the withdrawal.
    const employer = await t.adult();
    const org = (await t.request('POST', '/fin/entreprise', { user: employer, json: { name: 'Employeur SA', currency: 'DZD' } })).body.entreprise;
    const asEmployer = (path) => t.request('GET', `/fin/entreprise${path}`, { user: employer, headers: { 'X-Organisation': org.id } });
    const first = await asEmployer("/cohortes"); assert.deepEqual(first.body.cohortes, [], JSON.stringify(first.body).slice(0, 300));
    assert.equal((await t.request('POST', `${base}/cohortes/${cohort.id}/employeurs`, { user: manager, json: { email: 'personne@exemple.dz' } })).body.error.details.reason, 'employerNotFound');
    const access = await ok('POST', `/cohortes/${cohort.id}/employeurs`, { email: employer.email });
    await ok('POST', `/cohortes/${small.id}/employeurs`, { email: employer.email });
    const seen = (await asEmployer('/cohortes')).body.cohortes;
    assert.equal(seen.length, 2);
    const open = seen.find((x) => x.id === cohort.id);
    assert.equal(open.participants, 2);
    assert.ok(!JSON.stringify(seen).includes(a.email) && !JSON.stringify(seen).includes('memberId'), 'no person, only aggregates');
    assert.equal(seen.find((x) => x.id === small.id).masque, true, 'a small cohort stays masked for the employer');
    // Another organisation sees nothing; a third person cannot open a cohort of this institution.
    const stranger = await t.adult();
    const other = (await t.request('POST', '/fin/entreprise', { user: stranger, json: { name: 'Autre', currency: 'DZD' } })).body.entreprise;
    assert.deepEqual((await t.request('GET', '/fin/entreprise/cohortes', { user: stranger, headers: { 'X-Organisation': other.id } })).body.cohortes, []);
    assert.ok([403, 404].includes((await t.request('POST', `${base}/cohortes/${cohort.id}/employeurs`, { user: stranger, json: { email: stranger.email } })).status));
    await ok('DELETE', `/cohortes/${cohort.id}/employeurs/${access.acces.id}`);
    assert.deepEqual((await asEmployer('/cohortes')).body.cohortes.map((x) => x.id), [small.id]);
  });
});
