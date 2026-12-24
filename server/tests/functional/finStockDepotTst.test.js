import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// TST-00149 (24/12): stock and movements across depots — import the data, control the outputs, save a verified
// snapshot. Default rules, to be confirmed by the client.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const ago = (days) => new Date(Date.now() - days * 86_400_000).toISOString();

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atlas Équipements', currency: 'DZD', publicKey: 'PUB-06' } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const headers = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });
  const ok = async (method, path, json, user = owner) => {
    const res = await call(method, path, json, user);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  return { owner, call, ok, headers };
}

describe('TST-00149 stock across depots', () => {
  test('import into a depot, control the outputs, a verified snapshot', async () => {
    const { ok, call, headers } = await setUp();
    const vis = (await ok('POST', '/stock/articles', { name: 'Vis inox', unit: 'boîte' })).article;
    const ecrou = (await ok('POST', '/stock/articles', { name: 'Écrou M8', unit: 'boîte' })).article;
    const oran = (await ok('POST', '/depots', { name: 'Dépôt Oran', code: 'ORN' })).depot;

    // An unknown item refuses the whole file; nothing is written.
    const bad = await call('POST', '/depots/import', { depotId: oran.id, movedAt: ago(30), lines: [{ name: 'vis inox', quantity: 50, totalCost: 50_000 }, { name: 'Boulon', quantity: 5 }] });
    assert.equal(bad.status, 422);
    assert.equal(bad.body.error.details.reason, 'unknownItems');
    assert.deepEqual(bad.body.error.details.lines, [{ line: 2, name: 'Boulon' }]);
    assert.equal((await ok('GET', '/depots')).articles.find((a) => a.id === vis.id).quantite, 0);

    // The name is matched without case; the import goes into Oran.
    const imported = await ok('POST', '/depots/import', { depotId: oran.id, movedAt: ago(30), lines: [{ name: 'vis inox', quantity: 50, totalCost: 50_000 }, { itemId: ecrou.id, quantity: 20, totalCost: 4_000, lotRef: 'E-01' }] });
    assert.equal(imported.importe, 2);
    const view = await ok('GET', '/depots');
    assert.deepEqual(view.articles.find((a) => a.id === vis.id).parDepot, [{ depotId: oran.id, quantite: 50 }]);
    assert.deepEqual(view.articles.find((a) => a.id === ecrou.id).parDepot, [{ depotId: oran.id, quantite: 20 }]);

    // A manual output with nothing behind it is flagged; an inventory loss is not.
    const lot = view.lots.find((l) => l.itemId === vis.id);
    await ok('POST', '/stock/mouvements', { itemId: vis.id, kind: 'out', quantity: 5, lotId: lot.id, movedAt: ago(10) });
    await ok('POST', '/depots/inventaires', { depotId: oran.id, countedAt: ago(5), lines: [{ itemId: ecrou.id, counted: 18 }] });
    const controls = await ok('GET', '/depots/controle');
    assert.equal(controls.sortiesControlees, 2);
    assert.equal(controls.sortiesNonJustifiees.length, 1);
    assert.equal(controls.sortiesNonJustifiees[0].article, 'Vis inox');
    assert.equal(controls.lotsEnDecouvert.length, 0);
    assert.equal(controls.conforme, false);

    // The snapshot freezes the stock per depot and the result of the control.
    const snap = await ok('POST', '/depots/instantanes', {});
    assert.match(snap.instantane.fingerprint, /^[0-9a-f]{64}$/);
    const oranFigures = snap.instantane.figures.depots.find((d) => d.depotId === oran.id);
    assert.deepEqual(oranFigures.articles.map((a) => [a.nom, a.quantite]).sort(), [['Vis inox', 45], ['Écrou M8', 18]].sort());
    assert.equal(snap.instantane.figures.controle.sortiesNonJustifiees, 1);
    let list = await ok('GET', '/depots/instantanes');
    assert.equal(list.instantanes.length, 1);
    assert.equal(list.instantanes[0].verified, true);
    await t.prisma.finBusinessStockSnapshot.update({ where: { id: snap.instantane.id }, data: { figures: { ...snap.instantane.figures, asOf: '2000-01-01' } } });
    list = await ok('GET', '/depots/instantanes');
    assert.equal(list.instantanes[0].verified, false);

    const actions = (await t.prisma.finOrganizationJournal.findMany({ where: { businessId: headers['X-Organisation'], action: { startsWith: 'stock.' } } })).map((j) => j.action);
    for (const a of ['stock.imported', 'stock.snapshotTaken']) assert.ok(actions.includes(a), a);
  });

  test('a bad body is refused; a stranger sees nothing', async () => {
    const { call } = await setUp();
    assert.equal((await call('POST', '/depots/import', { movedAt: ago(1), lines: [] })).status, 400);
    assert.equal((await call('POST', '/depots/import', { movedAt: ago(1), lines: [{ quantity: 3 }] })).status, 400);
    const stranger = await t.adult();
    const other = (await t.request('POST', '/fin/entreprise', { user: stranger, json: { name: 'Autre', currency: 'DZD', publicKey: 'PUB-06' } })).body.entreprise;
    const seen = await t.request('GET', '/fin/entreprise/depots/instantanes', { user: stranger, headers: { 'X-Organisation': other.id } });
    assert.equal(seen.status, 200);
    assert.equal(seen.body.instantanes.length, 0);
  });
});
