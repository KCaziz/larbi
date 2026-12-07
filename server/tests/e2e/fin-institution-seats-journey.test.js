import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// ECR-0143 (2026-12-07): offers and places of an institution in the browser — the administrator publishes an
// offer, the institution buys places (an invoice), gives them to a cohort, the administrator records the
// payment, the places are in force.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const S = fr.partnerPortal.seats;
const A = fr.adminPartners.seats;

describe('offers and places of an institution, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let admin;
  let manager;
  const ids = {};

  const nbsp = (s) => s.replace(/[  ]/g, ' ');
  const text = async () => nbsp(await b.ev('document.body.textContent'));
  const button = (label) => b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(label)}`);
  const typeIn = (selector, value) =>
    b.ev(`(() => { const i = document.querySelector('${selector}'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  const as = async (user) => {
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(user.id), url: site.url, httpOnly: true });
  };

  before(async () => {
    t = await boot();
    await t.reset();
    admin = await t.admin();
    manager = await t.adult({ name: 'Nadia Institution', finOnboardedAt: new Date() });
    const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Université de Béjaïa', kind: 'institution', licences: 0, anonymityThreshold: 2 } })).body.espace;
    ids.space = space.id;
    await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: manager.email } });
    const base = `/fin/partenaire/espaces/${space.id}`;
    const program = (await t.request('POST', `${base}/programmes`, { user: manager, json: { name: 'Gestion', startsAt: '2026-11-01', milestones: [] } })).body.programme;
    await t.request('POST', `${base}/programmes/${program.id}/cohortes`, { user: manager, json: { name: 'Promo 1' } });
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1100 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev("localStorage.setItem('lang', 'fr'); true");
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('the administrator publishes an offer; the institution buys places and gives them to a cohort', async () => {
    await as(admin);
    await b.goto(`${site.url}/admin/partenaires`);
    assert.ok(await b.waitFor("!!document.querySelector('#partners-tab-seats')", 'the seats part', 20_000));
    await b.ev("document.querySelector('#partners-tab-seats').click(); true");
    assert.ok(await b.waitText(A.noOffer, 15_000));
    await typeIn('#seat-offer-name', 'Parcours gestion');
    await typeIn('#seat-offer-price', '15000');
    await button(A.createOffer);
    assert.ok(await b.waitText(A.offerCreated, 15_000));

    await as(manager);
    await b.goto(`${site.url}/app/partenaire`);
    assert.ok(await b.waitText(S.title, 20_000));
    assert.ok(await b.waitText(S.empty, 10_000), 'nothing bought: the action and some help');
    await button(S.buy);
    assert.ok(await b.waitFor("!!document.querySelector('#seats-places')", 'the purchase form', 10_000));
    await typeIn('#seats-places', '3');
    await typeIn('#seats-contract', 'CONV-2026-12');
    await typeIn('#seats-responsible', 'Nadia Haddad');
    assert.ok(await b.waitFor("document.body.textContent.replace(/[\\u00a0\\u202f]/g, ' ').includes('45 000')", 'the total shown', 10_000));
    await b.ev("document.querySelector('#seats-places').scrollIntoView({ block: 'center' }); true");
    await b.shot('institution-seats-buy');
    await button(S.order);
    assert.ok(await b.waitText(S.bought, 15_000));
    assert.ok(await b.waitText(S.statuses.invoiced, 10_000));

    await b.ev("(() => { const i = [...document.querySelectorAll('.seats-invoice input[type=number]')][0]; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '2'); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()");
    await button(S.allocate);
    assert.ok(await b.waitText(S.allocated, 15_000));
    assert.ok(await b.waitText('Promo 1 : 2 places', 10_000));
  });

  test('the administrator records the payment; the places are in force', async () => {
    await as(admin);
    await b.goto(`${site.url}/admin/partenaires`);
    assert.ok(await b.waitFor("!!document.querySelector('#partners-tab-seats')", 'the seats part', 20_000));
    await b.ev("document.querySelector('#partners-tab-seats').click(); true");
    assert.ok(await b.waitText('Université de Béjaïa', 15_000));
    await b.ev("document.querySelector('#seats-admin-invoices').scrollIntoView({ block: 'start' }); true");
    await b.shot('institution-seats-admin');
    await button(A.markPaid);
    assert.ok(await b.waitText(A.paid, 15_000));

    await as(manager);
    await b.goto(`${site.url}/app/partenaire`);
    assert.ok(await b.waitText(S.statuses.inForce, 20_000));
    const page = await text();
    assert.ok(!/partnerPortal\.seats\.|adminPartners\.seats\.|\{\{/.test(page), 'no raw key nor placeholder on screen');
    await b.ev("document.querySelector('#seats-title').scrollIntoView({ block: 'start' }); true");
    await b.shot('institution-seats-in-force');
    await b.ev("document.querySelector('#seats-invoices').scrollIntoView({ block: 'start' }); true");
    await b.shot('institution-seats-invoices');
    const v = (await t.request('GET', `/fin/partenaire/espaces/${ids.space}/places`, { user: manager })).body;
    assert.deepEqual([v.synthese.placesEnVigueur, v.synthese.attribuees, v.achats[0].montant], [3, 2, 4_500_000]);
  });
});
