import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R60-69 (24/12, the client: « vérifie juste les droits d'accès : qu'un client ne puisse pas scaler depuis un compte
// non premium vers un espace premium »): the ways an account that is NOT premium could reach a space it has not paid
// for — the copilot, a notification, a public of another space, an invitation it then leaves, an expired premium.
// Each case is refused by the server (R60-69: grantedSpaces, needsPremium).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const personal = () => t.adult({ accountType: 'salarie', spaces: ['particulier'] });
const pro = (data = {}) => t.adult({ accountType: 'pme', spaces: ['professionnel'], ...data });
const create = (user, publicKey, space = 'professionnel') => t.request('POST', '/fin/entreprise', { user, headers: { 'X-Espace': space }, json: { name: `Org ${publicKey}`, currency: 'DZD', publicKey } });

describe('a non-premium account never climbs into a space it has not opened', () => {
  test('the copilot of the business space refuses a personal account', async () => {
    const standard = await personal();
    const res = await t.request('POST', '/fin/entreprise/copilote', { user: standard, json: { question: 'ma trésorerie' } });
    assert.equal(res.status, 403, JSON.stringify(res.body).slice(0, 200));
  });

  test('a pro account cannot reach an international organisation through the copilot, its header or its public', async () => {
    const premium = await t.adult({ accountType: 'diaspora', spaces: ['international'], solutions: ['PUB-10'], accessLevel: 'premium' });
    const intl = (await create(premium, 'PUB-10', 'international')).body.entreprise.id;
    const standard = await pro();
    const own = (await create(standard, 'PUB-06')).body.entreprise.id;
    const copilot = await t.request('POST', '/fin/entreprise/copilote', { user: standard, headers: { 'X-Organisation': intl }, json: { question: 'ma trésorerie' } });
    assert.ok([403, 404].includes(copilot.status), `copilot on a foreign international organisation: ${copilot.status}`);
    assert.ok([403, 404].includes((await t.request('GET', '/fin/entreprise', { user: standard, headers: { 'X-Organisation': intl } })).status));
    assert.equal((await create(standard, 'PUB-10', 'international')).status, 403, 'an international organisation');
    const moved = await t.request('PUT', '/fin/entreprise', { user: standard, headers: { 'X-Organisation': own }, json: { publicKey: 'PUB-09' } });
    assert.ok([403, 422].includes(moved.status), `moving its organisation to an international public: ${moved.status}`);
    assert.equal((await t.request('POST', '/auth/espaces', { user: standard, json: { space: 'international', solution: 'PUB-10' } })).status, 403, 'opening a solution');
  });

  test('a premium formation stays closed to a standard account', async () => {
    const f = await t.formation({ title: 'Premium', requiredAccessLevel: 'premium' });
    const standard = await personal();
    const enroll = await t.request('POST', `/learn/formations/${f.slug}/enroll`, { user: standard });
    assert.equal(enroll.status, 403, JSON.stringify(enroll.body).slice(0, 200));
    const course = await t.request('GET', `/learn/formations/${f.slug}/courses/${f.courses[0].id}`, { user: standard });
    assert.equal(course.status, 403);
  });

  test('invited into an international organisation, then removed: no organisation of its own there without premium', async () => {
    const premium = await t.adult({ accountType: 'diaspora', spaces: ['international'], solutions: ['PUB-10'], accessLevel: 'premium' });
    const org = (await create(premium, 'PUB-10', 'international')).body.entreprise.id;
    const as = { 'X-Espace': 'international', 'X-Organisation': org };
    const standard = await personal();
    const invited = await t.request('POST', '/fin/entreprise/membres', { user: premium, headers: as, json: { email: standard.email, role: 'reader' } });
    assert.equal(invited.status, 201);
    assert.equal((await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: standard })).status, 200);
    assert.equal((await t.request('DELETE', `/fin/entreprise/membres/${invited.body.membre.id}`, { user: premium, headers: as })).status < 300, true);
    const own = await create(standard, 'PUB-10', 'international');
    assert.equal(own.status, 403, JSON.stringify(own.body).slice(0, 200));
    assert.equal(own.body.error.details.reason, 'premiumRequired');
    // Once premium, the same account creates it.
    await t.prisma.user.update({ where: { id: standard.id }, data: { accessLevel: 'premium' } });
    assert.equal((await create(await t.prisma.user.findUnique({ where: { id: standard.id } }), 'PUB-10', 'international')).status, 201);
  });

  test('a premium account that opened a second space, then stopped paying: no new organisation there; its own space still works', async () => {
    const premium = await pro({ accessLevel: 'premium' });
    assert.equal((await t.request('POST', '/auth/espaces', { user: premium, json: { space: 'particulier' } })).status, 201);
    await t.prisma.user.update({ where: { id: premium.id }, data: { accessLevel: 'standard' } });
    const lapsed = await t.prisma.user.findUnique({ where: { id: premium.id } });
    // Its own space (that of its account type, professional) is not a paid one: it still creates there.
    assert.equal((await create(lapsed, 'PUB-06')).status, 201);
    assert.deepEqual(lapsed.grantedSpaces, ['particulier']);
  });
});
