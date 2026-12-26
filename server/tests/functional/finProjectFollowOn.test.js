import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// GP03-F008 (workbook, 2026-12-23): « passer à startup en création » — the creation project is opened from the idea once the
// admissible costs are validated; only confirmed knowledge is carried, the costs stay where they were spent.

let t;
before(async () => { t = await boot(); });
beforeEach(() => t.reset());
after(() => t.close());
const reason = (r) => r.body?.error?.details?.reason;

describe('the follow-on project', () => {
  test('GP03 → GP04: refused before the costs are validated, then opened with the confirmed SWOT only; the old file names it (GP03-T008)', async () => {
    const owner = await t.adult();
    const org = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Porteur idée', currency: 'DZD', publicKey: 'PUB-03' } });
    const as = { 'X-Organisation': org.body.entreprise.id };
    const call = (m, p, json, extra = {}) => t.request(m, `/fin/entreprise${p}`, { user: owner, headers: { ...as, ...extra }, json });
    let project = (await call('POST', '/projets', { name: 'Idée', nature: 'autre', budget: 100_000, currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;
    const dossier = { model: 'GP03', mode: 'essentiel', tools: ['checklist'], strategies: [], smart: [], bmc: { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' }, chrono: { startAt: null, unit: 'semaine', items: [] }, checklist: [], indicators: [],
      swot: [{ id: 'S1', category: 'S', label: 'Équipe complémentaire', proof: 'CV', impact: 4, urgency: 2, confirmed: true }, { id: 'O1', category: 'O', label: 'Demande supposée', proof: null, impact: 3, urgency: 3, confirmed: false }] };
    project = (await call('PUT', `${base}/dossier`, dossier, { 'If-Match': String(project.version) })).body.projet;

    let view = (await call('GET', `${base}/suite`)).body;
    assert.equal(view.vers, 'GP04');
    assert.equal(view.pret, false);
    assert.equal(reason(await call('POST', `${base}/suite`, { name: 'Startup' })), 'followOnNotReady');

    const sheet = (await call('GET', `${base}/modele`)).body;
    assert.equal((await call('PUT', `${base}/modele`, { data: { 'GP03-F008': { costsValidated: true, proofs: 'Tests T1 à T3' } } }, { 'If-Match': String(sheet.version) })).status, 200);
    const opened = await call('POST', `${base}/suite`, { name: 'Startup en création' });
    assert.equal(opened.status, 201, JSON.stringify(opened.body).slice(0, 300));
    const next = opened.body.projet;
    assert.equal(next.originProjectId, project.id);
    assert.equal(next.dossier.model, 'GP04');
    assert.deepEqual(next.dossier.swot.map((f) => f.id), ['S1'], 'only the confirmed factor is carried');
    assert.equal(next.budget, 0, 'no cost moved: the new project starts from its own budget');

    const old = (await call('GET', `${base}/modele`)).body;
    assert.equal(old.donnees['GP03-F008'].gp04Ref, next.id, 'the old file names the project it opened');
    view = (await call('GET', `/projets/${next.id}/suite`)).body;
    assert.equal(view.origine.id, project.id);
    assert.equal(typeof view.origine.coutsPourMemoire, 'number');
    assert.equal((await call('GET', `${base}/suite`)).body.suivants.length, 1);
  });
});
