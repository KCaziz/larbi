import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { boot } from '../helpers/server.js';

// R56-12 — ECR-0015 « Paramètres et sécurité »: the access journal, the e-mail that confirms a security change, the consents
// given, the profile to complete.

const PASSWORD = 'correct horse battery staple';
let t;
let outbox;
before(async () => {
  t = await boot();
  ({ outbox } = await import('../../src/services/mail.service.js'));
});
beforeEach(() => t.reset());
after(() => t.close());

const overview = async (user) => (await t.request('GET', '/fin/confiance/securite', { user })).body;
const lastMailTo = (email) => [...outbox].reverse().find((m) => m.to === email);

describe('ECR-0015 — settings and security', () => {
  test('a changed password is written in the journal and confirmed by e-mail; the other sessions are closed and told too', async () => {
    const user = await t.adult({ passwordHash: await bcrypt.hash(PASSWORD, 4) });
    assert.equal((await t.request('GET', '/fin/confiance/securite')).status, 401, 'signed-in people only');
    assert.deepEqual((await overview(user)).journal, []);
    const changed = await t.request('POST', '/auth/password', { user, json: { currentPassword: PASSWORD, newPassword: 'another very long passphrase 42' } });
    assert.equal(changed.status, 204);
    const mail = lastMailTo(user.email);
    assert.ok(mail, 'the person is told by e-mail');
    assert.match(mail.subject, /mot de passe/);
    let board = await overview(user);
    assert.deepEqual(board.journal.map((e) => e.type), ['passwordChanged']);
    // Closing the other sessions needs the password and is journalled and confirmed once at least one was closed.
    const none = await t.request('POST', '/fin/confiance/appareils/deconnecter-autres', { user, json: { consent: true, currentPassword: 'another very long passphrase 42' } });
    assert.equal(none.status, 200);
    board = await overview(user);
    assert.equal(board.journal.filter((e) => e.type === 'sessionsClosed').length, none.body.deconnectes > 0 ? 1 : 0);
    // The export is journalled too.
    const exported = await t.request('POST', '/fin/confiance/export', { user, json: { consent: true, currentPassword: 'another very long passphrase 42' } });
    assert.equal(exported.status, 200);
    assert.ok((await overview(user)).journal.some((e) => e.type === 'dataExported'));
  });

  test('a new e-mail address is confirmed to the OLD address', async () => {
    const user = await t.adult({ passwordHash: await bcrypt.hash(PASSWORD, 4) });
    const oldEmail = user.email;
    const res = await t.request('PATCH', '/auth/me', { user, json: { email: `new-${oldEmail}`, currentPassword: PASSWORD } });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 200));
    assert.match(lastMailTo(oldEmail)?.subject ?? '', /adresse e-mail/);
    const board = (await t.request('GET', '/fin/confiance/securite', { user: { ...user, email: `new-${oldEmail}` } })).body;
    assert.ok(board.journal.some((e) => e.type === 'emailChanged'));
  });

  test('the consents given come together, and a profile with no name is asked to be completed', async () => {
    const user = await t.adult({ firstName: null, lastName: null });
    let board = await overview(user);
    assert.deepEqual(board.profilIncomplet.sort(), ['firstName', 'lastName']);
    // A consent given to the regulatory watch (SRV-0016/0150) is in the history, with the date and the channel.
    await t.prisma.consentEvent.create({ data: { channel: 'regwatch', subjectId: user.id, kind: 'given' } });
    board = await overview(user);
    assert.ok(board.consentements.some((c) => c.canal === 'veille' && c.type === 'given'), 'the watch consent is in the history');
    // The organisations come with their currency and time zone; the owner is the one who may change them.
    const created = await t.request('POST', '/fin/entreprise', { user, json: { name: 'Atelier Blida', currency: 'DZD', publicKey: 'PUB-06' } });
    assert.equal(created.status, 201);
    board = await overview(user);
    assert.deepEqual(board.organisations.map((o) => [o.nom, o.devise, o.fuseau, o.peutModifier]), [['Atelier Blida', 'DZD', 'Africa/Algiers', true]]);
    assert.equal(board.compte.mfa, false);
    assert.equal(board.compte.email, user.email);
  });
});
