import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { approvalCheck, approvalRule, changeImpact, delegationProblem } from '../../src/utils/changeDelegationRules.js';
import { reusedHypotheses } from '../../src/utils/hypothesisRules.js';
import { firmHorizonEnd, planningOf, windowDates } from '../../src/utils/planningRules.js';
import { ganttMilestones, ganttOf, windowOfDate } from '../../src/utils/ganttRules.js';
import { MEASURE_FORMULA_HISTORY, formulaOf, snapshotView } from '../../src/utils/projectBudgetRules.js';

// test.txt, gestion de projet commune (2026-12-23): GP-F14 (an approved Canvas taken by another project), GP-F07 and SOC-F008
// (the steering view of the projects), SOC-F023 (the gaps reference / revised / actual with proof, the indicative horizon),
// SOC-F036 and MOD14 (the approval of a change by delegation or by committee), DATA-50 (the version of each measure's
// calculation, kept with the values recorded).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);

describe('the rules of the approval of a change (SOC-F036) (SOC-T036)', () => {
  const baseline = { version: 1, budget: C(1_000_000), planning: { unit: 'semaine', items: [{ id: 'B', from: 3, to: 5 }] } };

  test('the impact is the rise of the budget and the most days an end moves later', () => {
    assert.deepEqual(changeImpact(baseline, { budget: C(1_040_000), planning: [{ id: 'B', to: 6 }] }), { hausseBudget: C(40_000), retardJours: 7 });
    assert.deepEqual(changeImpact(baseline, { budget: C(900_000), planning: [{ id: 'B', to: 4 }] }), { hausseBudget: 0, retardJours: 0 }, 'a fall or an earlier end is no rise');
    assert.deepEqual(changeImpact(baseline, null), { hausseBudget: 0, retardJours: 0 });
  });

  test('the rule follows the mode; the auto-entrepreneur decides alone', () => {
    assert.equal(approvalRule({ mode: 'essentiel' }).type, 'porteur');
    assert.deepEqual(approvalRule({ mode: 'structure' }), { type: 'porteur', delegationNonDefinie: true });
    assert.equal(approvalRule({ mode: 'structure', delegation: { approvers: [{ userId: 'u2' }] } }).type, 'delegation');
    assert.deepEqual(approvalRule({ mode: 'avance' }), { type: 'comite', taille: 2 });
    assert.deepEqual(approvalRule({ mode: 'avance', delegation: { committeeSize: 3 } }), { type: 'comite', taille: 3 });
    assert.equal(approvalRule({ mode: 'avance', publicKey: 'PUB-02' }).type, 'titulaire');
  });

  test('a delegate approves within the ceiling, never their own request; the owner is above every delegation', () => {
    const rule = approvalRule({ mode: 'structure', delegation: { approvers: [{ userId: 'u2', maxAmount: C(50_000), maxDelayDays: 7 }] } });
    const delegate = { userId: 'u2', role: 'finance_manager' };
    const small = { hausseBudget: C(40_000), retardJours: 7 };
    assert.deepEqual(approvalCheck({ rule, member: delegate, access: 'manage', impact: small, requestedById: 'u1' }), { ok: true, complete: true });
    assert.equal(approvalCheck({ rule, member: delegate, access: 'manage', impact: { hausseBudget: C(50_001), retardJours: 0 }, requestedById: 'u1' }).reason, 'outsideDelegation');
    assert.equal(approvalCheck({ rule, member: delegate, access: 'manage', impact: { hausseBudget: 0, retardJours: 8 }, requestedById: 'u1' }).reason, 'outsideDelegation');
    assert.equal(approvalCheck({ rule, member: delegate, access: 'manage', impact: small, requestedById: 'u2' }).reason, 'ownChangeRequest');
    assert.equal(approvalCheck({ rule, member: { userId: 'u3', role: 'finance_manager' }, access: 'manage', impact: small, requestedById: 'u1' }).reason, 'outsideDelegation', 'a manager without delegation');
    assert.equal(approvalCheck({ rule, member: { userId: 'u1', role: 'owner' }, access: 'manage', impact: { hausseBudget: C(9_000_000), retardJours: 300 }, requestedById: 'u1' }).ok, true);
    assert.equal(approvalCheck({ rule, member: delegate, access: 'contribute', impact: small, requestedById: 'u1' }).reason, 'projectAccessForbidden');
  });

  test('a committee needs N different people; the requester does not count; one person approves once', () => {
    const rule = approvalRule({ mode: 'avance' });
    const m = (userId) => ({ userId, role: 'finance_manager' });
    assert.equal(approvalCheck({ rule, member: m('u1'), access: 'manage', impact: {}, approvals: [], requestedById: 'u1' }).reason, 'ownChangeRequest');
    assert.deepEqual(approvalCheck({ rule, member: m('u2'), access: 'manage', impact: {}, approvals: [], requestedById: 'u1' }), { ok: true, complete: false });
    assert.equal(approvalCheck({ rule, member: m('u2'), access: 'manage', impact: {}, approvals: [{ userId: 'u2' }], requestedById: 'u1' }).reason, 'alreadyApprovedByYou');
    assert.deepEqual(approvalCheck({ rule, member: m('u3'), access: 'manage', impact: {}, approvals: [{ userId: 'u2' }], requestedById: 'u1' }), { ok: true, complete: true });
  });

  test('a delegate is one of those who manage the project, once', () => {
    const managers = new Set(['u1', 'u2']);
    assert.equal(delegationProblem({ approvers: [{ userId: 'u9' }] }, managers).reason, 'delegateNotManager');
    assert.equal(delegationProblem({ approvers: [{ userId: 'u2' }, { userId: 'u2' }] }, managers).reason, 'delegateTwice');
    assert.equal(delegationProblem({ approvers: [{ userId: 'u2' }] }, managers), null);
  });
});

describe('the rules of the Canvas taken, the planning gaps and the measure versions', () => {
  test('GP-F14: the hypotheses taken go back to « à tester », keep only what describes them, and are not taken twice', () => {
    const own = [{ id: 'H2', block: 'segments', text: 'Les artisans paient', decision: 'a_tester' }];
    const source = [
      { id: 'H1', block: 'segments', text: 'Les artisans paient', decision: 'confirmee', evidence: 'Entretiens', result: '8 sur 10' },
      { id: 'H4', block: 'valeur', text: 'Livraison en 48 h', criticality: 'elevee', threshold: '80 %', method: 'Pilote', owner: 'Karim', cost: C(20_000), decision: 'confirmee', evidence: 'Pilote', result: '85 %' },
    ];
    const taken = reusedHypotheses(own, source, 'p-src');
    assert.equal(taken.length, 1, 'the same block and text is not taken twice');
    assert.deepEqual(taken[0], { id: 'H3', block: 'valeur', text: 'Livraison en 48 h', criticality: 'elevee', threshold: '80 %', method: 'Pilote', decision: 'a_tester', origine: { projectId: 'p-src', id: 'H4', decision: 'confirmee', resultat: '85 %' } });
  });

  test('SOC-F023: gaps against the reference; an actual date counts only with its proof; beyond the firm horizon a window is indicative (SOC-T023)', () => {
    const frozen = { startAt: '2027-01-04', unit: 'semaine', items: [{ id: 'A', from: 1, to: 2 }, { id: 'B', from: 3, to: 4 }, { id: 'C', from: 30, to: 31 }] };
    const chrono = { startAt: '2027-01-04', unit: 'semaine', items: [
      { id: 'A', label: 'Études', from: 1, to: 2, status: 'fait', actualStart: '2027-01-04', actualEnd: '2027-01-20', proofRef: 'PV-1' },
      { id: 'B', label: 'Travaux', from: 3, to: 4, revisedFrom: 3, revisedTo: 5, status: 'en_cours', actualStart: '2027-01-18' },
      { id: 'C', label: 'Extension', from: 30, to: 31, status: 'a_faire' },
    ] };
    const p = planningOf(chrono, frozen, new Date('2027-01-04T10:00:00Z'));
    const [a, b, c] = p.activites;
    // A: reference 2027-01-04 → 2027-01-17; actual end 2027-01-20 with proof: 3 days late.
    assert.deepEqual(a.ecartReel, { debutJours: 0, finJours: 3 });
    assert.equal(a.ecartReelRevise, 3);
    // B: revised one week later; an actual start without proof is not the real.
    assert.deepEqual(b.ecartRevise, { debutJours: 0, finJours: 7 });
    assert.equal(b.ecartReel, null);
    assert.equal(b.reelSansPreuve, true);
    assert.deepEqual([a.indicatif, b.indicatif, c.indicatif], [false, false, true], 'week 30 is beyond 13 weeks from today');
    assert.deepEqual(p.ecarts, { reviseesEnRetard: ['B'], reviseesEnAvance: [], reellesEnRetard: ['A'], reellesProuvees: 1, reellesSansPreuve: ['B'] });
    assert.deepEqual(p.indicatives, ['C']);
    assert.deepEqual(firmHorizonEnd('semaine', null, new Date('2027-01-04T10:00:00Z')), { fenetres: 13, parDefaut: true, fin: '2027-04-05' });
    assert.deepEqual(firmHorizonEnd('mois', 6, new Date('2027-01-31T10:00:00Z')), { fenetres: 6, parDefaut: false, fin: '2027-07-31' });
  });

  test('DATA-50: every measure has a dated version history; a value recorded under another version says so', () => {
    assert.equal(Object.keys(MEASURE_FORMULA_HISTORY).length, 12);
    assert.deepEqual(formulaOf('M-CPI').version, '1.0');
    assert.equal(formulaOf('M-CPI').depuis, '2026-12-23');
    const rows = snapshotView([{ le: 'x', mesures: [{ code: 'M-CPI', valeur: 1.1, version: '1.0' }, { code: 'M-SPI', valeur: 0.9, version: '0.9' }] }]);
    assert.deepEqual(rows[0].mesures.map((m) => m.formuleChangee), [false, true]);
  });
});

describe('the project governance, end to end', () => {
  test('steering view, Canvas taken, delegation and committee, recorded measures', async () => {
    const owner = await t.adult();
    const second = await t.adult();
    const third = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: { ...as, ...extra }, json });
    for (const u of [second, third]) {
      const invited = await call('POST', '/membres', { email: u.email, role: 'finance_manager' });
      assert.equal(invited.status, 201, JSON.stringify(invited.body));
      await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: u });
    }
    const make = async (name) => (await call('POST', '/projets', { name, nature: 'construction', budget: C(1_000_000), currency: 'DZD' })).body.projet;
    const version = async (id) => String((await call('GET', '/projets')).body.projets.find((p) => p.id === id).version);
    const BMC = { segments: 'Artisans', valeur: 'Atelier partagé', canaux: 'Bouche à oreille', relations: 'Abonnement', revenus: 'Location', ressources: 'Local', activites: 'Accueil', partenaires: 'Chambre des métiers', couts: 'Loyer' };
    const chrono = { startAt: '2027-01-04', unit: 'semaine', items: [{ id: 'A', label: 'Études', from: 1, to: 2, status: 'a_faire' }, { id: 'B', label: 'Travaux', from: 3, to: 5, after: ['A'], status: 'a_faire' }] };
    const dossier = (mode, extra = {}) => ({ model: 'GP06', mode, tools: ['smart'], swot: [], strategies: [], smart: [{ id: 'O1', label: 'Objectif validé', indicator: 'Mesure', base: 0, baseUnit: 'u', baseDate: '2027-01-04', target: 1, operator: '>=', unit: 'u', dueAt: '2027-06-30', owner: 'Porteur', status: 'valide', measure: null }], bmc: BMC, chrono, checklist: [], indicators: [], ...extra });

    // P1 is approved (J3): its Canvas is frozen.
    const p1 = await make('Atelier partagé');
    const b1 = `/projets/${p1.id}`;
    const hyp = [{ id: 'H1', block: 'segments', text: 'Les artisans louent à la journée', criticality: 'moyenne', decision: 'confirmee', evidence: 'Enquête', result: '12 sur 20' }];
    assert.equal((await call('PUT', `${b1}/dossier`, dossier('structure', { hypotheses: hyp }), { 'If-Match': await version(p1.id) })).status, 200);
    await call('PUT', `${b1}/fiche`, { objective: 'Ouvrir un atelier', deliverables: ['Local'] });
    await call('PUT', b1, { managerName: 'Karim' });
    await call('PUT', `${b1}/qualification`, { context: 'creation', objective: 'Ouvrir un atelier', activity: 'Menuiserie' });
    await call('POST', `${b1}/budget/approuver`, {});
    await call('POST', `${b1}/jalons`, { label: 'Travaux', weight: 50 });
    await call('POST', '/risques-projets', { scope: 'Atelier', projectId: p1.id, title: 'Retard', category: 'delai', probability: 2, impact: 2, ownerName: 'Karim' });
    for (const to of ['framed', 'validating', 'approved']) assert.equal((await call('POST', `${b1}/cycle`, { to })).status, 200, to);

    // GP-F07 / SOC-F008: the steering view, one card per project, figures from the server.
    const p2 = await make('Deuxième atelier');
    let steering = (await call('GET', '/projets/pilotage')).body;
    assert.equal(steering.projets.length, 2);
    const card = steering.projets.find((c) => c.id === p1.id);
    assert.deepEqual([card.phase, card.jalon, card.budget.reference, card.budget.approuve, card.jalons.total, card.acces], ['approved', 'J3', C(1_000_000), true, 1, 'manage']);
    assert.equal(typeof card.alertes.actives, 'number');
    assert.equal(card.avancement, 0, 'no milestone accepted: 0 % of a known weight');
    // SOC-F033: after J3 the progress counts only the milestones of the reference; one added later, even accepted, waits.
    const extra = (await call('POST', `${b1}/jalons`, { label: 'Ajout hors référence', weight: 50 })).body;
    const extraId = (extra.jalon ?? extra.milestone ?? extra).id;
    await call('POST', `${b1}/jalons/${extraId}/declarer`, { proofRef: 'PV-2' });
    assert.equal((await call('POST', `${b1}/jalons/${extraId}/accepter`, {})).status, 200);
    assert.equal((await call('GET', '/projets/pilotage')).body.projets.find((c) => c.id === p1.id).avancement, 0, 'an accepted milestone outside the reference does not count');
    // A member without the right to manage sees only the projects shared with them.
    const reader = await t.adult();
    const inv = await call('POST', '/membres', { email: reader.email, role: 'collaborator' });
    await t.request('POST', `/fin/entreprise/invitations/${inv.body.membre.id}/accepter`, { user: reader });
    assert.deepEqual((await call('GET', '/projets/pilotage', undefined, {}, reader)).body.projets, [], 'nothing shared: no card');

    // GP-F14: P2 starts from P1's approved Canvas; its hypotheses come back « à tester ».
    const b2 = `/projets/${p2.id}`;
    assert.equal((await call('POST', `${b2}/canvas-reprise`, { sourceId: p1.id }, { 'If-Match': await version(p2.id) })).body.error.details.reason, 'dossierRequired');
    assert.equal((await call('PUT', `${b2}/dossier`, dossier('essentiel', { bmc: { ...BMC, segments: 'Autre' } }), { 'If-Match': await version(p2.id) })).status, 200);
    const sources = (await call('GET', `${b2}/canvas-sources`)).body.sources;
    assert.deepEqual(sources.map((s) => [s.id, s.versionReference, s.blocsRemplis, s.hypotheses]), [[p1.id, 1, 9, 1]]);
    assert.equal((await call('POST', `${b2}/canvas-reprise`, { sourceId: p2.id }, { 'If-Match': await version(p2.id) })).body.error.details.reason, 'canvasSameProject');
    const p3 = await make('Projet en brouillon');
    await call('PUT', `/projets/${p3.id}/dossier`, dossier('essentiel'), { 'If-Match': await version(p3.id) });
    assert.equal((await call('POST', `${b2}/canvas-reprise`, { sourceId: p3.id }, { 'If-Match': await version(p2.id) })).body.error.details.reason, 'canvasNotApproved', 'a draft Canvas validated by nobody');
    const taken = await call('POST', `${b2}/canvas-reprise`, { sourceId: p1.id, withHypotheses: true }, { 'If-Match': await version(p2.id) });
    assert.equal(taken.status, 200, JSON.stringify(taken.body));
    assert.equal(taken.body.hypothesesReprises, 1);
    let view2 = (await call('GET', `${b2}/hypotheses`)).body;
    assert.equal(view2.bmc.segments, 'Artisans');
    assert.equal(view2.repriseDe.projectId, p1.id);
    assert.deepEqual([view2.hypotheses[0].decision, view2.hypotheses[0].evidence, view2.hypotheses[0].origine.decision], ['a_tester', undefined, 'confirmee']);
    // The screen sends the dossier back as it is: the record of the source is the server's.
    const saved = { ...dossier('essentiel'), hypotheses: view2.hypotheses, bmcSource: { ...view2.repriseDe, nom: 'Falsifié' } };
    assert.equal((await call('PUT', `${b2}/dossier`, saved, { 'If-Match': await version(p2.id) })).status, 200);
    view2 = (await call('GET', `${b2}/hypotheses`)).body;
    assert.equal(view2.repriseDe.nom, 'Atelier partagé');
    assert.equal((await call('POST', `${b1}/canvas-reprise`, { sourceId: p2.id }, { 'If-Match': await version(p1.id) })).body.error.details.reason, 'bmcFrozen', 'a frozen Canvas is never replaced');

    // SOC-F036: the structured project, a delegation of 50 000 and 7 days to the second manager.
    let changes = (await call('GET', `${b1}/changements`)).body;
    assert.deepEqual(changes.regle, { type: 'porteur', delegationNonDefinie: true });
    const ids = Object.fromEntries(changes.gestionnaires.map((g) => [g.userId, g]));
    assert.ok(ids[second.id] && ids[third.id] && ids[owner.id], 'the three managers');
    assert.equal((await call('PUT', `${b1}/delegation`, { approvers: [{ userId: reader.id }] }, { 'If-Match': await version(p1.id) })).body.error.details.reason, 'delegateNotManager');
    const delegated = await call('PUT', `${b1}/delegation`, { approvers: [{ userId: second.id, maxAmount: C(50_000), maxDelayDays: 7 }] }, { 'If-Match': await version(p1.id) }, second);
    assert.equal(delegated.status, 200, `a manager writes the delegation: ${JSON.stringify(delegated.body)}`);
    const submit = (body, key, user = owner) => call('POST', `${b1}/changements`, body, { 'Idempotency-Key': key }, user);
    const decide = (id, decision, key, user) => call('POST', `${b1}/changements/${id}/decider`, { decision }, { 'Idempotency-Key': key }, user);
    const big = (await submit({ title: 'Hausse', reason: 'Le fournisseur augmente', impacts: { cost: '+10 %' }, proposal: { budget: C(1_100_000) } }, 'c-1')).body;
    const refused = await decide(big.id, 'approved', 'd-1', second);
    assert.deepEqual([refused.status, refused.body.error.details.reason], [403, 'outsideDelegation']);
    changes = (await call('GET', `${b1}/changements`, undefined, {}, second)).body;
    assert.deepEqual([changes.regle.type, changes.changements[0].peutApprouver, changes.changements[0].motifRefus], ['delegation', false, 'outsideDelegation']);
    assert.equal((await decide(big.id, 'approved', 'd-2', owner)).body.statut, 'approved', 'the owner is above every delegation');
    const small = (await submit({ title: 'Petite hausse', reason: 'Quincaillerie', impacts: { cost: '+4 %' }, proposal: { budget: C(1_140_000), planning: [{ id: 'B', to: 6 }] } }, 'c-2')).body;
    assert.equal((await decide(small.id, 'approved', 'd-3', third)).body.error.details.reason, 'outsideDelegation', 'a manager without delegation');
    const ok = await decide(small.id, 'approved', 'd-4', second);
    assert.deepEqual([ok.status, ok.body.statut, ok.body.versionApres], [200, 'approved', 3]);
    const own = (await submit({ title: 'Autre', reason: 'Raison suffisante', impacts: { quality: 'Meilleure' } }, 'c-3', second)).body;
    assert.equal((await decide(own.id, 'approved', 'd-5', second)).body.error.details.reason, 'ownChangeRequest');

    // MOD14 « A comité »: the advanced project needs two approvals of different people, the requester apart.
    const current = (await call('GET', '/projets')).body.projets.find((p) => p.id === p1.id);
    assert.equal((await call('PUT', `${b1}/dossier`, { ...current.dossier, mode: 'avance' }, { 'If-Match': String(current.version) })).status, 200);
    const asked = (await submit({ title: 'Report', reason: 'Livraison tardive', impacts: { delay: '+1 semaine' }, proposal: { planning: [{ id: 'B', to: 7 }] } }, 'c-4')).body;
    assert.equal((await decide(asked.id, 'approved', 'd-6', owner)).body.error.details.reason, 'ownChangeRequest');
    const first = await decide(asked.id, 'approved', 'd-7', second);
    assert.deepEqual([first.status, first.body.statut, first.body.approbations.length], [200, 'submitted', 1], 'one approval out of two: nothing moves');
    assert.equal((await call('GET', `${b1}/changements`)).body.referenceVersion, 3);
    assert.equal((await decide(asked.id, 'approved', 'd-8', second)).body.error.details.reason, 'alreadyApprovedByYou');
    const last = await decide(asked.id, 'approved', 'd-9', third);
    assert.deepEqual([last.body.statut, last.body.approbations.length, last.body.versionApres], ['approved', 2, 4]);

    // DATA-50: the register recorded with the version of each calculation, on request and with each review.
    const snap = await call('POST', `${b1}/mesures/releve`, {});
    assert.equal(snap.status, 201, JSON.stringify(snap.body));
    await call('POST', `${b1}/revues`, { kind: 'milestone', decision: 'continue', reason: 'Travaux dans les temps' }, { 'Idempotency-Key': 'r-1' });
    const measures = (await call('GET', `${b1}/mesures`)).body;
    assert.deepEqual(measures.releves.map((r) => r.origine), ['revue', 'manuel']);
    assert.equal(measures.releves[0].mesures.length, 12);
    assert.ok(measures.releves[0].mesures.every((m) => m.version === '1.0' && m.formuleChangee === false));
    assert.equal(measures.mesures[0].versions.length, 1);

    // SOC-F023: the planning gives its gaps and its firm horizon.
    const planning = (await call('GET', `${b1}/planning`)).body.planning;
    assert.equal(planning.horizonFerme.fenetres, 13);
    assert.deepEqual(planning.ecarts.reellesSansPreuve, []);
  });
});

// GP-F15 (2026-12-23): the chronogram in days, weeks or months from T0, the duration of each activity and the milestones
// on the same windows; the cycle refused, the critical path, an overlap allowed but shown.
describe('the chronogram and its Gantt (GP-F15)', () => {
  test('a day, a week or a month counted from T0; a date falls in its window', () => {
    assert.deepEqual(windowDates('2027-01-04', 'jour', 1, 3), { debut: '2027-01-04', fin: '2027-01-06' });
    assert.deepEqual(windowDates('2027-01-04', 'semaine', 2, 2), { debut: '2027-01-11', fin: '2027-01-17' });
    assert.deepEqual(windowDates('2027-01-31', 'mois', 1, 1), { debut: '2027-01-31', fin: '2027-02-27' });
    assert.equal(windowOfDate('2027-01-04', 'jour', '2027-01-04'), 1);
    assert.equal(windowOfDate('2027-01-04', 'jour', '2027-01-13'), 10);
    assert.equal(windowOfDate('2027-01-04', 'semaine', '2027-01-10'), 1);
    assert.equal(windowOfDate('2027-01-04', 'semaine', '2027-01-11'), 2);
    assert.equal(windowOfDate('2027-01-15', 'mois', '2027-02-14'), 1);
    assert.equal(windowOfDate('2027-01-15', 'mois', '2027-02-15'), 2);
    assert.equal(windowOfDate('2027-01-04', 'jour', '2027-01-01'), null, 'before T0: no window');
    assert.deepEqual(firmHorizonEnd('jour', null, new Date('2027-01-04T10:00:00Z')), { fenetres: 91, parDefaut: true, fin: '2027-04-05' });
    assert.equal(firmHorizonEnd('jour', 400, new Date('2027-01-04T10:00:00Z')).parDefaut, false, 'up to 730 days');
  });

  test('the Gantt gives the duration, the critical path, the overlap and the milestones in their window', () => {
    const chrono = { startAt: '2027-01-04', unit: 'jour', items: [
      { id: 'A', label: 'Commande', from: 1, to: 5, status: 'fait', after: [] },
      { id: 'B', label: 'Pose', from: 5, to: 12, status: 'a_faire', after: ['A'] },
      { id: 'C', label: 'Peinture', from: 6, to: 8, status: 'a_faire', after: ['A'] },
    ] };
    const milestones = [{ id: 'm2', label: 'Réception', weight: 60, dueAt: new Date('2027-01-15T00:00:00Z'), status: 'planned' }, { id: 'm1', label: 'Commande passée', weight: 40, dueAt: new Date('2027-01-06T00:00:00Z'), status: 'accepted' }];
    const g = ganttOf(chrono, null, milestones, new Date('2027-01-10T10:00:00Z'));
    assert.equal(g.unite, 'jour');
    assert.deepEqual(g.activites.map((a) => [a.id, a.dureeFenetres, a.revisee.debut, a.revisee.fin]), [['A', 5, '2027-01-04', '2027-01-08'], ['B', 8, '2027-01-08', '2027-01-15'], ['C', 3, '2027-01-09', '2027-01-11']]);
    assert.equal(g.activites[0].joursOuvres, 4, 'Sunday to Thursday: the Friday 8 is off');
    assert.deepEqual(g.cheminCritique.ids, ['A', 'B']);
    assert.deepEqual(g.activites[1].chevauchements, [{ avec: 'A', fenetres: 1 }], 'an overlap is allowed, and shown');
    assert.deepEqual(g.jalons.map((m) => [m.id, m.fenetre, m.enRetard]), [['m1', 3, false], ['m2', 12, false]]);
    assert.equal(ganttMilestones(milestones, '2027-01-04', 'jour', new Date('2027-01-20T00:00:00Z')).find((m) => m.id === 'm2').enRetard, true, 'past its date and not accepted');
  });

  test('the chronogram in days is saved; a window past the unit and a cycle are refused; the Gantt carries the milestones', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    const p = (await call('POST', '/projets', { name: 'Chantier court', nature: 'construction', budget: C(300_000), currency: 'DZD' })).body.projet;
    const b = `/projets/${p.id}`;
    const version = async () => String((await call('GET', '/projets')).body.projets.find((x) => x.id === p.id).version);
    const items = [{ id: 'A', label: 'Commande', from: 1, to: 5, status: 'a_faire' }, { id: 'B', label: 'Pose', from: 4, to: 200, after: ['A'], status: 'a_faire' }];
    const bmc = { segments: 'Particuliers', valeur: 'Pose rapide', canaux: 'Réseaux', relations: 'Suivi', revenus: 'Prestations', ressources: 'Outils', activites: 'Pose', partenaires: 'Fournisseur', couts: 'Pièces' };
    const dossier = (chrono) => ({ model: 'GP06', mode: 'essentiel', tools: ['smart'], swot: [], strategies: [], smart: [{ id: 'O1', label: 'Objectif validé', indicator: 'Mesure', base: 0, baseUnit: 'u', baseDate: '2027-01-04', target: 1, operator: '>=', unit: 'u', dueAt: '2027-06-30', owner: 'Porteur', status: 'valide', measure: null }], bmc, chrono, checklist: [], indicators: [] });
    const past = await call('PUT', `${b}/dossier`, dossier({ startAt: '2027-01-04', unit: 'semaine', items }), { 'If-Match': await version() });
    assert.equal(past.status, 400, 'week 200 is past the 104 weeks');
    assert.match(past.body.error.message, /chrono\.items/, 'the same windows pass in days, below');
    const cycle = [{ ...items[0], after: ['B'] }, items[1]];
    const looped = await call('PUT', `${b}/dossier`, dossier({ startAt: '2027-01-04', unit: 'jour', items: cycle }), { 'If-Match': await version() });
    assert.equal(looped.status, 400, 'A waits for B which waits for A');
    assert.match(looped.body.error.message, /chrono\.items/, 'the same activities without the loop pass, below');
    const saved = await call('PUT', `${b}/dossier`, dossier({ startAt: '2027-01-04', unit: 'jour', items }), { 'If-Match': await version() });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.equal((await call('POST', `${b}/jalons`, { label: 'Réception', weight: 100, dueAt: '2027-02-01' })).status, 201);
    const g = (await call('GET', `${b}/gantt`)).body;
    assert.equal(g.unite, 'jour');
    assert.deepEqual(g.activites.map((a) => a.dureeFenetres), [5, 197]);
    assert.equal(g.activites[1].chevauchements[0].fenetres, 2);
    assert.deepEqual(g.jalons.map((m) => [m.libelle, m.fenetre]), [['Réception', 29]]);
  });
});

// D01 « GP01 : titulaire seul » (2026-12-23): for an auto-entrepreneur, only the holder approves the project, decides a
// change and ends it, even when another manager holds a delegation; the other steps stay open to the team.
describe('the auto-entrepreneur holder decides alone (D01)', () => {
  test('a finance manager of a PUB-02 prepares, the holder approves, decides the changes and ends the project', async () => {
    const owner = await t.adult();
    const helper = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Mon activité', currency: 'DZD', publicKey: 'PUB-02' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: { ...as, ...extra }, json });
    const invited = await call('POST', '/membres', { email: helper.email, role: 'finance_manager' });
    assert.equal(invited.status, 201, JSON.stringify(invited.body));
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: helper });
    const p = (await call('POST', '/projets', { name: 'Nouvelle offre', nature: 'construction', budget: C(200_000), currency: 'DZD' })).body.projet;
    const b = `/projets/${p.id}`;
    const version = async () => String((await call('GET', '/projets')).body.projets.find((x) => x.id === p.id).version);
    const chrono = { startAt: '2027-01-04', unit: 'semaine', items: [{ id: 'A', label: 'Préparation', from: 1, to: 2, status: 'a_faire' }] };
    const BMC = { segments: 'Particuliers', valeur: 'Réparation rapide', canaux: 'Réseaux', relations: 'Suivi', revenus: 'Prestations', ressources: 'Outils', activites: 'Réparation', partenaires: 'Fournisseur', couts: 'Pièces' };
    // The prerequisite: a valid file (dossier, charter, qualification, approved budget, a milestone, a risk).
    assert.equal((await call('PUT', `${b}/dossier`, { model: 'GP01', mode: 'structure', tools: ['smart'], swot: [], strategies: [], smart: [{ id: 'O1', label: 'Objectif validé', indicator: 'Mesure', base: 0, baseUnit: 'u', baseDate: '2027-01-04', target: 1, operator: '>=', unit: 'u', dueAt: '2027-06-30', owner: 'Porteur', status: 'valide', measure: null }], bmc: BMC, chrono, checklist: [], indicators: [] }, { 'If-Match': await version() })).status, 200);
    await call('PUT', `${b}/fiche`, { objective: 'Lancer une offre', deliverables: ['Offre'] });
    await call('PUT', b, { managerName: 'Titulaire' });
    await call('PUT', `${b}/qualification`, { context: 'creation', objective: 'Lancer une offre', activity: 'Réparation' });
    await call('POST', `${b}/budget/approuver`, {});
    await call('POST', `${b}/jalons`, { label: 'Offre prête', weight: 100 });
    await call('POST', '/risques-projets', { scope: 'Offre', projectId: p.id, title: 'Retard', category: 'delai', probability: 2, impact: 2, ownerName: 'Titulaire' });

    // The helper prepares the gates before the approval…
    for (const to of ['framed', 'validating']) assert.equal((await call('POST', `${b}/cycle`, { to }, {}, helper)).status, 200, to);
    // …but never approves, even with a delegation in hand.
    const delegated = await call('PUT', `${b}/delegation`, { approvers: [{ userId: helper.id }] }, { 'If-Match': await version() });
    assert.equal(delegated.status, 200, JSON.stringify(delegated.body));
    const approve = await call('POST', `${b}/cycle`, { to: 'approved' }, {}, helper);
    assert.deepEqual([approve.status, approve.body.error.details.reason], [403, 'holderOnly']);
    assert.equal((await call('GET', `${b}/cycle`)).body.cycle.phase, 'validating', 'nothing moved');
    assert.equal((await call('POST', `${b}/cycle`, { to: 'approved' })).status, 200, 'the holder approves');

    // A change: the rule is the holder's, whatever the delegation says.
    const changes = (await call('GET', `${b}/changements`, undefined, {}, helper)).body;
    assert.equal(changes.regle.type, 'titulaire');
    const asked = (await call('POST', `${b}/changements`, { title: 'Report', reason: 'Pièces en retard', impacts: { delay: '+1 semaine' }, proposal: { planning: [{ id: 'A', to: 3 }] } }, { 'Idempotency-Key': 'c-1' }, helper)).body;
    const refused = await call('POST', `${b}/changements/${asked.id}/decider`, { decision: 'approved' }, { 'Idempotency-Key': 'd-1' }, helper);
    assert.deepEqual([refused.status, refused.body.error.details.reason], [403, 'holderOnly']);
    const decided = await call('POST', `${b}/changements/${asked.id}/decider`, { decision: 'approved' }, { 'Idempotency-Key': 'd-2' });
    assert.deepEqual([decided.status, decided.body.statut], [200, 'approved']);

    // Ending the project: the holder only.
    const stop = await call('POST', `${b}/cycle`, { to: 'abandoned', note: 'Offre retirée', proofRef: 'Décision du 02/03' }, {}, helper);
    assert.deepEqual([stop.status, stop.body.error.details.reason], [403, 'holderOnly']);
    const ended = await call('POST', `${b}/cycle`, { to: 'abandoned', note: 'Offre retirée', proofRef: 'Décision du 02/03' });
    assert.equal(ended.status, 200, JSON.stringify(ended.body));
    assert.equal(ended.body.cycle.phase, 'abandoned');
    // The journal names the holder for each decision.
    const history = ended.body.cycle.historique ?? [];
    assert.ok(history.length >= 4, 'the moves are in the history');
  });
});

// MOD08 to MOD22, R15, SOC-F005 (2026-12-23): the modules shown by mode, hidden never deleted; SOC-F024 / SOC-F026: the
// overload against the declared capacity is an alert and shows on the Gantt.
describe('the modules of a project by mode, and the overload (R15, MOD08, SOC-F026) (SOC-T026)', () => {
  test('the table of the modules follows the mode and the file', async () => {
    const { modulesOf } = await import('../../src/utils/projectModuleRules.js');
    const state = (facts) => Object.fromEntries(modulesOf(facts).map((m) => [m.cle, m.etat]));
    const e = state({ mode: 'essentiel', model: 'GP01', publicKey: 'PUB-02' });
    assert.deepEqual([e.capacite, e.analytique, e.portefeuille, e.mandats, e.international, e.budget], ['masque', 'masque', 'masque', 'masque', 'masque', 'actif']);
    assert.equal(state({ mode: 'essentiel', model: 'GP02' }).international, 'actif', 'GP02 keeps its international module even in E');
    const s = state({ mode: 'structure', model: 'GP05', owners: 1, projects: 1 });
    assert.deepEqual([s.capacite, s.portefeuille, s.employeur, s.stock], ['conditionnel', 'conditionnel', 'conditionnel', 'conditionnel']);
    const team = state({ mode: 'structure', model: 'GP09', owners: 2, projects: 3, extensions: ['employeur'], employees: 4 });
    assert.deepEqual([team.capacite, team.portefeuille, team.employeur, team.stock, team.international], ['actif', 'actif', 'actif', 'actif', 'actif']);
    assert.equal(state({ mode: 'essentiel', model: 'GP05', allocations: 2 }).analytique, 'actif', 'E keeps an analytic module already used');
    // DATA-12: every module carries its lowest mode and its condition.
    assert.ok(modulesOf({ mode: 'essentiel', model: 'GP05' }).every((m) => m.regle && m.regle.modeMin && m.regle.condition));
    assert.deepEqual(modulesOf({ mode: 'avance', model: 'GP05' }).find((m) => m.cle === 'capacite').regle, { modeMin: 'structure', condition: 'equipe' });
  });

  test('essentiel → avancé → essentiel: hidden, shown, hidden again, the data intact; an overload raises its alert', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    const p = (await call('POST', '/projets', { name: 'Atelier', nature: 'construction', budget: C(500_000), currency: 'DZD' })).body.projet;
    const b = `/projets/${p.id}`;
    const version = async () => String((await call('GET', '/projets')).body.projets.find((x) => x.id === p.id).version);
    const dossier = (mode) => ({ model: 'GP05', mode, tools: ['smart'], swot: [], strategies: [], smart: [{ id: 'O1', label: 'Objectif validé', indicator: 'Mesure', base: 0, baseUnit: 'u', baseDate: '2027-01-04', target: 1, operator: '>=', unit: 'u', dueAt: '2027-06-30', owner: 'Porteur', status: 'valide', measure: null }], bmc: { segments: 'Artisans', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' }, chrono: { startAt: '2027-01-04', unit: 'semaine', items: [{ id: 'A', label: 'Travaux', from: 1, to: 4, status: 'a_faire' }] }, checklist: [], indicators: [] });
    assert.equal((await call('PUT', `${b}/dossier`, dossier('essentiel'), { 'If-Match': await version() })).status, 200);
    assert.equal((await call('PUT', `${b}/capacite`, { people: [{ name: 'Karim', hours: 5 }] }, { 'If-Match': await version() })).status, 200);
    let mods = (await call('GET', `${b}/modules`)).body;
    assert.ok(mods.masques.includes('capacite'), 'E: the capacity is hidden');
    assert.equal(mods.modules.find((m) => m.cle === 'capacite').donneesConservees, true, 'its data are kept');
    assert.equal((await call('PUT', `${b}/dossier`, dossier('avance'), { 'If-Match': await version() })).status, 200);
    mods = (await call('GET', `${b}/modules`)).body;
    assert.ok(!mods.masques.includes('capacite'), 'A: shown again');
    assert.equal((await call('PUT', `${b}/dossier`, dossier('essentiel'), { 'If-Match': await version() })).status, 200);
    assert.ok((await call('GET', `${b}/modules`)).body.masques.includes('capacite'), 'back to E: hidden again');
    assert.deepEqual((await call('GET', `${b}/capacite`)).body.declared, [{ name: 'Karim', hours: 5 }], 'nothing was deleted');

    // SOC-F026: 8 h planned for Karim against 5 h declared.
    assert.equal((await call('POST', `${b}/taches`, { title: 'Pose', ownerName: 'Karim', effortHours: 8 })).status, 201);
    // MOD13: in E the capacity is hidden, so is its alert; back in A it shows.
    assert.equal((await call('GET', `${b}/alertes`)).body.alertes.some((a) => a.code === 'capacityOverload'), false, 'E: no alert of a hidden module');
    assert.equal((await call('PUT', `${b}/dossier`, dossier('avance'), { 'If-Match': await version() })).status, 200);
    const alerts = (await call('GET', `${b}/alertes`)).body.alertes;
    const overload = alerts.find((a) => a.code === 'capacityOverload');
    assert.deepEqual([overload?.params.name, overload?.params.hours], ['Karim', 3]);
    assert.deepEqual((await call('GET', `${b}/gantt`)).body.surcharges, [{ nom: 'Karim', heures: 3 }]);
  });
});

// DATA-14, DATA-15, DATA-16, DATA-17, DATA-29, SOC-F021, D02, D04 (2026-12-23): owners and validators are members; a task
// serves one activity of the chronogram and may link to a SWOT factor; a task starts with its owner; only the named
// validator accepts, never the owner; planning and assigning never validate an expense.
describe('the owners and validators of the work are members (DATA-14, DATA-17, SOC-F021) (SOC-T021)', () => {
  test('members checked, one activity, SWOT link, owner to start, the validator decides, no implicit visa', async () => {
    const owner = await t.adult();
    const second = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: { ...as, ...extra }, json });
    const invited = await call('POST', '/membres', { email: second.email, role: 'finance_manager' });
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: second });
    const listed = (await call('GET', '/membres')).body.membres;
    assert.ok(listed.some((m) => m.userId === second.id), 'the list names the account of each member');
    const stranger = await t.adult();
    const p = (await call('POST', '/projets', { name: 'Atelier', nature: 'construction', budget: C(500_000), currency: 'DZD' })).body.projet;
    const b = `/projets/${p.id}`;
    const version = async () => String((await call('GET', '/projets')).body.projets.find((x) => x.id === p.id).version);
    const smart = [{ id: 'O1', label: 'Trois commandes', indicator: 'Commandes', base: 0, baseDate: '2027-01-04', baseUnit: 'commandes', target: 3, operator: '>=', unit: 'commandes', dueAt: '2027-02-01', owner: null, ownerId: stranger.id, status: 'en_cours', measure: null }];
    const dossier = (objectives) => ({ model: 'GP05', mode: 'structure', tools: ['smart'], swot: [{ id: 'S1', category: 'S', label: 'Savoir-faire', proof: null, impact: 3, urgency: 2, confirmed: false }], strategies: [], smart: objectives, bmc: { segments: 'Artisans', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' }, chrono: { startAt: '2027-01-04', unit: 'semaine', items: [{ id: 'A1', label: 'Travaux', from: 1, to: 4, status: 'a_faire' }] }, checklist: [], indicators: [] });
    // DATA-29: an objective's owner is an active member; its name comes from the account.
    assert.equal((await call('PUT', `${b}/dossier`, dossier(smart), { 'If-Match': await version() })).body.error.details.reason, 'memberUnknown');
    assert.equal((await call('PUT', `${b}/dossier`, dossier([{ ...smart[0], ownerId: second.id }]), { 'If-Match': await version() })).status, 200);
    const saved = (await call('GET', '/projets')).body.projets.find((x) => x.id === p.id).dossier.smart[0];
    assert.deepEqual([saved.ownerId, typeof saved.owner === 'string' && saved.owner.length > 0], [second.id, true]);

    // DATA-14: a package owned by a member.
    assert.equal((await call('POST', `${b}/lots`, { title: 'Gros œuvre', ownerId: stranger.id })).body.error.details.reason, 'memberUnknown');
    const lot = (await call('POST', `${b}/lots`, { title: 'Gros œuvre', ownerId: second.id })).body;
    assert.equal(lot.responsableId ?? lot.lot?.responsableId, second.id);
    // DATA-15, DATA-16: one activity of the chronogram; a link to a SWOT factor of the file.
    assert.equal((await call('POST', `${b}/taches`, { title: 'Dalle', activityId: 'ZZ' })).body.error.details.reason, 'activityUnknown');
    assert.equal((await call('POST', `${b}/taches`, { title: 'Dalle', links: [{ kind: 'swot', ref: 'W9' }] })).body.error.details.reason, 'factorUnknown');
    // SOC-F021: a task without owner does not start.
    const loose = (await call('POST', `${b}/taches`, { title: 'Sans responsable' })).body.tache;
    assert.equal((await call('POST', `${b}/taches/${loose.id}/etat`, { to: 'doing' })).body.error.details.reason, 'ownerRequired');
    // DATA-17, D04: owner = the second member, validator = the holder.
    const task = (await call('POST', `${b}/taches`, { title: 'Dalle', activityId: 'A1', links: [{ kind: 'swot', ref: 'S1' }], ownerId: second.id, validatorId: owner.id, proofRef: 'PV-12' })).body.tache;
    assert.deepEqual([task.responsableId, task.valideurId, task.activite, typeof task.responsable], [second.id, owner.id, 'A1', 'string']);
    for (const to of ['doing', 'review']) assert.equal((await call('POST', `${b}/taches/${task.id}/etat`, { to }, {}, second)).status, 200, to);
    const self = await call('POST', `${b}/taches/${task.id}/etat`, { to: 'accepted' }, {}, second);
    assert.deepEqual([self.status, self.body.error.details.reason], [403, 'notTheValidator']);
    assert.equal((await call('POST', `${b}/taches/${task.id}/etat`, { to: 'accepted' })).status, 200, 'the named validator accepts');

    // D02: planning and assigning tasks never validate an expense (no implicit accounting visa).
    const spent = await call('POST', `${b}/depenses`, { label: 'Ciment', supplier: 'Fournisseur', amount: C(10_000), currency: 'DZD', spentAt: '2027-01-10', proofRef: 'FAC-1' });
    assert.equal(spent.status, 201, JSON.stringify(spent.body));
    const before = (await call('GET', '/projets')).body.projets.find((x) => x.id === p.id).expenses.map((e) => e.status);
    const other = (await call('POST', `${b}/taches`, { title: 'Ferraillage', ownerId: second.id, validatorId: owner.id, proofRef: 'PV-13' })).body.tache;
    for (const to of ['doing', 'review']) await call('POST', `${b}/taches/${other.id}/etat`, { to }, {}, second);
    await call('POST', `${b}/taches/${other.id}/etat`, { to: 'accepted' });
    const after = (await call('GET', '/projets')).body.projets.find((x) => x.id === p.id).expenses.map((e) => e.status);
    assert.deepEqual(after, before, 'the expenses keep their status');
  });
});

// R05, R13 (2026-12-23): moving T0 (once approved: the revised T0) or delaying a predecessor revises the internal dates of
// the successors; the reference and the official due date never move.
describe('a later T0 or a late predecessor revises the successors (R05, R13)', () => {
  test('revised T0 and a delay of A move B and C; the reference and the official date stay', async () => {
    const { planningOf, planningViolations } = await import('../../src/utils/planningRules.js');
    const frozen = { startAt: '2027-01-04', unit: 'semaine', items: [{ id: 'A', from: 1, to: 2 }, { id: 'B', from: 3, to: 4 }, { id: 'C', from: 5, to: 5, officialDue: '2027-02-07' }] };
    const items = [
      { id: 'A', label: 'Études', from: 1, to: 2, status: 'en_cours', revisedFrom: 1, revisedTo: 3 },
      { id: 'B', label: 'Travaux', from: 3, to: 4, after: ['A'], status: 'a_faire' },
      { id: 'C', label: 'Réception', from: 5, to: 5, after: ['B'], status: 'a_faire', officialDue: '2027-02-07', officialSource: 'Contrat' },
    ];
    const p = planningOf({ startAt: '2027-01-04', unit: 'semaine', items }, frozen, new Date('2027-01-04T10:00:00Z'));
    const row = (id) => p.activites.find((a) => a.id === id);
    assert.deepEqual([row('B').fenetreRevisee, row('B').decaleePar, row('C').fenetreRevisee], [[4, 5], ['A'], [6, 6]], 'one week late on A: B and C one week later');
    assert.deepEqual([row('C').reference.fin, row('C').echeanceOfficielle, row('C').depasseEcheanceOfficielle], ['2027-02-07', '2027-02-07', true], 'the reference and the official date stay; going past it is shown');
    // R05: a revised T0 one week later moves every revised date, never the reference.
    const later = planningOf({ startAt: '2027-01-04', revisedStartAt: '2027-01-11', unit: 'semaine', items: items.map((i) => ({ ...i, revisedFrom: null, revisedTo: null })) }, frozen, new Date('2027-01-04T10:00:00Z'));
    const a = later.activites.find((x) => x.id === 'A');
    assert.deepEqual([later.t0, later.t0Revise, a.reference.debut, a.revisee.debut], ['2027-01-04', '2027-01-11', '2027-01-04', '2027-01-11']);
    assert.deepEqual(planningViolations(frozen, { startAt: '2027-01-11', unit: 'semaine', items: frozen.items }), ['t0'], 'the reference T0 itself never moves');
    assert.deepEqual(planningViolations(frozen, { startAt: '2027-01-04', revisedStartAt: '2027-01-11', unit: 'semaine', items: frozen.items }), [], 'the revised T0 is allowed');
  });
});

// D06, GP-F21 (2026-12-23): the administrator of the reference data versions the rules and the models, never a proof of the
// business in the place of its holder: without being a member, every route of the organisation refuses them.
describe('the administrator does not validate in the place of the holder (D06, GP-F21)', () => {
  test('an administrator cannot accept a milestone, approve a project nor decide a change of an organisation', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
    const p = (await call('POST', '/projets', { name: 'Atelier', nature: 'construction', budget: C(500_000), currency: 'DZD' })).body.projet;
    const m = (await call('POST', `/projets/${p.id}/jalons`, { label: 'Dalle', weight: 10, dueAt: '2027-03-01' })).body;
    const milestoneId = (m.jalon ?? m.milestone ?? m).id;
    assert.equal((await call('POST', `/projets/${p.id}/jalons/${milestoneId}/declarer`, { proofRef: 'PV-1' })).status, 200);
    const admin = await t.admin();
    for (const [method, path, json] of [
      ['POST', `/projets/${p.id}/jalons/${milestoneId}/accepter`, {}],
      ['POST', `/projets/${p.id}/cycle`, { to: 'framed' }],
      ['GET', `/projets/${p.id}/changements`, undefined],
    ]) {
      assert.ok([403, 404].includes((await call(method, path, json, admin)).status), `${method} ${path}`);
    }
    const after = (await call('GET', '/projets')).body.projets.find((x) => x.id === p.id);
    assert.equal(after.phase, 'draft');
  });
});

// SOC-F040, GP-F06, TR03 (2026-12-23): after the owner's change of status, each older project says it is to requalify;
// nothing moves by itself, and the requalification takes effect from the change, never before.
describe('a change of status asks the projects to requalify (SOC-F040, GP-F06, TR03) (SOC-T040)', () => {
  test('the rule: frozen projects go through a change request, a project born after the change has nothing to do', async () => {
    const { requalificationOf } = await import('../../src/services/finProjectCharter.service.js');
    const change = { id: 'c1', fromStatus: 'auto_entrepreneur', toStatus: 'sarl', effectiveAt: new Date('2027-02-01'), createdAt: new Date('2027-02-01T10:00:00Z'), reason: 'Plafond' };
    const old = { phase: 'running', baselineAt: new Date('2027-01-10'), createdAt: new Date('2027-01-01'), qualification: { effectiveAt: '2027-01-02' } };
    assert.deepEqual([requalificationOf(old, change).voie, requalificationOf(old, change).automatique, requalificationOf(old, change).aReviser], ['demandeDeChangement', false, ['qualification', 'objectifs', 'planning']]);
    assert.equal(requalificationOf({ ...old, qualification: { statusChangeId: 'c1' } }, change), null, 'already requalified');
    assert.equal(requalificationOf({ ...old, createdAt: new Date('2027-02-02') }, change), null, 'born after the change');
    assert.equal(requalificationOf({ ...old, phase: 'closed' }, change), null, 'a closed project is not reopened');
    assert.equal(requalificationOf(old, null), null);
  });

  test('through the API: the project of an AE becoming a SARL is to requalify, from the date of the change only', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Karim Menuiserie', currency: 'DZD', publicKey: 'PUB-02' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
    const p = (await call('POST', '/projets', { name: 'Atelier', nature: 'construction', budget: C(500_000), currency: 'DZD' })).body.projet;
    const q = `/projets/${p.id}/qualification`;
    assert.equal((await call('PUT', q, { context: 'creation', objective: 'Ouvrir un atelier', activity: 'Menuiserie', effectiveAt: '2026-01-05' })).status, 200);
    assert.equal((await call('GET', q)).body.qualification.requalification, null, 'no change of status yet');
    const today = new Date().toISOString().slice(0, 10);
    const monthStart = `${today.slice(0, 7)}-01`;
    const evolved = await call('POST', '/transition/evolution', { target: 'sarl', effectiveAt: monthStart, reason: 'Plafond dépassé', confirm: true });
    assert.equal(evolved.status, 201, JSON.stringify(evolved.body));
    const view = (await call('GET', q)).body.qualification;
    assert.deepEqual([view.requalification?.requise, view.requalification?.changement.vers, view.requalification?.voie, view.qualification.context], [true, 'sarl', 'dossier', 'creation'], 'flagged, nothing changed by itself');
    if (monthStart > '2026-01-05') {
      assert.equal((await call('PUT', q, { context: 'changement_statut', effectiveAt: '2026-01-05' })).body.error.details.reason, 'effectiveBeforeStatusChange');
    }
    const done = await call('PUT', q, { context: 'changement_statut', status: 'sarl', effectiveAt: today });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.deepEqual([done.body.qualification.requalification, done.body.qualification.revision, done.body.qualification.revisions.length], [null, 2, 1], 'requalified: a new revision, the old one kept');
  });
});

// R01, R03 (2026-12-23): two acceptance profiles of the client's sheet, end to end.
describe('the acceptance profiles R01 and R03', () => {
  const BMC = { segments: 'Commerçants', valeur: 'Livraison en 24 h', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' };
  const DOSSIER = (model, mode, extra = {}) => ({ model, mode, tools: ['smart'], swot: [], strategies: [], smart: [{ id: 'O1', label: 'Objectif validé', indicator: 'Mesure', base: 0, baseUnit: 'u', baseDate: '2027-01-04', target: 1, operator: '>=', unit: 'u', dueAt: '2027-06-30', owner: 'Porteur', status: 'valide', measure: null }], bmc: BMC, chrono: { startAt: '2027-01-04', unit: 'semaine', items: [] }, checklist: [], indicators: [], ...extra });
  const org = async (publicKey) => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Profil', currency: 'DZD', publicKey } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    const p = (await call('POST', '/projets', { name: 'Projet', nature: 'autre', budget: C(100_000), currency: 'DZD' })).body.projet;
    return { call, p, businessId: created.body.entreprise.id };
  };

  test('R01: GP01 in essential mode keeps only the AE modules, no firm, no team, no portfolio', async () => {
    const { call, p } = await org('PUB-02');
    assert.equal((await call('PUT', `/projets/${p.id}/dossier`, DOSSIER('GP01', 'essentiel'), { 'If-Match': String(p.version) })).status, 200);
    const mods = (await call('GET', `/projets/${p.id}/modules`)).body;
    for (const hidden of ['capacite', 'analytique', 'portefeuille', 'mandats', 'tachesProjets']) assert.ok(mods.masques.includes(hidden), hidden);
    assert.equal(mods.modules.find((m) => m.cle === 'mandats').motif, 'autoEntrepreneur');
    const space = '11111111-1111-4111-8111-111111111111';
    const firm = await call('POST', `/projets/${p.id}/mandats-cabinet`, { spaceId: space, purpose: 'revue', startsAt: '2027-01-01', endsAt: '2099-01-01', consent: true });
    assert.equal(firm.body.error.details.reason, 'noFirmForAutoEntrepreneur', 'no firm on a GP01');
  });

  test('R03: GP03 without a tax file — SWOT, Canvas and tests work, nothing is declared nor booked', async () => {
    const { call, p, businessId } = await org('PUB-03');
    const swot = [{ id: 'S1', category: 'S', label: 'Réseau de commerçants', impact: 3, urgency: 2, confirmed: false }];
    const hypotheses = [{ id: 'H1', block: 'segments', text: 'Les commerçants paient la livraison', criticality: 'elevee', decision: 'en_test', method: 'Dix entretiens', threshold: '6 sur 10', dueAt: '2027-02-01', owner: 'Karim', cost: 0 }];
    const saved = await call('PUT', `/projets/${p.id}/dossier`, DOSSIER('GP03', 'essentiel', { swot, hypotheses }), { 'If-Match': String(p.version) });
    assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 300));
    assert.deepEqual([saved.body.projet.dossier.swot.length, saved.body.projet.dossier.hypotheses.length, saved.body.projet.dossier.bmc.segments], [1, 1, 'Commerçants']);
    assert.equal(await t.prisma.finLedgerEntry.count({ where: { businessId } }), 0, 'no automatic entry');
    assert.equal(await t.prisma.finTaxFiling.count({ where: { businessId } }), 0, 'no declaration');
  });
});
