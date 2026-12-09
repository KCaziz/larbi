import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { SERVER_DIR } from '../helpers/env.js';
import { boot } from '../helpers/server.js';

// Remarks of 2026-12-08 (R40): the public bar of an administrator, the income
// card of the home page, the Académie (languages, tracks side by side), the
// screen search of every window, and the cash « Écarts » shown only when there
// is one.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const J = JSON.stringify;

describe('R40 remarks', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let admin;
  let member;

  const signIn = async (user, lang = 'fr') => {
    await b.clearCookies();
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.clear(); localStorage.setItem('lang', ${J(lang)})`);
    if (user) await b.send('Network.setCookie', { name: 'session', value: t.signSession(user.id), url: site.url, httpOnly: true });
  };
  const call = (method, p, body) =>
    b.ev(`fetch('/api${p}', { method: ${J(method)}, credentials: 'include', headers: { 'Content-Type': 'application/json' }${body ? `, body: ${J(J(body))}` : ''} }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))`);
  const page = async (p, wait = 1500) => {
    await b.goto(site.url + p);
    await sleep(wait);
  };
  const search = async (text) => {
    await b.ev(`(() => {
      const el = document.querySelector('#screen-search-input, #global-search-input');
      el.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${J(text)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(400);
    const found = await b.ev("[...document.querySelectorAll('.global-search-panel .global-search-item')].map((a) => a.textContent.trim())");
    return found;
  };

  before(async () => {
    t = await boot();
    await t.reset();
    admin = await t.admin({ name: 'Camille Admin' });
    member = await t.adult({ name: 'Yanis Atelier', email: 'yanis.r40@example.com', finOnboardedAt: new Date() });
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1366, height: 900 });
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('public site: an administrator finds the public links behind « Plus »; a member keeps the full bar', async () => {
    await signIn(admin);
    await page('/', 2000);
    assert.ok(await b.waitFor("!!document.querySelector('.nav-explore-toggle')"), 'the « Plus » button for an administrator');
    assert.equal(await b.ev("!!document.querySelector('.site-header .main-nav:not(.nav-explore-list)')"), false, 'the links are not in the bar');
    await b.ev("document.querySelector('.nav-explore-toggle').click()");
    assert.ok(await b.waitFor("document.querySelectorAll('.nav-explore-panel a').length >= 4"), 'they open under « Plus »');
    await b.shot('r40-admin-public-bar');

    await signIn(member);
    await page('/', 2000);
    assert.ok(await b.waitFor("!!document.querySelector('.site-header .main-nav')"), 'a member: the links in the bar');
    assert.equal(await b.ev("!!document.querySelector('.nav-explore-toggle')"), false, 'no « Plus » for a member');
  });

  test('home page: the income card says the initial income and the balance carried over in short lines', async () => {
    await signIn(member);
    const created = await call('POST', '/fin/comptes', { label: 'Compte courant', type: 'AC-02', currency: 'DZD', openingBalance: 20000000 });
    assert.equal(created.status, 201, J(created.body));
    await page('/app', 3000);
    assert.ok(await b.waitText('Dont revenu initial', 20_000), 'the initial income, in a short line');
    const hint = await b.ev("[...document.querySelectorAll('.fin-hint')].find((p) => p.textContent.startsWith('Dont revenu initial'))?.title ?? ''");
    assert.equal(hint, fr.appHome.initialIncomeTitle, 'the explanation stays, on hover');
    assert.doesNotMatch(await b.text(), /le solde de départ des comptes ouverts ce mois-ci\.\s*$/m, 'the long sentence is no longer printed in the card');
    await b.shot('r40-income-card');
  });

  test('Académie: the language switcher stays on /academie, and each track is one horizontal card, one under another', async () => {
    // The referential's thematic formations (2026-12-09): a parcours lists them as its steps.
    for (const [slug, title] of [
      ['academy-finance-dentreprise-pme-pmi', 'FINCLUDIA Academy — Finance d’entreprise, PME & PMI'],
      ['academy-conomie', 'FINCLUDIA Academy — Économie'],
      ['academy-banque-inclusion', 'FINCLUDIA Academy — Banque & inclusion'],
      ['academy-fondamentaux-budget-rsilience', 'FINCLUDIA Academy — Fondamentaux, budget & résilience'],
    ]) {
      if (!(await t.prisma.formation.findUnique({ where: { slug } }))) await t.prisma.formation.create({ data: { slug, title, description: '', status: 'published', publishedAt: new Date() } });
    }
    await signIn(member);
    await page('/academie', 2500);
    assert.ok(await b.waitFor("document.querySelectorAll('.academy-grid').length > 0", 'the tracks', 15_000));
    assert.ok(await b.waitText('Niveau conseillé : N3-N5'), 'the level of the PME parcours');
    assert.ok(await b.waitText('Certification : Pilotage financier PME'), 'its certification, as the referential names it');
    assert.ok(await b.waitText('Finance d’entreprise, PME & PMI'), 'its steps, by theme');
    const layout = await b.ev(`(() => {
      const grid = [...document.querySelectorAll('.academy-grid')].find((g) => g.children.length >= 2);
      if (!grid) return null;
      const [a, c] = grid.children;
      const ra = a.getBoundingClientRect();
      const rc = c.getBoundingClientRect();
      const main = a.querySelector('.academy-card-main').getBoundingClientRect();
      const action = a.querySelector('.academy-card-action').getBoundingClientRect();
      return {
        stacked: rc.top >= ra.bottom - 1,
        fullWidth: Math.abs(ra.width - grid.getBoundingClientRect().width) < 2,
        wide: ra.width > ra.height,
        actionBeside: action.left > main.right,
        gridScrolls: grid.scrollWidth > grid.clientWidth + 1,
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    })()`);
    assert.ok(layout, 'a group with two tracks or more');
    assert.ok(layout.stacked, `the second track under the first: ${J(layout)}`);
    assert.ok(layout.fullWidth && layout.wide, `a card the width of the page, wider than tall: ${J(layout)}`);
    assert.ok(layout.actionBeside, 'the button on the same line as the description');
    assert.equal(layout.gridScrolls, false, 'no sideways scroller');
    assert.ok(layout.pageOverflow <= 0, 'nothing wider than the page');
    await b.shot('r40-academy-row');

    // The switcher of the bar: Arabic, then English — the address stays /academie.
    for (const [lang, label] of [['ar', 'العربية'], ['en', 'English']]) {
      const switched = await b.ev(`(() => {
        const select = document.querySelector('select.language-switcher, .language-switcher select, select[aria-label]');
        if (select && [...select.options].some((o) => o.value === ${J(lang)})) {
          Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, ${J(lang)});
          select.dispatchEvent(new Event('change', { bubbles: true }));
          return 'select';
        }
        const button = [...document.querySelectorAll('button, a')].find((e) => e.textContent.trim() === ${J(label)});
        if (button) { button.click(); return 'button'; }
        return null;
      })()`);
      if (!switched) {
        // The language menu may need opening first.
        await b.ev("document.querySelector('.language-switcher button, [aria-haspopup]')?.click()");
        await sleep(300);
        await b.clickWhere(`e => e.textContent.trim() === ${J(label)}`);
      }
      await sleep(1500);
      assert.equal(await b.ev('location.pathname'), '/academie', `${lang}: still /academie (it went to /${lang}/academie, a 404)`);
      assert.ok(await b.waitFor("document.querySelectorAll('.academy-grid, .academy-page').length > 0"), `${lang}: the page shows`);
    }
    const prefixed = await b.ev("fetch('/ar/academie').then((r) => r.status)");
    assert.notEqual(prefixed, 500);
  });

  test('screen search: a professional space finds its screens, forgiving accents, word order and a typo', async () => {
    await signIn(member);
    const business = await call('POST', '/fin/entreprise', { name: 'Atelier R40', currency: 'DZD', publicKey: 'PUB-06', wilaya: 'Oran' });
    assert.equal(business.status, 201, J(business.body));
    await page('/pro', 3000);
    assert.ok(await b.waitFor("!!document.querySelector('#screen-search-input')"), 'the search field in the professional space');
    const sales = await search('facture vente');
    assert.ok(sales.length > 0 && /vente/i.test(sales[0]), `« facture vente » → ${J(sales)}`);
    assert.ok((await search('tresorerie')).length > 0, '« tresorerie » without its accent finds something');
    const stock = await search('stok');
    assert.ok(stock.some((s) => /stock/i.test(s)), `« stok » (a typo) → ${J(stock)}`);
    await b.shot('r40-pro-search');
    // Keyboard: ↓ then Enter opens the screen.
    await b.ev("document.querySelector('#screen-search-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))");
    assert.ok(await b.ev("document.activeElement?.classList.contains('global-search-item')"), '↓ goes to the first result');
    await b.ev('document.activeElement.click()');
    assert.ok(await b.waitFor("location.pathname.startsWith('/pro/')"), 'the screen opens');

    // The cash « Écarts »: nothing to show, so no heading at all.
    await page('/pro', 3000);
    assert.equal(await b.ev(`document.body.textContent.includes(${J(fr.cash.noGap)})`), false, 'no « Aucun écart » line');
  });

  test('screen search: the Académie and the administration have theirs', async () => {
    await signIn(member);
    await page('/academie', 2500);
    const academy = await search('certificat');
    assert.ok(academy.some((s) => /certificat/i.test(s)), `Académie → ${J(academy)}`);

    await signIn(admin);
    await page('/admin', 2500);
    const adminHits = await search('cours devise');
    assert.ok(adminHits.some((s) => /devise/i.test(s)), `administration « cours devise » → ${J(adminHits)}`);
    const users = await search('utilisateur');
    assert.ok(users.length > 0, `« utilisateur » → ${J(users)}`);
    await b.shot('r40-admin-search');
  });

  test('budget application: the search finds a screen by a word of its keywords, without accents', async () => {
    await signIn(member);
    await page('/app', 2500);
    const hits = await search('echeance');
    assert.ok(hits.some((s) => /calendrier/i.test(s)), `« echeance » → ${J(hits)}`);
  });

  test('a new screen opens at its top, not at the scroll of the previous one', async () => {
    await signIn(null);
    await page('/a-propos', 1500);
    await b.ev('window.scrollTo(0, document.documentElement.scrollHeight)');
    await sleep(300);
    assert.ok((await b.ev('window.scrollY')) > 200, 'scrolled to the bottom first');
    // A link of the page (the footer), as a visitor would click it.
    const clicked = await b.ev(`(() => {
      const link = [...document.querySelectorAll('footer a[href^="/"]')].find((a) => a.getAttribute('href') !== location.pathname && !a.getAttribute('href').includes('#'));
      if (!link) return null;
      link.click();
      return link.getAttribute('href');
    })()`);
    assert.ok(clicked, 'a link in the footer');
    assert.ok(await b.waitFor(`location.pathname === ${J(clicked)}`), 'the next screen');
    await sleep(800);
    assert.equal(await b.ev('window.scrollY'), 0, `${clicked} opens at its top`);
  });

  test('no JavaScript error', () => {
    assert.deepEqual(b.jsErrors, []);
  });
});
