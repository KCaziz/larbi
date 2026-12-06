import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// Lot Q (2026-12-06, public_cible 06_PME): the purchasing chain in the browser — an order written, approved,
// received with a refusal; the supplier's evaluation.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const Q = fr.business.pur;

describe('the PME’s purchasing, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  const ids = {};

  const nbsp = (s) => s.replace(/[  ]/g, ' ');
  const text = async () => nbsp(await b.ev('document.body.textContent'));
  const button = (label) => b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(label)}`);
  const pick = (selector, index) =>
    b.ev(`(() => { const s = document.querySelector('${selector}'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, s.options[${index}].value); s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  const clear = (selector) => b.ev(`(() => { const i = document.querySelector('${selector}'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ''); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);

  before(async () => {
    t = await boot();
    await t.reset();
    owner = await t.adult({ name: 'Samir Achats', finCurrency: 'DZD', finOnboardedAt: new Date() });
    const org = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atlas Équipements', currency: 'DZD', publicKey: 'PUB-06' } });
    ids.org = org.body.entreprise.id;
    const call = async (method, p, json) => {
      const res = await t.request(method, `/fin/entreprise${p}`, { user: owner, headers: { 'X-Organisation': ids.org }, json });
      assert.ok(res.status < 400, `${method} ${p} → ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      return res.body;
    };
    ids.supplier = (await call('POST', '/tiers', { kind: 'supplier', name: 'Quincaillerie Benali' })).tiers.id;
    ids.item = (await call('POST', '/stock/articles', { name: 'Vis inox', unit: 'boîte' })).article.id;

    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1100 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(ids.org)}); true`);
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(owner.id), url: site.url, httpOnly: true });
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('an order written in the Purchasing tab, created as a draft and approved', async () => {
    await b.goto(`${site.url}/app/entreprise?public=PUB-06`);
    assert.ok(await b.waitFor("!!document.querySelector('#business-tab-purchasing')", 'the purchasing tab', 20_000));
    await b.ev("document.querySelector('#business-tab-purchasing').click(); true");
    assert.ok(await b.waitText(Q.orders.title, 15_000));
    assert.ok((await text()).includes(Q.orders.step1), 'the empty state guides in three steps');

    await b.ev("document.querySelector('.trade-details summary').click(); true");
    await pick('#pur-supplier', 1);
    // The article of the first line, then its quantity and price.
    await b.ev(`(() => { const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === ${JSON.stringify(ids.item)})); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, ${JSON.stringify(ids.item)}); s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await b.type('#pur-line-qty-0', '100');
    await b.type('#pur-line-price-0', '450');
    await b.shot('purchasing-order-form');
    await button(Q.orders.create);
    assert.ok(await b.waitText(Q.orders.created, 15_000));
    await button(Q.orders.filters.draft);
    assert.ok(await b.waitText('BC-', 10_000));
    await button(Q.orders.approve);
    assert.ok(await b.waitText(Q.orders.approved, 15_000));
  });

  test('received with a refusal: its defect, the reception gap, the stock', async () => {
    await button(Q.orders.filters.open);
    await button(Q.receptions.receive);
    const orders = await t.request('GET', '/fin/entreprise/achats', { user: owner, headers: { 'X-Organisation': ids.org } });
    const line = orders.body.commandes[0].lignes[0];
    assert.ok(await b.waitFor(`!!document.querySelector('#pur-accepted-${line.id}')`, 'the reception form', 10_000));
    await b.type(`#pur-proof-${orders.body.commandes[0].id}`, 'BL-0042');
    await clear(`#pur-accepted-${line.id}`);
    await b.type(`#pur-accepted-${line.id}`, '95');
    assert.ok(await b.waitFor(`!!document.querySelector('#pur-defect-${line.id}')`, 'the defect is asked', 10_000));
    await b.type(`#pur-defect-${line.id}`, 'Boîtes abîmées');
    await b.shot('purchasing-reception-form');
    await button(Q.receptions.save);
    assert.ok(await b.waitText(Q.receptions.recorded, 15_000));
    assert.ok(await b.waitText(Q.orders.receptionGap, 10_000));
    const page = await text();
    assert.ok(!/business\.pur\.|\{\{/.test(page), 'no raw key nor placeholder on screen');
    assert.ok(page.includes(Q.suppliers.title));
    await b.shot('purchasing-after-reception');
    const stock = await t.request('GET', '/fin/entreprise/stock', { user: owner, headers: { 'X-Organisation': ids.org } });
    assert.equal(stock.body.articles.find((a) => a.id === ids.item).quantite, 95);
  });
});
