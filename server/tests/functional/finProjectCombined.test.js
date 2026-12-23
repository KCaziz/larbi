import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boot } from '../helpers/server.js';
import { combineModel, dossierFromModel } from '../../../client/src/pages/projets/projectModels.js';

// test.txt R02 (2026-12-22) — « GP09 + GP12 sur le même dossier : une obligation commune, opérations distinctes, aucun
// coût dupliqué ». A PMI that exports combines the two models on one file.

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const models = Object.fromEntries(read('../../../client/src/data/projects/gp.json').models.map((m) => [m.id, m]));
const library = read('../../../client/src/data/projects/library.json').models;
const C = (n) => Math.round(n * 100);
const rated = { rate: 135, rateDate: '2026-11-01T00:00:00.000Z', rateSource: 'Banque d’Algérie, cours du jour' };

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

describe('two models on one file (R02)', () => {
  test('GP09 + GP12: common steps once, one shared obligation, each operation followed once, no cost counted twice', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Conserverie du Sahel', currency: 'DZD', publicKey: 'PUB-07' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
    const project = (await call('POST', '/projets', { name: 'Export Tunisie', nature: 'industrie', budget: C(2_000_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;

    const main = dossierFromModel({ ...models.GP09, library: library.GP09 }, 'structure', ['checklist', 'smart', 'bmc']);
    const both = combineModel(main, { ...models.GP12, library: library.GP12 });
    assert.deepEqual([both.model, both.models], ['GP09', ['GP12']]);
    const labels = both.checklist.map((c) => c.label.trim().toLowerCase());
    assert.equal(new Set(labels).size, labels.length, 'a control common to both models appears once');
    assert.deepEqual(combineModel(both, { ...models.GP12, library: library.GP12 }), both, 'combining again changes nothing');
    const saved = await call('PUT', `${base}/dossier`, { ...both, confirmModels: true });
    assert.equal(saved.status, 200, JSON.stringify(saved.body?.error ?? '').slice(0, 300));

    // One obligation for the rule, the period and its trigger, whichever model asks for it.
    const obligation = { ruleKey: 'tva-g50', period: '2027-01', trigger: 'vente', label: 'Déclaration G50', dueAt: '2027-02-20' };
    const first = await call('POST', `${base}/obligations`, obligation);
    const again = await call('POST', `${base}/obligations`, { ...obligation, label: 'G50 (export)' });
    assert.equal(again.body.obligation.dejaCreee, true);
    assert.equal(again.body.obligation.id, first.body.obligation.id);
    assert.equal((await call('GET', `${base}/obligations`)).body.obligations.length, 1);

    // The combined export model follows its operations; each operation belongs to one project only.
    const exp = (await call('POST', '/operations', { kind: 'export', label: 'Conserves', country: 'TN', currency: 'EUR', incoterm: 'FOB', namedPlace: 'Port d’Alger' })).body.operation;
    await call('POST', `/operations/${exp.id}/couts`, { kind: 'goods', amount: C(4000), currency: 'EUR', ...rated });
    await call('POST', `/operations/${exp.id}/couts`, { kind: 'transport', amount: C(60_000), currency: 'DZD' });
    const linked = await call('PUT', `${base}/echanges/operations/${exp.id}`);
    assert.equal(linked.status, 200, JSON.stringify(linked.body).slice(0, 300));
    const view = (await call('GET', `${base}/echanges`)).body;
    assert.equal(view.modele, 'GP12');
    assert.equal(view.operations.length, 1);
    assert.equal(view.ecart.engage, C(4000 * 135 + 60_000), 'the costs of the operation, counted once');
    const other = (await call('POST', '/projets', { name: 'Autre', nature: 'industrie', budget: C(1), currency: 'DZD' })).body.projet;
    await call('PUT', `/projets/${other.id}/dossier`, { ...both, models: [] , model: 'GP12' });
    assert.equal((await call('PUT', `/projets/${other.id}/echanges/operations/${exp.id}`)).body.error.details.reason, 'followedElsewhere', 'an operation is never followed twice');
  });
});
