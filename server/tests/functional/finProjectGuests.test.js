import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// test.txt D9 (2026-12-22) — PRT-032 « Contrôleur indépendant projet diaspora » and PRT-019 « Banque / financeur »:
// a guest of one project, no account (the link's secret only). The controller declares his independence first, then
// accepts or refuses a proof, asks for a correction, reports; a « conform » report needs every proof accepted. The
// financer reads and returns a status; nothing is granted. Every action is kept; a revoked link answers 410.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const day = (iso) => `${iso}T00:00:00.000Z`;

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Projets Kabylie', currency: 'EUR', publicKey: 'PUB-10' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  const project = (await call('POST', '/projets', { name: 'Maison Tizi Ouzou', nature: 'construction', budget: C(4_000_000), currency: 'DZD', fundsConfirmed: C(1_000_000) })).body.projet;
  const e1 = (await call('POST', `/projets/${project.id}/depenses`, { label: 'Fondations', supplier: 'Entreprise A', amount: C(500_000), currency: 'DZD', spentAt: day('2026-11-01'), proofRef: 'FAC-1' })).body.depense;
  const e2 = (await call('POST', `/projets/${project.id}/depenses`, { label: 'Murs', supplier: 'Entreprise B', amount: C(300_000), currency: 'DZD', spentAt: day('2026-11-15'), proofRef: 'FAC-2' })).body.depense;
  const invite = async (role) => {
    const res = await call('POST', `/projets/${project.id}/invites`, { role, name: role === 'controller' ? 'Cabinet Contrôle' : 'Banque Atlas', organisation: 'Test', purpose: 'Suivi du projet', validityDays: 30, consent: true });
    return res;
  };
  return { owner, call, project, e1, e2, invite };
}

const guest = (secret, method = 'GET', path = '', json) => t.request(method, `/invites-projet/${secret}${path}`, { json });

describe('the independent controller of a project (PRT-032)', () => {
  test('the independence comes first; a refusal needs a note; a conform report needs every proof accepted; each action is kept', async () => {
    const { call, project, e1, e2, invite } = await setUp();
    const made = await invite('controller');
    assert.equal(made.status, 201, JSON.stringify(made.body).slice(0, 200));
    const { secret } = made.body;

    const opened = await guest(secret);
    assert.equal(opened.status, 200);
    assert.equal(opened.body.depenses.length, 2);
    assert.equal(opened.body.certification, false, 'no automatic certification');
    assert.equal(opened.body.octroi, false);

    const body = (expenseId, decision, note) => ({ expenseId, decision, note });
    assert.equal((await guest(secret, 'POST', '/decisions', body(e1.id, 'accept'))).status, 409, 'before the declaration of independence');
    assert.equal((await guest(secret, 'POST', '/independance', { declaration: 'trop court' })).status, 400);
    assert.equal((await guest(secret, 'POST', '/independance', { declaration: 'Je déclare n’avoir aucun lien avec le propriétaire du projet ni avec ses fournisseurs.' })).status, 200);
    assert.equal((await guest(secret, 'POST', '/independance', { declaration: 'Je déclare n’avoir aucun lien avec le propriétaire du projet ni avec ses fournisseurs.' })).status, 409, 'declared once');

    assert.equal((await guest(secret, 'POST', '/decisions', body(e1.id, 'accept'))).status, 200);
    assert.equal((await guest(secret, 'POST', '/decisions', body(e2.id, 'reject'))).status, 422, 'a refusal needs a note');
    assert.equal((await guest(secret, 'POST', '/decisions', body(e2.id, 'correction', 'La facture ne porte pas le NIF du fournisseur'))).status, 200);
    assert.equal((await guest(secret, 'POST', '/rapport', { status: 'conform' })).status, 409, 'a proof still waits for a correction');
    assert.equal((await guest(secret, 'POST', '/decisions', body(e2.id, 'accept'))).status, 200, 'the latest decision stands');
    assert.equal((await guest(secret, 'POST', '/rapport', { status: 'conform', note: 'Toutes les preuves vérifiées' })).status, 200);

    const list = (await call('GET', `/projets/${project.id}/invites`)).body.invites[0];
    assert.deepEqual(list.verification, { accepted: 2, rejected: 0, correction: 0, undecided: 0 });
    assert.equal(list.rapport.statut, 'conform');
    assert.ok(list.independance.le);
    assert.equal(list.consultations, 1);
    const journalled = await t.prisma.finOrganizationJournal.findMany({ where: { action: { startsWith: 'projectGuest.' } } });
    assert.ok(journalled.length >= 6, 'invitation, independence, three decisions, report: all in the organisation journal');
  });

  test('a revoked link answers 410; a financer link cannot decide; a stranger cannot invite', async () => {
    const { call, project, e1, invite } = await setUp();
    const { secret, invite: view } = (await invite('controller')).body;
    assert.equal((await call('DELETE', `/projets/${project.id}/invites/${view.id}`)).status, 204);
    assert.equal((await guest(secret)).status, 410);
    assert.equal((await call('DELETE', `/projets/${project.id}/invites/${view.id}`)).status, 409, 'already revoked');

    const financer = (await invite('financer')).body.secret;
    assert.equal((await guest(financer, 'POST', '/decisions', { expenseId: e1.id, decision: 'accept' })).status, 403);
    const stranger = await t.adult();
    const other = await t.request('POST', '/fin/entreprise', { user: stranger, json: { name: 'Autre', currency: 'EUR', publicKey: 'PUB-10' } });
    const res = await t.request('POST', `/fin/entreprise/projets/${project.id}/invites`, { user: stranger, headers: { 'X-Organisation': other.body.entreprise.id }, json: { role: 'controller', name: 'Intrus', purpose: 'Test', validityDays: 5, consent: true } });
    assert.equal(res.status, 404, 'the project does not exist for another organisation');
    assert.equal((await guest('inconnu')).status, 404);
  });
});

describe('the financer of a project (PRT-019)', () => {
  test('he reads the project without the suppliers and returns a status; nothing is granted; the consent is required', async () => {
    const { call, project, invite } = await setUp();
    const noConsent = await call('POST', `/projets/${project.id}/invites`, { role: 'financer', name: 'Banque Atlas', purpose: 'Étude', validityDays: 30, consent: false });
    assert.equal(noConsent.status, 422);

    const { secret } = (await invite('financer')).body;
    const opened = await guest(secret);
    assert.equal(opened.status, 200);
    assert.equal(opened.body.depenses, null, 'a financer does not see the expenses nor the suppliers');
    assert.equal(opened.body.projet.budget > 0, true);
    assert.equal(opened.body.octroi, false);
    assert.equal((await guest(secret, 'POST', '/statut', { status: 'granted' })).status, 400, 'no such status: the platform grants nothing');
    assert.equal((await guest(secret, 'POST', '/statut', { status: 'decided_outside', note: 'Décision communiquée au porteur hors plateforme' })).status, 200);
    const list = (await call('GET', `/projets/${project.id}/invites`)).body.invites[0];
    assert.equal(list.statutFinanceur.statut, 'decided_outside');
    assert.equal((await guest(secret, 'POST', '/independance', { declaration: 'Je déclare n’avoir aucun lien avec le propriétaire du projet.' })).status, 403, 'only a controller declares independence');
  });
});
