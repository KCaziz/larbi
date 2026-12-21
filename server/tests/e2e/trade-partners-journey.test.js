import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// 2026-12-22 — test.txt F3, in a real browser: the owner records the policy of an operation and invites a forwarder on that
// shipment only; the forwarder opens the link with no account, sees the shipment and no price, records a milestone.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

describe('the carriers and the insurance of an operation, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  let op;

  const setNative = (selector, value, proto = 'HTMLInputElement') =>
    b.ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; Object.getOwnPropertyDescriptor(${proto}.prototype, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event(${proto === 'HTMLSelectElement' ? "'change'" : "'input'"}, { bubbles: true })); return true; })()`);

  before(async () => {
    t = await boot();
    await t.reset();
    owner = await t.adult({ name: 'Rachid Import', finCurrency: 'DZD', finOnboardedAt: new Date() });
    const org = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Import Sahel', currency: 'DZD', publicKey: 'PUB-09' } })).body.entreprise.id;
    op = (await t.request('POST', '/fin/entreprise/operations', { user: owner, headers: { 'X-Organisation': org }, json: { kind: 'import', label: 'Pièces Valence', country: 'ES', currency: 'EUR', incoterm: 'FOB', namedPlace: 'Port de Valence', plannedAt: new Date(Date.now() + 20 * 86_400_000).toISOString() } })).body.operation;
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1300, height: 1900 });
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

  test('the owner records a policy and invites a forwarder; the forwarder, with no account, sees no price and records a milestone', async () => {
    const P = fr.partners;
    await b.goto(`${site.url}/international`);
    assert.ok(await b.waitFor("!!document.querySelector('#business-tab-trade')", 'the trade tab', 15_000));
    await b.ev("document.querySelector('#business-tab-trade').click(); true");
    assert.ok(await b.waitFor(`[...document.querySelectorAll('button')].some((e) => e.textContent.trim() === ${JSON.stringify(fr.business.trade.details)})`, 'the details button', 15_000));
    await b.ev(`[...document.querySelectorAll('button')].find((e) => e.textContent.trim() === ${JSON.stringify(fr.business.trade.details)}).click(); true`);
    assert.ok(await b.waitFor(`!!document.querySelector('#op-policy-${op.id}')`, 'the policy form', 15_000));

    await setNative(`#op-policy-${op.id} input:not([type]), #op-policy-${op.id} label:nth-child(1) input`, 'CAAT');
    const fill = (index, value, type = 'input') => b.ev(`(() => { const el = document.querySelectorAll('#op-policy-${op.id} ${type}')[${index}]; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await fill(1, 'P-100');
    await fill(2, 'Tous risques transport');
    await fill(3, day(90));
    await b.ev(`document.querySelector('#op-policy-${op.id} button[type=submit]').click(); true`);
    assert.ok(await b.waitFor(`document.querySelector('#op-partners-${op.id}')?.textContent.includes('P-100')`, 'the policy listed', 12_000));

    await b.ev(`(() => { const form = document.querySelector('#op-carrier-${op.id}'); const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }; set(form.querySelectorAll('input')[0], 'Transit Oran'); form.querySelector('input[type=checkbox]').click(); return true; })()`);
    await b.ev(`document.querySelector('#op-carrier-${op.id} button[type=submit]').click(); true`);
    assert.ok(await b.waitFor(`!!document.querySelector('#op-carrier-link-${op.id}')`, 'the link shown once', 12_000));
    const link = await b.ev(`document.querySelector('#op-carrier-link-${op.id} code').textContent`);
    assert.match(link, /\/invitation-expedition\//);
    await b.shot('transporteur-invite');

    // The forwarder: no session, only the link.
    await b.clearCookies();
    await b.goto(`${site.url}${new URL(link).pathname}`);
    assert.ok(await b.waitFor("!!document.querySelector('#carrier-guest-page')", 'the carrier page', 25_000));
    const text = await b.ev("document.querySelector('#carrier-guest-page').textContent");
    assert.ok(text.includes(op.reference));
    assert.ok(text.includes(fr.carrierPublic.scope));
    for (const forbidden of ['Coût', 'Marge', 'Fournisseur', 'Banque']) assert.ok(!text.includes(forbidden), `no « ${forbidden} » for a carrier`);
    await b.ev("document.querySelector('#carrier-step button[type=submit]').click(); true");
    assert.ok(await b.waitFor("!!document.querySelector('#carrier-milestones')", 'the milestone listed', 12_000));
    await b.shot('transporteur-lien');
  });
});
