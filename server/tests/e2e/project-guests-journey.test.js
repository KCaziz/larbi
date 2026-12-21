import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// 2026-12-22 — test.txt D9, PRT-032 / PRT-019, in a real browser: the owner invites an independent controller to one
// project; the controller opens the link with no account, declares his independence, refuses one proof, accepts the
// other, files a report; the owner reads the result. The financer's link returns a status and grants nothing.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const C = (n) => Math.round(n * 100);

describe('the guests of a project, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  let call;
  let project;
  let secret;
  let financerSecret;

  before(async () => {
    t = await boot();
    await t.reset();
    owner = await t.adult({ name: 'Karim Diaspora', finCurrency: 'DZD', finOnboardedAt: new Date() });
    const org = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Projets Kabylie', currency: 'DZD', publicKey: 'PUB-10' } })).body.entreprise.id;
    call = (method, p, json) => t.request(method, `/fin/entreprise${p}`, { user: owner, headers: { 'X-Organisation': org }, json });
    project = (await call('POST', '/projets', { name: 'Maison Tizi Ouzou', nature: 'construction', budget: C(4_000_000), currency: 'DZD', fundsConfirmed: C(1_000_000) })).body.projet;
    await call('POST', `/projets/${project.id}/depenses`, { label: 'Fondations', supplier: 'Entreprise A', amount: C(500_000), currency: 'DZD', spentAt: '2026-11-01T00:00:00.000Z', proofRef: 'FAC-1' });
    await call('POST', `/projets/${project.id}/depenses`, { label: 'Murs', supplier: 'Entreprise B', amount: C(300_000), currency: 'DZD', spentAt: '2026-11-15T00:00:00.000Z', proofRef: 'FAC-2' });
    secret = (await call('POST', `/projets/${project.id}/invites`, { role: 'controller', name: 'Cabinet Contrôle', organisation: 'Audit Alger', purpose: 'Vérifier les preuves', validityDays: 30, consent: true })).body.secret;
    financerSecret = (await call('POST', `/projets/${project.id}/invites`, { role: 'financer', name: 'Banque Atlas', purpose: 'Étude du financement', validityDays: 30, consent: true })).body.secret;
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1300, height: 1800 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(org)}); true`);
    await b.clearCookies();
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  const setNative = (selector, value, proto = 'HTMLInputElement') =>
    b.ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; Object.getOwnPropertyDescriptor(${proto}.prototype, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event(${proto === 'HTMLSelectElement' ? "'change'" : "'input'"}, { bubbles: true })); return true; })()`);

  test('the controller, with no account: independence first, a proof refused with a note, the other accepted, the report filed', async () => {
    const G = fr.guestPublic;
    await b.goto(`${site.url}/invitation-projet/${secret}`);
    assert.ok(await b.waitFor("!!document.querySelector('#project-guest-page')", 'the guest page', 25_000));
    let text = await b.ev("document.querySelector('#project-guest-page').textContent");
    assert.ok(text.includes('Maison Tizi Ouzou'));
    assert.ok(text.includes(G.noCertification), 'no certification is said');
    assert.equal(await b.ev("!!document.querySelector('#guest-expenses')"), false, 'the proofs wait for the declaration of independence');

    assert.ok(await setNative('#gp-declaration', 'Je déclare n’avoir aucun lien avec le propriétaire du projet ni avec ses fournisseurs.', 'HTMLTextAreaElement'));
    assert.ok(await b.ev("(() => { document.querySelector('#guest-independence button[type=submit]').click(); return true; })()"));
    assert.ok(await b.waitFor("!!document.querySelector('#guest-expenses')", 'the proofs after the declaration', 10_000));
    assert.equal(await b.ev("document.querySelectorAll('#guest-expenses [data-expense]').length"), 2);

    // The first proof: refused, with a note. The second: accepted.
    const rows = await b.ev("[...document.querySelectorAll('#guest-expenses [data-expense]')].map((r) => r.dataset.expense)");
    await b.ev(`(() => { const row = document.querySelector('[data-expense="${rows[0]}"]'); const sel = row.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, 'reject'); sel.dispatchEvent(new Event('change', { bubbles: true })); const input = row.querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Facture sans NIF du fournisseur'); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await b.ev(`document.querySelector('[data-expense="${rows[0]}"] button[type=submit]').click()`);
    assert.ok(await b.waitFor(`document.querySelector('[data-expense="${rows[0]}"]')?.textContent.includes(${JSON.stringify(G.decisionKind.reject)}) && document.querySelector('[data-expense="${rows[0]}"]').textContent.includes('Facture sans NIF')`, 'the refusal shown', 10_000));
    await b.ev(`document.querySelector('[data-expense="${rows[1]}"] button[type=submit]').click()`);
    assert.ok(await b.waitFor(`document.querySelector('[data-expense="${rows[1]}"]')?.textContent.includes(${JSON.stringify(G.decisionKind.accept)})`, 'the acceptance shown', 10_000));

    // A conform report is refused while a proof is refused; with reservations it is filed.
    await b.ev("(() => { document.querySelector('#guest-report button[type=submit]').click(); return true; })()");
    assert.ok(await b.waitFor(`document.querySelector('#project-guest-page .form-error')?.textContent.includes(${JSON.stringify(G.error.proofsNotAllAccepted)})`, 'the conform report refused', 10_000));
    assert.ok(await setNative('#gp-report', 'reserves', 'HTMLSelectElement'));
    assert.ok(await b.ev("(() => { document.querySelector('#guest-report button[type=submit]').click(); return true; })()"));
    assert.ok(await b.waitFor(`document.querySelector('#project-guest-page')?.textContent.includes(${JSON.stringify(G.reportDone)})`, 'the report filed', 10_000));
    await b.shot('invite-controleur');

    const list = (await call('GET', `/projets/${project.id}/invites`)).body.invites.find((g) => g.role === 'controller');
    assert.deepEqual(list.verification, { accepted: 1, rejected: 1, correction: 0, undecided: 0 });
    assert.equal(list.rapport.statut, 'reserves');
  });

  test('the financer, with no account: reads the project without the suppliers and returns a status', async () => {
    const G = fr.guestPublic;
    await b.goto(`${site.url}/invitation-projet/${financerSecret}`);
    assert.ok(await b.waitFor("!!document.querySelector('#guest-status')", 'the status form', 25_000));
    const text = await b.ev("document.querySelector('#project-guest-page').textContent");
    assert.ok(text.includes(G.noGrant), 'no grant by the platform');
    assert.equal(text.includes('Entreprise A'), false, 'no supplier shown to a financer');
    assert.ok(await setNative('#gp-status', 'decided_outside', 'HTMLSelectElement'));
    assert.ok(await b.ev("(() => { document.querySelector('#guest-status button[type=submit]').click(); return true; })()"));
    assert.ok(await b.waitFor(`document.querySelector('#project-guest-page')?.textContent.includes(${JSON.stringify(G.statusDone)})`, 'the status sent', 10_000));
    await b.shot('invite-financeur');
  });

  test('a revoked link says so; the owner sees both guests in the project', async () => {
    const G = fr.guestPublic;
    const first = (await call('GET', `/projets/${project.id}/invites`)).body.invites.find((g) => g.role === 'financer');
    await call('DELETE', `/projets/${project.id}/invites/${first.id}`);
    await b.goto(`${site.url}/invitation-projet/${financerSecret}`);
    assert.ok(await b.waitFor(`document.body.textContent.includes(${JSON.stringify(G.expired)})`, 'the revoked link', 25_000));

    await b.send('Network.setCookie', { name: 'session', value: t.signSession(owner.id), url: site.url, httpOnly: true });
    await b.goto(`${site.url}/projets/tableau-de-bord?projet=${project.id}`);
    assert.ok(await b.waitFor("!!document.querySelector('#project-guests')", 'the guests panel in the project', 30_000));
    assert.ok(await b.waitFor("document.querySelector('#project-guests').textContent.includes('Banque Atlas')", 'the guest list', 20_000));
    await b.ev("document.querySelector('#project-guests').scrollIntoView()");
    const panel = await b.ev("document.querySelector('#project-guests').textContent");
    assert.ok(panel.includes('Cabinet Contrôle'), 'the controller is listed');
    assert.ok(panel.includes(fr.business.guests.status.revoque), 'the revoked financer says so');
    await b.shot('projet-invites');
  });
});
