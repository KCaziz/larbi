import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';
import { PDF } from '../helpers/fixtures.js';

// 2026-12-20 — the firm RECEIVES its clients' files (complement 3, « 02 Espace cabinet »), in a real browser: the
// firm invites a company, the company accepts (giving the mandate itself), deposits a piece with its file and writes;
// the firm sees the deposit on its portfolio, opens the file, reads the vault and answers in the thread.
// The rules themselves: functional/finFirmDossier.test.js.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const F = fr.firm.files;

describe('a firm receives its clients’ files, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  let manager;
  let org;
  let space;
  const dir = mkdtempSync(path.join(tmpdir(), 'firm-e2e-'));
  const pdf = path.join(dir, 'facture-sonelgaz.pdf');
  writeFileSync(pdf, PDF);
  const as = async (user) => {
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(user.id), url: site.url, httpOnly: true });
  };
  const choose = (selector, value) =>
    b.ev(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
  const tick = (selector) => b.ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);

  before(async () => {
    t = await boot();
    await t.reset();
    owner = await t.adult({ name: 'Karim Atelier', finCurrency: 'DZD', finOnboardedAt: new Date() });
    org = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Karim', currency: 'DZD', publicKey: 'PUB-06' } })).body.entreprise.id;
    const vault = await t.request('POST', '/fin/entreprise/coffre', { user: owner, headers: { 'X-Organisation': org }, json: { type: 'juridique', titre: 'Statuts SARL' } });
    assert.equal(vault.status, 201);
    const admin = await t.admin();
    space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Cabinet Haddad', kind: 'accounting' } })).body.espace;
    manager = await t.adult({ name: 'Samir Haddad' });
    await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: manager.email, role: 'manager' } });
    await t.prisma.user.update({ where: { id: manager.id }, data: { spaces: ['particulier', 'cabinet'] } });

    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1200, height: 1500 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(org)}); true`);
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('the firm invites the company by its e-mail', async () => {
    await as(manager);
    await b.goto(`${site.url}/cabinet`);
    assert.ok(await b.waitFor("!!document.querySelector('#firm-invite')", 'the invitation form', 20_000));
    await b.type('#firm-invite input[type=email]', owner.email);
    await b.type('#firm-invite .firm-row label:nth-child(2) input', 'Atelier Karim');
    await b.type('#firm-invite > label input', 'Tenue comptable 2027');
    assert.ok(await b.click(F.invite));
    assert.ok(await b.waitFor("!!document.querySelector('#firm-invite [data-firm-invitation]')", 'the invitation listed', 10_000));
    assert.ok(await b.waitText(F.invitationStatus.pending));
  });

  test('the company accepts, deposits a piece with its file and writes to the firm', async () => {
    await as(owner);
    await b.goto(`${site.url}/pro/equipe`);
    assert.ok(await b.waitFor("!!document.querySelector('#firm-invitations [data-invitation]')", 'the invitation of the firm', 20_000));
    assert.ok(await b.waitText('Cabinet Haddad'));
    assert.ok(await tick('#firm-invitations .firm-invite-consent input'), 'the consent');
    await b.shot('firm-invitation-card');
    assert.ok(await b.click(F.accept));
    assert.ok(await b.waitFor("!!document.querySelector('[data-deposit]')", 'the mandate, with its deposit form', 15_000));

    await b.type('[data-deposit] input[maxlength="200"]', 'Facture SONELGAZ novembre');
    await b.setFiles('[data-deposit] input[type=file]', pdf);
    assert.ok(await b.click(F.deposit));
    assert.ok(await b.waitText(F.depositedByClient, 15_000), 'the piece listed as deposited');
    assert.ok(await b.waitText(fr.firm.pieceStatus.provided));

    // The same file again: stopped, a reason is asked.
    await b.type('[data-deposit] input[maxlength="200"]', 'Facture SONELGAZ novembre');
    await b.setFiles('[data-deposit] input[type=file]', pdf);
    assert.ok(await b.click(F.deposit));
    assert.ok(await b.waitText(F.duplicate.split('(')[0].trim(), 10_000), 'the duplicate is stopped');

    await b.type('[data-thread] textarea', 'Bonjour, voici la facture de novembre.');
    assert.ok(await b.click(F.sendMessage));
    assert.ok(await b.waitFor("!!document.querySelector('[data-thread] [data-side=client]')", 'the message in the thread', 10_000));
    await b.shot('cabinet-client-depot');
  });

  test('the firm sees the deposit, opens the file and the vault, and answers', async () => {
    await as(manager);
    await b.goto(`${site.url}/cabinet`);
    assert.ok(await b.waitText(F.depositedCount_one.replace('{{count}}', '1'), 20_000), 'the portfolio shows the deposit to check');
    await b.goto(`${site.url}/cabinet/pieces`);
    assert.ok(await b.waitText('Facture SONELGAZ novembre', 15_000));
    const piece = await t.prisma.finFirmPiece.findFirst({ where: { origin: 'client' } });
    const file = await b.fetch(`/api/fin/partenaire/espaces/${space.id}/cabinet/pieces/${piece.id}/fichier`);
    assert.equal(file.status, 200);
    assert.deepEqual(file.head.slice(0, 4), [0x25, 0x50, 0x44, 0x46], 'the PDF itself');

    await b.goto(`${site.url}/cabinet/echanges`);
    assert.ok(await b.waitFor("!!document.querySelector('.firm-client-picker select option[value]:not([value=\"\"])')", 'the client', 20_000));
    assert.ok(await choose('.firm-client-picker select', piece.mandateId));
    assert.ok(await b.waitFor("!!document.querySelector('#firm-client-vault [data-vault-doc]')", 'the client vault', 15_000));
    assert.ok(await b.waitText('Statuts SARL'));
    assert.ok(await b.waitText('Bonjour, voici la facture de novembre.'));
    await b.type('[data-thread] textarea', 'Merci, bien reçue.');
    assert.ok(await b.click(F.sendMessage));
    assert.ok(await b.waitFor("!!document.querySelector('[data-thread] [data-side=firm]')", 'the answer of the firm', 10_000));
    await b.shot('cabinet-echanges');
  });

  test('C16 — the portfolio filters by collaborator and year; the firm ends the engagement and the company receives the handover', async () => {
    await as(manager);
    await b.goto(`${site.url}/cabinet`);
    assert.ok(await b.waitText(fr.firm.filters.member, 20_000), 'the collaborator filter');
    assert.ok(await b.waitText(fr.firm.filters.year), 'the financial-year filter');
    assert.ok(await b.waitText(fr.firm.handover.start, 15_000));
    assert.ok(await b.click(fr.firm.handover.start));
    assert.ok(await b.click(fr.firm.handover.confirm));
    assert.ok(await b.waitText('Dossier remis (', 20_000), 'the handover is confirmed');
    await b.shot('cabinet-fin-de-mission');
    const mandate = await t.prisma.finFirmMandate.findFirst({ where: { spaceId: space.id } });
    assert.ok(mandate.revokedAt, 'the rights of the firm are removed');

    await as(owner);
    await b.goto(`${site.url}/pro/equipe`);
    assert.ok(await b.waitFor("!!document.querySelector('#firm-handovers li')", 'the handover of the firm, on the company side', 20_000));
    assert.ok(await b.waitText('Cabinet Haddad'));
    await b.shot('entreprise-remise-dossier');
    const remise = await t.prisma.finFirmHandover.findFirst({ where: { mandateId: mandate.id } });
    const file = await b.fetch(`/api/fin/entreprise/cabinets/remises/${remise.id}`);
    assert.equal(file.status, 200);
    assert.equal(file.head[0], 0x7b, 'the export is a JSON document');
  });
});
