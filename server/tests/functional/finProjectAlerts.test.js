import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { alertSummary, blockingRisks, projectAlerts, residualProblem, riskScores, riskSummary, thresholdsOf } from '../../src/utils/projectAlertRules.js';

// test.txt V2-O and V2-P (2026-12-23) — the centre of alerts and the aligned risks: a threshold is internal and adjustable,
// a residual rating needs its evidence, a mandatory control blocks whatever the score says.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const NOW = new Date('2026-12-23T10:00:00Z');
const day = (offset) => new Date(NOW.getTime() + offset * 86_400_000).toISOString().slice(0, 10);

describe('the rules of the risks', () => {
  test('the score is probability × impact; the residual counts only with its evidence', () => {
    assert.deepEqual(riskScores({ probability: 4, impact: 5 }), { inherent: 20, residual: null, residualConfirmed: false, effective: 20 });
    assert.equal(riskScores({ probability: 4, impact: 5, residualProbability: 2, residualImpact: 3 }).effective, 20, 'a residual without evidence lowers nothing');
    const proven = riskScores({ probability: 4, impact: 5, residualProbability: 2, residualImpact: 3, evidence: 'Contrat d’assurance signé' });
    assert.deepEqual([proven.residual, proven.residualConfirmed, proven.effective], [6, true, 6]);
  });

  test('a residual rating needs both values, its evidence, a response, and never exceeds the inherent one', () => {
    const base = { probability: 4, impact: 5, mitigation: 'Assurance' };
    assert.equal(residualProblem(base), null, 'no residual: nothing to check');
    assert.equal(residualProblem({ ...base, residualProbability: 2 }).reason, 'residualNeedsBoth');
    assert.equal(residualProblem({ ...base, residualProbability: 2, residualImpact: 3 }).reason, 'residualNeedsEvidence');
    assert.equal(residualProblem({ ...base, mitigation: '', residualProbability: 2, residualImpact: 3, evidence: 'Pièce' }).reason, 'residualNeedsResponse');
    assert.equal(residualProblem({ ...base, probability: 2, impact: 2, residualProbability: 3, residualImpact: 3, evidence: 'Pièce' }).reason, 'residualAboveInherent');
    assert.equal(residualProblem({ ...base, residualProbability: 2, residualImpact: 3, evidence: 'Pièce' }), null);
  });

  test('the threshold is 15 out of 25 and configurable; a blocker is listed whatever its score', () => {
    assert.equal(thresholdsOf(null).riskThreshold, 15);
    assert.equal(thresholdsOf({ thresholds: { riskThreshold: 10 } }).riskThreshold, 10);
    assert.equal(thresholdsOf({ thresholds: { riskThreshold: 99 } }).riskThreshold, 15, 'out of range: the default, not 0');
    const risks = [
      { id: 'R1', title: 'Retard', status: 'open', probability: 3, impact: 4, mitigation: 'Plan', ownerName: 'Karim' }, // 12
      { id: 'R2', title: 'Panne', status: 'open', probability: 4, impact: 4, ownerName: 'Samir' }, // 16, no response
      { id: 'R3', title: 'Autorisation', status: 'open', probability: 1, impact: 2, blocker: true, ownerName: 'Lina' }, // 2, blocker
      { id: 'R4', title: 'Clos', status: 'closed', probability: 5, impact: 5, blocker: true },
    ];
    const at15 = riskSummary(risks, 15);
    assert.deepEqual(at15.eleves, ['R2']);
    assert.deepEqual(at15.sansReponse, ['R2']);
    assert.deepEqual(at15.bloquants, ['R3'], 'a blocker blocks with a score of 2; a closed one no longer');
    assert.deepEqual(riskSummary(risks, 10).eleves, ['R1', 'R2']);
    assert.deepEqual(blockingRisks(risks).map((r) => r.id), ['R3']);
  });
});

describe('the rules of the centre of alerts', () => {
  const t0 = thresholdsOf(null);
  const base = { budget: 1_000_000, realised: 790_000, finalCost: 950_000, milestones: [], risks: [], minCash: null, thresholds: t0, now: NOW, managerName: 'Karim' };

  test('80 % of the budget: 790 000 on 1 000 000 is below, 800 000 raises it, 1 000 000 raises it high', () => {
    assert.equal(projectAlerts(base).length, 0);
    const a = projectAlerts({ ...base, realised: 800_000 });
    assert.deepEqual(a.map((x) => [x.code, x.severity]), [['budgetThreshold', 'medium']]);
    assert.equal(a[0].owner, 'Karim');
    assert.equal(projectAlerts({ ...base, realised: 1_000_000 })[0].severity, 'high');
    assert.equal(projectAlerts({ ...base, realised: null }).length, 0, 'an unknown realised raises nothing');
  });

  test('the final cost above the reference, the milestones at J-7 and J-1, and the late ones', () => {
    assert.deepEqual(projectAlerts({ ...base, finalCost: 1_100_000 }).map((x) => x.code), ['finalCostOver']);
    const milestones = [
      { id: 'a', label: 'Gros œuvre', dueAt: day(7), status: 'planned' },
      { id: 'b', label: 'Toiture', dueAt: day(1), status: 'planned' },
      { id: 'c', label: 'Plomberie', dueAt: day(30), status: 'planned' },
      { id: 'd', label: 'Fondations', dueAt: day(-3), status: 'planned' },
      { id: 'e', label: 'Terrassement', dueAt: day(-3), status: 'accepted' },
    ];
    const a = projectAlerts({ ...base, milestones });
    const byKey = Object.fromEntries(a.map((x) => [x.key, x]));
    assert.equal(byKey['milestone:a:J-7'].code, 'milestoneNear');
    assert.equal(byKey['milestone:b:J-1'].severity, 'high');
    assert.equal(byKey['milestone:d:late'].params.days, 3);
    assert.equal(Object.keys(byKey).some((k) => k.startsWith('milestone:c') || k.startsWith('milestone:e')), false, 'far or accepted: nothing');
  });

  test('a risk at the threshold, a blocker, and the minimum of cash only when it is defined', () => {
    const risks = [{ id: 'R2', title: 'Panne', status: 'open', probability: 4, impact: 4, ownerName: 'Samir' }, { id: 'R3', title: 'Autorisation', status: 'open', probability: 1, impact: 2, blocker: true, ownerName: 'Lina' }];
    const a = projectAlerts({ ...base, risks });
    assert.deepEqual(a.map((x) => [x.key, x.owner]), [['risk:R2:score', 'Samir'], ['risk:R3:blocker', 'Lina']]);
    assert.equal(projectAlerts({ ...base, minCash: -5 }).length, 0, 'no minimum defined: no cash alert');
    const withMin = { ...base, thresholds: thresholdsOf({ thresholds: { cashMin: 100_000 } }) };
    assert.equal(projectAlerts({ ...withMin, minCash: 50_000 })[0].code, 'cashBelowMin');
    assert.equal(projectAlerts({ ...withMin, minCash: 150_000 }).length, 0);
    assert.equal(projectAlerts({ ...withMin, minCash: null })[0].code, 'cashUnknown');
  });

  test('every alert is internal, never legal; a saved state overrides the default', () => {
    const a = projectAlerts({ ...base, realised: 900_000, states: { 'budget:80': { status: 'acknowledged', note: 'Vu en revue' } } });
    assert.equal(a[0].legal, false);
    assert.equal(a[0].source, 'seuil interne');
    assert.deepEqual([a[0].status, a[0].note], ['acknowledged', 'Vu en revue']);
    assert.deepEqual(alertSummary(a), { total: 1, actives: 1, hautes: 0, ouvertes: 0 });
    assert.equal(alertSummary(projectAlerts({ ...base, realised: 900_000, states: { 'budget:80': { status: 'resolved' } } })).actives, 0);
  });
});

describe('the alerts and the risks of a project through the API', () => {
  test('a risk with a proven residual and a blocker; the blocker stops the start; the centre lists and keeps the states', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    const project = (await call('POST', '/projets', { name: 'Nouvel atelier', nature: 'construction', budget: C(1_000_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;
    const version = async () => String((await call('GET', '/projets')).body.projets.find((p) => p.id === project.id).version);
    const risk = { scope: 'Atelier', projectId: project.id, title: 'Panne de la machine', category: 'delai', probability: 4, impact: 4, ownerName: 'Samir' };

    // A residual rating needs its evidence and a response.
    assert.equal((await call('POST', '/risques-projets', { ...risk, residualProbability: 2, residualImpact: 2 })).body.error.details.reason, 'residualNeedsEvidence');
    assert.equal((await call('POST', '/risques-projets', { ...risk, mitigation: 'Contrat de maintenance', residualProbability: 3, residualImpact: 6 })).status, 400, 'out of the 1 to 5 scale');
    const proven = await call('POST', '/risques-projets', { ...risk, mitigation: 'Contrat de maintenance', residualProbability: 2, residualImpact: 2, evidence: 'Contrat n° 12 signé' });
    assert.equal(proven.status, 201, JSON.stringify(proven.body));
    assert.deepEqual([proven.body.risque.niveau, proven.body.risque.residuel.niveau, proven.body.risque.residuel.prouve, proven.body.risque.niveauEffectif], [16, 4, true, 4]);

    const blocker = (await call('POST', '/risques-projets', { ...risk, title: 'Autorisation d’exploiter', probability: 1, impact: 2, blocker: true })).body.risque;
    assert.equal(blocker.bloquant, true);
    assert.equal(blocker.niveau, 2, 'a score of 2');

    // The centre: the blocker is listed although its score is 2; the proven residual keeps the first risk under 15.
    const centre = (await call('GET', `${base}/alertes`)).body;
    assert.equal(centre.interne, true);
    assert.equal(centre.seuils.riskThreshold, 15);
    assert.deepEqual(centre.alertes.map((a) => a.code), ['riskBlocker']);
    assert.equal(centre.alertes.every((a) => a.legal === false), true);
    assert.deepEqual(centre.risques.bloquants, [blocker.id]);

    // The threshold moves to 4: the proven residual (4) now raises; the owner of the project may move it.
    const lowered = await call('PUT', `${base}/alertes`, { thresholds: { riskThreshold: 4 } }, { 'If-Match': await version() });
    assert.equal(lowered.status, 200, JSON.stringify(lowered.body));
    assert.equal((await call('GET', `${base}/alertes`)).body.alertes.some((a) => a.key === `risk:${proven.body.risque.id}:score`), true);
    // A state of an alert that does not exist is refused; a real one is kept and journalled.
    assert.equal((await call('PUT', `${base}/alertes`, { states: { 'nope': { status: 'resolved' } } }, { 'If-Match': await version() })).body.error.details.reason, 'unknownAlert');
    const key = `risk:${blocker.id}:blocker`;
    assert.equal((await call('PUT', `${base}/alertes`, { states: { [key]: { status: 'acknowledged', note: 'Dossier déposé' } } }, { 'If-Match': await version() })).status, 200);
    const after = (await call('GET', `${base}/alertes`)).body;
    assert.deepEqual([after.alertes.find((a) => a.key === key).status, after.alertes.find((a) => a.key === key).note], ['acknowledged', 'Dossier déposé']);
    assert.equal((await call('PUT', `${base}/alertes`, { thresholds: { riskThreshold: 30 } }, { 'If-Match': await version() })).status, 400);
    assert.equal((await call('PUT', `${base}/alertes`, { thresholds: { riskThreshold: 5 } }, { 'If-Match': '0' })).status, 412);

    // The blocker stops the start of the execution whatever the score, until the risk is closed.
    assert.equal((await call('PUT', `${base}/dossier`, { model: 'GP01', mode: 'structure', tools: ['smart', 'checklist'], swot: [], strategies: [], smart: [{ id: 'O1', label: 'Objectif validé', indicator: 'Mesure', base: 0, baseUnit: 'u', baseDate: '2027-01-04', target: 1, operator: '>=', unit: 'u', dueAt: '2027-06-30', owner: 'Porteur', status: 'valide', measure: null }], bmc: { segments: 'A', valeur: 'B', canaux: 'C', relations: 'D', revenus: 'E', ressources: 'F', activites: 'G', partenaires: 'H', couts: 'I' }, chrono: { startAt: '2027-01-04', unit: 'semaine', items: [] }, checklist: [], indicators: [] }, { 'If-Match': await version() })).status, 200);
    assert.equal((await call('PUT', `${base}/fiche`, { objective: 'Ouvrir un atelier', deliverables: ['Local'] })).status, 200);
    await call('PUT', base, { managerName: 'Karim' });
    await call('PUT', `${base}/qualification`, { context: 'creation', objective: 'Ouvrir un atelier', activity: 'Menuiserie' });
    await call('POST', `${base}/budget/approuver`, {});
    await call('POST', `${base}/jalons`, { label: 'Gros œuvre', weight: 50, dueAt: '2027-03-01' });
    for (const to of ['framed', 'validating']) { const r = await call('POST', `${base}/cycle`, { to }); assert.equal(r.status, 200, `${to} ${JSON.stringify(r.body).slice(0, 300)}`); }
    // R08 (2026-12-22): an imperative control still open blocks the approval (J3) already, whatever the score.
    const approval = await call('POST', `${base}/cycle`, { to: 'approved' });
    assert.equal(approval.status, 422);
    assert.ok(JSON.stringify(approval.body).includes('blockingRisk'), JSON.stringify(approval.body));
    assert.equal((await call('POST', `/risques-projets/${blocker.id}/cloturer`, { note: 'Autorisation obtenue' })).status, 200);
    assert.equal((await call('POST', `${base}/cycle`, { to: 'approved' })).status, 200, 'lifted: the approval goes through');
    assert.equal((await call('POST', `${base}/cycle`, { to: 'running' })).status, 200, 'and the start');
  });
});

describe('GP12-F006 — the repatriation reminders (GP12-T006)', () => {
  test('J-30, J-7 and late, only on a sourced due date; nothing once repatriated or without a date', () => {
    const t0 = thresholdsOf(null);
    const now = new Date('2027-01-01T10:00:00Z');
    const keys = (rep) => projectAlerts({ budget: 0, realised: null, thresholds: t0, repatriation: rep, now }).map((a) => a.key);
    assert.deepEqual(keys({ statut: 'attendu', echeance: '2027-01-20' }), ['repatriation:J-30']);
    assert.deepEqual(keys({ statut: 'attendu', echeance: '2027-01-05' }), ['repatriation:J-7']);
    assert.deepEqual(keys({ statut: 'en_retard', echeance: '2026-12-20' }), ['repatriation:late']);
    assert.deepEqual(keys({ statut: 'rapatrie', preuve: 'Swift' }), []);
    assert.deepEqual(keys({ statut: 'a_valider' }), []);
    assert.deepEqual(keys({ statut: 'attendu', echeance: '2027-03-01' }), [], 'far away: no reminder yet');
  });
});

describe('GP-F11 / SOC-F035: the alerts and a late review are sent as notifications (SOC-T035)', () => {
  test('an open alert and a late weekly review reach the owner once; an acknowledged alert is not sent', async () => {
    const { prisma } = await import('../../src/config/prisma.js');
    const { notifyProjectAlerts } = await import('../../src/services/finProjectAlerts.service.js');
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Sud', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    const project = (await call('POST', '/projets', { name: 'Atelier B', nature: 'construction', budget: C(1_000_000), currency: 'DZD' })).body.projet;
    const blocker = (await call('POST', '/risques-projets', { scope: 'Atelier', projectId: project.id, title: 'Autorisation', category: 'delai', probability: 1, impact: 2, blocker: true, ownerName: 'Lina' })).body.risque;
    await prisma.finBusinessProject.update({ where: { id: project.id }, data: { dossier: { mode: 'essentiel' } } });

    await notifyProjectAlerts(prisma, owner.id, NOW);
    await notifyProjectAlerts(prisma, owner.id, NOW);
    const rows = await prisma.finNotification.findMany({ where: { userId: owner.id, type: { in: ['project_alert', 'project_review_late'] } } });
    assert.deepEqual(rows.map((r) => r.type).sort(), ['project_alert', 'project_review_late'], 'once each, not twice');
    assert.equal(rows.find((r) => r.type === 'project_alert').referenceId, `project-alert:${project.id}:risk:${blocker.id}:blocker`);

    // Acknowledged, a new alert of the same project is not sent again; a review recorded today ends the delay.
    await prisma.finNotification.deleteMany({ where: { userId: owner.id } });
    await prisma.finBusinessProject.update({ where: { id: project.id }, data: { alertConfig: { states: { [`risk:${blocker.id}:blocker`]: { status: 'acknowledged' } } } } });
    await prisma.finProjectReview.create({ data: { projectId: project.id, kind: 'weekly', decision: 'continue', reason: 'Point hebdomadaire', authorId: owner.id, decidedAt: NOW } });
    await notifyProjectAlerts(prisma, owner.id, NOW);
    assert.equal(await prisma.finNotification.count({ where: { userId: owner.id, type: { in: ['project_alert', 'project_review_late'] } } }), 0);
  });
});
