import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// ECR-0075 (2026-12-07): clients and their « carnet de dettes » — credit limit, approval, reminders, concentration.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Épicerie', currency: 'DZD', publicKey: 'PUB-05' } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const businessId = created.body.entreprise.id;
  const headers = { 'X-Organisation': businessId };
  const as = (user) => (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });
  const call = as(owner);
  const ok = async (method, path, json, who = call) => {
    const res = await who(method, path, json);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  const collaborator = await t.adult();
  await t.prisma.finOrganizationMember.create({ data: { businessId, userId: collaborator.id, email: collaborator.email, role: 'collaborator', status: 'active', acceptedAt: new Date() } });
  return { owner, businessId, call, ok, staff: as(collaborator) };
}

const sale = (contactId, amount, extra = {}) => ({ kind: 'sale', contactId, label: 'Marchandises', issuedAt: day(-1), dueAt: day(29), amountExcl: amount, taxAmount: 0, currency: 'DZD', ...extra });

describe('ECR-0075 — credit limit and approval', () => {
  test('a sale on credit beyond the limit needs an approval from an allowed role; a cash sale never', async () => {
    const { ok, call, staff, businessId } = await setUp();
    assert.equal((await staff('POST', '/tiers', { kind: 'client', name: 'Hamid', creditLimit: 100_000 })).body.error.details.reason, 'creditApprovalForbidden');
    assert.equal((await call('POST', '/tiers', { kind: 'supplier', name: 'Grossiste', creditLimit: 1 })).body.error.details.reason, 'clientOnly');
    const hamid = (await ok('POST', '/tiers', { kind: 'client', name: 'Hamid', category: 'particulier', creditLimit: 100_000 })).tiers;
    assert.equal(hamid.creditLimit, 100_000);

    await ok('POST', '/documents', sale(hamid.id, 80_000));
    const refused = await staff('POST', '/documents', sale(hamid.id, 30_000));
    assert.equal(refused.status, 422);
    assert.deepEqual([refused.body.error.details.reason, refused.body.error.details.encours, refused.body.error.details.apres], ['creditLimitExceeded', 80_000, 110_000]);
    assert.equal((await staff('POST', '/documents', sale(hamid.id, 30_000, { approbationPlafond: true }))).body.error.details.reason, 'creditApprovalForbidden');
    await ok('POST', '/documents', sale(hamid.id, 30_000, { reglement: { receivedAt: day(-1) } }), staff);
    const approved = (await ok('POST', '/documents', sale(hamid.id, 30_000, { approbationPlafond: true }))).document;
    const trace = await t.prisma.finOrganizationJournal.findFirst({ where: { businessId, action: 'customer.creditApproved' } });
    assert.equal(trace.details.document, approved.id);

    const draft = (await ok('POST', '/documents', sale(hamid.id, 5_000, { draft: true }), staff)).document;
    assert.equal((await staff('POST', `/documents/${draft.id}/emettre`, {})).body.error.details.reason, 'creditLimitExceeded');
    await ok('POST', `/documents/${draft.id}/emettre`, { approbationPlafond: true });
  });
});

describe('ECR-0075 — what clients owe, reminders, concentration', () => {
  test('outstanding, lateness, limit state, concentration; a client reminder notifies its next action', async () => {
    const { ok, call, staff, owner } = await setUp();
    const hamid = (await ok('POST', '/tiers', { kind: 'client', name: 'Hamid', creditLimit: 100_000 })).tiers;
    const salima = (await ok('POST', '/tiers', { kind: 'client', name: 'Salima', category: 'revendeur' })).tiers;
    const late = (await ok('POST', '/documents', sale(hamid.id, 90_000, { issuedAt: day(-45), dueAt: day(-30) }))).document;
    await ok('POST', `/documents/${late.id}/reglements`, { value: 10_000, receivedAt: day(-20), currency: 'DZD' });
    await ok('POST', '/documents', sale(salima.id, 20_000));
    await ok('POST', '/documents', sale(null, 5_000));

    const view = await ok('GET', '/clients');
    const h = view.clients.find((c) => c.id === hamid.id);
    assert.deepEqual([h.encours, h.retard, h.retardMaxJours, h.etatPlafond, h.utilisation, h.aRelancer], [80_000, 80_000, 30, 'proche', 80, true]);
    assert.equal(view.clients.find((c) => c.id === salima.id).etatPlafond, 'sansPlafond');
    assert.equal(view.totaux.encours, 100_000);
    assert.deepEqual(view.concentration.premier, { id: hamid.id, nom: 'Hamid', part: 80 });
    assert.deepEqual(view.sansClient, { encours: 5_000, factures: 1 });

    assert.equal((await staff('POST', `/clients/${salima.id}/rappels`, { channel: 'telephone' })).status, 201);
    await ok('POST', `/clients/${hamid.id}/rappels`, { channel: 'visite', sentAt: day(-3), nextActionAt: day(-1), note: 'Promet de payer' });
    const again = await ok('GET', '/clients');
    assert.equal(again.clients.find((c) => c.id === hamid.id).aRelancer, false);
    const notes = await t.prisma.finNotification.findMany({ where: { userId: owner.id, type: 'client_followup' } });
    assert.equal(notes.length, 1, '« Retard selon politique : rappel »');
    await ok('GET', '/clients');
    assert.equal(await t.prisma.finNotification.count({ where: { userId: owner.id, type: 'client_followup' } }), 1, 'once');

    const sheet = await ok('GET', `/clients/${hamid.id}`);
    assert.equal(sheet.facturesOuvertes[0].resteDu, 80_000);
    assert.equal(sheet.paiements[0].montant, 10_000);
    assert.deepEqual([sheet.rappels[0].portee, sheet.rappels[0].montant], ['client', 80_000]);
    assert.equal(sheet.disponible, 20_000);

    assert.equal((await call('PATCH', `/clients/${hamid.id}`, { version: 99, creditLimit: 50_000 })).status, 412);
    assert.equal((await staff('PATCH', `/clients/${hamid.id}`, { version: sheet.client.version, creditLimit: 50_000 })).body.error.details.reason, 'creditApprovalForbidden');
    await ok('PATCH', `/clients/${hamid.id}`, { version: sheet.client.version, category: 'professionnel' }, staff);
    const lowered = (await ok('PATCH', `/clients/${hamid.id}`, { version: sheet.client.version + 1, creditLimit: 50_000 })).client;
    assert.equal(lowered.creditLimit, 50_000);
    assert.equal((await ok('GET', '/clients')).totaux.depassements, 1);

    const csv = await call('GET', '/clients/export');
    assert.equal(csv.status, 200);
    assert.match(csv.text, /Plafond dépassé/);
    assert.equal((await call('POST', `/clients/${salima.id}/rappels`, { channel: 'sms', sentAt: day(0), nextActionAt: day(-2) })).body.error.details.reason, 'datesOutOfOrder');
  });
});
