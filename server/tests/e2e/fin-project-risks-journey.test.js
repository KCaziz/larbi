import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// ECR-0182 (2026-12-07): risks, incidents and arbitrations in the browser — an auto-entrepreneur records a
// high risk, escalates it, arbitrates it, assigns an action, then closes the risk.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const R = fr.business.prk;

describe('risks, incidents and arbitrations, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  const ids = {};

  const nbsp = (s) => s.replace(/[  ]/g, ' ');
  const text = async () => nbsp(await b.ev('document.body.textContent'));
  const button = (label) => b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(label)}`);
  const pick = (selector, value) =>
    b.ev(`(() => { const s = document.querySelector('${selector}'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, ${JSON.stringify(String(value))}); s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  const typeIn = (selector, value) =>
    b.ev(`(() => { const i = document.querySelector('${selector}'); const proto = i.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  const lastTextarea = (value) =>
    b.ev(`(() => { const all = [...document.querySelectorAll('.prk-card textarea')]; const i = all[all.length - 1]; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);

  before(async () => {
    t = await boot();
    await t.reset();
    owner = await t.adult({ name: 'Amine Risques', finCurrency: 'DZD', finOnboardedAt: new Date() });
    const org = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Amine', currency: 'DZD', publicKey: 'PUB-02' } });
    ids.org = org.body.entreprise.id;
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1100 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(ids.org)}); localStorage.setItem('fincludia.organisation.projets', ${JSON.stringify(ids.org)}); true`);
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(owner.id), url: site.url, httpOnly: true });
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('a high risk recorded without mitigation, escalated and arbitrated', async () => {
    // R42 (2026-12-09): the risks of the projects live in the project space, open to every public.
    await b.goto(`${site.url}/projets`);
    assert.ok(await b.waitFor("!!document.querySelector('#project-view-risks')", 'the risks of the project space', 20_000));
    await b.ev("document.querySelector('#project-view-risks').click(); true");
    assert.ok(await b.waitText(R.empty, 15_000));

    await b.ev("document.querySelector('.trade-details summary').click(); true");
    await typeIn('#prk-scope', 'Chantier Bab Ezzouar');
    await typeIn('#prk-name', 'Retard de livraison du ciment');
    await pick('#prk-category', 'fournisseur');
    await typeIn('#prk-owner', 'Karim');
    await pick('#prk-probability', 4);
    await pick('#prk-impact', 4);
    await b.shot('project-risks-form');
    await button(R.create);
    assert.ok(await b.waitText(R.created, 15_000));
    assert.ok(await b.waitText(R.noMitigationAlert, 10_000), 'a high risk without mitigation is flagged');

    await button(R.escalate);
    // Display rule 4 (27/12): a label over 35 characters shows its head, the rest is behind its « ? ».
    assert.ok(await b.waitText(R.escalationNote.split(',')[0], 10_000));
    await lastTextarea('Faut-il payer le surcoût du second fournisseur ?');
    await button(R.doEscalate);
    assert.ok(await b.waitText(R.escalated, 15_000));
    assert.ok(await b.waitText(R.awaitingDecision, 10_000));

    await button(R.decide);
    assert.ok(await b.waitText(R.doDecide, 10_000));
    await lastTextarea('Payer le surcoût, plafonné à 5 %');
    await button(R.doDecide);
    assert.ok(await b.waitText(R.decided, 15_000));
    assert.ok(await b.waitText('Payer le surcoût, plafonné à 5 %', 10_000));
  });

  test('an action assigned and done, then the risk closed', async () => {
    await button(R.assign);
    assert.ok(await b.waitText(R.saveAction, 10_000));
    await b.ev(`(() => { const inputs = [...document.querySelectorAll('.prk-card input[type=text]')]; const set = (i, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); }; set(inputs[0], 'Commander chez un second fournisseur'); set(inputs[1], 'Nadia'); return true; })()`);
    await button(R.saveAction);
    assert.ok(await b.waitText(R.actionAdded, 15_000));
    await b.ev("document.querySelector('.prk-card').scrollIntoView({ block: 'center' }); true");
    await b.shot('project-risks-card');
    await button(R.markDone);
    assert.ok(await b.waitText(R.actionMarked, 15_000));

    await button(R.close);
    assert.ok(await b.waitText(R.closeNote, 10_000));
    await lastTextarea('Ciment livré par le second fournisseur');
    await button(R.doClose);
    assert.ok(await b.waitText(R.closed, 15_000));
    const page = await text();
    assert.ok(!/business\.(prk|risk)\.|\{\{/.test(page), 'no raw key nor placeholder on screen');
    await button(R.filters.all);
    await b.ev("document.querySelector('.prk-card').scrollIntoView({ block: 'center' }); true");
    await b.shot('project-risks-closed');
    const board = await t.request('GET', '/fin/entreprise/risques-projets', { user: owner, headers: { 'X-Organisation': ids.org } });
    assert.deepEqual([board.body.risques[0].statut, board.body.risques[0].arbitrage.decision], ['closed', 'Payer le surcoût, plafonné à 5 %']);
  });
});
