import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { loadOf } from '../../src/utils/capacityRules.js';
import { consolidate } from '../../src/utils/portfolioRules.js';
import { diffModels, migrate, choicesNeeded } from '../../src/utils/modelMigrationRules.js';

// test.txt V2-U, V2-V, V2-W (2026-12-23) — capacity against load, consolidation of projects, migration of a model, the
// employer extension. Every figure below is worked by hand.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);

describe('capacity: hours against hours, never guessed', () => {
  test('Karim 10 h to do + 5 h done on 12 h declared is over by 3; Sonia has no capacity declared; Lina is free', () => {
    const tasks = [
      { ownerName: 'Karim', effortHours: 10, status: 'todo' },
      { ownerName: 'Karim', effortHours: 5, status: 'accepted' },
      { ownerName: 'Karim', effortHours: null, status: 'todo' },
      { ownerName: 'Sonia', effortHours: 8, status: 'doing' },
      { ownerName: null, effortHours: 4, status: 'todo' },
    ];
    const load = loadOf(tasks, [{ name: 'Karim', hours: 12 }, { name: 'Lina', hours: 20 }]);
    const by = Object.fromEntries(load.people.map((p) => [p.name, p]));
    assert.deepEqual([by.Karim.planned, by.Karim.done, by.Karim.withoutEstimate, by.Karim.remaining, by.Karim.status], [10, 5, 1, -3, 'overload']);
    assert.deepEqual([by.Sonia.planned, by.Sonia.capacity, by.Sonia.status], [8, null, 'unknown']);
    assert.deepEqual([by.Lina.remaining, by.Lina.status], [20, 'ok']);
    assert.deepEqual(load.unassigned, { tasks: 1, withoutEstimate: 0, hours: 4 });
    assert.deepEqual(load.overloaded, ['Karim']);
  });

  test('exactly the capacity is not an overload', () => {
    const load = loadOf([{ ownerName: 'A', effortHours: 12, status: 'todo' }], [{ name: 'A', hours: 12 }]);
    assert.deepEqual([load.people[0].status, load.people[0].remaining], ['ok', 0]);
  });
});

describe('the consolidation of projects', () => {
  const projects = [
    { id: 'a', title: 'Atelier', currency: 'DZD', budget: C(1_000_000), phase: 'executing', commitments: { amount: 0, otherCurrency: 0 } },
    { id: 'b', title: 'Export', currency: 'EUR', budget: C(10_000), phase: 'executing', commitments: { amount: 0, otherCurrency: 0 } },
    { id: 'c', title: 'Dollar', currency: 'USD', budget: C(5_000), phase: 'executing', commitments: { amount: 0, otherCurrency: 0 } },
    { id: 'd', title: 'En pause', currency: 'DZD', budget: C(500_000), phase: 'suspended', commitments: { amount: C(120_000), otherCurrency: 1 } },
  ];
  test('1 000 000 + 10 000 EUR at 150 = 2 500 000; the rent of 200 000 carried by two of them counts once; USD without a rate and the suspended one stay out', () => {
    const r = consolidate(projects, { currency: 'DZD', rates: [{ currency: 'EUR', rate: 150, source: 'Banque d’Algérie', date: '2026-12-22' }], commonCosts: [{ key: 'loyer', label: 'Loyer', amount: C(200_000), projectIds: ['a', 'b', 'c'] }] });
    assert.equal(r.gross, C(1_000_000) + C(1_500_000));
    assert.equal(r.deducted, C(200_000), 'two included carriers: one is a duplicate');
    assert.equal(r.total, C(2_300_000));
    assert.deepEqual(r.excluded.map((e) => [e.id, e.reason]), [['c', 'noRate'], ['d', 'suspended']]);
    assert.equal(r.excluded.find((e) => e.id === 'd').commitments.amount, C(120_000), 'the suspended keeps its commitments in view');
  });
  test('a cost carried by a single included project is not deducted', () => {
    const r = consolidate(projects, { currency: 'DZD', commonCosts: [{ key: 'x', label: 'X', amount: C(50_000), projectIds: ['a', 'c'] }] });
    assert.deepEqual([r.deducted, r.total], [0, C(1_000_000)]);
  });
});

describe('migrating a model', () => {
  const from = [
    { id: 'a', list: false, fields: [{ key: 'x', type: 'text' }, { key: 'y', type: 'int' }] },
    { id: 'b', list: false, fields: [{ key: 'z', type: 'text' }] },
  ];
  const to = [
    { id: 'a', list: false, fields: [{ key: 'x', type: 'text' }, { key: 'y', type: 'text' }] },
    { id: 'c', list: false, fields: [{ key: 'z', type: 'text' }, { key: 'w', type: 'int' }] },
  ];
  const data = { a: { x: 'bonjour', y: 5 }, b: { z: 'preuve.pdf' } };
  test('the diff names what left, what came and the field that changed type', () => {
    const d = diffModels(from, to);
    assert.deepEqual([d.removed, d.added], [['b'], ['c']]);
    assert.deepEqual(d.changed, [{ id: 'a', listChanged: false, fieldsAdded: [], fieldsRemoved: [], typeChanged: ['y'] }]);
    assert.deepEqual(choicesNeeded(data, d), ['b']);
  });
  test('what no longer fits is archived, what fits is kept, a chosen section is carried over', () => {
    const d = migrate(data, from, to, { b: 'vers:c' });
    assert.deepEqual(d.data, { a: { x: 'bonjour' }, c: { z: 'preuve.pdf' } });
    assert.deepEqual(d.archive, { a: { y: 5 } }, 'the number that no longer fits is set aside, not lost');
    const e = migrate(data, from, to, { b: 'archiver' });
    assert.deepEqual(e.data, { a: { x: 'bonjour' } });
    assert.deepEqual(e.archive.b, { z: 'preuve.pdf' });
  });
});

describe('through the API', () => {
  const setup = async (publicKey = 'PUB-05') => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    return { call };
  };

  test('capacity: declared by the manager, overload shown, a person listed twice and a stale version refused', async () => {
    const { call } = await setup();
    const project = (await call('POST', '/projets', { name: 'Atelier', nature: 'construction', budget: C(1_000_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;
    assert.equal((await call('POST', `${base}/taches`, { title: 'Plans', ownerName: 'Karim', effortHours: 10 })).status, 201);
    assert.equal((await call('POST', `${base}/taches`, { title: 'Devis', ownerName: 'Sonia', effortHours: 8 })).status, 201);
    const first = (await call('GET', `${base}/capacite`)).body;
    assert.deepEqual(first.people.map((p) => [p.name, p.status]), [['Karim', 'unknown'], ['Sonia', 'unknown']], 'nothing declared: no overload, no invented hours');
    assert.equal((await call('PUT', `${base}/capacite`, { people: [{ name: 'Karim', hours: 6 }, { name: 'karim', hours: 3 }] }, { 'If-Match': String(first.version) })).status, 422);
    assert.equal((await call('PUT', `${base}/capacite`, { people: [{ name: 'Karim', hours: 6 }] }, { 'If-Match': '999' })).status, 412);
    assert.equal((await call('PUT', `${base}/capacite`, { people: [{ name: 'Karim', hours: 6 }] }, { 'If-Match': String(first.version) })).status, 200);
    const view = (await call('GET', `${base}/capacite`)).body;
    const karim = view.people.find((p) => p.name === 'Karim');
    assert.deepEqual([karim.status, karim.remaining], ['overload', -4]);
    assert.deepEqual(view.overloaded, ['Karim']);
  });

  test('portfolio: converts with the documented rate, counts the shared rent once, refuses an unknown project', async () => {
    const { call } = await setup('PUB-10');
    const make = async (name, budget, currency) => {
      const r = await call('POST', '/projets', { name, nature: 'construction', budget: C(budget), currency });
      assert.equal(r.status, 201, JSON.stringify(r.body));
      return r.body.projet;
    };
    const a = await make('Atelier', 1_000_000, 'DZD');
    const b = await make('Export', 10_000, 'EUR');
    const c = await make('Dollar', 5_000, 'USD');
    // MOD09: the open risks of the projects consolidated, the mandatory control first whatever its score.
    await call('POST', '/risques-projets', { scope: 'Atelier', projectId: a.id, title: 'Retard du chantier', category: 'delai', probability: 4, impact: 4, ownerName: 'Karim' });
    await call('POST', '/risques-projets', { scope: 'Export', projectId: b.id, title: 'Licence', category: 'reglementaire', probability: 1, impact: 1, blocker: true, ownerName: 'Lina' });
    await call('POST', '/risques-projets', { scope: 'Export', projectId: b.id, title: 'Change', category: 'financement', probability: 2, impact: 2, ownerName: 'Lina' });
    const body = { currency: 'DZD', rates: [{ currency: 'EUR', rate: 150, source: 'Banque d’Algérie', date: '2026-12-22' }], commonCosts: [{ key: 'loyer', label: 'Loyer', amount: C(200_000), projectIds: [a.id, b.id] }] };
    const r = await call('POST', '/portefeuille', body);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual([r.body.risques.ouverts, r.body.risques.bloquants, r.body.risques.auDessusDuSeuil], [3, 1, 1]);
    assert.deepEqual(r.body.risques.principaux.map((x) => x.titre), ['Licence', 'Retard du chantier']);
    assert.deepEqual(r.body.risques.parProjet.find((p) => p.id === a.id), { id: a.id, titre: 'Atelier', ouverts: 1, bloquants: 0, scoreMax: 16 });
    assert.deepEqual([r.body.gross, r.body.deducted, r.body.total], [C(2_500_000), C(200_000), C(2_300_000)]);
    assert.deepEqual(r.body.excluded.map((e) => [e.id, e.reason]), [[c.id, 'noRate']]);
    const unknown = await call('POST', '/portefeuille', { ...body, commonCosts: [{ key: 'x', label: 'X', amount: 1, projectIds: ['11111111-1111-4111-8111-111111111111'] }] });
    assert.equal(unknown.body.error.details.reason, 'unknownProject');
  });

  test('model migration: preview, a choice for every section that holds data, the data set aside is kept, same model refused (GP03-T001)', async () => {
    const { call } = await setup('PUB-09');
    const project = (await call('POST', '/projets', { name: 'Croissance', nature: 'autre', budget: C(500_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;
    const dossier = { model: 'GP03', mode: 'essentiel', tools: ['checklist'], swot: [], strategies: [], smart: [], bmc: { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' }, chrono: { startAt: '2027-01-03', unit: 'semaine', items: [] }, checklist: [], indicators: [] };
    assert.equal((await call('PUT', `${base}/dossier`, dossier)).status, 200);
    const v0 = (await call('GET', `${base}/modele`)).body.version;
    assert.equal((await call('PUT', `${base}/modele`, { data: { 'GP03-F001': { problem: 'Délais de livraison', beneficiary: 'Commerçants' } } }, { 'If-Match': String(v0) })).status, 200);
    const preview = await call('POST', `${base}/migration-modele`, { to: 'GP04' });
    assert.equal(preview.status, 200, JSON.stringify(preview.body));
    assert.deepEqual(preview.body.choicesNeeded, ['GP03-F001']);
    // TR01: the idea becomes a creation only with a worked Canvas, a dated qualification and a written decision.
    assert.deepEqual(preview.body.prerequis, ['noTestedCanvas', 'qualificationNotDated']);
    assert.deepEqual(preview.body.reprise, { piecesValidees: 0, piecesEnAttente: 0, coutsValides: 0, coutsEnAttente: 0 });
    let v1 = String((await call('GET', `${base}/modele`)).body.version);
    const early = await call('POST', `${base}/migration-modele`, { to: 'GP04', apply: true, choices: { 'GP03-F001': 'archiver' } }, { 'If-Match': v1 });
    assert.deepEqual([early.body.error.details.reason, early.body.error.details.missing], ['transitionPrerequisites', ['noTestedCanvas', 'qualificationNotDated', 'decisionRequired']]);
    assert.equal((await call('PUT', `${base}/dossier`, { ...dossier, bmc: { ...dossier.bmc, segments: 'Commerçants du centre' } }, { 'If-Match': v1 })).status, 200);
    assert.equal((await call('PUT', `${base}/qualification`, { context: 'creation', effectiveAt: '2027-01-03' })).status, 200);
    v1 = String((await call('GET', `${base}/modele`)).body.version);
    const refused = await call('POST', `${base}/migration-modele`, { to: 'GP04', apply: true, decision: 'Comité du 03/01 : on crée' }, { 'If-Match': v1 });
    assert.equal(refused.body.error.details.reason, 'choiceRequired');
    const bad = await call('POST', `${base}/migration-modele`, { to: 'GP04', apply: true, decision: 'Comité du 03/01 : on crée', choices: { 'GP03-F001': 'vers:nope' } }, { 'If-Match': v1 });
    assert.equal(bad.body.error.details.reason, 'invalidChoice');
    const done = await call('POST', `${base}/migration-modele`, { to: 'GP04', apply: true, decision: 'Comité du 03/01 : on crée', choices: { 'GP03-F001': 'archiver' } }, { 'If-Match': v1 });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.equal(done.body.archives, 1);
    const after = (await call('GET', `${base}/modele`)).body;
    assert.equal(after.modele, 'GP04');
    assert.deepEqual(after.donnees, {});
    const again = await call('POST', `${base}/migration-modele`, { to: 'GP04' });
    assert.equal(again.body.error.details.reason, 'sameModel');
  });

  test('employer extension: only a qualified hire triggers it, the rules not confirmed say so, the staff file is the only entry', async () => {
    const { call } = await setup();
    assert.equal((await call('GET', '/extension-employeur')).body.state, 'inactive');
    await call('POST', '/personnel', { fullName: 'Nadia B.', position: 'Comptable', contract: 'cdi', startedAt: '2026-12-01' });
    const half = (await call('GET', '/extension-employeur')).body;
    assert.deepEqual([half.triggered, half.state, half.incomplete[0].missing], [false, 'inactive', ['baseSalary']]);
    await call('POST', '/personnel', { fullName: 'Yacine M.', position: 'Technicien', contract: 'cdi', startedAt: '2026-12-01', baseSalary: C(60_000) });
    const full = (await call('GET', '/extension-employeur')).body;
    assert.deepEqual([full.triggered, full.qualifiedHires, full.reusesStaffFile, full.rules.length], [true, 1, true, 5]);
    assert.equal(full.state, full.rules.every((r) => r.confirmed) ? 'active' : 'rulesToConfirm', 'the extension is active only when every social rule is confirmed');
    assert.equal(full.rulesValidated, full.rules.every((r) => r.confirmed));
    // TR04: the hire's affiliation is to declare until its date and proof are in the individual file.
    assert.deepEqual([full.affiliations.map((a) => [a.name, a.state]), full.affiliationsToDo], [[['Yacine M.', 'toDeclare']], 1]);
  });
});

// TR02 (2026-12-23): from the creation to the operation, a decision and its external proof; the label stays apart.
describe('the move from the creation to the operation (TR02)', () => {
  test('GP04 → GP05 needs the decision and its proof; nothing else is required by the rule', async () => {
    const { transitionMissing } = await import('../../src/services/finProjectModelMigration.service.js');
    assert.deepEqual(transitionMissing('GP04', 'GP05', {}, '', null), ['decisionRequired', 'proofRequired']);
    assert.deepEqual(transitionMissing('GP04', 'GP05', {}, 'AG du 10/02', 'Kbis + PV de réception'), []);
    assert.deepEqual(transitionMissing('GP05', 'GP06', {}, null, null), [], 'another move has no such prerequisite');
  });
});

describe('MOD11: the consolidated 13-week cash of the portfolio', () => {
  test('the plans of open projects in the same currency are summed week by week; another currency and a closed project stay out', async () => {
    const { consolidatedCash } = await import('../../src/services/finPortfolio.service.js');
    const now = new Date('2026-12-24T09:00:00Z');
    const inDays = (n) => new Date(now.getTime() + n * 86_400_000);
    const projects = [
      { id: 'A', currency: 'DZD', phase: 'running', fundings: [{ label: 'Prêt', amount: 500_000, currency: 'DZD', kind: 'loan', status: 'confirmed', expectedAt: inDays(8) }], expenses: [{ label: 'Machine', amount: 300_000, currency: 'DZD', status: 'approved', spentAt: inDays(1) }], milestones: [] },
      { id: 'B', currency: 'DZD', phase: 'running', fundings: [], expenses: [{ label: 'Loyer', amount: 100_000, currency: 'DZD', status: 'approved', spentAt: inDays(9) }, { label: 'Payé', amount: 50_000, currency: 'DZD', status: 'approved', paidAt: inDays(-3), spentAt: inDays(-3) }], milestones: [] },
      { id: 'C', currency: 'EUR', phase: 'running', fundings: [], expenses: [], milestones: [] },
      { id: 'D', currency: 'DZD', phase: 'closed', fundings: [], expenses: [{ label: 'X', amount: 999_999, currency: 'DZD', status: 'approved', spentAt: inDays(1) }], milestones: [] },
    ];
    const c = consolidatedCash(projects, 'DZD', now);
    assert.equal(c.calcule, true);
    assert.equal(c.projets, 2);
    assert.deepEqual(c.autreDevise, ['C']);
    assert.deepEqual([c.semaines[0].payments, c.semaines[0].cumul], [300_000, -300_000], 'week 1: the machine');
    assert.deepEqual([c.semaines[1].receipts, c.semaines[1].payments, c.semaines[1].cumul], [500_000, 100_000, 100_000], 'week 2: the loan less the rent');
    assert.equal(c.dejaPaye, 50_000, 'already paid stays out of the weeks');
    assert.equal(c.pireSemaine.week, 1);
    assert.equal(consolidatedCash([projects[2]], 'DZD', now).calcule, false);
  });
});

describe('TST-00124: the need of a new team member', () => {
  test('the hours above the capacities and the tasks without owner, over the average declared capacity; nothing guessed without capacity', async () => {
    const { loadOf, teamNeed } = await import('../../src/utils/capacityRules.js');
    const tasks = [
      { ownerName: 'Karim', effortHours: 60, status: 'todo' },
      { ownerName: 'Lina', effortHours: 30, status: 'todo' },
      { ownerName: null, effortHours: 25, status: 'todo' },
    ];
    // Karim: 60 against 40 = 20 over; Lina: 30 against 40 = fine; unassigned 25: 45 h to cover, 40 h a person: 2 people.
    const load = loadOf(tasks, [{ name: 'Karim', hours: 40 }, { name: 'Lina', hours: 40 }]);
    assert.deepEqual(teamNeed(load), { heuresACouvrir: 45, heuresParPersonne: 40, personnesAAjouter: 2 });
    assert.equal(teamNeed(loadOf([{ ownerName: 'Karim', effortHours: 10, status: 'todo' }], [{ name: 'Karim', hours: 40 }])).personnesAAjouter, 0);
    assert.equal(teamNeed(loadOf([{ ownerName: null, effortHours: 25, status: 'todo' }], [])).personnesAAjouter, null, 'no declared capacity: not computed');
  });
});
