import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R61-6 (2026-12-22): material yield and execution delay index on the production screens (MES-0401…0436).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const day = (iso) => `${iso}T08:00:00.000Z`;
const M = '2026-11';

async function workshop(key) {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Pâtisserie Blida', currency: 'DZD', publicKey: key } });
  const headers = { 'X-Organisation': created.body.entreprise.id };
  const body = async (method, path, json) => {
    const res = await t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  return { body };
}

describe('R61-6 — industrial measures on the production screens', () => {
  test('90 kg of paste from 100 kg of flour: yield 0.9 on the order and on the month; one order late of two = 0.5', async () => {
    const { body } = await workshop('PUB-07');
    const flour = (await body('POST', '/stock/articles', { name: 'Farine', unit: 'kg' })).article;
    const paste = (await body('POST', '/stock/articles', { name: 'Pâte', unit: 'kg' })).article;
    const lot = (await body('POST', '/stock/mouvements', { itemId: flour.id, kind: 'in', quantity: 1000, totalCost: 10_000_000, lotRef: 'F-01', movedAt: day('2026-11-02') })).mouvement;
    const usine = (await body('POST', '/production/sites', { kind: 'site', name: 'Usine' })).site;
    const atelier = (await body('POST', '/production/sites', { kind: 'workshop', name: 'Atelier', parentId: usine.id })).site;
    const line = (await body('POST', '/production/sites', { kind: 'line', name: 'Ligne 1', parentId: atelier.id, capacityPerHour: 500, calendar: '1x8' })).site;
    const bom = (await body('POST', '/production/nomenclatures', { productId: paste.id, version: 'V1', lines: [{ componentId: flour.id, quantity: 1, standardCost: 9_000 }] })).nomenclature;
    await body('POST', `/production/nomenclatures/${bom.id}/valider`, {});
    const order = (await body('POST', '/production/ordres', { productId: paste.id, workshopId: line.id, targetQuantity: 100, startAt: day('2026-11-10'), dueAt: day('2026-11-12'), plannedMachineHours: 2 })).ordre;
    await body('POST', `/production/ordres/${order.id}/lancer`, {});
    await body('POST', `/production/ordres/${order.id}/consommations`, { lotId: lot.id, quantity: 100, movedAt: day('2026-11-10') });
    await body('POST', `/production/ordres/${order.id}/clore`, { goodQuantity: 90, scrapQuantity: 10, actualMachineHours: 2, proof: 'BP-1', closedAt: day('2026-11-12') });
    // A second order due on 25 November and never run: late.
    await body('POST', '/production/ordres', { productId: paste.id, workshopId: line.id, targetQuantity: 50, startAt: day('2026-11-20'), dueAt: day('2026-11-25'), plannedMachineHours: 1 });

    const view = await body('GET', `/production/pilotage?mois=${M}`);
    assert.equal(view.mesures.rendementMatiere.resultat, 0.9);
    assert.equal(view.mesures.retardExecution.resultat, 0.5);
    assert.deepEqual([view.mesures.retardExecution.entrees.tachesEchuesNonValidees, view.mesures.retardExecution.entrees.tachesExigibles], [1, 2]);
    // The month before had nothing due: not computable, with the reason.
    const empty = await body('GET', '/production/pilotage?mois=2026-09');
    assert.equal(empty.mesures.retardExecution.resultat, null);
    assert.equal(empty.mesures.retardExecution.raison, 'noDueOrder');
    assert.equal(empty.mesures.rendementMatiere.raison, 'notDone');
    // The order itself carries its yield; the one not done does not.
    const overview = await body('GET', '/production');
    const byNumber = overview.ordres ?? [];
    const done = byNumber.find((o) => o.statut === 'done');
    const open = byNumber.find((o) => o.statut !== 'done');
    assert.equal(done.rendementMatiere.resultat, 0.9);
    assert.equal(open.rendementMatiere.resultat, null);
    assert.equal(open.rendementMatiere.raison, 'notDone');
  });
});
