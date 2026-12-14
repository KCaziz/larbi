import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// R44-07 (2026-12-12): the « Référentiel Algérie 2026 », second lot, in a real browser — the legal forms, the
// publics with their checklists (a link from a public to its forms), the international circuits in Arabic, then the
// checklist kept on the company file: an action done, an N/A that asks for its reason, the progress.

const locale = (lang) => JSON.parse(readFileSync(path.resolve(SERVER_DIR, `../client/src/i18n/locales/${lang}.json`), 'utf8'));
const fr = locale('fr');
const ar = locale('ar');
const R = fr.referentiel;
const C = fr.referentielChecklist;
const progress = (values) => C.progress.replace(/\{\{(\w+)\}\}/g, (_, key) => String(values[key]));

describe('the référentiel Algérie 2026, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  let pme;
  const nbsp = (s) => s.replace(/[  ]/g, ' ');
  const text = async () => nbsp(await b.ev('document.body.textContent'));
  const choose = (selector, value) =>
    b.ev(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);

  before(async () => {
    t = await boot();
    await t.reset();
    owner = await t.adult({ name: 'Karim Référentiel', finCurrency: 'DZD', finOnboardedAt: new Date() });
    pme = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier PME', currency: 'DZD', publicKey: 'PUB-06' } })).body.entreprise.id;
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1400 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(pme)}); true`);
    await b.clearCookies();
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('the forms, a public that links to its forms and shows its checklist, the international circuits in Arabic', async () => {
    await b.goto(`${site.url}/outils/formes`);
    assert.ok(await b.waitText(R.formes.intro, 20_000));
    await b.waitFor("document.querySelectorAll('.referentiel-card').length === 21", 'the 21 forms');
    await b.type('#referentiel-search', 'EURL');
    await b.waitFor("document.querySelectorAll('.referentiel-card').length === 1 && !!document.getElementById('J02')", 'only the EURL');

    // R45-0: each form has its creation checklist and its obligations; the common steps C-BASE and the sources.
    await b.ev("document.querySelector('#J02 .referentiel-checklist summary').click(); true");
    assert.ok((await text()).includes('Libérer intégralement les apports en nature'), 'the EURL creation steps');
    assert.ok(await b.ev("document.querySelectorAll('#C-BASE .referentiel-actions li').length === 9"), 'the 9 common steps');
    assert.ok(await b.ev("!!document.querySelector('.referentiel-keys a[href=\"https://startup.dz/\"]')"), 'the official sources');
    await b.ev("document.querySelector('#C-BASE').open = true; document.querySelector('.referentiel-keys').open = true; document.querySelector('#referentiel-search').scrollIntoView(); true");
    await b.shot('referentiel-formes');

    await b.goto(`${site.url}/outils/publics`);
    await b.waitFor("document.querySelectorAll('.referentiel-card').length === 17", 'the 17 publics');
    await b.ev("document.querySelector('#P01 .referentiel-checklist summary').click(); true");
    assert.ok((await text()).includes('Contrôler activité dans nomenclature ANAE et carte'), 'the first action of the auto-entrepreneur');
    assert.ok(await b.clickWhere("e => e.closest('#P05') && e.getAttribute('href') === '/outils/formes#J06'"), 'the PME links to the SPA');
    await b.waitFor("location.pathname === '/outils/formes' && location.hash === '#J06' && !!document.getElementById('J06')", 'the SPA, on the forms page');

    await b.ev("localStorage.setItem('lang', 'ar')");
    await b.goto(`${site.url}/outils/international`);
    assert.ok(await b.waitText(ar.referentiel.international.intro, 20_000));
    await b.waitFor("document.querySelectorAll('.referentiel-card').length === 13", 'the 13 circuits');
    assert.ok(await b.ev("/[\\u0600-\\u06FF]/.test(document.querySelector('#I02 .referentiel-name').innerText)"), 'the circuit in Arabic');
    await b.ev("localStorage.setItem('lang', 'fr')");
  });

  test('the checklist of the company file: done, N/A with its reason, the progress on the applicable actions', async () => {
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(owner.id), url: site.url, httpOnly: true });
    await b.goto(`${site.url}/pro/fiche`);
    assert.ok(await b.waitText(C.title, 20_000), 'the checklist block');
    assert.ok((await text()).includes(C.defaultHint), 'publics chosen from the PME by default');
    assert.ok((await text()).includes(progress({ faites: 0, applicables: 15, avancement: 0, na: 0, total: 15 })));

    await choose('#chk-P05-01', 'fait');
    assert.ok(await b.waitText(progress({ faites: 1, applicables: 15, avancement: 7, na: 0, total: 15 }), 15_000), 'one action done');

    await choose('#chk-P05-02', 'na');
    await b.waitFor("!!document.querySelector('#chk-na-P05-02')", 'the reason asked');
    await b.type('#chk-na-P05-02', 'Pas de salarié à ce jour');
    assert.ok(await b.clickContaining(C.saveNa));
    assert.ok(await b.waitText(progress({ faites: 1, applicables: 14, avancement: 7, na: 1, total: 15 }), 15_000), 'N/A leaves the applicable actions');
    assert.ok((await text()).includes('Pas de salarié à ce jour'), 'the reason is shown');
    await b.shot('referentiel-checklist');
  });
});
