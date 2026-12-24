import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { PNG, fileForm } from '../helpers/fixtures.js';
import { SERVER_DIR } from '../helpers/env.js';
import { boot } from '../helpers/server.js';

// Every page of the site, in every language, at desktop and phone width, as an
// anonymous visitor, a learner and an administrator. Each visit must show a real
// page: no JavaScript error, no untranslated key, no horizontal overflow, no
// blank or broken screen, no unexpected HTTP error.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const NAMESPACES = new Set(Object.keys(fr));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

describe('site sweep', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let learner;
  let admin;
  let data;
  const problems = [];
  let visits = 0;

  before(async () => {
    t = await boot({ subscribers: true });
    await t.reset();
    admin = await t.admin();
    learner = await t.user({ name: 'Léa Apprenante' });
    site = await startSite(t.baseUrl);
    b = await Browser.launch();

    const f = await t.formation({ title: 'Formation balayage', courses: [{ title: 'Cours A' }, { title: 'Cours B', isRequired: false }] });
    const draftFormation = await t.formation({ title: 'Brouillon', status: 'draft' });
    const enrollment = await t.prisma.enrollment.create({ data: { userId: learner.id, formationId: f.id, status: 'completed', completedAt: new Date() } });
    await t.prisma.courseProgress.create({ data: { enrollmentId: enrollment.id, courseId: f.courses[0].id, formationId: f.id, status: 'completed', completedAt: new Date() } });
    const cert = await t.prisma.certification.create({ data: { certificateNumber: 'FINCLUDIA-SWEE-PPPP-TEST', enrollmentId: enrollment.id, holderName: 'Léa Apprenante', formationTitle: f.title, certificationTitle: 'Certificat balayage' } });
    const cat = await t.prisma.articleCategory.create({ data: { slug: 'fiscalite', name: 'Fiscalité' } });
    const article = await t.article({ title: 'Article balayage', tags: ['TVA'], category: cat, author: admin });
    await t.request('POST', `/admin/articles/${article.id}/cover`, { user: admin, form: fileForm(PNG) });
    const draftArticle = await t.article({ title: 'Brouillon article', status: 'draft' });
    await t.loadComparatorData();
    data = { f, draftFormation, cert, article, draftArticle };
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  const setSession = (user) =>
    user
      ? b.send('Network.setCookie', { name: 'session', value: t.signSession(user.id), url: site.url, httpOnly: true })
      : b.clearCookies();
  const setLanguage = async (lang) => {
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', '${lang}')`);
  };

  // What is on screen right now. Only these render-state checks may be retried once
  // (a loaded machine can be slower than the fixed wait after navigation); JavaScript
  // and HTTP errors are recorded as they happen and are never retried.
  async function renderProblems() {
    const found = [];
    const text = await b.text();
    const raw = text.split('\n').map((l) => l.trim()).filter((l) => /^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9_]+)+$/.test(l) && NAMESPACES.has(l.split('.')[0]) && !/\.(com|dz|org|net)$/.test(l)); // « fincludia.com » is the site's address, not a key
    if (raw.length) found.push(`untranslated key: ${raw.slice(0, 3).join(', ')}`);
    if ((await b.ev('document.documentElement.scrollWidth - window.innerWidth')) > 0) {
      // 2026-12-25: name the element that sticks out (the widest one past the window), so the fix is found at once.
      const culprit = await b.ev(`(() => { const w = window.innerWidth; let worst = null; for (const e of document.body.querySelectorAll('*')) { const r = e.getBoundingClientRect(); const out = Math.max(r.right - w, -r.left); if (r.width > 0 && out > 1 && (!worst || out > worst.out)) worst = { out, tag: e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/).join('.') : '') }; } return worst ? worst.tag + ' +' + Math.round(worst.out) + 'px' : ''; })()`);
      found.push(`horizontal overflow${culprit ? ` (${culprit})` : ''}`);
    }
    if (text.trim().length < 40) found.push(`almost empty page (${text.trim().length} characters)`);
    if (/unexpected application error|something went wrong/i.test(text)) found.push('error screen');
    return found;
  }

  async function audit(label, { expectHttp = [] } = {}) {
    visits += 1;
    const found = [];
    let render = await renderProblems();
    // Up to three more looks, 1.5 s apart: once in a whole sweep, a page of the
    // development server (Vite) took more than 1.8 s to appear. A page truly
    // empty or broken stays so.
    for (let retry = 0; render.length && retry < 3; retry += 1) {
      await sleep(1500);
      render = await renderProblems();
    }
    found.push(...render);
    if (b.jsErrors.length) found.push(`JavaScript error: ${b.jsErrors.slice(0, 2).join(' || ')}`);
    // Deux 401 anonymes sont attendus et ne disent rien sur la page visitée :
    //
    //   `/api/auth/me`   la vérification de session d'un visiteur anonyme.
    //   `/api/fin/notifications/non-lues`  la cloche de la barre supérieure.
    //
    // La cloche ne s'affiche que pour un compte connecté. Son 401 apparaît
    // quand une requête PARTIE alors qu'une session existait revient après que
    // le balayage a effacé le cookie — un effet du harnais, pas du produit, et
    // la même situation que celle qui vaut déjà son exception à `auth/me`.
    const anonymous = /^401 \/api\/(auth\/me|fin\/notifications\/non-lues)$/;
    const bad = b.badResponses.filter((r) => !anonymous.test(r) && !expectHttp.some((re) => re.test(r)));
    if (bad.length) found.push(`unexpected HTTP: ${bad.slice(0, 3).join(', ')}`);
    if (found.length) problems.push({ label, found });
    b.jsErrors.length = 0;
    b.badResponses.length = 0;
  }

  const runs = [['fr', 1280], ['en', 1280], ['ar', 1280], ['tzm', 1280], ['fr', 375], ['ar', 375]];

  for (const [lang, width] of runs) {
    test(`${lang} at ${width}px: every page, as visitor, learner and administrator`, async () => {
      // A fresh browser for each run: after three runs in a row (some 250
      // pages), headless Chrome froze in rendering, the sweep hanging for good.
      await b.close();
      b = await Browser.launch();
      await b.setViewport(width);
      await setLanguage(lang);

      const visitor = ['/', '/formations', '/outils', '/blog', `/blog/${data.article.slug}`, '/blog?category=fiscalite', '/blog?q=balayage', '/a-propos', '/services', '/faq', '/fonctionnalites', '/contact', '/mentions-legales', '/confidentialite', '/connexion', '/inscription', '/mot-de-passe-oublie', '/verification', `/verification/${data.cert.certificateNumber}`, '/outils/comparateur', '/outils/comparateur/comptes', '/outils/comparateur/epargne', '/outils/comparateur/devises', '/outils/comparateur/coffres-forts', '/outils/comparateur/segments/particulier', '/outils/comparateur/segments/entreprise', '/outils/simulateurs', '/outils/simulateurs/budget-mensuel', '/outils/simulateurs/objectif-avec-rendement', '/outils/simulateurs/budget-etudiant', '/outils/simulateurs/effort-dette', '/outils/simulateurs/mensualite-financement', '/outils/simulateurs/remboursement-anticipe', '/outils/simulateurs/strategies-dettes', '/outils/simulateurs/simulation-logement', '/outils/offres-emploi', '/outils/atelier'];
      await setSession(null);
      for (const route of visitor) {
        await b.goto(site.url + route);
        await sleep(300);
        await audit(`${lang}/${width} visitor ${route}`);
      }
      // pages that are "not found" ON PURPOSE (their 404 is part of the behaviour)
      for (const route of ['/page-inexistante', `/blog/${data.draftArticle.slug}`, '/blog/inexistant', '/verification/FINCLUDIA-AAAA-BBBB-CCCC', '/outils/comparateur/inexistant', '/outils/comparateur/segments/non_precise', '/outils/simulateurs/inexistant']) {
        await b.goto(site.url + route);
        await sleep(300);
        await audit(`${lang}/${width} visitor (not found) ${route}`, { expectHttp: [/^404 \/api\//] });
      }

      await setSession(learner);
      const account = ['/compte/profil', '/compte/tableau-de-bord', '/compte/formations', '/compte/certificats', '/compte/type', '/compte/premium', '/compte/fincludia', '/compte/categories', '/compte/premiers-pas', '/aujourdhui', '/mon-argent', '/budget', '/objectifs', '/reserve', '/dettes', '/calendrier', '/patrimoine', '/portefeuille', '/espaces', '/financement', '/entreprise', '/notifications', '/confiance', '/passeport', '/outils/postal', '/catalogue', `/catalogue/${data.f.slug}`, `/catalogue/${data.f.slug}/cours/${data.f.courses[0].id}`, `/catalogue/${data.f.slug}/certificat`];
      // Les écrans réservés aux 18 ans et plus. Ce compte d'apprenant n'a pas
      // de tranche d'âge — c'est à quoi ressemble un compte neuf — donc le
      // serveur les REFUSE, et la page affiche l'invitation à compléter son
      // profil. Ces 403 sont le comportement attendu, pas une anomalie : ce
      // qui est balayé ici, c'est justement que l'écran de refus s'affiche
      // correctement, dans toutes les langues et aux deux largeurs.
      const adultsOnly = {
        '/dettes': [/^403 \/api\/fin\/debts/],
        '/patrimoine': [/^403 \/api\/fin\/patrimoine/],
        '/financement': [/^403 \/api\/fin\/financement/],
        '/entreprise': [/^403 \/api\/fin\/entreprise/],
      };
      for (const route of account) {
        await b.goto(site.url + route);
        await sleep(400);
        // Any of these refusals, on any page: the answer to the request of an
        // adults-only page can arrive after the sweep has moved on to the next
        // one (/dettes → /calendrier, /patrimoine → /portefeuille), on a loaded
        // machine. They are the expected refusal of THIS account, wherever they land.
        await audit(`${lang}/${width} learner ${route}`, { expectHttp: Object.values(adultsOnly).flat() });
      }
      await b.goto(`${site.url}/catalogue/${data.draftFormation.slug}`);
      await sleep(300);
      await audit(`${lang}/${width} learner (draft formation: not found on purpose)`, { expectHttp: [/^404 \/api\//] });
      await b.goto(`${site.url}/admin/formations`);
      await sleep(300);
      await audit(`${lang}/${width} learner -> /admin (must be refused)`, { expectHttp: [/^403 \/api\/admin\//] });
      assert.doesNotMatch(await b.text(), /Formation balayage/, 'a learner must not see the administration');

      await setSession(admin);
      for (const route of ['/admin/formations', `/admin/formations/${data.f.id}`, '/admin/articles', `/admin/articles/${data.article.id}`, '/admin/media', '/admin/certificates', '/admin/comparateur', '/admin/users', '/admin/settings']) {
        await b.goto(site.url + route);
        await sleep(500);
        await audit(`${lang}/${width} admin ${route}`);
        const steps = await b.ev("document.querySelectorAll('[role=tab]').length");
        for (let i = 0; i < steps; i += 1) {
          await b.ev(`document.querySelectorAll('[role=tab]')[${i}].click()`);
          await sleep(350);
          await audit(`${lang}/${width} admin ${route} step ${i + 1}/${steps}`);
        }
      }
    });
  }

  test('the whole sweep found no problem', () => {
    assert.ok(visits >= 280, `only ${visits} visits`); // 6 runs x 48 pages
    assert.deepEqual(problems, [], problems.map((p) => `${p.label}: ${p.found.join('; ')}`).join('\n'));
  });
});
