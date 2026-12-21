import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// 2026-12-22 — test.txt E1, in a real browser: a typed question answers the figures of the dashboards, a question about a
// part of the space opens it, a question out of the list answers the menu.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const C = fr.business.tools.copilot;
const DA = (n) => n * 100;
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

describe('the copilot of a professional space, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;

  before(async () => {
    t = await boot();
    await t.reset();
    const owner = await t.adult({ name: 'Samia Conseil', finCurrency: 'DZD', finOnboardedAt: new Date() });
    const org = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Samia AE', currency: 'DZD', publicKey: 'PUB-02' } })).body.entreprise.id;
    let n = 0;
    for (const [amount, due, label] of [[50_000, -30, 'Petite mission'], [300_000, -10, 'Grande mission']]) {
      const res = await t.request('POST', '/fin/entreprise/documents', { user: owner, headers: { 'X-Organisation': org, 'Idempotency-Key': `cp-e2e-${n++}` }, json: { kind: 'sale', label, issuedAt: day(-60), dueAt: day(due), amountExcl: DA(amount), taxAmount: 0, currency: 'DZD' } });
      assert.ok(res.status < 400, JSON.stringify(res.body).slice(0, 200));
    }
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1500 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(org)}); true`);
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(owner.id), url: site.url, httpOnly: true });
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  const ask = async (question) => {
    await b.ev(`(() => { const el = document.querySelector('#copilot-question'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(question)}); el.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#copilot-question').form.requestSubmit(); return true; })()`);
  };

  test('the invoices to chase, a figure of the dashboards, a part of the space to open, and the menu for the unknown', async () => {
    await b.goto(`${site.url}/pro/outils`);
    assert.ok(await b.waitFor("!!document.querySelector('#copilot-question')", 'the copilot', 25_000));

    await ask('Quelle facture relancer ?');
    assert.ok(await b.waitFor("!!document.querySelector('#copilot-chase')", 'the invoices to chase', 12_000));
    assert.equal(await b.ev("document.querySelectorAll('#copilot-chase li').length"), 2);
    assert.ok((await b.ev("document.querySelector('.tools-answer').textContent")).includes(C.leads.whoOwes.slice(0, 30)));
    await b.shot('copilote-relance');

    await ask('Suis-je proche du plafond ?');
    assert.ok(await b.waitFor(`document.querySelector('.tools-answer')?.textContent.includes(${JSON.stringify(C.leads.threshold.slice(0, 30))})`, 'the ceiling answer', 12_000));
    assert.ok((await b.ev("document.querySelector('.tools-answer').textContent")).length > 60);

    await ask('Je veux facturer');
    assert.ok(await b.waitFor(`[...document.querySelectorAll('.tools-answer button')].some((e) => e.textContent.includes(${JSON.stringify(fr.business.pilot.tabs.sales)}))`, 'the button to the sales', 12_000));
    await b.ev(`[...document.querySelectorAll('.tools-answer button')].find((e) => e.textContent.includes(${JSON.stringify(fr.business.pilot.tabs.sales)})).click(); true`);
    assert.ok(await b.waitFor("location.pathname.endsWith('/pro/ventes') || !!document.querySelector('#business-tab-sales[aria-current], #business-tab-sales.active')", 'the sales part open', 12_000));

    await b.goto(`${site.url}/pro/outils`);
    assert.ok(await b.waitFor("!!document.querySelector('#copilot-question')", 'the copilot again', 25_000));
    await ask('Quel temps fera-t-il ?');
    assert.ok(await b.waitFor(`document.querySelector('.tools-answer')?.textContent.includes(${JSON.stringify(C.unknown.slice(0, 25))})`, 'the unknown answer', 12_000));
  });
});
