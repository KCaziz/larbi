import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { fileForm, PDF } from '../helpers/fixtures.js';

// R60-10 (SRV-0012, 0039): a duration per type of document given by the organisation (none by default), the legal hold,
// and a purge that only concerns a revoked document whose duration ended, with no hold.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const pdf = () => fileForm(PDF, { name: 'piece.pdf', type: 'application/pdf' });
const yearsAgo = (n) => new Date(Date.now() - n * 366 * 86_400_000).toISOString().slice(0, 10);

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-05' } });
  const headers = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, form) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json, form });
  const ok = async (method, path, json, form) => {
    const res = await call(method, path, json, form);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  return { owner, headers, call, ok };
}

describe('retention and legal hold of the vault', () => {
  test('no duration is invented; the organisation sets one; the hold and the purge follow their rules', async () => {
    const { call, ok } = await setUp();
    const none = await ok('GET', '/coffre/conservation');
    assert.ok(none.types.every((x) => x.annees === null), 'no duration by default');

    const old = (await ok('POST', '/coffre', { type: 'fiscal', titre: 'Déclaration ancienne', date: yearsAgo(8) })).document;
    await ok('POST', `/coffre/${old.id}/fichier`, undefined, pdf());
    assert.deepEqual([old.conservation.etat, old.conservation.annees, old.conservation.jusqu], ['a_definir', null, null]);

    // Not revoked yet; then revoked but no duration; then a duration that has not ended; then a hold; then the purge.
    assert.equal((await call('DELETE', `/coffre/${old.id}`)).body.error.details.reason, 'notRevoked');
    await ok('POST', `/coffre/${old.id}/revoquer`, { motif: 'Remplacée par une déclaration rectificative' });
    assert.equal((await call('DELETE', `/coffre/${old.id}`)).body.error.details.reason, 'retentionUndefined');

    assert.equal((await call('PUT', '/coffre/conservation', { type: 'fiscal', annees: 0 })).status, 400);
    assert.equal((await call('PUT', '/coffre/conservation', { type: 'fiscal', annees: 10 })).status, 200);
    const shown = (await ok('GET', '/coffre?revoques=true')).documents.find((d) => d.id === old.id);
    assert.equal(shown.conservation.etat, 'en_cours');
    assert.equal(shown.conservation.annees, 10);
    const notYet = await call('DELETE', `/coffre/${old.id}`);
    assert.equal(notYet.body.error.details.reason, 'retentionNotElapsed');

    await ok('PUT', '/coffre/conservation', { type: 'fiscal', annees: 5 });
    assert.equal((await ok('GET', '/coffre?revoques=true')).documents.find((d) => d.id === old.id).conservation.etat, 'echue');

    // A hold needs its reason, blocks the purge and the replacement of the file, and can be lifted.
    assert.equal((await call('POST', `/coffre/${old.id}/gel`, { actif: true })).body.error.details.reason, 'holdReasonRequired');
    await ok('POST', `/coffre/${old.id}/gel`, { actif: true, motif: 'Contrôle fiscal en cours' });
    assert.equal((await call('POST', `/coffre/${old.id}/gel`, { actif: true, motif: 'encore' })).body.error.details.reason, 'alreadyHeld');
    assert.equal((await call('DELETE', `/coffre/${old.id}`)).body.error.details.reason, 'legalHold');
    const held = (await ok('GET', '/coffre?revoques=true')).documents.find((d) => d.id === old.id);
    assert.deepEqual([held.gelLegal, held.motifGel], [true, 'Contrôle fiscal en cours']);

    const live = (await ok('POST', '/coffre', { type: 'juridique', titre: 'Statuts', date: yearsAgo(1) })).document;
    await ok('POST', `/coffre/${live.id}/fichier`, undefined, pdf());
    await ok('POST', `/coffre/${live.id}/gel`, { actif: true, motif: 'Litige' });
    assert.equal((await call('POST', `/coffre/${live.id}/fichier`, undefined, pdf())).body.error.details.reason, 'legalHold', 'the held file is not replaced');

    await ok('POST', `/coffre/${old.id}/gel`, { actif: false });
    const filesBefore = t.storedFiles().length;
    const gone = await ok('DELETE', `/coffre/${old.id}`);
    assert.equal(gone.purge, true);
    assert.equal(await t.prisma.finBusinessVaultDoc.count({ where: { id: old.id } }), 0);
    assert.equal(t.storedFiles().length, filesBefore - 1, 'the file is gone from the disk');
    const trace = await t.prisma.finOrganizationJournal.findFirst({ where: { action: 'vault.purged' } });
    assert.equal(trace.details.empreintes.length, 1, 'the fingerprint stays in the journal');
    assert.match(trace.details.empreintes[0].sha256, /^[0-9a-f]{64}$/);

    // Clearing the duration brings the type back to « à définir ».
    await ok('PUT', '/coffre/conservation', { type: 'fiscal', annees: null });
    assert.equal((await ok('GET', '/coffre/conservation')).types.find((x) => x.type === 'fiscal').annees, null);
  });

  test('a third party sees nothing and changes nothing; a reader cannot set a duration', async () => {
    const { owner, headers, call, ok } = await setUp();
    const doc = (await ok('POST', '/coffre', { type: 'autre', titre: 'Note' })).document;
    const stranger = await t.adult();
    const as = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: stranger, headers, json });
    assert.ok([403, 404].includes((await as('POST', `/coffre/${doc.id}/gel`, { actif: true, motif: 'x' })).status));
    assert.ok([403, 404].includes((await as('DELETE', `/coffre/${doc.id}`)).status));
    assert.ok([403, 404].includes((await as('PUT', '/coffre/conservation', { type: 'autre', annees: 3 })).status));
    assert.equal((await call('GET', '/coffre/conservation')).status, 200);
    assert.ok(owner);
  });
});
