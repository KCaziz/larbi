import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { PNG, fileForm } from '../helpers/fixtures.js';
import { SERVER_DIR } from '../helpers/env.js';
import { boot } from '../helpers/server.js';

// Audit of the administration (2026-12-08, the user: « modifie des trucs puis
// vois leurs applications, les conséquences »). Each part of the administration
// is changed IN ITS SCREENS, by an administrator in a browser, and the
// consequence is checked where it shows: for a visitor, for the person
// concerned, on the administration's own dashboard. Three browsers, three
// people: the administrator, a member (Léa), an anonymous visitor.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const J = JSON.stringify;
const today = () => new Date().toISOString().slice(0, 10);

describe('audit of the administration: each change, and its consequences', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let admin; // the administrator's browser
  let member; // Léa's browser
  let visitor; // nobody signed in
  let adminUser;
  let lea;
  let sam;
  let data;

  const signIn = async (b, user) => {
    await b.goto(`${site.url}/a-propos`);
    await b.ev("localStorage.setItem('lang', 'fr')");
    if (user) await b.send('Network.setCookie', { name: 'session', value: t.signSession(user.id), url: site.url, httpOnly: true });
  };
  // A JSON call from inside the page: its session, its origin.
  const call = (b, method, p, body) =>
    b.ev(`fetch('/api${p}', { method: ${J(method)}, credentials: 'include', headers: { 'Content-Type': 'application/json' }${body ? `, body: ${J(J(body))}` : ''} }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))`);
  // Sets a form control the way typing does (React sees it): by its label, or a selector.
  const setControl = (b, finder, value) =>
    b.ev(`(() => {
      const el = ${finder};
      if (!el) return false;
      const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${J(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
  const byLabel = (label) => `[...document.querySelectorAll('label')].find((l) => l.textContent.trim().startsWith(${J(label)}))?.querySelector('input, textarea, select')`;
  // A button whose text is `text`, inside the row / item / dialog holding `within`.
  const clickIn = (b, within, text, container = 'tr, li, article, dialog, [role=dialog]') =>
    b.clickWhere(`e => e.textContent.trim() === ${J(text)} && !e.disabled && (() => { const c = e.closest(${J(container)}); return c && c.textContent.includes(${J(within)}); })()`, 8000);
  const page = async (b, p, wait = 1200) => {
    await b.goto(site.url + p);
    await sleep(wait);
  };
  const shows = (b, s) => b.waitText(s, 8000);
  const absent = async (b, s) => {
    await sleep(900);
    return !(await b.ev(`document.body.textContent.includes(${J(s)})`));
  };

  before(async () => {
    t = await boot();
    await t.reset();
    adminUser = await t.admin({ name: 'Camille Admin' });
    lea = await t.adult({ name: 'Léa Audit', email: 'lea.audit@example.com' });
    sam = await t.adult({ name: 'Sam Lecteur', email: 'sam.audit@example.com' });
    site = await startSite(t.baseUrl);
    [admin, member, visitor] = await Promise.all([Browser.launch({ width: 1400, height: 1000 }), Browser.launch({ width: 1280, height: 1000 }), Browser.launch({ width: 1280, height: 1000 })]);
    await signIn(admin, adminUser);
    await signIn(member, lea);
    await signIn(visitor, null);

    // A certificate of Léa, a published article with its cover, two published formations.
    const withCertificate = await t.formation({ title: 'Formation certifiée audit' });
    const enrollment = await t.prisma.enrollment.create({ data: { userId: lea.id, formationId: withCertificate.id, status: 'completed', completedAt: new Date() } });
    const certificate = await t.prisma.certification.create({ data: { certificateNumber: 'FINCLUDIA-AUDT-ADMN-TEST', enrollmentId: enrollment.id, holderName: 'Léa Audit', formationTitle: withCertificate.title, certificationTitle: 'Certificat audit' } });
    const article = await t.article({ title: 'Article audit publié', author: adminUser });
    const cover = await t.request('POST', `/admin/articles/${article.id}/cover`, { user: adminUser, form: fileForm(PNG) });
    assert.ok(cover.status < 300, `cover: ${cover.status}`);
    const toUnpublish = await t.formation({ title: 'Formation audit à retirer' });
    data = { withCertificate, certificate, article, toUnpublish };
  });

  after(async () => {
    await Promise.all([admin?.close(), member?.close(), visitor?.close()]);
    site?.stop();
    await t.close();
  });

  test('settings: the contact shown on the site, and the audience measurement banner', async () => {
    await page(admin, '/admin/settings');
    assert.ok(await setControl(admin, "document.querySelector('#s-email')", 'contact.audit@fincludia.test'));
    assert.ok(await setControl(admin, "document.querySelector('#s-address')", 'Rue de l’Audit, Oran'));
    assert.ok(await setControl(admin, "document.querySelector('#s-ga')", 'G-AUDIT1234'));
    assert.ok(await admin.click(fr.admin.settings.save));
    assert.ok(await shows(admin, fr.admin.settings.saved), 'saved');

    await page(visitor, '/contact', 2000);
    assert.ok(await shows(visitor, 'contact.audit@fincludia.test'), 'the new contact e-mail is on the contact page');
    assert.ok(await shows(visitor, 'Rue de l’Audit, Oran'), 'and the address');
    await page(visitor, '/', 2000);
    assert.ok(await shows(visitor, fr.analytics.title), 'a measurement id → the visitor is asked for consent');

    await page(admin, '/admin/settings');
    await setControl(admin, "document.querySelector('#s-ga')", '');
    assert.ok(await admin.click(fr.admin.settings.save));
    assert.ok(await shows(admin, fr.admin.settings.saved));
    await visitor.ev('localStorage.clear()');
    await page(visitor, '/', 2000);
    assert.ok(await absent(visitor, fr.analytics.title), 'no measurement id → no banner');
  });

  test('users: premium opens a second account; suspension closes the session; reactivation reopens it', async () => {
    const first = await call(member, 'POST', '/fin/comptes', { label: 'Compte courant', type: 'AC-02', currency: 'DZD' });
    assert.equal(first.status, 201, J(first.body));
    const refused = await call(member, 'POST', '/fin/comptes', { label: 'Épargne', type: 'AC-02', currency: 'DZD' });
    assert.equal(refused.status, 403, 'a free account has one own account');

    await page(admin, '/admin/users');
    assert.ok(await shows(admin, lea.email));
    const row = `[...document.querySelectorAll('tr')].find((r) => r.textContent.includes(${J(lea.email)}))`;
    assert.ok(await setControl(admin, `${row}?.querySelectorAll('select')[1]`, 'premium'));
    await sleep(1200);
    const second = await call(member, 'POST', '/fin/comptes', { label: 'Épargne', type: 'AC-02', currency: 'DZD' });
    assert.equal(second.status, 201, `premium → a second account: ${J(second.body)}`);

    assert.ok(await clickIn(admin, lea.email, fr.admin.users.suspend));
    await sleep(1200);
    assert.equal((await call(member, 'GET', '/auth/me')).status, 401, 'a suspended account loses its session');
    await page(member, '/app', 2000);
    assert.notEqual(await member.ev('location.pathname'), '/app', 'and is sent out of the application');

    assert.ok(await clickIn(admin, lea.email, fr.admin.users.reactivate));
    await sleep(1200);
    await signIn(member, lea);
    assert.equal((await call(member, 'GET', '/auth/me')).status, 200, 'reactivated: the account works again');
  });

  test('users: made administrator, the person reaches the administration; back to member, no longer', async () => {
    await page(admin, '/admin/users');
    const row = `[...document.querySelectorAll('tr')].find((r) => r.textContent.includes(${J(sam.email)}))`;
    assert.ok(await setControl(admin, `${row}?.querySelectorAll('select')[2]`, 'admin'));
    await sleep(1200);
    const samBrowser = await Browser.launch({ width: 1280, height: 1000 });
    try {
      await signIn(samBrowser, sam);
      assert.equal((await call(samBrowser, 'GET', '/admin/dashboard')).status, 200, 'made administrator');
      await page(samBrowser, '/admin', 2000);
      assert.ok(await shows(samBrowser, fr.admin.nav.dashboard));
      await page(admin, '/admin/users');
      assert.ok(await setControl(admin, `${row}?.querySelectorAll('select')[2]`, 'user'));
      await sleep(1200);
      assert.equal((await call(samBrowser, 'GET', '/admin/dashboard')).status, 403, 'back to member: refused at once, same session');
    } finally {
      await samBrowser.close();
    }
  });

  test('account types: a new type is offered at sign-up; a second one of the same name is refused; switched off, it is not', async () => {
    // Account types outlive the reset of the test data: a name of this run only.
    const name = `Coopérative audit ${Date.now().toString(36)}`;
    await t.prisma.accountType.deleteMany({ where: { label: { startsWith: 'Coopérative audit' } } });
    await page(admin, '/admin/users');
    assert.ok(await admin.clickTab(fr.admin.users.tabs.accountTypes));
    await sleep(600);
    await admin.type('#at-new', name);
    assert.ok(await admin.click(fr.admin.accountTypes.add));
    // In the table, not the entry field (which still holds the name until the answer comes).
    assert.ok(await admin.waitFor(`[...document.querySelectorAll('tr input')].some((i) => i.value === ${J(name)})`), 'created');

    await admin.type('#at-new', name.toUpperCase());
    assert.ok(await admin.click(fr.admin.accountTypes.add));
    assert.ok(await shows(admin, fr.admin.accountTypes.duplicate), 'the same name (whatever the case) is refused: two identical choices at sign-up otherwise');

    await page(visitor, '/inscription', 2000);
    assert.ok(await visitor.waitFor(`document.body.textContent.includes(${J(name)})`), 'offered at sign-up');

    const row = `[...document.querySelectorAll('tr')].find((r) => [...r.querySelectorAll('input')].some((i) => i.value === ${J(name)}))`;
    assert.ok(await admin.ev(`(() => { const box = ${row}?.querySelector('input[type=checkbox]'); if (!box) return false; box.click(); return true; })()`));
    assert.ok(await admin.waitFor(`${row}?.textContent.includes(${J(fr.admin.accountTypes.inactive)})`), 'the row says it is switched off');
    await page(visitor, '/inscription', 2000);
    assert.ok(await visitor.waitFor(`!document.body.textContent.includes(${J(name)})`), 'switched off: no longer offered');
  });

  test('certificates: revoked, the public check says so, the holder cannot print it; restored, valid again', async () => {
    const number = data.certificate.certificateNumber;
    await page(visitor, `/verification/${number}`, 2000);
    assert.ok(await shows(visitor, fr.verify.valid));

    await page(admin, '/admin/certificates');
    assert.ok(await clickIn(admin, number, fr.admin.certificates.revoke));
    assert.ok(await admin.waitFor("!!document.querySelector('#c-reason')"));
    await setControl(admin, "document.querySelector('#c-reason')", 'Fraude constatée');
    assert.ok(await admin.clickWhere(`e => e.textContent.trim() === ${J(fr.admin.certificates.revokeConfirm)} && !!e.closest('dialog, [role=dialog]')`));
    // « Révoqué » is also an option of the status filter: wait for the ROW to offer « Rétablir ».
    const rowOffers = (label) => admin.waitFor(`[...document.querySelectorAll('tr')].some((r) => r.textContent.includes(${J(number)}) && [...r.querySelectorAll('button')].some((x) => x.textContent.trim() === ${J(label)}))`);
    assert.ok(await rowOffers(fr.admin.certificates.restore), 'revoked: the row now offers to restore it');

    await page(visitor, `/verification/${number}`, 2000);
    assert.ok(await shows(visitor, fr.verify.revoked), 'the public check says « révoqué »');
    assert.ok(await absent(visitor, fr.verify.valid), 'and never « authentique »');
    assert.ok(await absent(visitor, 'Fraude constatée'), 'the reason stays administrative');
    await page(member, '/compte/certificats', 2000);
    assert.ok(await shows(member, fr.certificate.revokedOn.split(' {{')[0]), 'the holder sees it revoked');
    await page(member, `/catalogue/${data.withCertificate.slug}/certificat`, 2000);
    assert.ok(await shows(member, fr.certificate.revokedNotice.split(' {{')[0]));
    assert.equal(await member.ev(`[...document.querySelectorAll('button')].some((e) => e.textContent.includes(${J(fr.certificate.print)}))`), false, 'no print button');

    await page(admin, '/admin/certificates');
    assert.ok(await clickIn(admin, number, fr.admin.certificates.restore));
    assert.ok(await rowOffers(fr.admin.certificates.revoke), 'restored: the row offers to revoke it again');
    await page(visitor, `/verification/${number}`, 2000);
    assert.ok(await shows(visitor, fr.verify.valid), 'restored: authentic again');
  });

  test('forum: a message with a phone number waits; published, everyone reads it; reported and removed, it is gone', async () => {
    const title = 'Conseil trésorerie audit';
    const posted = await call(member, 'POST', '/fin/forum', { category: 'tresorerie', title, body: 'Appelez-moi au 0550 12 34 56 pour en parler.', consent: true });
    assert.equal(posted.status, 201, J(posted.body));
    const samBrowser = await Browser.launch({ width: 1280, height: 1000 });
    try {
      await signIn(samBrowser, sam);
      await page(samBrowser, '/pro/forum', 2000);
      assert.ok(await absent(samBrowser, title), 'held: another member does not see it');

      await page(admin, '/admin', 2000);
      assert.ok(await shows(admin, fr.admin.dashboard.forumHeld_one.replace('{{count}}', '1')), 'the dashboard says a message waits');
      await page(admin, '/admin/forum');
      await admin.ev('window.prompt = () => null');
      assert.ok(await clickIn(admin, title, fr.adminForum.publish));
      await sleep(1200);
      await page(samBrowser, '/pro/forum', 2000);
      assert.ok(await shows(samBrowser, title), 'published: everyone reads it');

      const threadId = posted.body.discussion?.id ?? posted.body.thread?.id;
      assert.ok(threadId, J(posted.body));
      const reported = await call(samBrowser, 'POST', '/fin/forum/signalements', { threadId, reason: 'abuse' });
      assert.ok(reported.status < 300, J(reported.body));
      await page(admin, '/admin', 2000);
      assert.ok(await shows(admin, fr.admin.dashboard.forumReports_one.replace('{{count}}', '1')), 'the dashboard says a report waits');
      await page(admin, '/admin/forum');
      await admin.ev("window.prompt = () => 'Contenu abusif'");
      assert.ok(await clickIn(admin, fr.forum.reasons.abuse, fr.adminForum.remove));
      await sleep(1200);
      await page(samBrowser, '/pro/forum', 2000);
      assert.ok(await absent(samBrowser, title), 'removed: gone for everyone');
    } finally {
      await samBrowser.close();
    }
  });

  test('data requests: taken in hand, then answered — the person follows it in « Mes données »', async () => {
    const asked = await call(member, 'POST', '/donnees/demandes', { name: 'Léa Audit', email: lea.email, kind: 'acces', message: 'Je souhaite une copie de mes données.' });
    assert.ok(asked.status < 300, J(asked.body));
    await page(admin, '/admin', 2000);
    assert.ok(await shows(admin, fr.admin.dashboard.dataRequestsOpen.replace('{{count}}', '1')), 'the dashboard says a request waits');

    await page(admin, '/admin/donnees');
    assert.ok(await clickIn(admin, lea.email, fr.adminDataRequests.take));
    await sleep(1200);
    await page(member, '/mes-donnees', 2000);
    assert.ok(await shows(member, fr.dataRequest.statuses.in_progress));

    await page(admin, '/admin/donnees');
    const box = `[...document.querySelectorAll('li, article')].find((e) => e.textContent.includes(${J(lea.email)}))?.querySelector('textarea')`;
    assert.ok(await setControl(admin, box, 'Votre copie vous a été envoyée par e-mail.'));
    assert.ok(await clickIn(admin, lea.email, fr.adminDataRequests.answerSend));
    await sleep(1200);
    await page(member, '/mes-donnees', 2000);
    assert.ok(await shows(member, fr.dataRequest.statuses.answered));
    assert.ok(await shows(member, 'Votre copie vous a été envoyée par e-mail.'), 'the answer is shown to the person');
    await page(admin, '/admin', 2000);
    assert.ok(await absent(admin, fr.admin.dashboard.dataRequestsOpen.replace('{{count}}', '1')), 'nothing waits any more');
  });

  test('regulatory watch: written, submitted, validated, published — public; withdrawn — gone', async () => {
    const title = 'Taux de TVA audit sur les services';
    await page(admin, '/admin/veille');
    assert.ok(await admin.click(fr.adminRegWatch.newRule));
    assert.ok(await admin.waitFor("!!document.querySelector('.regw-form')"));
    const f = fr.adminRegWatch.f;
    assert.ok(await setControl(admin, byLabel(f.title), title));
    assert.ok(await setControl(admin, byLabel(f.reference), 'Loi de finances 2027, art. 12'));
    assert.ok(await setControl(admin, byLabel('Adresse du texte officiel'), 'https://www.joradp.dz/audit'));
    assert.ok(await setControl(admin, byLabel(f.effectiveFrom), today()));
    assert.ok(await setControl(admin, byLabel(f.summary), 'Le taux applicable aux services change : texte de test de l’audit.'));
    assert.ok(await admin.click(fr.adminRegWatch.saveDraft));
    assert.ok(await shows(admin, fr.adminRegWatch.submit), 'the draft opens, ready to submit');

    await admin.ev('window.prompt = () => null; window.confirm = () => true');
    assert.ok(await admin.click(fr.adminRegWatch.submit));
    assert.ok(await shows(admin, fr.adminRegWatch.approve));
    await page(admin, '/admin', 2000);
    assert.ok(await shows(admin, fr.admin.dashboard.rulesToValidate_one?.replace('{{count}}', '1') ?? fr.admin.dashboard.rulesToValidate.replace('{{count}}', '1')), 'the dashboard asks for a validation');

    await page(admin, '/admin/veille');
    assert.ok(await admin.clickWhere(`e => e.classList.contains('regw-open') && e.textContent.includes(${J(title)})`));
    await admin.ev('window.prompt = () => null; window.confirm = () => true');
    assert.ok(await admin.click(fr.adminRegWatch.approve));
    assert.ok(await shows(admin, fr.adminRegWatch.publish));
    await admin.ev('window.prompt = () => null; window.confirm = () => true');
    assert.ok(await admin.click(fr.adminRegWatch.publish));
    await sleep(1500);
    await page(visitor, '/veille-reglementaire', 2000);
    assert.ok(await shows(visitor, title), 'published: on the public regulatory watch');

    await admin.ev("window.prompt = () => 'Texte abrogé (audit)'; window.confirm = () => true");
    assert.ok(await admin.click(fr.adminRegWatch.withdraw));
    await sleep(1500);
    await page(visitor, '/veille-reglementaire', 2000);
    assert.ok(await absent(visitor, title), 'withdrawn: gone from the public page');
  });

  test('exchange rates: a euro rate gives a euro account its value in dinars', async () => {
    const noor = await t.adult({ name: 'Noor Euro', email: 'noor.audit@example.com' });
    const b = await Browser.launch({ width: 1280, height: 1000 });
    try {
      await signIn(b, noor);
      const created = await call(b, 'POST', '/fin/comptes', { label: 'Compte en euros', type: 'AC-02', currency: 'EUR', openingBalance: 100000 });
      assert.equal(created.status, 201, J(created.body));
      // The reference data carry an official euro rate already (152,07 DA):
      // the account shows its value in dinars, and says which currency the rate converts.
      await page(b, '/app/comptes', 2500);
      assert.ok(await shows(b, 'Contre-valeur'), 'a euro account shows its value in dinars');
      assert.ok(await shows(b, '(1 EUR = '), 'the rate names its currency (it read « 1 = 152,07 DA »)');
      assert.equal(await b.ev('/150.?000,00.?DZD/.test(document.body.innerText)'), false, 'not yet at the new rate');

      await page(admin, '/admin/cours-devises');
      assert.ok(await setControl(admin, "document.querySelector('#rate-currency')", 'EUR'));
      assert.ok(await setControl(admin, "document.querySelector('#rate-value')", '150'));
      assert.ok(await setControl(admin, "document.querySelector('#rate-date')", today()));
      assert.ok(await admin.click(fr.adminRates.save));
      assert.ok(await shows(admin, fr.adminRates.saved));

      await page(b, '/app/comptes', 2500);
      assert.ok(await b.waitFor(`/150.?000,00.?DZD/.test(document.body.innerText)`), `1 000 EUR × 150 = 150 000 DZD shown — page: ${await b.ev("(document.querySelector('main') ?? document.body).innerText.slice(0, 900)")}`);
      assert.ok(await shows(b, '(1 EUR = 150 DA)'), 'at the rate the administrator entered');
    } finally {
      await b.close();
    }
  });

  test('article: taken off the blog, it disappears for visitors and its address no longer answers', async () => {
    await page(visitor, '/blog', 2000);
    assert.ok(await shows(visitor, 'Article audit publié'));
    await page(admin, `/admin/articles/${data.article.id}`, 2000);
    assert.ok(await admin.clickWhere(`e => e.getAttribute('role') === 'tab' && e.textContent.includes(${J(fr.admin.articles.steps.publish)})`));
    assert.ok(await admin.click(fr.admin.articles.publish.unpublish));
    assert.ok(await shows(admin, fr.admin.articles.publish.unpublished));
    await page(visitor, '/blog', 2000);
    assert.ok(await absent(visitor, 'Article audit publié'), 'gone from the blog');
    await page(visitor, `/blog/${data.article.slug}`, 2000);
    assert.ok(await absent(visitor, 'Contenu de larticle'), 'its text is no longer served');
  });

  test('media library: deleting an image used as a cover leaves no broken image', async () => {
    const other = await t.article({ title: 'Article audit avec image', author: adminUser });
    const upload = await t.request('POST', `/admin/articles/${other.id}/cover`, { user: adminUser, form: fileForm(PNG) });
    assert.ok(upload.status < 300);
    await page(visitor, `/blog/${other.slug}`, 2500);
    assert.ok(await shows(visitor, 'Article audit avec image'));

    const mediaId = (await t.prisma.article.findUnique({ where: { id: other.id } })).coverImageId;
    const media = await t.prisma.media.findUnique({ where: { id: mediaId } });
    await page(admin, '/admin/media', 2000);
    assert.ok(media, 'the cover is in the library');
    // Its row says where it is used: « … — Article audit avec image ».
    assert.ok(await clickIn(admin, 'Article audit avec image', fr.admin.media.delete, 'tr'), 'delete from the library');
    assert.ok(await admin.clickWhere(`e => !!e.closest('dialog, [role=dialog]') && e.textContent.trim() === ${J(fr.admin.media.deleteConfirm)} && !e.disabled`));
    await sleep(1200);
    assert.equal(await t.prisma.media.count({ where: { id: mediaId } }), 0, 'deleted');

    await page(visitor, `/blog/${other.slug}`, 2500);
    assert.ok(await shows(visitor, 'Article audit avec image'), 'the article still shows');
    const broken = await visitor.ev("[...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.src).map((i) => i.src)");
    assert.deepEqual(broken, [], 'no broken image');
  });

  test('formation: put back to draft, it leaves the catalogue', async () => {
    await page(member, '/catalogue', 2500);
    assert.ok(await shows(member, 'Formation audit à retirer'));
    await page(admin, `/admin/formations/${data.toUnpublish.id}`, 2000);
    assert.ok(await admin.clickWhere(`e => e.getAttribute('role') === 'tab' && e.textContent.includes(${J(fr.admin.steps.publish)})`));
    assert.ok(await admin.click(fr.admin.workflow.action.draft));
    assert.ok(await shows(admin, fr.admin.workflow.done.draft));
    await page(member, '/catalogue', 2500);
    assert.ok(await absent(member, 'Formation audit à retirer'), 'no longer in the catalogue');
  });

  test('newsletter: a visitor subscribes from the home page; the administrator sees and removes the address', async () => {
    await visitor.ev('localStorage.clear()');
    await page(visitor, '/', 2000);
    await visitor.ev("document.querySelector('#newsletter-email')?.scrollIntoView()");
    await visitor.type('#newsletter-email', 'abonne.audit@example.com');
    assert.ok(await visitor.click(fr.newsletter.submit));
    assert.ok(await shows(visitor, fr.newsletter.doneTitle));

    await page(admin, '/admin/newsletter', 2000);
    assert.ok(await shows(admin, 'abonne.audit@example.com'), 'the administrator sees the new address');
    const removed = await admin.clickWhere(`e => !e.disabled && e.closest('tr, li') && e.closest('tr, li').textContent.includes('abonne.audit@example.com') && (e.getAttribute('aria-label') || e.title || e.textContent).match(/Supprimer|Retirer/)`);
    assert.ok(removed, 'a way to remove it');
    await admin.clickWhere(`e => !!e.closest('dialog, [role=dialog]') && /Supprimer|Retirer/.test(e.textContent) && !e.disabled`);
    await sleep(1200);
    await page(admin, '/admin/newsletter', 2000);
    assert.ok(await absent(admin, 'abonne.audit@example.com'), 'removed');
  });

  test('premium offer: its new price reaches the premium page; switched off, it leaves it', async () => {
    const created = await t.request('POST', '/admin/payments/offers', { user: adminUser, json: { name: 'Premium audit', description: 'Offre de l’audit', amount: 250000, currency: 'DZD', accessLevel: 'premium', isActive: true } });
    assert.equal(created.status, 201, J(created.body));
    // Léa became premium in the users step: the offers are for Sam, still a free account.
    const free = await Browser.launch({ width: 1280, height: 1000 });
    try {
      await signIn(free, sam);
      await page(free, '/app/parametres/premium', 2000);
      assert.ok(await shows(free, 'Premium audit'), 'the active offer is offered');
      assert.ok(await free.waitFor('/2.?500,00/.test(document.body.innerText)'), 'at its price');

      await page(admin, '/admin/paiements');
      assert.ok(await admin.clickWhere(`e => e.getAttribute('aria-label') === ${J(`${fr.payments.admin.edit} — Premium audit`)}`));
      assert.ok(await setControl(admin, "document.querySelector('#po-price')", '3000'));
      assert.ok(await admin.clickWhere("e => e.closest('form') && e.type === 'submit' && !e.disabled"));
      assert.ok(await shows(admin, fr.payments.admin.saved));
      await page(free, '/app/parametres/premium', 2000);
      assert.ok(await free.waitFor('/3.?000,00/.test(document.body.innerText)'), 'the new price is the one offered');

      await page(admin, '/admin/paiements');
      // The visibility switch is a check box, not a button: clicked where it is.
    assert.ok(await admin.waitFor("[...document.querySelectorAll('tr')].some((r) => r.textContent.includes('Premium audit'))"), 'the offers are listed');
      assert.ok(await admin.ev(`(() => { const box = [...document.querySelectorAll('tr')].find((r) => r.textContent.includes('Premium audit'))?.querySelector('.payments-admin-toggle input'); if (!box) return false; box.click(); return true; })()`));
      assert.ok(await shows(admin, fr.payments.admin.inactive));
      await page(free, '/app/parametres/premium', 2000);
      assert.ok(await shows(free, fr.payments.noOffer), 'switched off: nothing to buy any more');
      assert.ok(await absent(free, 'Premium audit'));
    } finally {
      await free.close();
    }
  });

  test('site assistant: a published question is offered to visitors; withdrawn, it is not', async () => {
    const question = 'Comment joindre l’équipe audit ?';
    const created = await t.request('POST', '/admin/chatbot', { user: adminUser, json: { question, answer: 'Par la page Contact.', language: 'fr', audience: 'both' } });
    assert.equal(created.status, 201, J(created.body));
    await t.request('POST', `/admin/chatbot/${created.body.entry?.id ?? created.body.id}/publish`, { user: adminUser });
    await page(visitor, '/a-propos', 2000);
    assert.ok(await visitor.click(fr.chatbot.open), 'the assistant button is there');
    assert.ok(await shows(visitor, question), 'the question is offered');

    await page(admin, '/admin/assistant');
    assert.ok(await admin.clickWhere(`e => e.getAttribute('aria-label') === ${J(`${fr.chatbot.admin.unpublish} — ${question}`)}`));
    assert.ok(await shows(admin, fr.chatbot.admin.unpublished));
    await page(visitor, '/a-propos', 2000);
    assert.ok(await absent(visitor, question), 'withdrawn: no longer offered');
  });

  test('glossary: a published term has its public page; unpublished, the page says not found', async () => {
    const created = await t.request('POST', '/admin/glossary/terms', { user: adminUser, json: { term: 'Marge audit' } });
    assert.equal(created.status, 201, J(created.body));
    const term = created.body.term;
    await t.request('PATCH', `/admin/glossary/terms/${term.id}`, { user: adminUser, json: { definition: '<p>Définition écrite pour l’audit.</p>' } });
    const published = await t.request('POST', `/admin/glossary/terms/${term.id}/publish`, { user: adminUser });
    assert.ok(published.status < 300, J(published.body));
    await page(visitor, `/apprendre/termes/${term.slug}`, 2000);
    assert.ok(await shows(visitor, 'Définition écrite pour l’audit.'), 'published: readable by a visitor');

    await page(admin, '/admin/apprendre');
    assert.ok(await admin.clickWhere(`e => e.getAttribute('aria-label') === ${J(`${fr.admin.glossary.unpublish} — Marge audit`)}`));
    assert.ok(await shows(admin, fr.admin.glossary.unpublished));
    await page(visitor, `/apprendre/termes/${term.slug}`, 2000);
    assert.ok(await absent(visitor, 'Définition écrite pour l’audit.'), 'unpublished: no longer readable');
  });

  test('missions: a published mission is offered to members; unpublished, it is not', async () => {
    const mission = {
      slug: 'mission-audit', title: 'Mission audit', summary: 'Une somme fictive à répartir.', profiles: [], startingAmount: 1000000, currency: 'DZD',
      steps: [{ key: 'choix', prompt: 'Que fais-tu ?', choices: [
        { key: 'epargner', label: 'J’épargne', cash: -100000, savings: 100000, resilience: 20, explanation: 'Mettre de côté protège.' },
        { key: 'depenser', label: 'Je dépense', cash: -100000, savings: 0, resilience: -5, explanation: 'Rien de côté.' },
      ] }],
    };
    const created = await t.request('POST', '/admin/fin-missions', { user: adminUser, json: mission });
    assert.equal(created.status, 201, J(created.body));
    await t.request('POST', `/admin/fin-missions/${created.body.mission.id}/publish`, { user: adminUser });
    await page(member, '/app/apprendre/missions', 2000);
    assert.ok(await shows(member, 'Mission audit'), 'published: in the member’s missions');

    await page(admin, '/admin/missions-fincludia');
    assert.ok(await clickIn(admin, 'Mission audit', fr.admin.missions.unpublish, 'li, article, .missions-admin-item, div.missions-admin-row'));
    assert.ok(await shows(admin, fr.admin.missions.unpublished));
    await page(member, '/app/apprendre/missions', 2000);
    assert.ok(await absent(member, 'Mission audit'), 'unpublished: gone from the member’s missions');
  });

  test('application assistant: a published answer is found; withdrawn, it is not', async () => {
    const created = await t.request('POST', '/admin/fin-assistant/intents', { user: adminUser, json: { label: 'Audit placement', keywords: ['placementaudit'], responseTemplate: '<p>Réponse audit sur le placement.</p>', deepLinkPath: '/apprendre' } });
    assert.equal(created.status, 201, J(created.body));
    const published = await t.request('POST', `/admin/fin-assistant/intents/${created.body.intent.id}/publish`, { user: adminUser });
    assert.ok(published.status < 300, J(published.body));
    const ask = async () => {
      await page(visitor, '/', 2000);
      assert.ok(await visitor.waitFor("Boolean(document.querySelector('.chatbot-toggle'))"), 'the assistant button');
      assert.ok(await visitor.click(fr.chatbot.open));
      // Without any published answer, the panel has no search field at all.
      if (!(await visitor.waitFor("Boolean(document.querySelector('.chatbot-search input'))", 'the search field', 4000))) return false;
      await visitor.type('.chatbot-search input', 'placementaudit');
      assert.ok(await visitor.clickWhere("e => e.type === 'submit' && e.closest('.chatbot-search')"));
      await sleep(1500);
      return true;
    };
    assert.ok(await ask(), 'published: the search field is offered');
    assert.ok(await shows(visitor, 'Réponse audit sur le placement.'), 'published: the answer is given');

    await page(admin, '/admin/assistant-fincludia');
    assert.ok(await admin.waitFor("document.querySelectorAll('.fa-admin-item').length > 0", 'the topics', 30_000));
    assert.ok(await admin.ev(`(() => {
      const item = [...document.querySelectorAll('.fa-admin-item')].find((e) => e.querySelector('strong')?.textContent.trim() === 'Audit placement');
      const button = item && [...item.querySelectorAll('button')].find((e) => e.textContent.trim() === ${J(fr.admin.finAssistant.unpublish)});
      if (!button) return false;
      button.click();
      return true;
    })()`));
    assert.ok(await shows(admin, fr.admin.finAssistant.unpublished));
    await ask(); // the only answer withdrawn: no search field, or a search that finds nothing
    assert.ok(await absent(visitor, 'Réponse audit sur le placement.'), 'withdrawn: the answer is no longer given');
  });

  test('partner offers: an active offer reaches the businesses it targets; deactivated, it is gone', async () => {
    const offer = await t.request('POST', '/admin/partenaires/offres', { user: adminUser, json: { partnerName: 'Banque Audit', partnerType: 'bank', authorization: 'AGR-TEST-001', verifiedAt: new Date().toISOString(), title: 'Crédit audit d’équipement', description: 'Pour les ateliers.', publics: ['PUB-06'] } });
    assert.equal(offer.status, 201, J(offer.body));
    const owner = await t.adult({ name: 'Rania Atelier', email: 'rania.audit@example.com' });
    const b = await Browser.launch({ width: 1280, height: 1000 });
    try {
      await signIn(b, owner);
      const business = await call(b, 'POST', '/fin/entreprise', { name: 'Atelier audit', currency: 'DZD', publicKey: 'PUB-06', wilaya: 'Alger' });
      assert.equal(business.status, 201, J(business.body));
      await page(b, '/pro/financement', 2500);
      assert.ok(await shows(b, 'Crédit audit d’équipement'), `active: offered to the business — page: ${await b.ev("(document.querySelector('main') ?? document.body).innerText.slice(0, 700)")}`);

      await page(admin, '/admin/partenaires');
      await admin.ev("document.querySelector('#partners-tab-offers')?.click(); true"); // the page opens on the partner spaces
      assert.ok(await clickIn(admin, 'Banque Audit', fr.adminPartners.deactivate, 'tr'));
      assert.ok(await shows(admin, fr.adminPartners.saved));
      await page(b, '/pro/financement', 2500);
      assert.ok(await absent(b, 'Crédit audit d’équipement'), 'deactivated: no longer offered');
    } finally {
      await b.close();
    }
  });

  test('no JavaScript error in any of the three browsers', () => {
    assert.deepEqual([...admin.jsErrors, ...member.jsErrors, ...visitor.jsErrors], []);
  });
});
