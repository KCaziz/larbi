import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { tradeReady, tradeSetUp } from '../helpers/tradeFile.js';

// plan.txt lot L0 (2026-12-24): the international-trade file (cahier « Paiements, Garanties et Commerce International »):
// T-002 (qualification), T-012 to T-015 (file, checklist, special regimes, clocks), T-020 (four eyes), T-022, T-024 (axes).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const setUp = (kind = 'import', name = 'Import Oran') => tradeSetUp(t, { kind, name });

describe('T-002 — the qualification routes the operation to its circuit', () => {
  test('an import of goods takes TLI, CDI or RDI; its axes and its checklist follow the circuit (T-121)', async () => {
    const { call, base } = await setUp();
    const before = (await call('GET', base)).body;
    assert.equal(before.qualification, null);
    assert.deepEqual(before.circuitsPossibles.goods, ['TLI', 'CDI', 'RDI']);
    assert.deepEqual(before.circuitsPossibles.services, ['TLS']);

    const wrong = await call('POST', `${base}/qualification`, { nature: 'goods', circuit: 'RBE' });
    assert.equal(wrong.status, 422);
    assert.equal(wrong.body.error.details.reason, 'circuitNotForOperation');
    const special = await call('POST', `${base}/qualification`, { nature: 'goods', circuit: 'TLI', specialRegime: 'hydrocarbons' });
    assert.equal(special.body.error.details.reason, 'specialRegimeOutOfCircuit', 'SOC-F014');

    const done = await call('POST', `${base}/qualification`, { nature: 'goods', circuit: 'CDI', bankName: 'BNA', bankBranch: 'Oran centre' });
    assert.equal(done.status, 200, JSON.stringify(done.body).slice(0, 300));
    const file = done.body;
    assert.equal(file.qualification.circuit, 'CDI');
    const axes = Object.fromEntries(file.axes.map((a) => [a.axe, a.etat]));
    assert.deepEqual(axes, { file: 'qualified', domiciliation: 'none', tax: 'to_compute', instrument: 'none', documents: 'missing', realisation: 'planned', finance: 'unpaid', clearance: 'not_due', guarantee: 'none' });
    const parts = new Set(file.taches.map((x) => x.partie));
    assert.deepEqual([...parts].sort(), ['APE', 'CDI', 'DOC', 'RIS', 'SOC', 'TDB'], 'the common base, the circuit, the tax, the standing, the examination, the clearance');
    assert.equal(file.avancement.verifiees, 0);
    assert.equal(file.avancement.applicables, file.taches.length);
    assert.equal(file.jalons.length, 8);
  });

  test('an export carries no domiciliation tax (REG-09); a micro-importation keeps its own module', async () => {
    const { call, base } = await setUp('export', 'Export Sétif');
    const file = (await call('POST', `${base}/qualification`, { nature: 'services', circuit: 'RSE' })).body;
    assert.equal(file.axes.find((a) => a.axe === 'tax').etat, 'not_applicable');
    assert.ok(!file.taches.some((x) => x.partie === 'TDB'));
    const moved = await call('POST', `${base}/axes`, { axis: 'tax', to: 'declared' });
    assert.equal(moved.body.error.details.reason, 'axisNotApplicable');

    const micro = await setUp('micro_import', 'Micro Alger');
    const refused = await micro.call('POST', `${micro.base}/qualification`, { nature: 'goods', circuit: 'TLI' });
    assert.equal(refused.body.error.details.reason, 'microImportOwnModule');
  });
});

describe('T-010, T-018, T-024 — the axes move along the cahier, a decision received comes with its proof', () => {
  test('no shipment of goods before the domiciliation is stamped; the stamp states its reference and its proof', async () => {
    const s = await setUp();
    const { call, base, proof } = s;
    await call('POST', `${base}/qualification`, { nature: 'goods', circuit: 'TLI' });
    const blocked = await call('POST', `${base}/axes`, { axis: 'domiciliation', to: 'requested' });
    assert.equal(blocked.body.error.details.reason, 'prerequisitesMissing');
    assert.deepEqual(blocked.body.error.details.missing, ['signatory', 'contract', 'bankDetails', 'screening', 'tax']);
    await tradeReady(t, s);
    const early = await call('POST', `${base}/axes`, { axis: 'realisation', to: 'shipped' });
    assert.equal(early.status, 409);
    assert.equal(early.body.error.details.reason, 'domiciliationRequired');
    const skip = await call('POST', `${base}/axes`, { axis: 'domiciliation', to: 'visaed' });
    assert.equal(skip.body.error.details.reason, 'transitionNotAllowed');
    assert.equal((await call('POST', `${base}/axes`, { axis: 'domiciliation', to: 'requested' })).status, 200);
    const noRef = await call('POST', `${base}/axes`, { axis: 'domiciliation', to: 'visaed' });
    assert.equal(noRef.body.error.details.reason, 'externalRefRequired');
    const noProof = await call('POST', `${base}/axes`, { axis: 'domiciliation', to: 'visaed', externalRef: 'DOM-2026-0457' });
    assert.equal(noProof.body.error.details.reason, 'proofRequired');
    const stamped = await call('POST', `${base}/axes`, { axis: 'domiciliation', to: 'visaed', externalRef: 'DOM-2026-0457', proofDocId: await proof() });
    assert.equal(stamped.status, 200, JSON.stringify(stamped.body).slice(0, 300));
    assert.equal((await call('POST', `${base}/axes`, { axis: 'realisation', to: 'shipped' })).status, 200);

    const file = (await call('GET', base)).body;
    assert.deepEqual(file.historique.slice(0, 3).map((h) => `${h.axe}:${h.de}>${h.vers}`), ['realisation:planned>shipped', 'domiciliation:requested>visaed', 'domiciliation:none>requested']);
    assert.equal(file.historique[1].reference, 'DOM-2026-0457');
    const stale = await call('POST', `${base}/axes`, { axis: 'realisation', to: 'received', version: 1 });
    assert.equal(stale.body.error.details.reason, 'staleVersion');
    const actions = (await t.prisma.finOrganizationJournal.findMany({ where: { objectId: file.operation.id } })).map((j) => j.action);
    assert.ok(actions.includes('tradeFile.qualified') && actions.includes('tradeFile.moved'));
  });
});

describe('T-013, T-020 — the checklist: done with a proof by one, checked by another', () => {
  test('four eyes, a reason to set a conditional task aside, and progress over the applicable tasks only (T-001, T-002, T-003, T-078, T-264, T-267)', async () => {
    const { call, base, proof, colleague } = await setUp();
    await call('POST', `${base}/qualification`, { nature: 'goods', circuit: 'RDI' });
    const clerk = await colleague('collaborator');

    const noProof = await call('PUT', `${base}/taches/SOC-F001`, { action: 'done' }, clerk);
    assert.equal(noProof.body.error.details.reason, 'proofRequired');
    const done = await call('PUT', `${base}/taches/SOC-F001`, { action: 'done', proofDocId: await proof('Registre de commerce') }, clerk);
    assert.equal(done.status, 200, JSON.stringify(done.body).slice(0, 300));
    assert.equal(done.body.tache.statut, 'done');
    assert.equal((await call('GET', base)).body.axes.find((a) => a.axe === 'file').etat, 'in_progress', 'the first task done starts the file');

    const self = await call('PUT', `${base}/taches/SOC-F001`, { action: 'verify' }, clerk);
    assert.equal(self.body.error.details.reason, 'fourEyes', 'who did a task does not check it');
    const ok = await call('PUT', `${base}/taches/SOC-F001`, { action: 'verify' });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.tache.statut, 'verified');

    const mine = await call('PUT', `${base}/taches/SOC-F002`, { action: 'done', proofRef: 'Fiche de qualification' });
    assert.equal(mine.status, 200);
    const fourEyes = await call('PUT', `${base}/taches/SOC-F002`, { action: 'verify' });
    assert.equal(fourEyes.status, 409);
    assert.equal(fourEyes.body.error.details.reason, 'fourEyes');
    const noFunction = await call('PUT', `${base}/taches/SOC-F002`, { action: 'verify' }, clerk);
    assert.equal(noFunction.status, 403, 'a collaborator without a function in the file does not check');
    assert.equal(noFunction.body.error.details.reason, 'notAllowedToVerify');
    // The clerk becomes the file's controller: they now check the owner's task.
    const member = await call('POST', `${base}/membres`, { userId: clerk.id, function: 'controller' });
    assert.equal(member.status, 201, JSON.stringify(member.body).slice(0, 200));
    assert.equal((await call('PUT', `${base}/taches/SOC-F002`, { action: 'verify' }, clerk)).status, 200);

    const always = await call('PUT', `${base}/taches/SOC-F003`, { action: 'na', naReason: 'Sans objet' });
    assert.equal(always.body.error.details.reason, 'taskNotConditional');
    const noReason = await call('PUT', `${base}/taches/RDI-F006`, { action: 'na' });
    assert.equal(noReason.body.error.details.reason, 'reasonRequired');
    assert.equal((await call('PUT', `${base}/taches/RDI-F006`, { action: 'na', naReason: 'Remise D/P : aucun effet à accepter' })).status, 200);

    const file = (await call('GET', base)).body;
    assert.equal(file.avancement.verifiees, 2);
    assert.equal(file.avancement.sansObjet, 1);
    assert.equal(file.avancement.applicables, file.taches.length - 1, 'a task set aside leaves the count');
    assert.equal(file.membres[0].fonction, 'controller');
  });

  test('a file closes only on the bank’s clearance and with every applicable task checked (T-001)', async () => {
    const { call, base, proof, op } = await setUp('export', 'Export Béjaïa');
    await call('POST', `${base}/qualification`, { nature: 'services', circuit: 'RSE' });
    await call('PUT', `${base}/taches/SOC-F001`, { action: 'done', proofRef: 'RC' });
    const early = await call('POST', `${base}/axes`, { axis: 'file', to: 'closable' });
    assert.equal(early.body.error.details.reason, 'clearanceRequired');
    await call('POST', `${base}/axes`, { axis: 'clearance', to: 'due' });
    const clear = { axis: 'clearance', to: 'cleared', externalRef: 'APU-2027-12', proofDocId: await proof('Avis d’apurement') };
    assert.equal((await call('POST', `${base}/axes`, clear)).body.error.details.reason, 'clearanceNotDomiciled', 'lot L3: a clearance follows a stamped domiciliation');
    await t.prisma.finTradeAxisState.updateMany({ where: { operationId: op.id, axis: 'domiciliation' }, data: { state: 'visaed' } });
    await call('POST', `${base}/axes`, clear);
    const open = await call('POST', `${base}/axes`, { axis: 'file', to: 'closable' });
    assert.equal(open.body.error.details.reason, 'checklistIncomplete', 'a full clearance does not close a file with tasks open (D10)');
  });
});

describe('T-015 — the clocks of the file', () => {
  test('a limit tells its alert tier; a stranger reaches nothing', async () => {
    const { call, base, op } = await setUp();
    const notYet = await call('POST', `${base}/echeances`, { kind: 'expiry', dueAt: '2027-01-10' });
    assert.equal(notYet.body.error.details.reason, 'fileNotQualified');
    await call('POST', `${base}/qualification`, { nature: 'goods', circuit: 'CDI' });
    const in5 = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    const clock = await call('POST', `${base}/echeances`, { kind: 'expiry', dueAt: in5, sourceRef: 'MT700 champ 31D' });
    assert.equal(clock.status, 201);
    assert.equal(clock.body.echeance.tier, 'J-7');
    assert.equal(clock.body.echeance.left, 5);
    assert.equal((await call('POST', `${base}/echeances/${clock.body.echeance.id}/cloture`)).status, 200);
    assert.equal((await call('GET', base)).body.echeances[0].close, true);

    const other = await setUp('import', 'Autre');
    assert.equal((await other.call('GET', `/operations/${op.id}/dossier`)).status, 404);
  });
});
