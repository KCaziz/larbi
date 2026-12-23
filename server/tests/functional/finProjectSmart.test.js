import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { evaluate, frozenViolations } from '../../src/utils/smartRules.js';

// test.txt V2-G (2026-12-23) — SMART objectives, atomic: the interval, one unit for the base and the target, a measure
// with its date and source, a target frozen with the baseline at J3, the earlier lists kept, « non mesurable » never 0.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const goal = (patch = {}) => ({ id: 'O1', label: 'Obtenir 3 commandes pilotes', indicator: 'Commandes signées', base: 0, baseDate: '2027-01-04', baseUnit: 'commandes', target: 3, operator: '>=', unit: 'commandes', dueAt: '2027-02-01', owner: 'Porteur', status: 'en_cours', measure: null, ...patch });
const dossier = (smart) => ({
  model: 'GP01', mode: 'structure', tools: ['smart', 'checklist'], swot: [{ id: 'S1', category: 'S', label: 'Savoir-faire du porteur', proof: null, impact: 3, urgency: 2, confirmed: false }], strategies: [], smart,
  bmc: { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' },
  chrono: { startAt: '2027-01-04', unit: 'semaine', items: [] }, checklist: [], indicators: [],
});

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
  const project = (await call('POST', '/projets', { name: 'Nouvel atelier', nature: 'construction', budget: C(2_000_000), currency: 'DZD' })).body.projet;
  const base = `/projets/${project.id}`;
  const save = (smart) => call('PUT', `${base}/dossier`, dossier(smart));
  const toApproval = async () => {
    await call('PUT', base, { managerName: 'Karim' });
    await call('PUT', `${base}/qualification`, { context: 'creation', objective: 'Ouvrir un atelier', activity: 'Menuiserie' });
    await call('PUT', `${base}/fiche`, { objective: 'Ouvrir un atelier', deliverables: ['Atelier équipé'] });
    await call('POST', `${base}/budget/approuver`, {});
    await call('POST', `${base}/jalons`, { label: 'Gros œuvre', weight: 50, dueAt: '2027-03-01' });
    await call('POST', '/risques-projets', { scope: 'Atelier', projectId: project.id, title: 'Retard', category: 'delai', probability: 2, impact: 2, ownerName: 'Karim' });
    await call('POST', `${base}/cycle`, { to: 'framed' });
    await call('POST', `${base}/cycle`, { to: 'validating' });
    return call('POST', `${base}/cycle`, { to: 'approved' });
  };
  return { call, base, save, toApproval };
}

describe('the rules of one objective', () => {
  test('a missing measure is not measurable, never 0; each operator and the interval give their verdict with the gap', () => {
    assert.equal(evaluate(goal()).resultat, 'non_mesurable');
    assert.equal(evaluate(goal({ measure: 0, measuredAt: '2027-01-10', measureSource: 'Carnet' })).resultat, 'non_atteint', 'a real 0 is a measure');
    assert.equal(evaluate(goal({ measure: 3 })).resultat, 'atteint');
    assert.equal(evaluate(goal({ operator: '<=', target: 10, measure: 12 })).ecart, 2);
    assert.equal(evaluate(goal({ operator: '=', target: 5, measure: 5 })).resultat, 'atteint');
    const range = goal({ operator: 'between', target: 40, targetMax: 60 });
    assert.equal(evaluate({ ...range, measure: 50 }).resultat, 'atteint');
    assert.equal(evaluate({ ...range, measure: 35 }).ecart, 5);
    assert.equal(evaluate({ ...range, measure: 65 }).ecart, 5);
    assert.equal(evaluate(goal({ measure: 1 }), new Date('2027-03-01')).enRetard, true, 'the date passed and not reached');
    assert.equal(evaluate(goal({ measure: 1 }), new Date('2027-01-15')).enRetard, false);
  });

  test('only the frozen targets are compared; a measure or a status never counts as a change', () => {
    const frozen = [goal()];
    assert.deepEqual(frozenViolations(frozen, [goal({ measure: 2, status: 'atteint', owner: 'Autre' })]), []);
    assert.deepEqual(frozenViolations(frozen, [goal({ target: 4 })]), ['O1']);
    assert.deepEqual(frozenViolations(frozen, []), ['O1'], 'removing a frozen objective is a change');
    assert.deepEqual(frozenViolations(undefined, []), [], 'nothing is frozen before the approval');
  });
});

describe('the objectives of a project', () => {
  test('the interval, the unit and the measure are checked; a validated objective is complete', async () => {
    const { save } = await setUp();
    assert.equal((await save([goal({ operator: 'between', target: 40, targetMax: 60, unit: '%', baseUnit: '%' })])).status, 200);
    assert.equal((await save([goal({ operator: 'between', target: 60, targetMax: 40 })])).status, 400, 'the upper end is not below the lower one');
    assert.equal((await save([goal({ operator: 'between', targetMax: null })])).status, 400, 'an interval needs both ends');
    assert.equal((await save([goal({ targetMax: 9 })])).status, 400, 'only an interval has an upper end');
    assert.equal((await save([goal({ baseUnit: 'dinars' })])).status, 400, 'one unit for the base and the target');
    assert.equal((await save([goal({ baseDate: null })])).status, 200, 'an older base with no date stays valid');
    assert.equal((await save([goal({ measure: 2, measuredAt: '2027-01-20' })])).status, 400, 'a measure has its date and its source, both or neither');
    assert.equal((await save([goal({ measure: 2 })])).status, 200, 'an older measure with neither stays valid');
    assert.equal((await save([goal({ measure: 2, measuredAt: '2027-01-20', measureSource: 'Carnet de commandes', proofRef: 'CMD-12' })])).status, 200);
    assert.equal((await save([goal({ owner: null })])).status, 400, 'a validated objective has an owner');
    assert.equal((await save([goal({ owner: null, status: 'brouillon' })])).status, 200, 'a draft can be incomplete');
  });

  test('the list gives each verdict; the earlier lists are kept', async () => {
    const { call, base, save } = await setUp();
    await save([goal({ target: null, status: 'brouillon' })]);
    await save([goal({ measure: 2, measuredAt: '2027-01-20', measureSource: 'Carnet' }), goal({ id: 'O2', label: 'Deuxième', status: 'brouillon', target: 10, unit: null })]);
    const view = (await call('GET', `${base}/objectifs`)).body;
    assert.equal(view.cibleFigee, false);
    assert.equal(view.objectifs.find((o) => o.id === 'O1').resultat, 'non_atteint');
    assert.equal(view.objectifs.find((o) => o.id === 'O2').resultat, 'non_mesurable');
    assert.equal(view.nonMesurables, 1);
    const versions = (await call('GET', `${base}/objectifs/versions`)).body.versions;
    assert.equal(versions.length, 1, 'the list before the second save is kept');
    assert.equal(versions[0].objectifs[0].target, null);
    const stranger = await t.adult();
    assert.ok([403, 404].includes((await t.request('GET', `/fin/entreprise${base}/objectifs`, { user: stranger })).status));
  });
});

describe('the target frozen at J3', () => {
  test('the approval asks one validated objective; afterwards the target is frozen and the measure still moves', async () => {
    const { call, base, save, toApproval } = await setUp();
    await save([goal({ status: 'brouillon', target: null })]);
    const refused = await toApproval();
    assert.equal(refused.status, 422);
    assert.ok(refused.body.error.details.missing.includes('noSmart'), 'no validated objective: the gate says so');
    await save([goal()]);
    assert.equal((await call('POST', `${base}/cycle`, { to: 'approved' })).status, 200);
    const frozen = await save([goal({ target: 5 })]);
    assert.equal(frozen.status, 422);
    assert.equal(frozen.body.error.details.reason, 'smartFrozen');
    assert.deepEqual(frozen.body.error.details.ids, ['O1']);
    assert.equal((await save([])).status, 422, 'removing the objective is a change too');
    const measured = await save([goal({ measure: 3, measuredAt: '2027-01-28', measureSource: 'Carnet', status: 'atteint' })]);
    assert.equal(measured.status, 200, 'the measure and the status move after the approval');
    const view = (await call('GET', `${base}/objectifs`)).body;
    assert.equal(view.cibleFigee, true);
    assert.equal(view.objectifs[0].resultat, 'atteint');
    assert.equal(view.atteints, 1);
  });
});
