import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// test.txt C1 / C2 (2026-12-16): a micro-enterprise and a micro-importer, which keep a cash accounting, find their
// financial statements (PE01 / PE02, PE03, PE04) in a real browser — the receipts and expenses of their invoices,
// the closing inventory entered on screen, the result of the case worked by hand (tests/functional/finSmallEntity).

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const S = fr.business.smallEntity;
const y = new Date().getUTCFullYear() - 1;
const DA = (n) => n * 100;

describe('the statements of the small entities, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  let micro;
  let importer;
  const digits = (selector) => b.ev(`(document.querySelector(${JSON.stringify(selector)})?.textContent ?? '').replace(/\\D/g, '')`);

  before(async () => {
    t = await boot();
    await t.reset();
    owner = await t.adult({ name: 'Amel Épicerie', finCurrency: 'DZD', finOnboardedAt: new Date() });
    micro = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Épicerie Amel', currency: 'DZD', publicKey: 'PUB-05' } })).body.entreprise.id;
    importer = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Cabas Amel', currency: 'DZD', publicKey: 'PUB-08' } })).body.entreprise.id;
    let n = 0;
    const ok = async (method, p, json) => {
      const res = await t.request(method, `/fin/entreprise${p}`, { user: owner, headers: { 'X-Organisation': micro, 'Idempotency-Key': `pe-e2e-${n++}` }, json });
      assert.ok(res.status < 400, `${method} ${p} → ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      return res.body;
    };
    const doc = (kind, issuedAt, amountExcl, taxAmount = 0) => ({ kind, ...(kind === 'purchase' ? { number: 'F-2207' } : {}), label: 'Marchandises', issuedAt, amountExcl: DA(amountExcl), taxAmount: DA(taxAmount), currency: 'DZD' });
    const pay = (value, receivedAt) => ({ value: DA(value), receivedAt, currency: 'DZD' });
    // Its sales carry VAT: a micro-enterprise above the IFU threshold, under the real regime.
    await ok('PUT', '/fiscalite/regime', { regime: 'reel' });
    const s0 = (await ok('POST', '/documents', doc('sale', `${y - 1}-12-15`, 100000))).document;
    await ok('POST', `/documents/${s0.id}/reglements`, pay(100000, `${y}-02-10`));
    const s1 = (await ok('POST', '/documents', doc('sale', `${y}-03-01`, 300000, 57000))).document;
    await ok('POST', `/documents/${s1.id}/reglements`, pay(200000, `${y}-03-20`));
    const s2 = (await ok('POST', '/documents', doc('sale', `${y}-05-01`, 50000))).document;
    await ok('POST', `/documents/${s2.id}/avoirs`, { issuedAt: `${y}-05-10`, amountExcl: DA(10000) });
    await ok('POST', `/documents/${s2.id}/reglements`, pay(40000, `${y}-05-15`));
    const p1 = (await ok('POST', '/documents', doc('purchase', `${y}-02-01`, 120000))).document;
    await ok('POST', `/documents/${p1.id}/reglements`, pay(100000, `${y}-02-20`));
    await ok('PUT', '/etats-petites-entites', { annee: y - 1, caisseCloture: DA(10000), banqueCloture: 0 });

    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1400 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(micro)}); true`);
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(owner.id), url: site.url, httpOnly: true });
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('a micro-enterprise: its invoices, the closing inventory entered on screen, PE02 PE03 PE04', async () => {
    // test.txt C4: from the home, one click to the statements (not only from Comptabilité).
    await b.goto(`${site.url}/pro`);
    assert.ok(await b.waitText(fr.business.statementsShortcut.small, 20_000), 'the shortcut on the home');
    assert.equal(await b.ev(`document.body.textContent.includes(${JSON.stringify(fr.business.statementsShortcut.official)})`), false, 'no SCF statements without books');
    await b.clickWhere(`e => e.tagName === 'A' && e.textContent.includes(${JSON.stringify(fr.business.statementsShortcut.small)})`);
    assert.ok(await b.waitFor("location.pathname === '/pro/rapports' || location.pathname === '/pro/comptabilite'", 'opens the statements', 10_000));
    await b.goto(`${site.url}/pro/comptabilite`);
    assert.ok(await b.waitText(S.title, 20_000), 'the small entities block under Comptabilité');
    assert.ok(await b.waitFor("!!document.querySelector('#small-pe03 tr[data-key=recettesVentes]')", 'PE03', 15_000));
    assert.equal(await digits('#small-pe03 tr[data-key=recettesVentes] td'), String(DA(340000)), 'the receipts of the invoices');
    assert.ok(await b.waitText(S.inventoryMissingOpening, 5000), 'the inventory not entered, the opening from the year before');

    for (const [id, value] of [
      ['#small-caisseCloture', '20000'],
      ['#small-banqueCloture', '140000'],
      ['#small-stocksCloture', '30000'],
      ['#small-immobilisationsCloture', '75000'],
      ['#small-dotations', '5000'],
      ['#small-apportsNets', '50000'],
      ['#small-autresDepenses', '60000'],
      ['#small-autresMouvements', '-80000'],
      ['#small-effectif', '2'],
    ]) {
      await b.type(id, value);
    }
    await b.ev(`(() => {
      const el = document.querySelector('#small-nature');
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, 'commerce');
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    await b.ev("document.querySelector('.small-entity-form button[type=submit]').click(); true");
    assert.ok(await b.waitText(S.saved, 10_000), 'the inventory saved');
    await b.waitFor(`document.querySelector('#small-pe03 tr[data-key=resultat] td')?.textContent.replace(/\\D/g, '') === '${DA(242000)}'`, 'the result 242 000', 10_000);
    assert.equal(await digits('#small-pe04 tr[data-key=variation] td'), String(DA(150000)));
    assert.equal(await digits('#small-pe02 tr[data-key=totalActif] td'), String(DA(422000)), 'PE02, as receivables and stocks are significant');
    assert.equal(await digits('#small-pe02 tr[data-key=capital] td'), String(DA(160000)));
    assert.ok(await b.waitText(S.cashOk, 5000), 'the change of the treasury explained');
    assert.ok((await b.ev('document.body.textContent')).includes('Comptabilité de trésorerie admise'), 'eligible below 10 M DA of trade');
    await b.ev("document.querySelector('#small-entity-title').scrollIntoView(); true");
    await b.shot('petites-entites-pe');
  });

  test('A4: from its own space, the micro-enterprise sees only its schemes, and can open the 185', async () => {
    await b.goto(`${site.url}/pro/comptabilite`);
    assert.ok(await b.waitFor("!!document.querySelector('.schema-links a[href*=\"public=PUB-05\"]')", 'the links carry the public', 20_000));
    await b.goto(`${site.url}/app/outils/schemas-comptables?public=PUB-05`);
    await b.waitFor("document.querySelectorAll('.schema-card').length === 38", 'the 38 schemes of a micro-enterprise', 20_000);
    assert.ok(await b.ev("!document.getElementById('schema-E120')"), 'no company constitution for a micro-enterprise');
    const back = await b.ev("document.querySelector('.fin-back')?.textContent ?? ''");
    assert.ok(back.includes(fr.workspaces.publics['PUB-05'].name), `the way back names the micro-enterprise: ${back}`);
    await b.shot('schemas-micro-entreprise');
    await b.clickWhere(`e => e.tagName === 'A' && e.textContent.includes(${JSON.stringify(fr.schemas.showAll.replace('{{total}}', '185'))})`);
    await b.waitFor("document.querySelectorAll('.schema-card').length === 185", 'all the schemes', 15_000);
  });

  test('a micro-importer, without a Comptabilité tab, finds them under its reports', async () => {
    await b.ev(`localStorage.setItem('fincludia.organisation', ${JSON.stringify(importer)}); true`);
    await b.goto(`${site.url}/international/rapports`);
    assert.ok(await b.waitText(S.title, 20_000), 'the small entities block under the reports');
    assert.ok(await b.waitFor("!!document.querySelector('#small-pe01')", 'only cash and bank: PE01', 15_000));
    assert.ok(await b.waitText(S.inventoryMissing, 5000));
  });

  // test.txt C4: the accounting firm the micro-enterprise gave a « finance » mandate to finds them in its own space.
  test('the accounting firm finds them in the client books of the cabinet space', async () => {
    const admin = await t.admin();
    const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Cabinet Haddad', kind: 'accounting' } })).body.espace;
    const manager = await t.adult({ name: 'Samir Haddad' });
    await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: manager.email, role: 'manager' } });
    await t.prisma.user.update({ where: { id: manager.id }, data: { spaces: ['particulier', 'cabinet'] } });
    const granted = await t.request('POST', '/fin/entreprise/cabinets/mandats', { user: owner, headers: { 'X-Organisation': micro }, json: { spaceId: space.id, documents: true, finance: true, financing: false, purpose: 'Tenue des comptes', consent: true } });
    assert.equal(granted.status, 201, JSON.stringify(granted.body).slice(0, 200));

    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(manager.id), url: site.url, httpOnly: true });
    await b.goto(`${site.url}/cabinet/dossiers`);
    assert.ok(await b.waitFor("!!document.querySelector('.firm-client-picker select option[value]:not([value=\"\"])')", 'the client in the picker', 20_000));
    await b.ev(`(() => {
      const el = document.querySelector('.firm-client-picker select');
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, el.options[1].value);
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    assert.ok(await b.waitText(S.title, 20_000), 'the small entities block in the client books');
    await b.waitFor("document.querySelector('#small-pe03 tr[data-key=resultat] td')?.textContent.replace(/\\D/g, '') === '" + DA(242000) + "'", 'the result entered by the owner', 15_000);
    await b.ev("document.querySelector('#small-entity-title').scrollIntoView(); true");
    await b.shot('cabinet-petites-entites');
  });
});
