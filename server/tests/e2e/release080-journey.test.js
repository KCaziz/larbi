import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// 0.8.0 (2026-12-19), in a real browser: the ABC method on the manual's case, the firm's API tokens and webhooks
// (secret shown once, revocation, a private address refused), and the start of two-factor sign-in.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const nbsp = (s) => String(s ?? '').replace(/[  ]/g, ' ');

describe('0.8.0, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  let org;
  const login = async (user) => {
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(user.id), url: site.url, httpOnly: true });
  };

  before(async () => {
    t = await boot();
    await t.reset();
    owner = await t.adult({ name: 'Nadia PMI', finCurrency: 'DZD', finOnboardedAt: new Date() });
    org = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'PMI Nadia', currency: 'DZD', publicKey: 'PUB-07' } })).body.entreprise.id;
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1600 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(org)}); true`);
    await login(owner);
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('the ABC method: the manual case gives 28 000 and 32 000, everything charged', async () => {
    await b.goto(`${site.url}/pro/analytique`);
    assert.ok(await b.waitFor("!!document.querySelector('#cost-model-example')", 'the manual case button', 20_000));
    await b.clickWhere("e => e.id === 'cost-model-example'");
    assert.ok(await b.waitFor("!!document.querySelector('#cost-model-abc-inputs [data-activity]')", 'the activities', 10_000));
    await b.clickWhere("e => e.id === 'cost-model-save'");
    assert.ok(await b.waitFor("!!document.querySelector('#cost-model-abc [data-abc-product=\"A\"]')", 'the ABC table', 15_000));
    const a = nbsp(await b.ev("document.querySelector('#cost-model-abc [data-abc-product=\"A\"]').textContent"));
    const bb = nbsp(await b.ev("document.querySelector('#cost-model-abc [data-abc-product=\"B\"]').textContent"));
    assert.match(a, /28 000/);
    assert.match(bb, /32 000/);
    assert.equal(await b.ev("document.querySelector('#cost-model-abc-control').dataset.balanced"), 'true');
    await b.ev("document.querySelector('#cost-model-abc').scrollIntoView(); true");
    await b.shot('abc-cas-manuel');
  });

  test('the firm: a token shown once then revoked; a private webhook address refused', async () => {
    const admin = await t.admin();
    const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Cabinet Haddad', kind: 'accounting' } })).body.espace;
    const manager = await t.adult({ name: 'Samir Haddad' });
    await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: manager.email, role: 'manager' } });
    await t.prisma.user.update({ where: { id: manager.id }, data: { spaces: ['particulier', 'cabinet'] } });
    await login(manager);
    await b.goto(`${site.url}/cabinet/equipe`);
    assert.ok(await b.waitFor("!!document.querySelector('#firm-api-token-form')", 'the API section', 20_000));
    await b.type('#firm-api-token-name', 'Logiciel de paie');
    await b.clickWhere("e => e.id === 'firm-api-token-create'");
    assert.ok(await b.waitFor("!!document.querySelector('#firm-api-secret')", 'the secret shown once', 15_000));
    const secret = await b.ev("document.querySelector('#firm-api-secret').textContent.trim()");
    assert.match(secret, /^fcp_/);
    assert.ok(await b.waitFor("!!document.querySelector('#firm-api-tokens [data-token][data-revoked=\"false\"]')", 'the token listed', 10_000));
    const api = await t.request('GET', '/v1/cabinet/entities', { headers: { Authorization: `Bearer ${secret}` } });
    assert.equal(api.status, 200, 'the token copied from the screen works');
    await b.ev("document.querySelector('#firm-api').scrollIntoView(); true");
    await b.shot('cabinet-api-jeton');
    await b.ev('window.confirm = () => true; true');
    await b.clickWhere("e => e.hasAttribute && e.hasAttribute('data-token-revoke')");
    assert.ok(await b.waitFor("!!document.querySelector('#firm-api-tokens [data-token][data-revoked=\"true\"]')", 'revoked', 10_000));
    assert.equal((await t.request('GET', '/v1/cabinet/entities', { headers: { Authorization: `Bearer ${secret}` } })).status, 401, 'refused at once');

    await b.type('#firm-api-webhook-url', 'https://192.168.1.4/hook');
    await b.clickWhere("e => e.id === 'firm-api-webhook-create'");
    assert.ok(await b.waitText(fr.partnerPortal.errors.webhookUrlPrivate, 10_000), 'the private address refused, in words');
    await b.ev("document.querySelector('#firm-api-webhook-form').scrollIntoView(); true");
    await b.shot('cabinet-api-webhook-refus');
  });

  test('two-factor sign-in: the secret to enter in the authenticator app', async () => {
    await login(owner);
    await b.goto(`${site.url}/compte/profil`);
    assert.ok(await b.waitFor("!!document.querySelector('#account-mfa')", 'the two-factor section', 20_000));
    await b.ev("document.querySelector('#account-mfa').open = true; true");
    assert.equal(await b.ev("document.querySelector('#account-mfa-state').dataset.mfa"), 'off');
    await b.clickWhere("e => e.id === 'account-mfa-start'");
    assert.ok(await b.waitFor("!!document.querySelector('#account-mfa-secret')", 'the secret', 10_000));
    await b.ev("document.querySelector('#account-mfa').scrollIntoView(); true");
    await b.shot('compte-double-authentification');
  });
});
