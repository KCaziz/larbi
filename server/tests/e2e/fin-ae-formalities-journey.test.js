import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// R42-04 (2026-12-10): the « Démarches » of an auto-entrepreneur in the browser — a step ticked by hand with its
// date, the declared activity and the card's dates, with the reminder before the card ends. Another public has
// no such block.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const A = fr.aeFormalities;

describe('the formalities of an auto-entrepreneur, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  const ids = {};
  const nbsp = (s) => s.replace(/[  ]/g, ' ');
  const text = async () => nbsp(await b.ev('document.body.textContent'));
  const inDays = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

  before(async () => {
    t = await boot();
    await t.reset();
    owner = await t.adult({ name: 'Nadia Démarches', finCurrency: 'DZD', finOnboardedAt: new Date() });
    ids.ae = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Nadia Couture', currency: 'DZD', publicKey: 'PUB-02' } })).body.entreprise.id;
    ids.pme = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier PME', currency: 'DZD', publicKey: 'PUB-06' } })).body.entreprise.id;
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1400 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(ids.ae)}); true`);
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(owner.id), url: site.url, httpOnly: true });
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('a step ticked with its date, the card reminder, nothing for another public', async () => {
    // The card ends in 20 days: the reminder shows.
    const headers = { 'X-Organisation': ids.ae };
    await t.request('PUT', '/fin/entreprise/demarches', { user: owner, headers, json: { activite: { code: '101', intitule: 'Couture' }, carte: { delivreeLe: inDays(-345), expireLe: inDays(20) } } });

    await b.goto(`${site.url}/pro/fiche`);
    assert.ok(await b.waitText(A.title, 20_000), 'the formalities block');
    assert.ok((await text()).includes('Votre carte expire dans 20 jours'), 'the card reminder');
    assert.ok((await text()).includes(A.declared), 'the activity stays declared');

    await b.ev("document.querySelector('.business-journey .creation-tick input').click(); true");
    assert.ok(await b.waitText('1 étape(s) faite(s) sur 6', 15_000), 'the step is counted');
    assert.ok((await text()).includes('Fait le '), 'with its date');
    await b.ev('window.scrollTo(0, 0); true');
    await b.shot('ae-formalities');

    await b.ev(`localStorage.setItem('fincludia.organisation', ${JSON.stringify(ids.pme)}); localStorage.setItem('fincludia.public', 'PUB-06'); true`);
    await b.goto(`${site.url}/pro/fiche`);
    assert.ok(await b.waitFor("!!document.querySelector('#org-identity')", 'the company file of the PME', 20_000));
    assert.ok(!(await text()).includes(A.title), 'no formalities block for a PME');
  });
});
