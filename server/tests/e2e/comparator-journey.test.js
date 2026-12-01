import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// The bank comparator in a real browser (P4-07, P4-08): a visitor browses the
// client's data (rubrics, filters, sort by estimated yearly cost, segment view,
// phone layout, Arabic), and an administrator changes the data, which the public
// pages show at once. The rules themselves are tested on the API
// (functional/comparator.test.js); this checks what people actually see.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const c = fr.comparator;
const BANK = 'Banque Essai E2E';

describe('bank comparator, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let admin;

  const rows = () => b.ev("[...document.querySelectorAll('.comparator-table tbody tr')].map((tr) => tr.innerText)");
  // Picks an option of a React-controlled <select> the way a user would (change event).
  const choose = (selector, optionText) =>
    b.ev(`(() => {
      const select = document.querySelector(${JSON.stringify(selector)});
      const option = [...select.options].find((o) => o.textContent.trim() === ${JSON.stringify(optionText)});
      if (!option) return false;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, option.value);
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
  // R25-07: a rubric shows only the establishments chosen (?banques=, two or three).
  const banksOf = async (...names) => {
    const banks = await t.prisma.comparatorBank.findMany({ where: { name: { in: names } } });
    return names.map((name) => banks.find((bank) => bank.name === name).id);
  };
  const withBanks = async (path, ...names) => `${site.url}${path}?banques=${(await banksOf(...names)).join(',')}`;
  // The banks that have a condition matching `where`, plus others of the rubric, up to `count`.
  const banksWith = async (theme, keep = () => true, count = 3) => {
    const rows = await t.prisma.comparatorCondition.findMany({ where: { theme }, include: { bank: true } });
    return [...new Set([...rows.filter(keep), ...rows].map((row) => row.bank.name))].slice(0, count);
  };
  const clickLabelled = (label) => b.clickWhere(`e => (e.getAttribute('aria-label') ?? '') === ${JSON.stringify(label)}`);
  const setSession = (user) =>
    user ? b.send('Network.setCookie', { name: 'session', value: t.signSession(user.id), url: site.url, httpOnly: true }) : b.clearCookies();

  before(async () => {
    t = await boot();
    await t.reset();
    await t.loadComparatorData();
    admin = await t.admin({ name: 'Admin Comparateur' });
    site = await startSite(t.baseUrl);
    b = await Browser.launch();
    // The texts below are the French ones, whatever the language of the machine.
    await b.goto(`${site.url}/a-propos`);
    await b.ev("localStorage.setItem('lang', 'fr')");
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('from the tools page to the comparator: the 14 families, the undocumented ones say so (P8-28)', async () => {
    await b.goto(`${site.url}/outils`);
    assert.ok(await b.clickWhere("e => e.getAttribute('href') === '/outils/comparateur'"));
    assert.ok(await b.waitText(c.bankCount_other.replace('{{count}}', '13')));
    assert.ok(await b.waitText(c.conditionCount_other.replace('{{count}}', '152')));
    const text = await b.text();
    for (const key of Object.keys(c.themes)) assert.ok(text.includes(c.themes[key]), `rubric ${key} is listed`);
    // The 11 rubrics with their data, CCP / Algérie Poste (its own tool), and
    // the families no source documents: safe boxes, domestic transfers,
    // cheques, insurance, online banking.
    assert.equal(await b.ev("document.querySelectorAll('.theme-card-empty').length"), 5, 'the five undocumented families');
    assert.equal(await b.ev("document.querySelectorAll('a.theme-card').length"), 9);
    assert.ok(!text.includes('Bientôt disponible'), 'never « coming soon »: the source does not document them');
  });

  test('a rubric: nothing before the choice; then the chosen banks only, texts as written, search, sort by cost', async () => {
    await b.goto(`${site.url}/outils/comparateur/comptes`);
    assert.ok(await b.waitFor("!!document.querySelector('.bank-choice #bank-mine')", 'the choice of the establishments'));
    assert.equal(await b.ev("document.querySelectorAll('.comparator-table tbody tr, .condition-card').length"), 0, 'no condition laid out before a choice');

    assert.ok(await choose('#bank-mine', 'Natixis'));
    assert.ok(await choose('#bank-other-0', 'ABC Bank'));
    assert.ok(await choose('#bank-other-1', 'CPA'));
    assert.ok(await b.clickWhere(`e => e.tagName === 'BUTTON' && e.closest('.bank-choice') && e.textContent.trim() === ${JSON.stringify(c.choice.compare)}`));
    assert.ok(await b.waitFor("document.querySelectorAll('.comparator-table tbody tr').length > 0", 'the comparison'));
    const expected = await t.prisma.comparatorCondition.count({ where: { theme: 'comptes', bank: { name: { in: ['Natixis', 'ABC Bank', 'CPA'] } } } });
    assert.equal((await rows()).length, expected);
    assert.ok((await rows()).every((row) => /Natixis|ABC Bank|CPA/.test(row)), 'only the chosen banks');
    assert.match(await b.ev('location.search'), /banques=/, 'the choice is in the address');
    assert.ok(await b.waitText('1 260,5 DA'), 'amounts are shown exactly as in the client file');
    assert.ok(await b.waitText(c.labelHeaders.comptes.toUpperCase()), "the rubric's own column name");

    assert.ok(await b.click(c.sortByCost));
    await b.waitFor("document.querySelector('.comparator-table tbody tr td.cost-cell')?.innerText.length > 0");
    const costs = await b.ev("[...document.querySelectorAll('.comparator-table tbody td.cost-cell')].map((td) => td.innerText)");
    const known = costs.findIndex((text) => !/\d|gratuit/i.test(text));
    if (known !== -1) assert.ok(costs.slice(known).every((text) => !/\d|gratuit/i.test(text)), 'rows without a cost go last');

    await b.type('.comparator-controls input[type=search]', 'Corporate');
    assert.ok(await b.waitFor("document.querySelectorAll('.comparator-table tbody tr').length === 1"));
    assert.match((await rows())[0], /ABC Bank/);
  });

  test('an establishment we do not have is said so (R25-07)', async () => {
    await b.goto(`${site.url}/outils/comparateur`);
    assert.ok(await b.waitFor("!!document.querySelector('#bank-mine')"));
    assert.ok(await choose('#bank-mine', c.choice.notListed));
    assert.ok(await b.waitText(c.choice.notListedBody));
    const epargne = await t.prisma.comparatorCondition.findMany({ where: { theme: 'epargne' }, select: { bankId: true } });
    const without = await t.prisma.comparatorBank.findFirst({ where: { id: { notIn: epargne.map((row) => row.bankId) } } });
    await b.goto(`${site.url}/outils/comparateur/epargne`);
    assert.ok(await b.waitFor("!!document.querySelector('#bank-mine')"));
    assert.ok(await choose('#bank-mine', without.name));
    assert.ok(await b.waitText(c.choice.missingTheme.replace('{{bank}}', without.name)));
  });

  test('savings: profit shares keep their own wording and are never ranked', async () => {
    await b.goto(await withBanks('/outils/comparateur/epargne', ...(await banksWith('epargne', (row) => JSON.stringify(row.values).includes('53,27%')))));
    assert.ok(await b.waitText(c.themeFields.epargne.rate.toUpperCase()));
    assert.ok(await b.waitText('53,27% (Part Client) / 46,73% (Part Banque)'));
    assert.equal(await b.ev(`document.body.innerText.includes(${JSON.stringify(c.sortByCost)})`), false, 'no cost sort for savings');
  });

  test('segment view = the client tab 12; unknown rubric and "non précisé" are not found', async () => {
    const entreprise = await t.prisma.comparatorCondition.findMany({ where: { segment: 'entreprise', label: { in: ['Compte Commercial DZD (Entreprise)', 'Financement Exploitation (Entreprise)'] } }, include: { bank: true } });
    const names = [...new Set(entreprise.map((row) => row.bank.name))];
    const particulier = await t.prisma.comparatorCondition.findFirst({ where: { label: 'Compte Chèque (Particulier)' }, include: { bank: true } });
    await b.goto(await withBanks('/outils/comparateur/segments/entreprise', ...[...names, particulier.bank.name].filter((n, i, all) => all.indexOf(n) === i).slice(0, 3)));
    assert.ok(await b.waitText('Compte Commercial DZD (Entreprise)'));
    assert.ok(await b.waitText('Financement Exploitation (Entreprise)'));
    assert.ok(!(await b.text()).includes('Compte Chèque (Particulier)'));

    for (const route of ['/outils/comparateur/inexistant', '/outils/comparateur/segments/non_precise']) {
      await b.goto(site.url + route);
      assert.ok(await b.waitText(fr.notFound.title), `${route} shows the not-found page`);
    }
  });

  test('phone width in Arabic: cards instead of the table, right to left, no horizontal scroll', async () => {
    await b.setViewport(375);
    await b.goto(`${site.url}/a-propos`);
    await b.ev("localStorage.setItem('lang', 'ar')");
    const chosen = await banksWith('carte-internationale');
    const cards = await t.prisma.comparatorCondition.count({ where: { theme: 'carte-internationale', bank: { name: { in: chosen } } } });
    await b.goto(await withBanks('/outils/comparateur/carte-internationale', ...chosen));
    assert.ok(await b.waitFor(`document.querySelectorAll('.condition-card').length === ${cards}`));
    assert.equal(await b.ev('document.documentElement.dir'), 'rtl');
    assert.equal(await b.ev("getComputedStyle(document.querySelector('.comparator-table-wrap')).display"), 'none');
    assert.equal(await b.ev('document.documentElement.scrollWidth - window.innerWidth <= 0'), true);
    await b.shot('comparator-ar-375');
    await b.ev("localStorage.setItem('lang', 'fr')");
    await b.setViewport(1280);
  });

  test('administration: a new bank and condition show at once on the public pages, then are removed', async () => {
    await setSession(admin);
    await b.goto(`${site.url}/admin/comparateur`);
    assert.ok(await b.waitText(c.admin.title));
    assert.ok(await b.waitText('ABC Bank'));

    assert.ok(await b.click(c.admin.addBank));
    await b.waitFor("!!document.querySelector('.comparator-admin-form input')");
    await b.type('.comparator-admin-form input', BANK);
    assert.ok(await b.click(c.admin.save));
    assert.ok(await b.waitText(BANK));

    assert.ok(await b.clickTab(c.admin.conditions));
    assert.ok(await b.waitText('Compte Courant (Corporate)'));
    assert.ok(await b.click(c.admin.addCondition));
    await b.waitFor("!!document.querySelector('.comparator-condition-form')");
    assert.ok(await choose('.comparator-condition-form select', BANK));
    const inputs = '.comparator-condition-form input';
    await b.type(`${inputs}:nth-of-type(1)`, 'Compte Essai');
    await b.ev(`document.querySelectorAll(${JSON.stringify(inputs)})[1].focus()`);
    await b.send('Input.insertText', { text: '50 DA' });
    await b.ev(`document.querySelectorAll(${JSON.stringify(inputs)})[2].focus()`);
    await b.send('Input.insertText', { text: 'Mensuel' });
    assert.ok(await b.click(c.admin.save));
    assert.ok(await b.waitText(c.admin.saved));
    assert.ok(await b.waitText('Compte Essai'));

    // Editing keeps the bank and the other columns, changes only what was retyped.
    assert.ok(await clickLabelled(`${c.admin.editCondition} — ${BANK}, Compte Essai`));
    await b.waitFor("!!document.querySelector('.comparator-condition-form')");
    assert.equal(await b.ev("document.querySelector('.comparator-condition-form select').selectedOptions[0].textContent"), BANK);
    await b.ev(`(() => { const e = document.querySelectorAll(${JSON.stringify(inputs)})[1]; e.focus(); e.select(); })()`);
    await b.send('Input.insertText', { text: '100 DA' });
    assert.ok(await b.click(c.admin.save));
    assert.ok(await b.waitFor("!document.querySelector('.comparator-condition-form')"));
    assert.ok(await b.waitText('100 DA'));

    await b.goto(await withBanks('/outils/comparateur/comptes', BANK, 'CPA'));
    assert.ok(await b.waitText('Compte Essai'));
    const mine = (await rows()).find((r) => r.includes(BANK));
    assert.match(mine, /100 DA\s*Mensuel/);
    assert.match(mine, /1\s200 DA\/an/, '100 DA a month = 1 200 DA a year, computed by the server');

    await b.goto(`${site.url}/admin/comparateur`);
    assert.ok(await b.waitText(BANK));
    assert.ok(await clickLabelled(`${c.admin.deleteBank} — ${BANK}`));
    assert.ok(await b.waitFor("[...document.querySelectorAll('dialog.cms-dialog')].some((d) => d.open)"));
    assert.ok(await b.clickWhere(`e => e.closest('dialog[open]') && e.textContent.trim() === ${JSON.stringify(c.admin.deleteBank)}`));
    assert.ok(await b.waitFor(`!document.body.innerText.includes(${JSON.stringify(BANK)})`));
    assert.equal(await t.prisma.comparatorBank.count({ where: { name: BANK } }), 0);
    assert.equal(await t.prisma.comparatorCondition.count({ where: { label: 'Compte Essai' } }), 0, 'its conditions went with it');

    await b.goto(`${site.url}/outils/comparateur/comptes`);
    assert.ok(await b.waitFor("!!document.querySelector('#bank-mine')"));
    assert.equal(await b.ev(`[...document.querySelectorAll('#bank-mine option')].some((o) => o.textContent === ${JSON.stringify(BANK)})`), false, 'the bank is gone from the choice');
  });

  test('no JavaScript error and no unexpected HTTP error during the whole journey', () => {
    assert.deepEqual(b.jsErrors, []);
    const unexpected = b.badResponses.filter((r) => !/^401 \/api\/auth\/me$/.test(r) && !/^404 \/api\/tools\/comparator\/(themes\/inexistant|segments\/non_precise)$/.test(r));
    assert.deepEqual(unexpected, []);
  });
});
