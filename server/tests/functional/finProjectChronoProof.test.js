import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// GP01-F015 to F019 (workbook, 2026-12-23): « Ouvrir GP01-A1 avec preuve attendue non fournie ; puis la joindre et
// soumettre » — an activity that expects a proof is done only with it, and only after the activities it waits for.

let t;
before(async () => { t = await boot(); });
beforeEach(() => t.reset());
after(() => t.close());

const item = (o) => ({ from: 1, to: 1, prereq: null, owner: 'Porteur', status: 'a_faire', after: [], ...o });
const dossier = (items) => ({
  model: 'GP01', mode: 'essentiel', tools: ['chronogramme'], swot: [], strategies: [], smart: [],
  bmc: { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' },
  chrono: { startAt: '2027-01-04', unit: 'semaine', items }, checklist: [], indicators: [],
});

describe('GP01 chronogram — expected proof and prerequisites', () => {
  test('A1 done without its expected proof is refused, then accepted with it; A2 waits for A1', async () => {
    const owner = await t.adult();
    const org = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'AE chrono', currency: 'DZD', publicKey: 'PUB-02' } });
    const headers = { 'X-Organisation': org.body.entreprise.id };
    const call = (m, p, json, extra = {}) => t.request(m, `/fin/entreprise${p}`, { user: owner, headers: { ...headers, ...extra }, json });
    let project = (await call('POST', '/projets', { name: 'Offre', kind: 'prestation', budget: 20_000, currency: 'DZD' })).body.projet;
    const put = (items) => call('PUT', `/projets/${project.id}/dossier`, dossier(items), { 'If-Match': String(project.version) });

    const A1 = { id: 'A1', label: 'Cadrer offre', expectedProof: 'Porteur ; offre + SWOT.' };
    assert.equal((await put([item({ ...A1, status: 'fait' })])).status, 400, 'GP01-T015: no proof, not done');

    const A2 = { id: 'A2', label: 'Formaliser', from: 1, to: 2, after: ['A1'], expectedProof: 'Porteur ; carte/pièces requises.' };
    assert.equal((await put([item({ ...A1, status: 'en_cours' }), item({ ...A2, status: 'fait', proofRef: 'Carte AE' })])).status, 400, 'GP01-T016: A2 done while A1 is open');

    const ok = await put([item({ ...A1, status: 'fait', proofRef: 'Offre et SWOT v1' }), item({ ...A2, status: 'en_cours' })]);
    assert.equal(ok.status, 200, JSON.stringify(ok.body).slice(0, 300));
    project = ok.body.projet;
    assert.equal(project.dossier.chrono.items[0].expectedProof, 'Porteur ; offre + SWOT.');

    // An activity without an expected proof (an older file) stays as it was.
    assert.equal((await put([item({ id: 'B1', label: 'Libre', status: 'fait' })])).status, 200);
  });
});
