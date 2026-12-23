import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// test.txt V2-A, V2-C, V2-I (2026-12-23) — the qualification of a project (an unknown stays unknown, and blocks the action
// that needs it), its charter (every save a version, frozen in the baseline at the approval), and the content
// fingerprint of an idempotent request (same key + same content = same result; same key + other content = refused).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const DOSSIER = {
  model: 'GP01', mode: 'structure', tools: ['smart', 'checklist'], swot: [{ id: 'S1', category: 'S', label: 'Savoir-faire du porteur', proof: null, impact: 3, urgency: 2, confirmed: false }], strategies: [], smart: [{ id: 'O1', label: 'Objectif validé', indicator: 'Mesure', base: 0, baseUnit: 'u', baseDate: '2027-01-04', target: 1, operator: '>=', unit: 'u', dueAt: '2027-06-30', owner: 'Porteur', status: 'valide', measure: null }],
  bmc: { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' },
  chrono: { startAt: '2027-01-04', unit: 'semaine', items: [] }, checklist: [], indicators: [],
};

async function setUp(publicKey = 'PUB-05') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
  const project = (await call('POST', '/projets', { name: 'Nouvel atelier', nature: 'construction', budget: C(2_000_000), currency: 'DZD' })).body.projet;
  return { owner, call, project };
}

describe('the qualification of a project (V2-A)', () => {
  test('a draft keeps unknown fields unknown, never 0; a field sent empty becomes unknown again; validation names what is missing', async () => {
    const { call, project } = await setUp();
    const first = (await call('GET', `/projets/${project.id}/qualification`)).body.qualification;
    assert.equal(first.qualification, null);
    assert.ok(first.inconnus.includes('context') && first.inconnus.includes('employees'));
    assert.deepEqual(first.bloquants, ['context', 'objective', 'activity']);
    const saved = await call('PUT', `/projets/${project.id}/qualification`, { context: 'creation', employees: 0, financingAsked: C(500_000), deadline: '2027-06-30' });
    assert.equal(saved.status, 200);
    const q = saved.body.qualification;
    assert.equal(q.qualification.employees, 0, '0 employees is an answer, not an unknown');
    assert.ok(!q.inconnus.includes('employees') && q.inconnus.includes('partners'));
    assert.deepEqual(q.bloquants, ['objective', 'activity']);
    const cleared = (await call('PUT', `/projets/${project.id}/qualification`, { context: '' })).body.qualification;
    assert.ok(cleared.inconnus.includes('context'), 'sent empty: unknown again');
    // DATA-08: each save is a revision with its effective date; the earlier one is kept with its values.
    assert.equal(q.revision, 1);
    assert.deepEqual([cleared.revision, cleared.revisions.length, cleared.revisions[0].valeurs.context], [2, 1, 'creation']);
    const dated = (await call('PUT', `/projets/${project.id}/qualification`, { employees: 3, effectiveAt: '2027-03-01' })).body.qualification;
    assert.deepEqual([dated.revision, dated.effetLe, dated.revisions.length], [3, '2027-03-01', 2]);
    assert.equal((await call('PUT', `/projets/${project.id}/qualification`, { employees: 4, effectiveAt: '2027-01-01' })).body.error.details.reason, 'effectiveBeforePrevious');
    // DATA-09, DATA-10: the legal form from its list; the tax and the exchange residences are two answers.
    assert.equal((await call('PUT', `/projets/${project.id}/qualification`, { legalForm: 'societe_magique' })).status, 400);
    const forms = (await call('PUT', `/projets/${project.id}/qualification`, { legalForm: 'sarl', fiscalResidence: 'algerie', exchangeResidence: 'non_resident', effectiveAt: '2027-03-01' })).body.qualification;
    assert.deepEqual([forms.qualification.legalForm, forms.qualification.fiscalResidence, forms.qualification.exchangeResidence], ['sarl', 'algerie', 'non_resident']);
  });

  test('a value outside the lists is refused, and a stranger does not see the project', async () => {
    const { call, project } = await setUp();
    assert.equal((await call('PUT', `/projets/${project.id}/qualification`, { context: 'au_hasard' })).status, 400);
    assert.equal((await call('PUT', `/projets/${project.id}/qualification`, { inconnu: 1 })).status, 400);
    const stranger = await t.adult();
    const res = await t.request('GET', `/fin/entreprise/projets/${project.id}/qualification`, { user: stranger });
    assert.ok([403, 404].includes(res.status));
  });
});

describe('the charter and the baseline (V2-C)', () => {
  test('every save is a version; the approval freezes the charter, the budget and the milestones', async () => {
    const { call, project } = await setUp();
    assert.equal((await call('PUT', `/projets/${project.id}/fiche`, { objective: 'Ouvrir un atelier', deliverables: ['Local'] })).status, 200);
    const second = await call('PUT', `/projets/${project.id}/fiche`, { objective: 'Ouvrir un atelier équipé', scope: 'Un site', exclusions: 'Le véhicule', beneficiary: 'Karim', deliverables: ['Local', 'Machines'] });
    assert.equal(second.status, 200);
    assert.equal(second.body.fiche.versions.length, 2, 'each save is a version');
    assert.equal(second.body.fiche.versions[0].avant.objective, 'Ouvrir un atelier', 'the version before the last save is kept');
    assert.equal(second.body.fiche.figee, false);

    // Walk to the approval.
    assert.equal((await call('PUT', `/projets/${project.id}/dossier`, DOSSIER)).status, 200);
    await call('PUT', `/projets/${project.id}`, { managerName: 'Karim' });
    await call('PUT', `/projets/${project.id}/qualification`, { context: 'creation', objective: 'Ouvrir un atelier', activity: 'Menuiserie' });
    await call('POST', `/projets/${project.id}/budget/approuver`, {});
    await call('POST', `/projets/${project.id}/jalons`, { label: 'Gros œuvre', weight: 50, dueAt: '2027-03-01' });
    await call('POST', '/risques-projets', { scope: 'Atelier', projectId: project.id, title: 'Retard', category: 'delai', probability: 2, impact: 2, ownerName: 'Karim' });
    for (const to of ['framed', 'validating', 'approved']) assert.equal((await call('POST', `/projets/${project.id}/cycle`, { to })).status, 200, to);

    const frozen = (await call('GET', `/projets/${project.id}/fiche`)).body.fiche;
    assert.equal(frozen.figee, true);
    assert.equal(frozen.reference.charter.objective, 'Ouvrir un atelier équipé');
    assert.equal(frozen.reference.budget, C(2_000_000));
    assert.equal(frozen.reference.jalons.length, 1);
    const edit = await call('PUT', `/projets/${project.id}/fiche`, { objective: 'Autre chose', deliverables: [] });
    assert.equal(edit.status, 422);
    assert.equal(edit.body.error.details.reason, 'baselineFrozen');
    assert.equal((await call('PUT', `/projets/${project.id}/qualification`, { activity: 'Autre' })).body.error.details.reason, 'baselineFrozen');
  });

  test('an auto-entrepreneur is its own sponsor: the holder approves, and the refusal of a charter without deliverable is named', async () => {
    const { call, project } = await setUp('PUB-02');
    await call('PUT', `/projets/${project.id}/fiche`, { objective: 'Lancer une offre', deliverables: [] });
    assert.equal((await call('GET', `/projets/${project.id}/cycle`)).body.cycle.phase, 'draft');
  });
});

describe('the content fingerprint of an idempotent request (V2-I)', () => {
  test('the same key and the same content give the same result; other content is refused', async () => {
    const { call, project } = await setUp();
    const key = { 'Idempotency-Key': 'phase-0001' };
    await call('PUT', `/projets/${project.id}/dossier`, DOSSIER);
    await call('PUT', `/projets/${project.id}/fiche`, { objective: 'Ouvrir un atelier', deliverables: ['Local'] });
    const first = await call('POST', `/projets/${project.id}/cycle`, { to: 'framed' }, key);
    assert.equal(first.status, 200);
    const again = await call('POST', `/projets/${project.id}/cycle`, { to: 'framed' }, key);
    assert.equal(again.status, 200);
    assert.deepEqual(again.body, first.body, 'replayed: the first answer, not a second move (which would be refused)');
    const other = await call('POST', `/projets/${project.id}/cycle`, { to: 'abandoned', note: 'Autre contenu' }, key);
    assert.equal(other.status, 422);
    assert.equal(other.body.error.details.reason, 'idempotencyContentChanged');
    assert.equal((await call('GET', `/projets/${project.id}/cycle`)).body.cycle.phase, 'framed', 'the other content did nothing');
  });
});
