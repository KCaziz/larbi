import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// ECR-0051 (2026-12-07): the move to a larger structure in the browser — an auto-entrepreneur near the IFU
// ceiling describes the situation, compares the paths, lists the steps towards a SARL, ticks and costs a step,
// then simulates a higher turnover.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const T = fr.business.trn;

describe('move to a larger structure, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  const ids = {};

  const nbsp = (s) => s.replace(/[  ]/g, ' ');
  const text = async () => nbsp(await b.ev('document.body.textContent'));
  const button = (label) => b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(label)}`);
  const typeIn = (selector, value) =>
    b.ev(`(() => { const i = document.querySelector('${selector}'); const proto = i.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  const pick = (selector, value) =>
    b.ev(`(() => { const s = document.querySelector('${selector}'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, ${JSON.stringify(String(value))}); s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);

  before(async () => {
    t = await boot();
    await t.reset();
    const row = await t.prisma.platformSetting.findUnique({ where: { key: 'regulatoryParams' } });
    const decisions = JSON.parse(row.value);
    for (const [key, value] of [['PARM-002', '0.005'], ['PARM-003', '5000000']]) decisions[key] = { value, effectiveFrom: '2000-01-01', confirmedAt: '2000-01-01T00:00:00.000Z', confirmedBy: null };
    await t.prisma.platformSetting.update({ where: { key: 'regulatoryParams' }, data: { value: JSON.stringify(decisions) } });
    owner = await t.adult({ name: 'Amine Transition', finCurrency: 'DZD', finOnboardedAt: new Date() });
    const org = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Amine', currency: 'DZD', publicKey: 'PUB-02' } });
    ids.org = org.body.entreprise.id;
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

  test('exploration, the situation near the ceiling, the paths compared', async () => {
    await b.goto(`${site.url}/app/entreprise?public=PUB-02`);
    assert.ok(await b.waitFor("!!document.querySelector('#business-tab-transition')", 'the transition tab', 20_000));
    await b.ev("document.querySelector('#business-tab-transition').click(); true");
    assert.ok(await b.waitText(T.exploreTitle, 15_000), 'nothing declared: guided exploration');

    await typeIn('#trn-revenue', '4300000');
    await typeIn('#trn-headcount', '0');
    await typeIn('#trn-project', 'Ouvrir un second atelier');
    await button(T.doDeclare);
    assert.ok(await b.waitText(T.declared, 15_000));
    assert.ok(await b.waitText(T.threshold.proche, 10_000), 'near the ceiling');
    assert.ok(await b.waitText(T.pathsTitle, 10_000));
    const page = await text();
    assert.ok(page.includes('IFU estimé'), 'the IFU estimated from the confirmed rate');
    // R45-E: the real regime and the contributions as the référentiel gives them, and the label Startup of the SPAS.
    const G = fr.regimeGuide;
    const fill = (template, values) => template.replace(/\{\{(\w+)\}\}/g, (_, key) => String(values[key]));
    const plain = (s) => s.replace(/[\u00a0\u202f]/g, ' ');
    assert.ok(page.includes(plain(G.fiscal.F04)), 'the real regime (IBS) of a company');
    assert.ok(page.includes(plain(G.social.CNAS)), 'the CNAS of the employees of a company');
    assert.ok(page.includes(plain(fill(T.labelRequired, { years: 4, renewal: 2 }))), 'SPAS: the label Startup');
    assert.ok(page.includes(T.noRecommendation));
    await b.ev("document.querySelector('.trn-gauge').scrollIntoView({ block: 'start' }); true");
    await b.shot('transition-situation');
    await b.ev("document.querySelector('.trn-paths').scrollIntoView({ block: 'start' }); true");
    await b.shot('transition-paths');
  });

  test('the sheet towards a SARL; a simulation that writes nothing', async () => {
    await b.clickWhere(`e => e.tagName === 'BUTTON' && e.getAttribute('aria-label') === ${JSON.stringify(T.listFor.replace('{{status}}', T.statuses.sarl))}`);
    assert.ok(await b.waitText(T.listed, 15_000));
    assert.ok(await b.waitText(T.items.aeRegister, 10_000));
    await pick('.trn-item select', 'done');
    assert.ok(await b.waitText(T.itemSaved, 15_000));
    await typeIn('.trn-item input', '3000');
    await button(T.saveCost);
    assert.ok(await b.waitFor("document.querySelector('.trn-item input').value.length > 0 && [...document.querySelectorAll('.prod-kpis strong')].some((s) => /3\\s?000/.test(s.textContent.replace(/[\\u00a0\\u202f]/g, ' ')))", 'the cost counted', 15_000));
    await b.ev("document.querySelector('#trn-sheet').scrollIntoView({ block: 'start' }); true");
    await b.shot('transition-sheet');

    await typeIn('#trn-sim-revenue', '6000000');
    await button(T.simulate);
    assert.ok(await b.waitText(T.simulated, 15_000));
    assert.ok(await b.waitText(T.threshold.depasse, 10_000));
    const page = await text();
    assert.ok(!/business\.trn\.|\{\{/.test(page), 'no raw key nor placeholder on screen');
    await b.ev("document.querySelector('.trn-sim-result').scrollIntoView({ block: 'start' }); true");
    await b.shot('transition-simulation');
    const v = await t.request('GET', '/fin/entreprise/transition', { user: owner, headers: { 'X-Organisation': ids.org } });
    assert.deepEqual([v.body.profil.chiffreAffaires, v.body.feuille.cible, v.body.feuille.avancement.faits, v.body.feuille.couts.total], [430_000_000, 'sarl', 1, 300_000]);
  });

  // T12 (2026-12-20): the same organisation evolves to a SARL — its AE months are closed, the history stays on its sheet.
  test('the status evolves on the same organisation', async () => {
    await b.ev("document.querySelector('#trn-evolution').scrollIntoView({ block: 'start' }); true");
    await pick('#trn-evolution-target', 'sarl');
    assert.equal(await b.ev("document.querySelector('#trn-evolution-space')?.dataset.space"), 'PUB-05', 'the space it moves to, announced');
    await typeIn('#trn-evolution-reason', 'Passage en SARL validé');
    await b.ev("document.querySelector('#trn-evolution-confirm').click(); true");
    await b.clickWhere("e => e.tagName === 'BUTTON' && e.type === 'submit' && !!e.closest('#trn-evolution')");
    assert.ok(await b.waitFor("location.pathname === '/pro'", 'back to the pro space', 20_000));
    assert.equal(await b.ev("localStorage.getItem('fincludia.public')"), 'PUB-05', 'the space opens on the new public: a TPE, the micro-entreprise space');
    const g = await t.request('GET', '/fin/entreprise', { user: owner, headers: { 'X-Organisation': ids.org } });
    assert.equal(g.body.entreprise.id, ids.org, 'the same organisation');
    assert.equal(g.body.entreprise.publicKey, 'PUB-05');
    assert.equal(g.body.statuts[0].toStatus, 'sarl');
    await b.goto(`${site.url}/pro/fiche`);
    assert.ok(await b.waitFor("!!document.querySelector('#status-history')", 'the status history on the sheet', 20_000));
    assert.ok(!/business\.(statusHistory|trn)\.|\{\{/.test(await text()), 'no raw key on screen');
    await b.ev("document.querySelector('#status-history').scrollIntoView({ block: 'start' }); true");
    await b.shot('transition-evolved');
  });
});
