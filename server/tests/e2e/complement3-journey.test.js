import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// complement 3 (2026-12-19), in a real browser: the annual closing circuit of a
// company without a firm (pre-control, cycles, holder approval), the HR screens
// (dashboard, employer file, employee file with its alerts), and the firm's
// missions, home and closing screen with its two visas.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const C = fr.business.closing;
const H = fr.business.hrFile;
const DA = (n) => n * 100;
const y = new Date().getUTCFullYear() - 1;

describe('complement 3, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  let org;
  const ok = async (method, p, json, user = owner, headers = {}) => {
    const res = await t.request(method, p, { user, headers: { 'X-Organisation': org, ...headers }, json });
    assert.ok(res.status < 400, `${method} ${p} → ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
    return res.body;
  };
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
    owner = await t.adult({ name: 'Karim Atelier', finCurrency: 'DZD', finOnboardedAt: new Date() });
    org = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Karim', currency: 'DZD', publicKey: 'PUB-06' } })).body.entreprise.id;
    await ok('PUT', '/fin/entreprise/fiscalite/regime', { regime: 'reel' });
    for (const e of [
      { journal: 'OD', date: `${y}-01-10`, label: 'Apport', lines: [{ account: '512', debit: DA(100000) }, { account: '101', credit: DA(100000) }] },
      { journal: 'VT', date: `${y}-03-15`, label: 'Vente', lines: [{ account: '411', debit: DA(30000) }, { account: '700', credit: DA(30000) }] },
    ]) {
      const created = await ok('POST', '/fin/entreprise/compta/ecritures', e);
      await ok('POST', `/fin/entreprise/compta/ecritures/${created.ecriture.id}/valider`, {});
    }
    await ok('POST', '/fin/entreprise/personnel', { fullName: 'Amel B.', position: 'Comptable', contract: 'cdd', startedAt: `${y}-02-01`, dossier: { site: 'Alger', costCentre: 'ADM' } }, owner, { 'Idempotency-Key': 'c3-e2e-emp' });

    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1500 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(org)}); true`);
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(owner.id), url: site.url, httpOnly: true });
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('the annual closing without a firm: pre-control, submission, cycles, the holder approves without a visa', async () => {
    await b.goto(`${site.url}/pro/comptabilite`);
    assert.ok(await b.waitText(fr.business.ledger.views.annual, 20_000), 'the annual closing view');
    await b.clickWhere(`e => e.getAttribute('role') === 'tab' && e.textContent.includes(${JSON.stringify(fr.business.ledger.views.annual)})`);
    assert.ok(await b.waitFor("!!document.querySelector('#closing-file')", 'the closing file', 15_000));
    await b.type('#closing-year', String(y));
    assert.ok(await b.waitFor("!!document.querySelector('#closing-precontrol-ok')", 'nothing blocking', 15_000));
    assert.ok(await b.waitText(C.modes.autonome, 5000));
    await b.shot('cloture-precontrole');
    await b.clickWhere("e => e.id === 'closing-submit'");
    assert.ok(await b.waitFor("document.querySelector('#closing-status')?.dataset.status === 'revue'", 'in review', 15_000));
    for (let i = 0; i < 7; i += 1) {
      const li = `#closing-cycles li:nth-child(${i + 1})`;
      await b.type(`${li} input[data-field=conclusion]`, 'Revu, rien à signaler');
      await choose(`${li} select[data-field=state]`, 'fait');
      await b.clickWhere(`e => e.closest(${JSON.stringify(li)}) && e.tagName === 'BUTTON' && e.type === 'submit'`);
      assert.ok(await b.waitFor(`document.querySelector(${JSON.stringify(li)})?.dataset.state === 'fait'`, `cycle ${i + 1}`, 15_000));
    }
    await b.clickWhere("e => e.id === 'closing-approve'");
    assert.ok(await b.waitFor("document.querySelector('#closing-status')?.dataset.status === 'autorise'", 'filing authorised', 15_000));
    assert.equal(await b.ev(`document.querySelector('#closing-visas li[data-visa="1"]').textContent.includes(${JSON.stringify(C.notApplicable)})`), true, 'no professional visa simulated');
    assert.ok(await b.waitFor("!!document.querySelector('#closing-filing')", 'the filing form', 5000));
    await b.shot('cloture-autorisee');
  });

  test('the HR screens: dashboard, employer file, employee file with its alerts', async () => {
    await b.goto(`${site.url}/pro/rh`);
    assert.ok(await b.waitFor("!!document.querySelector('#hr-dashboard')", 'the HR dashboard', 20_000));
    assert.ok(await b.waitFor("!!document.querySelector('#hr-dash-deadlines li')", 'the deadlines', 10_000));
    assert.ok(await b.waitFor("!!document.querySelector('#employer-file-missing')", 'the employer file says what is missing', 10_000));
    assert.ok(await b.waitText(H.filesToComplete.split('{{')[0].trim() || 'dossier', 5000));
    await b.clickWhere("e => e.hasAttribute('data-dossier')");
    assert.ok(await b.waitFor("!!document.querySelector('[data-alerts]')", 'the alerts of the file', 10_000));
    const alerts = await b.ev("document.querySelector('[data-alerts]').dataset.alerts");
    assert.ok(alerts.includes('cddTerms') && alerts.includes('affiliation'), alerts);
    await b.shot('rh-dossier-salarie');
  });

  test('the firm: a mission with its time, the home, and the closing screen with the two visas', async () => {
    const admin = await t.admin();
    const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Cabinet Haddad', kind: 'accounting' } })).body.espace;
    const manager = await t.adult({ name: 'Samir Haddad' });
    await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: manager.email, role: 'manager' } });
    await t.prisma.user.update({ where: { id: manager.id }, data: { spaces: ['particulier', 'cabinet'] } });
    const granted = await t.request('POST', '/fin/entreprise/cabinets/mandats', { user: owner, headers: { 'X-Organisation': org }, json: { spaceId: space.id, documents: true, finance: true, financing: false, filing: true, purpose: 'Révision', consent: true } });
    assert.equal(granted.status, 201, JSON.stringify(granted.body).slice(0, 200));

    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(manager.id), url: site.url, httpOnly: true });
    await b.goto(`${site.url}/cabinet`);
    assert.ok(await b.waitFor("!!document.querySelector('#firm-home')", 'the firm home', 20_000));
    await b.goto(`${site.url}/cabinet/missions`);
    assert.ok(await b.waitFor("!!document.querySelector('#firm-missions-client option[value]:not([value=\"\"])')", 'the client', 20_000));
    await choose('#firm-missions-client', granted.body.mandat.id);
    assert.ok(await b.waitFor("!!document.querySelector('#firm-mission-new')", 'the new mission form', 10_000));
    await b.type('#firm-mission-title', 'Révision 2025');
    await b.type('#firm-mission-fee', '150000');
    await b.clickWhere("e => e.closest('#firm-mission-new') && e.type === 'submit'");
    assert.ok(await b.waitFor("!!document.querySelector('#firm-missions [data-mission]')", 'the mission listed', 15_000));
    await b.shot('cabinet-missions');
    await b.goto(`${site.url}/cabinet/cloture`);
    assert.ok(await b.waitFor("!!document.querySelector('#closing-file')", 'the closing screen of the client', 20_000));
    await b.type('#closing-year', String(y));
    assert.ok(await b.waitFor("document.querySelector('#closing-status')?.dataset.status === 'autorise'", 'the status the holder left', 15_000));
    assert.ok(await b.waitText(C.modes.cabinet, 5000));
    await b.shot('cabinet-cloture');
  });
});
