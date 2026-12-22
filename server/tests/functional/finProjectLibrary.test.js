import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boot } from '../helpers/server.js';
import { dossierFromModel } from '../../../client/src/pages/projets/projectModels.js';
import { evaluate } from '../../src/utils/smartRules.js';

// test.txt V2-K (2026-12-23) — the library of the twelve models (34 SMART criteria, 108 BMC hypotheses, 48 SWOT factors,
// from the client's workbook): every model's file, prefilled from it, is accepted by the server as it is.

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const models = read('../../../client/src/data/projects/gp.json').models;
const library = read('../../../client/src/data/projects/library.json').models;

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

describe('the library of the models (V2-K)', () => {
  test('the counts of the workbook: 34 criteria, 108 hypotheses (9 blocks per model), 48 factors', () => {
    const all = Object.values(library);
    assert.equal(all.length, 12);
    assert.equal(all.reduce((n, m) => n + m.smart.length, 0), 34);
    assert.equal(all.reduce((n, m) => n + m.bmc.length, 0), 108);
    assert.equal(all.reduce((n, m) => n + m.swot.length, 0), 48);
    for (const m of all) assert.equal(new Set(m.bmc.map((h) => h.bloc)).size, 9, 'the nine blocks');
  });

  test('a criterion keeps the workbook values: GP01-O1-01 is 3 orders or more by week 4; a ratio of 1 in % becomes 100', () => {
    const c = library.GP01.smart.find((x) => x.id === 'GP01-O1-01');
    assert.deepEqual([c.base, c.operateur, c.cible, c.unite, c.echeance], [0, '>=', 3, 'commandes', 'S4']);
    const ratio = library.GP02.smart.find((x) => x.id === 'GP02-O1-05');
    assert.deepEqual([ratio.cible, ratio.unite, ratio.operateur], [100, '%', null], 'no operator in the workbook: left empty');
    // S4 from T0 = 2027-01-03 ends on 2027-01-30; a measure of 2 orders is not reached, late after that day.
    const verdict = evaluate({ id: 'O1', target: 3, operator: '>=', dueRelative: 'S4', measure: 2 }, new Date('2027-02-01'), '2027-01-03');
    assert.equal(verdict.echeance, '2027-01-30');
    assert.equal(verdict.enRetard, true);
  });

  test('every model prefilled from its library is accepted by the server, and keeps its drafts', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
    const project = (await call('POST', '/projets', { name: 'Essai des modèles', nature: 'construction', budget: 100_000, currency: 'DZD' })).body.projet;
    for (const model of models) {
      const dossier = dossierFromModel({ ...model, library: library[model.id] }, 'structure', ['smart', 'swot', 'bmc', 'checklist']);
      assert.equal(dossier.smart.length, library[model.id].smart.length, model.id);
      assert.ok(dossier.smart.every((o) => o.status === 'brouillon' && o.dueRelative), `${model.id}: drafts with their relative date`);
      assert.ok(dossier.bmc.segments.length > 0, `${model.id}: the Canvas starts with its hypotheses`);
      assert.ok(dossier.swot.length > 0, `${model.id}: a SWOT, the model's own first`);
      const res = await call('PUT', `/projets/${project.id}/dossier`, dossier);
      assert.equal(res.status, 200, `${model.id}: ${JSON.stringify(res.body?.error?.message ?? '')}`);
    }
  });
});

test('the objectives keep short ids: O1, then O1-2 for a second criterion of the same objective', () => {
  const dossier = dossierFromModel({ ...models[0], library: library.GP01 }, 'structure', ['smart']);
  assert.deepEqual(dossier.smart.map((o) => o.id), library.GP01.smart.map((c, i, all) => { const n = all.slice(0, i + 1).filter((x) => x.objectif === c.objectif).length; return n === 1 ? c.objectif : `${c.objectif}-${n}`; }));
  assert.equal(dossier.smart[0].id, 'O1');
  assert.equal(new Set(dossier.smart.map((o) => o.id)).size, dossier.smart.length, 'each id once');
});
