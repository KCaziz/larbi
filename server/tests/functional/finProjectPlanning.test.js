import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { planningOf, planningViolations, windowDates, workingDays } from '../../src/utils/planningRules.js';

// test.txt V2-H (2026-12-23) — the internal planning: S1 includes T0, a working calendar, reference / revised / actual
// dates, the delay against the reference, an official due date the planning never moves, the reference frozen at J3.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
// 2027-01-03 is a Sunday.
const item = (patch = {}) => ({ id: 'A1', label: 'Gros œuvre', from: 1, to: 2, prereq: null, owner: 'Karim', status: 'en_cours', after: [], ...patch });
const chrono = (items, patch = {}) => ({ startAt: '2027-01-03', unit: 'semaine', items, ...patch });

describe('the dates of the planning', () => {
  test('week 1 includes T0; month 1 starts on T0; without T0 no date is calculated', () => {
    assert.deepEqual(windowDates('2027-01-03', 'semaine', 1, 1), { debut: '2027-01-03', fin: '2027-01-09' });
    assert.deepEqual(windowDates('2027-01-03', 'semaine', 2, 3), { debut: '2027-01-10', fin: '2027-01-23' });
    assert.deepEqual(windowDates('2027-01-31', 'mois', 1, 1), { debut: '2027-01-31', fin: '2027-02-27' }, 'month 2 starts on the last day of February');
    assert.deepEqual(windowDates('2027-01-15', 'mois', 2, 3), { debut: '2027-02-15', fin: '2027-04-14' });
    assert.deepEqual(windowDates(null, 'semaine', 1, 2), { debut: null, fin: null });
  });

  test('the working days follow the calendar: Sunday to Thursday by default, days off removed', () => {
    assert.equal(workingDays('2027-01-03', '2027-01-09'), 5, 'one week, Friday and Saturday off');
    assert.equal(workingDays('2027-01-03', '2027-01-09', { workDays: [0, 1, 2, 3, 4], holidays: ['2027-01-05'] }), 4);
    assert.equal(workingDays('2027-01-03', '2027-01-09', { workDays: [1, 2, 3, 4, 5] }), 5, 'Monday to Friday');
    assert.equal(workingDays('2027-01-09', '2027-01-03'), null, 'an end before the start is not counted');
  });

  test('the delay is the revised or actual end against the reference; an official due date is never moved, only passed', () => {
    const frozen = { startAt: '2027-01-03', unit: 'semaine', items: [{ id: 'A1', from: 1, to: 2, officialDue: '2027-01-20' }] };
    const late = planningOf(chrono([item({ revisedFrom: 1, revisedTo: 3, officialDue: '2027-01-20', officialSource: 'Arrêté' })]), frozen);
    const a = late.activites[0];
    assert.equal(a.reference.fin, '2027-01-16');
    assert.equal(a.revisee.fin, '2027-01-23');
    assert.equal(a.retardJours, 7);
    assert.equal(a.echeanceOfficielle, '2027-01-20', 'the official date stays as it is');
    assert.equal(a.depasseEcheanceOfficielle, true);
    assert.deepEqual(late.depassementsOfficiels, ['A1']);
    const done = planningOf(chrono([item({ actualStart: '2027-01-03', actualEnd: '2027-01-14', proofRef: 'PV-1' })]), frozen).activites[0];
    assert.equal(done.retardJours, -2, 'finished two days before the reference end');
    assert.equal(done.depasseEcheanceOfficielle, false);
    assert.equal(planningOf(chrono([item()], { startAt: null })).datesCalculees, false);
  });

  test('only T0, the unit, the reference windows and the official dates are frozen', () => {
    const frozen = { startAt: '2027-01-03', unit: 'semaine', items: [{ id: 'A1', from: 1, to: 2, officialDue: null }] };
    assert.deepEqual(planningViolations(frozen, chrono([item({ revisedFrom: 2, revisedTo: 4, status: 'fait' })])), []);
    assert.deepEqual(planningViolations(frozen, chrono([item({ to: 3 })])), ['A1']);
    assert.deepEqual(planningViolations(frozen, chrono([item()], { startAt: '2027-01-10' })), ['t0']);
    assert.deepEqual(planningViolations(frozen, chrono([])), ['A1']);
    assert.deepEqual(planningViolations(null, chrono([])), [], 'nothing is frozen before the approval');
  });
});

describe('the planning of a project', () => {
  const dossier = (c) => ({
    model: 'GP01', mode: 'structure', tools: ['chronogramme', 'checklist'], swot: [{ id: 'S1', category: 'S', label: 'Savoir-faire du porteur', proof: null, impact: 3, urgency: 2, confirmed: false }], strategies: [], smart: [{ id: 'O1', label: 'Objectif validé', indicator: 'Mesure', base: 0, baseUnit: 'u', baseDate: '2027-01-04', target: 1, operator: '>=', unit: 'u', dueAt: '2027-06-30', owner: 'Porteur', status: 'valide', measure: null }],
    bmc: { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' },
    chrono: c, checklist: [], indicators: [],
  });

  test('the windows, the actual dates and the official dates are checked; after J3 only the revised and actual dates move', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
    const project = (await call('POST', '/projets', { name: 'Nouvel atelier', nature: 'construction', budget: C(2_000_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;
    const save = (c) => call('PUT', `${base}/dossier`, dossier(c));

    assert.equal((await save(chrono([item({ revisedFrom: 2 })]))).status, 400, 'a revised window has both ends');
    assert.equal((await save(chrono([item({ revisedFrom: 3, revisedTo: 2 })]))).status, 400);
    assert.equal((await save(chrono([item({ actualEnd: '2027-01-10' })]))).status, 400, 'an actual end follows an actual start');
    assert.equal((await save(chrono([item({ actualStart: '2027-01-03', actualEnd: '2027-01-10' })]))).status, 400, 'an actual end needs its proof');
    assert.equal((await save(chrono([item({ officialDue: '2027-01-20' })]))).status, 400, 'an official date names its source');
    assert.equal((await save(chrono([item()], { calendar: { workDays: [0, 0, 1] } }))).status, 400, 'each working day once');
    const good = chrono([item({ officialDue: '2027-01-20', officialSource: 'Arrêté de wilaya' })], { calendar: { workDays: [0, 1, 2, 3, 4], holidays: ['2027-01-12'] } });
    assert.equal((await save(good)).status, 200);
    const view = (await call('GET', `${base}/planning`)).body.planning;
    assert.equal(view.referenceFigee, false);
    assert.equal(view.activites[0].reference.debut, '2027-01-03');
    assert.equal(view.activites[0].joursOuvres, 9, 'two weeks of five days, one day off');

    // Walk to the approval: the planning is frozen in the reference.
    await call('PUT', base, { managerName: 'Karim' });
    await call('PUT', `${base}/qualification`, { context: 'creation', objective: 'Ouvrir un atelier', activity: 'Menuiserie' });
    await call('PUT', `${base}/fiche`, { objective: 'Ouvrir un atelier', deliverables: ['Atelier équipé'] });
    await call('POST', `${base}/budget/approuver`, {});
    await call('POST', `${base}/jalons`, { label: 'Gros œuvre', weight: 50, dueAt: '2027-03-01' });
    await call('POST', '/risques-projets', { scope: 'Atelier', projectId: project.id, title: 'Retard', category: 'delai', probability: 2, impact: 2, ownerName: 'Karim' });
    for (const to of ['framed', 'validating', 'approved']) assert.equal((await call('POST', `${base}/cycle`, { to })).status, 200, to);

    const moved = await save({ ...good, items: [item({ to: 3, officialDue: '2027-01-20', officialSource: 'Arrêté de wilaya' })] });
    assert.equal(moved.status, 422);
    assert.equal(moved.body.error.details.reason, 'planningFrozen');
    const official = await save({ ...good, items: [item({ officialDue: '2027-02-20', officialSource: 'Arrêté de wilaya' })] });
    assert.equal(official.body.error.details.reason, 'planningFrozen', 'the official date is never moved');
    const revised = await save({ ...good, items: [item({ officialDue: '2027-01-20', officialSource: 'Arrêté de wilaya', revisedFrom: 1, revisedTo: 3 })] });
    assert.equal(revised.status, 200, 'a later date goes in the revised window');
    const after = (await call('GET', `${base}/planning`)).body.planning;
    assert.equal(after.referenceFigee, true);
    assert.equal(after.activites[0].retardJours, 7);
    assert.equal(after.activites[0].depasseEcheanceOfficielle, true);
    const stranger = await t.adult();
    assert.ok([403, 404].includes((await t.request('GET', `/fin/entreprise${base}/planning`, { user: stranger })).status));
  });
});
