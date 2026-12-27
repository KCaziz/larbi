import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// Lot Q, 2nd part (2026-12-06, public_cible 06_PME): a customer order confirmed, delivered and invoiced in the
// browser; the depots view; a cost centre and an invoice linked to it.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const E = fr.business.erp;
const Q = fr.business.pur;

describe('the PME’s customer orders, depots and cost centres, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  const ids = {};

  const nbsp = (s) => s.replace(/[  ]/g, ' ');
  const text = async () => nbsp(await b.ev('document.body.textContent'));
  const button = (label) => b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(label)}`);
  const choose = (test, value) =>
    b.ev(`(() => { const s = [...document.querySelectorAll('select')].find(${test}); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, ${JSON.stringify(value)}); s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  const noRawKey = async () => assert.ok(!/business\.(erp|pur)\.|\{\{/.test(await text()), 'no raw key nor placeholder on screen');
  const api = (method, p, json) => t.request(method, `/fin/entreprise${p}`, { user: owner, headers: { 'X-Organisation': ids.org }, json });

  before(async () => {
    t = await boot();
    await t.reset();
    owner = await t.adult({ name: 'Samir Ventes', finCurrency: 'DZD', finOnboardedAt: new Date() });
    const org = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atlas Équipements', currency: 'DZD', publicKey: 'PUB-06' } });
    ids.org = org.body.entreprise.id;
    const ok = async (method, p, json) => {
      const res = await api(method, p, json);
      assert.ok(res.status < 400, `${method} ${p} → ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      return res.body;
    };
    ids.client = (await ok('POST', '/tiers', { kind: 'client', name: 'BTP El Amel' })).tiers.id;
    ids.item = (await ok('POST', '/stock/articles', { name: 'Vis inox', unit: 'boîte' })).article.id;
    await ok('POST', '/stock/mouvements', { itemId: ids.item, kind: 'in', quantity: 100, totalCost: 100_000, lotRef: 'V-01', movedAt: new Date(Date.now() - 5 * 86_400_000).toISOString() });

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

  test('a customer order written, confirmed, delivered and invoiced', async () => {
    await b.goto(`${site.url}/app/entreprise?public=PUB-06`);
    assert.ok(await b.waitFor("!!document.querySelector('#business-tab-purchasing')", 'the purchasing tab', 20_000));
    await b.ev("document.querySelector('#business-tab-purchasing').click(); true");
    assert.ok(await b.waitFor("!!document.querySelector('#erp-view-sales')", 'the view switch', 15_000));
    await b.ev("document.querySelector('#erp-view-sales').click(); true");
    assert.ok(await b.waitText(E.so.empty, 15_000));

    await b.ev("document.querySelector('.trade-details summary').click(); true");
    await choose("(x) => x.id === 'so-client'", ids.client);
    // The articles come from the depots view, read separately: wait until the line offers the article.
    assert.ok(await b.waitFor(`[...document.querySelectorAll('select option')].some((o) => o.value === ${JSON.stringify(ids.item)})`, 'the article in the order line', 15_000));
    await choose(`(x) => [...x.options].some((o) => o.value === ${JSON.stringify(ids.item)})`, ids.item);
    await b.type('#so-line-qty-0', '40');
    await b.type('#so-line-price-0', '25');
    await b.shot('erp-sales-order-form');
    await button(Q.orders.create);
    assert.ok(await b.waitText(E.so.created, 15_000));
    await button(E.so.filters.draft);
    assert.ok(await b.waitText('CC-', 10_000));
    await button(E.so.confirm);
    assert.ok(await b.waitText(E.so.confirmed, 15_000));

    await button(E.so.filters.open);
    await button(E.so.deliver);
    assert.ok(await b.waitText(E.so.saveDelivery, 10_000));
    await button(E.so.saveDelivery);
    assert.ok(await b.waitText(E.so.deliveredOk, 15_000));
    await button(E.so.filters.all);
    assert.ok(await b.waitText('BL-', 10_000));
    await button(E.so.invoice);
    assert.ok(await b.waitText(E.so.issueInvoice, 10_000));
    await button(E.so.issueInvoice);
    assert.ok(await b.waitText(E.so.invoicedOk, 15_000));
    await noRawKey();
    await b.shot('erp-sales-order-invoiced');

    const orders = await api('GET', '/commandes-clients');
    const row = orders.body.commandes[0];
    assert.deepEqual([row.statut, row.factureHT, row.lignes[0].facture], ['delivered', 100_000, 40]);
    const stock = await api('GET', '/depots');
    assert.equal(stock.body.articles.find((a) => a.id === ids.item).quantite, 60, 'drawn once, at the delivery');
  });

  test('the depots view: stock per depot and a new depot', async () => {
    await b.ev("document.querySelector('#erp-view-depots').click(); true");
    assert.ok(await b.waitText(E.depots.title, 15_000));
    assert.ok((await text()).includes(E.depots.main));
    await b.ev(`[...document.querySelectorAll('summary')].find((e) => e.textContent.trim() === ${JSON.stringify(E.depots.add)}).click(); true`);
    await b.type('#dep-name', 'Dépôt Oran');
    await button(E.depots.create);
    assert.ok(await b.waitText(E.depots.created, 15_000));
    await noRawKey();
    await b.shot('erp-depots');
  });

  test('the Analytique tab: a centre and the invoice linked to it', async () => {
    assert.ok(await b.waitFor("!!document.querySelector('#business-tab-analytics')", 'the analytics tab', 10_000));
    await b.ev("document.querySelector('#business-tab-analytics').click(); true");
    assert.ok(await b.waitText(E.ana.empty, 15_000));
    await b.ev("document.querySelector('.trade-details summary').click(); true");
    await b.type('#ana-name', 'Chantier Arzew');
    await button(E.ana.create);
    assert.ok(await b.waitText(E.ana.created, 15_000));
    assert.ok(await b.waitText(E.ana.noKey, 10_000));
    const centre = (await api('GET', '/analytique')).body.centres[0];
    await choose("(x) => (x.getAttribute('aria-label') ?? '').startsWith('Centre de la facture')", centre.id);
    assert.ok(await b.waitText(E.ana.assigned, 15_000));
    await noRawKey();
    await b.shot('erp-analytics');
    const view = (await api('GET', '/analytique')).body;
    assert.equal(view.centres[0].ventes, 100_000);
  });
});
