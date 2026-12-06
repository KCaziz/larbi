import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { boot } from '../helpers/server.js';

// R36 (2026-12-06), the client: « le mot de passe oublié ne marche pas encore ». The link is sent by
// e-mail, valid one hour, single-use; a reset signs out every session; nothing tells a visitor whether
// an address has an account.

let t;
let outbox;
let svc;
const post = (path, json) => t.request('POST', path, { json });
const tokenIn = (mail) => new URL(mail.text.match(/https?:\/\/\S+/)[0]).searchParams.get('token');
const mailsTo = (email) => outbox.filter((m) => m.to === email);
const withPassword = async (password = 'Ancien-mdp-2026') =>
  t.user({ passwordHash: await bcrypt.hash(password, 4) });

before(async () => {
  t = await boot();
  ({ outbox } = await import('../../src/services/mail.service.js'));
  svc = await import('../../src/services/passwordReset.service.js');
  await t.reset();
});
beforeEach(() => svc._resetDelays());
after(() => t.close());

describe('asking for a link', () => {
  test('a known address receives ONE mail with a link to /reinitialiser-mot-de-passe', async () => {
    const user = await withPassword();
    const res = await post('/auth/mot-de-passe-oublie', { email: user.email.toUpperCase() });
    assert.equal(res.status, 202);
    const mails = mailsTo(user.email);
    assert.equal(mails.length, 1);
    assert.match(mails[0].text, /\/reinitialiser-mot-de-passe\?token=/);
    assert.doesNotMatch(mails[0].text, /\/(en|ar)\/reinitialiser/);
  });

  test('an unknown address gets the SAME answer, and no mail is sent', async () => {
    const before = outbox.length;
    const res = await post('/auth/mot-de-passe-oublie', { email: 'personne@exemple.dz' });
    assert.equal(res.status, 202);
    assert.deepEqual(res.body, { ok: true });
    assert.equal(outbox.length, before);
  });

  test('the link follows the language of the page (en, ar)', async () => {
    const user = await withPassword();
    await post('/auth/mot-de-passe-oublie', { email: user.email, locale: 'ar' });
    assert.match(mailsTo(user.email).at(-1).text, /\/ar\/reinitialiser-mot-de-passe\?token=/);
  });

  test('asking twice in a row sends only one mail (delay between two mails)', async () => {
    const user = await withPassword();
    await post('/auth/mot-de-passe-oublie', { email: user.email });
    const res = await post('/auth/mot-de-passe-oublie', { email: user.email });
    assert.equal(res.status, 202);
    assert.equal(mailsTo(user.email).length, 1);
  });

  test('a malformed address is refused (400)', async () => {
    const res = await post('/auth/mot-de-passe-oublie', { email: 'pas-une-adresse' });
    assert.equal(res.status, 400);
  });
});

describe('choosing the new password', () => {
  test('the link changes the password; the old one no longer signs in, the new one does', async () => {
    const user = await withPassword('Ancien-mdp-2026');
    await post('/auth/mot-de-passe-oublie', { email: user.email });
    const res = await post('/auth/reinitialiser', { token: tokenIn(mailsTo(user.email).at(-1)), password: 'Nouveau-mdp-2026' });
    assert.equal(res.status, 204);
    assert.equal((await post('/auth/login', { email: user.email, password: 'Ancien-mdp-2026' })).status, 401);
    assert.equal((await post('/auth/login', { email: user.email, password: 'Nouveau-mdp-2026' })).status, 200);
  });

  test('the link works ONCE', async () => {
    const user = await withPassword();
    await post('/auth/mot-de-passe-oublie', { email: user.email });
    const token = tokenIn(mailsTo(user.email).at(-1));
    assert.equal((await post('/auth/reinitialiser', { token, password: 'Premier-2026' })).status, 204);
    const again = await post('/auth/reinitialiser', { token, password: 'Second-2026x' });
    assert.equal(again.status, 400);
    assert.equal(again.body.error.details.reason, 'invalid_link');
  });

  test('an expired link is refused', async () => {
    const user = await withPassword();
    const token = svc.makeResetToken(user, Date.now() - (svc.RESET_TTL_SECONDS + 60) * 1000);
    assert.equal((await post('/auth/reinitialiser', { token, password: 'Nouveau-mdp-2026' })).status, 400);
  });

  test('a forged or altered link is refused', async () => {
    const user = await withPassword();
    const good = svc.makeResetToken(user);
    const [id, expiry] = good.split('.');
    for (const token of [`${id}.${expiry}.AAAA`, `${id}.${Number(expiry) + 999}.${good.split('.')[2]}`, 'n.importe.quoi', 'xxxxxxxxxxxx']) {
      assert.equal((await post('/auth/reinitialiser', { token, password: 'Nouveau-mdp-2026' })).status, 400, token);
    }
  });

  test('a password shorter than 8 characters is refused, the link stays usable', async () => {
    const user = await withPassword();
    const token = svc.makeResetToken(user);
    assert.equal((await post('/auth/reinitialiser', { token, password: 'court' })).status, 400);
    assert.equal((await post('/auth/reinitialiser', { token, password: 'Assez-long-2026' })).status, 204);
  });

  test('a reset signs out every open session', async () => {
    const user = await withPassword('Ancien-mdp-2026');
    const login = await post('/auth/login', { email: user.email, password: 'Ancien-mdp-2026' });
    const token = /session=([^;]+)/.exec(login.headers.get('set-cookie') ?? '')?.[1];
    assert.ok(token);
    assert.equal((await t.request('GET', '/auth/me', { token })).status, 200);
    assert.equal((await post('/auth/reinitialiser', { token: svc.makeResetToken(user), password: 'Nouveau-mdp-2026' })).status, 204);
    assert.equal((await t.request('GET', '/auth/me', { token })).status, 401);
  });
});

describe('no e-mail provider', () => {
  test('the service says it is unavailable (503) instead of pretending', async () => {
    const { env } = await import('../../src/config/env.js');
    const saved = env.mailDriver;
    env.mailDriver = 'none';
    try {
      const user = await withPassword();
      const res = await post('/auth/mot-de-passe-oublie', { email: user.email });
      assert.equal(res.status, 503);
      assert.equal(mailsTo(user.email).length, 0);
    } finally {
      env.mailDriver = saved;
    }
  });
});
