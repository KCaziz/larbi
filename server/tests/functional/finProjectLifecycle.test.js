import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// test.txt V2-B (2026-12-23) — the life cycle J0 to J6 of a project (SOC-T037, T039, T040): the gates are crossed in
// order, each asks what the project holds, a refusal goes back one gate with its reason, a pause returns to where it
// was, an abandoned or closed project keeps its history, and a mandatory control is never skipped.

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

describe('the life cycle of a project (V2-B)', () => {
  test('a new project is a draft (J0); each gate names what is missing, and nothing moves while it is', async () => {
    const { move, read } = await setUp();
    const start = await read();
    assert.equal(start.phase, 'draft');
    assert.equal(start.jalon, 'J0');
    assert.deepEqual(start.prochaine.manque, ['noModel']);
    const refused = await move('framed');
    assert.equal(refused.status, 422);
    assert.equal(refused.body.error.details.reason, 'gateRequirements');
    assert.deepEqual(refused.body.error.details.missing, ['noModel']);
    assert.equal((await read()).phase, 'draft', 'nothing moved');
  });

  test('the gates are crossed in order up to the closing, each with what it asks', async () => {
    const { call, project, move, read, dossier } = await setUp();
    assert.equal((await dossier()).status, 200);
    assert.equal((await move('framed')).status, 200);
    // J2 asks a manager and a budget; the project has a budget, no manager yet.
    const noManager = await move('validating');
    assert.deepEqual(noManager.body.error.details.missing, ['noManager', 'qualificationIncomplete']);
    assert.equal((await call('PUT', `/projets/${project.id}`, { managerName: 'Karim' })).status, 200);
    assert.equal((await call('PUT', `/projets/${project.id}/qualification`, { context: 'creation', objective: 'Ouvrir un atelier', activity: 'Menuiserie' })).status, 200);
    assert.equal((await move('validating')).status, 200);
    // J3 asks the approved reference budget, a milestone and a risk.
    const gate3 = await move('approved');
    assert.deepEqual(gate3.body.error.details.missing, ['noBaseline', 'noMilestone', 'noRisk', 'noCharter']);
    assert.equal((await call('PUT', `/projets/${project.id}/fiche`, { objective: 'Ouvrir un atelier', deliverables: ['Atelier équipé'] })).status, 200);
    assert.equal((await call('POST', `/projets/${project.id}/budget/approuver`, {})).status, 200);
    const made = await call('POST', `/projets/${project.id}/jalons`, { label: 'Gros œuvre', weight: 50 });
    assert.equal(made.status, 201);
    assert.equal((await call('POST', '/risques-projets', { scope: 'Atelier', projectId: project.id, title: 'Retard', category: 'delai', probability: 2, impact: 2, ownerName: 'Karim' })).status, 201);
    assert.equal((await move('approved')).status, 200);
    assert.equal((await move('running')).status, 200);
    // J5 asks that no milestone is still only planned.
    assert.deepEqual((await move('acceptance')).body.error.details.missing, ['milestoneOpen']);
    const milestone = made.body.jalon;
    await call('POST', `/projets/${project.id}/jalons/${milestone.id}/declarer`, { proofRef: 'PV-1' });
    await call('POST', `/projets/${project.id}/jalons/${milestone.id}/accepter`, {});
    assert.equal((await move('acceptance')).status, 200);
    // J6 asks the closing balance.
    assert.deepEqual((await move('closed')).body.error.details.missing, ['noClosingNote']);
    const closed = await move('closed', 'Bilan : livré dans le budget');
    assert.equal(closed.status, 200);
    assert.equal(closed.body.cycle.terminal, true);
    assert.equal((await move('running')).body.error.details.reason, 'projectOver');
  });

  test('a refusal goes back one gate and needs its reason; the gates cannot be skipped except by a short project', async () => {
    const { call, move, read, dossier } = await setUp();
    await dossier();
    await move('framed');
    assert.equal((await move('approved')).body.error.details.reason, 'inOrder', 'a structured project crosses the gates in order');
    assert.equal((await move('draft')).body.error.details.reason, 'backOneGate', 'framed is not a gate that refuses');
    assert.equal((await call('GET', '/projets')).status, 200);
    assert.equal((await read()).phase, 'framed');
  });

  test('a short project (mode essentiel) crosses several gates at once, and must meet every one of them', async () => {
    const { move, read, dossier } = await setUp('essentiel');
    await dossier();
    const jump = await move('approved');
    assert.equal(jump.status, 422);
    assert.equal(jump.body.error.details.reason, 'gateRequirements');
    assert.ok(jump.body.error.details.missing.includes('noManager'), 'the gate it crosses still asks its requirement');
    assert.ok(jump.body.error.details.missing.includes('qualificationIncomplete'));
    assert.equal((await read()).phase, 'draft');
  });

  test('a pause needs a reason and returns where it was; an abandoned project keeps its history', async () => {
    const { move, read, dossier } = await setUp();
    await dossier();
    await move('framed');
    assert.equal((await move('suspended')).body.error.details.reason, 'reasonRequired');
    assert.equal((await move('suspended', 'Attente du terrain')).status, 200);
    assert.equal((await read()).avantPause, 'framed');
    assert.equal((await move('validating')).body.error.details.reason, 'resumeWhereItWas');
    assert.equal((await move('framed')).status, 200);
    assert.equal((await move('abandoned')).body.error.details.reason, 'reasonRequired');
    const gone = await move('abandoned', 'Terrain perdu');
    assert.equal(gone.status, 200);
    assert.equal(gone.body.cycle.terminal, true);
    const history = (await read()).historique.map((row) => [row.de, row.vers]);
    assert.deepEqual(history.reverse(), [['draft', 'framed'], ['framed', 'suspended'], ['suspended', 'framed'], ['framed', 'abandoned']]);
  });

  test('a stranger does not see the project, and a stale version is refused', async () => {
    const { project, move, dossier } = await setUp();
    await dossier();
    const stranger = await t.adult();
    const hidden = await t.request('GET', `/fin/entreprise/projets/${project.id}/cycle`, { user: stranger });
    assert.ok([403, 404].includes(hidden.status));
    const stale = await t.request('POST', `/fin/entreprise/projets/${project.id}/cycle`, { user: stranger, json: { to: 'framed' } });
    assert.ok([403, 404].includes(stale.status));
    assert.equal((await move('framed')).status, 200);
  });
});
