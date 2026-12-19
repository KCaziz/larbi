import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// test.txt D1 and I.9 (2026-12-16): the full costs by centres and the ABC method of the SCF manual (9.2, 9.3), in a
// real browser — the manual's example filled in, saved, its results (147 000 DA; ABC 28 000 / 32 000 DA).

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const C = fr.business.erp.costs;

describe('the full costs and the ABC method, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  const cell = (table, row, col) => b.ev(`document.querySelector('#${table} tr[data-${table === 'cost-model-abc' ? 'activity' : 'cost'}="${row}"] td:nth-of-type(${col})')?.textContent.replace(/[\\s\\u00a0\\u202f]/g, ' ')`);

  before(async () => {
    t = await boot();
    await t.reset();
    const owner = await t.adult({ name: 'Samir PMI', finCurrency: 'DZD', finOnboardedAt: new Date() });
    const org = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'PMI Atlas', currency: 'DZD', publicKey: 'PUB-07' } });
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1300, height: 1400 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(org.body.entreprise.id)}); true`);
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(owner.id), url: site.url, httpOnly: true });
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('the example of the manual: centres, results, ABC', async () => {
    await b.goto(`${site.url}/pro/analytique?public=PUB-07`);
    assert.ok(await b.waitFor("!!document.getElementById('cost-model-example')", 'the example button', 20_000));
    await b.ev("document.getElementById('cost-model-example').click(); true");
    await b.waitFor("!document.getElementById('cost-model-save').disabled", 'a draft to save');
    await b.ev("document.getElementById('cost-model-save').click(); true");
    await b.waitFor("!!document.querySelector('#cost-model-results tr[data-cost=\"result\"]') && !!document.getElementById('cost-model-abc')", 'the results', 20_000);
    assert.match(await cell('cost-model-results', 'result', 3), /147 000/);
    assert.match(await cell('cost-model-abc', 'REG', 3), /2 000/, '2 000 DA per setting');
    assert.match(await cell('cost-model-abc', 'CMD', 3), /300/, '300 DA per order');
    assert.match(await cell('cost-model-abc', 'total', 4), /28 000/);
    assert.match(await cell('cost-model-abc', 'total', 5), /32 000/);
    const control = await b.ev("document.getElementById('cost-model-abc-control').textContent");
    assert.ok(control.startsWith(C.abc.control.split('{{')[0]), control);
    await b.ev("document.getElementById('cost-model-abc').scrollIntoView({ block: 'start' }); true");
    await b.shot('couts-abc');
  });

  test('I.8: an indicator the platform does not compute, entered for the month, shown as entered', async () => {
    await b.goto(`${site.url}/pro?public=PUB-07`);
    // The rework hours are on the « Qualité et pertes » board (TDB-018): its tab first.
    assert.ok(await b.waitFor("!!document.getElementById('tdb-tab-TDB-018')", 'the boards', 20_000));
    await b.ev("document.getElementById('tdb-tab-TDB-018').click(); true");
    assert.ok(await b.waitFor("!!document.querySelector('[data-indicator=\"heures_retouche\"] .tdb-entry summary')", 'the heures_retouche card', 20_000));
    await b.ev("document.querySelector('[data-indicator=\"heures_retouche\"] .tdb-entry').open = true; true");
    await b.type('#tdb-entry-heures_retouche-valeur', '120');
    await b.type('#tdb-entry-heures_retouche-note', 'heures de retouche, ligne 1');
    await b.ev("document.querySelector('[data-indicator=\"heures_retouche\"] .tdb-entry-form').requestSubmit(); true");
    await b.waitFor("!!document.querySelector('[data-entered=\"heures_retouche\"]')", 'the value shown as entered', 20_000);
    const text = await b.ev("document.querySelector('[data-entered=\"heures_retouche\"]').closest('.fin-figure').textContent");
    assert.match(text, /120/);
    assert.ok(text.includes('heures de retouche'), text);
    await b.ev("document.querySelector('[data-entered=\"heures_retouche\"]').scrollIntoView({ block: 'center' }); true");
    await b.shot('indicateur-saisi');
  });
});
