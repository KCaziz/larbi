import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// 2026-12-19 (« pour les auto-entrepreneurs la comptabilisation se fait mal »): an auto-entrepreneur invoices without
// VAT, finds the register of its receipts and expenses with the IFU worked by hand, and its G12 is no longer at 0.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const R = fr.business.register;
const y = new Date().getUTCFullYear();
const DA = (n) => n * 100;

describe('the auto-entrepreneur register, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  const digits = (selector) => b.ev(`(document.querySelector(${JSON.stringify(selector)})?.textContent ?? '').replace(/\\D/g, '')`);

  before(async () => {
    t = await boot();
    await t.reset();
    const owner = await t.adult({ name: 'Samia Conseil', finCurrency: 'DZD', finOnboardedAt: new Date() });
    const ae = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Samia AE', currency: 'DZD', publicKey: 'PUB-02' } })).body.entreprise.id;
    let n = 0;
    const ok = async (method, p, json) => {
      const res = await t.request(method, `/fin/entreprise${p}`, { user: owner, headers: { 'X-Organisation': ae, 'Idempotency-Key': `ae-e2e-${n++}` }, json });
      assert.ok(res.status < 400, `${method} ${p} → ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      return res.body;
    };
    const day = (m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const a = (await ok('POST', '/documents', { kind: 'sale', label: 'Site vitrine', issuedAt: day(1, 5), amountExcl: DA(400000), taxAmount: 0, currency: 'DZD' })).document;
    await ok('POST', `/documents/${a.id}/reglements`, { value: DA(250000), receivedAt: day(1, 20), currency: 'DZD', method: 'virement' });
    const p = (await ok('POST', '/documents', { kind: 'purchase', number: 'F-77', label: 'Ordinateur', issuedAt: day(1, 6), amountExcl: DA(84000), taxAmount: DA(16000), currency: 'DZD' })).document;
    await ok('POST', `/documents/${p.id}/reglements`, { value: DA(100000), receivedAt: day(1, 7), currency: 'DZD', method: 'cheque' });

    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1400 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(ae)}); true`);
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(owner.id), url: site.url, httpOnly: true });
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('the sale form offers no VAT under the IFU', async () => {
    await b.goto(`${site.url}/pro/ventes`);
    assert.ok(await b.waitFor("!!document.querySelector('#business-no-vat')", 'the no-VAT note', 20_000));
    assert.equal(await b.ev("!!document.querySelector('#business-tax')"), false, 'no VAT field on a sale');
    assert.ok((await b.ev('document.body.textContent')).includes(fr.business.inv.noVatUnderIfu));
  });

  test('the register, the IFU at its minimum, the PE statements behind C02', async () => {
    await b.goto(`${site.url}/pro/comptabilite`);
    assert.ok(await b.waitText(R.title, 20_000), 'the register under Comptabilité');
    assert.ok(await b.waitFor("!!document.querySelector('#register-summary tr[data-figure=ca] td')", 'the summary', 15_000));
    assert.equal(await digits('#register-summary tr[data-figure=ca] td'), String(DA(400000)), 'turnover invoiced');
    assert.equal(await digits('#register-summary tr[data-figure=encaisse] td'), String(DA(250000)), 'receipts collected');
    assert.equal(await digits('#register-summary tr[data-figure=depenses] td'), String(DA(100000)), 'expenses paid TTC');
    assert.equal(await digits('#register-summary tr[data-figure=solde] td'), String(DA(150000)));
    // Taxable turnover: 250 000 collected, no refund (expenses not deducted) × 0,5 % = 1 250, below the minimum: 10 000.
    assert.equal(await digits('#register-taxable tr[data-figure=net] td'), String(DA(250000)));
    assert.equal(await digits('#register-taxable tr[data-figure=ifu] td'), String(DA(10000)));
    assert.equal(await digits('#register-summary tr[data-figure=casnos] td'), String(DA(24000)));
    assert.equal(await b.ev("document.querySelectorAll('#register-receipts tr[data-register-line]').length"), 1);
    assert.equal(await b.ev("document.querySelectorAll('#register-expenses tr[data-register-line]').length"), 1);
    assert.ok(await b.waitFor("!!document.querySelector('#register-c02')", 'PE states not imposed on an auto-entrepreneur', 5000));
    assert.equal(await b.ev("!!document.querySelector('#small-pe03')"), false);
    await b.ev("document.querySelector('#register-title').scrollIntoView(); true");
    await b.shot('auto-entrepreneur-registre');
    await b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.includes(${JSON.stringify(R.c02Show)})`);
    assert.ok(await b.waitFor("!!document.querySelector('#small-entity-title')", 'the PE statements on request', 10_000));
  });

  // 2026-12-20: the client's remarks — invoices by state, the owner's money apart, the real cash, its own report and home.
  test('invoices by state, owner moves, real cash, AE report and home', async () => {
    await b.goto(`${site.url}/pro/comptabilite`);
    assert.ok(await b.waitFor("!!document.querySelector('#register-sales tr[data-invoice-state]')", 'the sales invoices', 15_000));
    assert.equal(await b.ev("document.querySelector('#register-sales tr[data-invoice-state]').dataset.invoiceState"), 'partielle');
    assert.equal(await b.ev("document.querySelector('#register-purchases tr[data-invoice-state]').dataset.invoiceState"), 'payee');
    assert.ok(await b.waitFor("!!document.querySelector('#owner-move-form')", 'the owner moves form', 10_000));
    await b.ev(`(() => {
      const form = document.querySelector('#owner-move-form');
      const kind = form.querySelector('select');
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(kind, 'apport'); kind.dispatchEvent(new Event('change', { bubbles: true }));
      const input = document.querySelector('#owner-move-value');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '30000');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await b.ev("document.querySelector('#owner-move-form button[type=submit]').click(); true");
    assert.ok(await b.waitFor("!!document.querySelector('#owner-moves-list tr[data-owner-move=apport]')", 'the money put in, listed', 10_000));
    // Real cash: 0 + 30 000 put in + 250 000 collected − 100 000 paid = 180 000.
    assert.ok(await b.waitFor("(document.querySelector('#owner-cash tr[data-cash=fin] td')?.textContent ?? '').replace(/\\D/g, '') === '18000000'", 'the real cash', 10_000));
    // The turnover did not move: the money put in is not a receipt.
    assert.equal(await b.ev("document.querySelectorAll('#register-receipts tr[data-register-line]').length"), 1);
    await b.ev("document.querySelector('#owner-moves').scrollIntoView(); true");
    await b.shot('auto-entrepreneur-tresorerie');

    await b.goto(`${site.url}/pro/rapports`);
    assert.ok(await b.waitFor("!!document.querySelector('#ae-report-activity')", 'the AE management report', 15_000));
    assert.ok(await b.waitFor("!!document.querySelector('#ae-report-closing')", 'its year-end position', 10_000));
    // The real cash at the year end includes the money put in: 180 000, not the 150 000 of receipts − expenses.
    assert.ok(await b.waitFor("(document.querySelector('#ae-report-closing tr[data-ae-report=tresorerie] td')?.textContent ?? '').replace(/\\D/g, '') === '18000000'", 'the real cash in the report', 10_000));
    await b.shot('auto-entrepreneur-rapport');

    await b.goto(`${site.url}/pro`);
    assert.ok(await b.waitFor("!!document.querySelector('#home-real-cash')", 'the real cash on the home', 15_000));
    // 2026-12-20 (the client): the AE's activity block (invoiced, collected, still to collect, margin); no scheme at all.
    assert.ok(await b.waitFor("!!document.querySelector('#ae-activity-figures [data-figure=facture]')", 'the invoiced turnover on the home', 10_000));
    assert.ok(await b.waitFor("!!document.querySelector('#ae-activity-figures [data-figure=encaisse]')", 'the collected turnover on the home', 10_000));
    assert.equal(await b.ev("!!document.querySelector('.schema-links:not(.project-model-links), #ae-schemes')"), false, 'no accounting scheme for the AE');
    assert.ok(await b.waitFor("!!document.querySelector('#home-real-cash tr[data-cash=activite]') && !!document.querySelector('#home-real-cash tr[data-cash=capital]')", 'activity and personal capital apart', 10_000));
    assert.equal(await b.ev("!!document.querySelector('#business-cash')"), false, 'no standard cash block for the AE');
    // AE correctifs §2/§6 (2026-12-20): the cash margin of the activity, its detail and the real cash, from the register:
    // 250 000 collected − 100 000 paid = 150 000 (60 %); cash 180 000.
    assert.ok(await b.waitFor("!!document.querySelector('#ae-activity-figures [data-figure=marge]')", 'the margin tile', 10_000));
    assert.ok((await digits('#ae-activity-figures [data-figure=marge] dd')).startsWith('15000000'), 'margin 150 000');
    assert.ok((await b.ev("document.querySelector('#ae-activity-figures [data-figure=marge] dd').textContent")).includes('60 %'), 'rate 60 %');
    assert.ok((await digits('#ae-activity-figures [data-figure=tresorerie] dd')).startsWith('18000000'), 'cash 180 000');
    await b.ev("document.querySelector('#ae-margin-detail summary').click(); true");
    assert.equal(await digits('#ae-margin-detail tr[data-margin=depenses] td'), '10000000', 'the expenses paid TTC in the detail');
    await b.ev("document.querySelector('#ae-activity').scrollIntoView(); true");
    await b.shot('auto-entrepreneur-accueil');
    await b.ev("document.querySelector('#ae-margin-open-register').click(); true");
    assert.ok(await b.waitFor("location.pathname === '/pro/comptabilite'", 'the margin opens the register', 10_000));
    // The period of the home (AE correctifs §2): kept in the address, so going back keeps it. This month nothing was
    // collected (everything is in January): 0 and a rate « not computable » (unless the test runs in January).
    await b.goto(`${site.url}/pro?periode=mois`);
    assert.ok(await b.waitFor("document.querySelector('#ae-period-kind')?.value === 'mois' && !!document.querySelector('#ae-activity-period')", 'the month chosen', 15_000));
    if (new Date().getMonth() !== 0) {
      assert.ok(await b.waitFor(`document.querySelector('#ae-activity-figures [data-figure=marge] dd')?.textContent.includes(${JSON.stringify(fr.business.aeActivity.margin.noRate)})`, 'rate not computable', 10_000));
    }
    await b.ev("document.querySelector('#ae-margin-detail summary').click(); true");
    await b.ev("document.querySelector('#ae-margin-open-register').click(); true");
    assert.ok(await b.waitFor("location.pathname === '/pro/comptabilite'", 'the register', 10_000));
    await b.ev('history.back(); true');
    assert.ok(await b.waitFor("location.search.includes('periode=mois') && document.querySelector('#ae-period-kind')?.value === 'mois'", 'back to the same period', 10_000));
    await b.goto(`${site.url}/pro`);

    await b.goto(`${site.url}/pro/fiche`);
    assert.ok(await b.waitFor("!!document.querySelector('#pro-account')", 'the professional account', 15_000));
    assert.equal(await b.ev("!!document.querySelector('#org-identity')"), false, 'no company identity in the AE space');
  });

  // AE correctifs §3: one payment for the invoices picked, with its bank reference.
  test('the rest of an invoice settled by a grouped payment from the register', async () => {
    await b.goto(`${site.url}/pro/comptabilite`);
    assert.ok(await b.waitFor("!!document.querySelector('#register-sales input[data-settle-pick]')", 'an open invoice to pick', 15_000));
    await b.ev("document.querySelector('#register-sales input[data-settle-pick]').click(); true");
    assert.ok(await b.waitFor("!!document.querySelector('#grouped-payment')", 'the grouped payment form', 10_000));
    await b.ev(`(() => {
      const input = document.querySelector('#grouped-payment input:not([type=date])');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'VIR-E2E-1');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await b.ev("document.querySelector('#grouped-payment button[type=submit]').click(); true");
    assert.ok(await b.waitFor("document.querySelector('#register-sales tr[data-invoice-state]')?.dataset.invoiceState === 'payee'", 'the invoice paid', 15_000));
  });

  // AE correctifs T11: the past year closed by its owner after confirming, then reopened with a reason.
  test('the past year closed, then reopened with a reason', async () => {
    await b.goto(`${site.url}/pro/comptabilite`);
    assert.ok(await b.waitFor("!!document.querySelector('#register-year')", 'the year picker', 15_000));
    await b.ev(`(() => {
      const select = document.querySelector('#register-year');
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, '${y - 1}');
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    assert.ok(await b.waitFor("!!document.querySelector('#year-closing-confirm') && !!document.querySelector('#year-closing-checks')", 'the closing form and its checks', 15_000));
    await b.ev("document.querySelector('#year-closing-confirm').click(); true");
    await b.ev("document.querySelector('#year-closing form button[type=submit]').click(); true");
    assert.ok(await b.waitFor("document.querySelector('#year-closing')?.dataset.closed === 'yes'", 'the year closed', 15_000));
    await b.ev("document.querySelector('#year-closing').scrollIntoView(); true");
    await b.shot('auto-entrepreneur-cloture');
    await b.ev(`(() => {
      const input = document.querySelector('#year-closing form input');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Facture oubliée');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await b.ev("document.querySelector('#year-closing form button[type=submit]').click(); true");
    assert.ok(await b.waitFor("document.querySelector('#year-closing')?.dataset.closed === 'no' && document.querySelector('#year-closing').textContent.includes('Facture oubliée')", 'reopened, with its reason', 15_000));
  });
});
