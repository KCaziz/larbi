import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { cadenceOf, reviewProblem, reviewSummary } from '../../src/utils/projectReviewRules.js';

// test.txt V2-Q (2026-12-23) — the reviews and decisions: never without a reason, a pivot or a stop needs its evidence and an
// impact, the rhythm follows the mode, a review is never rewritten.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const NOW = new Date('2026-12-23T10:00:00Z');
const C = (n) => Math.round(n * 100);

describe('the rules of the reviews', () => {
  test('a reason is always needed; a pivot or a stop also needs its evidence and one impact', () => {
    assert.equal(reviewProblem({ decision: 'continue', reason: '' }).reason, 'reasonRequired');
    assert.equal(reviewProblem({ decision: 'continue', reason: 'Tout va bien' }), null);
    assert.equal(reviewProblem({ decision: 'defer', reason: 'Attente de l’autorisation' }), null);
    assert.equal(reviewProblem({ decision: 'pivot', reason: 'Le marché a changé' }).reason, 'evidenceRequired');
    assert.equal(reviewProblem({ decision: 'pivot', reason: 'Le marché a changé', evidence: 'Étude du 12/12' }).reason, 'impactRequired');
    assert.equal(reviewProblem({ decision: 'stop', reason: 'Plus de financement', evidence: 'Courrier de la banque', impacts: { cost: '  ' } }).reason, 'impactRequired', 'a blank impact is no impact');
    assert.equal(reviewProblem({ decision: 'stop', reason: 'Plus de financement', evidence: 'Courrier de la banque', impacts: { cost: 'Perte de 200 000' } }), null);
  });

  test('a short project is reviewed every 7 days, an advanced one every 30, both adjustable; late without a first review', () => {
    const at = (iso, extra = {}) => cadenceOf({ mode: 'essentiel', reviews: [{ decidedAt: iso }], now: NOW, ...extra });
    assert.deepEqual([at('2026-12-18').prochaine, at('2026-12-18').enRetard], ['2026-12-25', false]);
    assert.deepEqual([at('2026-12-10').prochaine, at('2026-12-10').enRetard], ['2026-12-17', true]);
    assert.equal(at('2026-12-10', { days: 14 }).enRetard, false, 'a fortnight rhythm: due on the 24th');
    assert.equal(cadenceOf({ mode: 'avance', reviews: [{ decidedAt: '2026-12-01' }], now: NOW }).prochaine, '2026-12-31');
    assert.equal(cadenceOf({ mode: 'essentiel', reviews: [], now: NOW }).enRetard, true);
    assert.equal(cadenceOf({ mode: null, reviews: [], now: NOW }).inconnue, true, 'no mode: nothing is expected');
  });

  test('a structured project is due at each milestone passed with no review since', () => {
    const milestones = [{ label: 'Gros œuvre', dueAt: '2026-12-15', status: 'planned' }, { label: 'Toiture', dueAt: '2027-01-20', status: 'planned' }];
    const late = cadenceOf({ mode: 'structure', reviews: [], milestones, now: NOW });
    assert.deepEqual([late.enRetard, late.prochaine, late.motif], [true, '2026-12-15', 'Gros œuvre']);
    const done = cadenceOf({ mode: 'structure', reviews: [{ decidedAt: '2026-12-16' }], milestones, now: NOW });
    assert.deepEqual([done.enRetard, done.prochaine, done.motif], [false, '2027-01-20', 'Toiture']);
  });

  test('the summary counts the decisions and lists the open actions', () => {
    const rows = [
      { id: 'b', decision: 'pivot', decidedAt: '2026-12-20', actions: [{ label: 'Refaire le plan', owner: 'Karim', doneAt: null }] },
      { id: 'a', decision: 'continue', decidedAt: '2026-12-10', actions: [{ label: 'Fait', doneAt: '2026-12-11' }] },
    ];
    const s = reviewSummary(rows);
    assert.deepEqual(s.parDecision, { continue: 1, pivot: 1, defer: 0, stop: 0 });
    assert.equal(s.derniere.decision, 'pivot');
    assert.deepEqual(s.actionsOuvertes.map((a) => a.label), ['Refaire le plan']);
  });
});

describe('the reviews of a project through the API', () => {
  test('recorded with author and date, refused without proof, never rewritten, journalled', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    const project = (await call('POST', '/projets', { name: 'Nouvel atelier', nature: 'construction', budget: C(1_000_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;
    const version = async () => String((await call('GET', '/projets')).body.projets.find((p) => p.id === project.id).version);
    const dossier = (mode) => ({ model: 'GP01', mode, tools: ['smart'], swot: [], strategies: [], smart: [], bmc: { segments: 'A', valeur: 'B', canaux: 'C', relations: 'D', revenus: 'E', ressources: 'F', activites: 'G', partenaires: 'H', couts: 'I' }, chrono: { startAt: '2027-01-04', unit: 'semaine', items: [] }, checklist: [], indicators: [] });

    assert.equal((await call('GET', `${base}/revues`)).body.rythme.inconnue, true, 'no dossier: no rhythm');
    assert.equal((await call('PUT', `${base}/dossier`, dossier('essentiel'), { 'If-Match': await version() })).status, 200);
    const empty = (await call('GET', `${base}/revues`)).body;
    assert.deepEqual([empty.synthese.total, empty.rythme.kind, empty.rythme.jours, empty.rythme.enRetard], [0, 'weekly', 7, true]);

    assert.equal((await call('POST', `${base}/revues`, { kind: 'weekly', decision: 'continue', reason: '' })).status, 400);
    assert.equal((await call('POST', `${base}/revues`, { kind: 'committee', decision: 'pivot', reason: 'Le marché a changé' }, { 'Idempotency-Key': 'rev-1' })).body.error.details.reason, 'evidenceRequired');
    assert.equal((await call('POST', `${base}/revues`, { kind: 'weekly', decision: 'continue', reason: 'Dans les temps', decidedAt: '2027-12-01' }, { 'Idempotency-Key': 'rev-2' })).body.error.details.reason, 'decidedInFuture');

    const first = await call('POST', `${base}/revues`, { kind: 'weekly', decision: 'continue', reason: 'Dans les temps', actions: [{ label: 'Commander les machines', owner: 'Karim', dueAt: '2027-01-10' }] }, { 'Idempotency-Key': 'rev-3' });
    assert.equal(first.status, 201, JSON.stringify(first.body));
    const pivot = await call('POST', `${base}/revues`, { kind: 'committee', decision: 'pivot', reason: 'Le marché a changé', evidence: 'Étude du 12/12', impacts: { cost: '+10 %', delay: '2 mois' } }, { 'Idempotency-Key': 'rev-4' });
    assert.equal(pivot.status, 201, JSON.stringify(pivot.body));
    assert.ok(pivot.body.auteur, 'the author is the signed-in member, not a field of the request');
    assert.equal((await call('POST', `${base}/revues`, { kind: 'weekly', decision: 'continue', reason: 'Dans les temps', auteur: 'quelqu’un' }, { 'Idempotency-Key': 'rev-5' })).status, 400, 'the author cannot be given');

    const view = (await call('GET', `${base}/revues`)).body;
    assert.deepEqual([view.synthese.total, view.synthese.parDecision.continue, view.synthese.parDecision.pivot], [2, 1, 1]);
    assert.equal(view.synthese.actionsOuvertes.length, 1);
    assert.equal(view.rythme.enRetard, false, 'a review was recorded today');
    // Never rewritten: there is no route to change or delete one.
    assert.equal((await call('PUT', `${base}/revues/${first.body.id}`, { reason: 'Autre' })).status, 404);
    assert.equal((await call('DELETE', `${base}/revues/${first.body.id}`)).status, 404);

    // A rhythm of 14 days is a setting of the project.
    assert.equal((await call('PUT', `${base}/alertes`, { thresholds: { reviewDays: 14 } }, { 'If-Match': await version() })).status, 200);
    assert.equal((await call('GET', `${base}/revues`)).body.rythme.jours, 14);

    // SOC-F038: an action is followed up with its proof; it cannot be done without one, and can be opened again.
    const firstId = first.body.id;
    assert.equal((await call('PUT', `${base}/revues/${firstId}/actions/0`, { done: true })).body.error.details.reason, 'actionProofRequired');
    assert.equal((await call('PUT', `${base}/revues/${firstId}/actions/5`, { done: true, proof: 'Bon de commande' })).status, 404);
    const doneA = await call('PUT', `${base}/revues/${firstId}/actions/0`, { done: true, proof: 'Bon de commande n° 18' });
    assert.equal(doneA.status, 200, JSON.stringify(doneA.body));
    assert.deepEqual([doneA.body.actions[0].faite, doneA.body.actions[0].preuve, doneA.body.decision], [true, 'Bon de commande n° 18', 'continue'], 'the decision itself is unchanged');
    assert.equal((await call('GET', `${base}/revues`)).body.synthese.actionsOuvertes.length, 0);
    assert.equal((await call('PUT', `${base}/revues/${firstId}/actions/0`, { done: false })).body.actions[0].faite, false);
    assert.equal((await call('GET', `${base}/revues`)).body.synthese.actionsOuvertes[0].index, 0);
    const logged = (await call('GET', '/journal')).body.journal.filter((e) => e.action === 'project.review.action.done' || e.action === 'project.review.action.reopened');
    assert.equal(logged.length, 2, 'both moves are journalled');

    // DATA-42: a review can name a change request of the project, and only one of it.
    assert.equal((await call('POST', `${base}/revues`, { kind: 'weekly', decision: 'continue', reason: 'Dans les temps', changeId: '00000000-0000-4000-8000-000000000000' }, { 'Idempotency-Key': 'rev-6' })).body.error.details.reason, 'changeUnknown');

    // A stranger sees nothing.
    const stranger = await t.adult();
    assert.notEqual((await t.request('GET', `/fin/entreprise${base}/revues`, { user: stranger, headers: as })).status, 200);
  });
});
