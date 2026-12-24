import '../helpers/setup-env.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// Audit intransigeant des espaces (2026-12-03) : chacun ne voit et ne fait que
// ce que son rôle, le public de son organisation et la fenêtre ouverte permettent.
//
//   O1  un rôle sans lecture financière (RH, magasinier, comptable externe sans
//       mandat) ne voit jamais un montant ni une pièce de l'organisation ;
//   O2  un rôle ne modifie que ce que son rôle permet (lecteur : rien) ;
//   O3  un module absent du public de l'organisation est fermé (une profession
//       libérale n'a ni stock, ni RH, ni paie, ni commerce international, ni projets) ;
//   O4  la fenêtre ouverte (X-Public) ne fait jamais prendre l'organisation d'une autre fenêtre ;
//   S1  espace partagé : un « lecteur » ne modifie rien ; un membre retiré ne voit plus rien.

const MARK = 'ZZRL';
const AMOUNT = '7777700';

function walk(stack, prefix, out) {
  for (const layer of stack) {
    if (layer.route) {
      for (const method of Object.keys(layer.route.methods)) out.push({ method: method.toUpperCase(), path: (prefix + layer.route.path).replace(/(.)\/$/, '$1') });
    } else if (layer.name === 'router' && layer.handle?.stack) {
      const src = layer.regexp.source;
      const mount = src === '^\\/?(?=\\/|$)' ? '' : src.replace('^\\/', '/').replace('\\/?(?=\\/|$)', '').replace(/\\\//g, '/');
      walk(layer.handle.stack, prefix + mount, out);
    }
  }
}
function scopedModels(key) {
  const schema = readFileSync(path.resolve('prisma/schema.prisma'), 'utf8');
  return schema
    .split(/\nmodel /)
    .slice(1)
    .filter((block) => new RegExp(`\\n\\s+${key}\\s+String`).test(block))
    .map((block) => block.split(/\s/)[0])
    .map((name) => name[0].toLowerCase() + name.slice(1));
}

let t;
let routes;
let owner;
let org;
let liberal;
const people = {};
const UUID0 = '00000000-0000-4000-8000-000000000000';
const ids = {};

before(async () => {
  t = await boot({ subscribers: true });
  await t.reset();
  owner = await t.adult({ name: 'Patronne' });
  const ok = async (user, method, p, json, headers) => {
    const res = await t.request(method, p, { user, json, headers });
    assert.ok(res.status < 400, `${method} ${p} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  org = (await ok(owner, 'POST', '/fin/entreprise', { name: `${MARK} PME`, currency: 'DZD', publicKey: 'PUB-06' })).entreprise;
  const H = { 'X-Organisation': org.id };
  const call = (method, p, json) => ok(owner, method, `/fin/entreprise${p}`, json, H);
  ids.contact = (await call('POST', '/tiers', { kind: 'client', name: `${MARK} client` })).tiers.id;
  ids.document = (await call('POST', '/documents', { docType: 'invoice', kind: 'sale', contactId: ids.contact, label: `${MARK} facture`, issuedAt: new Date(Date.now() - 86_400_000).toISOString(), currency: 'DZD', lines: [{ label: `${MARK} ligne`, quantity: 1, unitPrice: Number(AMOUNT) }] })).document.id;
  ids.item = (await call('POST', '/stock/articles', { name: 'Article', unit: 'u' })).article.id;
  for (const role of ['finance_manager', 'accountant_internal', 'accountant_external', 'collaborator', 'project_manager', 'storekeeper', 'hr_manager', 'reader']) {
    const person = await t.adult({ name: role, email: `${role}@roles.example.com` });
    const invited = await call('POST', '/membres', { email: person.email, role });
    const memberId = invited.member?.id ?? invited.membre?.id ?? invited.invitation?.id;
    await ok(person, 'POST', `/fin/entreprise/invitations/${memberId}/accepter`, {});
    people[role] = person;
  }
  // The same owner's second organisation: a liberal profession (no stock, HR, payroll, trade, projects).
  liberal = (await ok(owner, 'POST', '/fin/entreprise', { name: 'Cabinet libéral', currency: 'DZD', publicKey: 'PUB-01' })).entreprise;
  const { createApp } = await import('../../src/app.js');
  routes = [];
  walk(createApp()._router.stack, '', routes);
  routes = routes.filter((r) => r.path.startsWith('/api/fin/entreprise'));
});
after(() => t.close());

const fill = (p) =>
  p
    .split('/')
    .map((part, index, parts) => {
      if (!part.startsWith(':')) return part;
      const word = parts[index - 1];
      if (part.startsWith(':answer')) return 'accepter';
      if (part.startsWith(':step')) return 'emettre';
      return { documents: ids.document, tiers: ids.contact, articles: ids.item }[word] ?? UUID0;
    })
    .join('/');
const junk = { reason: 'Essai', label: 'Pirate', name: 'Pirate', value: 1, amount: 1, archived: true };

async function fingerprint(businessId) {
  const out = {};
  for (const delegate of scopedModels('businessId')) {
    try {
      out[delegate] = JSON.stringify(await t.prisma[delegate].findMany({ where: { businessId } }));
    } catch {
      /* not filterable that way */
    }
  }
  return out;
}

// What each role may change, by table (the journal of the organisation records every action). SRV-0005 (24/12): a journal
// line writes its durable event in the same statement (finOutboxEvent) — it is part of the journal, never a change of data.
const MAY_WRITE = {
  reader: /^(finOrganizationJournal|finOutboxEvent)$/,
  accountant_external: /^(finOrganizationJournal|finOutboxEvent)$/,
  hr_manager: /^(finOrganizationJournal|finOutboxEvent|.*(Employee|Absence|Leave|Hr|Staff|Contract|Personnel|Payroll|Pay).*)$/i,
  storekeeper: /^(finOrganizationJournal|finOutboxEvent|.*(Stock|Item|Lot|Contact).*)$/i,
};

describe('Espaces professionnels — rôles, publics, fenêtres', () => {
  test('O1 O2 — chaque rôle, sur chaque route de l’espace professionnel', async () => {
    const problems = [];
    for (const role of Object.keys(people)) {
      const person = people[role];
      let reference = await fingerprint(org.id);
      for (const route of routes) {
        const res = await t.request(route.method, fill(route.path).replace(/^\/api/, ''), { user: person, headers: { 'X-Organisation': org.id }, json: route.method === 'GET' ? undefined : junk });
        const text = JSON.stringify(res.body ?? '');
        if (['hr_manager', 'storekeeper', 'accountant_external'].includes(role) && res.status < 400 && (text.includes(`${MARK} facture`) || text.includes(AMOUNT))) {
          problems.push(`O1 ${role} ${route.method} ${route.path} → ${res.status} voit une pièce ou un montant`);
        }
        if (route.method !== 'GET' && MAY_WRITE[role]) {
          const now = await fingerprint(org.id);
          const changed = Object.keys(now).filter((key) => now[key] !== reference[key] && !MAY_WRITE[role].test(key));
          if (changed.length > 0) problems.push(`O2 ${role} ${route.method} ${route.path} → ${res.status} a modifié ${changed.join(', ')}`);
          reference = now;
        }
      }
    }
    assert.deepEqual(problems, [], `\n${problems.join('\n')}`);
  });

  test('O3 — une profession libérale n’ouvre aucun module hors de son public', async () => {
    // Not in the list: « lots-factures » (invoice financing, the funding module a liberal
    // profession has) and « commerce/references » (fixed reference lists, no data of anybody).
    // R42 (2026-12-09): the projects are open to every public (their own space) — no longer closed here.
    const closed = /^\/api\/fin\/entreprise\/(stock|rh|personnel|paie|operations|commerce\/(?!references)|patrimoine|validation)(\/|$)/;
    const problems = [];
    for (const route of routes.filter((r) => closed.test(r.path))) {
      const res = await t.request(route.method, fill(route.path).replace(/^\/api/, ''), { user: owner, headers: { 'X-Organisation': liberal.id }, json: route.method === 'GET' ? undefined : junk });
      if (res.status < 400) problems.push(`O3 ${route.method} ${route.path} → ${res.status} pour une profession libérale`);
    }
    assert.deepEqual(problems, [], `\n${problems.join('\n')}`);
  });

  test('O4 — la fenêtre PMI ne prend jamais l’organisation PME', async () => {
    const problems = [];
    for (const p of ['/fin/entreprise/tableau-de-bord', '/fin/entreprise/documents', '/fin/entreprise/tiers', '/fin/entreprise/stock']) {
      const res = await t.request('GET', p, { user: owner, headers: { 'X-Espace': 'professionnel', 'X-Public': 'PUB-07' } });
      const text = JSON.stringify(res.body ?? '');
      if (text.includes(MARK) || text.includes(AMOUNT)) problems.push(`O4 GET ${p} dans la fenêtre PMI → ${res.status} montre l’organisation PME`);
    }
    assert.deepEqual(problems, [], `\n${problems.join('\n')}`);
  });
});

describe('Espaces partagés — lecteur et membre retiré', () => {
  test('S1 — un lecteur ne modifie rien ; un membre retiré ne voit plus rien', async () => {
    const a = await t.adult({ name: `${MARK} Ali` });
    const viewer = await t.adult({ name: 'Vera' });
    const gone = await t.adult({ name: 'Gaston' });
    const ok = async (user, method, p, json) => {
      const res = await t.request(method, `/fin${p}`, { user, json });
      assert.ok(res.status < 400, `${method} ${p} → ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      return res.body;
    };
    const space = (await ok(a, 'POST', '/espaces', { kind: 'flatshare', label: `${MARK} coloc`, currency: 'DZD' })).space;
    for (const [user, role] of [[viewer, 'viewer'], [gone, 'member']]) {
      const invite = await ok(a, 'POST', `/espaces/${space.id}/invitations`, { role });
      await ok(user, 'POST', '/espaces/rejoindre', { token: invite.token });
    }
    const members = (await ok(a, 'GET', `/espaces/${space.id}/membres`)).membres;
    const me = members.find((m) => m.isMe).id;
    const goneId = members.find((m) => m.userId === gone.id || m.name === 'Gaston')?.id;
    const expense = (await ok(a, 'POST', `/espaces/${space.id}/depenses`, { label: `${MARK} courses`, value: 90_000, occurredAt: new Date(Date.now() - 86_400_000).toISOString(), splitMode: 'equal', payerId: me, participants: [{ memberId: me }] })).expense;
    await ok(a, 'DELETE', `/espaces/${space.id}/membres/${goneId}`, {});

    const spaceRoutes = (await import('../../src/app.js')).createApp;
    const all = [];
    walk(spaceRoutes()._router.stack, '', all);
    const mine = all.filter((r) => /^\/api\/fin\/espaces\/:id(\/|$)/.test(r.path));
    const spaceRows = async () => {
      const out = {};
      for (const delegate of scopedModels('spaceId')) {
        try {
          out[delegate] = JSON.stringify(await t.prisma[delegate].findMany({ where: { spaceId: space.id } }));
        } catch {
          /* skip */
        }
      }
      return out;
    };
    const target = (p) => p.replace(':id', space.id).replace(':expenseId', expense.id).replace(/:[a-zA-Z]+(\([^)]*\))?/g, UUID0);
    const problems = [];
    let reference = await spaceRows();
    for (const route of mine) {
      for (const [who, user] of [['lecteur', viewer], ['membre retiré', gone]]) {
        if (who === 'lecteur' && route.method === 'GET') continue;
        const res = await t.request(route.method, target(route.path).replace(/^\/api/, ''), { user, json: route.method === 'GET' ? undefined : { ...junk, token: 'x'.repeat(20) } });
        if (who === 'membre retiré' && res.status < 400) problems.push(`S1 membre retiré ${route.method} ${route.path} → ${res.status}`);
        if (who === 'membre retiré' && JSON.stringify(res.body ?? '').includes(MARK)) problems.push(`S1 membre retiré ${route.method} ${route.path} voit les données de l’espace`);
        if (route.method !== 'GET') {
          const now = await spaceRows();
          const changed = Object.keys(now).filter((key) => now[key] !== reference[key]);
          // Leaving the space is the only change a viewer may make (to itself).
          const allowed = who === 'lecteur' && /quitter|mon-partage|mon-nom/.test(route.path);
          if (changed.length > 0 && !allowed) problems.push(`S1 ${who} ${route.method} ${route.path} → ${res.status} a modifié ${changed.join(', ')}`);
          reference = now;
        }
      }
    }
    assert.deepEqual(problems, [], `\n${problems.join('\n')}`);
  });
});
