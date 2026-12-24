import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// R60-68 (24/12, the client: « aucun espace ne doit communiquer avec un autre, il faut vraiment isoler »): every
// space (budget, pro, international, projects, firm) is crawled through its own links; on each page, no link — in the
// menu, the page or the top bar — may lead to ANOTHER space. Only the space switcher of the top bar, which the person
// opens on purpose, changes space. The pages every space shares (learning, notifications, settings, references)
// belong to none.
const SPACE_OF = `(href) => {
  let p;
  try { p = new URL(href, location.origin); } catch { return 'x'; }
  if (p.origin !== location.origin) return null;
  const s = p.pathname.replace(/^\\/(fr|en|ar|tzm)(?=\\/)/, '');
  if (/^\\/pro(\\/|$)/.test(s)) return 'professionnel';
  if (/^\\/international(\\/|$)/.test(s)) return 'international';
  if (/^\\/(diaspora|micro-importation|commerce-international)(\\/|$)/.test(s)) return 'international';
  if (/^\\/projets(\\/|$)/.test(s)) return 'projets';
  if (/^\\/cabinet(\\/|$)/.test(s)) return 'cabinet';
  if (/^\\/app\\/(formation|apprendre)(\\/|$)/.test(s) || /^\\/app\\/(progression|certificats|notifications|mes-cohortes|partenaire)\\/?$/.test(s) || /^\\/app\\/parametres(\\/(profil|fincludia|confiance|formations|paiements|premium))?\\/?$/.test(s) || /^\\/app\\/outils\\/(ifu|cnas|casnos|activites|formes|publics|international|pays|scf|scf-officiel|schemas-comptables)\\/?$/.test(s)) return null;
  if (/^\\/app\\/entreprise(\\/|$)/.test(s)) return 'professionnel';
  if (/^\\/(app|partage)(\\/|$)/.test(s)) return 'particulier';
  return null;
}`;

describe('the spaces are closed to one another', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  let manager;
  const crossings = [];
  let pages = 0;

  before(async () => {
    t = await boot();
    await t.reset();
    owner = await t.adult({ name: 'Amel Haddad', finCurrency: 'DZD', finOnboardedAt: new Date() });
    await t.prisma.user.update({ where: { id: owner.id }, data: { spaces: ['particulier', 'professionnel', 'international'], solutions: ['PUB-08', 'PUB-09', 'PUB-10'] } });
    const pro = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Amel', currency: 'DZD', publicKey: 'PUB-06' } })).body.entreprise.id;
    const intl = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Diaspora Amel', currency: 'DZD', publicKey: 'PUB-10' } })).body.entreprise.id;
    // A project in each business organisation, so its file (and its links) shows in the Projects tab and the project space.
    for (const org of [pro, intl]) {
      const made = await t.request('POST', '/fin/entreprise/projets', { user: owner, headers: { 'X-Organisation': org }, json: { name: 'Maison', nature: 'construction', budget: 400_000_000, currency: 'DZD' } });
      assert.ok([200, 201].includes(made.status), JSON.stringify(made.body).slice(0, 200));
    }
    const admin = await t.admin();
    const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Cabinet Haddad', kind: 'accounting' } })).body.espace;
    manager = await t.adult({ name: 'Samir Haddad' });
    await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: manager.email, role: 'manager' } });
    await t.prisma.user.update({ where: { id: manager.id }, data: { spaces: ['particulier', 'cabinet'] } });
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1280, height: 1000 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.clear(); localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(pro)}); localStorage.setItem('fincludia.organisation.international', ${JSON.stringify(intl)}); localStorage.setItem('fincludia.organisation.projets', ${JSON.stringify(pro)}); true`);
  });
  after(async () => {
    writeFileSync(path.join(SERVER_DIR, 'tests/e2e/screenshots/space-isolation.json'), JSON.stringify({ pages, crossings }, null, 2));
    await b?.close();
    site?.stop();
    await t?.close();
  });

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function crawl(user, home, space, limit = 70) {
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(user.id), url: site.url, httpOnly: true });
    const seen = new Set();
    const queue = [home];
    while (queue.length && seen.size < limit) {
      const at = queue.shift();
      const key = at.split('#')[0];
      if (seen.has(key)) continue;
      seen.add(key);
      pages += 1;
      await b.goto(`${site.url}${at}`);
      await sleep(700);
      await b.waitFor("!/Chargement/.test(document.body.innerText)", 'loaded', 8000);
      const here = await b.ev('location.pathname + location.search');
      // A page outside this space (a redirection, the public site) is not this space's: its links are not counted.
      if ((await b.ev(`(${SPACE_OF})(location.href)`)) !== space) continue;
      const found = JSON.parse(await b.ev(`(() => { const spaceOf = ${SPACE_OF};
        const links = [...document.querySelectorAll('a[href]')].filter(a => !a.closest('.app-space-switch'));
        return JSON.stringify(links.map(a => ({ href: a.getAttribute('href'), space: spaceOf(a.href), text: a.textContent.trim().replace(/\\s+/g, ' ').slice(0, 60), zone: a.closest('main') ? 'page' : a.closest('aside, .app-sidebar') ? 'menu' : a.closest('header, .app-topbar') ? 'barre du haut' : 'autre' })));
      })()`));
      for (const l of found) {
        if (l.space && l.space !== space) crossings.push({ espace: space, page: here, lien: l.href, vers: l.space, texte: l.text, zone: l.zone });
        else if (l.space === space && !/^https?:/.test(l.href)) {
          const next = l.href.split('#')[0];
          if (!seen.has(next) && !queue.includes(next) && !/\/(nouveau|print|imprimer)(\/|$)/.test(next)) queue.push(next);
        }
      }
    }
  }

  test('budget space (particulier)', { timeout: 20 * 60_000 }, () => crawl(owner, '/app', 'particulier'));
  test('pro space', { timeout: 20 * 60_000 }, () => crawl(owner, '/pro', 'professionnel'));
  test('international space', { timeout: 20 * 60_000 }, () => crawl(owner, '/international?public=PUB-10', 'international'));
  test('project space', { timeout: 20 * 60_000 }, () => crawl(owner, '/projets', 'projets'));
  test('firm space', { timeout: 20 * 60_000 }, () => crawl(manager, '/cabinet', 'cabinet'));

  test('no link leads from one space to another', () => {
    assert.ok(pages > 10, `only ${pages} pages crawled`);
    const unique = [...new Map(crossings.map((c) => [`${c.espace}|${c.lien}`, c])).values()];
    assert.equal(unique.length, 0, `\n${unique.map((c) => `- ${c.espace} › ${c.page} [${c.zone}] « ${c.texte} » → ${c.lien} (${c.vers})`).join('\n')}`);
  });
});
