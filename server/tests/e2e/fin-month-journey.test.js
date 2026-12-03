import '../helpers/setup-env.js';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';

// Audit visuel (2026-12-03) : « un mois de vie » d'un utilisateur, puis TOUS
// les écrans de la gestion budgétaire, sur ordinateur et sur téléphone. Chaque
// page est photographiée en entier (dossier screenshots/mois) et contrôlée :
// aucune clé de traduction brute, aucun « undefined », « NaN » ou « {{ »,
// aucun écran d'erreur, aucun défilement horizontal sur téléphone. Toutes les
// anomalies sont rassemblées avant d'échouer.

const SHOTS = path.resolve('tests/e2e/screenshots/mois');
const PAGES = [
  ['accueil', '/app'],
  ['aujourdhui', '/app/aujourdhui'],
  ['comptes', '/app/comptes'],
  ['compte', '/app/comptes/:courant'],
  ['mouvements', '/app/mouvements'],
  ['budgets', '/app/budgets'],
  ['budget', '/app/budgets/:budget'],
  ['revenus', '/app/budgets/revenus'],
  ['calendrier', '/app/calendrier'],
  ['reguliers', '/app/calendrier/regulier'],
  ['synthese', '/app/synthese'],
  ['sante', '/app/sante'],
  ['objectifs', '/app/objectifs'],
  ['fonds-urgence', '/app/objectifs/fonds-urgence'],
  ['reserve', '/app/reserve'],
  ['dettes', '/app/dettes'],
  ['patrimoine', '/app/patrimoine'],
  ['pointage', '/app/mouvements/pointage'],
];
const RAW_KEY = /\b(?:appHome|appNav|budget|movements|synthesis|reserve|safetyReserve|health|accounts|fincludia|myMoney|goals|debts|wealth|calendar|today|firstSteps|state|common)\.[a-z][A-Za-z]+(?:\.[A-Za-z]+)*\b/;

describe('Un mois de vie, tous les écrans', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let user;
  const ids = {};
  const problems = [];

  const as = async (method, p, json) => {
    const res = await t.request(method, `/fin${p}`, { user, ...(json === undefined ? {} : { json }) });
    assert.ok(res.status < 400, `${method} ${p} → ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
    return res.body;
  };
  const now = new Date();
  const monthStart = (offset) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
  const day = (offset, date) => {
    const at = new Date(Date.UTC(monthStart(offset).getUTCFullYear(), monthStart(offset).getUTCMonth(), date, 10));
    return (at > now ? new Date(Math.max(monthStart(offset).getTime() + 3_600_000, now.getTime() - 3_600_000)) : at).toISOString();
  };
  const cat = async (key) => (await t.prisma.finCategory.findFirst({ where: { key, userId: null }, select: { id: true } })).id;

  before(async () => {
    t = await boot({ subscribers: true });
    await t.reset();
    user = await t.adult({ name: 'Samir Mois', finPublic: 'SAL', finCurrency: 'DZD', finOnboardedAt: new Date() });
    const courant = (await as('POST', '/comptes', { label: 'Compte courant', type: 'AC-02', currency: 'DZD', openingBalance: 6_000_000, openingDate: day(-2, 11) })).account;
    const cash = (await as('POST', '/comptes', { label: 'Espèces', type: 'AC-01', currency: 'DZD', openingBalance: 1_380_000, openingDate: day(-2, 11) })).account;
    const livret = (await as('POST', '/comptes', { label: 'Livret', type: 'AC-04', currency: 'DZD', openingBalance: 450_000, openingDate: day(-2, 11) })).account;
    ids.courant = courant.id;
    // A salary on the 27th that funds the next month, two months received.
    const salary = (await as('POST', '/recurrences', { label: 'Salaire', kind: 'income', value: 6_000_000, currency: 'DZD', frequency: 'mensuel', nextDate: day(-2, 27), accountId: courant.id, categoryId: await cat('income.salaire_net'), weekendRule: 'none' })).recurrence;
    for (const back of [2, 1]) await as('POST', '/calendrier/occurrences', { recurrenceId: salary.id, dueDate: day(-back, 27), action: 'confirm' });
    // A rent on the 5th.
    await as('POST', '/recurrences', { label: 'Loyer', kind: 'expense', value: 2_500_000, currency: 'DZD', frequency: 'mensuel', nextDate: day(1, 5), accountId: courant.id, categoryId: await cat('fixed.loyer'), weekendRule: 'none' });
    // Last month and this month: food, transport, rent, cash, savings.
    const spend = (accountId, value, at, key) => as('POST', '/transactions', { kind: 'expense', value, currency: 'DZD', occurredAt: at, accountId, categoryId: key });
    const food = await cat('variable.alimentation_boissons');
    const rent = await cat('fixed.loyer');
    await spend(courant.id, 2_500_000, day(-1, 5), rent);
    await spend(courant.id, 1_200_000, day(-1, 12), food);
    await spend(cash.id, 315_000, day(-1, 18), food);
    await as('POST', '/transferts', { fromAccountId: courant.id, toAccountId: livret.id, value: 1_000_000, occurredAt: day(-1, 28) });
    await spend(courant.id, 850_000, day(0, 2), food);
    await spend(cash.id, 120_000, day(0, 2), await cat('variable.transport_public'));
    // A budget of the month, one envelope overspent.
    ids.budget = (
      await as('POST', '/budgets', {
        label: 'Décembre',
        periodStart: monthStart(0).toISOString().slice(0, 10),
        periodEnd: new Date(monthStart(1).getTime() - 86_400_000).toISOString().slice(0, 10),
        currency: 'DZD',
        accountId: courant.id,
        countBalance: true,
        envelopes: [
          { categoryId: food, kind: 'variable', value: 500_000 },
          { categoryId: rent, kind: 'fixed', value: 2_500_000 },
        ],
      })
    ).budget.id;
    // Goals, the emergency fund on the savings account, a debt.
    await as('POST', '/goals', { templateKey: 'emergency', label: "Fonds d'urgence", target: 15_000_000, currency: 'DZD', accountId: livret.id, monthlyContribution: 500_000 });
    await as('POST', '/goals', { label: 'Ordinateur', templateKey: null, target: 12_000_000, currency: 'DZD', monthlyContribution: 1_000_000 }).catch(() => null);
    await as('POST', '/debts', { label: 'Prêt voiture', lender: 'Banque', assetFinanced: 'Voiture', outstandingPrincipal: 40_000_000, monthlyInstalment: 1_500_000, currency: 'DZD' });

    mkdirSync(SHOTS, { recursive: true });
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1280, height: 900 });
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

  // The whole page, not only what fits on the screen.
  async function fullShot(name) {
    const { contentSize } = await b.send('Page.getLayoutMetrics');
    const { data } = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: contentSize.width, height: Math.min(contentSize.height, 9000), scale: 1 } });
    writeFileSync(path.join(SHOTS, `${name}.png`), Buffer.from(data, 'base64'));
  }

  // Words of the French interface that must not be left on a page in another
  // language (the person's own labels — accounts, categories — are not checked).
  // The official categories too (translated since 2026-12-03); « Loyer » is also a
  // recurrence the person named, so it is not in the list.
  const FRENCH_UI = ['non calculé', 'Pour l’obtenir', 'Voir les', 'Ajouter', 'Revenus', 'Dépenses', 'Reste à affecter', 'Mois de réserve', 'Courses alimentaires', 'Transport public', 'Logement', 'Dépenses fixes', 'Pression de dette', 'Qualité des données', 'Respect des budgets'];

  async function visit(device, lang = 'fr') {
    for (const [name, route] of PAGES) {
      const url = route.replace(':courant', ids.courant).replace(':budget', ids.budget);
      await b.goto(`${site.url}${url}`);
      await b.waitFor("!document.querySelector('.loading-state') && document.body.innerText.length > 300", `${name} chargé`, 20_000);
      await new Promise((resolve) => setTimeout(resolve, 600));
      const text = await b.text();
      const where = `${device}${lang === 'fr' ? '' : '-' + lang} ${name} (${url})`;
      if (await b.ev("!!document.querySelector('.status-hero[role=alert]')")) problems.push(`${where} : écran d'erreur`);
      for (const bad of ['undefined', 'NaN', '{{', '}}', 'null DZD', '[object Object]']) if (text.includes(bad)) problems.push(`${where} : « ${bad} » affiché — ${text.slice(Math.max(0, text.indexOf(bad) - 60), text.indexOf(bad) + 40).replace(/\s+/g, ' ')}`);
      // A score read backwards in a right-to-left page (« 100 / 69 »).
      if (lang === 'ar' && /(?<![\d.,])100 \/ (?!100(?![\d.,]))\d/.test(text.replace(/[⁦-⁩]/g, ''))) problems.push(`${where} : note inversée « 100 / x »`);
      // Arabic: every Latin word left on the page, but the names the person typed and the codes.
      if (lang === 'ar') {
        const typed = new Set(['Compte', 'courant', 'Espèces', 'Livret', 'Salaire', 'Loyer', 'Décembre', 'Fonds', 'urgence', "d'urgence", 'Ordinateur', 'Prêt', 'voiture', 'Banque', 'Voiture', 'Samir', 'Mois', 'FINCLUDIA', 'Fincludia', 'DZD', 'PDF', 'CSV', 'XLSX', 'Rec']);
        const latin = [...new Set((text.match(/[A-Za-zÀ-ÿ’']{4,}/g) ?? []).filter((word) => !typed.has(word)))];
        if (latin.length > 0) problems.push(`${where} [ar] : mots en lettres latines ${latin.slice(0, 15).join(', ')}`);
      }
      const key = text.match(RAW_KEY);
      if (key) problems.push(`${where} : clé brute « ${key[0]} »`);
      if (lang !== 'fr') for (const word of FRENCH_UI) if (text.includes(word)) problems.push(`${where} [${lang}] : texte resté en français « ${word} » — ${text.slice(Math.max(0, text.indexOf(word) - 50), text.indexOf(word) + 50).replace(/\s+/g, ' ')}`);
      if (device === 'mobile') {
        // The page's real width, and the widest element not clipped or scrolled by a container of its own.
        const { contentSize } = await b.send('Page.getLayoutMetrics');
        if (contentSize.width > 391) problems.push(`${where} : la page fait ${Math.round(contentSize.width)}px de large (écran 390)`);
        const wide = await b.ev(`(() => {
          const w = window.innerWidth;
          const contained = (e) => { for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o !== 'visible' && p.getBoundingClientRect().right <= w + 1) return true; } return false; };
          let worst = null;
          for (const e of document.body.querySelectorAll('*')) {
            const r = e.getBoundingClientRect();
            if (!r.width || r.right <= w + 1 || getComputedStyle(e).position === 'fixed' || e.closest('svg') || contained(e)) continue;
            if (!worst || r.right > worst.right) worst = { right: Math.round(r.right), tag: e.tagName.toLowerCase() + '.' + String(e.className || '').trim().split(' ').join('.'), text: (e.innerText || '').slice(0, 40) };
          }
          return worst;
        })()`);
        if (wide) problems.push(`${where} : dépasse l'écran (${wide.right}px) — ${wide.tag} « ${wide.text.replace(/\s+/g, ' ')} »`);
      }
      await fullShot(`${device}${lang === 'fr' ? '' : '-' + lang}-${name}`);
    }
  }

  test('ordinateur', async () => {
    await visit('pc');
  });

  test('téléphone', async () => {
    await b.setViewport(390, 844);
    await visit('mobile');
  });

  // Audit, second series: the same month in Arabic (right to left) on a phone,
  // and in English on a computer.
  test('téléphone en arabe', async () => {
    await b.ev("localStorage.setItem('lang', 'ar')");
    await visit('mobile', 'ar');
  });

  test('ordinateur en anglais', async () => {
    await b.setViewport(1280, 900);
    await b.ev("localStorage.setItem('lang', 'en')");
    await visit('pc', 'en');
    await b.ev("localStorage.setItem('lang', 'fr')");
  });

  test('aucune anomalie', () => {
    assert.deepEqual(problems, [], `\n${problems.join('\n')}`);
  });
});
