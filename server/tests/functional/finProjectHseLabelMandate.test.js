import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { hseSummary } from '../../src/services/finProjectHse.service.js';
import { labelReminder } from '../../src/services/finLabelRequest.service.js';

// QUESTIONS_AU_CLIENT points 7, 8 and 9 (validated 2026-12-22): the HSE register, the label request and decision, and the
// firm's mandate limited to one project.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const now = new Date('2026-12-23T10:00:00.000Z');

async function org() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Usine du Sud', currency: 'DZD', publicKey: 'PUB-05' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
  const project = (await call('POST', '/projets', { name: 'Ligne de production', nature: 'construction', budget: 100_000_000, currency: 'DZD' })).body.projet;
  return { owner, as, call, project, base: `/projets/${project.id}` };
}

describe('the rules', () => {
  test('an authorization is flagged 30 days before its end and once expired; an open major non-conformity blocks the reception', () => {
    const items = [
      { id: 'a', kind: 'autorisation', status: 'open', label: 'Permis', expiresAt: new Date('2027-01-10T00:00:00Z') },
      { id: 'b', kind: 'autorisation', status: 'open', label: 'Ancien', expiresAt: new Date('2026-12-01T00:00:00Z') },
      { id: 'c', kind: 'autorisation', status: 'open', label: 'Loin', expiresAt: new Date('2027-06-01T00:00:00Z') },
      { id: 'd', kind: 'non_conformite', status: 'open', severity: 'majeur', label: 'Extincteur' },
      { id: 'e', kind: 'non_conformite', status: 'open', severity: 'mineure', label: 'Marquage' },
    ];
    const r = hseSummary(items, now);
    assert.deepEqual(r.alertes.map((a) => a.cle), ['authorizationExpiring', 'authorizationExpired', 'majorNonConformity']);
    assert.equal(r.alertes[0].jours, 18);
    assert.equal(r.receptionBloquee, true);
    assert.equal(hseSummary(items.filter((i) => i.id !== 'd'), now).receptionBloquee, false);
  });

  test('the label reminder shows 90 days before the end only', () => {
    assert.deepEqual(labelReminder({ actif: true, finLe: '2027-02-28' }, now), { finLe: '2027-02-28', jours: 68 });
    assert.equal(labelReminder({ actif: true, finLe: '2028-02-28' }, now), null);
    assert.equal(labelReminder(null, now), null);
  });
});

describe('the HSE register through the API', () => {
  test('an inspection needs its date; a non-conformity closes with its corrective action', async () => {
    const { call, base } = await org();
    assert.equal((await call('POST', `${base}/hse`, { kind: 'inspection', label: 'Visite' })).body.error.details.reason, 'inspectionDateRequired');
    const nc = await call('POST', `${base}/hse`, { kind: 'non_conformite', label: 'Issue de secours bloquée', severity: 'majeur', category: 'incendie' });
    assert.equal(nc.status, 201, JSON.stringify(nc.body));
    let v = (await call('GET', `${base}/hse`)).body;
    assert.equal(v.receptionBloquee, true);
    assert.equal((await call('PUT', `${base}/hse/${nc.body.id}/cloture`, {})).body.error.details.reason, 'correctiveActionRequired');
    assert.equal((await call('PUT', `${base}/hse/${nc.body.id}/cloture`, { correctiveAction: 'Issue dégagée et signalée' })).status, 200);
    v = (await call('GET', `${base}/hse`)).body;
    assert.equal(v.receptionBloquee, false);
    assert.equal(v.elements.length, 1, 'a closed line stays in the register');
  });
});

describe('the label through the API', () => {
  test('filed, then granted with its date and number: the label of 4 years starts on the decision', async () => {
    const { call } = await org();
    const r = await call('POST', '/label/demandes', { filedAt: '2026-10-01', organism: 'Comité national de labellisation', pieces: ['Statuts', 'Business plan'] });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.status, 'deposee');
    const noNumber = await call('PUT', `/label/demandes/${r.body.id}`, { version: 1, status: 'accordee', decidedAt: '2026-12-01' });
    assert.equal(noNumber.body.error.details.reason, 'decisionNumberRequired');
    const ok = await call('PUT', `/label/demandes/${r.body.id}`, { version: 1, status: 'accordee', decidedAt: '2026-12-01', decisionNumber: 'LBL-2026-0042' });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    const v = (await call('GET', '/label')).body;
    assert.equal(v.label.obtenuLe, '2026-12-01');
    assert.equal(v.label.finLe, '2030-11-30');
    assert.equal((await call('PUT', `/label/demandes/${r.body.id}`, { version: 2, status: 'refusee', decidedAt: '2026-12-02' })).body.error.details.reason, 'labelStepNotAllowed');
  });
});

describe('the project mandate through the API', () => {
  test('the firm sees the one project while the mandate is in force, nothing once revoked', async () => {
    const { as, call, project, base } = await org();
    const admin = await t.admin();
    const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Cabinet Projet', kind: 'accounting' } })).body.espace;
    const accountant = await t.adult();
    assert.equal((await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: accountant.email, role: 'manager' } })).status, 201);
    const today = new Date().toISOString().slice(0, 10);
    assert.equal((await call('POST', `${base}/mandats-cabinet`, { spaceId: space.id, purpose: 'revue', startsAt: '2026-01-01', endsAt: '2026-06-30', consent: true })).body.error?.details.reason ?? 'ok', new Date() > new Date('2026-06-30') ? 'mandateAlreadyOver' : 'ok');
    const g = await call('POST', `${base}/mandats-cabinet`, { spaceId: space.id, purpose: 'montage_financement', startsAt: today, endsAt: '2099-12-31', consent: true });
    assert.equal(g.status, 201, JSON.stringify(g.body));
    const list = await t.request('GET', `/fin/partenaire/espaces/${space.id}/projets`, { user: accountant });
    assert.equal(list.status, 200, JSON.stringify(list.body));
    assert.deepEqual(list.body.projets.map((p) => p.projet.id), [project.id]);
    const one = await t.request('GET', `/fin/partenaire/espaces/${space.id}/projets/${g.body.id}`, { user: accountant });
    assert.equal(one.status, 200);
    assert.equal(one.body.projet.nom, 'Ligne de production');
    const stranger = await t.adult();
    assert.equal((await t.request('GET', `/fin/partenaire/espaces/${space.id}/projets`, { user: stranger })).status, 404);

    // DATA-48: the manager assigns the mandate to named collaborators; another collaborator then no longer sees it.
    const anna = await t.adult();
    const omar = await t.adult();
    for (const u of [anna, omar]) assert.equal((await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: u.email, role: 'member' } })).status, 201);
    const assign = (user, userIds) => t.request('PUT', `/fin/partenaire/espaces/${space.id}/projets/${g.body.id}/collaborateurs`, { user, json: { userIds } });
    assert.equal((await t.request('GET', `/fin/partenaire/espaces/${space.id}/projets/${g.body.id}`, { user: omar })).status, 200, 'not assigned yet: the whole firm');
    assert.equal((await assign(anna, [anna.id])).status, 403, 'a collaborator does not assign');
    assert.equal((await assign(accountant, [stranger.id])).body.error.details.reason, 'notAFirmMember');
    assert.equal((await assign(accountant, [anna.id])).status, 200);
    assert.equal((await t.request('GET', `/fin/partenaire/espaces/${space.id}/projets/${g.body.id}`, { user: anna })).status, 200);
    assert.equal((await t.request('GET', `/fin/partenaire/espaces/${space.id}/projets/${g.body.id}`, { user: omar })).status, 404, 'not assigned: not found');
    assert.deepEqual((await t.request('GET', `/fin/partenaire/espaces/${space.id}/projets`, { user: omar })).body.projets, []);
    assert.equal((await t.request('GET', `/fin/partenaire/espaces/${space.id}/projets/${g.body.id}`, { user: accountant })).status, 200, 'the manager still sees it');

    // R07: the mandate opens the firm's reading only; the organisation's own routes and the export stay closed to it.
    for (const path of [`/fin/entreprise${base}`, `/fin/entreprise${base}/export`, `/fin/entreprise${base}/budget`]) {
      assert.ok([403, 404].includes((await t.request('GET', path, { user: accountant, headers: as })).status), path);
    }
    assert.equal((await call('DELETE', `${base}/mandats-cabinet/${g.body.id}`)).status, 200);
    assert.equal((await t.request('GET', `/fin/partenaire/espaces/${space.id}/projets/${g.body.id}`, { user: accountant })).status, 404);
    assert.deepEqual((await t.request('GET', `/fin/partenaire/espaces/${space.id}/projets`, { user: accountant })).body.projets, [], 'revoked: gone from the list at once');
  });
});
