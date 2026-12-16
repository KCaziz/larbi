import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// test.txt A5 (2026-12-16): the manual's scheme proposed at the operation itself. A PME's sales invoice (E028) and
// purchase of fees (E043), an import-export company's customs duties (E154): « Comptabiliser » opens the entry form
// with the scheme's accounts and the operation's amounts; saved, the entry is the operation's, balanced, in draft.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const P = fr.business.ledger.proposal;
const DA = (n) => n * 100;
const year = new Date().getUTCFullYear();

describe('the scheme proposed at the operation, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  let pme;
  let trader;

  const accounts = () => b.ev("JSON.stringify([...document.querySelectorAll('#ledger-new-entry .ledger-line')].map((row) => [...row.querySelectorAll('input')].map((i) => i.value)))").then(JSON.parse);
  const post = async (scheme) => {
    const label = P.button.replace('{{scheme}}', scheme);
    await b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.includes(${JSON.stringify(label)})`, 20_000);
    assert.ok(await b.waitFor("!!document.getElementById('ledger-proposal')", 'the proposal shown in the entry form', 20_000));
    await b.waitFor("document.querySelectorAll('#ledger-new-entry .ledger-line').length > 0 && !!document.querySelector('#ledger-new-entry .ledger-line input').value", 'the lines filled', 10_000);
  };
  const save = async () => {
    await b.ev("document.querySelector('#ledger-new-entry button[type=submit]').click(); true");
    assert.ok(await b.waitText(fr.business.ledger.entryCreated, 10_000), 'the entry saved as a draft');
  };
  const linesOf = async (businessId, label) => {
    const entry = await t.prisma.finLedgerEntry.findFirst({ where: { businessId, label }, include: { lines: { orderBy: { position: 'asc' } } } });
    assert.ok(entry, `an entry « ${label} »`);
    return entry.lines.map((l) => [l.account, l.debit, l.credit]);
  };

  before(async () => {
    t = await boot();
    await t.reset();
    owner = await t.adult({ name: 'Nadia Benali', finCurrency: 'DZD', finOnboardedAt: new Date() });
    pme = (await t.request('POST', '/fin/entreprise', { user: owner, headers: { 'X-Espace': 'professionnel' }, json: { name: 'Atelier Benali', currency: 'DZD', publicKey: 'PUB-06' } })).body.entreprise.id;
    trader = (await t.request('POST', '/fin/entreprise', { user: owner, headers: { 'X-Espace': 'international' }, json: { name: 'Benali Trading', currency: 'DZD', publicKey: 'PUB-09' } })).body.entreprise.id;
    let n = 0;
    const ok = async (org, method, p, json) => {
      const res = await t.request(method, `/fin/entreprise${p}`, { user: owner, headers: { 'X-Organisation': org, 'Idempotency-Key': `a5-${n++}` }, json });
      assert.ok(res.status < 400, `${method} ${p} → ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      return res.body;
    };
    await ok(pme, 'POST', '/documents', { kind: 'sale', number: 'FV-0042', label: 'Chaises en hêtre', issuedAt: `${year}-03-05`, amountExcl: DA(100000), taxAmount: DA(19000), currency: 'DZD' });
    await ok(pme, 'POST', '/documents', { kind: 'purchase', number: 'H-17', label: 'Honoraires avocat', category: 'honoraires', issuedAt: `${year}-03-08`, amountExcl: DA(40000), taxAmount: DA(7600), currency: 'DZD' });
    const op = (await ok(trader, 'POST', '/operations', { kind: 'import', label: 'Dattes Tunis', country: 'TN', currency: 'DZD' })).operation;
    await ok(trader, 'POST', `/operations/${op.id}/couts`, { kind: 'duties', amount: DA(25000), currency: 'DZD', label: 'Droits' });

    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1400 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(pme)}); true`);
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(owner.id), url: site.url, httpOnly: true });
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('a sales invoice (E028) and a purchase of fees (E043), from the invoices themselves', async () => {
    await b.goto(`${site.url}/pro/ventes`);
    await post('E028');
    assert.equal(await b.ev('location.pathname'), '/pro/comptabilite');
    const sale = await accounts();
    assert.deepEqual(
      sale.map((row) => row[0]),
      ['411', '700', '4457'],
    );
    assert.equal(await b.ev("document.getElementById('ledger-schema').value"), 'E028');
    assert.equal(await b.ev("document.getElementById('ledger-label').value"), 'Chaises en hêtre');
    await b.shot('a5-ecriture-proposee');
    await save();
    assert.deepEqual(await linesOf(pme, 'Chaises en hêtre'), [
      ['411', DA(119000), 0],
      ['700', 0, DA(100000)],
      ['4457', 0, DA(19000)],
    ]);
    // Reloaded, the form does not apply the proposal again.
    await b.goto(`${site.url}/pro/comptabilite`);
    await b.waitFor("!!document.getElementById('ledger-new-entry')", 'the entry form', 20_000);
    assert.equal(await b.ev("!!document.getElementById('ledger-proposal')"), false);

    await b.goto(`${site.url}/pro/achats`);
    if (!(await b.ev(`document.body.textContent.includes(${JSON.stringify(P.button.replace('{{scheme}}', 'E043'))})`))) await b.goto(`${site.url}/pro/ventes`);
    await post('E043');
    await save();
    assert.deepEqual(await linesOf(pme, 'Honoraires avocat'), [
      ['622', DA(40000), 0],
      ['4456', DA(7600), 0],
      ['401', 0, DA(47600)],
    ]);
  });

  test('an import: the customs duties (E154) from the operation’s cost line', async () => {
    await b.ev(`localStorage.setItem('fincludia.organisation', ${JSON.stringify(trader)}); true`);
    await b.goto(`${site.url}/international/import-export`);
    await b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(fr.business.trade.details)}`, 20_000);
    await post('E154');
    assert.equal(await b.ev('location.pathname'), '/international/comptabilite');
    await save();
    const entry = await t.prisma.finLedgerEntry.findFirst({ where: { businessId: trader }, include: { lines: { orderBy: { position: 'asc' } } } });
    assert.deepEqual(
      entry.lines.map((l) => [l.account, l.debit, l.credit]),
      [
        ['380', DA(25000), 0],
        ['512', 0, DA(25000)],
      ],
    );
    assert.equal(entry.status, 'draft', 'nothing is posted by itself');
  });
});
