import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { criticalPath, ganttOf } from '../../src/utils/ganttRules.js';
import { changeProblem, compareBaselines, nextBaseline, officialDueTouched, unknownActivities } from '../../src/utils/changeRules.js';
import { allocationTotals, importOutcome, remainingOn } from '../../src/utils/allocationRules.js';

// test.txt V2-R, V2-S and V2-T (2026-12-23) — the computed Gantt, the change requests and the analytic allocations.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const day = (iso) => `${iso}T00:00:00.000Z`;

// A -> B -> D and A -> C -> D; B lasts 3 windows, C lasts 1: the critical path is A, B, D (7 windows).
const ITEMS = [
  { id: 'A', label: 'Études', from: 1, to: 2, status: 'fait', actualEnd: '2027-01-14', proofRef: 'PV' },
  { id: 'B', label: 'Gros œuvre', from: 3, to: 5, after: ['A'], status: 'en_cours' },
  { id: 'C', label: 'Permis', from: 3, to: 3, after: ['A'], status: 'a_faire' },
  { id: 'D', label: 'Réception', from: 6, to: 7, after: ['B', 'C'], status: 'a_faire' },
];

describe('the rules of the Gantt', () => {
  test('the critical path is computed from the links and the durations, with the slack of each activity', () => {
    const p = criticalPath(ITEMS);
    assert.equal(p.suffisant, true);
    assert.equal(p.duree, 7);
    assert.deepEqual(p.ids, ['A', 'B', 'D']);
    assert.equal(p.marge.C, 2, 'the permit has two windows of slack');
  });

  test('without links, without durations or without activity the path is not computed and says why', () => {
    // DATA-21: start-to-start and end-to-end links. A (1–4), B starts with A (dd) and lasts 2, C ends with A (ff) and lasts 1.
    const kinds = criticalPath([{ id: 'A', from: 1, to: 4 }, { id: 'B', from: 1, to: 2, after: ['A'], linkTypes: { A: 'dd' } }, { id: 'C', from: 4, to: 4, after: ['A'], linkTypes: { A: 'ff' } }]);
    assert.deepEqual([kinds.duree, kinds.marge.A, kinds.marge.B, kinds.marge.C], [4, 0, 2, 0]);
    const g = ganttOf({ unit: 'semaine', items: [{ id: 'A', label: 'A', from: 1, to: 4, status: 'en_cours' }, { id: 'B', label: 'B', from: 2, to: 3, status: 'en_cours', after: ['A'], linkTypes: { A: 'dd' } }] });
    const b = g.activites.find((x) => x.id === 'B');
    assert.deepEqual([b.typesLiens.A, b.chevauchements.length, b.prerequisNonLeves.length], ['dd', 0, 0], 'a start-to-start overlap is normal and A has started');
    // DATA-19: the frozen planning is version 1, an approved change that moves a window makes it 2.
    const frozenB = { version: 1, budget: 100, planning: { version: 1, items: [{ id: 'A', from: 1, to: 4 }] } };
    assert.equal(nextBaseline(frozenB, { planning: [{ id: 'A', to: 6 }] }, { changeId: 'c', number: 1, at: 'x' }).baseline.planning.version, 2);
    assert.equal(nextBaseline(frozenB, { budget: 120 }, { changeId: 'c', number: 1, at: 'x' }).baseline.planning.version, 1, 'a budget-only change keeps the planning version');
    assert.equal(criticalPath([]).motif, 'noActivity');
    assert.equal(criticalPath([{ id: 'A', from: 1, to: 2 }]).motif, 'noLink');
    assert.equal(criticalPath([{ id: 'A', from: 1, to: 2 }, { id: 'B', from: 3, to: 2, after: ['A'] }]).motif, 'noDuration');
  });

  test('a late predecessor pushes its successor (R13) and asks its revision; the reference stays intact', () => {
    const chrono = { startAt: '2027-01-04', unit: 'semaine', items: [
      { id: 'A', label: 'Études', from: 1, to: 2, status: 'en_cours', revisedFrom: 1, revisedTo: 3 },
      { id: 'B', label: 'Gros œuvre', from: 3, to: 5, after: ['A'], status: 'a_faire' },
    ] };
    const frozen = { startAt: '2027-01-04', unit: 'semaine', items: [{ id: 'A', from: 1, to: 2 }, { id: 'B', from: 3, to: 5 }] };
    const g = ganttOf(chrono, frozen);
    const b = g.activites.find((a) => a.id === 'B');
    // R13 (2026-12-23): A ends one week late, B is pushed one week: no overlap is created by the delay.
    assert.deepEqual([b.fenetre, b.decaleeDe, b.decaleePar, b.chevauchements], [[4, 6], 1, ['A'], []]);
    assert.equal(b.retardFenetres, 1, 'B now ends one window after its reference');
    assert.deepEqual(g.aReviser, ['B']);
    assert.equal(g.activites.find((a) => a.id === 'A').retardFenetres, 1);
    assert.equal(g.referenceIntacte, true);
    assert.deepEqual(frozen.items[0], { id: 'A', from: 1, to: 2 }, 'the frozen reference is not touched');
    assert.equal(g.activites.find((a) => a.id === 'A').retardJours, 7, 'one week of delay on the end, from the reference');
  });

  test('a prerequisite not lifted: started while one it follows is not done', () => {
    const g = ganttOf({ startAt: '2027-01-04', unit: 'semaine', items: [
      { id: 'A', label: 'Études', from: 1, to: 2, status: 'a_faire' },
      { id: 'B', label: 'Gros œuvre', from: 3, to: 5, after: ['A'], status: 'en_cours' },
    ] });
    assert.deepEqual(g.activites.find((a) => a.id === 'B').prerequisNonLeves, ['A']);
    assert.deepEqual(g.activites.find((a) => a.id === 'A').prerequisNonLeves, []);
  });
});

describe('the rules of the changes', () => {
  test('a request needs its reason and at least one impact analysed', () => {
    assert.equal(changeProblem({ reason: '', impacts: { cost: '+10 %' } }).reason, 'reasonRequired');
    assert.equal(changeProblem({ reason: 'Le fournisseur augmente ses prix' }).reason, 'impactRequired');
    assert.equal(changeProblem({ reason: 'Le fournisseur augmente ses prix', impacts: { cost: '  ' } }).reason, 'impactRequired');
    assert.equal(changeProblem({ reason: 'Le fournisseur augmente ses prix', impacts: { cost: '+10 %' } }), null);
  });

  test('an official due date is never moved; an unknown activity is refused', () => {
    const frozen = [{ id: 'A', from: 1, to: 2, officialDue: '2027-02-01' }, { id: 'B', from: 3, to: 5, officialDue: null }];
    assert.deepEqual(officialDueTouched({ planning: [{ id: 'A', to: 4 }, { id: 'B', to: 6 }] }, frozen), ['A']);
    assert.deepEqual(unknownActivities({ planning: [{ id: 'Z', to: 4 }] }, frozen), ['Z']);
  });

  test('the new reference keeps the old one in its history and the comparison shows what moved', () => {
    const old = { version: 1, budget: C(1_000_000), figeLe: '2026-12-01', planning: { startAt: '2027-01-04', unit: 'semaine', items: [{ id: 'A', from: 1, to: 2 }, { id: 'B', from: 3, to: 5 }] } };
    const { baseline } = nextBaseline(old, { budget: C(1_100_000), planning: [{ id: 'B', to: 6 }] }, { changeId: 'c1', number: 1, at: '2026-12-23' });
    assert.equal(baseline.version, 2);
    assert.equal(baseline.budget, C(1_100_000));
    assert.deepEqual(baseline.planning.items.find((i) => i.id === 'B'), { id: 'B', from: 3, to: 6 });
    assert.equal(baseline.historique.length, 1);
    assert.equal(baseline.historique[0].budget, C(1_000_000));
    assert.deepEqual(old.planning.items[1], { id: 'B', from: 3, to: 5 }, 'the old object is not changed');
    const cmp = compareBaselines(old, baseline);
    assert.deepEqual([cmp.budget.ecart, cmp.planning, cmp.changed], [C(100_000), [{ id: 'B', avant: [3, 5], apres: [3, 6] }], true]);
  });
});

describe('the rules of the allocations', () => {
  test('the free amount of a source is what the active allocations have not used', () => {
    assert.equal(remainingOn(1000, []), 1000);
    assert.equal(remainingOn(1000, [{ status: 'active', amount: 600 }, { status: 'reversed', amount: 300 }]), 400);
  });

  test('an import with the same key and the same content is the same result; other content is a conflict', () => {
    const row = { sourceKind: 'document', sourceId: 'd1', amount: 500, workPackageId: null };
    assert.equal(importOutcome(null, row), 'new');
    assert.equal(importOutcome({ ...row }, row), 'same');
    assert.equal(importOutcome({ ...row, amount: 400 }, row), 'conflict');
  });

  test('the totals by work package and by currency; another currency is never converted', () => {
    const t1 = allocationTotals([
      { status: 'active', amount: 300, currency: 'DZD', workPackageId: 'L1' },
      { status: 'active', amount: 200, currency: 'DZD', workPackageId: null },
      { status: 'active', amount: 50, currency: 'EUR', workPackageId: 'L1' },
      { status: 'reversed', amount: 999, currency: 'DZD', workPackageId: 'L1' },
    ], 'DZD');
    assert.equal(t1.total, 500);
    assert.deepEqual(t1.autresDevises, { EUR: 50 });
    assert.deepEqual([t1.lignes, t1.corrigees], [3, 1]);
  });
});

describe('the Gantt, the changes and the allocations of a project through the API', () => {
  test('a change moves the reference only when approved; the allocations never exceed the source and an import replays', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    const project = (await call('POST', '/projets', { name: 'Nouvel atelier', nature: 'construction', budget: C(1_000_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;
    const version = async () => String((await call('GET', '/projets')).body.projets.find((p) => p.id === project.id).version);
    const BMC = { segments: 'A', valeur: 'B', canaux: 'C', relations: 'D', revenus: 'E', ressources: 'F', activites: 'G', partenaires: 'H', couts: 'I' };
    const chrono = { startAt: '2027-01-04', unit: 'semaine', items: ITEMS.map(({ actualEnd, proofRef, ...i }) => ({ ...i, ...(i.id === 'D' ? { officialDue: '2027-03-01', officialSource: 'Permis de construire' } : {}) })) };

    assert.equal((await call('GET', `${base}/gantt`)).body.applicable, false, 'no chronogram yet');
    assert.equal((await call('POST', `${base}/changements`, { title: 'Hausse', reason: 'Prix', impacts: { cost: '+10 %' } }, { 'Idempotency-Key': 'c-0' })).body.error.details.reason, 'noBaseline', 'before the approval there is nothing to change');
    assert.equal((await call('PUT', `${base}/dossier`, { model: 'GP01', mode: 'structure', tools: ['smart'], swot: [], strategies: [], smart: [{ id: 'O1', label: 'Objectif validé', indicator: 'Mesure', base: 0, baseUnit: 'u', baseDate: '2027-01-04', target: 1, operator: '>=', unit: 'u', dueAt: '2027-06-30', owner: 'Porteur', status: 'valide', measure: null }], bmc: BMC, chrono, checklist: [], indicators: [] }, { 'If-Match': await version() })).status, 200);

    let gantt = (await call('GET', `${base}/gantt`)).body;
    assert.equal(gantt.cheminCritique.suffisant, true);
    assert.deepEqual(gantt.cheminCritique.ids, ['A', 'B', 'D']);
    assert.equal(gantt.referenceIntacte, false, 'not approved yet');

    // Walk to the approval.
    assert.equal((await call('PUT', `${base}/fiche`, { objective: 'Ouvrir un atelier', deliverables: ['Local'] })).status, 200);
    await call('PUT', base, { managerName: 'Karim' });
    await call('PUT', `${base}/qualification`, { context: 'creation', objective: 'Ouvrir un atelier', activity: 'Menuiserie' });
    await call('POST', `${base}/budget/approuver`, {});
    await call('POST', `${base}/jalons`, { label: 'Gros œuvre', weight: 50 });
    await call('POST', '/risques-projets', { scope: 'Atelier', projectId: project.id, title: 'Retard', category: 'delai', probability: 2, impact: 2, ownerName: 'Karim' });
    for (const to of ['framed', 'validating', 'approved']) assert.equal((await call('POST', `${base}/cycle`, { to })).status, 200, to);
    assert.equal((await call('GET', `${base}/gantt`)).body.referenceIntacte, true);

    // A change request: refused without impact, without a known activity, and on an official due date.
    const post = (body, key) => call('POST', `${base}/changements`, body, { 'Idempotency-Key': key });
    assert.equal((await post({ title: 'Hausse', reason: 'Le fournisseur augmente' }, 'c-1')).body.error.details.reason, 'impactRequired');
    assert.equal((await post({ title: 'Hausse', reason: 'Le fournisseur augmente', impacts: { cost: '+10 %' }, proposal: { planning: [{ id: 'Z', to: 9 }] } }, 'c-2')).body.error.details.reason, 'unknownActivity');
    const official = await post({ title: 'Report', reason: 'Retard du permis', impacts: { delay: '+2 semaines' }, proposal: { planning: [{ id: 'D', to: 9 }] } }, 'c-3');
    assert.equal(official.body.error.details.reason, 'officialDueFrozen');
    const request = await post({ title: 'Hausse des prix', reason: 'Le fournisseur augmente ses prix', impacts: { cost: '+10 %', delay: '+1 semaine' }, proposal: { budget: C(1_100_000), planning: [{ id: 'B', to: 6 }] } }, 'c-4');
    assert.equal(request.status, 201, JSON.stringify(request.body));
    assert.deepEqual([request.body.numero, request.body.statut, request.body.versionAvant], [1, 'submitted', 1]);

    let view = (await call('GET', `${base}/changements`)).body;
    assert.equal(view.referenceVersion, 1);
    assert.equal(view.reference.budget, C(1_000_000), 'a request changes nothing');
    assert.equal(view.enAttente, 1);

    const decide = (id, body, key) => call('POST', `${base}/changements/${id}/decider`, body, { 'Idempotency-Key': key });
    const approved = await decide(request.body.id, { decision: 'approved', note: 'Validé en comité' }, 'd-1');
    assert.equal(approved.status, 200, JSON.stringify(approved.body));
    assert.deepEqual([approved.body.statut, approved.body.versionApres], ['approved', 2]);
    assert.deepEqual(approved.body.proposition.comparaison.budget, { avant: C(1_000_000), apres: C(1_100_000), ecart: C(100_000) });
    assert.deepEqual(approved.body.proposition.comparaison.planning, [{ id: 'B', avant: [3, 5], apres: [3, 6] }]);
    assert.equal((await decide(request.body.id, { decision: 'rejected' }, 'd-2')).body.error.details.reason, 'alreadyDecided');

    view = (await call('GET', `${base}/changements`)).body;
    assert.deepEqual([view.referenceVersion, view.reference.budget, view.reference.historique.length, view.reference.historique[0].budget], [2, C(1_100_000), 1, C(1_000_000)]);
    const detail = (await call('GET', '/projets')).body.projets.find((p) => p.id === project.id);
    assert.equal(detail.budget, C(1_100_000));
    gantt = (await call('GET', `${base}/gantt`)).body;
    assert.deepEqual(gantt.activites.find((a) => a.id === 'B').fenetre, [3, 6], 'the dossier follows the new reference');
    assert.equal(gantt.activites.find((a) => a.id === 'D').echeanceOfficielle, '2027-03-01', 'the official due date did not move');

    const second = await post({ title: 'Autre', reason: 'Raison suffisante', impacts: { quality: 'Meilleure' } }, 'c-5');
    assert.equal((await decide(second.body.id, { decision: 'rejected', note: 'Non' }, 'd-3')).body.statut, 'rejected');
    assert.equal((await call('GET', `${base}/changements`)).body.referenceVersion, 2, 'a rejection moves nothing');

    // The allocations: an invoice of 1 000 000 excluding tax, a payment of 300 000.
    const invoice = await call('POST', '/documents', { docType: 'invoice', kind: 'purchase', number: 'FOUR-1', label: 'Matériaux', issuedAt: day('2026-12-01'), dueAt: day('2027-01-01'), currency: 'DZD', lines: [{ label: 'Matériaux', quantity: 1, unitPrice: C(1_000_000) }] });
    assert.equal(invoice.status, 201, JSON.stringify(invoice.body));
    const docId = invoice.body.document.id;
    const payment = await call('POST', `/documents/${docId}/reglements`, { value: C(300_000), currency: 'DZD', receivedAt: '2026-12-10' });
    assert.equal(payment.status, 201, JSON.stringify(payment.body));
    const payId = payment.body.reglement.id;
    const imp = (rows) => call('POST', `${base}/analytique/import`, { rows });
    assert.equal((await call('GET', `${base}/analytique`)).body.ecritureAutomatique, false);
    assert.equal((await imp([{ importKey: 'i-1', sourceKind: 'document', sourceId: 'inconnu', amount: C(1) }])).body.error.details.reason, 'sourceNotFound');
    assert.equal((await imp([{ importKey: 'i-1', sourceKind: 'document', sourceId: docId, amount: C(1_000_001) }])).body.error.details.reason, 'exceedsSource');
    const first = await imp([{ importKey: 'i-1', sourceKind: 'document', sourceId: docId, amount: C(600_000), note: 'Part du projet' }]);
    assert.equal(first.status, 201, JSON.stringify(first.body));
    assert.deepEqual([first.body.creees, first.body.rejouees], [1, 0]);
    const replay = await imp([{ importKey: 'i-1', sourceKind: 'document', sourceId: docId, amount: C(600_000) }]);
    assert.deepEqual([replay.body.creees, replay.body.rejouees], [0, 1], 'the same key and content: the same result, nothing doubled');
    assert.equal((await imp([{ importKey: 'i-1', sourceKind: 'document', sourceId: docId, amount: C(500_000) }])).body.error.details.reason, 'keyConflict');
    assert.equal((await imp([{ importKey: 'i-2', sourceKind: 'document', sourceId: docId, amount: C(400_001) }])).body.error.details.reason, 'exceedsSource', '600 000 + 400 001 is above the invoice');
    assert.equal((await imp([{ importKey: 'i-2', sourceKind: 'document', sourceId: docId, amount: C(400_000) }])).status, 201, 'exactly the rest');
    assert.equal((await imp([{ importKey: 'p-1', sourceKind: 'payment', sourceId: payId, amount: C(300_001) }])).body.error.details.reason, 'exceedsSource', 'a payment is a source too');
    assert.equal((await imp([{ importKey: 'p-1', sourceKind: 'payment', sourceId: payId, amount: C(300_000) }])).status, 201);

    let analytic = (await call('GET', `${base}/analytique`)).body;
    assert.equal(analytic.totaux.total, C(1_300_000));
    // A correction keeps the row and frees the amount.
    const target = analytic.allocations.find((a) => a.cle === 'i-1');
    assert.equal((await call('POST', `${base}/analytique/${target.id}/corriger`, { reason: 'x' }, { 'Idempotency-Key': 'r-0' })).status, 400);
    const reversed = await call('POST', `${base}/analytique/${target.id}/corriger`, { reason: 'Mauvaise affectation' }, { 'Idempotency-Key': 'r-1' });
    assert.equal(reversed.status, 200, JSON.stringify(reversed.body));
    assert.equal(reversed.body.statut, 'reversed');
    assert.equal((await call('POST', `${base}/analytique/${target.id}/corriger`, { reason: 'Encore' }, { 'Idempotency-Key': 'r-2' })).body.error.details.reason, 'alreadyReversed');
    analytic = (await call('GET', `${base}/analytique`)).body;
    assert.equal(analytic.allocations.length >= 2, true, 'the reversed row is kept');
    assert.equal(analytic.totaux.corrigees, 1);
    assert.equal((await imp([{ importKey: 'i-3', sourceKind: 'document', sourceId: docId, amount: C(600_000) }])).status, 201, 'the freed amount can be allocated again');
  });
});
