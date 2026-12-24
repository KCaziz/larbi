import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// TST-00074 and TST-00081 (2026-12-24): two cases of the client's recipe, on their own.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp(publicKey = 'PUB-06') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Négoce', currency: 'DZD', publicKey } });
  const headers = { 'X-Organisation': created.body.entreprise.id };
  return (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
}

describe('TST-00074 — a small business looks for « amortissement »', () => {
  test('the search finds the calculations about it, never an empty answer', async () => {
    const call = await setUp();
    const found = await call('GET', '/recherche?q=amortissement');
    assert.equal(found.status, 200, JSON.stringify(found.body).slice(0, 300));
    const rows = found.body.resultats ?? found.body.results ?? [];
    assert.ok(rows.length > 0, 'something is found');
    assert.ok(rows.some((r) => /amortis/i.test(`${r.titre ?? r.title ?? ''} ${r.libelle ?? ''}`)), JSON.stringify(rows.slice(0, 5)));
  });
});

describe('TST-00081 — a sync started again after its error is fixed', () => {
  test('a partial import shows its incident; the corrected file applies; the source is up to date again', async () => {
    const call = await setUp();
    const map = { nom: 0, type: 1 };
    const first = await call('POST', '/imports', { type: 'tiers', correspondance: map, lignes: [['Béton Plus', 'client'], ['Sahel', 'partenaire']], fichier: { nom: 'tiers.csv', empreinte: 'a'.repeat(64), format: 'csv' }, seulementAcceptees: true });
    assert.ok(first.status < 300, JSON.stringify(first.body).slice(0, 300));
    let source = (await call('GET', '/sources')).body.sources.find((s) => s.cle === 'import_tiers');
    assert.deepEqual([source.statut, source.lignesEcartees], ['partiel', 1]);

    const again = await call('POST', '/imports', { type: 'tiers', correspondance: map, lignes: [['Sahel', 'client']], fichier: { nom: 'tiers-corrige.csv', empreinte: 'b'.repeat(64), format: 'csv' }, seulementAcceptees: true });
    assert.ok(again.status < 300, JSON.stringify(again.body).slice(0, 300));
    source = (await call('GET', '/sources')).body.sources.find((s) => s.cle === 'import_tiers');
    assert.equal(source.statut, 'applique', 'the last sync is the corrected one');
    assert.equal(source.lots, 2, 'both runs are kept');
    const names = (await t.prisma.finBusinessContact.findMany({ select: { name: true } })).map((c) => c.name).sort();
    assert.deepEqual(names, ['Béton Plus', 'Sahel'], 'nothing doubled, nothing lost');
  });
});
