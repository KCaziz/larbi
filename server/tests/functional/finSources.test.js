import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// ECR-0193 (2026-12-07): data sources and synchronisation — origin, last sync, status, incidents, switch off, accesses.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

describe('ECR-0193 — data sources', () => {
  test('sources listed with their state; a switched-off source refuses imports; accesses listed; readers do not see them', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Négoce', currency: 'DZD', publicKey: 'PUB-06' } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const businessId = created.body.entreprise.id;
    const headers = { 'X-Organisation': businessId };
    const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });

    const empty = (await call('GET', '/sources')).body;
    assert.deepEqual(empty.partenaires, [], 'no automatic connection is claimed');
    assert.equal(empty.saisie.pieces, 0);
    const tiersSource = empty.sources.find((s) => s.cle === 'import_tiers');
    assert.deepEqual([tiersSource.fraicheur, tiersSource.actif, tiersSource.modifiable], ['jamais', true, true]);

    await call('POST', '/tiers', { kind: 'client', name: 'Atlas' });
    const lignes = [['Béton Plus', 'client'], ['X', 'partenaire']];
    const fichier = { nom: 'tiers.csv', empreinte: 'a'.repeat(64), format: 'csv' };
    const applied = await call('POST', '/imports', { type: 'tiers', correspondance: { nom: 0, type: 1 }, lignes, fichier, seulementAcceptees: true });
    assert.ok(applied.status < 300, JSON.stringify(applied.body).slice(0, 300));

    const after1 = (await call('GET', '/sources')).body;
    const s1 = after1.sources.find((s) => s.cle === 'import_tiers');
    assert.equal(s1.fraicheur, 'aJour');
    assert.equal(s1.statut, 'partiel');
    assert.deepEqual([s1.incidents, s1.lignesEcartees], [1, 1]);
    assert.equal(after1.saisie.tiers, 1);

    const off = await call('PUT', '/sources/import_tiers', { actif: false, motif: 'Fichier du logiciel de caisse erroné' });
    assert.equal(off.status, 200);
    const refused = await call('POST', '/imports/verifier', { type: 'tiers', correspondance: { nom: 0, type: 1 }, lignes: [['Y', 'client']] });
    assert.equal(refused.body.error.details.reason, 'sourceDisabled');
    const listed = (await call('GET', '/sources')).body.sources.find((s) => s.cle === 'import_tiers');
    assert.deepEqual([listed.actif, listed.motif], [false, 'Fichier du logiciel de caisse erroné']);
    const trace = await t.prisma.finOrganizationJournal.findFirst({ where: { businessId, action: 'source.disabled' } });
    assert.equal(trace.details.source, 'import_tiers');
    await call('PUT', '/sources/import_tiers', { actif: true });
    assert.equal((await call('POST', '/imports/verifier', { type: 'tiers', correspondance: { nom: 0, type: 1 }, lignes: [['Y', 'client']] })).status, 200);
    assert.equal((await call('PUT', '/sources/inconnue', { actif: false })).status, 404);

    const accountant = await t.adult();
    const member = await t.prisma.finOrganizationMember.create({ data: { businessId, userId: accountant.id, email: accountant.email, role: 'accountant_external', status: 'active', acceptedAt: new Date() } });
    await t.prisma.finOrganizationMandate.create({ data: { businessId, memberId: member.id, scope: 'finance', purpose: 'Bilan annuel', startsAt: new Date() } });
    const access = (await call('GET', '/sources')).body.acces;
    assert.equal(access.length, 1);
    assert.deepEqual([access[0].nature, access[0].qui, access[0].retirable], ['mandat', accountant.email, true]);

    const reader = await t.adult();
    await t.prisma.finOrganizationMember.create({ data: { businessId, userId: reader.id, email: reader.email, role: 'reader', status: 'active', acceptedAt: new Date() } });
    // The sources list who was given access: closed to a mere reader, like the imports.
    assert.equal((await call('GET', '/sources', undefined, reader)).status, 403);
    assert.equal((await call('PUT', '/sources/import_tiers', { actif: false }, reader)).status, 403);
  });
});
