import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { boot } from '../helpers/server.js';
import { totpAt } from '../../src/utils/totp.js';
import { checkWebhookUrl, signPayload } from '../../src/services/finFirmApi.service.js';
import { computeAbc } from '../../src/services/finCostModel.service.js';

// complement 3, the parts finished for 0.8.0 (2026-12-19): the ABC method, the firm's API and webhooks, two-factor
// sign-in, the organisation's tasks, the night and holiday hours of payroll, the payslip seal, the firm's fees.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const PRO = { 'X-Espace': 'professionnel' };
const DA = (n) => n * 100;

async function company(publicKey = 'PUB-06', name = 'Atelier Kaci') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name, currency: 'DZD', publicKey } });
  assert.equal(created.status, 201);
  const as = { ...PRO, 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  return { owner, as, org: created.body.entreprise, call };
}

async function firm(roles = ['manager', 'member', 'auditor']) {
  const admin = await t.admin();
  const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Cabinet Benali', kind: 'accounting' } })).body.espace;
  const people = { admin, space };
  for (const role of roles) {
    people[role] = await t.adult();
    assert.equal((await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: people[role].email, role } })).status, 201);
  }
  people.as = (user, method, rest, json) => t.request(method, `/fin/partenaire/espaces/${space.id}/cabinet${rest}`, { user, json });
  return people;
}

const bearer = (secret) => ({ Authorization: `Bearer ${secret}` });

describe('the ABC method (SCF manual 9.3)', () => {
  test('the manual case: 2 000 DA a set-up, 300 DA an order, A 28 000, B 32 000', () => {
    const abc = computeAbc(
      [
        { id: 'A', name: 'A' },
        { id: 'B', name: 'B' },
      ],
      [
        { id: 'R', name: 'Réglages', driver: 'réglage', cost: 24000, usage: { A: 8, B: 4 } },
        { id: 'C', name: 'Commandes', driver: 'commande', cost: 36000, usage: { A: 40, B: 80 } },
      ],
    );
    assert.deepEqual(
      abc.activities.map((a) => a.unitCost),
      [2000, 300],
    );
    assert.deepEqual(
      abc.products.map((p) => p.abc),
      [28000, 32000],
    );
    assert.equal(abc.controls.balanced, true);
    assert.equal(abc.controls.total, 60000);
  });

  test('an activity without driver volume is named, never spread; the model saves its activities', async () => {
    const unbalanced = computeAbc([{ id: 'A', name: 'A' }], [{ id: 'X', name: 'Qualité', driver: 'contrôle', cost: 5000, usage: {} }]);
    assert.equal(unbalanced.controls.balanced, false);
    assert.deepEqual(unbalanced.controls.notCharged, ['X']);
    assert.equal(unbalanced.activities[0].unitCost, null);
    const pmi = await company('PUB-07', 'PMI Kaci');
    const data = {
      products: [{ id: 'A', name: 'A', produced: 10, sold: 10, price: 100, materials: 100, labour: 100 }],
      centres: [],
      activities: [{ id: 'R', name: 'Réglages', driver: 'réglage', cost: 600, usage: { A: 3 } }],
      reconciliation: { nonIncorporables: 0, supplementaires: 0, autresDifferences: 0 },
    };
    const saved = await pmi.call('PUT', '/analytique/couts-complets?annee=2026', { version: 0, data });
    assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 300));
    assert.equal(saved.body.calcul.abc.products[0].abc, 600);
    const wrong = await pmi.call('PUT', '/analytique/couts-complets?annee=2026', { version: saved.body.version, data: { ...data, activities: [{ id: 'R', name: 'R', driver: 'r', cost: 1, usage: { Z: 1 } }] } });
    assert.equal(wrong.body.error.details.reason, 'unknownProduct');
  });
});

describe("the firm's API — same rights as the screen, scoped tokens, immediate revocation", () => {
  test('a token reads the clients under mandate; client B without mandate does not exist; scopes are enforced', async () => {
    const f = await firm();
    const a = await company('PUB-06', 'Client A');
    const b = await company('PUB-06', 'Client B');
    assert.equal((await a.call('POST', '/cabinets/mandats', { spaceId: f.space.id, documents: true, finance: true, financing: false, purpose: 'Tenue', consent: true })).status, 201);
    const created = await f.as(f.manager, 'POST', '/api/jetons', { name: 'ERP', scopes: ['entities', 'entries.read', 'entries.write', 'trial-balance'], days: 30 });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));
    const secret = created.body.secret;
    assert.match(secret, /^fcp_/);
    const listed = (await f.as(f.manager, 'GET', '/api/jetons')).body.jetons;
    assert.equal(listed.length, 1);
    assert.equal(JSON.stringify(listed).includes(secret), false, 'the token is never shown again');

    assert.equal((await t.request('GET', '/v1/cabinet/entities')).status, 401, 'no token');
    assert.equal((await t.request('GET', '/v1/cabinet/entities', { headers: bearer('fcp_wrong') })).status, 401);
    const entities = await t.request('GET', '/v1/cabinet/entities', { headers: bearer(secret) });
    assert.equal(entities.status, 200);
    assert.deepEqual(
      entities.body.entities.map((e) => e.name),
      ['Client A'],
    );
    assert.equal((await t.request('GET', `/v1/cabinet/entities/${b.org.id}/journal-entries`, { headers: bearer(secret) })).status, 404, 'client A does not see B');
    assert.equal((await t.request('GET', `/v1/cabinet/entities/${a.org.id}/accounts`, { headers: bearer(secret) })).body.error.details.reason, 'scopeMissing');
    const balance = await t.request('GET', `/v1/cabinet/entities/${a.org.id}/trial-balance`, { headers: bearer(secret) });
    assert.equal(balance.status, 200, JSON.stringify(balance.body).slice(0, 300));

    // « Écritures entrantes à valider »; « import doublon » refused.
    const entry = { journal: 'OD', date: '2026-03-01', label: 'Import ERP', externalId: 'ERP-1', lines: [{ account: '512', debit: DA(1000) }, { account: '101', credit: DA(1000) }] };
    const sent = await t.request('POST', `/v1/cabinet/entities/${a.org.id}/journal-entries`, { headers: bearer(secret), json: entry });
    assert.equal(sent.status, 201, JSON.stringify(sent.body).slice(0, 300));
    assert.equal(sent.body.entry.status, 'draft');
    assert.equal(sent.body.entry.source, 'api');
    const twice = await t.request('POST', `/v1/cabinet/entities/${a.org.id}/journal-entries`, { headers: bearer(secret), json: entry });
    assert.equal(twice.status, 409);
    assert.equal(twice.body.error.details.reason, 'duplicateEntry');
    const drafts = (await a.call('GET', '/compta/ecritures?status=draft')).body;
    assert.equal((drafts.ecritures ?? drafts).length, 1, 'the organisation sees the draft to validate');

    // « Révocation immédiate ».
    const id = listed[0].id;
    assert.equal((await f.as(f.manager, 'DELETE', `/api/jetons/${id}`)).status, 200);
    assert.equal((await t.request('GET', '/v1/cabinet/entities', { headers: bearer(secret) })).status, 401);
  });

  test('an auditor gets no write token; a revoked mandate closes the client to the token', async () => {
    const f = await firm();
    const a = await company('PUB-06', 'Client A');
    const mandate = (await a.call('POST', '/cabinets/mandats', { spaceId: f.space.id, documents: true, finance: true, financing: false, purpose: 'Tenue', consent: true })).body.mandat;
    assert.equal((await f.as(f.auditor, 'POST', '/api/jetons', { name: 'Audit', scopes: ['entries.write'] })).status, 403);
    const secret = (await f.as(f.manager, 'POST', '/api/jetons', { name: 'ERP', scopes: ['entities', 'periods'] })).body.secret;
    assert.equal((await t.request('GET', `/v1/cabinet/entities/${a.org.id}/periods`, { headers: bearer(secret) })).status, 200);
    assert.equal((await a.call('DELETE', `/cabinets/mandats/${mandate.id}`)).status, 200);
    assert.equal((await t.request('GET', `/v1/cabinet/entities/${a.org.id}/periods`, { headers: bearer(secret) })).status, 404, 'mandate revoked');
    assert.equal((await t.request('GET', '/v1/cabinet/entities', { headers: bearer(secret) })).body.entities.length, 0);
  });

  test('webhooks: https and public addresses only, manager only, signature reproducible', async () => {
    const f = await firm();
    for (const url of ['http://example.com/hook', 'https://localhost/hook', 'https://127.0.0.1/hook', 'https://10.0.0.5/hook', 'https://user:pw@example.com/hook']) {
      await assert.rejects(checkWebhookUrl(url), (err) => ['webhookUrlInvalid', 'webhookUrlPrivate'].includes(err.details?.reason), url);
    }
    assert.equal((await f.as(f.member, 'GET', '/api/webhooks')).status, 403);
    const refused = await f.as(f.manager, 'POST', '/api/webhooks', { url: 'https://192.168.1.4/hook', events: ['entry.validated'] });
    assert.equal(refused.body.error.details.reason, 'webhookUrlPrivate');
    const signature = signPayload('whsec_test', '{"a":1}', 1700000000);
    assert.equal(signature, signPayload('whsec_test', '{"a":1}', 1700000000));
    assert.match(signature, /^t=1700000000,v1=[0-9a-f]{64}$/);
    assert.notEqual(signature, signPayload('whsec_other', '{"a":1}', 1700000000));
  });
});

describe('two-factor sign-in', () => {
  test('turned on with a code; then the sign-in asks for it; a firm requiring it closes to members without it', async () => {
    const person = await t.adult();
    await t.prisma.user.update({ where: { id: person.id }, data: { passwordHash: await bcrypt.hash('motdepasse12', 4) } });
    const setup = await t.request('POST', '/auth/mfa/preparer', { user: person, json: {} });
    assert.equal(setup.status, 200, JSON.stringify(setup.body).slice(0, 200));
    const code = () => totpAt(setup.body.secret, Math.floor(Date.now() / 30000));
    assert.equal((await t.request('POST', '/auth/mfa/activer', { user: person, json: { code: '000000' === code() ? '111111' : '000000' } })).status, 422);
    assert.equal((await t.request('POST', '/auth/mfa/activer', { user: person, json: { code: code() } })).status, 200);
    const without = await t.request('POST', '/auth/login', { json: { email: person.email, password: 'motdepasse12' } });
    assert.equal(without.status, 401);
    assert.equal(without.body.error.details.reason, 'mfaRequired');
    const withCode = await t.request('POST', '/auth/login', { json: { email: person.email, password: 'motdepasse12', code: code() } });
    assert.equal(withCode.status, 200, JSON.stringify(withCode.body).slice(0, 200));

    const f = await firm(['manager', 'member']);
    assert.equal((await f.as(f.manager, 'PUT', '/securite', { requireMfa: true })).body.error.details.reason, 'mfaOwnFirst');
    await t.prisma.user.update({ where: { id: f.manager.id }, data: { mfaEnabledAt: new Date(), mfaSecret: setup.body.secret } });
    assert.equal((await f.as({ ...f.manager, mfaEnabledAt: new Date() }, 'PUT', '/securite', { requireMfa: true })).status, 200);
    assert.equal((await f.as(f.member, 'GET', '')).body.error.details.reason, 'mfaRequiredByFirm');
  });
});

describe("the organisation's tasks", () => {
  test('created, moved with their version, done, deleted', async () => {
    const c = await company();
    const created = await c.call('POST', '/taches', { title: 'Ouvrir le compte bancaire', owner: 'Gérant', dueAt: '2026-12-31' });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));
    const task = created.body.taches[0];
    const list = (await c.call('GET', '/taches')).body;
    assert.equal(list.taches.length, 1);
    const moved = await c.call('PUT', `/taches/${task.id}`, { version: task.version, status: 'done' });
    assert.equal(moved.status, 200, JSON.stringify(moved.body).slice(0, 300));
    assert.equal((await c.call('PUT', `/taches/${task.id}`, { version: task.version, status: 'todo' })).status, 409, 'stale version');
    assert.equal((await c.call('DELETE', `/taches/${task.id}`)).status, 200);
    assert.equal((await c.call('GET', '/taches')).body.taches.length, 0);
  });
});

describe("the firm's fees in its own books", () => {
  test('invoicing needs the firm books first', async () => {
    const f = await firm(['manager']);
    const c = await company();
    const mandateId = (await c.call('POST', '/cabinets/mandats', { spaceId: f.space.id, documents: true, finance: true, financing: false, purpose: 'Tenue', consent: true })).body.mandat.id;
    const mission = await f.as(f.manager, 'POST', '/missions', { mandateId, kind: 'tenue', title: 'Tenue 2026', feeMode: 'forfait', feeAmount: DA(50000) });
    assert.equal(mission.status, 201, JSON.stringify(mission.body).slice(0, 300));
    const refused = await f.as(f.manager, 'POST', `/missions/${mission.body.mission.id}/facturer`, {});
    assert.equal(refused.body.error.details.reason, 'noFirmBooks');
    const own = await company('PUB-06', 'Cabinet Benali SARL');
    await t.prisma.finOrganizationMember.updateMany({ where: { businessId: own.org.id, userId: own.owner.id }, data: { userId: f.manager.id } });
    assert.equal((await f.as(f.manager, 'PUT', '/livres', { businessId: own.org.id })).status, 200);
    const invoiced = await f.as(f.manager, 'POST', `/missions/${mission.body.mission.id}/facturer`, {});
    assert.equal(invoiced.status, 201, JSON.stringify(invoiced.body).slice(0, 300));
    assert.equal((await f.as(f.manager, 'POST', `/missions/${mission.body.mission.id}/facturer`, {})).body.error.details.reason, 'nothingToInvoice');
  });
});
