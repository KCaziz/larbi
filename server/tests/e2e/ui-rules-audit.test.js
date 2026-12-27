import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';

// 2026-12-27, six display rules of the client, checked on every page of every space and public, at 1280 px:
//   R1 a folding section, once open, never keeps the background around it (its start and end must be seen);
//   R2 a table never has the background behind it;
//   R3 the fields (and the buttons) of one row stay on one line, aligned, without any shift;
//   R4 a field label is at most 35 characters (a longer explanation goes behind a « ? »);
//   R5 no content sits on the background of the application: a section has its own (white) background;
//   R6 a title followed, on its line, by buttons or links keeps them on that line;
//   R7 (27/12) a list, a selector or a field of a form keeps its plain background (white): never tinted blue.
// The crawl follows the links of each space, opens every tab and every folded block of a page, and measures.
const DETECT = String.raw`(() => {
  const out = [];
  const main = document.querySelector('main') || document.body;
  const parse = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s || ''); if (!m) return null; const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  // The colour really seen behind an element: its background over its parents', up to an opaque one.
  const seen = (el) => {
    const layers = [];
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      // A gradient or a picture is a background of its own (not the plain colour of the page).
      if (e !== el && getComputedStyle(e).backgroundImage !== 'none' && e !== main && !main.contains(e) === false) return { r: -1000, g: 0, b: 0 };
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a >= 0.99) break; }
    }
    let r = 255, g = 255, b = 255;
    for (let i = layers.length - 1; i >= 0; i -= 1) { const c = layers[i]; r = c.r * c.a + r * (1 - c.a); g = c.g * c.a + g * (1 - c.a); b = c.b * c.a + b * (1 - c.a); }
    return { r: Math.round(r), g: Math.round(g), b: Math.round(b) };
  };
  const same = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 9;
  const shown = (el) => { if (!el || !el.getClientRects().length) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.visibility !== 'hidden' && r.width > 2 && r.height > 2; };
  const sig = (el) => { const one = (e) => e ? e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 3).join('.') : '') : ''; return one(el.parentElement) + ' > ' + one(el); };
  const near = (el) => { for (let e = el; e && e !== main; e = e.parentElement) { const h = e.querySelector(':scope > h2, :scope > h3, :scope > h4, :scope > header h2, :scope > header h3, :scope > legend, :scope > summary'); if (h) return h.innerText.trim().replace(/\s+/g, ' ').slice(0, 70); } return ''; };
  const txt = (el) => (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 90);
  const chain = (el) => { const parts = []; for (let e = el.parentElement; e && e !== main && parts.length < 6; e = e.parentElement) parts.unshift(e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/)[0] : '')); return parts.join(' > '); };
  const add = (rule, el, detail) => out.push({ rule, sig: sig(el), chain: chain(el), section: near(el), text: detail ?? txt(el) });
  const canvas = seen(main);

  // R1: an open folding section on the colour around it.
  for (const d of main.querySelectorAll('details[open]')) if (shown(d) && same(seen(d), seen(d.parentElement))) add('R1', d, txt(d.querySelector('summary') || d).slice(0, 60));
  // R7: a list keeps the background of the fields (white, or the plain field colour of the theme), never a tint.
  const probe = document.createElement('div'); main.appendChild(probe);
  const asRgb = (v) => { probe.style.backgroundColor = v; const c = parse(getComputedStyle(probe).backgroundColor); return c; };
  const plains = ['var(--surface)', 'var(--bg-alt)'].map(asRgb).filter(Boolean);
  probe.remove();
  for (const s of main.querySelectorAll('select')) {
    if (!shown(s) || s.getAttribute('aria-invalid') === 'true') continue;
    const c = parse(getComputedStyle(s).backgroundColor);
    if (c && c.a > 0.5 && !plains.some((p) => same(c, p))) add('R7', s, txt(s.closest('label') || s).slice(0, 60));
  }

  // R2: a table on the colour behind it.
  for (const t of main.querySelectorAll('table')) {
    if (!shown(t)) continue;
    const cell = t.querySelector('tbody td') || t.querySelector('td');
    if (cell && same(seen(cell), seen(t.parentElement))) add('R2', t, near(t) || txt(t).slice(0, 60));
  }

  // R3: the fields / buttons of one row: same line, aligned.
  const isControl = (e) => e.matches('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea');
  const ctrlOf = (child) => (isControl(child) || child.matches('button, a[class*="btn"], a[class*="button"]')) ? child : child.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea');
  for (const box of main.querySelectorAll('*')) {
    // 27/12: the organisation bar keeps its own layout (it may pass to the line), at the user's request.
    if (box.closest('.org-bar')) continue;
    const cs = getComputedStyle(box);
    if (!['flex', 'grid', 'inline-flex', 'inline-grid'].includes(cs.display) || cs.flexDirection === 'column' || !shown(box)) continue;
    const kids = [...box.children].filter(shown);
    const withCtrl = kids.map((k) => ({ k, c: ctrlOf(k) })).filter((x) => x.c && shown(x.c));
    const fields = withCtrl.filter((x) => isControl(x.c));
    const buttons = withCtrl.filter((x) => !isControl(x.c));
    if (fields.length >= 2 || (fields.length >= 1 && buttons.length >= 1)) {
      // rows by the top of the item; inside a row, the controls end at the same height.
      const rows = new Map();
      for (const x of withCtrl) { const top = Math.round(x.k.getBoundingClientRect().top / 6); if (!rows.has(top)) rows.set(top, []); rows.get(top).push(x); }
      for (const row of rows.values()) {
        if (row.length < 2) continue;
        const bottoms = row.map((x) => x.c.getBoundingClientRect().bottom);
        if (Math.max(...bottoms) - Math.min(...bottoms) > 3) add('R3', box, 'décalage : ' + row.map((x) => txt(x.k).slice(0, 28)).join(' | '));
      }
      if (cs.display.includes('flex') && cs.flexWrap !== 'nowrap' && rows.size > 1 && withCtrl.length <= 5) add('R3', box, 'à la ligne : ' + withCtrl.map((x) => txt(x.k).slice(0, 28)).join(' | '));
    } else if (buttons.length >= 2 && cs.display.includes('flex')) {
      const tops = buttons.map((x) => x.c.getBoundingClientRect());
      const minTop = Math.min(...tops.map((r) => r.top));
      if (tops.some((r) => r.top >= minTop + r.height * 0.6)) add('R3', box, 'boutons à la ligne : ' + buttons.map((x) => txt(x.c).slice(0, 24)).join(' | '));
      else { const mids = tops.map((r) => r.top + r.height / 2); if (Math.max(...mids) - Math.min(...mids) > 3) add('R3', box, 'boutons décalés : ' + buttons.map((x) => txt(x.c).slice(0, 24)).join(' | ')); }
    }
  }

  // R4: a field label longer than 35 characters.
  for (const l of main.querySelectorAll('label')) {
    if (!shown(l)) continue;
    // The words of the label itself: its text up to its field or its first block, without its « ? », its tags
    // (facultatif, a unit) and its hints.
    let first = '';
    const walk = (node) => {
      for (const n of node.childNodes) {
        if (n.nodeType === 3) { first += n.textContent; continue; }
        if (n.nodeType !== 1) continue;
        if (n.matches('input, select, textarea, button, .label-hint, .label-tag, [role=note], [role=tooltip], small, .fin-hint, .form-hint, .field-hint, .sr-only') || !shown(n)) continue;
        const d = getComputedStyle(n).display;
        if (n.querySelector('input, select, textarea') || ['block', 'flex', 'grid', 'list-item', 'table'].includes(d)) { if (first.trim()) return true; if (walk(n)) return true; continue; }
        if (walk(n)) return true;
      }
      return false;
    };
    walk(l);
    const words = first.replace(/\s+/g, ' ').replace(/\s*[—-]?\s*\(?(facultatif|optional|اختياري)\)?\s*$/i, '').replace(/\s*\([A-Z]{3}\)\s*$/, '').replace(/[*:\s]+$/, '').trim();
    if (words.length > 35) add('R4', l, words);
  }

  // R5: content (text, fields, tables) sitting on the background of the application.
  const header = main.querySelector('.page-header') || main.querySelector('h1')?.closest('header, div');
  for (const e of main.querySelectorAll('p, li, dd, dt, td, label, blockquote, figcaption, h2, h3, h4')) {
    if (!shown(e) || !txt(e) || (header && header.contains(e)) || e.closest('[role=dialog], .toast, [role=status], nav')) continue;
    if (/^H[234]$/.test(e.tagName)) continue;
    if (same(seen(e), canvas)) add('R5', e, near(e) ? 'section « ' + near(e) + ' »' : txt(e).slice(0, 60));
  }

  // R6: a title and its buttons or links: on one line.
  for (const box of main.querySelectorAll('*')) {
    const cs = getComputedStyle(box);
    if (!cs.display.includes('flex') || cs.flexDirection === 'column' || !shown(box)) continue;
    const kids = [...box.children].filter(shown);
    const title = kids.find((k) => /^H[1-5]$/.test(k.tagName) || k.matches('strong, [class*="title"]'));
    const acts = kids.filter((k) => k !== title && (k.matches('button, a') || (k.querySelector('button, a') && !k.querySelector('input, select, textarea, p, h2, h3, h4') && k.children.length <= 4)));
    if (!title || !acts.length) continue;
    const t = title.getBoundingClientRect();
    if (acts.some((a) => a.getBoundingClientRect().top >= t.bottom - 2)) add('R6', box, txt(title).slice(0, 60) + ' / ' + acts.map((a) => txt(a).slice(0, 24)).join(' | '));
  }
  return JSON.stringify(out);
})()`;

describe('the six display rules on every page', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let owner;
  let manager;
  const orgs = {};
  const found = new Map();
  const pagesSeen = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  before(async () => {
    t = await boot();
    await t.reset();
    owner = await t.adult({ name: 'Amel Haddad', finCurrency: 'DZD', finOnboardedAt: new Date() });
    const publics = ['PUB-01', 'PUB-02', 'PUB-03', 'PUB-04', 'PUB-05', 'PUB-06', 'PUB-07', 'PUB-08', 'PUB-09', 'PUB-10'];
    await t.prisma.user.update({ where: { id: owner.id }, data: { spaces: ['particulier', 'professionnel', 'international'], solutions: publics } });
    for (const p of publics) {
      const made = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: `Entité ${p}`, currency: 'DZD', publicKey: p } });
      assert.ok([200, 201].includes(made.status), JSON.stringify(made.body).slice(0, 200));
      orgs[p] = made.body.entreprise.id;
      await t.request('POST', '/fin/entreprise/projets', { user: owner, headers: { 'X-Organisation': orgs[p] }, json: { name: 'Maison', nature: 'construction', budget: 400_000_000, currency: 'DZD' } });
    }
    const admin = await t.admin();
    const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Cabinet Haddad', kind: 'accounting' } })).body.espace;
    manager = await t.adult({ name: 'Samir Haddad' });
    await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: manager.email, role: 'manager' } });
    await t.prisma.user.update({ where: { id: manager.id }, data: { spaces: ['particulier', 'cabinet'] } });
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1280, height: 1000 });
  });
  after(async () => {
    const list = [...found.values()].sort((x, y) => x.rule.localeCompare(y.rule) || x.page.localeCompare(y.page));
    writeFileSync(path.join(SERVER_DIR, `tests/e2e/screenshots/ui-rules-audit${process.env.UI_THEME === 'dark' ? '-dark' : ''}.json`), JSON.stringify({ pages: pagesSeen, found: list }, null, 2));
    await b?.close();
    site?.stop();
    await t?.close();
  });

  const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
  async function measure(where, label) {
    const items = JSON.parse(await b.ev(DETECT));
    for (const v of items) {
      const key = `${v.rule}|${v.sig}|${v.text}`;
      if (!found.has(key)) found.set(key, { ...v, page: where, vue: label, fois: 1 });
      else found.get(key).fois += 1;
    }
  }
  async function crawl(user, home, storage, limit = 45, roots = null) {
    await b.goto(`${site.url}/a-propos`);
    // UI_THEME=dark measures the dark theme (the light one by default).
    await b.ev(`localStorage.clear(); localStorage.setItem('lang', 'fr'); localStorage.setItem('theme', ${JSON.stringify(process.env.UI_THEME === 'dark' ? 'dark' : 'light')}); ${Object.entries(storage).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join(' ')} true`);
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(user.id), url: site.url, httpOnly: true });
    const inSpace = (p) => (roots ?? [home.split('?')[0].split('/')[1]]).includes(p.split('?')[0].split('/')[1]);
    const seen = new Set();
    const shapes = new Map();
    const queue = [home];
    while (queue.length && seen.size < limit) {
      const at = queue.shift();
      const key = at.split('#')[0];
      const shape = key.replace(UUID, ':id');
      if (seen.has(key) || (shapes.get(shape) ?? 0) >= 1) continue;
      seen.add(key);
      shapes.set(shape, 1);
      await b.goto(`${site.url}${at}`);
      await sleep(600);
      await b.waitFor("!/Chargement/.test(document.body.innerText)", 'loaded', 8000);
      const here = await b.ev('location.pathname + location.search');
      if (!inSpace(here)) continue;
      pagesSeen.push(`${home} › ${here}`);
      await b.ev(`document.querySelectorAll('main details').forEach((d) => { d.open = true; }); true`);
      await sleep(150);
      await measure(here, '');
      const tabs = JSON.parse(await b.ev(`JSON.stringify([...document.querySelectorAll('main [role=tab]')].map((e) => e.textContent.trim()).filter(Boolean))`));
      for (const tab of tabs.slice(0, 14)) {
        if (!(await b.clickWhere(`e => e.getAttribute('role') === 'tab' && e.textContent.trim() === ${JSON.stringify(tab)}`, 1500))) continue;
        await sleep(500);
        await b.waitFor("!/Chargement/.test(document.body.innerText)", 'loaded', 5000);
        await b.ev(`document.querySelectorAll('main details').forEach((d) => { d.open = true; }); true`);
        await measure(here, tab);
      }
      const links = JSON.parse(await b.ev(`JSON.stringify([...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')))`));
      for (const l of links) {
        if (!l || !l.startsWith('/') || l.startsWith('//')) continue;
        const next = l.split('#')[0];
        if (!inSpace(next)) continue;
        if (/\/(nouveau|print|imprimer|deconnexion)(\/|$)/.test(next)) continue;
        if (!seen.has(next) && !queue.includes(next)) queue.push(next);
      }
    }
  }

  const T = { timeout: 25 * 60_000 };
  test('budget space', T, () => crawl(owner, '/app', {}));
  for (const p of ['PUB-01', 'PUB-02', 'PUB-03', 'PUB-04', 'PUB-05', 'PUB-06', 'PUB-07']) {
    test(`pro space, ${p}`, T, () => crawl(owner, '/pro', { 'fincludia.organisation': orgs[p], 'fincludia.organisation.projets': orgs[p] }, 30));
  }
  for (const p of ['PUB-08', 'PUB-09', 'PUB-10']) {
    test(`international space, ${p}`, T, () => crawl(owner, `/international?public=${p}`, { 'fincludia.organisation.international': orgs[p] }, 30, ['international', 'diaspora', 'micro-importation', 'commerce-international']));
  }
  test('project space', T, () => crawl(owner, '/projets', { 'fincludia.organisation.projets': orgs['PUB-06'] }));
  test('firm space', T, () => crawl(manager, '/cabinet', {}));

  test('no page breaks the six rules', () => {
    assert.ok(pagesSeen.length > 20, `only ${pagesSeen.length} pages crawled`);
    const list = [...found.values()];
    assert.equal(list.length, 0, `\n${list.slice(0, 80).map((v) => `- ${v.rule} ${v.page}${v.vue ? ` [${v.vue}]` : ''} « ${v.section} » ${v.text} (${v.sig})`).join('\n')}`);
  });
});
