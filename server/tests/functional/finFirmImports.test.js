import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// ECR-0332 (R60-19): the accounting firm uses the import assistant of its client, under mandate, for the accounting entries only.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

describe('ECR-0332 — imports of the client, by the firm', () => {
  test('the external accountant checks entries under mandate; other types and a missing mandate are refused', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Kaci', currency: 'DZD', publicKey: 'PUB-06' } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const businessId = created.body.entreprise.id;
    const headers = { 'X-Organisation': businessId };
    const accountant = await t.adult();
    const member = await t.prisma.finOrganizationMember.create({ data: { businessId, userId: accountant.id, email: accountant.email, role: 'accountant_external', status: 'active', acceptedAt: new Date() } });
    const call = (path, json) => t.request('POST', `/fin/entreprise/imports${path}`, { user: accountant, headers, json });
    const entries = { type: 'ecritures', correspondance: { journal: 0, piece: 1, date: 2, compte: 3, debit: 4, credit: 5 }, lignes: [['OD', '1', '2026-01-05', '512', '1000', '0']] };

    // No mandate: nothing is reachable.
    assert.equal((await call('/verifier', entries)).status, 403);

    await t.prisma.finOrganizationMandate.create({ data: { businessId, memberId: member.id, scope: 'finance', purpose: 'Tenue 2026', startsAt: new Date() } });
    const view = await t.request('GET', '/fin/entreprise/imports', { user: accountant, headers });
    assert.equal(view.status, 200);
    assert.deepEqual(view.body.types.filter((x) => x.autorise).map((x) => x.type), ['ecritures']);
    assert.equal((await call('/verifier', entries)).status, 200);
    const tiers = await call('/verifier', { type: 'tiers', correspondance: { nom: 0, type: 1 }, lignes: [['Atlas', 'client']] });
    assert.equal(tiers.status, 403);
    assert.equal(tiers.body.error.details.reason, 'importTypeNotAllowed');
  });
});
