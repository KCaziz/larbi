import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// Lot P (2026-12-06, public_cible 07_PMI): the PMI's production in the browser — its tab, its sites, its
// bill of materials with the standard cost, a running order with its materials, closed with its proof.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const P = fr.business.prod;

describe('the PMI’s production, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  const ids = {};

  const nbsp = (s) => s.replace(/[  ]/g, ' ');
  const text = async () => nbsp(await b.ev('document.body.textContent'));
  const button = (label) => b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(label)}`);
  const day = (iso) => `${iso}T08:00:00.000Z`;

  before(async () => {
    t = await boot();
    await t.reset();
    owner = await t.adult({ name: 'Nadia Industrie', finCurrency: 'DZD', finOnboardedAt: new Date() });
    const org = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Biscuiterie Rouiba', currency: 'DZD', publicKey: 'PUB-07' } });
    ids.org = org.body.entreprise.id;
    const call = async (method, p, json) => {
      const res = await t.request(method, `/fin/entreprise${p}`, { user: owner, headers: { 'X-Organisation': ids.org }, json });
      assert.ok(res.status < 400, `${method} ${p} → ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      return res.body;
    };
    const flour = (await call('POST', '/stock/articles', { name: 'Farine', unit: 'kg' })).article;
    const biscuit = (await call('POST', '/stock/articles', { name: 'Biscuit', unit: 'paquet' })).article;
    const lot = (await call('POST', '/stock/mouvements', { itemId: flour.id, kind: 'in', quantity: 1000, totalCost: 10_000_000, lotRef: 'F-01', movedAt: day('2026-11-02') })).mouvement;
    const usine = (await call('POST', '/production/sites', { kind: 'site', name: 'Usine Rouiba' })).site;
    const atelier = (await call('POST', '/production/sites', { kind: 'workshop', name: 'Atelier cuisson', parentId: usine.id })).site;
    const line = (await call('POST', '/production/sites', { kind: 'line', name: 'Ligne 1', parentId: atelier.id, capacityPerHour: 500, calendar: '2x8' })).site;
    const bom = (await call('POST', '/production/nomenclatures', { productId: biscuit.id, version: 'V1', lossRate: 5, lines: [{ componentId: flour.id, quantity: 0.2, standardCost: 10_000 }] })).nomenclature;
    await call('POST', `/production/nomenclatures/${bom.id}/valider`, {});
    const order = (await call('POST', '/production/ordres', { productId: biscuit.id, workshopId: line.id, targetQuantity: 1000, startAt: day('2026-11-10'), dueAt: day('2099-11-12') })).ordre;
    ids.order = order.id;
    ids.number = order.numero;
    await call('POST', `/production/ordres/${order.id}/lancer`, {});
    await call('POST', `/production/ordres/${order.id}/consommations`, { lotId: lot.id, quantity: 210, movedAt: day('2026-11-10') });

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

  test('the PMI has its Production tab, with its sites, its bill of materials and its running order', async () => {
    await b.goto(`${site.url}/app/entreprise?public=PUB-07`);
    assert.ok(await b.waitFor("!!document.querySelector('#business-tab-production')", 'the production tab', 20_000));
    // 2026-12-25: the space opens on its home, whose path also names « Ordres de fabrication »; the production page is
    // recognised by its own part (the sites). A click that lands before the page is ready is given a second chance.
    const onProduction = () => b.waitFor("!!document.querySelector('#prod-sites')", 'the production page', 10_000);
    await b.ev("document.querySelector('#business-tab-production').click(); true");
    if (!(await onProduction())) await b.ev("document.querySelector('#business-tab-production').click(); true");
    assert.ok(await onProduction());
    assert.ok(await b.waitText(P.orders.title, 15_000));
    const page = await text();
    await b.shot('production-overview');
    const missing = ['Usine Rouiba', 'Atelier cuisson', 'Ligne 1', '500 unités / heure', ids.number, 'Coût standard matière'].filter((expected) => !page.includes(expected));
    assert.deepEqual(missing, [], page.slice(Math.max(0, page.indexOf(P.sites.title) - 20), page.indexOf(P.sites.title) + 400));
    assert.ok(!/business\.prod\.|\{\{/.test(page), 'no raw key nor placeholder on screen');
  });

  test('closing the order with its proof puts the production in stock', async () => {
    await button(P.orders.close);
    assert.ok(await b.waitFor(`!!document.querySelector('#prod-close-good-${ids.order}')`, 'the close form', 10_000));
    await b.type(`#prod-close-good-${ids.order}`, '970');
    await b.type(`#prod-close-proof-${ids.order}`, 'Bon de fin BF-0001');
    await b.shot('production-close-form');
    await button(P.orders.saveClose);
    assert.ok(await b.waitText(P.orders.closed, 15_000));
    const res = await t.request('GET', '/fin/entreprise/stock', { user: owner, headers: { 'X-Organisation': ids.org } });
    assert.equal(res.body.articles.find((a) => a.name === 'Biscuit').quantite, 970);
  });

  // Lot P, 2nd part: the month's steering — the available hours typed, a breakdown declared.
  test('the month’s steering: capacity, a stop, and the summary — no raw key, no formula', async () => {
    const S = P.steer;
    const pick = (selector, index) =>
      b.ev(`(() => { const s = document.querySelector('${selector}'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, s.options[${index}].value); s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await button(P.views.pilotage);
    assert.ok(await b.waitText(S.capacity.title, 15_000));
    for (const expected of [S.consolidated, S.kpi.margin, S.maintenance.title, S.nq.title, S.var.title, S.margin.title, S.energy.title, S.projects.title]) assert.ok((await text()).includes(expected), expected);

    await pick('#steer-hours-site', 1);
    await b.ev("document.querySelector('#steer-hours').value = ''; true");
    await b.type('#steer-hours', '320');
    await button(S.save);
    assert.ok(await b.waitText(S.capacity.saved, 15_000));

    await pick('#steer-stop-site', 1);
    await b.type('#steer-stop-hours', '4');
    await button(S.maintenance.save);
    assert.ok(await b.waitText(S.maintenance.recorded, 15_000));
    assert.ok(await b.waitFor(`document.body.textContent.replace(/[  ]/g, ' ').includes(${JSON.stringify(S.kinds.panne)} + ' · 4 h')`, 'the stop is listed', 15_000));
    const page = await text();
    assert.ok(!/business\.prod\.|\{\{/.test(page), 'no raw key nor placeholder on screen');
    assert.ok(!/[=÷×]/.test(page), `no formula on screen: ${page.match(/.{0,60}[=÷×].{0,60}/)?.[0]}`);
    await b.shot('production-steering');
  });
});
