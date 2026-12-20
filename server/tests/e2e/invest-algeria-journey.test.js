import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// test.txt D1 (2026-12-20), in a real browser: ECR-0379 « Investir en Algérie » — a house built in Tizi Ouzou from
// France: the path (procuration, land, building permit), a piece ticked, the completeness, the checklist built.
// The rules themselves: functional/finInvestAlgeria.test.js.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const I = fr.business.invest;

describe('« Investir en Algérie », end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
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
    const org = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Projets Kabylie', currency: 'EUR', publicKey: 'PUB-10' } })).body.entreprise.id;
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1800 });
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

  test('the path of a house built from France, a piece obtained, the checklist built', async () => {
    await b.goto(`${site.url}/international/investir`);
    assert.ok(await b.waitFor("!!document.querySelector('#invest-entries')", 'the entries', 20_000));
    assert.ok(await b.waitText(I.empty));
    assert.ok(await choose('#invest-type', 'construction'));
    assert.ok(await choose('#invest-status', 'preparation'));
    assert.ok(await b.ev("(() => { const s = document.querySelector('#invest-region'); return [...s.options].some((o) => o.value.includes('Tizi')); })()"));
    const tizi = await b.ev("[...document.querySelector('#invest-region').options].find((o) => o.value.includes('Tizi')).value");
    assert.ok(await choose('#invest-region', tizi));
    assert.ok(await choose('#invest-country', 'FR'));
    await b.type('#invest-apport', '20000');
    assert.ok(await b.click(I.see));
    assert.ok(await b.waitFor("!!document.querySelector('#invest-steps [data-step=permis_construire], #invest-steps [data-step=autorisations]')", 'the path', 15_000));
    for (const step of ['residence', 'mandataire', 'foncier', 'autorisations', 'banque']) assert.ok(await b.ev(`!!document.querySelector('#invest-steps [data-step=${step}]')`), step);
    assert.ok(await b.ev("!!document.querySelector('#invest-contacts [data-contact=apc]')"), 'the municipality for the permit');
    assert.ok(await b.ev("!document.querySelector('#invest-steps [data-piece=attestation_aapi]')"), 'no advantages: no AAPI certificate');

    await b.ev("document.querySelector('#invest-steps [data-piece=procuration] input').click()");
    assert.ok(await b.waitFor("document.querySelector('#invest-steps [data-piece=procuration]')?.dataset.obtained === 'true'", 'the procuration obtained', 15_000));
    assert.ok(await b.waitFor("Number(document.querySelector('#invest-completeness')?.dataset.completeness) > 0", 'the completeness', 10_000));

    assert.ok(await b.click(I.buildChecklist));
    assert.ok(await b.waitText(I.checklistDone, 15_000));
    await b.shot('investir-en-algerie');
  });
});
