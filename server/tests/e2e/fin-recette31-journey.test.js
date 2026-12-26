import '../helpers/setup-env.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';

// SUIVI_RECETTE R31 (2026-12-03): the client's six captures, replayed on his
// own figures through the screens — budget of the month, movements, Synthèse,
// emergency fund vs safety reserve, health index, Accueil.

describe('R31, the client’s captures replayed', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let user;
  const ids = {};

  const as = async (method, path, json) => {
    const res = await t.request(method, `/fin${path}`, { user, ...(json === undefined ? {} : { json }) });
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
    return res.body;
  };
  const now = new Date();
  const monthStart = (offset) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
  const day = (offset, date) => new Date(Date.UTC(monthStart(offset).getUTCFullYear(), monthStart(offset).getUTCMonth(), date, 10)).toISOString();
  const cat = async (key) => (await t.prisma.finCategory.findFirst({ where: { key, userId: null }, select: { id: true } })).id;

  before(async () => {
    t = await boot({ subscribers: true });
    await t.reset();
    user = await t.adult({ name: 'Larbi Recette', finPublic: 'SAL', finCurrency: 'DZD', finOnboardedAt: new Date() });
    const food = await cat('variable.alimentation_boissons');
    const courant = (await as('POST', '/comptes', { label: 'Compte courant', type: 'AC-02', currency: 'DZD', openingBalance: 6_000_000, openingDate: day(-1, 11) })).account;
    const fonds = (await as('POST', '/comptes', { label: "Fonds d'urgence", type: 'AC-04', currency: 'DZD', openingBalance: 0, openingDate: day(-1, 11) })).account;
    const longTerm = (await as('POST', '/comptes', { label: 'Épargne long terme', type: 'AC-04', currency: 'DZD', openingBalance: 0, openingDate: day(-1, 11) })).account;
    const salary = (await as('POST', '/recurrences', { label: 'Salaire', kind: 'income', value: 6_000_000, currency: 'DZD', frequency: 'mensuel', nextDate: day(-1, 27), accountId: courant.id, categoryId: await cat('income.salaire_net'), weekendRule: 'none' })).recurrence;
    await as('POST', '/calendrier/occurrences', { recurrenceId: salary.id, dueDate: day(-1, 27), action: 'confirm' });
    await as('POST', '/transactions', { kind: 'expense', value: 1_915_000, currency: 'DZD', occurredAt: day(-1, 15), accountId: courant.id, categoryId: food, note: 'Courses' });
    await as('POST', '/transferts', { fromAccountId: courant.id, toAccountId: longTerm.id, value: 1_250_000, occurredAt: day(-1, 28) });
    await as('POST', '/transferts', { fromAccountId: courant.id, toAccountId: fonds.id, value: 800_000, occurredAt: new Date(Math.max(monthStart(0).getTime() + 3_600_000, Date.now() - 3_600_000)).toISOString() });
    await as('POST', '/goals', { templateKey: 'emergency', label: "Fonds d'urgence", target: 26_700_000, currency: 'DZD' });
    const budget = async (label, value) => {
      const row = (await as('POST', '/budgets', { label, periodStart: monthStart(0).toISOString().slice(0, 10), periodEnd: new Date(monthStart(1).getTime() - 86_400_000).toISOString().slice(0, 10), currency: 'DZD', countBalance: true, accountId: courant.id })).budget;
      await as('POST', `/budgets/${row.id}/enveloppes`, { categoryId: food, kind: 'variable', value });
      return row;
    };
    ids.courses = (await budget('Courses', 4_635_000)).id;
    await budget('Épargne', 1_200_000);
    ids.courant = courant.id;

    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1100, height: 1100 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev("localStorage.setItem('lang', 'fr')");
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(user.id), url: site.url, httpOnly: true });
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('1 — the budget of the month shows the salary that funds it, and how the reste à affecter is made', async () => {
    await b.goto(`${site.url}/app/budgets/${ids.courses}`);
    assert.ok(await b.waitText('Il finance cette période', 20_000), 'the salary of the 27th, as this budget’s income');
    assert.ok(await b.waitText('des autres budgets'), 'the subtraction of the reste à affecter');
    await b.shot('recette31-budget');
  });

  test('2 — from « mouvement sans catégorie », the filter is said and undone in one click', async () => {
    await b.goto(`${site.url}/app/mouvements?sansCategorie=1`);
    assert.ok(await b.waitText('Filtre actif', 20_000));
    await b.shot('recette31-movements-filter');
    await b.ev("[...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'Tout afficher')?.click()");
    assert.ok(await b.waitText('Courses', 20_000), 'the movements come back');
    await b.shot('recette31-movements');
  });

  test('3 — the Synthèse explains the net flow of each month', async () => {
    await b.goto(`${site.url}/app/synthese`);
    assert.ok(await b.waitText('D’où vient le flux net de chaque mois', 20_000));
    assert.ok(await b.waitText('de revenu initial'));
    await b.ev("document.querySelector('.synthesis-flux-explain').scrollIntoView({ block: 'center' })");
    await b.shot('recette31-synthese');
  });

  test('4 — the safety reserve and the emergency fund are two pages', async () => {
    // R32: the safety reserve is a goal counted in months of salary — the page offers to set it up.
    await b.goto(`${site.url}/app/reserve`);
    assert.ok(await b.waitText('Mettre en place votre réserve', 20_000));
    await b.shot('recette31-reserve');
    await b.goto(`${site.url}/app/objectifs/fonds-urgence`);
    assert.ok(await b.waitText('Rattacher ce compte au fonds', 20_000));
    await b.shot('recette31-fund');
  });

  test('5 — the health index shows each ratio and the grid it is read on', async () => {
    await b.goto(`${site.url}/app/sante`);
    assert.ok(await b.waitText('Part des revenus qui reste après les dépenses', 20_000));
    assert.ok(await b.waitText('Part des revenus prise par les mensualités'));
    await b.ev("document.querySelector('.fin-health-dimensions').scrollIntoView({ block: 'start' })");
    await b.shot('recette31-health');
  });

  test('6 — the Accueil shows the salary in the income of the month', async () => {
    await b.goto(`${site.url}/app`);
    assert.ok(await b.waitText('pour financer cette période', 20_000));
    await b.shot('recette31-home');
  });
});
