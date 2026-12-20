import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// 2026-12-12 (the client): names for every account, the professional identity
// before a professional space, and the accounting firms' own space — in a real
// browser. The rules themselves: functional/identity.test.js.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const bcrypt = createRequire(import.meta.url)('bcryptjs');
const PASSWORD = 'motdepasse-solide';

describe('identity and accounting firm space, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;

  const choose = (selector, value) =>
    b.ev(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
  const check = (selector) => b.ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);

  // 2026-12-20: the form in themed steps — « Suivant » leaves a step once its fields are given.
  const next = async () => assert.ok(await b.click(fr.forms.next), 'the « Suivant » button');
  const missingFlags = () => b.ev("document.querySelectorAll('[aria-invalid=\"true\"]').length");
  // R45-B: the activity profile — residence and wilaya, activity (one step), figures and social status (the next).
  const fillProfile = async () => {
    await b.waitFor("!!document.querySelector('#identity-profile-residence-resident')", 'the activity step');
    assert.ok(await check('#identity-profile-residence-resident'));
    await b.waitFor("!!document.querySelector('#identity-profile-wilaya')");
    assert.ok(await choose('#identity-profile-wilaya', '16 — Alger'));
    assert.ok(await choose('#identity-profile-activityNature', 'services'));
    await next();
    await b.waitFor("!!document.querySelector('#identity-profile-annualRevenue')", 'the figures step');
    await b.type('#identity-profile-annualRevenue', '2500000');
    await b.type('#identity-profile-headcount', '1');
    assert.ok(await choose('#identity-profile-holderSocial', 'casnos'));
    // R45: VAT liability and accounting regime (optional).
    assert.ok(await choose('#identity-profile-vatStatus', 'assujetti'));
    assert.ok(await choose('#identity-profile-accountingRegime', 'C03'));
  };

  before(async () => {
    t = await boot();
    await t.reset();
    site = await startSite(t.baseUrl);
    b = await Browser.launch();
    await b.goto(`${site.url}/a-propos`);
    await b.ev("localStorage.setItem('lang', 'fr')");
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('registering as accountant asks the firm identity, then opens the cabinet space', async () => {
    await b.clearCookies();
    await b.goto(`${site.url}/inscription?type=comptable`);
    await b.waitFor("!!document.querySelector('#firstName') && document.querySelector('#accountType').options.length > 0");
    await b.type('#firstName', 'Samir');
    await b.type('#lastName', 'Benali');
    await b.type('#email', 'samir.cabinet@example.com');
    await b.type('#password', PASSWORD);
    await next();
    assert.ok(await b.waitText(fr.identity.pro.legendCabinet), 'the firm identity is asked for an accountant');
    // An accounting firm has a company to give: no « pas d'entreprise » choice.
    assert.ok(await b.ev("!document.querySelector('#identity-created-none')"));

    // Nothing chosen: « Suivant » is refused, the question flagged in red, no account created.
    await next();
    assert.ok(await b.waitText(fr.forms.missingCount_one.replace('{{count}}', '1')));
    assert.ok(await b.ev("document.querySelector('#identity-created').getAttribute('aria-invalid') === 'true'"), 'the question is flagged');

    assert.ok(await check('#identity-created-yes'));
    await b.waitFor("!!document.querySelector('#identity-companyName')");
    await b.type('#identity-companyName', 'Cabinet Benali');
    assert.ok(await choose('#identity-legalForm', 'J14'));
    await b.type('#identity-taxId', '000016001234567');
    await b.type('#identity-statisticalId', '000116001234567');
    await b.type('#identity-socialSecurityNumber', '16 1234567 89');
    assert.ok(await b.waitText(fr.identity.pro.noTradeRegister), 'a liberal profession has no RC');
    await next();
    // R45-B: the activity, then what an accounting firm adds — its profession and its order number.
    await fillProfile();
    await next();
    assert.ok(await b.waitText(fr.identity.profile.kinds.cabinet));
    assert.ok(await b.click(fr.auth.register.submit));
    assert.ok(await b.waitText(fr.forms.missingCount_other.replace('{{count}}', '2')), 'the profession and the order are asked');
    assert.equal(await missingFlags(), 2, 'both flagged in red');
    await b.shot('register-missing-flags');
    assert.ok(await choose('#identity-profile-firmKind', 'expert_comptable'));
    await b.type('#identity-profile-orderNumber', 'OEC-16-0042');
    assert.ok(await b.click(fr.auth.register.submit));

    assert.ok(await b.waitFor("location.pathname === '/cabinet'", 'lands in the cabinet space', 15_000));
    assert.ok(await b.waitText(fr.workspaces.cabinet.title));
    assert.ok(await b.waitText(fr.firm.title.replace('{{name}}', 'Cabinet Benali')));
    const user = await t.prisma.user.findUnique({ where: { email: 'samir.cabinet@example.com' }, include: { proIdentity: true } });
    assert.deepEqual(user.spaces, ['cabinet']);
    assert.equal(user.proIdentity.legalForm, 'J14');
    assert.equal(user.proIdentity.tradeRegister, null);
    assert.deepEqual(user.proIdentity.profile, { residence: 'resident', wilaya: '16 — Alger', activityNature: 'services', annualRevenue: 2500000, headcount: 1, holderSocial: 'casnos', firmKind: 'expert_comptable', orderNumber: 'OEC-16-0042', vatStatus: 'assujetti', accountingRegime: 'C03' });
  });

  test('the sidebar opens the team, where the manager adds a colleague', async () => {
    const colleague = await t.adult({ email: 'collegue@example.com', name: 'Lina Collègue' });
    assert.ok(await b.clickWhere("e => e.getAttribute('href') === '/cabinet/equipe'"), 'the sidebar links to the team');
    assert.ok(await b.waitFor("location.pathname === '/cabinet/equipe'"));
    await b.waitFor("!!document.querySelector('#firm-member-email')");
    await b.type('#firm-member-email', colleague.email);
    assert.ok(await choose('#firm-member-role', 'controller'));
    assert.ok(await b.click(fr.firm.addMemberSubmit));
    assert.ok(await b.waitText(fr.firm.memberAdded));
    assert.ok(await b.waitText('Lina Collègue'));
    const fresh = await t.prisma.user.findUnique({ where: { id: colleague.id } });
    assert.ok(fresh.spaces.includes('cabinet'));
  });

  test('an existing professional account without identity completes it before entering', async () => {
    const user = await t.adult({ email: 'ancien.pro@example.com', spaces: ['professionnel'], passwordHash: await bcrypt.hash(PASSWORD, 4) });
    await t.prisma.userProIdentity.deleteMany({ where: { userId: user.id } });
    await t.prisma.user.update({ where: { id: user.id }, data: { firstName: null, lastName: null } });

    await b.clearCookies();
    await b.goto(`${site.url}/connexion`);
    await b.waitFor("!!document.querySelector('#email')");
    await b.type('#email', user.email);
    await b.type('#password', PASSWORD);
    assert.ok(await b.click(fr.auth.login.submit));
    assert.ok(await b.waitFor("location.pathname === '/identite'", 'sent to the identity page', 15_000));
    assert.ok(await b.waitText(fr.identity.page.title));

    await b.type('#identity-firstName', 'Karim');
    await b.type('#identity-lastName', 'Saadi');
    await next();
    assert.ok(await check('#identity-created-no'));
    assert.ok(await b.waitText(fr.identity.pro.notCreatedNote));
    await next();
    await fillProfile();
    assert.ok(await b.click(fr.identity.page.submit));
    assert.ok(await b.waitFor("location.pathname === '/pro'", 'then into the professional space', 15_000));
    const fresh = await t.prisma.user.findUnique({ where: { id: user.id }, include: { proIdentity: true } });
    assert.equal(fresh.name, 'Karim Saadi');
    assert.equal(fresh.proIdentity.companyCreated, false);
  });

  test('R45-B: a startup is asked its stage and its label, the date once the label is ticked', async () => {
    await b.clearCookies();
    await b.goto(`${site.url}/inscription?type=startup`);
    await b.waitFor("!!document.querySelector('#firstName') && document.querySelector('#accountType').options.length > 0");
    await b.type('#firstName', 'Yasmine');
    await b.type('#lastName', 'Ait');
    await b.type('#email', 'yasmine.startup@example.com');
    await b.type('#password', PASSWORD);
    await next();
    assert.ok(await check('#identity-created-no'));
    await next();
    // The activity step: abroad, the country.
    await b.waitFor("!!document.querySelector('#identity-profile-residence-non_resident')");
    assert.ok(await check('#identity-profile-residence-non_resident'));
    await b.waitFor("!!document.querySelector('#identity-profile-residenceCountry') && !document.querySelector('#identity-profile-wilaya')", 'abroad: the country');
    await b.type('#identity-profile-residenceCountry', 'France');
    assert.ok(await choose('#identity-profile-activityNature', 'services'));
    await next();
    await b.waitFor("!!document.querySelector('#identity-profile-annualRevenue')");
    await b.type('#identity-profile-annualRevenue', '0');
    await b.type('#identity-profile-headcount', '0');
    assert.ok(await choose('#identity-profile-holderSocial', 'aucun'));
    // The accounting regimes are named by their titles, never by an internal code.
    assert.ok(await b.ev("![...document.querySelectorAll('#identity-profile-accountingRegime option')].some((o) => /C0[1-3]/.test(o.textContent))"), 'no C01–C03 code');
    await next();
    assert.ok(await b.waitText(fr.identity.profile.kinds['PUB-04']));
    assert.ok(await b.ev("!!document.querySelector('#identity-profile-stage') && !document.querySelector('#identity-profile-startupLabelAt')"));
    assert.ok(await check('#identity-profile-startupLabel'));
    await b.waitFor("!!document.querySelector('#identity-profile-startupLabelAt')", 'the date of the label');
    await b.ev("document.querySelector('.step-form').scrollIntoView({ block: 'start' }); true");
    await b.shot('register-startup-profile');
  });

  test('2026-12-20: « no company » — nothing more is asked, the account goes straight to its space', async () => {
    await b.clearCookies();
    await b.goto(`${site.url}/inscription?type=pme`);
    await b.waitFor("!!document.querySelector('#firstName') && document.querySelector('#accountType').options.length > 0");
    await b.type('#firstName', 'Lina');
    await b.type('#lastName', 'Saadi');
    await b.type('#email', 'lina.budget@example.com');
    await b.type('#password', PASSWORD);
    await next();
    assert.ok(await check('#identity-created-none'));
    assert.ok(await b.waitText(fr.identity.pro.noneNote));
    assert.ok(await b.ev("document.querySelectorAll('.step-form-progress li').length === 2"), 'two steps only: the account and the company');
    await b.shot('register-no-company');
    assert.ok(await b.click(fr.auth.register.submit));
    assert.ok(await b.waitFor("location.pathname !== '/inscription'", 'the account is created', 15_000));
    const user = await t.prisma.user.findUnique({ where: { email: 'lina.budget@example.com' }, include: { proIdentity: true } });
    assert.equal(user.proIdentity.companyCreated, false);
    assert.deepEqual(user.proIdentity.profile, { noCompany: true });
  });

  test('2026-12-20: « Aide & support » (sidebar) and the top bar button open the help, a second click closes it', async () => {
    // Still signed in as the account without company, in its space.
    const panel = () => b.ev("!!document.querySelector('.chatbot-panel')");
    assert.ok(await b.clickWhere(`e => e.textContent.trim() === ${JSON.stringify(fr.appNav.helpSupport)}`), 'the sidebar entry');
    assert.ok(await b.waitFor("!!document.querySelector('.chatbot-panel')", 'opened'));
    assert.ok(await b.clickWhere(`e => e.textContent.trim() === ${JSON.stringify(fr.appNav.helpSupport)}`));
    assert.ok(await b.waitFor("!document.querySelector('.chatbot-panel')", 'closed by the second click'));
    assert.ok(await b.clickWhere(`e => e.getAttribute('title') === ${JSON.stringify(fr.nav.assistant)}`), 'the top bar button');
    assert.ok(await b.waitFor("!!document.querySelector('.chatbot-panel')", 'opened from the top bar'));
    assert.ok(await b.clickWhere(`e => e.getAttribute('title') === ${JSON.stringify(fr.nav.assistant)}`));
    assert.ok(await b.waitFor("!document.querySelector('.chatbot-panel')", 'closed from the top bar'));
    assert.equal(await panel(), false);
  });

  test('2026-12-20: « facultatif » sits on the right of its label, not under it', async () => {
    await b.clearCookies();
    await b.goto(`${site.url}/inscription?type=pme`);
    await b.waitFor("!!document.querySelector('#firstName') && document.querySelector('#accountType').options.length > 0");
    await b.type('#firstName', 'Rym');
    await b.type('#lastName', 'Ouali');
    await b.type('#email', 'rym.optional@example.com');
    await b.type('#password', PASSWORD);
    await next();
    assert.ok(await check('#identity-created-no'));
    await next();
    await b.waitFor("!!document.querySelector('#identity-profile-activityCode')");
    const sameLine = await b.ev(`(() => {
      const label = document.querySelector('label[for="identity-profile-activityCode"]');
      const tag = label.querySelector('.label-tag');
      const text = label.querySelector('.label-text');
      if (!tag || !text) return false;
      const a = text.getBoundingClientRect(), r = tag.getBoundingClientRect();
      return r.top < a.top + 12 && r.left > a.left + 20;
    })()`);
    assert.ok(sameLine, 'the tag is on the label line, on its right');
    await b.shot('register-optional-tag');
  });

  test('2026-12-20: a form refused for an empty field flags it in red (any form)', async () => {
    await b.clearCookies();
    await b.goto(`${site.url}/connexion`);
    await b.waitFor("!!document.querySelector('#email')");
    await b.type('#email', 'quelquun@example.com');
    assert.ok(await b.click(fr.auth.login.submit));
    assert.ok(await b.waitFor("document.querySelector('#password')?.getAttribute('aria-invalid') === 'true'", 'the empty password is flagged'));
    assert.ok(await b.ev("document.querySelector('#email').getAttribute('aria-invalid') !== 'true'"), 'the given e-mail is not');
    await b.shot('login-missing-flag');
  });

  test('no JavaScript error during the whole journey', () => {
    assert.deepEqual(b.jsErrors, []);
  });
});
