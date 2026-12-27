import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// P1-06 — registration, login, session, profile (real API and database).

let t;
before(async () => {
  t = await boot();
  await t.reset();
});
after(() => t.close());

const valid = (over = {}) => ({ firstName: 'Léa', lastName: 'Martin', identity: { companyCreated: false, profile: { residence: 'resident', wilaya: '16 — Alger', activityNature: 'services', annualRevenue: 0, headcount: 0, holderSocial: 'aucun', profession: 'Consultant', stage: 'idee', tradeFlow: 'import', projectKind: 'creation', firmKind: 'expert_comptable' } }, email: `lea-${Math.random().toString(36).slice(2)}@example.com`, password: 'motdepasse-solide', accountType: 'pme', ...over });
// The value of the "session" cookie a response sets (what a browser would send back).
const sessionOf = (res) => res.headers.getSetCookie().find((c) => c.startsWith('session='))?.split(';')[0].slice('session='.length);
const register = (json) => t.request('POST', '/auth/register', { json });

describe('service', () => {
  test('health answers 200 and reports the database as connected', async () => {
    const res = await t.request('GET', '/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.database, 'connected');
    // The release online, readable from one link.
    assert.match(res.body.version, /^\d+\.\d+\.\d+$/);
    assert.match(res.body.releasedAt, /^\d{4}-\d{2}-\d{2}$/);
  });

  test('the account types are served by the API (single source of truth)', async () => {
    const res = await t.request('GET', '/account-types');
    assert.equal(res.status, 200);
    // R22: the publics of the professionals' referential, each with its space.
    assert.deepEqual(res.body.map((a) => a.value), ['auto-entrepreneur', 'pme', 'pmi', 'etudiant', 'lyceen', 'salarie', 'profession-liberale', 'startup-creation', 'startup', 'micro-entreprise', 'micro-importateur', 'import-export', 'diaspora', 'comptable']);
    assert.deepEqual([...new Set(res.body.map((a) => a.space))].sort(), ['cabinet', 'international', 'particulier', 'professionnel']);
  });

  test('an unknown API path answers a JSON 404', async () => {
    const res = await t.request('GET', '/nope');
    assert.equal(res.status, 404);
    assert.ok(res.body.error.message);
  });
});

describe('registration', () => {
  test('creates a plain account and starts a session', async () => {
    const body = valid();
    const res = await register(body);
    assert.equal(res.status, 201);
    assert.deepEqual(Object.keys(res.body.user).sort(), ['accessLevel', 'accountType', 'email', 'firstName', 'id', 'identity', 'identityMissing', 'lastName', 'mfa', 'name', 'premiumSource', 'proIdentityRequired', 'profileKind', 'role', 'solutions', 'spaces', 'trialEndsAt']);
    assert.equal(res.body.user.role, 'user');
    assert.equal(res.body.user.accessLevel, 'standard');
    assert.ok(!res.text.includes('passwordHash'));
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith('session='));
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    const me = await t.request('GET', '/auth/me', { token: sessionOf(res) });
    assert.equal(me.body.user.email, body.email);
  });

  test('the password is stored as a bcrypt hash, never in clear', async () => {
    const body = valid();
    await register(body);
    const row = await t.prisma.user.findUnique({ where: { email: body.email } });
    assert.match(row.passwordHash, /^\$2[aby]\$12\$/);
    assert.ok(!row.passwordHash.includes(body.password));
  });

  test('the e-mail is normalised (case, spaces) and the names trimmed', async () => {
    const res = await register(valid({ email: '  Casse.Mixte@Example.COM ', firstName: '  Prénom ', lastName: ' Nom  ' }));
    assert.equal(res.status, 201);
    assert.equal(res.body.user.email, 'casse.mixte@example.com');
    assert.equal(res.body.user.name, 'Prénom Nom', 'the name shown is « Prénom Nom »');
    assert.equal(res.body.user.firstName, 'Prénom');
  });

  test('the same e-mail cannot register twice (whatever its case)', async () => {
    const body = valid();
    assert.equal((await register(body)).status, 201);
    assert.equal((await register({ ...body, email: body.email.toUpperCase() })).status, 409);
  });

  test('invalid input is refused with 400 and creates nothing', async () => {
    const before = await t.prisma.user.count();
    const bad = [
      { firstName: '' }, { lastName: '' }, { firstName: 'x'.repeat(61) }, { name: 'Ancien champ' }, { email: 'pas-un-email' }, { email: `${'a'.repeat(250)}@x.com` },
      { password: 'court' }, { password: 'x'.repeat(73) }, { accountType: 'admin' }, { accountType: '' },
    ];
    for (const over of bad) assert.equal((await register(valid(over))).status, 400, JSON.stringify(over).slice(0, 50));
    for (const missing of ['firstName', 'lastName', 'email', 'password', 'accountType']) {
      const body = valid();
      delete body[missing];
      assert.equal((await register(body)).status, 400, `missing ${missing}`);
    }
    assert.equal(await t.prisma.user.count(), before);
  });

  test('privileged fields cannot be sent at registration (mass assignment)', async () => {
    for (const extra of [{ role: 'admin' }, { accessLevel: 'premium' }, { id: 'x' }, { passwordHash: 'x' }]) {
      assert.equal((await register(valid(extra))).status, 400, JSON.stringify(extra));
    }
  });
});

describe('login and session', () => {
  test('login with the right password starts a session; logout ends it', async () => {
    const body = valid();
    // Signing in again from the screen that registered (its cookie comes along).
    const same = sessionOf(await register(body));
    const login = await t.request('POST', '/auth/login', { token: same, json: { email: body.email, password: body.password } });
    assert.equal(login.status, 200);
    const token = sessionOf(login);
    assert.equal((await t.request('GET', '/auth/me', { token })).status, 200);

    const out = await t.request('POST', '/auth/logout', { token });
    assert.equal(out.status, 204);
    assert.match(out.headers.getSetCookie().find((c) => c.startsWith('session=')), /Expires=Thu, 01 Jan 1970|Max-Age=0/i);
  });

  test('login is case-insensitive on the e-mail', async () => {
    const body = valid();
    const same = sessionOf(await register(body));
    assert.equal((await t.request('POST', '/auth/login', { token: same, json: { email: body.email.toUpperCase(), password: body.password } })).status, 200);
  });

  test('a wrong password and an unknown e-mail give the SAME answer (no account enumeration)', async () => {
    const body = valid();
    await register(body);
    const wrong = await t.request('POST', '/auth/login', { json: { email: body.email, password: 'mauvais-mot-de-passe' } });
    const unknown = await t.request('POST', '/auth/login', { json: { email: 'personne@example.com', password: 'mauvais-mot-de-passe' } });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(wrong.body.error.message, unknown.body.error.message);
    assert.equal(sessionOf(wrong), undefined);
  });

  test('malformed login bodies are refused with 400', async () => {
    for (const json of [{}, { email: 'x' }, { email: 'a@b.co' }, { email: 'a@b.co', password: '' }, { email: { $ne: null }, password: { $ne: null } }, { email: 'a@b.co', password: 'x', extra: 1 }]) {
      assert.equal((await t.request('POST', '/auth/login', { json })).status, 400, JSON.stringify(json).slice(0, 60));
    }
  });

  test('/auth/me needs a session', async () => {
    assert.equal((await t.request('GET', '/auth/me')).status, 401);
  });
});

// P10-06 — without a subscription, one screen at a time.
describe('one screen for a free account', () => {
  test('a second screen is refused while the first is open, and allowed once it signs out', async () => {
    const body = valid();
    const first = sessionOf(await register(body));
    const second = await t.request('POST', '/auth/login', { json: { email: body.email, password: body.password } });
    assert.equal(second.status, 409);
    assert.equal(second.body.error.details.reason, 'oneScreen');
    await t.request('POST', '/auth/logout', { token: first });
    assert.equal((await t.request('POST', '/auth/login', { json: { email: body.email, password: body.password } })).status, 200);
  });

  test('a subscriber keeps several screens', async () => {
    const body = valid();
    const res = await register(body);
    await t.prisma.user.update({ where: { id: res.body.user.id }, data: { accessLevel: 'premium' } });
    assert.equal((await t.request('POST', '/auth/login', { json: { email: body.email, password: body.password } })).status, 200);
  });

  test('a screen idle for more than 30 minutes no longer blocks', async () => {
    const body = valid();
    const res = await register(body);
    await t.prisma.userSession.updateMany({ where: { userId: res.body.user.id }, data: { lastSeenAt: new Date(Date.now() - 31 * 60 * 1000) } });
    assert.equal((await t.request('POST', '/auth/login', { json: { email: body.email, password: body.password } })).status, 200);
  });
});

describe('profile', () => {
  test('the account type can be changed, and no privilege can', async () => {
    const res = await register(valid());
    const token = sessionOf(res);
    // R29: the type of a window that does not exist yet (no PMI organisation) is refused…
    assert.equal((await t.request('PATCH', '/auth/me', { token, json: { accountType: 'pmi' } })).status, 403);
    assert.equal((await t.request('PUT', '/profile/fin', { token, json: { finAgeRange: '25-34', acceptConsents: true } })).status, 200);
    const created = await t.request('POST', '/fin/entreprise', { token, headers: { 'X-Espace': 'professionnel' }, json: { name: 'Usine', currency: 'DZD', publicKey: 'PUB-07' } });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 200));
    // …and allowed once it exists.
    const ok = await t.request('PATCH', '/auth/me', { token, json: { accountType: 'pmi' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.user.accountType, 'pmi');
    for (const json of [{ accountType: 'nope' }, { role: 'admin' }, { accessLevel: 'premium' }, { name: '' }, {}]) {
      assert.equal((await t.request('PATCH', '/auth/me', { token, json })).status, 400, JSON.stringify(json));
    }
    assert.equal((await t.request('PATCH', '/auth/me', { json: { accountType: 'pme' } })).status, 401);
    const row = await t.prisma.user.findUnique({ where: { id: res.body.user.id } });
    assert.deepEqual([row.role, row.accessLevel], ['user', 'standard']);
  });
});

describe('own profile: name, e-mail, password', () => {
  test('the name changes alone; the e-mail needs the current password, is unique and is normalised', async () => {
    const res = await register(valid());
    const token = sessionOf(res);
    const renamed = await t.request('PATCH', '/auth/me', { token, json: { name: '  Nouveau Nom ' } });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.body.user.name, 'Nouveau Nom');

    const noPassword = await t.request('PATCH', '/auth/me', { token, json: { email: 'nouveau@example.com' } });
    assert.equal(noPassword.status, 400, 'no current password');
    const wrong = await t.request('PATCH', '/auth/me', { token, json: { email: 'nouveau@example.com', currentPassword: 'not-the-one' } });
    assert.equal(wrong.status, 403);
    assert.equal((await t.prisma.user.findUnique({ where: { id: res.body.user.id } })).email, res.body.user.email, 'unchanged');

    await register({ ...valid(), email: 'pris@example.com' });
    const taken = await t.request('PATCH', '/auth/me', { token, json: { email: 'PRIS@example.com', currentPassword: valid().password } });
    assert.equal(taken.status, 409);

    const ok = await t.request('PATCH', '/auth/me', { token, json: { email: 'Nouveau@Example.com', currentPassword: valid().password } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.user.email, 'nouveau@example.com');
    assert.equal((await t.request('POST', '/auth/login', { token, json: { email: 'nouveau@example.com', password: valid().password } })).status, 200);
  });

  test('the password changes only with the current one, and the new one works', async () => {
    const res = await register(valid());
    const token = sessionOf(res);
    const good = { currentPassword: valid().password, newPassword: 'Another-Passw0rd!' };
    assert.equal((await t.request('POST', '/auth/password', { json: good })).status, 401);
    assert.equal((await t.request('POST', '/auth/password', { token, json: { ...good, currentPassword: 'wrong-one' } })).status, 403);
    assert.equal((await t.request('POST', '/auth/password', { token, json: { ...good, newPassword: 'short' } })).status, 400);
    assert.equal((await t.request('POST', '/auth/password', { token, json: { ...good, extra: 1 } })).status, 400);
    assert.equal((await t.request('POST', '/auth/password', { token, json: good })).status, 204);
    assert.equal((await t.request('POST', '/auth/login', { json: { email: res.body.user.email, password: valid().password } })).status, 401);
    assert.equal((await t.request('POST', '/auth/login', { token, json: { email: res.body.user.email, password: good.newPassword } })).status, 200);
  });
});

describe('contact form', () => {
  test('a valid message is stored', async () => {
    const res = await t.request('POST', '/contact', { json: { name: 'Visiteur', email: 'visiteur@example.com', message: 'Bonjour, une question.' } });
    assert.equal(res.status, 201);
    assert.equal(await t.prisma.contactMessage.count({ where: { email: 'visiteur@example.com' } }), 1);
  });

  test('invalid messages are refused', async () => {
    for (const json of [{}, { name: '', email: 'a@b.co', message: 'x' }, { name: 'x', email: 'no', message: 'x' }, { name: 'x', email: 'a@b.co', message: '' }, { name: 'x', email: 'a@b.co', message: 'x'.repeat(5001) }, { name: 'x', email: 'a@b.co', message: 'x', extra: 1 }]) {
      assert.equal((await t.request('POST', '/contact', { json })).status, 400, JSON.stringify(json).slice(0, 60));
    }
  });
});
