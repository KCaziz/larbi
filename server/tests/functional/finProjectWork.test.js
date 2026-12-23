import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { PNG, fileForm } from '../helpers/fixtures.js';

// test.txt V2-D, V2-E, V2-F (2026-12-23) — work packages and Kanban, versioned pieces, obligations, the SWOT factor.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const DOSSIER = {
  model: 'GP01', mode: 'structure', tools: ['smart', 'checklist'], swot: [], strategies: [], smart: [],
  bmc: { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' },
  chrono: { startAt: '2027-01-04', unit: 'semaine', items: [] }, checklist: [], indicators: [],
};

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
  const project = (await call('POST', '/projets', { name: 'Nouvel atelier', nature: 'construction', budget: C(2_000_000), currency: 'DZD' })).body.projet;
  return { owner, as, call, project, base: `/projets/${project.id}` };
}

describe('work packages and the Kanban (V2-D)', () => {
  test('a package never becomes its own ancestor; a task serves several objectives; a recurring task is made once', async () => {
    const { call, base } = await setUp();
    const a = (await call('POST', `${base}/lots`, { title: 'Gros œuvre', deliverable: 'Dalle coulée', acceptance: 'PV de réception', targetCost: C(500_000) })).body.lot;
    const b = (await call('POST', `${base}/lots`, { title: 'Fondations', parentId: a.id })).body.lot;
    const cycle = await call('PUT', `${base}/lots/${a.id}`, { parentId: b.id });
    assert.equal(cycle.status, 422);
    assert.equal(cycle.body.error.details.reason, 'lotCycle');
    const task = await call('POST', `${base}/taches`, { title: 'Couler la dalle', workPackageId: b.id, weight: 3, links: [{ kind: 'objective', ref: 'O1' }, { kind: 'bmc', ref: 'activites' }] });
    assert.equal(task.status, 201);
    assert.equal(task.body.tache.liens.length, 2, 'one task, several objectives and blocks');
    const first = await call('POST', `${base}/taches`, { title: 'Relevé mensuel', recurrenceKey: 'releve-2027-01' });
    const second = await call('POST', `${base}/taches`, { title: 'Relevé mensuel', recurrenceKey: 'releve-2027-01' });
    assert.equal(second.body.tache.id, first.body.tache.id, 'made once for the operation and the period');
    assert.equal((await call('GET', `${base}/taches`)).body.kanban.nombre, 2);
    const lots = (await call('GET', `${base}/lots`)).body.lots;
    assert.equal(lots.find((l) => l.id === b.id).taches, 1);
  });

  test('blocking and refusing need a reason; accepting needs the proof and a task in review; progress is the accepted weight', async () => {
    const { call, base } = await setUp();
    const id = (await call('POST', `${base}/taches`, { title: 'Peindre', weight: 1 })).body.tache.id;
    const other = (await call('POST', `${base}/taches`, { title: 'Nettoyer', weight: 3 })).body.tache.id;
    const move = (task, to, note) => call('POST', `${base}/taches/${task}/etat`, { to, ...(note ? { note } : {}) });
    assert.equal((await call('GET', `${base}/taches`)).body.kanban.avancement, 0, 'weight known, nothing accepted: 0 %');
    assert.equal((await move(id, 'blocked')).body.error.details.reason, 'reasonRequired');
    assert.equal((await move(id, 'blocked', 'Attente peinture')).status, 200);
    assert.equal((await move(id, 'review')).status, 200);
    assert.equal((await move(id, 'accepted')).body.error.details.reason, 'noProof');
    assert.equal((await call('PUT', `${base}/taches/${id}`, { proofRef: 'PV-12' })).status, 200);
    assert.equal((await move(id, 'rejected')).body.error.details.reason, 'reasonRequired');
    const rejected = await move(id, 'rejected', 'Teinte non conforme');
    assert.equal(rejected.body.tache.etat, 'doing');
    assert.equal(rejected.body.tache.motif, 'Teinte non conforme');
    await move(id, 'review');
    assert.equal((await move(id, 'accepted')).status, 200);
    assert.equal((await call('GET', `${base}/taches`)).body.kanban.avancement, 25, '1 accepted of weight 1 over a total of 4');
    assert.equal((await move(other, 'review')).body.error.details.reason, 'notStarted');
  });

  test('with no weight at all the progress is not calculated; a stranger sees nothing', async () => {
    const { call, base } = await setUp();
    await call('POST', `${base}/taches`, { title: 'Sans poids', weight: 0 });
    assert.equal((await call('GET', `${base}/taches`)).body.kanban.avancement, null);
    const stranger = await t.adult();
    const res = await t.request('GET', `/fin/entreprise${base}/taches`, { user: stranger });
    assert.ok([403, 404].includes(res.status));
  });
});

describe('pieces and obligations (V2-E)', () => {
  test('a new version keeps the earlier ones; validation needs the proof and another person than the author', async () => {
    const { call, base } = await setUp();
    const v1 = (await call('POST', `${base}/pieces`, { pieceKey: 'devis-maçon', label: 'Devis du maçon', proofRef: 'DEV-1' })).body.piece;
    const v2 = (await call('POST', `${base}/pieces`, { pieceKey: 'devis-maçon', label: 'Devis du maçon, révisé' })).body.piece;
    assert.deepEqual([v1.version, v2.version], [1, 2]);
    assert.equal((await call('GET', `${base}/pieces`)).body.pieces.length, 2, 'the earlier version stays');
    assert.equal((await call('POST', `${base}/pieces/${v1.id}/etat`, { to: 'validated' })).body.error.details.reason, 'pieceMove');
    assert.equal((await call('POST', `${base}/pieces/${v1.id}/etat`, { to: 'submitted' })).status, 200);
    const own = await call('POST', `${base}/pieces/${v1.id}/etat`, { to: 'validated' });
    assert.equal(own.status, 403);
    assert.equal(own.body.error.details.reason, 'sameAuthor');
    assert.equal((await call('POST', `${base}/pieces/${v1.id}/etat`, { to: 'rejected' })).body.error.details.reason, 'reasonRequired');
  });

  test('an obligation is one per rule, period and trigger; an unknown rule says « to check » with no invented due date', async () => {
    const { call, base } = await setUp();
    const body = { ruleKey: 'declaration-tva', period: '2027-01', trigger: 'vente', label: 'Déclaration de TVA' };
    const first = await call('POST', `${base}/obligations`, body);
    assert.equal(first.status, 201);
    assert.equal(first.body.obligation.etat, 'to_check');
    assert.equal(first.body.obligation.echeance, null, 'no due date made up');
    assert.equal(first.body.obligation.aVerifier, true);
    const again = await call('POST', `${base}/obligations`, body);
    assert.equal(again.body.obligation.id, first.body.obligation.id, 'the same obligation, not a second one');
    const id = first.body.obligation.id;
    const move = (to, extra = {}) => call('POST', `${base}/obligations/${id}/etat`, { to, ...extra });
    assert.equal((await move('open')).body.error.details.reason, 'dueDateRequired');
    assert.equal((await move('not_applicable')).body.error.details.reason, 'reasonRequired');
    assert.equal((await move('open', { dueAt: '2027-02-20' })).body.obligation.etat, 'open');
    assert.equal((await move('done')).body.error.details.reason, 'noPiece');
    assert.equal((await move('done', { pieceKey: 'accuse-tva' })).body.obligation.etat, 'done');
  });
});

describe('the SWOT factor (V2-F)', () => {
  test('a confirmed factor needs its proof, a factor carries its source, date and links, and the revision at J2 is stamped', async () => {
    const { call, base } = await setUp();
    const factor = { id: 'S1', category: 'S', label: 'Main-d’œuvre locale', proof: null, impact: 4, urgency: 2, confirmed: false, confidence: 'medium', source: 'Entretien chef de chantier', observedAt: '2026-12-20', ownerName: 'Karim', proposed: true, imperative: false, links: [{ kind: 'objective', ref: 'O1' }, { kind: 'risk', ref: 'R2' }] };
    const noProof = await call('PUT', `${base}/dossier`, { ...DOSSIER, swot: [{ ...factor, confirmed: true }] });
    assert.equal(noProof.status, 400, 'a confirmed factor without proof is refused');
    const ok = await call('PUT', `${base}/dossier`, { ...DOSSIER, swot: [factor] });
    assert.equal(ok.status, 200);
    await call('PUT', `${base}`, { managerName: 'Karim' });
    await call('PUT', `${base}/qualification`, { context: 'creation', objective: 'x objectif', activity: 'Menuiserie' });
    await call('POST', `${base}/cycle`, { to: 'framed' });
    assert.equal((await call('POST', `${base}/cycle`, { to: 'validating' })).status, 200);
    const list = (await call('GET', '/projets')).body.projets.find((p) => p.id === ok.body.projet.id);
    assert.equal(list.dossier.swotRevision.at(-1).phase, 'validating', 'the SWOT revision is stamped at J2');
    assert.deepEqual(list.dossier.swot[0].links.map((l) => l.kind), ['objective', 'risk']);
    // The file can be saved back as it is, with its revision.
    assert.equal((await call('PUT', `${base}/dossier`, list.dossier)).status, 200);
  });
});

describe('the file of a piece version (GP-F10, DATA-44, DATA-45)', () => {
  test('a draft version takes its file once, which becomes its proof; then it is locked; dates of submission and acknowledgement are kept', async () => {
    const { owner, as, call, base } = await setUp();
    const piece = (await call('POST', `${base}/pieces`, { pieceKey: 'plan', label: 'Plan du local' })).body.piece;
    const up = await t.request('POST', `/fin/entreprise${base}/pieces/${piece.id}/fichier`, { user: owner, headers: as, form: fileForm(PNG, { name: 'plan.png' }) });
    assert.equal(up.status, 201, JSON.stringify(up.body).slice(0, 300));
    assert.equal(up.body.piece.fichier.nom, 'plan.png');
    assert.match(up.body.piece.fichier.empreinte, /^[0-9a-f]{64}$/);
    assert.equal(up.body.piece.preuve, 'Fichier plan.png', 'the file is the proof');
    const again = await t.request('POST', `/fin/entreprise${base}/pieces/${piece.id}/fichier`, { user: owner, headers: as, form: fileForm(PNG, { name: 'autre.png' }) });
    assert.equal(again.status, 409);
    assert.equal(again.body.error.details.reason, 'pieceFileLocked');
    const file = await t.request('GET', `/fin/entreprise${base}/pieces/${piece.id}/fichier`, { user: owner, headers: as });
    assert.equal(file.status, 200);
    const submitted = (await call('POST', `${base}/pieces/${piece.id}/etat`, { to: 'submitted' })).body.piece;
    assert.ok(submitted.soumisLe, 'the submission is dated');
    assert.equal(submitted.accepteLe, null, 'no official acknowledgement yet');
    const stranger = await t.adult();
    assert.notEqual((await t.request('GET', `/fin/entreprise${base}/pieces/${piece.id}/fichier`, { user: stranger, headers: as })).status, 200, 'outside the organisation: no file');
  });
});


describe('dependencies between tasks and the board order (GP-F09)', () => {
  test('a task waits for its prerequisites, no loop, and the board never puts a task before what it waits for', async () => {
    const { call, base } = await setUp();
    const a = (await call('POST', `${base}/taches`, { title: 'Fondations', proofRef: 'PV-1' })).body.tache ?? (await call('GET', `${base}/taches`)).body.kanban.colonnes.todo[0];
    const list = async () => (await call('GET', `${base}/taches`)).body.kanban;
    const first = (await list()).colonnes.todo.find((x) => x.titre === 'Fondations');
    const b = await call('POST', `${base}/taches`, { title: 'Murs', dependsOn: [first.id] });
    assert.equal(b.status, 201, JSON.stringify(b.body).slice(0, 200));
    const murs = (await list()).colonnes.todo.find((x) => x.titre === 'Murs');
    assert.deepEqual(murs.dependDe, [first.id]);
    // Murs cannot start while Fondations is not accepted.
    const early = await call('POST', `${base}/taches/${murs.id}/etat`, { to: 'doing' });
    assert.equal(early.status, 422);
    assert.equal(early.body.error.details.reason, 'prerequisiteOpen');
    // A loop is refused, and so is waiting for itself.
    assert.equal((await call('PUT', `${base}/taches/${first.id}`, { dependsOn: [murs.id] })).body.error.details.reason, 'taskCycle');
    assert.equal((await call('PUT', `${base}/taches/${first.id}`, { dependsOn: [first.id] })).body.error.details.reason, 'taskSelfDependency');
    // The order: Murs before Fondations is refused; the right order is kept.
    const bad = await call('PUT', `${base}/taches/ordre`, { ids: [murs.id, first.id] });
    assert.equal(bad.status, 422);
    assert.equal(bad.body.error.details.reason, 'orderBreaksDependency');
    assert.equal((await call('PUT', `${base}/taches/ordre`, { ids: [first.id, murs.id] })).status, 200);
    // Once Fondations is accepted, Murs can start.
    for (const to of ['doing', 'review', 'accepted']) assert.equal((await call('POST', `${base}/taches/${first.id}/etat`, { to })).status, 200);
    assert.equal((await call('POST', `${base}/taches/${murs.id}/etat`, { to: 'doing' })).status, 200);
    void a;
  });
});
