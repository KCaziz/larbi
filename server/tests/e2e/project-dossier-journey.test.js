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
    assert.equal(await order(), 'etapes,checklist,smart,chronogramme,couts', 'the tools of the essential mode, the steps first (test.txt B2)');

    // The person adds the SWOT, puts it first, and drops the checklist.
    await b.ev("document.querySelector('.dossier-tools').open = true; true");
    assert.ok(await b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(fr.projectsSpace.dossier.tools.swot)} && !!e.closest('.dossier-tool-add')`));
    for (let i = 0; i < 5; i += 1) await b.ev(`document.querySelector('[aria-label=${JSON.stringify(D.up.replace('{{tool}}', D.tools.swot))}]').click(); true`);
    await b.ev(`document.querySelector('[aria-label=${JSON.stringify(D.hide.replace('{{tool}}', D.tools.checklist))}]').click(); true`);
    assert.equal(await order(), 'swot,etapes,smart,chronogramme,couts');
    assert.ok(await b.ev("document.querySelector('[role=tablist] [role=tab]').id === 'dossier-tab-swot'"), 'the first tool comes first');
    assert.ok(await b.clickWhere("e => e.id === 'dossier-tab-swot'"));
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
    assert.deepEqual(saved.tools, ['swot', 'etapes', 'smart', 'chronogramme', 'couts']);
    assert.equal(saved.model, 'GP01');
    assert.equal(saved.smart.find((o) => o.id === 'O1').measure, 2);
    assert.equal(saved.chrono.startAt, '2027-01-04');
    assert.ok(saved.checklist.length > 0, 'the hidden checklist keeps its work');
    await b.ev("document.querySelector('.dossier-head').scrollIntoView({ block: 'start' }); true");
    await b.shot('project-dossier');

    // 2026-12-20 (the client: « la gestion de projet ne doit toucher que les projets de l'auto-entrepreneur »): an
    // auto-entrepreneur is offered GP01 only; the move between models (GP-T16) is tested on the server.
    const offered = await b.ev("[...document.querySelectorAll('#dossier-model option, #dossier-model-change option')].map((o) => o.value).filter(Boolean)");
    assert.ok(offered.every((v) => v === 'GP01'), `GP01 only: ${offered.join(',')}`);
    assert.equal(await b.ev("!!document.querySelector('.dossier-change-model')"), false, 'no other model to move to');
  });

  // AE correctifs T10 (2026-12-20): « Créer projet équipement : besoin 200 000, apport 120 000, manque 80 000.
  // Prévision seule : aucun impact sur CA ou trésorerie. »
  test('T10: the equipment project — need 200 000, contribution 120 000, 80 000 missing; nothing reaches the real figures', async () => {
    await b.ev("document.querySelector('.dossier-tools').open = true; true");
    assert.ok(await b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(D.tools.previsionnel)} && !!e.closest('.dossier-tool-add')`));
    assert.ok(await b.clickWhere("e => e.id === 'dossier-tab-previsionnel'"));
    assert.ok(await b.clickWhere("e => e.id === 'forecast-start'"));
    await b.waitFor("!!document.getElementById('forecast-capex')", 'the hypotheses');
    await typeIn('#forecast-capex', '150000');
    await typeIn('#forecast-minCash', '50000');
    await typeIn('#forecast-funding', '120000');
    const cell = (key) => b.ev(`document.querySelector('#forecast-financing [data-financing=${key}] td')?.textContent.replace(/[\\s\\u00a0\\u202f]/g, '') ?? ''`);
    assert.ok(await b.waitFor("/80/.test(document.querySelector('#forecast-financing [data-financing=gap] td')?.textContent ?? '')", 'the missing financing', 10_000));
    assert.match(await cell('need'), /^200000/);
    assert.match(await cell('resources'), /^120000/);
    assert.match(await cell('gap'), /^80000/);
    await b.ev("document.querySelector('#forecast-financing').scrollIntoView({ block: 'start' }); true");
    await b.shot('project-forecast-financing');
    assert.ok(await button(D.save));
    assert.ok(await b.waitText(D.saved, 15_000));
    const reg = await t.request('GET', `/fin/entreprise/registre?year=${new Date().getFullYear()}`, { user: owner, headers: { 'X-Organisation': ids.org } });
    assert.deepEqual([reg.body.gestion.caEncaisseNet, reg.body.gestion.tresorerie.fin.total], [0, 0], 'a forecast only: no turnover, no cash');
  });

  test('B1 / B3: a startup works its project file from its own Projects tab; the canvas takes up its value proposition', async () => {
    const startup = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Startup Nour', currency: 'DZD', publicKey: 'PUB-04' } })).body.entreprise.id;
    const vp = await t.request('POST', '/fin/entreprise/proposition-valeur', { user: owner, headers: { 'X-Organisation': startup, 'Idempotency-Key': 'b3-vp' }, json: { segment: 'Commerçants de quartier', probleme: 'Stocks suivis sur papier', benefice: 'Un inventaire juste en 5 minutes', versionAttendue: 0 } });
    assert.ok(vp.status < 400, JSON.stringify(vp.body).slice(0, 200));
    await b.ev(`localStorage.setItem('fincludia.organisation', ${JSON.stringify(startup)}); localStorage.removeItem('fincludia.public'); true`);

    // B1: the Projects tab is the file, not a door — the first project is created there.
    await b.goto(`${site.url}/pro/projets`);
    assert.ok(await b.waitText(fr.orgProjects.first, 20_000), 'the first project, in the tab');
    assert.ok(await b.ev("location.pathname === '/pro/projets'"), 'still in the organisation');
    await typeIn('#project-name', 'Application inventaire');
    await typeIn('#project-budget', '500000');
    // GP-F01 (2026-12-23): the project is previewed, then created.
    assert.ok(await b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(fr.projectsSpace.createPreview.show)}`));
    assert.ok(await b.waitText(fr.projectsSpace.createPreview.title, 10_000));
    assert.ok(await b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(fr.projectsSpace.createButton)}`));
    assert.ok(await b.waitText(D.startTitle, 15_000), 'the file of the new project, to start');
    assert.equal(await b.ev("document.getElementById('dossier-model').value"), 'GP04', 'the startup’s model');
    assert.ok(await button(D.start));
    assert.ok(await b.waitText(D.started, 15_000));

    // B3: one canvas — the value proposition of the validation workshop goes into it.
    await b.waitFor("!!document.getElementById('dossier-tool-order')", 'the tools');
    if (!(await b.ev("!!document.getElementById('dossier-tab-bmc')"))) {
      await b.ev("document.querySelector('.dossier-tools').open = true; true");
      assert.ok(await b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(D.tools.bmc)} && !!e.closest('.dossier-tool-add')`));
    }
    assert.ok(await b.clickWhere("e => e.id === 'dossier-tab-bmc'"));
    assert.ok(await b.waitText('Commerçants de quartier', 10_000), 'the proposition shown beside the canvas');
    assert.ok(await button(D.bmcTakeUp));
    assert.equal(await b.ev("document.getElementById('bmc-segments').value"), 'Commerçants de quartier');
    assert.ok((await b.ev("document.getElementById('bmc-valeur').value")).includes('Un inventaire juste en 5 minutes'));
    assert.ok(await button(D.save));
    assert.ok(await b.waitFor(`!document.body.innerText.includes(${JSON.stringify(D.unsaved)})`, 'saved', 15_000));
    const created = await t.prisma.finBusinessProject.findFirst({ where: { businessId: startup } });
    assert.equal(created.dossier.bmc.segments, 'Commerçants de quartier');
    assert.ok(await b.clickWhere("e => e.id === 'dossier-tab-bmc'"));
    await b.waitFor("!!document.querySelector('.bmc-proposition')", 'the canvas again', 10_000);
    await b.ev("document.querySelector('.bmc-proposition').scrollIntoView({ block: 'start' }); true");
    await b.shot('org-projets-bmc');

    // B2: the model's steps, each opening the compartment that carries it out; the obligations stay the file's.
    assert.ok(await b.clickWhere("e => e.id === 'dossier-tab-etapes'"), 'the steps come first in the tools');
    await b.waitFor("document.querySelectorAll('.dossier-step').length === 5", 'the five steps of GP04', 10_000);
    const funding = await b.ev("document.querySelector('.dossier-step[data-step=E3] .dossier-step-open')?.getAttribute('href') ?? ''");
    assert.equal(funding, '/pro/financement', 'Financer opens the funding tab');
    assert.ok(await b.waitText(D.steps.obligationsTitle, 5000));
    await b.ev(`(() => {
      const el = document.querySelector('.dossier-step[data-step=E2] select');
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, 'sans_objet');
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    assert.ok(await b.waitText(D.steps.reasonMissing, 5000), 'a step set aside asks its reason');
    await typeIn('.dossier-step[data-step=E2] input', 'Société déjà immatriculée');
    assert.ok(await button(D.save));
    assert.ok(await b.waitFor(`!document.body.innerText.includes(${JSON.stringify(D.unsaved)})`, 'saved', 15_000));
    const stepped = await t.prisma.finBusinessProject.findFirst({ where: { businessId: startup } });
    assert.deepEqual(stepped.dossier.etapes.find((s) => s.id === 'E2'), { id: 'E2', label: 'Constituer', proof: stepped.dossier.etapes[1].proof, status: 'sans_objet', reason: 'Société déjà immatriculée', source: 'GP04' });
    assert.ok(await b.clickWhere("e => e.id === 'dossier-tab-etapes'"));
    await b.waitFor("document.querySelectorAll('.dossier-step').length === 5", 'the steps again', 10_000);
    await b.ev("document.querySelector('.dossier-steps').scrollIntoView({ block: 'start' }); true");
    await b.shot('org-projets-etapes');

    // The validation tab points to that canvas.
    await b.goto(`${site.url}/pro/validation`);
    assert.ok(await b.waitText(fr.business.validationCanvas, 20_000));
  });

  // test.txt B4, GP-T02 / GP-T15: « une PMI exportatrice combine GP09 et GP12, avec extension employeur et change ».
  test('B4: a PMI combines GP09 with GP12 and adds the employer and exchange extensions; common things kept once', async () => {
    const pmi = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Usine Atlas', currency: 'DZD', publicKey: 'PUB-07' } })).body.entreprise.id;
    const created = await t.request('POST', '/fin/entreprise/projets', { user: owner, headers: { 'X-Organisation': pmi, 'Idempotency-Key': 'b4-project' }, json: { name: 'Ligne export', kind: 'capacite', budget: 2_000_000_00, currency: 'DZD' } });
    assert.ok(created.status < 400, JSON.stringify(created.body).slice(0, 200));
    await b.ev(`localStorage.setItem('fincludia.organisation', ${JSON.stringify(pmi)}); localStorage.removeItem('fincludia.public'); true`);
    await b.goto(`${site.url}/pro/projets`);
    assert.ok(await b.waitText(D.startTitle, 20_000));
    assert.equal(await b.ev("document.getElementById('dossier-model').value"), 'GP09');
    assert.ok(await button(D.start));
    assert.ok(await b.waitText(D.started, 15_000));

    await b.waitFor("!!document.querySelector('.dossier-composition')", 'the composition', 10_000);
    await b.ev("document.querySelector('.dossier-composition').open = true; true");
    await b.ev(`(() => {
      const el = document.getElementById('dossier-combine');
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, 'GP12');
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    assert.ok(await button(D.composition.combine));
    await b.waitFor("!!document.querySelector('#dossier-combined li[data-model=GP12]')", 'GP12 combined', 5000);
    for (const key of ['employeur', 'devises']) await b.ev(`document.getElementById('dossier-ext-${key}').click(); true`);
    assert.ok(await button(D.save));
    assert.ok(await b.waitFor(`!document.body.innerText.includes(${JSON.stringify(D.unsaved)})`, 'saved', 15_000));

    const saved = (await t.prisma.finBusinessProject.findFirst({ where: { businessId: pmi } })).dossier;
    assert.equal(saved.model, 'GP09', 'the main model stays');
    assert.deepEqual(saved.models, ['GP12']);
    assert.deepEqual(saved.extensions, ['employeur', 'devises']);
    const labels = saved.etapes.map((e) => e.label.toLowerCase());
    assert.equal(new Set(labels).size, labels.length, 'each step once');
    assert.ok(saved.etapes.some((e) => e.source === 'GP12' && e.label === 'Prospecter'), 'the exporter’s steps');
    assert.ok(saved.etapes.some((e) => e.source === 'ext:employeur'));
    assert.ok(saved.etapes.some((e) => e.source === 'ext:devises'));
    const checks = saved.checklist.map((c) => c.label.toLowerCase());
    assert.equal(new Set(checks).size, checks.length, 'each control once');

    assert.ok(await b.clickWhere("e => e.id === 'dossier-tab-etapes'"));
    await b.waitFor(`document.querySelectorAll('.dossier-step').length === ${saved.etapes.length}`, 'all the steps', 10_000);
    const prospect = saved.etapes.find((e) => e.label === 'Prospecter').id;
    assert.equal(await b.ev(`document.querySelector('.dossier-step[data-step=${prospect}] .dossier-step-open')?.getAttribute('href') ?? ''`), '/pro/ventes', 'GP12 « Prospecter » opens the sales');
    const employer = saved.etapes.find((e) => e.source === 'ext:employeur').id;
    assert.equal(await b.ev(`document.querySelector('.dossier-step[data-step=${employer}] .dossier-step-open')?.getAttribute('href') ?? ''`), '/pro/paie', 'the employer extension opens the payroll');
    assert.equal(await b.ev("document.querySelectorAll('#dossier-obligations-title').length"), 1, 'the obligations once, shared by the models');
    // The costs stay the project's: one budget, not one per model.
    assert.equal(await t.prisma.finBusinessProject.count({ where: { businessId: pmi } }), 1);
    await b.ev("document.querySelector('.dossier-composition').scrollIntoView({ block: 'start' }); true");
    await b.shot('dossier-composition-gp09-gp12');
  });

  // test.txt B5 / GP-T06: the final cost of the client's method and the analytic key, on screen.
  test('B5: the final cost (realised + committed + rest to do) against the budget, and the invoices of the project’s cost centre', async () => {
    const pmi = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Usine Rif', currency: 'DZD', publicKey: 'PUB-07' } })).body.entreprise.id;
    let n = 0;
    const ok = async (method, p, json) => {
      const res = await t.request(method, `/fin/entreprise${p}`, { user: owner, headers: { 'X-Organisation': pmi, 'Idempotency-Key': `b5-${n++}` }, json });
      assert.ok(res.status < 400, `${method} ${p} → ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      return res.body;
    };
    const centre = (await ok('POST', '/analytique/centres', { name: 'Ligne 3', code: 'L3', kind: 'projet' })).centre;
    const project = (await ok('POST', '/projets', { name: 'Ligne 3', kind: 'capacite', budget: 2_000_000_00, currency: 'DZD' })).projet;
    await ok('POST', `/projets/${project.id}/depenses`, { label: 'Commande presse', amount: 500_000_00, currency: 'DZD', spentAt: new Date().toISOString(), stage: 'committed' });
    const sale = (await ok('POST', '/documents', { kind: 'sale', number: 'FV-L3', label: 'Pièces série', issuedAt: new Date().toISOString().slice(0, 10), amountExcl: 300_000_00, taxAmount: 0, currency: 'DZD' })).document;
    await ok('PUT', '/analytique/affectations', { documentId: sale.id, costCenterId: centre.id });

    await b.ev(`localStorage.setItem('fincludia.organisation', ${JSON.stringify(pmi)}); localStorage.setItem('fincludia.organisation.projets', ${JSON.stringify(pmi)}); true`);
    await b.goto(`${site.url}/projets/couts?projet=${project.id}`);
    assert.ok(await b.waitText(fr.projectsSpace.finalCost.title, 20_000));
    assert.ok(await b.waitText(fr.projectsSpace.finalCost.noKeyYet, 5000));
    assert.ok(await b.waitFor("document.querySelectorAll('#project-cost-centre option').length > 1", 'the cost centres', 10_000), 'the cost centres of the organisation');
    await typeIn('#project-remaining', '1600000');
    await b.ev(`(() => {
      const el = document.getElementById('project-cost-centre');
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, ${JSON.stringify(centre.id)});
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    assert.ok(await button(fr.projectsSpace.finalCost.save));
    assert.ok(await b.waitFor("!!document.getElementById('project-analytic')", 'the analytic key applied', 15_000));
    const saved = await t.prisma.finBusinessProject.findUnique({ where: { id: project.id } });
    assert.deepEqual([saved.remainingToDo, saved.costCenterId], [1_600_000_00, centre.id]);
    const variance = await b.ev("document.getElementById('project-final-variance')?.textContent ?? ''");
    assert.ok(nbsp(variance).replace(/\s/g, '').includes('100000,00'), `the variance of 100 000 DA: ${variance}`);
    assert.ok(nbsp(await b.ev("document.getElementById('project-analytic').textContent")).replace(/\s/g, '').includes('300000,00'), 'the sale of the cost centre');
    await b.ev("document.getElementById('project-final-cost').scrollIntoView({ block: 'start' }); true");
    await b.shot('projet-cout-final');
  });

  // test.txt B6: GP-T11 (the SWOT version replaced, readable) and GP-T14 (a late predecessor pushes its successor; the reference stays; a loop cannot be chosen).
  test('B6: the previous SWOT is readable; an activity waiting for a late one is pushed back, its reference kept', async () => {
    const org = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Nour', currency: 'DZD', publicKey: 'PUB-02' } })).body.entreprise.id;
    let n = 0;
    const call = (method, p, json, extra = {}) => t.request(method, `/fin/entreprise${p}`, { user: owner, headers: { 'X-Organisation': org, 'Idempotency-Key': `b6-${n++}`, ...extra }, json });
    const created = (await call('POST', '/projets', { name: 'Offre atelier', kind: 'prestation', budget: 1, currency: 'DZD' })).body.projet;
    const base = {
      model: 'GP01', mode: 'essentiel', tools: ['swot', 'chronogramme'], etapes: [],
      swot: [{ id: 'S1', category: 'S', label: 'Savoir-faire artisanal', proof: null, impact: 4, urgency: 2, confirmed: false }],
      strategies: [{ id: 'SO1', kind: 'SO', label: 'Vendre aux hôtels' }], smart: [],
      bmc: { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' },
      chrono: { startAt: '2027-01-04', unit: 'semaine', items: [
        { id: 'A1', label: 'Atelier équipé', from: 1, to: 4, prereq: null, owner: null, status: 'en_cours' },
        { id: 'A2', label: 'Premières ventes', from: 3, to: 4, prereq: null, owner: null, status: 'a_faire', after: ['A1'] },
      ] },
      checklist: [], indicators: [],
    };
    const first = await call('PUT', `/projets/${created.id}/dossier`, base, { 'If-Match': String(created.version) });
    assert.equal(first.status, 200, JSON.stringify(first.body).slice(0, 300));
    const second = await call('PUT', `/projets/${created.id}/dossier`, { ...base, swot: [{ ...base.swot[0], label: 'Savoir-faire reconnu' }] }, { 'If-Match': String(first.body.projet.version) });
    assert.equal(second.status, 200);

    await b.ev(`localStorage.setItem('fincludia.organisation', ${JSON.stringify(org)}); localStorage.setItem('fincludia.organisation.projets', ${JSON.stringify(org)}); localStorage.removeItem('fincludia.public'); true`);
    await b.goto(`${site.url}/pro/projets`);
    assert.ok(await b.waitFor("!!document.getElementById('dossier-tab-swot')", 'the file', 20_000), 'the file is open');
    await b.ev("document.getElementById('dossier-tab-swot').click(); true");
    assert.ok(await b.waitFor("!!document.getElementById('swot-versions')", 'the versions panel', 5000));
    await b.ev("document.getElementById('swot-versions').open = true; document.getElementById('swot-versions').dispatchEvent(new Event('toggle')); true");
    assert.ok(await b.waitFor("document.querySelectorAll('#swot-versions .swot-version').length === 1", 'one previous version', 10_000), 'one previous version');
    const version = nbsp(await b.ev("document.getElementById('swot-versions').textContent"));
    assert.ok(version.includes('Savoir-faire artisanal') && version.includes('Vendre aux hôtels'), version);
    await b.ev("document.getElementById('swot-versions').scrollIntoView({ block: 'center' }); true");
    await b.shot('b6-swot-versions');

    await b.ev("document.getElementById('dossier-tab-chronogramme').click(); true");
    assert.ok(await b.waitFor("!!document.querySelector('tr[data-id=A2] .chrono-shift')", 'A2 pushed back', 5000), 'A2 waits for A1, which ends in S4');
    const shift = nbsp(await b.ev("document.querySelector('tr[data-id=A2] .chrono-shift').textContent"));
    assert.ok(shift.includes('S5–S6') && shift.includes('S3–S4'), shift);
    // The reference window stays as entered.
    assert.deepEqual(await b.ev("[...document.querySelectorAll('tr[data-id=A2] .chrono-window input')].map((i) => i.value)"), ['3', '4']);
    // A1 cannot wait for A2: that would be a loop.
    await b.ev("document.querySelector('tr[data-id=A1] .chrono-after').open = true; true");
    assert.equal(await b.ev("document.querySelector('tr[data-id=A1] input[data-after=A2]').disabled"), true, 'the loop cannot be chosen');
    await b.ev("document.querySelector('.chrono-table').scrollIntoView({ block: 'start' }); true");
    await b.shot('b6-chronogramme-dependances');
  });

  // test.txt B6: GP-T08 (an invalidated hypothesis blocks its milestone, the result shown) and GP-T10 / B7 (closed: the note on obligations, the export).
  test('B6 / B7: a milestone blocked by its invalidated hypothesis; a closed project keeps its export and says the obligations stay', async () => {
    const org = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Startup Sahel', currency: 'DZD', publicKey: 'PUB-04' } })).body.entreprise.id;
    let n = 0;
    const ok = async (method, p, json, extra = {}) => {
      const res = await t.request(method, `/fin/entreprise${p}`, { user: owner, headers: { 'X-Organisation': org, 'Idempotency-Key': `b6b-${n++}`, ...extra }, json });
      assert.ok(res.status < 400, `${method} ${p} → ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      return res.body;
    };
    const project = (await ok('POST', '/projets', { name: 'Lancement Sahel', kind: 'lancement', budget: 1_000_000_00, currency: 'DZD' })).projet;
    const hypothesis = (await ok('POST', '/validation/hypotheses', { kind: 'prix', statement: 'Les clients paient 3 000 DA par mois', criterion: '3 pilotes sur 10' })).hypothese;
    await ok('POST', `/projets/${project.id}/jalons`, { label: 'Pilotes signés', weight: 40, hypothesisId: hypothesis.id });
    await ok('PUT', `/validation/hypotheses/${hypothesis.id}`, { status: 'invalidee', result: '2 pilotes sur 10 seulement' });

    await b.ev(`localStorage.setItem('fincludia.organisation', ${JSON.stringify(org)}); localStorage.setItem('fincludia.organisation.projets', ${JSON.stringify(org)}); true`);
    await b.goto(`${site.url}/projets/jalons?projet=${project.id}`);
    assert.ok(await b.waitFor("!!document.querySelector('.milestone-blocked')", 'the blocked milestone', 20_000), 'the milestone shows it is blocked');
    const blocked = nbsp(await b.ev("document.querySelector('.milestone-blocked').closest('li').textContent"));
    assert.ok(blocked.includes('Les clients paient 3 000 DA par mois') && blocked.includes('2 pilotes sur 10 seulement') && blocked.includes(fr.business.dia.blocked), blocked);
    assert.equal(await b.ev(`[...document.querySelector('.milestone-blocked').closest('li').querySelectorAll('button')].some((x) => x.textContent.includes(${JSON.stringify(fr.business.dia.declareDone)}))`), false, 'no « declare done » over an invalidated hypothesis');
    assert.ok(await b.waitFor("!!document.getElementById('milestone-hypothesis')", 'the hypothesis picker', 10_000), 'a new milestone can rest on a hypothesis');
    await b.ev("document.querySelector('.milestone-blocked').scrollIntoView({ block: 'center' }); true");
    await b.shot('b6-jalon-bloque');

    // Closed: the note on obligations, the export still there and readable.
    const fresh = (await ok('GET', '/projets')).projets.find((p) => p.id === project.id);
    await ok('PUT', `/projets/${project.id}`, { status: 'done' }, { 'If-Match': String(fresh.version) });
    await b.goto(`${site.url}/projets/tableau-de-bord?projet=${project.id}`);
    assert.ok(await b.waitFor("!!document.getElementById('project-closed-note')", 'the closing note', 20_000), 'the closing note');
    assert.ok(await b.waitFor("!!document.getElementById('project-export')", 'the export button', 5000));
    const csv = await b.ev(`fetch('/api/fin/entreprise/projets/${project.id}/export', { credentials: 'include', headers: { 'X-Organisation': ${JSON.stringify(org)} } }).then((r) => r.ok ? r.text() : 'HTTP ' + r.status)`);
    assert.ok(csv.includes('"Cadrage"') && csv.includes('"Jalons"') && csv.includes('"Journal"'), csv.slice(0, 300));
    assert.ok(csv.includes('hypothèse : Les clients paient 3 000 DA par mois (invalidee)'), 'the milestone and its hypothesis in the export');
    await b.ev("document.getElementById('project-closed-note').scrollIntoView({ block: 'center' }); true");
    await b.shot('b6-projet-cloture-export');
  });

  // 2026-12-20: « dans /projets quand on change de langue on a 404 » — the address keeps no language prefix.
  test('changing the language inside /projets keeps the page (no /en/projets)', async () => {
    await b.goto(`${site.url}/projets/dossier?projet=${project.id}`);
    await b.waitFor("!!document.querySelector('.language-switcher select')", 'the language switcher', 20_000);
    for (const lang of ['en', 'ar', 'fr']) {
      await b.ev(`(() => { const el = document.querySelector('.language-switcher select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, '${lang}'); el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
      assert.ok(await b.waitFor(`document.documentElement.lang === '${lang}'`, `switched to ${lang}`), lang);
      assert.equal(await b.ev('location.pathname'), '/projets/dossier', `still /projets/dossier in ${lang}`);
      assert.ok(await b.ev("!document.querySelector('.not-found, [data-not-found]') && !/404/.test(document.title)"), `no 404 in ${lang}`);
    }
  });

  // 27/12: only the model of the organisation's own public, and no part written for the development team.
  test('the référentiel of project management: the model of its public and the method', async () => {
    await b.goto(`${site.url}/projets/referentiel`);
    assert.ok(await b.waitText(fr.projectsSpace.guide.intro, 20_000));
    await b.waitFor("document.querySelectorAll('.gp-card').length === 1", 'the model of the public only');
    assert.ok((await text()).includes('Méthode SWOT'), 'the method');
    assert.ok(!(await text()).includes('SPÉCIFICATIONS POUR LE DÉVELOPPEMENT'), 'no specification for the developers');
    assert.ok(!(await text()).includes('MODÈLES À RENSEIGNER'), 'no annex A');
    await b.shot('project-referentiel');
  });
});
