import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R61-2 (2026-12-22): the checks of the books reach the accounting screen, and each entry says its gap in amount.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

describe('R61-2 — accounting measures on the accounting screen', () => {
  test('balance of the books, unbalanced drafts, latest reconciliation gap, the gap of each entry', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });

    const empty = (await call('GET', '/compta')).body.mesures;
    assert.deepEqual([empty.equilibre.resultat, empty.equilibre.raison, empty.rapprochement.raison], [null, 'noEntry', 'noCheck']);

    const e = await call('POST', '/compta/ecritures', { journal: 'OD', date: '2026-10-10', label: 'Vente', lines: [{ account: '512', debit: 100000 }, { account: '706', credit: 100000 }] });
    assert.equal(e.status, 201, JSON.stringify(e.body));
    assert.equal((await call('POST', `/compta/ecritures/${e.body.ecriture.id}/valider`)).status, 200);
    const draft = await call('POST', '/compta/ecritures', { journal: 'OD', date: '2026-10-11', label: 'Achat', lines: [{ account: '606', debit: 10500 }, { account: '401', credit: 10000 }] });
    assert.equal(draft.status, 201, JSON.stringify(draft.body));
    const check = await call('POST', '/compta/rapprochements', { account: '512', checkedAt: '2026-10-31', statementBalance: 100500 });
    assert.ok(check.status < 400, JSON.stringify(check.body));

    const m = (await call('GET', '/compta')).body.mesures;
    assert.deepEqual([m.equilibre.resultat, m.equilibre.entrees.ecritures, m.ecrituresDesequilibrees, m.rapprochement.resultat], [0, 1, 1, 500]);

    const list = (await call('GET', '/compta/ecritures')).body;
    const rows = list.ecritures ?? list;
    assert.equal(rows.find((row) => row.id === draft.body.ecriture.id).ecart.resultat, 500);
    assert.equal(rows.find((row) => row.id === e.body.ecriture.id).ecart.resultat, 0);
  });
});

// MES-0473 (R60-59): the organisation's own journal of anomalies — found, closed when corrected, reopened if it comes back.
describe('MES-0473 — taux de correction des anomalies de l’organisation', () => {
  test('an unbalanced draft is an anomaly found; corrected, it is closed: 0 on 1, then 1 on 1', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...headers, ...extra }, json });
    const none = (await call('GET', '/compta')).body.mesures.tauxCorrection;
    assert.deepEqual([none.resultat, none.raison], [null, 'noAnomaly'], 'nothing found: not computed, never 0 %');
    const draft = (await call('POST', '/compta/ecritures', { journal: 'OD', date: '2026-10-11', label: 'Achat', lines: [{ account: '606', debit: 10500 }, { account: '401', credit: 10000 }] })).body.ecriture;
    let rate = (await call('GET', '/compta')).body.mesures.tauxCorrection;
    assert.deepEqual([rate.resultat, rate.entrees.constatees, rate.entrees.corrigees], [0, 1, 0]);
    const fixed = await call('PUT', `/compta/ecritures/${draft.id}`, { lines: [{ account: '606', debit: 10000 }, { account: '401', credit: 10000 }] }, { 'If-Match': String(draft.version) });
    assert.ok(fixed.status < 400, JSON.stringify(fixed.body).slice(0, 200));
    rate = (await call('GET', '/compta')).body.mesures.tauxCorrection;
    assert.deepEqual([rate.resultat, rate.entrees.constatees, rate.entrees.corrigees], [1, 1, 1]);
    // Read again: nothing is counted twice.
    assert.equal((await call('GET', '/compta')).body.mesures.tauxCorrection.entrees.constatees, 1);
  });
});
