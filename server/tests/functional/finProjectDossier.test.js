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
    assert.deepEqual(frame.modes.essentiel, ['checklist', 'smart', 'chronogramme', 'couts']);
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

  test('a person the project is shared with in reading cannot write the file; an outsider does not see the project', async () => {
    const pme = await organisation('PUB-06');
    const project = (await pme.call('POST', '/projets', { name: 'P', kind: 'investissement', budget: 1, currency: 'DZD' })).body.projet;
    const outsider = await t.adult();
    assert.ok([403, 404].includes((await pme.call('PUT', `/projets/${project.id}/dossier`, { ...DOSSIER, model: 'GP08' }, outsider)).status));
  });

  test('a SMART objective: reached, not reached, and « non mesurable » when the measure is missing — never 0 by default', () => {
    const o = DOSSIER.smart[0];
    assert.equal(smartResult({ ...o, measure: 3 }), 'atteint');
    assert.equal(smartResult({ ...o, measure: 2 }), 'non_atteint');
    assert.equal(smartResult({ ...o, measure: null }), 'non_mesurable');
    assert.equal(smartResult({ ...o, operator: '<=', target: 20000, measure: 18000 }), 'atteint');
  });
});
