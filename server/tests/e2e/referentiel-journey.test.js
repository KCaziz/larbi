import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// R44-07 (2026-12-12): the « Référentiel Algérie 2026 », second lot, in a real browser — the legal forms, the
// publics with their checklists (a link from a public to its forms), the international circuits in Arabic, then the
// checklist kept on the company file: an action done, an N/A that asks for its reason, the progress.

const locale = (lang) => JSON.parse(readFileSync(path.resolve(SERVER_DIR, `../client/src/i18n/locales/${lang}.json`), 'utf8'));
const fr = locale('fr');
const ar = locale('ar');
const R = fr.referentiel;
const C = fr.referentielChecklist;
const G = fr.regimeGuide;
const fill = (template, values) => template.replace(/\{\{(\w+)\}\}/g, (_, key) => String(values[key]));
const progress = (values) => C.progress.replace(/\{\{(\w+)\}\}/g, (_, key) => String(values[key]));

describe('the référentiel Algérie 2026, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  let pme;
  const nbsp = (s) => s.replace(/[  ]/g, ' ');
  const text = async () => nbsp(await b.ev('document.body.textContent'));
  const choose = (selector, value) =>
    b.ev(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);

  before(async () => {
    t = await boot();
    await t.reset();
    owner = await t.adult({ name: 'Karim Référentiel', finCurrency: 'DZD', finOnboardedAt: new Date() });
    pme = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier PME', currency: 'DZD', publicKey: 'PUB-06' } })).body.entreprise.id;
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1400 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(pme)}); true`);
    await b.clearCookies();
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('the forms, a public that links to its forms and shows its checklist, the international circuits in Arabic', async () => {
    await b.goto(`${site.url}/outils/formes`);
    assert.ok(await b.waitText(R.formes.intro, 20_000));
    await b.waitFor("document.querySelectorAll('.referentiel-card').length === 21", 'the 21 forms');
    await b.type('#referentiel-search', 'EURL');
    await b.waitFor("document.querySelectorAll('.referentiel-card').length === 1 && !!document.getElementById('J02')", 'only the EURL');

    // R45-0: each form has its creation checklist and its obligations; the common steps C-BASE and the sources.
    await b.ev("document.querySelector('#J02 .referentiel-checklist summary').click(); true");
    assert.ok((await text()).includes('Libérer intégralement les apports en nature'), 'the EURL creation steps');
    assert.ok(await b.ev("document.querySelectorAll('#C-BASE .referentiel-actions li').length === 9"), 'the 9 common steps');
    assert.ok(await b.ev("!!document.querySelector('.referentiel-keys a[href=\"https://startup.dz/\"]')"), 'the official sources');
    await b.ev("document.querySelector('#C-BASE').open = true; document.querySelector('.referentiel-keys').open = true; document.querySelector('#referentiel-search').scrollIntoView(); true");
    await b.shot('referentiel-formes');

    await b.goto(`${site.url}/outils/publics`);
    await b.waitFor("document.querySelectorAll('.referentiel-card').length === 17", 'the 17 publics');
    await b.ev("document.querySelector('#P01 .referentiel-checklist summary').click(); true");
    assert.ok((await text()).includes('Contrôler activité dans nomenclature ANAE et carte'), 'the first action of the auto-entrepreneur');
    // R45-E: each public with its tax regime and its social contributions — the startup at the real regime, its label.
    const p09 = nbsp(await b.ev("document.getElementById('P09').textContent"));
    assert.ok(p09.includes(G.fiscalLabel) && p09.includes(G.socialLabel), 'the regime and the contributions of the startup');
    assert.ok(p09.includes(nbsp(G.fiscal.F04)) && p09.includes(nbsp(fill(G.fiscal.LABEL, { years: 4, renewal: 2 }))), 'real regime, label Startup');
    assert.ok(p09.includes(nbsp(G.social.CASNOS)) && p09.includes(nbsp(G.social.CNAS)));
    assert.ok(nbsp(await b.ev("document.getElementById('P01').textContent")).includes(nbsp(G.social.CASNOS_AE)), 'the flat CASNOS of the auto-entrepreneur');
    assert.ok(await b.clickWhere("e => e.closest('#P05') && e.getAttribute('href') === '/outils/formes#J06'"), 'the PME links to the SPA');
    await b.waitFor("location.pathname === '/outils/formes' && location.hash === '#J06' && !!document.getElementById('J06')", 'the SPA, on the forms page');

    await b.ev("localStorage.setItem('lang', 'ar')");
    await b.goto(`${site.url}/outils/international`);
    assert.ok(await b.waitText(ar.referentiel.international.intro, 20_000));
    await b.waitFor("document.querySelectorAll('.referentiel-card').length === 13", 'the 13 circuits');
    assert.ok(await b.ev("/[\\u0600-\\u06FF]/.test(document.querySelector('#I02 .referentiel-name').innerText)"), 'the circuit in Arabic');
    await b.ev("localStorage.setItem('lang', 'fr')");
  });

  test('the checklist of the company file: done, N/A with its reason, the progress on the applicable actions', async () => {
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(owner.id), url: site.url, httpOnly: true });
    await b.goto(`${site.url}/pro/fiche`);
    assert.ok(await b.waitText(C.title, 20_000), 'the checklist block');
    assert.ok((await text()).includes(C.defaultHint), 'publics chosen from the PME by default');
    assert.ok((await text()).includes(progress({ faites: 0, applicables: 15, avancement: 0, na: 0, total: 15 })));

    await choose('#chk-P05-01', 'fait');
    assert.ok(await b.waitText(progress({ faites: 1, applicables: 15, avancement: 7, na: 0, total: 15 }), 15_000), 'one action done');

    await choose('#chk-P05-02', 'na');
    await b.waitFor("!!document.querySelector('#chk-na-P05-02')", 'the reason asked');
    await b.type('#chk-na-P05-02', 'Pas de salarié à ce jour');
    assert.ok(await b.clickContaining(C.saveNa));
    assert.ok(await b.waitText(progress({ faites: 1, applicables: 14, avancement: 7, na: 1, total: 15 }), 15_000), 'N/A leaves the applicable actions');
    assert.ok((await text()).includes('Pas de salarié à ce jour'), 'the reason is shown');
    // R45-E: the regime and contributions of the public chosen, on the company file too.
    assert.ok((await text()).includes(nbsp(G.fiscal.F04)), 'the PME at the real regime (IBS)');
    await b.shot('referentiel-checklist');
  });

  test('R45-E: a startup declares its label Startup — the payments of the IBS exonerated, the declarations kept', async () => {
    const startup = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Nexa Labs', currency: 'DZD', publicKey: 'PUB-04' } })).body.entreprise.id;
    await b.ev(`localStorage.setItem('fincludia.organisation', ${JSON.stringify(startup)}); true`);
    await b.goto(`${site.url}/pro/comptabilite?public=PUB-04`);
    assert.ok(await b.waitText(fr.tax.label.title, 20_000), 'the label block of the tax section');
    assert.ok((await text()).includes(nbsp(G.fiscal.F04)), 'the real regime of the référentiel');
    const year = new Date().getUTCFullYear();
    await b.ev(`(() => {
      const el = document.getElementById('tax-label-at');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '${year - 1}-03-15');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    assert.ok(await b.clickContaining(fr.tax.label.save));
    assert.ok(await b.waitText(fr.tax.label.saved, 15_000));
    await b.waitFor(`document.querySelectorAll('.tax-chip.is-exempt').length === 4`, 'the three instalments and the balance of the IBS');
    assert.ok((await text()).includes(nbsp(fill(G.fiscal.LABEL, { years: 4, renewal: 2 }))), 'the label in the regime');
    const saved = await t.prisma.finBusiness.findUnique({ where: { id: startup }, select: { startupLabelAt: true } });
    assert.equal(saved.startupLabelAt?.toISOString().slice(0, 10), `${year - 1}-03-15`, 'declared on the startup');
    await b.ev("document.getElementById('tax-title').scrollIntoView({ block: 'start' }); true");
    await b.shot('tax-startup-label');
  });
  test('2026-12-20: the tax file of a PME (monthly VAT, IBS activity) and of an auto-entrepreneur (own regime, no label)', async () => {
    const year = new Date().getUTCFullYear();
    const pmeId = (await t.request('POST', '/fin/entreprise', { user: owner, headers: { 'X-Espace': 'professionnel' }, json: { name: 'Atelier TVA', currency: 'DZD', publicKey: 'PUB-06' } })).body.entreprise.id;
    const as = { 'X-Espace': 'professionnel', 'X-Organisation': pmeId };
    await t.request('POST', '/fin/entreprise/documents', { user: owner, headers: { ...as, 'Idempotency-Key': 'e2e-vat-1' }, json: { kind: 'sale', label: 'Vente', issuedAt: `${year}-01-05`, amountExcl: 20000000, taxAmount: 3800000, currency: 'DZD' } });
    await t.request('POST', '/fin/entreprise/documents', { user: owner, headers: { ...as, 'Idempotency-Key': 'e2e-vat-2' }, json: { kind: 'purchase', number: 'A-1', label: 'Achat', issuedAt: `${year}-01-06`, amountExcl: 10000000, taxAmount: 1900000, currency: 'DZD' } });
    await b.ev(`localStorage.setItem('fincludia.organisation', ${JSON.stringify(pmeId)}); true`);
    await b.goto(`${site.url}/pro/comptabilite?public=PUB-06`);
    assert.ok(await b.waitFor("!!document.querySelector('#tax-monthly-vat')", 'the monthly VAT', 20_000));
    const jan = await b.ev(`Array.from(document.querySelectorAll('#tax-monthly-vat tr[data-month="${year}-01"] td')).map((td) => td.textContent.replace(/\\D/g, ''))`);
    assert.deepEqual([jan[0], jan[1], jan[3]], ['3800000', '1900000', '1900000'], 'January: 38 000 − 19 000 = 19 000');
    assert.ok(await b.waitFor("!!document.querySelector('#tax-ibs-activity')", 'the IBS activity choice', 10_000));
    await b.ev("document.getElementById('tax-monthly-vat').scrollIntoView({ block: 'start' }); true");
    await b.shot('tax-monthly-vat');

    const aeId = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Samia AE', currency: 'DZD', publicKey: 'PUB-02' } })).body.entreprise.id;
    await b.ev(`localStorage.setItem('fincludia.organisation', ${JSON.stringify(aeId)}); true`);
    await b.goto(`${site.url}/pro/comptabilite?public=PUB-02`);
    assert.ok(await b.waitText(nbsp(G.fiscal.F01AE), 20_000), 'the auto-entrepreneur regime of the référentiel');
    assert.equal(await b.ev("!!document.getElementById('tax-label-at')"), false, 'no label Startup for an auto-entrepreneur');
    assert.equal(await b.ev("!!document.querySelector('#tax-monthly-vat')"), false, 'no VAT under the IFU');
    await b.ev("document.getElementById('tax-title').scrollIntoView({ block: 'start' }); true");
    await b.shot('tax-auto-entrepreneur');
  });
  test('R45-D: the official statements of the State, an entry started from a scheme, the SCF texts and the 185 schemes', async () => {
    const L = fr.business.ledger;
    const S = fr.schemas;
    const as = { 'X-Espace': 'professionnel', 'X-Organisation': pme };
    const year = new Date().getUTCFullYear();
    for (const [i, lines] of [
      [{ account: '512', debit: 100000000 }, { account: '101', credit: 100000000 }],
      [{ account: '411', debit: 11900000 }, { account: '700', credit: 10000000 }, { account: '4457', credit: 1900000 }],
    ].entries()) {
      const entry = await t.request('POST', '/fin/entreprise/compta/ecritures', { user: owner, headers: { ...as, 'Idempotency-Key': `r45d-e2e-${i}` }, json: { journal: 'OD', date: `${year}-01-0${i + 2}`, label: `Écriture ${i}`, lines } });
      assert.equal(entry.status, 201);
      assert.equal((await t.request('POST', `/fin/entreprise/compta/ecritures/${entry.body.ecriture.id}/valider`, { user: owner, headers: as, json: {} })).status, 200);
    }
    await b.ev(`localStorage.setItem('fincludia.organisation', ${JSON.stringify(pme)}); true`);
    await b.goto(`${site.url}/pro/comptabilite?public=PUB-06`);
    assert.ok(await b.waitText(L.title, 20_000));
    assert.ok(await b.ev("!!document.querySelector('.schema-links a[href=\"/app/outils/schemas-comptables?chapitre=05\"]')"), 'the schemes of the compartment');

    // The new entry form starts from E001: its accounts, never its example amounts.
    assert.ok(await b.waitFor("!!document.getElementById('ledger-schema')", 'the new entry form', 15_000));
    await b.ev("document.getElementById('ledger-schema').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); true");
    assert.ok(await b.waitFor("document.querySelectorAll('#ledger-schema option').length === 186", 'the 185 schemes', 15_000), 'the 185 schemes');
    await choose('#ledger-schema', 'E001');
    assert.ok(await b.waitFor("document.querySelectorAll('.ledger-line').length === 3", 'three lines'), 'three lines');
    const accounts = await b.ev("[...document.querySelectorAll('.ledger-line input[list=ledger-accounts]')].map((i) => i.value).join(',')");
    assert.equal(accounts, '380,4456,401', 'the TVA déductible on 4456');
    assert.equal(await b.ev("document.getElementById('ledger-label').value"), 'Achat de marchandises à credit');
    assert.equal(await b.ev("document.getElementById('ledger-debit-0').value"), '', 'no amount copied');

    // The official statements: EF01, EF02, EF03, balanced.
    assert.ok(await b.clickWhere(`e => e.getAttribute('role') === 'tab' && e.textContent.trim() === ${JSON.stringify(L.views.official)}`));
    await b.waitFor("!!document.querySelector('#official-ef01 tr[data-key=totalActif]')", 'EF01');
    assert.ok((await text()).includes(L.official.actif.totalActif));
    assert.ok((await text()).includes(L.official.tcr.X));
    assert.ok((await text()).includes(L.official.allTaken));
    assert.ok((await text()).includes(L.official.balanced.split('{{')[0]), 'balanced');
    const total = await b.ev("document.querySelector('#official-ef02 tr[data-key=totalPassif] td').textContent");
    assert.match(total.replace(/[\s\u00a0\u202f]/g, ' '), /1 119 000/, 'capital 1 000 000 + receivable 119 000');
    await b.ev("document.getElementById('official-ef01').scrollIntoView({ block: 'start' }); true");
    await b.shot('ledger-official-statements');
    // R45: EF06 (indirect method) and EF07, their checks, and the note on what is not automated.
    assert.ok(await b.waitFor("!!document.querySelector('#official-ef06 tr[data-key=variation]') && !!document.querySelector('#official-ef07')", 'EF06 and EF07'));
    const cash = await b.ev("document.querySelector('#official-ef06 tr[data-key=cloture] td').textContent");
    assert.match(cash.replace(/[\s\u00a0\u202f]/g, ' '), /1 000 000/, 'the closing treasury: the bank');
    const equity = await b.ev(`document.querySelector('#official-ef07 tr[data-key="${year}-cloture"] td:last-child').textContent`);
    assert.match(equity.replace(/[\s\u00a0\u202f]/g, ' '), /1 100 000/, 'capital 1 000 000 + result 100 000');
    assert.ok((await text()).includes(L.official.cashOk), 'the flows explain the treasury');
    assert.ok((await text()).includes(L.official.equityOk), 'EF07 = balance sheet');
    assert.ok((await text()).includes(L.official.notAutomated.slice(0, 40)));
    await b.ev("document.getElementById('official-ef06').scrollIntoView({ block: 'start' }); true");
    await b.shot('ledger-official-cash-flows');
    // test.txt C3: EF04 (by function), EF05 (direct method), the annex tables, and their checks.
    assert.ok(await b.waitFor("!!document.querySelector('#official-ef04 tr[data-key=resultatNet]') && !!document.querySelector('#official-ef05 tr[data-key=A]') && !!document.getElementById('official-an06')", 'EF04, EF05 and the annex'));
    const byFunction = await b.ev("document.querySelector('#official-ef04 tr[data-key=resultatNet] td').textContent");
    assert.match(byFunction.replace(/[\s\u00a0\u202f]/g, ' '), /100 000/, 'the same result by function');
    const direct = await b.ev("document.querySelector('#official-ef05 tr[data-key=cloture] td').textContent");
    assert.match(direct.replace(/[\s\u00a0\u202f]/g, ' '), /1 000 000/, 'the direct method reaches the same treasury');
    assert.ok((await text()).includes(L.official.functionOk) && (await text()).includes(L.official.directOk), 'the checks');
    assert.ok((await text()).includes(L.official.annex.an01.title) && (await text()).includes(L.official.annex.an06.title));
    await b.ev("document.getElementById('official-ef05').scrollIntoView({ block: 'start' }); true");
    await b.shot('ledger-official-ef05-direct');
    await b.ev("document.getElementById('official-annex').scrollIntoView({ block: 'start' }); true");
    await b.shot('ledger-official-annexe');

    // test.txt D3: in Arabic, the accounts of the official nomenclature are named in Arabic (512, a sub-account of 51).
    await b.ev("localStorage.setItem('lang', 'ar'); true");
    await b.goto(`${site.url}/pro/comptabilite?public=PUB-06`);
    await b.waitFor("document.body.textContent.includes('البنوك، الحسابات الجارية')", 'the label of 512 in Arabic', 20_000);
    await b.ev("localStorage.setItem('lang', 'fr'); true");

    // The schemes of a chapter, then the texts of the State.
    await b.goto(`${site.url}/outils/schemas-comptables?chapitre=05`);
    assert.ok(await b.waitText(S.intro, 20_000));
    await b.waitFor("document.querySelectorAll('.schema-card').length === 31", 'the 31 payroll schemes');
    await b.type('#schemas-search', 'CNAS');
    await b.waitFor("document.querySelectorAll('.schema-card').length > 0 && document.querySelectorAll('.schema-card').length < 31", 'filtered');
    await b.shot('schemas-comptables');
    await b.goto(`${site.url}/outils/scf-officiel`);
    assert.ok(await b.waitText(fr.scfOfficial.intro, 20_000));
    await b.waitFor("document.querySelectorAll('.doc-section').length === 8", 'the eight parts');
    assert.ok((await text()).includes('EF05 — Tableau des flux de trésorerie, méthode directe'));
    await b.type('#scfo-search', 'goodwill');
    await b.waitFor("document.querySelectorAll('.doc-section').length < 8", 'filtered');
    await b.ev("document.getElementById('scfo-search').scrollIntoView({ block: 'start' }); true");
    await b.shot('scf-officiel');
  });

  test('2026-12-15: a scheme opened from the professional space keeps its menu, even for an account without the budget', async () => {
    // The client, from the auto-entrepreneur space: « schéma comptable » landed in the budget management.
    await t.prisma.user.update({ where: { id: owner.id }, data: { spaces: ['professionnel'] } });
    await b.goto(`${site.url}/pro/comptabilite?public=PUB-06`);
    assert.ok(await b.waitFor("!!document.querySelector('.schema-links a')", 'the schemes of the compartment', 20_000));
    await b.ev("document.querySelector('.schema-links a').click(); true");
    await b.waitFor("document.querySelectorAll('.schema-card').length > 0", 'the schemes', 20_000);
    assert.equal(await b.ev('location.pathname'), '/app/outils/schemas-comptables');
    assert.ok(await b.ev("!!document.querySelector('.app-sidebar a[href^=\"/pro\"], aside a[href^=\"/pro/\"]')"), 'the menu of the professional space');
    assert.ok(!(await b.ev("!!document.querySelector('aside a[href=\"/app/budgets\"]')")), 'not the budget management');
    // 2026-12-16 (test.txt A2): « Retour » leads back to the space, not to the catalogue of the budget tools.
    const back = await b.ev("document.querySelector('.fin-back')?.getAttribute('href')");
    assert.equal(back, '/pro', 'back to the professional space');
    await b.shot('schemas-depuis-pro');

    // The project model of the public: on the home of the organisation (a PME → GP08), then unfolded in the project space.
    await b.goto(`${site.url}/pro?public=PUB-06`);
    // R60-67 (24/12): the spaces are closed to one another — the model is described in the space, with no way out to the
    // project space.
    assert.ok(await b.waitFor("!!document.querySelector('.project-model-links')", 'the project model of the PME', 20_000));
    assert.equal(await b.ev("!!document.querySelector('.project-model-links a[href^=\"/projets/\"]')"), false, 'no way out to the project space');
    await b.shot('pro-modele-projet');

    // And on the page of the publics: each public names its model.
    await b.goto(`${site.url}/outils/publics`);
    await b.waitFor("!!document.querySelector('#P01 a[href=\"/projets/referentiel#GP01\"]') && !!document.querySelector('#P13 a[href=\"/projets/referentiel#GP12\"]')", 'the models of the publics', 20_000);
  });

  test('C4: a PME finds its official statements from its reports too', async () => {
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(owner.id), url: site.url, httpOnly: true });
    await b.ev(`localStorage.setItem('fincludia.organisation', ${JSON.stringify(pme)}); true`);
    // From its home and its steering, one click (test.txt C4).
    for (const page of ['/pro', '/pro/pilotage']) {
      await b.goto(`${site.url}${page}`);
      assert.ok(await b.waitText(fr.business.statementsShortcut.official, 20_000), `the shortcut on ${page}`);
    }
    await b.clickWhere(`e => e.tagName === 'A' && e.textContent.includes(${JSON.stringify(fr.business.statementsShortcut.official)})`);
    assert.ok(await b.waitFor("location.pathname === '/pro/rapports'", 'opens the reports', 10_000));
    assert.ok(await b.waitText(fr.business.reportsOfficial, 20_000), 'the official statements under the reports');
    assert.ok(await b.waitFor("!!document.getElementById('official-ef01') && !!document.getElementById('official-ef06')", 'EF01 and EF06', 15_000));
  });

  test('I.6: the accounting schemes and the project reference in English and in Arabic', async () => {
    // test.txt I.6 (2026-12-16): the client's French documents, translated; the codes and amounts are the same.
    const visit = async (lang, page, expected) => {
      await b.ev(`localStorage.setItem('lang', ${JSON.stringify(lang)}); true`);
      await b.goto(`${site.url}${page}`);
      assert.ok(await b.waitText(expected, 20_000), `${page} in ${lang}: ${expected}`);
    };
    await visit('en', '/app/outils/schemas-comptables', 'Purchase of goods on credit');
    assert.ok((await text()).includes(nbsp('380 Goods purchased')) || (await text()).includes('Goods purchased'), 'the account labels in English');
    await visit('ar', '/app/outils/schemas-comptables', 'شراء بضائع بالأجل');
    await b.shot('schemas-ar');
    // 27/12: the page shows only the model of the person's own public and the method sections (never the whole
    // référentiel): a method section, in each language, its title taken from the translated document.
    const methodTitle = (lang) => JSON.parse(readFileSync(new URL(`../../../client/src/data/projects/gp.${lang}.json`, import.meta.url), 'utf8')).sections.find((x) => x.id === 's3').title.split(' — ').pop().trim();
    await visit('en', '/projets/referentiel', methodTitle('en'));
    await visit('ar', '/projets/referentiel', methodTitle('ar'));
    await b.ev("localStorage.setItem('lang', 'fr'); true");
  });
});
