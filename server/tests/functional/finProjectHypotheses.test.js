import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { bmcViolations, frozenBmc, hypothesisProblem, hypothesisSummary, duplicateHypotheses } from '../../src/utils/hypothesisRules.js';

// test.txt V2-L (2026-12-23) — the Canvas and its hypotheses: the approval freezes the nine blocks, the tests go on; a
// hypothesis is never confirmed or invalidated without its proof; a short project keeps a light sheet.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const BMC = { segments: 'Artisans', valeur: 'Devis en 1 minute', canaux: 'Bouche à oreille', relations: 'Suivi mensuel', revenus: 'Abonnement', ressources: 'Équipe de 2', activites: 'Développer', partenaires: 'Banque', couts: 'Hébergement' };
const DOSSIER = {
  model: 'GP01', mode: 'structure', tools: ['smart', 'checklist'], swot: [], strategies: [], smart: [{ id: 'O1', label: 'Objectif validé', indicator: 'Mesure', base: 0, baseUnit: 'u', baseDate: '2027-01-04', target: 1, operator: '>=', unit: 'u', dueAt: '2027-06-30', owner: 'Porteur', status: 'valide', measure: null }], bmc: BMC,
  chrono: { startAt: '2027-01-04', unit: 'semaine', items: [] }, checklist: [], indicators: [],
};

describe('the rules of the Canvas hypotheses', () => {
  test('a test needs its method, its threshold and an owner; a decision needs its proof and its result', () => {
    assert.equal(hypothesisProblem({ decision: 'a_tester' }), null);
    assert.deepEqual(hypothesisProblem({ decision: 'en_test', method: 'Entretiens' }).missing, ['threshold', 'owner', 'dueAt', 'cost']);
    // BMC-108: a test also has its due date and its cost; 0 is a cost (a free test), not a missing value.
    assert.deepEqual(hypothesisProblem({ decision: 'en_test', method: 'Entretiens', threshold: '5 sur 10', owner: 'Karim' }).missing, ['dueAt', 'cost']);
    assert.equal(hypothesisProblem({ decision: 'en_test', method: 'Entretiens', threshold: '5 sur 10', owner: 'Karim', dueAt: '2027-02-01', cost: 0 }), null);
    for (const decision of ['confirmee', 'invalidee', 'inconclusive']) {
      assert.deepEqual(hypothesisProblem({ decision }).missing, ['evidence', 'result'], decision);
    }
    assert.equal(hypothesisProblem({ decision: 'confirmee', evidence: 'Compte rendu 12', result: '7 sur 10' }), null);
  });

  test('once frozen, a change of a block is named; before the approval or for an older baseline nothing is frozen', () => {
    const frozen = frozenBmc(BMC);
    assert.deepEqual(bmcViolations(frozen, BMC), []);
    assert.deepEqual(bmcViolations(frozen, { ...BMC, valeur: 'Autre' }), ['valeur']);
    assert.deepEqual(bmcViolations(null, { ...BMC, valeur: 'Autre' }), [], 'no frozen Canvas: free');
    assert.deepEqual(bmcViolations(undefined, BMC), []);
    assert.deepEqual(duplicateHypotheses([{ id: 'H1' }, { id: 'H2' }, { id: 'H1' }]), ['H1']);
  });

  test('the summary counts by decision, lists the critical untested and the late ones, and keeps an unknown cost unknown', () => {
    const hypotheses = [
      { id: 'H1', block: 'segments', criticality: 'elevee', decision: 'a_tester', dueAt: '2026-12-01', cost: C(5_000) },
      { id: 'H2', block: 'valeur', criticality: 'elevee', decision: 'invalidee', evidence: 'CR', result: '2/10', cost: C(8_000) },
      { id: 'H3', block: 'revenus', criticality: 'faible', decision: 'confirmee', evidence: 'CR', result: '8/10' },
    ];
    const s = hypothesisSummary({ bmc: BMC, hypotheses, mode: 'structure', now: new Date('2026-12-23') });
    assert.equal(s.total, 3);
    assert.deepEqual(s.parDecision, { a_tester: 1, en_test: 0, confirmee: 1, invalidee: 1, inconclusive: 0 });
    assert.deepEqual(s.critiquesATester, ['H1']);
    assert.deepEqual(s.aArbitrer, ['H2'], 'a critical hypothesis that failed asks for a decision');
    assert.deepEqual(s.enRetard, ['H1']);
    assert.equal(s.coutTests, C(13_000));
    assert.deepEqual(s.coutsInconnus, ['H3'], 'a missing cost is listed, never counted as 0');
    assert.equal(s.allege, false);
    assert.deepEqual(s.blocsSansHypothese, ['canaux', 'relations', 'ressources', 'activites', 'partenaires', 'couts']);
  });

  test('a short project keeps a light sheet of four blocks', () => {
    const s = hypothesisSummary({ bmc: { segments: 'A', valeur: '', revenus: '', couts: '' }, hypotheses: [], mode: 'essentiel' });
    assert.equal(s.allege, true);
    assert.deepEqual(s.blocsRequis, ['segments', 'valeur', 'revenus', 'couts']);
    assert.deepEqual(s.blocsVides, ['valeur', 'revenus', 'couts']);
  });
});

describe('the hypotheses of a project through the API', () => {
  test('saved with the dossier, journalled, refused without proof; the approval freezes the nine blocks but the tests go on', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    const project = (await call('POST', '/projets', { name: 'Nouvel atelier', nature: 'construction', budget: C(2_000_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;
    const put = async (dossier) => {
      const current = (await call('GET', `/projets`)).body.projets.find((p) => p.id === project.id);
      return call('PUT', `${base}/dossier`, dossier, { 'If-Match': String(current.version) });
    };

    assert.equal((await call('GET', `${base}/hypotheses`)).body.applicable, false, 'no dossier yet');
    assert.equal((await put({ ...DOSSIER, hypotheses: [{ id: 'H1', block: 'segments', text: 'Les artisans veulent un devis rapide', criticality: 'elevee', confidence: 'faible', decision: 'confirmee' }] })).status, 400, 'a confirmation without proof is refused');
    assert.equal((await put({ ...DOSSIER, hypotheses: [{ id: 'H1', block: 'segments', text: 'a' }, { id: 'H1', block: 'valeur', text: 'b' }] })).body.error.details.reason, 'duplicateHypothesis');

    const first = await put({ ...DOSSIER, hypotheses: [
      { id: 'H1', block: 'segments', text: 'Les artisans veulent un devis rapide', criticality: 'elevee', confidence: 'faible', threshold: '5 sur 10', method: 'Dix entretiens', owner: 'Karim', cost: C(5_000), dueAt: '2027-02-01', decision: 'en_test' },
      { id: 'H2', block: 'revenus', text: 'Ils paient 2 000 DA par mois', criticality: 'moyenne' },
    ] });
    assert.equal(first.status, 200, JSON.stringify(first.body));
    let view = (await call('GET', `${base}/hypotheses`)).body;
    assert.equal(view.applicable, true);
    assert.equal(view.figee, false);
    assert.equal(view.synthese.parDecision.en_test, 1);
    assert.equal(view.synthese.parDecision.a_tester, 1, 'a hypothesis without a decision is « à tester »');
    assert.equal(view.synthese.coutTests, C(5_000));

    // The test settles H1 with its proof: allowed.
    const settled = await put({ ...DOSSIER, hypotheses: [
      { ...view.hypotheses[0], decision: 'confirmee', evidence: 'Compte rendu des entretiens', result: '7 sur 10' },
      view.hypotheses[1],
    ] });
    assert.equal(settled.status, 200, JSON.stringify(settled.body));

    // Walk to the approval: the Canvas freezes.
    assert.equal((await call('PUT', `${base}/fiche`, { objective: 'Ouvrir un atelier', deliverables: ['Local'] })).status, 200);
    await call('PUT', base, { managerName: 'Karim' });
    await call('PUT', `${base}/qualification`, { context: 'creation', objective: 'Ouvrir un atelier', activity: 'Menuiserie' });
    await call('POST', `${base}/budget/approuver`, {});
    await call('POST', `${base}/jalons`, { label: 'Gros œuvre', weight: 50, dueAt: '2027-03-01' });
    await call('POST', '/risques-projets', { scope: 'Atelier', projectId: project.id, title: 'Retard', category: 'delai', probability: 2, impact: 2, ownerName: 'Karim' });
    for (const to of ['framed', 'validating', 'approved']) assert.equal((await call('POST', `${base}/cycle`, { to })).status, 200, to);

    view = (await call('GET', `${base}/hypotheses`)).body;
    assert.equal(view.figee, true);
    const edit = await put({ ...DOSSIER, bmc: { ...BMC, valeur: 'Une autre promesse' }, hypotheses: view.hypotheses });
    assert.equal(edit.status, 422);
    assert.equal(edit.body.error.details.reason, 'bmcFrozen');
    assert.deepEqual(edit.body.error.details.blocks, ['valeur']);
    const goOn = await put({ ...DOSSIER, hypotheses: [view.hypotheses[0], { ...view.hypotheses[1], decision: 'en_test', method: 'Prévente', threshold: '3 abonnés', owner: 'Karim', dueAt: '2027-03-01', cost: 0 }] });
    assert.equal(goOn.status, 200, JSON.stringify(goOn.body));
  });
});
