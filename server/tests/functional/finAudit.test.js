import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { PDF } from '../helpers/fixtures.js';

// 2026-12-22 — F2, the statutory auditors' space (CAC): verified quality, appointment, incompatibility, read-only access, the file.

let t;
let prisma;
before(async () => {
  t = await boot();
  ({ prisma } = await import('../../src/config/prisma.js'));
});
beforeEach(() => t.reset());
after(() => t.close());

const PRO = { 'X-Espace': 'professionnel' };
const audit = (space, rest = '') => `/fin/partenaire/espaces/${space.id}/audit${rest}`;
const form = (fields, withFile = true) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  if (withFile) f.append('file', new Blob([PDF], { type: 'application/pdf' }), 'rapport.pdf');
  return f;
};

async function auditor({ verify = true } = {}) {
  const admin = await t.admin();
  const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Commissariat Hamidi', kind: 'audit' } })).body.espace;
  const manager = await t.adult();
  await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: manager.email, role: 'manager' } });
  await t.request('POST', audit(space, '/qualite'), { user: manager, json: { ref: 'CAC-0457' } });
  if (verify) {
    const pending = (await t.request('GET', '/admin/partenaires/qualites', { user: admin })).body.qualites;
    await t.request('POST', `/admin/partenaires/qualites/${pending[0].id}`, { user: admin, json: { approve: true } });
  }
  return { admin, space, manager };
}
async function company(name = 'Atelier Kaci') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name, currency: 'DZD', publicKey: 'PUB-06' } });
  return { owner, as: { ...PRO, 'X-Organisation': created.body.entreprise.id }, org: created.body.entreprise };
}
const appoint = (c, a, assemblyAt = '2026-06-30') => t.request('POST', '/fin/entreprise/commissaires', { user: c.owner, headers: c.as, json: { spaceId: a.space.id, assemblyAt } });
const accept = (a, id) => t.request('POST', audit(a.space, `/clients/${id}/reponse`), { user: a.manager, json: { accept: true } });

describe('F2 — statutory auditors', () => {
  test('F2a — the space stays closed until the administration verifies the quality; the directory lists only verified auditors', async () => {
    const a = await auditor({ verify: false });
    const home = (await t.request('GET', audit(a.space), { user: a.manager })).body;
    assert.equal(home.ouvert, false);
    assert.equal(home.moi.verifiee, false);
    const c = await company();
    assert.deepEqual((await t.request('GET', '/fin/entreprise/commissaires', { user: c.owner, headers: c.as })).body.annuaire, [], 'an unverified auditor is not offered');
    assert.equal((await appoint(c, a)).status, 409, 'and cannot be appointed');
    // the other kinds of members are refused too
    assert.equal((await t.request('POST', audit(a.space, '/clients/00000000-0000-4000-8000-000000000000/reponse'), { user: a.manager, json: { accept: true } })).status, 403);
    assert.equal((await t.request('GET', audit(a.space), { user: await t.adult() })).status, 404, 'a stranger does not even see the space');
    const pending = (await t.request('GET', '/admin/partenaires/qualites', { user: a.admin })).body.qualites;
    await t.request('POST', `/admin/partenaires/qualites/${pending[0].id}`, { user: a.admin, json: { approve: true } });
    assert.equal((await t.request('GET', audit(a.space), { user: a.manager })).body.ouvert, true);
    assert.equal((await t.request('GET', '/fin/entreprise/commissaires', { user: c.owner, headers: c.as })).body.annuaire.length, 1);
  });

  test('F2b — three financial years from the general meeting; nothing readable before the auditor accepts; revocable', async () => {
    const a = await auditor();
    const c = await company();
    const made = await appoint(c, a);
    assert.equal(made.status, 201);
    const id = made.body.nomination.id;
    assert.equal(made.body.nomination.exercices, 3);
    assert.equal((await appoint(c, a)).status, 409, 'one statutory auditor at a time');
    assert.equal((await t.request('GET', audit(a.space, `/clients/${id}/lecture/balance`), { user: a.manager })).status, 404, 'no reading before the acceptance');
    const ok = await accept(a, id);
    assert.equal(ok.status, 200);
    assert.equal(ok.body.nomination.enVigueur, true);
    assert.equal(String(ok.body.nomination.debut).slice(0, 10), '2026-06-30');
    assert.equal(String(ok.body.nomination.fin).slice(0, 10), '2029-06-29', 'three years, less a day');
    assert.equal((await accept(a, id)).status, 409, 'answered once');
    assert.equal((await t.request('GET', audit(a.space, `/clients/${id}/lecture/balance`), { user: a.manager })).status, 200);
    const out = await t.request('POST', `/fin/entreprise/commissaires/${id}/retrait`, { user: c.owner, headers: c.as, json: { reason: 'Fin de la mission' } });
    assert.equal(out.status, 200);
    assert.equal(out.body.nomination.statut, 'revoked');
    assert.equal((await t.request('GET', audit(a.space, `/clients/${id}/lecture/balance`), { user: a.manager })).status, 404, 'revoked: closed again');
  });

  test('F2c — a statutory auditor cannot also keep the accounts or file the returns of the client, either way round', async () => {
    const a = await auditor();
    const admin = a.admin;
    // a firm that shares the auditor's manager
    const firm = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Cabinet Benali', kind: 'accounting' } })).body.espace;
    await t.request('POST', `/admin/partenaires/espaces/${firm.id}/membres`, { user: admin, json: { email: a.manager.email, role: 'manager' } });
    const c = await company();
    const mandate = (finance) => t.request('POST', '/fin/entreprise/cabinets/mandats', { user: c.owner, headers: c.as, json: { spaceId: firm.id, documents: true, finance, financing: false, purpose: 'Tenue 2026', consent: true, filing: false } });
    // (1) the firm already keeps the books: the appointment is refused
    assert.equal((await mandate(true)).status, 201);
    const refused = await appoint(c, a);
    assert.equal(refused.status, 409);
    assert.equal(refused.body.error.details.reason, 'incompatibleAuditor');
    // (2) the other way round, on another client: the auditor is appointed first, then the firm is refused the books
    const d = await company('Menuiserie Saadi');
    assert.equal((await appoint(d, a)).status, 201);
    const reverse = await t.request('POST', '/fin/entreprise/cabinets/mandats', { user: d.owner, headers: d.as, json: { spaceId: firm.id, documents: true, finance: true, financing: false, purpose: 'Tenue 2026', consent: true, filing: false } });
    assert.equal(reverse.status, 409);
    // a mandate for documents alone does not keep the books: allowed
    assert.equal((await t.request('POST', '/fin/entreprise/cabinets/mandats', { user: d.owner, headers: d.as, json: { spaceId: firm.id, documents: true, finance: false, financing: false, purpose: 'Pièces', consent: true, filing: false } })).status, 201);
  });

  test('F2d — read-only access and export, every consultation logged; another client stays closed', async () => {
    const a = await auditor();
    const c = await company();
    const id = (await appoint(c, a)).body.nomination.id;
    await accept(a, id);
    for (const what of ['balance', 'ledger', 'statements', 'documents', 'closings', 'journal']) {
      const r = await t.request('GET', audit(a.space, `/clients/${id}/lecture/${what}`), { user: a.manager });
      assert.equal(r.status, 200, what);
      assert.equal(r.body.lectureSeule, true);
    }
    assert.equal((await t.request('GET', audit(a.space, `/clients/${id}/lecture/secret`), { user: a.manager })).status, 404);
    const exported = await t.request('GET', audit(a.space, `/clients/${id}/export`), { user: a.manager });
    assert.equal(exported.status, 200);
    assert.ok(exported.body.balance && exported.body.ecritures && exported.body.etats && exported.body.clotures && exported.body.journal);
    const log = (await t.request('GET', '/fin/entreprise/journal', { user: c.owner, headers: c.as })).body;
    const actions = (log.journal ?? log.lignes ?? log.entries ?? []).map((l) => l.action);
    assert.ok(actions.includes('audit.read'), 'each consultation is logged');
    assert.ok(actions.includes('audit.export'), 'and the export');
    // the auditor of one client does not see another
    const other = await company('Menuiserie Saadi');
    const otherId = (await appoint(other, await auditor())).body.nomination.id;
    assert.equal((await t.request('GET', audit(a.space, `/clients/${otherId}/lecture/balance`), { user: a.manager })).status, 404);
  });

  test('F2f — every attempt to write is refused, and nothing was changed', async () => {
    const a = await auditor();
    const c = await company();
    const id = (await appoint(c, a)).body.nomination.id;
    await accept(a, id);
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const r = await t.request(method, audit(a.space, `/clients/${id}/lecture/ledger`), { user: a.manager, json: { libelle: 'x' } });
      assert.equal(r.status, 403, method);
    }
    assert.equal((await t.request('POST', `/fin/entreprise/comptabilite/ecritures`, { user: a.manager, headers: c.as, json: {} })).status >= 400, true, 'the auditor has no hold on the client’s own routes');
    assert.equal(await prisma.finLedgerEntry.count({ where: { businessId: c.org.id } }), 0);
  });

  test('F2e — the engagement file: the client sees its requests and the report, never the working papers; the report is a file', async () => {
    const a = await auditor();
    const c = await company();
    const id = (await appoint(c, a)).body.nomination.id;
    await accept(a, id);
    const base = audit(a.space, `/clients/${id}/dossier`);
    const add = (fields, withFile = false) => t.request('POST', base, { user: a.manager, body: form(fields, withFile) });
    assert.equal((await add({ kind: 'program', title: 'Programme de travail 2026', body: 'Stocks, créances, trésorerie' })).status, 201);
    assert.equal((await add({ kind: 'finding', title: 'Écart de stock', body: '12 000 DA' })).status, 201);
    const request = (await add({ kind: 'request', title: 'Inventaire physique au 31/12', body: 'Merci de joindre le PV' })).body.point;
    assert.equal((await add({ kind: 'report', title: 'Rapport' }, false)).status, 422, 'the report is filed as a file');
    const report = await add({ kind: 'report', title: 'Rapport général 2026' }, true);
    assert.equal(report.status, 201);
    assert.equal(report.body.point.fichier, true);
    assert.match(report.body.point.empreinte, /^[0-9a-f]{64}$/);
    assert.equal((await t.request('GET', base, { user: a.manager })).body.points.length, 4, 'the auditor sees all of it');
    const seen = (await t.request('GET', `/fin/entreprise/commissaires/${id}/dossier`, { user: c.owner, headers: c.as })).body.points;
    assert.deepEqual(seen.map((p) => p.type).sort(), ['report', 'request'], 'the client does not see the programme nor the points raised');
    const answered = await t.request('POST', `/fin/entreprise/commissaires/${id}/dossier/${request.id}/reponse`, { user: c.owner, headers: c.as, body: form({ response: 'PV joint, inventaire du 31/12' }, true) });
    assert.equal(answered.status, 201);
    assert.equal(answered.body.point.statut, 'answered');
    assert.equal(answered.body.point.fichierReponse, true);
    assert.equal((await t.request('POST', `/fin/entreprise/commissaires/${id}/dossier/${request.id}/reponse`, { user: c.owner, headers: c.as, body: form({ response: 'encore' }, false) })).status, 409, 'answered once');
    const closed = await t.request('POST', `${base}/${request.id}/cloture`, { user: a.manager });
    assert.equal(closed.body.point.statut, 'closed');
    // the files come back, to the right side only
    assert.equal((await t.request('GET', `${base}/${report.body.point.id}/fichier`, { user: a.manager })).status, 200);
    assert.equal((await t.request('GET', `/fin/entreprise/commissaires/${id}/dossier/${report.body.point.id}/fichier`, { user: c.owner, headers: c.as })).status, 200);
    const stranger = await company('Menuiserie Saadi');
    assert.equal((await t.request('GET', `/fin/entreprise/commissaires/${id}/dossier`, { user: stranger.owner, headers: stranger.as })).status, 404);
  });
});
