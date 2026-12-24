import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// Shared by the four browser journeys of R60-65 (points 16, 18, 19 and 25 of QUESTIONS_AU_CLIENT.md, 24/12).
export const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
export const DA = (n) => n * 100;
const nbsp = (s) => s.replace(/[\u00a0\u202f]/g, ' ');

// Waits until the page text (non-breaking spaces made plain) contains `s`.
export const waitPlain = (b, s, timeout = 15_000) => b.waitFor(`document.body.textContent.replace(/[\\u00a0\\u202f]/g, ' ').includes(${JSON.stringify(s)})`, s, timeout);

export async function open({ publicKey, name }) {
  const t = await boot();
  await t.reset();
  const owner = await t.adult({ name: 'Amel Haddad', finCurrency: 'DZD', finOnboardedAt: new Date() });
  const org = await t.request('POST', '/fin/entreprise', { user: owner, json: { name, currency: 'DZD', publicKey } });
  assert.equal(org.status, 201, JSON.stringify(org.body).slice(0, 200));
  const orgId = org.body.entreprise.id;
  const call = (user) => (method, p, json) => t.request(method, `/fin/entreprise${p}`, { user, headers: { 'X-Organisation': orgId }, json });
  const site = await startSite(t.baseUrl);
  const b = await Browser.launch({ width: 1280, height: 1100 });
  await b.goto(`${site.url}/a-propos`);
  await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(orgId)}); true`);
  const as = async (user) => {
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(user.id), url: site.url, httpOnly: true });
  };
  await as(owner);
  const text = async () => nbsp(await b.ev('document.body.textContent'));
  const tab = async (key) => {
    await b.goto(`${site.url}/app/entreprise`);
    // The tab bar re-renders while the organisation loads: find AND click in the same evaluation.
    const ok = await b.waitFor(`(() => { const e = document.querySelector('#business-tab-${key}'); if (!e) return false; e.click(); return true; })()`, `the ${key} tab`, 20_000);
    if (!ok) assert.fail(`no ${key} tab; tabs: ${await b.ev("[...document.querySelectorAll('[id^=business-tab-]')].map(e => e.id).join(', ')")}`);
  };
  // What a person must never see: a raw key, undefined/NaN, an unfilled {{variable}}, an error screen.
  const clean = async (label) => {
    const page = await text();
    for (const bad of ['undefined', 'NaN', '{{', 'business.', 'profitability.', 'freshness.']) assert.ok(!page.includes(bad), `${label}: the page shows "${bad}"`);
    assert.ok(!page.includes(fr.errors?.title ?? '§§'), `${label}: an error screen`);
  };
  const close = async () => {
    await b?.close();
    site?.stop();
    await t.close();
  };
  return { t, b, site, owner, orgId, call, as, text, tab, clean, close };
}
