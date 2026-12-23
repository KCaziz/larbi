import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { eligibility, bankState, clearanceState, repatriationState, gapOf } from '../../src/services/finProjectTrade.service.js';

// test.txt V2-J, models GP11 (import) and GP12 (export) (2026-12-23) — the project follows the operations of the
// organisation, holds the trade file, and compares the landed cost with the reference budget. An unknown stays unknown.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const day = (iso) => `${iso}T00:00:00.000Z`;
const rated = { rate: 135, rateDate: day('2026-11-01'), rateSource: 'Banque d’Algérie, cours du jour' };

describe('the rules of GP11 and GP12', () => {
  test('the operation is eligible only when known and free of a pending authorization; the missing is named', () => {
    assert.deepEqual(eligibility('GP11', {}).manquants, ['tradeType', 'counterpart', 'destination', 'product']);
    const q = { tradeType: 'resale', counterpart: 'Valence SA', destination: 'Alger', product: 'Pièces' };
    assert.equal(eligibility('GP11', { qualification: q }).statut, 'eligible');
    const pending = eligibility('GP11', { qualification: { ...q, restrictions: 'yes', authorization: 'required' } });
    assert.equal(pending.statut, 'a_verifier');
    assert.deepEqual(pending.bloques, ['authorizationPending']);
    assert.equal(eligibility('GP11', { qualification: { ...q, restrictions: 'yes', authorization: 'obtained' } }).statut, 'eligible');
    assert.deepEqual(eligibility('GP11', { qualification: { ...q, restrictions: 'unknown' } }).bloques, ['restrictionsUnknown']);
  });

  test('the bank file needs its method, its agency and a tax proof or the exemption reason', () => {
    assert.deepEqual(bankState({}).manquants, ['method', 'agencyRef', 'taxProofOrReason']);
    assert.equal(bankState({ bank: { method: 'transfer', agencyRef: 'AG-12', exemptionReason: 'Exonération agricole' } }).complet, true);
  });

  test('the clearance stays open until its proof; the repatriation is « à valider » without a sourced due date', () => {
    assert.equal(clearanceState({}).statut, 'ouvert');
    assert.equal(clearanceState({ clearance: { required: false } }).statut, 'sans_objet');
    assert.equal(clearanceState({ clearance: { required: true, proofRef: 'AP-77', closedAt: '2026-12-01' } }).statut, 'apure');
    assert.equal(repatriationState({}).statut, 'non_ouvert');
    const fact = { generatingFact: 'Livraison', factDate: '2026-11-10' };
    const open = repatriationState({ repatriation: fact });
    assert.equal(open.statut, 'a_valider');
    assert.deepEqual(open.manquants, ['dueDate', 'dueSource', 'ruleVersion']);
    const ruled = { ...fact, dueDate: '2027-01-10', dueSource: 'Instruction banque', ruleVersion: 'v1' };
    assert.equal(repatriationState({ repatriation: ruled }, new Date('2026-12-23')).statut, 'attendu');
    assert.equal(repatriationState({ repatriation: ruled }, new Date('2027-02-01')).statut, 'en_retard');
    assert.equal(repatriationState({ repatriation: { ...ruled, proofRef: 'SW-1' } }).statut, 'rapatrie');
  });

  test('the gap: engaged, paid, remaining engaged and not engaged; nothing followed means not calculated', () => {
    assert.equal(gapOf(C(2_000_000), []).ecart, null);
    const ops = [{ calcul: { coutRendu: { resultat: C(1_280_000) }, engage: C(1_280_000), paye: C(80_000) } }];
    const gap = gapOf(C(2_000_000), ops);
    assert.equal(gap.engage, C(1_280_000));
    assert.equal(gap.paye, C(80_000));
    assert.equal(gap.resteEngage, C(1_200_000));
    assert.equal(gap.nonEngage, C(720_000));
    assert.equal(gapOf(C(2_000_000), [{ calcul: { coutRendu: { resultat: null }, engage: null, paye: 0 } }]).nonEngage, null, 'a cost without its rate is not a zero');
  });
});

describe('the GP11 import project of an organisation', () => {
  test('follows an import, reads its landed cost against the reference budget, and refuses what does not belong', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Import Alger', currency: 'DZD', publicKey: 'PUB-09' } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    const project = (await call('POST', '/projets', { name: 'Pièces Valence', nature: 'autre', budget: C(2_000_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;

    assert.equal((await call('GET', `${base}/echanges`)).body.applicable, false, 'a project without an import or export model follows nothing');
    const dossier = { model: 'GP11', mode: 'essentiel', tools: ['checklist'], swot: [], strategies: [], smart: [], bmc: { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' }, chrono: { startAt: '2027-01-03', unit: 'semaine', items: [] }, checklist: [], indicators: [] };
    assert.equal((await call('PUT', `${base}/dossier`, dossier)).status, 200);

    const op = (await call('POST', '/operations', { kind: 'import', label: 'Pièces Valence', country: 'ES', currency: 'EUR', incoterm: 'FOB', namedPlace: 'Port de Valence' })).body.operation;
    const expCreated = await call('POST', '/operations', { kind: 'export', label: 'Dattes', country: 'FR', currency: 'EUR', incoterm: 'FOB', namedPlace: 'Port d’Alger' });
    assert.equal(expCreated.status, 201, JSON.stringify(expCreated.body));
    const exp = expCreated.body.operation;
    await call('POST', `/operations/${op.id}/couts`, { kind: 'goods', amount: C(8000), currency: 'EUR', ...rated });
    await call('POST', `/operations/${op.id}/couts`, { kind: 'transport', amount: C(120_000), currency: 'DZD' });
    await call('POST', `/operations/${op.id}/couts`, { kind: 'customs_fees', amount: C(80_000), currency: 'DZD', paidAt: day('2026-11-10') });

    assert.equal((await call('PUT', `${base}/echanges/operations/${exp.id}`)).body.error.details.reason, 'wrongKind', 'an import project does not follow an export');
    assert.equal((await call('PUT', `${base}/echanges/operations/inconnue`)).status, 404);
    const linked = await call('PUT', `${base}/echanges/operations/${op.id}`);
    assert.equal(linked.status, 200, JSON.stringify(linked.body));
    assert.equal(linked.body.operations.length, 1);

    // GP11-F003: a payment abroad waits for the bank file of the project.
    const early = await call('POST', `/operations/${op.id}/couts`, { kind: 'insurance', amount: C(100), currency: 'EUR', ...rated, paidAt: day('2026-11-11') });
    assert.equal(early.body?.error?.details?.reason, 'bankFileIncomplete', JSON.stringify(early.body).slice(0, 200));
    const view = (await call('GET', `${base}/echanges`)).body;
    assert.equal(view.modele, 'GP11');
    assert.equal(view.eligibilite.statut, 'a_verifier');
    assert.equal(view.apurement.statut, 'ouvert');
    assert.equal(view.ecart.engage, C(1_280_000), '8 000 EUR at 135 + 120 000 + 80 000');
    assert.equal(view.ecart.paye, C(80_000));
    assert.equal(view.ecart.resteEngage, C(1_200_000));
    assert.equal(view.ecart.nonEngage, C(720_000), 'budget 2 000 000 − engaged 1 280 000');

    const saved = await call('PUT', `${base}/echanges/dossier`, { qualification: { tradeType: 'resale', counterpart: 'Valence SA', destination: 'Alger', product: 'Pièces', restrictions: 'none' }, bank: { method: 'transfer', agencyRef: 'AG-12', taxProof: 'Quittance 889' }, clearance: { required: true, proofRef: 'AP-77', closedAt: '2026-12-01' } }, { 'If-Match': String(view.version) });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const after = (await call('GET', `${base}/echanges`)).body;
    assert.equal(after.eligibilite.statut, 'eligible');
    assert.equal(after.banque.complet, true);
    assert.equal((await call('POST', `/operations/${op.id}/couts`, { kind: 'insurance', amount: C(100), currency: 'EUR', ...rated, paidAt: day('2026-11-11') })).status, 201, 'with the bank file complete, the payment abroad is recorded');
    assert.equal(after.apurement.statut, 'apure');
    assert.equal((await call('PUT', `${base}/echanges/dossier`, { qualification: { tradeType: 'resale' } }, { 'If-Match': String(view.version) })).status, 412, 'a stale version is refused');
    assert.equal((await call('PUT', `${base}/echanges/dossier`, { qualification: { tradeType: 'gifts' } }, { 'If-Match': String(after.version) })).status, 400, 'an unknown type is refused');

    const unlinked = await call('DELETE', `${base}/echanges/operations/${op.id}`);
    assert.equal(unlinked.status, 200);
    assert.equal(unlinked.body.operations.length, 0);
    assert.equal(unlinked.body.ecart.nonEngage, null, 'nothing followed: not calculated');
    assert.equal((await call('DELETE', `${base}/echanges/operations/${op.id}`)).body.error.details.reason, 'notLinked');
  });
});
