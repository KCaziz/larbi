import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R22 (2026-11-29): the three spaces — Particuliers, Professionnels, Diaspora
// & commerce international — are closed to one another BY THE SERVER, not only
// on screen (test.txt: « les espaces entreprise et particulier sont cloisonnés »).
// Opening another space is reserved to premium accounts.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const personal = () => t.adult({ accountType: 'salarie', spaces: ['particulier'] });
const pro = (data = {}) => t.adult({ accountType: 'pme', spaces: ['professionnel'], ...data });
const refusedSpace = (res, path) => {
  assert.equal(res.status, 403, `${path} → ${res.status}`);
  assert.equal(res.body.error.details.reason, 'spaceClosed', path);
};

describe('a personal account never reaches the business spaces', () => {
  test('its budget answers; the business routes are refused, whatever the URL', async () => {
    const user = await personal();
    for (const path of ['/fin/comptes', '/fin/aujourdhui', '/fin/budgets']) {
      assert.equal((await t.request('GET', path, { user })).status, 200, path);
    }
    for (const path of ['/fin/entreprise', '/fin/entreprise/documents', '/fin/forum']) refusedSpace(await t.request('GET', path, { user }), path);
    refusedSpace(await t.request('POST', '/fin/entreprise', { user, json: { name: 'X', currency: 'DZD', publicKey: 'PUB-06' } }), 'POST /fin/entreprise');
  });

  test('what every space shares still answers (notifications, its organisations list for invitations)', async () => {
    const user = await personal();
    assert.equal((await t.request('GET', '/fin/notifications', { user })).status, 200);
    const list = await t.request('GET', '/fin/entreprise/organisations', { user });
    assert.equal(list.status, 200);
    assert.deepEqual(list.body.organisations, []);
  });
});

describe('a business account never reaches the personal budget management', () => {
  test('its organisation answers; every personal route is refused', async () => {
    const user = await pro();
    const created = await t.request('POST', '/fin/entreprise', { user, headers: { 'X-Espace': 'professionnel' }, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 200));
    for (const path of ['/fin/comptes', '/fin/aujourdhui', '/fin/budgets', '/fin/revenus', '/fin/goals', '/fin/espaces', '/fin/recherche?q=a']) {
      refusedSpace(await t.request('GET', path, { user }), path);
    }
    refusedSpace(await t.request('POST', '/fin/comptes', { user, json: { name: 'Compte' } }), 'POST /fin/comptes');
  });

  test('it cannot create an organisation of a space it has not opened', async () => {
    const user = await pro();
    const res = await t.request('POST', '/fin/entreprise', { user, json: { name: 'Import', currency: 'DZD', publicKey: 'PUB-09' } });
    refusedSpace(res, 'PUB-09 from a professional account');
  });
});

describe('the professional and the international spaces keep their organisations apart', () => {
  test('each space lists and reaches only its own organisations', async () => {
    const user = await t.adult({ spaces: ['professionnel', 'international'] });
    const proOrg = await t.request('POST', '/fin/entreprise', { user, headers: { 'X-Espace': 'professionnel' }, json: { name: 'Cabinet', currency: 'DZD', publicKey: 'PUB-01' } });
    const intOrg = await t.request('POST', '/fin/entreprise', { user, headers: { 'X-Espace': 'international' }, json: { name: 'Import', currency: 'DZD', publicKey: 'PUB-09' } });
    assert.equal(proOrg.status, 201);
    assert.equal(intOrg.status, 201);
    const inPro = await t.request('GET', '/fin/entreprise/organisations', { user, headers: { 'X-Espace': 'professionnel' } });
    assert.deepEqual(inPro.body.organisations.map((org) => org.name), ['Cabinet']);
    const inInt = await t.request('GET', '/fin/entreprise/organisations', { user, headers: { 'X-Espace': 'international' } });
    assert.deepEqual(inInt.body.organisations.map((org) => org.name), ['Import']);
    // The international organisation, asked for from the professional space: 404.
    const crossed = await t.request('GET', '/fin/entreprise/documents', { user, headers: { 'X-Espace': 'professionnel', 'X-Organisation': intOrg.body.entreprise.id } });
    assert.equal(crossed.status, 404);
    // Without a header, the default organisation is the one of the space asked.
    const home = await t.request('GET', '/fin/entreprise', { user, headers: { 'X-Espace': 'international' } });
    assert.equal(home.body.entreprise.name, 'Import');
  });

  test('a public of the other space is refused, and the international space has no default public', async () => {
    const user = await t.adult({ spaces: ['professionnel', 'international'] });
    const wrong = await t.request('POST', '/fin/entreprise', { user, headers: { 'X-Espace': 'professionnel' }, json: { name: 'X', currency: 'DZD', publicKey: 'PUB-10' } });
    assert.equal(wrong.status, 422);
    assert.equal(wrong.body.error.details.reason, 'publicOtherSpace');
    const none = await t.request('POST', '/fin/entreprise', { user, headers: { 'X-Espace': 'international' }, json: { name: 'X', currency: 'DZD' } });
    assert.equal(none.status, 422);
    assert.equal(none.body.error.details.reason, 'publicRequired');
  });

  test('an organisation cannot move to the other space by changing its public', async () => {
    const user = await t.adult({ spaces: ['professionnel', 'international'] });
    const created = await t.request('POST', '/fin/entreprise', { user, headers: { 'X-Espace': 'professionnel' }, json: { name: 'Cabinet', currency: 'DZD', publicKey: 'PUB-01' } });
    const headers = { 'X-Espace': 'professionnel', 'X-Organisation': created.body.entreprise.id, 'If-Match': String(created.body.entreprise.version) };
    const moved = await t.request('PUT', '/fin/entreprise', { user, headers, json: { publicKey: 'PUB-09' } });
    assert.equal(moved.status, 422);
    assert.equal(moved.body.error.details.reason, 'publicOtherSpace');
  });
});

describe('opening another space', () => {
  test('reserved to premium accounts', async () => {
    const standard = await personal();
    const refused = await t.request('POST', '/auth/espaces', { user: standard, json: { space: 'professionnel' } });
    assert.equal(refused.status, 403);
    assert.equal(refused.body.error.details.reason, 'premiumRequired');

    const premium = await pro({ accessLevel: 'premium' });
    const opened = await t.request('POST', '/auth/espaces', { user: premium, json: { space: 'particulier' } });
    assert.equal(opened.status, 201);
    assert.deepEqual(opened.body.user.spaces, ['particulier', 'professionnel']);
    // The new space starts empty and answers; nothing was copied over.
    const accounts = await t.request('GET', '/fin/comptes', { user: premium });
    assert.equal(accounts.status, 200);
  });

  test('accepting an invitation opens the space of that organisation, premium or not', async () => {
    const owner = await pro();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: { 'X-Espace': 'professionnel' }, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
    const as = { 'X-Espace': 'professionnel', 'X-Organisation': created.body.entreprise.id };
    const accountant = await personal();
    const invited = await t.request('POST', '/fin/entreprise/membres', { user: owner, headers: as, json: { email: accountant.email, role: 'reader' } });
    assert.equal(invited.status, 201);
    const seen = await t.request('GET', '/fin/entreprise/organisations', { user: accountant });
    assert.equal(seen.body.invitations.length, 1);
    const accepted = await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: accountant });
    assert.equal(accepted.status, 200);
    assert.equal(accepted.body.invitation.space, 'professionnel');
    const me = await t.request('GET', '/auth/me', { user: accountant });
    assert.deepEqual(me.body.user.spaces, ['particulier', 'professionnel']);
    assert.equal((await t.request('GET', '/fin/entreprise', { user: accountant, headers: as })).status, 200);
  });
});

describe('registration opens the space of the account type', () => {
  for (const [accountType, space] of [
    ['salarie', 'particulier'],
    ['pme', 'professionnel'],
    ['profession-liberale', 'professionnel'],
    ['diaspora', 'international'],
    ['micro-importateur', 'international'],
  ]) {
    test(`${accountType} → ${space}`, async () => {
      const res = await t.request('POST', '/auth/register', { json: { firstName: 'Nouvelle personne', lastName: 'Test', identity: { companyCreated: false, profile: { residence: 'resident', wilaya: '16 — Alger', activityNature: 'services', annualRevenue: 0, headcount: 0, holderSocial: 'aucun', profession: 'Consultant', stage: 'idee', tradeFlow: 'import', projectKind: 'creation', firmKind: 'expert_comptable' } }, email: `${accountType}-${Date.now()}@test.local`, password: 'Mot-de-passe-solide-2026', accountType } });
      assert.equal(res.status, 201, JSON.stringify(res.body).slice(0, 200));
      assert.deepEqual(res.body.user.spaces, [space]);
    });
  }
});
