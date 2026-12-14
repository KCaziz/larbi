import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// R45-A (2026-12-14): the register of countries (FATF, EU list, agreements of Algeria), the SCF chart of accounts,
// the references found by the search bar of the professional windows, and the alert of a trade operation.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const C = fr.countries;

describe('the countries and the SCF chart, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  const text = async () => (await b.ev('document.body.textContent')).replace(/[  ]/g, ' ');
  const choose = (selector, value) =>
    b.ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);

  before(async () => {
    t = await boot();
    await t.reset();
    await t.prisma.platformSetting.deleteMany({ where: { key: 'tradeCountryLists' } });
    owner = await t.adult({ name: 'Nadia Export', finCurrency: 'DZD', finOnboardedAt: new Date() });
    const org = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Export Atlas', currency: 'DZD', publicKey: 'PUB-09' } });
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1300 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(org.body.entreprise.id)}); true`);
    await b.clearCookies();
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('the register: the FATF call for action, a country reached by its anchor', async () => {
    await b.goto(`${site.url}/outils/pays`);
    assert.ok(await b.waitText(C.intro.slice(0, 60), 20_000));
    await b.waitFor("document.querySelectorAll('.referentiel-card').length > 100", 'the countries');
    await choose('#countries-filter', 'call');
    await b.waitFor("document.querySelectorAll('.referentiel-card').length === 3", 'the 3 countries of the call for action');
    assert.ok(await b.ev("!!document.getElementById('pays-IR') && !!document.getElementById('pays-KP') && !!document.getElementById('pays-MM')"));
    await b.shot('pays-gafi');

    await b.goto(`${site.url}/outils/pays#TN`);
    await b.waitFor("!!document.getElementById('pays-TN')", 'Tunisia');
    assert.ok((await text()).includes(C.agreements.gzale), 'Tunisia is in the GAFTA');
  });

  test('the SCF chart: a search by number', async () => {
    await b.goto(`${site.url}/outils/scf`);
    assert.ok(await b.waitText(fr.scf.title, 20_000));
    await b.type('#scf-search', '401');
    await b.waitFor("!!document.getElementById('scf-401') && !document.getElementById('scf-512')", 'the account 401 only');
    await b.shot('scf-401');
  });

  test('the search bar finds the references, and a trade operation warns about its country', async () => {
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(owner.id), url: site.url, httpOnly: true });
    await b.goto(`${site.url}/international`);
    assert.ok(await b.waitFor("!!document.querySelector('#screen-search-input')", 'the search bar', 20_000));
    await b.ev("document.querySelector('#screen-search-input').focus(); true");
    await b.type('#screen-search-input', 'fournisseurs');
    // The heading of the group is in capitals (CSS): wait on the text of the document.
    await b.waitFor(`document.querySelector('.global-search-panel')?.textContent.includes(${JSON.stringify(fr.search.groups.references)})`, 'the references group', 15_000);
    assert.ok((await text()).includes(fr.search.references.scf), 'the SCF accounts');
    await b.shot('recherche-references');
    await b.ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true");

    await b.goto(`${site.url}/international`);
    assert.ok(await b.waitFor("!!document.querySelector('#business-tab-trade')", 'the trade tab', 15_000));
    await b.ev("document.querySelector('#business-tab-trade').click(); true");
    assert.ok(await b.waitFor("!!document.querySelector('#operation-country')", 'the operation form', 15_000));
    await b.type('#operation-country', 'IR');
    assert.ok(await b.waitFor("!!document.querySelector('.country-alert-danger')", 'the FATF alert', 15_000));
    assert.ok((await text()).includes(C.fatf.call_action));
    await b.ev("document.querySelector('.country-alert').scrollIntoView({ block: 'center' }); true");
    await b.shot('operation-pays-alerte');
  });

  test('the administration: a country updated with its decision, kept in the history', async () => {
    const admin = await t.admin();
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(admin.id), url: site.url, httpOnly: true });
    await b.goto(`${site.url}/admin/pays`);
    assert.ok(await b.waitText(fr.adminCountries.listsTitle, 20_000));
    await b.waitFor("document.querySelectorAll('tbody tr').length > 100", 'the register');
    assert.ok(await b.clickWhere(`e => e.tagName === 'BUTTON' && e.getAttribute('aria-label') === ${JSON.stringify(fr.adminCountries.editOne.replace('{{iso}}', 'TN'))}`));
    await b.waitFor("document.querySelector('#country-iso')?.value === 'TN'", 'the form of Tunisia');
    await choose('#country-fatf', 'grey');
    await b.type('#country-decision', 'Plénière de test');
    assert.ok(await b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(fr.adminCountries.save)}`));
    assert.ok(await b.waitText(fr.adminCountries.saved.replace('{{iso}}', 'TN'), 15_000));
    const row = await t.prisma.tradeCountry.findUnique({ where: { iso: 'TN' } });
    assert.equal(row.fatf, 'grey');
    const change = await t.prisma.tradeCountryChange.findFirst({ where: { iso: 'TN' }, orderBy: { createdAt: 'desc' } });
    assert.equal(change.decision, 'Plénière de test');
    await b.shot('admin-pays');
  });
});
