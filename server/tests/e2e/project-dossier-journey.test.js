import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// R45-C (2026-12-15, complément 2): « intégrer le dossier et donner la main à l'utilisateur pour choisir ou prioriser
// les outils de travail qu'il veut utiliser » — an auto-entrepreneur starts the file of a project from GP01, puts the
// SWOT first, drops the checklist, measures a SMART objective, dates the chronogram, saves; then reads the référentiel.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const D = fr.projectsSpace.dossier;

describe('the project file, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  let project;
  const ids = {};
  const nbsp = (s) => s.replace(/[\s  ]+/g, ' ');
  const text = async () => nbsp(await b.ev('document.body.textContent'));
  const button = (label) => b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(label)} && !e.disabled`);
  const typeIn = (selector, value) =>
    b.ev(`(() => { const i = document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  const order = () => b.ev("[...document.querySelectorAll('#dossier-tool-order li')].map((li) => li.dataset.tool).join(',')");

  before(async () => {
    t = await boot();
    await t.reset();
    owner = await t.adult({ name: 'Amine Dossier', finCurrency: 'DZD', finOnboardedAt: new Date() });
    ids.org = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Amine', currency: 'DZD', publicKey: 'PUB-02' } })).body.entreprise.id;
    project = (await t.request('POST', '/fin/entreprise/projets', { user: owner, headers: { 'X-Organisation': ids.org, 'Idempotency-Key': 'r45c-e2e' }, json: { name: 'Lancement offre', kind: 'prestation', budget: 20_000, currency: 'DZD' } })).body.projet;
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1300 });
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

  test('started from GP01, the tools chosen and ordered, the SWOT, SMART and chronogram worked, saved', async () => {
    await b.goto(`${site.url}/projets/dossier?projet=${project.id}`);
    assert.ok(await b.waitText(D.startTitle, 20_000), 'no file yet: start it');
    assert.equal(await b.ev("document.getElementById('dossier-model').value"), 'GP01', 'the auto-entrepreneur’s model');
    assert.equal(await b.ev("document.getElementById('dossier-mode').value"), 'essentiel');
    assert.ok(await button(D.start));
    assert.ok(await b.waitText(D.started, 15_000));
    await b.waitFor("!!document.getElementById('dossier-tool-order')", 'the tools');
    assert.equal(await order(), 'checklist,smart,chronogramme,couts', 'the tools of the essential mode');

    // The person adds the SWOT, puts it first, and drops the checklist.
    await b.ev("document.querySelector('.dossier-tools').open = true; true");
    assert.ok(await b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(fr.projectsSpace.dossier.tools.swot)} && !!e.closest('.dossier-tool-add')`));
    for (let i = 0; i < 4; i += 1) await b.ev(`document.querySelector('[aria-label=${JSON.stringify(D.up.replace('{{tool}}', D.tools.swot))}]').click(); true`);
    await b.ev(`document.querySelector('[aria-label=${JSON.stringify(D.hide.replace('{{tool}}', D.tools.checklist))}]').click(); true`);
    assert.equal(await order(), 'swot,smart,chronogramme,couts');
    assert.ok(await b.ev("document.querySelector('[role=tab][aria-selected=true]').id === 'dossier-tab-swot'"), 'the first tool opens first');
    assert.ok((await text()).includes('Compétence'), 'the SWOT of GP01, as hypotheses');

    // SMART: O1 measured 2 for a target of 3 — not reached.
    assert.ok(await b.clickWhere("e => e.id === 'dossier-tab-smart'"));
    await b.waitFor("!!document.querySelector('.smart-card[data-id=O1] .smart-target')", 'O1');
    await typeIn('.smart-card[data-id=O1] .smart-target', '3');
    await typeIn('.smart-card[data-id=O1] .smart-measure', '2');
    assert.ok(await b.waitFor("!!document.querySelector('.smart-card[data-id=O1] .smart-non_atteint')", 'not reached'));

    // Chronogram: T0 gives the real dates.
    assert.ok(await b.clickWhere("e => e.id === 'dossier-tab-chronogramme'"));
    await b.waitFor("document.querySelectorAll('.chrono-table tbody tr').length === 5", 'the five activities of GP01');
    await b.ev(`(() => { const el = document.getElementById('chrono-start'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '2027-01-04'); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    assert.ok(await b.waitFor("!!document.querySelector('.chrono-dates')", 'the dates'));
    assert.ok(await button(D.save));
    assert.ok(await b.waitText(D.saved, 15_000));
    assert.ok(await b.waitFor(`!document.body.innerText.includes(${JSON.stringify(D.unsaved)})`, 'nothing left unsaved', 10_000), 'nothing left unsaved after saving');

    const saved = (await t.prisma.finBusinessProject.findUnique({ where: { id: project.id } })).dossier;
    assert.deepEqual(saved.tools, ['swot', 'smart', 'chronogramme', 'couts']);
    assert.equal(saved.model, 'GP01');
    assert.equal(saved.smart.find((o) => o.id === 'O1').measure, 2);
    assert.equal(saved.chrono.startAt, '2027-01-04');
    assert.ok(saved.checklist.length > 0, 'the hidden checklist keeps its work');
    await b.ev("document.querySelector('.dossier-head').scrollIntoView({ block: 'start' }); true");
    await b.shot('project-dossier');

    // GP-T16: the file moves to GP02; what was written stays, GP02's proposals are added.
    await b.ev("document.querySelector('.dossier-change-model').open = true; true");
    await b.ev(`(() => { const s = document.getElementById('dossier-model-change'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'GP02'); s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    assert.ok(await button(D.applyModel));
    assert.ok(await b.waitText(D.unsaved, 10_000), 'the new model is to be saved');
    assert.ok(await button(D.save));
    assert.ok(await b.waitFor(`!document.body.innerText.includes(${JSON.stringify(D.unsaved)})`, 'saved', 15_000));
    const moved = (await t.prisma.finBusinessProject.findUnique({ where: { id: project.id } })).dossier;
    assert.equal(moved.model, 'GP02');
    assert.equal(moved.smart.find((o) => o.id === 'O1').measure, 2, 'the measure kept');
    assert.equal(moved.chrono.startAt, '2027-01-04', 'the chronogram kept');
    assert.deepEqual(moved.tools, ['swot', 'smart', 'chronogramme', 'couts'], 'the tools kept');
    assert.ok(moved.smart.length > saved.smart.length || moved.checklist.length > saved.checklist.length, 'GP02 proposes more');
    assert.ok((await text()).includes('GP02'));
  });

  test('the référentiel of project management: the twelve models and the method', async () => {
    await b.goto(`${site.url}/projets/referentiel`);
    assert.ok(await b.waitText(fr.projectsSpace.guide.intro, 20_000));
    await b.waitFor("document.querySelectorAll('.gp-card').length === 12", 'GP01 to GP12');
    await b.ev("document.getElementById('GP09').open = true; document.getElementById('GP09').scrollIntoView({ block: 'start' }); true");
    assert.ok((await text()).includes('PMI'));
    assert.ok((await text()).includes('Méthode SWOT'), 'the method');
    await b.shot('project-referentiel');
  });
});
