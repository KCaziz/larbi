import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// R60-66 — a sweep of the WHOLE enterprise space: for each public, the owner then one other role open every
// tab; each tab must show a real screen (no JavaScript error, no HTTP error, no raw key, no undefined/NaN/{{,
// no error screen, no horizontal overflow). Every problem is collected, then listed at the end.
const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const NAMESPACES = new Set(Object.keys(fr));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DA = (n) => n * 100;

export function sweep(name, publics, otherRole) {
  describe(`enterprise space sweep — ${name}`, { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
    let t;
    let site;
    let b;
    const problems = [];
    let visits = 0;

    before(async () => {
      t = await boot();
      await t.reset();
      site = await startSite(t.baseUrl);
      b = await Browser.launch({ width: 1280, height: 1000 });
    });
    after(async () => {
      writeFileSync(path.join(SERVER_DIR, `tests/e2e/screenshots/sweep-${name}.json`), JSON.stringify({ visits, problems }, null, 2));
      await b?.close();
      site?.stop();
      await t?.close();
    });

    async function look() {
      const found = [];
      const text = (await b.ev('document.body.innerText')).replace(/[\u00a0\u202f]/g, ' ');
      const raw = text.split('\n').map((l) => l.trim()).filter((l) => /^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9_]+)+$/.test(l) && NAMESPACES.has(l.split('.')[0]));
      if (raw.length) found.push(`clé non traduite : ${raw.slice(0, 3).join(', ')}`);
      const inline = text.match(/\b(business|profitability|freshness|firm|common)\.[a-zA-Z]+\.[a-zA-Z.]+/);
      if (inline) found.push(`clé dans le texte : ${inline[0]}`);
      for (const bad of ['undefined', 'NaN', '{{', '[object Object]', 'Invalid Date']) if (text.includes(bad)) found.push(`affiche « ${bad} » : …${text.slice(Math.max(0, text.indexOf(bad) - 60), text.indexOf(bad) + 20).replace(/\s+/g, ' ')}…`);
      if (/unexpected application error|something went wrong|une erreur est survenue/i.test(text)) found.push('écran d’erreur');
      if ((await b.ev('document.documentElement.scrollWidth - window.innerWidth')) > 2) found.push('débordement horizontal');
      // R60-67 (the client: the spaces are closed to one another): nothing in the page leads to the project space.
      const out = await b.ev("[...document.querySelectorAll('main a[href]')].map(a => a.getAttribute('href')).filter(h => /^\\/(fr\\/|en\\/|ar\\/)?projets(\\/|$|\\?)/.test(h))");
      if (out.length) found.push(`lien vers l’espace Projets : ${[...new Set(out)].slice(0, 3).join(', ')}`);
      return found;
    }

    async function visitTabs(label, home) {
      await b.goto(`${site.url}${home}`);
      const ok = await b.waitFor("document.querySelectorAll('[id^=business-tab-]').length > 0", 'the tabs', 25_000);
      if (!ok) {
        const where = await b.ev('location.pathname + location.search');
        const seen = (await b.ev('document.body.innerText')).replace(/\s+/g, ' ').slice(0, 260);
        await b.shot(`sweep-${label.replace(/[^a-zA-Z0-9-]+/g, '_')}-notabs`);
        problems.push({ label, found: ['aucun onglet : l’espace ne s’ouvre pas', `adresse ${where}`, `écran : ${seen}`, ...b.badResponses.slice(0, 3), ...b.jsErrors.slice(0, 2)] });
        b.jsErrors.length = 0;
        b.badResponses.length = 0;
        return;
      }
      const ids = await b.ev("[...document.querySelectorAll('[id^=business-tab-]')].map(e => e.id)");
      for (const id of [...new Set(ids)]) {
        visits += 1;
        b.jsErrors.length = 0;
        b.badResponses.length = 0;
        const clicked = await b.waitFor(`(() => { const e = document.getElementById(${JSON.stringify(id)}); if (!e) return false; e.click(); return true; })()`, id, 10_000);
        if (!clicked) {
          problems.push({ label: `${label} › ${id}`, found: ['onglet introuvable après rechargement'] });
          continue;
        }
        // Let the screen load: wait until no loading indicator is left (at most 10 s).
        await sleep(400);
        await b.waitFor("!/Chargement/.test(document.body.innerText)", 'loaded', 10_000);
        await sleep(300);
        let found = await look();
        for (let retry = 0; found.length && retry < 2; retry += 1) {
          await sleep(1200);
          found = await look();
        }
        if (b.jsErrors.length) found.push(`erreur JavaScript : ${b.jsErrors.slice(0, 2).join(' || ').slice(0, 300)}`);
        const bad = b.badResponses.filter((r) => !/^401 \/api\/(auth\/me|fin\/notifications\/non-lues)/.test(r));
        if (bad.length) found.push(`réponse serveur en erreur : ${[...new Set(bad)].slice(0, 4).join(', ')}`);
        if (/Chargement/.test(await b.ev('document.body.innerText'))) found.push('reste en « Chargement » plus de 10 s');
        if (found.length) {
          problems.push({ label: `${label} › ${id.replace('business-tab-', '')}`, found });
          await b.shot(`sweep-${label.replace(/[^a-zA-Z0-9-]+/g, '_')}-${id.replace('business-tab-', '')}`);
        }
      }
    }

    for (const publicKey of publics) {
      test(`${publicKey}: the owner, then a ${otherRole}, open every tab`, { timeout: 15 * 60_000 }, async () => {
        const owner = await t.adult({ name: `Titulaire ${publicKey}`, finCurrency: 'DZD', finOnboardedAt: new Date() });
        const other = await t.adult({ name: `Membre ${publicKey}`, finCurrency: 'DZD', finOnboardedAt: new Date() });
        const org = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: `Organisation ${publicKey}`, currency: 'DZD', publicKey } });
        assert.equal(org.status, 201, JSON.stringify(org.body).slice(0, 200));
        const orgId = org.body.entreprise.id;
        const call = (method, p, json) => t.request(method, `/fin/entreprise${p}`, { user: owner, headers: { 'X-Organisation': orgId }, json });
        // A little real data, so the screens show figures and not only their empty state.
        const client = await call('POST', '/tiers', { kind: 'client', name: 'Société Atlas' });
        if (client.status === 201) {
          await call('POST', '/documents', { docType: 'invoice', kind: 'sale', contactId: client.body.tiers.id, label: 'Vente', issuedAt: new Date().toISOString(), currency: 'DZD', lines: [{ label: 'Prestation', quantity: 2, unitPrice: DA(15_000) }] });
        }
        await t.prisma.finOrganizationMember.create({ data: { businessId: orgId, userId: other.id, email: other.email, role: otherRole, status: 'active', acceptedAt: new Date() } });

        await b.goto(`${site.url}/a-propos`);
        // Each public starts from a clean browser: the previous account's choices must not carry over.
        const intl = ['PUB-08', 'PUB-09', 'PUB-10'].includes(publicKey);
        const home = intl ? `/international?public=${publicKey}` : '/pro';
        await b.ev(`localStorage.clear(); sessionStorage.clear(); localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation${intl ? '.international' : ''}', ${JSON.stringify(orgId)}); true`);
        for (const [user, who] of [[owner, 'owner'], [other, otherRole]]) {
          await b.clearCookies();
          await b.send('Network.setCookie', { name: 'session', value: t.signSession(user.id), url: site.url, httpOnly: true });
          await visitTabs(`${publicKey}-${who}`, home);
        }
      });
    }

    test('no problem found on any tab', () => {
      assert.ok(visits > 0, 'no tab was visited');
      assert.equal(problems.length, 0, `\n${problems.map((p) => `- ${p.label}: ${p.found.join(' | ')}`).join('\n')}`);
    });
  });
}
