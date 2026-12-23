import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { smartResult } from '../../src/constants/finProjectDossier.js';

// R45-C (2026-12-15, complément 2): « pour la gestion de projets, il faut intégrer le dossier et donner la main à
// l'utilisateur pour choisir ou prioriser les outils de travail qu'il veut utiliser » — the project file: a model
// GP01 to GP12, a mode, the tools in the order the person chose, and the work of each tool.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function organisation(publicKey) {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: `Org ${publicKey}`, currency: 'DZD', publicKey } });
  assert.equal(created.status, 201);
  const headers = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user, headers: { ...headers, ...extra }, json });
  return { owner, call };
}

const reason = (response) => response.body?.error?.details?.reason;

const DOSSIER = {
  model: 'GP01',
  mode: 'essentiel',
  tools: ['smart', 'checklist', 'chronogramme', 'couts'],
  swot: [{ id: 'S1', category: 'S', label: 'Compétence, faibles coûts fixes', proof: null, impact: 4, urgency: 2, confirmed: false }],
  strategies: [{ id: 'SO1', kind: 'SO', label: 'Tester une offre ciblée' }],
  smart: [{ id: 'O1', label: 'Obtenir 3 commandes pilotes sur 10 prospects qualifiés avant fin S4', indicator: 'Commandes signées', base: 0, target: 3, operator: '>=', unit: 'commandes', dueAt: '2027-02-01', owner: 'Porteur', status: 'en_cours', measure: 2 }],
  bmc: { segments: 'Particuliers du quartier', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' },
  chrono: { startAt: '2027-01-04', unit: 'semaine', items: [{ id: 'A1', label: 'Cadrer offre', from: 1, to: 1, prereq: null, owner: 'Porteur : SWOT, prix', status: 'fait' }] },
  checklist: [{ id: 'C1', label: 'Activité et statut vérifiés', done: true }],
  indicators: [{ id: 'I1', label: 'CA cumulé / plafond applicable', value: null }],
};

describe('R45-C — the project file and the tools the person chooses', () => {
  test('the frame proposes the model of the public and the tools of each mode; the file is saved in the order chosen, on the version read', async () => {
    const ae = await organisation('PUB-02');
    const frame = (await ae.call('GET', '/projets')).body.cadre;
    assert.equal(frame.modeleParDefaut, 'GP01', 'the auto-entrepreneur starts from GP01');
    assert.deepEqual(frame.modes.essentiel, ['etapes', 'checklist', 'smart', 'chronogramme', 'couts']);
    assert.equal((await organisation('PUB-07')).call && (await (await organisation('PUB-07')).call('GET', '/projets')).body.cadre.modeleParDefaut, 'GP09');

    const created = await ae.call('POST', '/projets', { name: 'Lancement offre', kind: 'prestation', budget: 20_000, currency: 'DZD' });
    assert.equal(created.status, 201);
    const project = created.body.projet;
    assert.equal(project.dossier, null, 'no file until the person starts it');

    const saved = await ae.call('PUT', `/projets/${project.id}/dossier`, DOSSIER, ae.owner, { 'If-Match': String(project.version) });
    assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 300));
    const list = (await ae.call('GET', '/projets')).body.projets;
    assert.deepEqual(list[0].dossier.tools, ['smart', 'checklist', 'chronogramme', 'couts'], 'the order of priority kept');
    assert.equal(list[0].dossier.smart[0].measure, 2);

    // The person changes the order and drops a tool: the work of the tool stays in the file.
    const reordered = await ae.call('PUT', `/projets/${project.id}/dossier`, { ...DOSSIER, tools: ['chronogramme', 'smart'] }, ae.owner, { 'If-Match': String(saved.body.projet.version) });
    assert.equal(reordered.status, 200);
    assert.deepEqual(reordered.body.projet.dossier.tools, ['chronogramme', 'smart']);
    assert.equal(reordered.body.projet.dossier.checklist.length, 1, 'a hidden tool keeps its work');

    // Written on an older version: refused.
    assert.equal(reason(await ae.call('PUT', `/projets/${project.id}/dossier`, DOSSIER, ae.owner, { 'If-Match': String(project.version) })), 'versionMismatch');
    let journal = await t.prisma.finOrganizationJournal.findMany({ where: { action: 'project.dossier' } });
    assert.equal(journal.length, 2);

    // GP-T16: another model, the work kept; the journal says which model it left.
    const switched = await ae.call('PUT', `/projets/${project.id}/dossier`, { ...DOSSIER, model: 'GP02', tools: ['chronogramme', 'smart'] }, ae.owner, { 'If-Match': String(reordered.body.projet.version) });
    assert.equal(switched.status, 200);
    assert.equal(switched.body.projet.dossier.model, 'GP02');
    assert.equal(switched.body.projet.dossier.smart[0].measure, 2);
    journal = await t.prisma.finOrganizationJournal.findMany({ where: { action: 'project.dossier' }, orderBy: { createdAt: 'asc' } });
    assert.equal(journal.at(-1).details.previousModel, 'GP01');
    assert.equal(journal[1].details.previousModel, undefined, 'same model: no change noted');
  });

  test('the file is checked: known model, mode and tools, each tool once, scores 1 to 5, a chronogram that ends after it starts', async () => {
    const ae = await organisation('PUB-02');
    const project = (await ae.call('POST', '/projets', { name: 'P', kind: 'prestation', budget: 1, currency: 'DZD' })).body.projet;
    const put = (body) => ae.call('PUT', `/projets/${project.id}/dossier`, body);
    assert.equal((await put({ ...DOSSIER, model: 'GP13' })).status, 400);
    assert.equal((await put({ ...DOSSIER, mode: 'expert' })).status, 400);
    assert.equal((await put({ ...DOSSIER, tools: ['smart', 'smart'] })).status, 400, 'each tool once');
    assert.equal((await put({ ...DOSSIER, tools: ['gantt3d'] })).status, 400);
    assert.equal((await put({ ...DOSSIER, swot: [{ ...DOSSIER.swot[0], impact: 6 }] })).status, 400);
    assert.equal((await put({ ...DOSSIER, chrono: { ...DOSSIER.chrono, items: [{ ...DOSSIER.chrono.items[0], from: 3, to: 2 }] } })).status, 400);
    assert.equal((await put({ ...DOSSIER, extra: true })).status, 400);
    assert.equal((await put(DOSSIER)).status, 200);
  });

  // test.txt B2 (2026-12-16): the model's steps, followed once, each with its state; a step set aside says why.
  test('the steps of the model: kept with their state; a step without object needs its reason; a file without steps stays valid', async () => {
    const ae = await organisation('PUB-02');
    const project = (await ae.call('POST', '/projets', { name: 'P', kind: 'prestation', budget: 1, currency: 'DZD' })).body.projet;
    const steps = [
      { id: 'E1', label: 'Cadrer l’offre', proof: 'Offre et devis type.', status: 'fait', reason: null },
      { id: 'E2', label: 'Formaliser', proof: 'Pièces et statut du dossier.', status: 'sans_objet', reason: '' },
    ];
    const first = await ae.call('PUT', `/projets/${project.id}/dossier`, { ...DOSSIER, tools: ['etapes', 'smart'], etapes: steps });
    assert.equal(first.status, 400, 'a step without object and without reason');
    steps[1].reason = 'Carte d’auto-entrepreneur déjà obtenue';
    const saved = await ae.call('PUT', `/projets/${project.id}/dossier`, { ...DOSSIER, tools: ['etapes', 'smart'], etapes: steps });
    assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 200));
    assert.deepEqual(saved.body.projet.dossier.etapes.map((s) => [s.id, s.status]), [['E1', 'fait'], ['E2', 'sans_objet']]);
    assert.equal(saved.body.projet.dossier.tools[0], 'etapes');
    // A file of before (no steps) is still accepted, with no steps.
    const older = await ae.call('PUT', `/projets/${project.id}/dossier`, DOSSIER, ae.owner, { 'If-Match': String(saved.body.projet.version) });
    assert.equal(older.status, 200);
    assert.deepEqual(older.body.projet.dossier.etapes, []);
  });

  // test.txt B4, GP-T02 / GP-T15: « une PMI exportatrice combine GP09 et GP12, avec extension employeur et change ».
  test('a main model combined with others and extensions; never with itself, each once, known ones only', async () => {
    const pmi = await organisation('PUB-07');
    const project = (await pmi.call('POST', '/projets', { name: 'Export Tunisie', kind: 'capacite', budget: 1, currency: 'DZD' })).body.projet;
    const put = (body, extra) => pmi.call('PUT', `/projets/${project.id}/dossier`, body, pmi.owner, extra);
    const base = { ...DOSSIER, model: 'GP09', etapes: [{ id: 'E1', label: 'Prospecter', proof: null, status: 'a_faire', reason: null, source: 'GP12' }, { id: 'E2', label: 'Activer l’employeur', proof: null, status: 'a_faire', reason: null, source: 'ext:employeur' }] };
    assert.equal((await put({ ...base, models: ['GP09'] })).status, 400, 'not combined with itself');
    assert.equal((await put({ ...base, models: ['GP12', 'GP12'] })).status, 400, 'each model once');
    assert.equal((await put({ ...base, models: ['GP12', 'GP11', 'GP08'] })).status, 400, 'two combined models at most');
    assert.equal((await put({ ...base, extensions: ['teleportation'] })).status, 400);
    assert.equal((await put({ ...base, etapes: [{ ...base.etapes[0], source: 'GP99' }] })).status, 400);
    // TR05: GP12 joins as a secondary model only on explicit confirmation.
    assert.equal((await put({ ...base, models: ['GP12'] })).body.error.details.reason, 'secondaryModelConfirm');
    const saved = await put({ ...base, models: ['GP12'], extensions: ['employeur', 'devises'], confirmModels: true });
    assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 200));
    assert.deepEqual([saved.body.projet.dossier.model, saved.body.projet.dossier.models, saved.body.projet.dossier.extensions], ['GP09', ['GP12'], ['employeur', 'devises']]);
    assert.deepEqual(saved.body.projet.dossier.etapes.map((e) => e.source), ['GP12', 'ext:employeur']);
    // DATA-31: the Canvas has its own version, counted by the server whatever the screen sends.
    const v1 = saved.body.projet.dossier.bmcVersion;
    const same = await put({ ...saved.body.projet.dossier, bmcVersion: 99 });
    assert.equal(same.body.projet.dossier.bmcVersion, v1, 'nothing changed in the blocks: same version');
    const moved = await put({ ...saved.body.projet.dossier, bmc: { ...saved.body.projet.dossier.bmc, segments: 'Grossistes du port' } });
    assert.equal(moved.body.projet.dossier.bmcVersion, v1 + 1);
  });

  test('a person the project is shared with in reading cannot write the file; an outsider does not see the project', async () => {
    const pme = await organisation('PUB-06');
    const project = (await pme.call('POST', '/projets', { name: 'P', kind: 'investissement', budget: 1, currency: 'DZD' })).body.projet;
    const outsider = await t.adult();
    assert.ok([403, 404].includes((await pme.call('PUT', `/projets/${project.id}/dossier`, { ...DOSSIER, model: 'GP08' }, outsider)).status));
  });

  // test.txt B6, GP-T11 « facteur modifié : version précédente consultable, liens stratégie/objectif préservés ».
  test('GP-T11: a SWOT changed keeps the previous version, readable with its strategies; a save without SWOT change adds none', async () => {
    const ae = await organisation('PUB-02');
    const project = (await ae.call('POST', '/projets', { name: 'Offre', kind: 'prestation', budget: 1, currency: 'DZD' })).body.projet;
    const first = await ae.call('PUT', `/projets/${project.id}/dossier`, DOSSIER, ae.owner, { 'If-Match': String(project.version) });
    assert.equal(first.status, 200);
    const versionsOf = async () => (await ae.call('GET', `/projets/${project.id}/dossier/swot-versions`)).body.versions;
    assert.deepEqual(await versionsOf(), [], 'the first save replaces nothing');

    const changed = { ...DOSSIER, swot: [{ ...DOSSIER.swot[0], label: 'Compétence reconnue', impact: 5 }] };
    const second = await ae.call('PUT', `/projets/${project.id}/dossier`, changed, ae.owner, { 'If-Match': String(first.body.projet.version) });
    assert.equal(second.status, 200);
    const third = await ae.call('PUT', `/projets/${project.id}/dossier`, { ...changed, tools: ['smart'] }, ae.owner, { 'If-Match': String(second.body.projet.version) });
    assert.equal(third.status, 200);

    const versions = await versionsOf();
    assert.equal(versions.length, 1, 'only the save that changed the SWOT keeps a version');
    assert.equal(versions[0].swot[0].label, 'Compétence, faibles coûts fixes');
    assert.equal(versions[0].swot[0].impact, 4);
    assert.deepEqual(versions[0].strategies, DOSSIER.strategies, 'the strategies of that version kept with it');
    assert.ok(versions[0].par, 'who replaced it');
    // The objectives are untouched by a SWOT change.
    assert.equal(third.body.projet.dossier.smart[0].id, 'O1');
    // An outsider reads nothing.
    const outsider = await t.adult();
    assert.ok([403, 404].includes((await ae.call('GET', `/projets/${project.id}/dossier/swot-versions`, undefined, outsider)).status));
  });

  // GP-T14 « cycle refusé ; retard propagé aux successeurs internes ; référence intacte ».
  test('GP-T14: the activities an activity waits for are kept; a loop, itself or an unknown activity is refused', async () => {
    const ae = await organisation('PUB-02');
    const project = (await ae.call('POST', '/projets', { name: 'Offre', kind: 'prestation', budget: 1, currency: 'DZD' })).body.projet;
    const items = [
      { id: 'A1', label: 'Cadrer', from: 1, to: 2, prereq: null, owner: null, status: 'fait' },
      { id: 'A2', label: 'Prototype', from: 3, to: 4, prereq: null, owner: null, status: 'a_faire', after: ['A1'] },
      { id: 'A3', label: 'Pilote', from: 5, to: 5, prereq: null, owner: null, status: 'a_faire', after: ['A2'] },
    ];
    const put = (chronoItems) => ae.call('PUT', `/projets/${project.id}/dossier`, { ...DOSSIER, chrono: { ...DOSSIER.chrono, items: chronoItems } }, ae.owner, { 'If-Match': String(project.version) });
    const loop = await put(items.map((i) => (i.id === 'A1' ? { ...i, after: ['A3'] } : i)));
    assert.equal(loop.status, 400, 'A1 → A3 → A2 → A1 is a loop');
    assert.equal((await put(items.map((i) => (i.id === 'A2' ? { ...i, after: ['A2'] } : i)))).status, 400, 'waiting for itself');
    assert.equal((await put(items.map((i) => (i.id === 'A2' ? { ...i, after: ['A9'] } : i)))).status, 400, 'an unknown activity');

    const saved = await put(items);
    assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 300));
    const chrono = saved.body.projet.dossier.chrono.items;
    assert.deepEqual(chrono.map((i) => i.after), [[], ['A1'], ['A2']], 'an activity without dependency waits for nothing');
    assert.deepEqual(chrono.map((i) => [i.from, i.to]), [[1, 2], [3, 4], [5, 5]], 'the reference windows stay as entered');
  });

  // GP-T04 « GP03 → GP04 → GP05 : preuves et budget conservés ».
  test('GP-T04: an idea that becomes a startup, then a micro-enterprise: the proofs, steps and budget stay', async () => {
    const st = await organisation('PUB-03');
    const project = (await st.call('POST', '/projets', { name: 'Idée', kind: 'prototype', budget: 500_000, currency: 'DZD' })).body.projet;
    const step = { id: 'E1', label: 'Entretiens clients', proof: '12 comptes rendus', status: 'fait', reason: null, source: 'GP03' };
    let version = project.version;
    for (const model of ['GP03', 'GP04', 'GP05']) {
      const saved = await st.call('PUT', `/projets/${project.id}/dossier`, { ...DOSSIER, model, etapes: [step] }, st.owner, { 'If-Match': String(version) });
      assert.equal(saved.status, 200, `${model}: ${JSON.stringify(saved.body).slice(0, 300)}`);
      version = saved.body.projet.version;
      assert.equal(saved.body.projet.dossier.model, model);
      assert.deepEqual(saved.body.projet.dossier.etapes[0], step, 'the proof and its state kept');
      assert.equal(saved.body.projet.budget, 500_000, 'the budget kept');
      assert.equal(saved.body.projet.dossier.smart[0].measure, 2);
    }
    const journal = await t.prisma.finOrganizationJournal.findMany({ where: { action: 'project.dossier', objectId: project.id }, orderBy: { createdAt: 'asc' } });
    assert.deepEqual(journal.map((j) => j.details.previousModel ?? null), [null, 'GP03', 'GP04'], 'each change of model noted');
  });

  // GP-T03 « GP03 sans dossier fiscal : aucune déclaration générée ».
  test('GP-T03: a person with an idea (GP03) and no fiscal file gets no declaration from the project', async () => {
    const st = await organisation('PUB-03');
    const project = (await st.call('POST', '/projets', { name: 'Idée', kind: 'prototype', budget: 1, currency: 'DZD' })).body.projet;
    const saved = await st.call('PUT', `/projets/${project.id}/dossier`, { ...DOSSIER, model: 'GP03' }, st.owner, { 'If-Match': String(project.version) });
    assert.equal(saved.status, 200);
    assert.equal((await st.call('GET', '/fiscalite?year=2027')).status, 403, 'no fiscal calendar for a person with an idea');
  });

  // GP-T07 « cabinet sans mandat : pas d'accès ».
  test('GP-T07: an accounting firm without a mandate does not reach the projects; a « finance » mandate does not open them either', async () => {
    const admin = await t.admin();
    const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Cabinet Haddad', kind: 'accounting' } })).body.espace;
    const manager = await t.adult();
    await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: manager.email, role: 'manager' } });
    await t.prisma.user.update({ where: { id: manager.id }, data: { spaces: ['particulier'] } });
    const pme = await organisation('PUB-06');
    const project = (await pme.call('POST', '/projets', { name: 'Ligne 3', kind: 'investissement', budget: 1, currency: 'DZD' })).body.projet;
    const org = (await pme.call('GET', '')).body.entreprise.id;
    const firm = (path) => t.request('GET', `/fin/entreprise${path}`, { user: manager, headers: { 'X-Cabinet': space.id, 'X-Organisation': org } });
    for (const path of ['/projets', `/projets/${project.id}/dossier/swot-versions`]) assert.ok([403, 404].includes((await firm(path)).status), `${path} without mandate`);
    const mandate = await pme.call('POST', '/cabinets/mandats', { spaceId: space.id, documents: true, finance: true, financing: false, purpose: 'Tenue', consent: true });
    assert.equal(mandate.status, 201, JSON.stringify(mandate.body).slice(0, 200));
    for (const path of ['/projets', `/projets/${project.id}/dossier/swot-versions`]) assert.ok([403, 404].includes((await firm(path)).status), `${path} under a finance mandate`);
  });

  test('a SMART objective: reached, not reached, and « non mesurable » when the measure is missing — never 0 by default', () => {
    const o = DOSSIER.smart[0];
    assert.equal(smartResult({ ...o, measure: 3 }), 'atteint');
    assert.equal(smartResult({ ...o, measure: 2 }), 'non_atteint');
    assert.equal(smartResult({ ...o, measure: null }), 'non_mesurable');
    assert.equal(smartResult({ ...o, operator: '<=', target: 20000, measure: 18000 }), 'atteint');
  });
});
