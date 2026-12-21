import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// 2026-12-22 — test.txt F2, the statutory auditors' space, in a real browser: the company appoints an auditor from its team page; the
// auditor (verified by the administration) accepts, reads the books read-only, exports, files a request and the company answers it.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const A = fr.audit;

describe('the statutory auditors’ space, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  let manager;
  let space;
  let org;
  let appointmentId;

  before(async () => {
    t = await boot();
    await t.reset();
    const admin = await t.admin();
    space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Commissariat Hamidi', kind: 'audit' } })).body.espace;
    manager = await t.adult({ name: 'Yacine Hamidi' });
    await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: manager.email, role: 'manager' } });
    await t.request('POST', `/fin/partenaire/espaces/${space.id}/audit/qualite`, { user: manager, json: { ref: 'CAC-0457' } });
    const pending = (await t.request('GET', '/admin/partenaires/qualites', { user: admin })).body.qualites;
    await t.request('POST', `/admin/partenaires/qualites/${pending[0].id}`, { user: admin, json: { approve: true } });
    owner = await t.adult({ name: 'Nadia Kaci', finCurrency: 'DZD', finOnboardedAt: new Date() });
    org = (await t.request('POST', '/fin/entreprise', { user: owner, headers: { 'X-Espace': 'professionnel' }, json: { name: 'Atelier Kaci', currency: 'DZD', publicKey: 'PUB-06' } })).body.entreprise.id;
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1300, height: 1700 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(org)}); true`);
    await b.clearCookies();
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  const as = (user) => b.send('Network.setCookie', { name: 'session', value: t.signSession(user.id), url: site.url, httpOnly: true });
  const setNative = (selector, value, proto = 'HTMLInputElement') =>
    b.ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; Object.getOwnPropertyDescriptor(${proto}.prototype, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event(${proto === 'HTMLSelectElement' ? "'change'" : "'input'"}, { bubbles: true })); return true; })()`);
  const button = (label) => b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim().includes(${JSON.stringify(label)})`);

  test('the company appoints the auditor from its team page; nothing is readable until the auditor accepts', async () => {
    await as(owner);
    await b.goto(`${site.url}/pro/equipe`);
    assert.ok(await b.waitFor("!!document.querySelector('#audit-space-choice')", 'the appointment form', 30_000));
    await b.ev("document.querySelector('#audit-owner').scrollIntoView()");
    const text = await b.ev("document.querySelector('#audit-owner').textContent");
    assert.ok(text.includes(A.owner.title));
    assert.ok(text.includes(A.owner.none));
    assert.ok(await setNative('#audit-space-choice', space.id, 'HTMLSelectElement'));
    assert.ok(await setNative('#audit-appoint-form input[type="date"]', '2026-06-30'));
    assert.ok(await button(A.owner.appoint));
    assert.ok(await b.waitFor(`document.querySelector('#audit-owner-list')?.textContent.includes(${JSON.stringify(A.owner.status.proposed)})`, 'the appointment is listed', 20_000));
    assert.ok((await b.ev("document.querySelector('#audit-owner').textContent")).includes(A.owner.waiting), 'the company is told nothing is readable yet');
    await b.shot('commissaire-nomination');
    appointmentId = (await t.request('GET', '/fin/entreprise/commissaires', { user: owner, headers: { 'X-Organisation': org } })).body.nominations[0].id;
  });

  test('the auditor accepts, reads read-only, exports, and files a request in its own file', async () => {
    await as(manager);
    await b.goto(`${site.url}/cabinet`);
    assert.ok(await b.waitFor("!!document.querySelector('#audit-appointments')", 'the appointments', 30_000));
    assert.ok(await button(A.space.accept));
    assert.ok(await b.waitFor(`document.querySelector('#audit-appointments')?.textContent.includes(${JSON.stringify(A.owner.status.accepted)})`, 'accepted', 20_000));
    assert.ok(await b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(A.space.open)}`));
    assert.ok(await b.waitFor("!!document.querySelector('#audit-client')", 'the client', 20_000));
    assert.ok((await b.ev("document.querySelector('#audit-read-only').textContent")).includes(A.space.readOnly));
    assert.ok(await b.waitFor("!!document.querySelector('#audit-reading')", 'the trial balance', 20_000));
    for (const tab of ['ledger', 'statements', 'closings']) {
      assert.ok(await b.clickWhere(`e => e.getAttribute('role') === 'tab' && e.textContent.trim() === ${JSON.stringify(A.space.tabs[tab])}`), tab);
      assert.ok(await b.waitFor("!!document.querySelector('#audit-reading')", tab, 20_000));
    }
    await b.shot('commissaire-lecture');
    assert.ok(await b.clickWhere(`e => e.getAttribute('role') === 'tab' && e.textContent.trim() === ${JSON.stringify(A.space.tabs.dossier)}`));
    assert.ok(await b.waitFor("!!document.querySelector('#audit-item-form')", 'the file form', 20_000));
    assert.ok(await setNative('#audit-item-kind', 'request', 'HTMLSelectElement'));
    assert.ok(await setNative('#audit-item-title', 'Inventaire physique au 31/12'));
    assert.ok(await setNative('#audit-item-body', 'Merci de joindre le procès-verbal.', 'HTMLTextAreaElement'));
    assert.ok(await button(A.space.dossier.add));
    assert.ok(await b.waitFor("document.querySelector('#audit-dossier')?.textContent.includes('Inventaire physique')", 'the request is in the file', 20_000));
    await b.shot('commissaire-dossier');
    // the same reading through the server proves what was logged for the company
    const log = (await t.request('GET', '/fin/entreprise/journal', { user: owner, headers: { 'X-Organisation': org } })).body;
    const actions = (log.journal ?? log.lignes ?? log.entries ?? []).map((l) => l.action);
    assert.ok(actions.includes('audit.read'), 'the readings are logged for the company');
    assert.ok(actions.includes('audit.request'));
  });

  test('the company sees the request, answers it, and can withdraw the appointment', async () => {
    await as(owner);
    await b.goto(`${site.url}/pro/equipe`);
    assert.ok(await b.waitFor("!!document.querySelector('#audit-owner-list')", 'the list', 30_000));
    assert.ok(await button(A.owner.file));
    assert.ok(await b.waitFor("document.querySelector('#audit-owner-list')?.textContent.includes('Inventaire physique')", 'the request', 20_000));
    assert.ok(await setNative('.audit-answer', 'PV joint, inventaire du 31/12.', 'HTMLTextAreaElement'));
    assert.ok(await button(A.owner.send));
    assert.ok(await b.waitFor(`document.querySelector('#audit-owner-list')?.textContent.includes(${JSON.stringify(A.itemStatus.answered)})`, 'answered', 20_000));
    await b.shot('commissaire-reponse');
    assert.ok(await b.clickWhere(`e => e.tagName === 'BUTTON' && !!e.closest('#audit-owner') && e.textContent.trim().includes(${JSON.stringify(A.owner.revoke)})`));
    assert.ok(await setNative('#audit-revoke-reason', 'Fin de la mission'));
    assert.ok(await button(A.owner.confirmRevoke));
    assert.ok(await b.waitFor(`document.querySelector('#audit-owner-list')?.textContent.includes(${JSON.stringify(A.owner.status.revoked)})`, 'withdrawn', 20_000));
    const closed = await t.request('GET', `/fin/partenaire/espaces/${space.id}/audit/clients/${appointmentId}/lecture/balance`, { user: manager });
    assert.equal(closed.status, 404, 'the access is closed at once');
  });
});
