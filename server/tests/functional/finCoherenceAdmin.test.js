import '../helpers/setup-env.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { PNG, fileForm } from '../helpers/fixtures.js';
import { boot } from '../helpers/server.js';

// R36 (2026-12-06), the client: « fais des tests de cohérence comme pour mes tests de jeudi, sauf que
// c'est pour l'admin ». Thursday's tests: a figure changed on one screen must follow on every other
// screen. Here: each thing an administrator changes must show — the same, at once — everywhere it
// appears (the public site, the sitemap, the application of a user, the admin home page), and
// disappear everywhere when it is withdrawn. Each scenario ends by re-reading every screen.

let t;
let admin;
const api = (method, path, json) => t.request(method, path, { user: admin, json });
const upload = (path, bytes, opts) => t.request('POST', path, { user: admin, form: fileForm(bytes, opts) });
const pub = (path, opts) => t.request('GET', path, opts);
const dashboard = async () => (await api('GET', '/admin/dashboard')).body;
const sitemap = async () => (await t.request('GET', '/sitemap.xml', { raw: true })).text;

before(async () => {
  t = await boot();
  await t.reset();
  admin = await t.admin();
});
after(() => t.close());

describe('A1 — an article: admin list ⇄ blog ⇄ article page ⇄ sitemap ⇄ admin home', () => {
  test('publish, rename, unpublish, delete: every screen follows', async () => {
    const before = (await dashboard()).articles.byStatus;
    const a = (await api('POST', '/admin/articles', { title: 'Cohérence admin TVA' })).body.article;
    await api('PATCH', `/admin/articles/${a.id}`, { excerpt: 'Résumé de cohérence', body: '<p>Un contenu suffisant pour publier cet article de test.</p>', tags: ['TVA'] });
    await upload(`/admin/articles/${a.id}/cover`, PNG);

    // Draft: counted as a draft, shown nowhere in public.
    let dash = await dashboard();
    assert.equal(dash.articles.byStatus.draft, before.draft + 1, 'admin home: one more draft');
    const { slug } = await t.prisma.article.findUnique({ where: { id: a.id } });
    assert.equal((await pub(`/blog/articles/${slug}`)).status, 404, 'a draft has no public page');
    assert.ok(!(await pub('/blog/articles')).body.articles.some((x) => x.slug === slug), 'nor in the blog list');
    assert.ok(!(await sitemap()).includes(`/blog/${slug}<`), 'nor in the sitemap');

    // Published: everywhere, with the same title.
    const published = await api('POST', `/admin/articles/${a.id}/publish`);
    assert.equal(published.status, 200, JSON.stringify(published.body));
    dash = await dashboard();
    assert.equal(dash.articles.byStatus.published, before.published + 1, 'admin home: one more published');
    assert.equal(dash.articles.byStatus.draft, before.draft, 'and one draft less');
    assert.equal(dash.recentArticles.find((x) => x.id === a.id)?.status, 'published');
    const list = (await pub('/blog/articles')).body.articles;
    assert.equal(list.find((x) => x.slug === slug)?.title, 'Cohérence admin TVA', 'blog list');
    assert.equal((await pub(`/blog/articles/${slug}`)).body.article.title, 'Cohérence admin TVA', 'article page');
    assert.ok((await sitemap()).includes(`/blog/${slug}<`), 'sitemap');
    assert.equal((await api('GET', '/admin/articles')).body.articles.find((x) => x.id === a.id)?.status, 'published', 'admin list');

    // Renamed by the admin: the new title on every screen, none keeps the old one.
    await api('PATCH', `/admin/articles/${a.id}`, { title: 'Cohérence admin TVA 2027' });
    assert.equal((await pub('/blog/articles')).body.articles.find((x) => x.slug === slug)?.title, 'Cohérence admin TVA 2027');
    assert.equal((await pub(`/blog/articles/${slug}`)).body.article.title, 'Cohérence admin TVA 2027');
    assert.equal((await dashboard()).recentArticles.find((x) => x.id === a.id)?.title, 'Cohérence admin TVA 2027');

    // Unpublished: gone from every public screen, counted as a draft again.
    assert.equal((await api('POST', `/admin/articles/${a.id}/unpublish`)).status, 200);
    assert.equal((await pub(`/blog/articles/${slug}`)).status, 404);
    assert.ok(!(await pub('/blog/articles')).body.articles.some((x) => x.slug === slug));
    assert.ok(!(await sitemap()).includes(`/blog/${slug}<`));
    assert.deepEqual((await dashboard()).articles.byStatus, { ...before, draft: before.draft + 1 });

    // Deleted: the counters are back where they started.
    assert.ok([200, 204].includes((await api('DELETE', `/admin/articles/${a.id}`)).status));
    assert.deepEqual((await dashboard()).articles.byStatus, before);
    assert.ok(!(await api('GET', '/admin/articles')).body.articles.some((x) => x.id === a.id));
  });
});

describe('A2 — a formation: admin ⇄ catalogue ⇄ formation page ⇄ learners ⇄ admin home', () => {
  test('publish, enrolments and completions counted the same everywhere, unpublish', async () => {
    const before = await dashboard();
    const f = (await api('POST', '/admin/formations', { title: 'Cohérence formation' })).body.formation;
    await api('PATCH', `/admin/formations/${f.id}`, { description: 'Desc', certificationTitle: 'Certificat' });
    await upload(`/admin/formations/${f.id}/cover`, PNG);
    for (const title of ['Un', 'Deux']) {
      const c = (await api('POST', `/admin/formations/${f.id}/courses`, { title })).body.course;
      await api('PATCH', `/admin/courses/${c.id}`, { body: '<p>Contenu de la leçon</p>' });
    }
    const { slug } = await t.prisma.formation.findUnique({ where: { id: f.id } });
    const learner = await t.user();
    assert.ok(!(await pub('/learn/formations', { user: learner })).body.formations.some((x) => x.slug === slug), 'a draft is not in the catalogue');

    assert.equal((await api('POST', `/admin/formations/${f.id}/publish`)).status, 200);
    let dash = await dashboard();
    assert.equal(dash.formations.byStatus.published, before.formations.byStatus.published + 1, 'admin home: published');
    const inCatalogue = (await pub('/learn/formations', { user: learner })).body.formations.find((x) => x.slug === slug);
    assert.equal(inCatalogue?.title, 'Cohérence formation', 'catalogue');
    const page = (await pub(`/learn/formations/${slug}`, { user: learner })).body.formation;
    assert.equal(page.courses.length, 2, 'the formation page has the 2 lessons written by the admin');

    // Two learners enrol, one finishes: the same numbers on the admin home and on the admin page.
    const second = await t.user();
    for (const u of [learner, second]) assert.ok([200, 201].includes((await t.request('POST', `/learn/formations/${slug}/enroll`, { user: u })).status));
    for (const c of page.courses) {
      await t.request('GET', `/learn/formations/${slug}/courses/${c.id}`, { user: learner });
      await t.request('PUT', `/learn/formations/${slug}/courses/${c.id}/completion`, { user: learner });
    }
    dash = await dashboard();
    assert.equal(dash.learning.enrollments, before.learning.enrollments + 2, 'admin home: enrolments');
    assert.equal(dash.learning.completed, before.learning.completed + 1, 'admin home: completions');
    assert.equal(dash.recentFormations.find((x) => x.id === f.id)?.enrollmentCount, 2, 'the formation card says 2 learners');
    assert.equal((await api('GET', `/admin/formations/${f.id}`)).body.formation.title, 'Cohérence formation');
    const mine = (await pub('/learn/enrollments', { user: learner })).body;
    assert.ok(JSON.stringify(mine).includes(slug), 'the learner sees the formation among theirs');
    const certificates = (await pub('/learn/certificates', { user: learner })).body.certificates;
    assert.equal(certificates.length, 1, 'finishing gave one certificate');

    // Renamed: catalogue and admin home follow.
    await api('PATCH', `/admin/formations/${f.id}`, { title: 'Cohérence formation (v2)' });
    assert.equal((await pub('/learn/formations', { user: second })).body.formations.find((x) => x.slug === slug)?.title, 'Cohérence formation (v2)');
    assert.equal((await dashboard()).recentFormations.find((x) => x.id === f.id)?.title, 'Cohérence formation (v2)');

    // Unpublished: out of the catalogue for a newcomer, counters back.
    assert.equal((await api('POST', `/admin/formations/${f.id}/unpublish`)).status, 200);
    const newcomer = await t.user();
    assert.ok(!(await pub('/learn/formations', { user: newcomer })).body.formations.some((x) => x.slug === slug));
    assert.equal((await dashboard()).formations.byStatus.published, before.formations.byStatus.published);
  });

  test('a revoked certificate says so on the public check, and is valid again once restored', async () => {
    const cert = await t.prisma.certification.findFirst({ orderBy: { issuedAt: 'desc' } });
    assert.ok(cert, 'the certificate of A2');
    const check = async () => (await pub(`/certificates/${cert.certificateNumber}`)).body;
    const valid = await check();
    assert.ok(!JSON.stringify(valid).match(/"revoked":true|"status":"revoked"/), 'valid at first');
    assert.equal((await api('POST', `/admin/certificates/${cert.id}/revoke`, { reason: 'Test de cohérence' })).status, 200);
    assert.match(JSON.stringify(await check()), /revok/i, 'the public check says it is revoked');
    const listed = (await api('GET', '/admin/certificates')).body.certificates.find((c) => c.id === cert.id);
    assert.ok(listed && JSON.stringify(listed).match(/revok/i), 'the admin list says revoked too');
    assert.equal((await api('POST', `/admin/certificates/${cert.id}/restore`)).status, 200);
    assert.deepEqual(await check(), valid, 'restored: exactly as before');
  });
});

describe('A3 — an offer: admin ⇄ payment page', () => {
  test('price, name and withdrawal follow on the public offers', async () => {
    const offers = async () => (await pub('/payments/offers')).body.offers;
    const created = await api('POST', '/admin/payments/offers', { name: 'Premium cohérence', amount: 150000, currency: 'dzd', isActive: true });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const id = created.body.offer.id;
    let shown = (await offers()).find((o) => o.id === id);
    assert.deepEqual([shown?.name, shown?.amount, shown?.currency], ['Premium cohérence', 150000, 'DZD'], 'the public sees what the admin wrote');

    await api('PATCH', `/admin/payments/offers/${id}`, { amount: 199000, name: 'Premium cohérence +' });
    shown = (await offers()).find((o) => o.id === id);
    assert.deepEqual([shown?.name, shown?.amount], ['Premium cohérence +', 199000], 'new price at once');
    assert.equal((await api('GET', '/admin/payments/offers')).body.offers.find((o) => o.id === id)?.amount, 199000, 'admin list: same price');

    // An order takes the price from the server, i.e. the current one.
    const buyer = await t.user({ accessLevel: 'standard' });
    const order = await t.request('POST', '/payments/orders', { user: buyer, json: { offerId: id } });
    if (order.status === 201) assert.equal(order.body.order.amount, 199000, 'the order is at the price shown');

    await api('PATCH', `/admin/payments/offers/${id}`, { isActive: false });
    assert.ok(!(await offers()).some((o) => o.id === id), 'a withdrawn offer is no longer offered');
    const refused = await t.request('POST', '/payments/orders', { user: buyer, json: { offerId: id } });
    assert.ok(refused.status >= 400, 'nor can it be bought');
  });
});

describe('A4 — users: the admin decision ⇄ what the person sees and can do', () => {
  test('access level, role and suspension apply to the person at once', async () => {
    const person = await t.user({ accessLevel: 'standard', role: 'user' });
    const me = async () => t.request('GET', '/auth/me', { user: person });
    assert.equal((await me()).body.user.accessLevel, 'standard');

    assert.equal((await api('PATCH', `/admin/users/${person.id}`, { accessLevel: 'premium' })).status, 200);
    assert.equal((await me()).body.user.accessLevel, 'premium', 'the person sees premium');
    assert.equal((await api('GET', `/admin/users/${person.id}`)).body.user.accessLevel, 'premium', 'the admin page too');
    const listed = (await api('GET', `/admin/users?query=${encodeURIComponent(person.email)}`)).body;
    assert.equal(JSON.stringify(listed).includes('"premium"'), true, 'and the list');

    assert.equal((await t.request('GET', '/admin/dashboard', { user: person })).status, 403, 'not an admin');
    assert.equal((await api('PATCH', `/admin/users/${person.id}`, { role: 'admin' })).status, 200);
    assert.equal((await t.request('GET', '/admin/dashboard', { user: person })).status, 200, 'made admin: the admin space opens');
    assert.equal((await me()).body.user.role, 'admin');
    await api('PATCH', `/admin/users/${person.id}`, { role: 'user' });
    assert.equal((await t.request('GET', '/admin/dashboard', { user: person })).status, 403, 'and closes again');

    await api('PATCH', `/admin/users/${person.id}`, { accessLevel: 'standard' });
    assert.equal((await me()).body.user.accessLevel, 'standard');

    assert.equal((await api('PATCH', `/admin/users/${person.id}`, { status: 'suspended' })).status, 200);
    assert.ok([401, 403].includes((await me()).status), 'a suspended account is signed out');
    await api('PATCH', `/admin/users/${person.id}`, { status: 'active' });
    assert.equal((await me()).status, 200, 'and comes back');
  });
});

describe('A5 — account types: admin ⇄ sign-up form ⇄ user list', () => {
  test('a new type is offered at sign-up, a disabled one no longer', async () => {
    const offered = async () => (await pub('/account-types')).body.map((x) => x.value);
    // Account types outlive the reset of the test data: one left by an interrupted run goes first.
    await t.prisma.accountType.deleteMany({ where: { label: { in: ['Cohérence type', 'Cohérence type bis'] } } });
    const created = await api('POST', '/admin/account-types', { label: 'Cohérence type' });
    assert.equal(created.status, 201);
    const { id, slug } = created.body.accountType;
    assert.ok((await offered()).includes(slug), 'offered on the sign-up form');
    const renamed = await api('PATCH', `/admin/account-types/${id}`, { label: 'Cohérence type bis' });
    assert.equal(renamed.status, 200);
    assert.equal((await pub('/account-types')).body.find((x) => x.value === slug)?.label, 'Cohérence type bis', 'renamed everywhere');
    await api('PATCH', `/admin/account-types/${id}`, { isActive: false });
    assert.ok(!(await offered()).includes(slug), 'disabled: not offered any more');
    assert.ok((await api('GET', '/admin/account-types')).body.accountTypes.some((x) => x.id === id && x.isActive === false), 'still listed for the admin, as disabled');
    await api('DELETE', `/admin/account-types/${id}`);
  });
});

describe('A6 — site settings: admin ⇄ public site', () => {
  test('contact details, Analytics id and maintenance are what the public site reads', async () => {
    const pubSettings = async () => (await pub('/settings/public')).body.settings ?? (await pub('/settings/public')).body;
    for (const [key, value] of [
      ['contactEmail', 'coherence@example.com'],
      ['contactAddress', '1 rue de la Cohérence, Alger'],
      ['gaMeasurementId', 'G-COHERENCE1'],
    ]) {
      assert.equal((await api('POST', '/admin/settings', { key, value })).status, 200, key);
      assert.equal((await pubSettings())[key], value, `${key}: the public site reads the same value`);
      const adminValue = (await api('GET', '/admin/settings')).body;
      assert.ok(JSON.stringify(adminValue).includes(value), `${key}: and the admin page`);
    }
    await api('POST', '/admin/settings', { key: 'maintenanceMode', value: 'true' });
    assert.equal((await pubSettings()).maintenanceMode, true, 'maintenance announced to the public site');
    await api('POST', '/admin/settings', { key: 'maintenanceMode', value: 'false' });
    assert.equal((await pubSettings()).maintenanceMode, false);
    for (const key of ['contactEmail', 'contactAddress', 'gaMeasurementId']) await api('POST', '/admin/settings', { key, value: '' });
  });
});

describe('A7 — the comparator: admin data ⇄ public comparator', () => {
  test('a bank and its row appear in the counts and the rubric; edited and removed the same way', async () => {
    const summary = async () => (await pub('/tools/comparator')).body;
    const before = await summary();
    const bank = (await api('POST', '/admin/comparator/banks', { name: 'Banque Cohérence' })).body.bank;
    const other = (await api('POST', '/admin/comparator/banks', { name: 'Banque Témoin' })).body.bank;
    const row = await api('POST', '/admin/comparator/conditions', { theme: 'comptes', bankId: bank.id, segment: 'particulier', label: 'Compte cohérence', values: { fee: '300 DA', period: 'Mensuel' } });
    assert.equal(row.status, 201, JSON.stringify(row.body));
    let now = await summary();
    assert.equal(now.bankCount, before.bankCount + 1, 'one more DOCUMENTED establishment (the witness bank has no row yet)');
    assert.equal(now.banks.length, before.banks.length + 2, 'both offered in the choice of establishments');
    assert.equal(now.conditionCount, before.conditionCount + 1, 'one more condition');
    const theme = (s) => s.themes.find((x) => x.key === 'comptes').conditionCount;
    assert.equal(theme(now), theme(before) + 1, 'counted in its rubric');
    const rubric = async () => (await pub(`/tools/comparator/themes/comptes?banques=${bank.id},${other.id}`)).body.conditions;
    assert.deepEqual((await rubric()).map((c) => c.values), [{ fee: '300 DA', period: 'Mensuel' }], 'the public reads the values written');

    await api('PATCH', `/admin/comparator/conditions/${row.body.condition.id}`, { values: { fee: '450 DA', period: 'Mensuel' } });
    assert.equal((await rubric())[0].values.fee, '450 DA', 'edited at once');
    await api('PATCH', `/admin/comparator/banks/${bank.id}`, { name: 'Banque Cohérence 2' });
    assert.equal((await rubric())[0].bank.name, 'Banque Cohérence 2', 'renamed at once');

    await api('DELETE', `/admin/comparator/conditions/${row.body.condition.id}`);
    await api('DELETE', `/admin/comparator/banks/${bank.id}`);
    await api('DELETE', `/admin/comparator/banks/${other.id}`);
    now = await summary();
    assert.deepEqual([now.bankCount, now.banks.length, now.conditionCount, theme(now)], [before.bankCount, before.banks.length, before.conditionCount, theme(before)], 'counts back to the start');
  });
});

describe('A8 — the glossary and the chatbot: admin ⇄ public pages ⇄ sitemap', () => {
  test('a term is public once published, everywhere, and nowhere once withdrawn', async () => {
    const term = (await api('POST', '/admin/glossary/terms', { term: 'Cohérencia' })).body.term;
    await api('PATCH', `/admin/glossary/terms/${term.id}`, { definition: '<p>Un terme pour vérifier la cohérence des écrans.</p>' });
    assert.equal((await pub(`/apprendre/termes/${term.slug}`)).status, 404, 'a draft has no page');
    const published = await api('POST', `/admin/glossary/terms/${term.id}/publish`);
    assert.equal(published.status, 200, JSON.stringify(published.body));
    assert.match((await pub(`/apprendre/termes/${term.slug}`)).text, /Un terme pour vérifier la cohérence/, 'term page');
    assert.match((await pub('/apprendre?query=Cohérencia')).text, new RegExp(term.slug), 'search');
    assert.ok((await sitemap()).includes(`/apprendre/termes/${term.slug}<`), 'sitemap');
    await api('PATCH', `/admin/glossary/terms/${term.id}`, { definition: '<p>Définition corrigée.</p>' });
    assert.match((await pub(`/apprendre/termes/${term.slug}`)).text, /Définition corrigée/, 'the correction is public at once');
    await api('POST', `/admin/glossary/terms/${term.id}/unpublish`);
    assert.equal((await pub(`/apprendre/termes/${term.slug}`)).status, 404);
    assert.ok(!(await sitemap()).includes(`/apprendre/termes/${term.slug}<`));
    assert.doesNotMatch((await pub('/apprendre?query=Cohérencia')).text, new RegExp(term.slug));
  });

  test('a chatbot answer is offered once published, in its language only', async () => {
    const entries = async (lang) => JSON.stringify((await pub(`/chatbot/entries?lang=${lang}`)).body);
    const created = await api('POST', '/admin/chatbot', { question: 'Question de cohérence ?', answer: '<p>Réponse de cohérence</p>', language: 'fr' });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.doesNotMatch(await entries('fr'), /Question de cohérence/, 'a draft is not offered');
    await api('POST', `/admin/chatbot/${created.body.entry.id}/publish`);
    assert.match(await entries('fr'), /Question de cohérence/);
    const en = (await pub('/chatbot/entries?lang=en')).body;
    assert.ok(en.fallback === true || !JSON.stringify(en).includes('Question de cohérence'), 'another language shows it only as the declared fallback');
    await api('PATCH', `/admin/chatbot/${created.body.entry.id}`, { answer: '<p>Réponse corrigée</p>' });
    assert.match(await entries('fr'), /Réponse corrigée/);
    await api('POST', `/admin/chatbot/${created.body.entry.id}/unpublish`);
    assert.doesNotMatch(await entries('fr'), /Question de cohérence/);
  });
});

describe('A9 — newsletter: admin home ⇄ subscriber list ⇄ CSV ⇄ recipients of a mailing', () => {
  test('one number of confirmed subscribers, wherever it is read', async () => {
    const { makeToken } = await import('../../src/services/newsletter.service.js');
    const emails = ['n1@coherence.test', 'n2@coherence.test', 'n3@coherence.test'];
    for (const email of emails) await t.request('POST', '/newsletter/subscribe', { json: { email } });
    // Two confirm, the third stays pending.
    for (const email of emails.slice(0, 2)) {
      const row = await t.prisma.newsletterSubscriber.findUnique({ where: { email } });
      const res = await t.request('POST', '/newsletter/confirm', { json: { token: makeToken(row, 'confirm') } });
      if (res.status !== 200) await t.prisma.newsletterSubscriber.update({ where: { email }, data: { status: 'confirmed', confirmedAt: new Date() } });
    }
    const read = async () => {
      const list = (await api('GET', '/admin/newsletter/subscribers?status=confirmed')).body;
      const csv = (await api('GET', '/admin/newsletter/subscribers.csv?status=confirmed')).text;
      return {
        home: (await dashboard()).newsletter.confirmed,
        list: list.total ?? list.subscribers.length,
        csv: csv.trim().split('\n').length - 1,
        recipients: (await api('GET', '/admin/newsletter/digest')).body.digest.recipients.total,
        db: await t.prisma.newsletterSubscriber.count({ where: { status: 'confirmed' } }),
      };
    };
    let n = await read();
    assert.deepEqual(n, { home: n.db, list: n.db, csv: n.db, recipients: n.db, db: n.db }, JSON.stringify(n));
    assert.ok(n.db >= 2);

    const first = await t.prisma.newsletterSubscriber.findUnique({ where: { email: emails[0] } });
    await api('DELETE', `/admin/newsletter/subscribers/${first.id}`);
    const after = await read();
    assert.deepEqual(after, { home: n.db - 1, list: n.db - 1, csv: n.db - 1, recipients: n.db - 1, db: n.db - 1 }, 'removed by the admin: one less everywhere');
  });
});

describe('A10 — data requests (RGPD/loi 18-07): the person ⇄ admin list ⇄ admin home', () => {
  test('a request is counted open until it is answered, and the person sees the answer', async () => {
    const person = await t.user();
    const open = async () => (await dashboard()).dataRequests.open;
    const start = await open();
    const sent = await t.request('POST', '/donnees/demandes', { user: person, json: { name: 'Personne Test', email: person.email, kind: 'acces', message: 'Je demande une copie de mes données.' } });
    assert.equal(sent.status, 201, JSON.stringify(sent.body));
    assert.equal(await open(), start + 1, 'admin home: one more open request');
    const adminList = (await api('GET', '/admin/donnees/demandes')).body;
    const row = (adminList.requests ?? adminList.demandes).find((r) => r.email === person.email);
    assert.ok(row, 'in the admin list');
    await api('PATCH', `/admin/donnees/demandes/${row.id}`, { status: 'in_progress' });
    assert.equal(await open(), start + 1, 'in progress is still open');
    assert.equal((await api('PATCH', `/admin/donnees/demandes/${row.id}`, { status: 'answered', answer: 'Copie envoyée par e-mail.' })).status, 200);
    assert.equal(await open(), start, 'answered: no longer open');
    const mine = (await t.request('GET', '/donnees/demandes', { user: person })).body;
    assert.match(JSON.stringify(mine), /answered[\s\S]*Copie envoyée|Copie envoyée[\s\S]*answered/, 'the person sees the status and the answer');
  });
});

describe('A11 — regulatory watch: admin workflow ⇄ admin home counters ⇄ public page', () => {
  test('to validate / to publish counters and the public watch follow each step', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const home = async () => (await dashboard()).veille;
    const publicWatch = async () => JSON.stringify((await pub('/veille')).body);
    const start = await home();
    const created = await api('POST', '/admin/veille/regles', {
      reference: 'Loi de finances 2027', article: 'Art. 99', title: 'Règle de cohérence admin', summary: 'Une règle écrite pour vérifier que chaque écran suit.',
      theme: 'fiscal', sourceUrl: 'https://www.mfdgi.gov.dz/coherence', publishedOn: today, effectiveFrom: today, publics: ['PUB-05'], wilayas: [],
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const id = created.body.rule.id;
    assert.doesNotMatch(await publicWatch(), /Règle de cohérence admin/, 'a draft is not public');
    await api('POST', `/admin/veille/regles/${id}/soumettre`);
    assert.equal((await home()).toValidate, start.toValidate + 1, 'submitted: one more to validate');
    await api('POST', `/admin/veille/regles/${id}/approuver`, { comment: 'Conforme' });
    let now = await home();
    assert.deepEqual([now.toValidate, now.toPublish], [start.toValidate, start.toPublish + 1], 'approved: moved from « to validate » to « to publish »');
    assert.doesNotMatch(await publicWatch(), /Règle de cohérence admin/, 'approved is not yet public');
    await api('POST', `/admin/veille/regles/${id}/publier`);
    now = await home();
    assert.deepEqual([now.toValidate, now.toPublish], [start.toValidate, start.toPublish], 'published: no longer waiting');
    assert.match(await publicWatch(), /Règle de cohérence admin/, 'public');
    await api('POST', `/admin/veille/regles/${id}/retirer`, { reason: 'Test de cohérence terminé' });
    assert.doesNotMatch(await publicWatch(), /Règle de cohérence admin/, 'withdrawn: no longer public');
  });
});

describe('A12 — the exchange rate: admin ⇄ the accounts of a user', () => {
  test('the rate the admin enters is the one used to value a foreign-currency account', async () => {
    const user = await t.adult();
    const res = await api('POST', '/admin/fin/cours', { currency: 'EUR', rate: 150, referenceDate: new Date().toISOString(), source: 'Banque d’Algérie' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    await t.request('POST', '/fin/comptes', { user, json: { label: 'Compte euros', type: 'AC-02', currency: 'EUR', openingBalance: 100000 } });
    const value = async () => (await t.request('GET', '/fin/comptes', { user })).body.accounts.find((a) => a.currency === 'EUR');
    const first = await value();
    assert.ok(first, 'the euro account');
    const shown = JSON.stringify(first);
    assert.match(shown, /15000000|150000\b|"rate":150/, `valued at 150: ${shown}`);
    await api('POST', '/admin/fin/cours', { currency: 'EUR', rate: 160, referenceDate: new Date(Date.now() + 1000).toISOString(), source: 'Banque d’Algérie' });
    assert.match(JSON.stringify(await value()), /16000000|160000\b|"rate":160/, 'the new rate applies at once');
  });
});
