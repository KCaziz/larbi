import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { PNG, fileForm } from '../helpers/fixtures.js';
import { proposedObligations } from '../../src/services/finProjectWork.service.js';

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

  test('MOD06: one board for the tasks of every project the person reads, filtered by project and owner, read only', async () => {
    const { as, call, project, base } = await setUp();
    const other = (await call('POST', '/projets', { name: 'Deuxième chantier', nature: 'construction', budget: C(500_000), currency: 'DZD' })).body.projet;
    await call('POST', `${base}/taches`, { title: 'Dalle', ownerName: 'Karim' });
    await call('POST', `/projets/${other.id}/taches`, { title: 'Clôture', ownerName: 'Lina' });
    let board = (await call('GET', '/projets/taches')).body;
    assert.deepEqual([board.nombre, board.lectureSeule, board.responsables], [2, true, ['Karim', 'Lina']]);
    assert.deepEqual(board.colonnes.todo.map((x) => [x.titre, x.projet.nom]).sort(), [['Clôture', 'Deuxième chantier'], ['Dalle', 'Nouvel atelier']]);
    board = (await call('GET', '/projets/taches?owner=Lina')).body;
    assert.deepEqual(board.colonnes.todo.map((x) => x.titre), ['Clôture']);
    board = (await call('GET', `/projets/taches?projectId=${project.id}`)).body;
    assert.deepEqual(board.colonnes.todo.map((x) => x.titre), ['Dalle']);
    assert.equal((await call('GET', '/projets/taches?what=1')).status, 400);
    // A member who cannot manage sees only the projects shared with them: here none.
    const reader = await t.adult();
    const inv = await call('POST', '/membres', { email: reader.email, role: 'collaborator' });
    await t.request('POST', `/fin/entreprise/invitations/${inv.body.membre.id}/accepter`, { user: reader });
    const seen = await t.request('GET', '/fin/entreprise/projets/taches', { user: reader, headers: as });
    assert.equal(seen.status, 200, JSON.stringify(seen.body));
    assert.equal(seen.body.nombre, 0);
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
    // DATA-49: an update keeps in the journal each value before and after.
    const task = (await call('POST', `${base}/taches`, { title: 'Déclarer la TVA', ownerName: 'Karim' })).body.tache;
    assert.equal((await call('PUT', `${base}/taches/${task.id}`, { title: 'Déclarer la TVA de janvier', ownerName: 'Karim' })).status, 200);
    const entry = (await call('GET', '/journal')).body.journal.find((e) => e.action === 'project.task' && e.details?.avantApres);
    assert.deepEqual(entry?.details.avantApres, { title: { avant: 'Déclarer la TVA', apres: 'Déclarer la TVA de janvier' } }, 'an unchanged field is not listed');
    // DATA-47: the official status apart from the follow-up, with its proof, in order.
    const official = (status, extra = {}) => call('POST', `${base}/obligations/${id}/officiel`, { status, ...extra });
    assert.equal((await call('GET', `${base}/obligations`)).body.obligations[0].statutOfficiel, 'inconnu');
    assert.equal((await official('accepted', { ref: 'AR-1' })).body.error.details.reason, 'officialStepNotAllowed', 'accepted only after filed');
    assert.equal((await official('filed')).body.error.details.reason, 'officialProofRequired');
    const filed = (await official('filed', { ref: 'Accusé de dépôt 2027-02-18', at: '2027-02-18' })).body.obligation;
    assert.deepEqual([filed.statutOfficiel, filed.preuveOfficielle, filed.etat], ['filed', 'Accusé de dépôt 2027-02-18', 'done'], 'the internal state did not move');
    assert.equal((await official('accepted', { ref: 'Avis du 2027-03-01' })).body.obligation.statutOfficiel, 'accepted');
  });
});

describe('the SWOT factor (V2-F)', () => {
  test('a confirmed factor needs its proof, a factor carries its source, date and links, and the revision at J2 is stamped', async () => {
    const { call, base } = await setUp();
    const factor = { id: 'S1', category: 'S', label: 'Main-d’œuvre locale', proof: null, impact: 4, urgency: 2, confirmed: false, confidence: 'medium', source: 'Entretien chef de chantier', observedAt: '2026-12-20', ownerName: 'Karim', proposed: true, imperative: false, links: [{ kind: 'objective', ref: 'O1' }, { kind: 'risk', ref: 'R2' }] };
    const noProof = await call('PUT', `${base}/dossier`, { ...DOSSIER, swot: [{ ...factor, confirmed: true }] });
    assert.equal(noProof.status, 400, 'a confirmed factor without proof is refused');
    // SOC-F014: with its proof, a confirmed factor still states its confidence.
    const noConfidence = await call('PUT', `${base}/dossier`, { ...DOSSIER, swot: [{ ...factor, confirmed: true, proof: 'Entretien du 12/01', confidence: undefined }] });
    assert.match(noConfidence.body.error.message, /confidence/);
    assert.equal((await call('PUT', `${base}/dossier`, { ...DOSSIER, swot: [{ ...factor, impact: 6 }] })).status, 400, 'impact is an integer from 1 to 5');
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
    const a = (await call('POST', `${base}/taches`, { title: 'Fondations', proofRef: 'PV-1', ownerName: 'Karim' })).body.tache ?? (await call('GET', `${base}/taches`)).body.kanban.colonnes.todo[0];
    const list = async () => (await call('GET', `${base}/taches`)).body.kanban;
    const first = (await list()).colonnes.todo.find((x) => x.titre === 'Fondations');
    const b = await call('POST', `${base}/taches`, { title: 'Murs', dependsOn: [first.id], ownerName: 'Karim' });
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

// SOC-F011 (2026-12-23): the obligations proposed by the reference rules, adopted once, the imperative ones never « sans objet ».
describe('the obligations proposed by the rules (SOC-F011) (SOC-T011)', () => {
  test('the rule: by regime, the employer ones only for an employer, the domiciliation for an international operation', () => {
    const keys = (facts) => proposedObligations(facts).map((o) => o.ruleKey);
    assert.deepEqual(keys({ regime: null }), [], 'an unknown regime proposes nothing');
    assert.ok(keys({ regime: 'reel' }).includes('fiscal:G50'));
    assert.ok(!keys({ regime: 'reel' }).includes('fiscal:DAS'), 'no employer return without staff');
    assert.ok(keys({ regime: 'reel', employer: true }).includes('fiscal:DAS'));
    assert.ok(!keys({ regime: 'reel' }).includes('fiscal:G8') && keys({ regime: 'reel', creation: true }).includes('fiscal:G8'));
    assert.ok(keys({ regime: 'ifu', international: true }).includes('change:DOMICILIATION'));
    assert.ok(!keys({ regime: 'ifu' }).some((k) => k === 'fiscal:IFU-FR2'), 'an optional instalment is not proposed');
  });

  test('through the API: adopted once, starts « to check », an imperative one cannot be set without object', async () => {
    const { call, base } = await setUp();
    const view = (await call('GET', `${base}/obligations/propositions`)).body;
    assert.equal(typeof view.regimeConnu, 'boolean');
    const rule = { ruleKey: 'fiscal:G50', period: 'mensuel', trigger: 'regime', label: 'G n°50 (G50)' };
    const made = (await call('POST', `${base}/obligations`, rule)).body.obligation;
    assert.deepEqual([made.etat, made.echeance], ['to_check', null]);
    assert.equal((await call('POST', `${base}/obligations/${made.id}/etat`, { to: 'not_applicable', note: 'Pas concerné' })).body.error.details.reason, 'imperativeObligation');
  });
});

// GP-F03, SOC-F004 (2026-12-23): the composition previewed before instantiation, checked against the profile.
describe('the composition previewed and checked (GP-F03, SOC-F004) (SOC-T004)', () => {
  test('the preview writes nothing, says what each extension is worth and lists each obligation once', async () => {
    const { call, base, project } = await setUp();
    const preview = await call('POST', `${base}/dossier/apercu`, { model: 'GP06', models: ['GP12'], extensions: ['international', 'devises', 'employeur'], mode: 'structure' });
    assert.equal(preview.status, 200);
    // PUB-05 has no foreign currency: « devises » is refused with its reason, the others fit.
    assert.deepEqual(preview.body.extensions.find((e) => e.key === 'devises'), { key: 'devises', compatible: false, motif: 'noForeignCurrency' });
    assert.equal(preview.body.extensions.find((e) => e.key === 'employeur').compatible, true);
    assert.equal(preview.body.compatible, false);
    assert.equal(preview.body.confirmationRequise, true);
    assert.ok(preview.body.outils.includes('swot'));
    const keys = preview.body.obligations.map((o) => `${o.ruleKey}|${o.period}|${o.trigger}`);
    assert.equal(new Set(keys).size, keys.length, 'GP12 and « international » bring the domiciliation once');
    assert.equal((await call('POST', `${base}/dossier/apercu`, { model: 'GP06', models: ['GP06'], mode: 'structure' })).body.modeleEnDouble, true);
    // Nothing was written.
    assert.equal((await call('GET', '/projets')).body.projets.find((p) => p.id === project.id).dossier ?? null, null);
    // The dossier refuses the extension the profile cannot carry, and accepts the others.
    const refused = await call('PUT', `${base}/dossier`, { ...DOSSIER, extensions: ['devises'] });
    assert.equal(refused.body.error.details.reason, 'extensionNotForProfile');
    assert.equal((await call('PUT', `${base}/dossier`, { ...DOSSIER, extensions: ['employeur'] })).status, 200);
  });

  test('the auto-entrepreneur works alone: « employeur » is refused', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Seul', currency: 'DZD', publicKey: 'PUB-02' } });
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { 'X-Organisation': created.body.entreprise.id }, json });
    const project = (await call('POST', '/projets', { name: 'Atelier', kind: 'prestation', budget: C(100_000), currency: 'DZD' })).body.projet;
    const preview = (await call('POST', `/projets/${project.id}/dossier/apercu`, { model: 'GP01', extensions: ['employeur'], mode: 'essentiel' })).body;
    assert.deepEqual(preview.extensions, [{ key: 'employeur', compatible: false, motif: 'aloneByStatus' }]);
  });
});

// SRV-0050, SRV-0167 (2026-12-24): the reference of a project is unique; a task's dependencies, version, approval and events.
describe('project references and task events (SRV-0050, SRV-0167)', () => {
  test('a reference names one project, whatever its case', async () => {
    const { call, project } = await setUp();
    assert.equal((await call('PUT', `/projets/${project.id}`, { code: 'PRJ-01' })).status, 200);
    const twice = await call('POST', '/projets', { name: 'Autre', nature: 'construction', budget: C(1000), currency: 'DZD', code: ' prj-01 ' });
    assert.equal(twice.status, 409);
    assert.equal(twice.body.error.details.reason, 'projectCodeTaken');
    assert.equal((await call('POST', '/projets', { name: 'Autre', nature: 'construction', budget: C(1000), currency: 'DZD', code: 'PRJ-02' })).status, 201);
  });

  test('a task waits for its prerequisite, moves on its version, is approved by its validator, and each step is an event', async () => {
    const { call, base, owner } = await setUp();
    const first = (await call('POST', `${base}/taches`, { title: 'Fondations', ownerName: 'Chef' })).body.tache;
    const second = (await call('POST', `${base}/taches`, { title: 'Murs', ownerName: 'Chef', dependsOn: [first.id] })).body.tache;
    const move = (id, to, note) => call('POST', `${base}/taches/${id}/etat`, { to, ...(note ? { note } : {}) });
    assert.equal((await move(second.id, 'doing')).body.error.details.reason, 'prerequisiteOpen');
    // A stale version is refused.
    assert.equal((await call('PUT', `${base}/taches/${first.id}`, { title: 'Fondations bis', version: first.version + 5 })).status, 409);
    await call('PUT', `${base}/taches/${first.id}`, { proofRef: 'PV-1', validatorId: owner.id });
    assert.equal((await move(first.id, 'doing')).status, 200);
    assert.equal((await move(first.id, 'review')).status, 200);
    assert.equal((await move(first.id, 'accepted')).status, 200);
    assert.equal((await move(second.id, 'doing')).status, 200, 'the prerequisite accepted, the task starts');
    const events = (await call('GET', '/evenements')).body.evenements.filter((e) => e.action === 'project.task.moved');
    assert.equal(events.length, 4, 'one durable event per move');
    assert.ok(events.every((e, i, all) => i === 0 || e.seq > all[i - 1].seq), 'in order');
  });
});
