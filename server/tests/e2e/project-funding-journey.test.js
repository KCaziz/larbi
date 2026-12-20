import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// test.txt D2 (2026-12-20), in a real browser: the financing plan of a diaspora project — own funds sent from abroad
// at a dated rate, a bank loan with its instalment, a planned public scheme; the gap, the mix and the calendar.
// The rules themselves: functional/finProjectFunding.test.js.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const F = fr.business.dia.funding;

describe('the financing plan of a project, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let project;
  let org;
  const setValue = (selector, value) =>
    b.ev(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
  const choose = (selector, value) =>
    b.ev(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);

  before(async () => {
    t = await boot();
    await t.reset();
    const owner = await t.adult({ name: 'Nadia Lyon', finCurrency: 'EUR', finOnboardedAt: new Date() });
    org = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Projets Kabylie', currency: 'EUR', publicKey: 'PUB-10' } })).body.entreprise.id;
    project = (await t.request('POST', '/fin/entreprise/projets', { user: owner, headers: { 'X-Organisation': org, 'Idempotency-Key': 'd2-e2e' }, json: { name: 'Atelier Tizi Ouzou', kind: 'industrie', budget: 800_000_000, currency: 'DZD', initialWorkingCapital: 100_000_000 } })).body.projet;
    // The received own funds, at a dated rate (the rate field of the screen is tested on the expenses already).
    const funded = await t.request('POST', `/fin/entreprise/projets/${project.id}/financements`, { user: owner, headers: { 'X-Organisation': org, 'Idempotency-Key': 'd2-e2e-f1' }, json: { kind: 'apport_devises', label: 'Épargne en France', amount: 2_000_000, currency: 'EUR', rate: 250, rateDate: '2026-12-01', rateSource: 'Banque d’Algérie', status: 'received' } });
    assert.equal(funded.status, 201, JSON.stringify(funded.body).slice(0, 200));
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1600 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(org)}); localStorage.setItem('fincludia.organisation.projets', ${JSON.stringify(org)}); true`);
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(owner.id), url: site.url, httpOnly: true });
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('a loan and a planned scheme are added; the gap, the mix, the instalment and the calendar follow', async () => {
    await b.goto(`${site.url}/projets/tableau-de-bord?projet=${project.id}`);
    const plan = `#funding-plan-${project.id}`;
    assert.ok(await b.waitFor(`!!document.querySelector('${plan}')`, 'the financing plan', 20_000));
    assert.ok(await b.waitText('Épargne en France'));

    const id = project.id;
    assert.ok(await choose(`#funding-kind-${id}`, 'credit'));
    await b.waitFor(`!!document.querySelector('#funding-rate-${id}')`, 'the cost of a debt');
    await b.type(`#funding-label-${id}`, 'Crédit d’investissement');
    await b.type(`#funding-amount-${id}`, '3000000');
    assert.ok(await choose(`#funding-status-${id}`, 'confirmed'));
    assert.ok(await setValue(`#funding-date-${id}`, '2027-03-10'));
    await b.type(`#funding-rate-${id}`, '7');
    await b.type(`#funding-months-${id}`, '60');
    assert.ok(await b.click(F.add));
    assert.ok(await b.waitFor(`document.querySelectorAll('${plan} [data-funding-line]').length === 2`, 'the loan listed', 15_000));

    assert.ok(await choose(`#funding-kind-${id}`, 'aide_publique'));
    await b.type(`#funding-label-${id}`, 'Dispositif public');
    await b.type(`#funding-amount-${id}`, '500000');
    assert.ok(await setValue(`#funding-date-${id}`, '2027-06-15'));
    assert.ok(await b.click(F.add));
    assert.ok(await b.waitFor(`document.querySelectorAll('${plan} [data-funding-line]').length === 3`, 'the scheme listed', 15_000));

    const text = await b.ev(`document.querySelector('${plan}').innerText`);
    assert.match(text.replace(/\s/g, ''), /9000000/, 'the need: budget + working capital');
    assert.match(text.replace(/\s/g, ''), /8000000/, 'secured: received + confirmed');
    assert.ok(await b.ev(`document.querySelector('${plan} [data-funding=mix]').innerText.includes('59')`), 'the mix line with the instalment');
    assert.ok(await b.ev(`document.querySelectorAll('${plan} [data-funding=calendar] tbody tr').length === 3`), 'three months of inflows');
    assert.ok(text.includes(F.notCovered));
    await b.shot('projet-plan-financement');

    // The scheme is granted for 1 000 000: the need is covered in June 2027.
    const line = await b.ev(`document.querySelector('${plan} [data-funding-line][data-status=planned]').dataset.fundingLine`);
    assert.ok(await choose(`${plan} [data-funding-line="${line}"] select`, 'confirmed'));
    assert.ok(await b.waitFor(`document.querySelector('${plan} [data-funding-line="${line}"]')?.dataset.status === 'confirmed'`, 'confirmed', 15_000));
  });
});
