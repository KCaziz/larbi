import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// Simulateurs IFU, CNAS, CASNOS et recherche d'activités ANAE / CNRC
// (demande du client du 2026-12-12), dans un vrai navigateur, sans compte.
// Les calculs sont vérifiés sur l'API (functional/fiscalSocialSimulators.test.js) ;
// ici : ce que la personne voit.

const locale = (lang) => JSON.parse(readFileSync(path.resolve(SERVER_DIR, `../client/src/i18n/locales/${lang}.json`), 'utf8'));
const fr = locale('fr');
const ar = locale('ar');
const fs = fr.fiscalSocial;
const plain = (text) => (text ?? '').replace(/[\s  ]+/g, ' ').trim();

describe('IFU, CNAS, CASNOS and activities, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;

  const fill = (key, value) => b.type(`#fs-${key}`, String(value));
  const choose = (selector, value) =>
    b.ev(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
  const results = () =>
    b.ev(`[...document.querySelectorAll('.simulator-result')].map((li) => ({
      name: li.querySelector('.simulator-result-name').innerText.trim(),
      value: li.querySelector('.simulator-value').innerText.trim(),
    }))`);
  const valueOf = async (label) => plain((await results()).find((r) => r.name === label)?.value);

  before(async () => {
    t = await boot();
    await t.reset();
    site = await startSite(t.baseUrl);
    b = await Browser.launch();
    await b.goto(`${site.url}/a-propos`);
    await b.ev("localStorage.setItem('lang', 'fr')");
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('the tools page leads to the IFU simulator; general scheme with its schedule', async () => {
    await b.clearCookies();
    await b.goto(`${site.url}/outils`);
    assert.ok(await b.clickWhere("e => e.getAttribute('href') === '/outils/ifu'"), 'the tools page links to the IFU simulator');
    assert.ok(await b.waitText(fs.ifu.intro));
    await fill('salesTurnover', 3000000);
    await fill('otherTurnover', 1000000);
    assert.ok(await b.clickContaining(fr.simulators.compute));
    assert.ok(await b.waitText(fr.simulators.resultsTitle));
    const tax = await valueOf(fs.results.impot);
    assert.ok(tax.includes('270 000'), `IFU 270 000 DA, got ${tax}`);
    const text = plain(await b.text());
    assert.ok(text.includes(plain(fs.ifu.scheduleTitle)), 'the payment schedule is shown');
    assert.ok(text.includes('135 000'), 'first half');
    assert.ok(text.includes('67 500'), 'quarters');
    assert.ok(text.includes('G12 bis'), 'the returns are listed');
  });

  test('auto-entrepreneur below the minimum, and over the ceiling', async () => {
    await b.goto(`${site.url}/outils/ifu`);
    assert.ok(await b.waitText(fs.ifu.intro));
    await choose('#fs-regime', 'auto_entrepreneur');
    await b.waitFor("!!document.querySelector('#fs-turnover')", 'turnover field');
    await fill('turnover', 1000000);
    assert.ok(await b.clickContaining(fr.simulators.compute));
    assert.ok(await b.waitText(fs.ifu.minimumApplied));
    assert.ok((await valueOf(fs.results.impot)).includes('10 000'));
    await fill('turnover', 6000000);
    assert.ok(await b.clickContaining(fr.simulators.compute));
    assert.ok(await b.waitText(fs.ifu.overCeiling.auto_entrepreneur));
    assert.equal(await valueOf(fs.results.impot), plain(fr.simulators.notComputed), 'never a zero');
  });

  test('CNAS: contributions, branches and the declaration rhythm', async () => {
    await b.goto(`${site.url}/outils/cnas`);
    assert.ok(await b.waitText(fs.cnas.intro));
    await fill('grossSalary', 60000);
    await fill('employees', 3);
    assert.ok(await b.clickContaining(fr.simulators.compute));
    assert.ok(await b.waitText(fs.cnas.branchesTitle));
    assert.ok((await valueOf(fs.results.salariale)).includes('5 400'));
    assert.ok((await valueOf(fs.results.patronale)).includes('15 000'));
    assert.ok((await valueOf(fs.results.coutEmployeur)).includes('75 300'));
    const text = plain(await b.text());
    assert.ok(text.includes(plain(fs.cnas.branches.accidentsTravail)));
    assert.ok(text.includes(plain(fs.cnas.declaration.trimestrielle.split(':')[0])), 'fewer than 10: quarterly');
  });

  test('CASNOS: the auto-entrepreneur sees both options, the cheaper one named', async () => {
    await b.goto(`${site.url}/outils/casnos`);
    assert.ok(await b.waitText(fs.casnos.intro));
    await choose('#fs-regime', 'auto_entrepreneur');
    await fill('annualIncome', 1000000);
    assert.ok(await b.clickContaining(fr.simulators.compute));
    assert.ok(await b.waitText(fs.casnos.cheaper.forfait));
    assert.ok((await valueOf(fs.results.cotisation)).includes('150 000'));
    assert.ok((await valueOf(fs.results.forfait)).includes('24 000'));
  });

  test('activities: an ANAE search, then a regulated CNRC code with its authority, in Arabic too', async () => {
    await b.goto(`${site.url}/outils/activites`);
    assert.ok(await b.waitText(fr.activities.intro));
    await b.waitFor("document.querySelectorAll('.activities-item').length > 0", 'ANAE list');
    await b.type('#activities-search', 'développeur');
    await b.waitFor("[...document.querySelectorAll('.activities-item')].every((li) => /d[ée]veloppeur/i.test(li.innerText))", 'filtered list');
    assert.ok(plain(await b.text()).includes(plain(fr.activities.aeEligible)));

    await choose('#activities-source', 'cnrc');
    await b.waitFor("document.querySelectorAll('.activities-badge-R, .activities-badge-L').length > 0", 'CNRC list');
    await b.type('#activities-search', '604617');
    await b.waitFor("document.querySelectorAll('.activities-item').length === 1", 'one code');
    const item = plain(await b.ev("document.querySelector('.activities-item').innerText"));
    assert.ok(item.includes(plain(fr.activities.status.R)), item);
    assert.ok(item.includes('MINISTERE DES FINANCES'), item);

    await b.ev("localStorage.setItem('lang', 'ar')");
    await b.goto(`${site.url}/outils/activites`);
    assert.ok(await b.waitText(ar.activities.intro));
    await b.waitFor("document.querySelectorAll('.activities-item').length > 0", 'ANAE list in Arabic');
    assert.ok(await b.ev("/[\\u0600-\\u06FF]/.test(document.querySelector('.activities-item strong').innerText)"), 'the official Arabic label is shown');
    await b.ev("localStorage.setItem('lang', 'fr')");
  });
});
