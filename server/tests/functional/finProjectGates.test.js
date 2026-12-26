import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// test.txt SOC-F037 / R08 and SOC-F039 / R10 (2026-12-22): an imperative prerequisite still open blocks J3 (a mandatory
// control, a critical hypothesis untested, or invalidated without a recorded decision); closing or abandoning keeps
// the open obligations listed and still followed.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const DOSSIER = {
  model: 'GP01',
  mode: 'structure',
  tools: ['smart', 'checklist', 'chronogramme', 'couts'],
  swot: [{ id: 'S1', category: 'S', label: 'Compétence, faibles coûts fixes', proof: null, impact: 4, urgency: 2, confirmed: false }],
  strategies: [{ id: 'SO1', kind: 'SO', label: 'Tester une offre ciblée' }],
  smart: [{ id: 'O1', label: 'Obtenir 3 commandes pilotes sur 10 prospects qualifiés avant fin S4', indicator: 'Commandes signées', base: 0, target: 3, operator: '>=', unit: 'commandes', dueAt: '2027-02-01', owner: 'Porteur', status: 'en_cours', measure: 2 }],
  bmc: { segments: 'Particuliers du quartier', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' },
  chrono: { startAt: '2027-01-04', unit: 'semaine', items: [{ id: 'A1', label: 'Cadrer offre', from: 1, to: 1, prereq: null, owner: 'Porteur', status: 'fait' }] },
  checklist: [{ id: 'C1', label: 'Activité et statut vérifiés', done: true }],
  indicators: [{ id: 'I1', label: 'CA cumulé / plafond applicable', value: null }],
};

async function setUp(mode = 'structure') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
  const project = (await call('POST', '/projets', { name: 'Nouvel atelier', nature: 'construction', budget: C(2_000_000), currency: 'DZD' })).body.projet;
  const move = (to, note) => call('POST', `/projets/${project.id}/cycle`, { to, ...(note ? { note } : {}) });
  const read = async () => (await call('GET', `/projets/${project.id}/cycle`)).body.cycle;
  const dossier = () => call('PUT', `/projets/${project.id}/dossier`, { ...DOSSIER, mode });
  return { owner, call, project, move, read, dossier };
}


async function toValidating(s) {
  const { call, project, move } = s;
  assert.equal((await s.dossier()).status, 200);
  assert.equal((await move('framed')).status, 200);
  await call('PUT', `/projets/${project.id}`, { managerName: 'Karim' });
  await call('PUT', `/projets/${project.id}/qualification`, { context: 'creation', objective: 'Ouvrir un atelier', activity: 'Menuiserie' });
  assert.equal((await move('validating')).status, 200);
  await call('PUT', `/projets/${project.id}/fiche`, { objective: 'Ouvrir un atelier', deliverables: ['Atelier équipé'] });
  await call('POST', `/projets/${project.id}/budget/approuver`, {});
  await call('POST', `/projets/${project.id}/jalons`, { label: 'Gros œuvre', weight: 50 });
}
const withHypothesis = (s, h) => s.call('PUT', `/projets/${s.project.id}/dossier`, { ...DOSSIER, mode: 'structure', hypotheses: [h] });

describe('the gates ask their imperative prerequisites (SOC-F037, R08) (SOC-T037)', () => {
  test('a mandatory control not lifted blocks J3; lifted, the gate opens', async () => {
    const s = await setUp();
    await toValidating(s);
    const risk = (await s.call('POST', '/risques-projets', { scope: 'Atelier', projectId: s.project.id, title: 'Permis', category: 'reglementaire', probability: 1, impact: 1, ownerName: 'Karim', blocker: true })).body;
    const refused = await s.move('approved');
    assert.equal(refused.status, 422);
    assert.ok(refused.body.error.details.missing.includes('blockingRisk'));
    assert.equal((await s.read()).phase, 'validating', 'no change of state');
    const id = risk.risque?.id ?? risk.risk?.id ?? risk.id;
    assert.equal((await s.call('POST', `/risques-projets/${id}/cloturer`, { note: 'Permis obtenu' })).status, 200);
    assert.equal((await s.move('approved')).status, 200);
  });

  test('a critical hypothesis is tested before J3; invalidated, it needs a recorded decision', async () => {
    const s = await setUp();
    await toValidating(s);
    await s.call('POST', '/risques-projets', { scope: 'Atelier', projectId: s.project.id, title: 'Retard', category: 'delai', probability: 2, impact: 2, ownerName: 'Karim' });
    assert.equal((await withHypothesis(s, { id: 'H1', block: 'segments', text: 'Les particuliers paient 5 000 DA', criticality: 'elevee' })).status, 200);
    assert.ok((await s.move('approved')).body.error.details.missing.includes('criticalHypothesisUntested'));
    assert.equal((await withHypothesis(s, { id: 'H1', block: 'segments', text: 'Les particuliers paient 5 000 DA', criticality: 'elevee', decision: 'invalidee', evidence: 'Enquête 30 personnes', result: '4 sur 30' })).status, 200);
    const refused = await s.move('approved');
    assert.ok(refused.body.error.details.missing.includes('criticalHypothesisNoDecision'));
    assert.ok(!refused.body.error.details.missing.includes('criticalHypothesisUntested'));
    const review = await s.call('POST', `/projets/${s.project.id}/revues`, { kind: 'committee', decision: 'pivot', reason: 'Cible revue : professionnels', evidence: 'Compte rendu du comité', impacts: { cost: 'Offre revue, sans surcoût' } });
    assert.equal(review.status, 201, JSON.stringify(review.body).slice(0, 200));
    assert.equal((await s.move('approved')).status, 200);
  });
});

describe('closing keeps the commitments (SOC-F039, R10) (SOC-T039)', () => {
  test('an abandoned project lists its open obligation, which is still followed to its end', async () => {
    const s = await setUp();
    assert.equal((await s.dossier()).status, 200);
    const made = await s.call('POST', `/projets/${s.project.id}/obligations`, { ruleKey: 'tva-g50', period: '2027-01', trigger: 'vente', label: 'Déclaration G50', dueAt: '2027-02-20' });
    assert.ok([200, 201].includes(made.status), JSON.stringify(made.body).slice(0, 200));
    assert.equal((await s.move('abandoned', 'Marché perdu')).status, 200);
    const over = await s.read();
    assert.equal(over.terminal, true);
    assert.equal(over.resteASuivre.length, 1);
    assert.equal(over.resteASuivre[0].libelle, 'Déclaration G50');
    const id = over.resteASuivre[0].id;
    const done = await s.call('POST', `/projets/${s.project.id}/obligations/${id}/etat`, { to: 'done', pieceKey: 'G50-2027-01' });
    assert.equal(done.status, 200, JSON.stringify(done.body).slice(0, 200));
    assert.equal((await s.read()).resteASuivre.length, 0, 'followed to its end');
    assert.equal((await s.call('GET', `/projets/${s.project.id}/obligations`)).body.obligations.length, 1, 'its history stays');
  });
});
