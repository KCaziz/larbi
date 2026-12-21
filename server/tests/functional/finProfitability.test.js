import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R57-1 — ECR-0026 « Rentabilité par prestation » and ECR-0197 « Rentabilité horaire » (profession libérale).

let t;
let call;
let clientId;
const DA = (n) => n * 100;
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString();

before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Cabinet Dr', currency: 'DZD', publicKey: 'PUB-01' } });
  const headers = { 'X-Organisation': created.body.entreprise.id };
  call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });
  clientId = (await call('POST', '/tiers', { kind: 'client', name: 'Patient SARL' })).body.tiers.id;
});
after(() => t.close());

const sale = (lines, extra = {}) => call('POST', '/documents', { docType: 'invoice', kind: 'sale', contactId: clientId, label: 'Vente', issuedAt: daysAgo(3), dueAt: daysAgo(-30), currency: 'DZD', lines, ...extra });

describe('ECR-0026 / ECR-0197 — rentabilité par prestation et horaire', () => {
  test('without a cost entered the margin is unavailable, not zero; with it the margin and the hourly figures follow', async () => {
    const made = await sale([{ label: 'Consultation', quantity: 10, unitPrice: DA(3_000) }, { label: 'Expertise', quantity: 2, unitPrice: DA(20_000) }]);
    assert.equal(made.status, 201, JSON.stringify(made.body).slice(0, 200));
    let board = (await call('GET', '/rentabilite')).body;
    const consultation = () => board.prestations.find((p) => p.prestation === 'Consultation');
    assert.equal(consultation().volume, 10);
    assert.equal(consultation().ca, DA(30_000));
    assert.equal(consultation().marge, null, 'no cost entered: margin unavailable');
    assert.equal(consultation().caParHeure, null, 'no time entered: no hourly figure');
    assert.equal(board.total.coutsComplets, false);
    assert.equal(board.total.marge, null);
    assert.equal(board.total.heuresPartielles, true);

    const saved = await call('PUT', '/rentabilite/prestations', { label: ' consultation ', directCost: DA(500), minutesPerUnit: 30, targetHourly: DA(4_000) });
    assert.equal(saved.status, 200);
    board = (await call('GET', '/rentabilite')).body;
    assert.equal(consultation().coutDirect, DA(5_000));
    assert.equal(consultation().marge, DA(25_000));
    assert.equal(consultation().ratioMarge, 0.8333);
    assert.equal(consultation().heures, 5);
    assert.equal(consultation().caParHeure, DA(6_000));
    assert.equal(consultation().margeParHeure, DA(5_000));
    assert.equal(consultation().sousCible, false, '5 000 per hour is above the 4 000 target');

    await call('PUT', '/rentabilite/prestations', { label: 'Consultation', directCost: DA(500), minutesPerUnit: 30, targetHourly: DA(6_000) });
    board = (await call('GET', '/rentabilite')).body;
    assert.equal(consultation().sousCible, true, 'the declared target is not reached');
  });

  test('a negative margin is flagged; a credit note lowers the revenue in the same proportion', async () => {
    const made = await sale([{ label: 'Audit', quantity: 1, unitPrice: DA(10_000) }]);
    await call('PUT', '/rentabilite/prestations', { label: 'Audit', directCost: DA(12_000) });
    let board = (await call('GET', '/rentabilite')).body;
    assert.equal(board.prestations[0].margeNegative, true);
    const note = await call('POST', `/documents/${made.body.document.id}/avoirs`, { issuedAt: daysAgo(0), amountExcl: DA(5_000) });
    assert.ok(note.status < 400, JSON.stringify(note.body).slice(0, 200));
    board = (await call('GET', '/rentabilite')).body;
    assert.equal(board.prestations[0].ca, DA(5_000), 'half of the invoice is credited: half of the revenue');
  });

  test('a profile with no sale stays visible and can be removed; a stranger is refused', async () => {
    const saved = await call('PUT', '/rentabilite/prestations', { label: 'Plaidoirie', directCost: DA(100) });
    let board = (await call('GET', '/rentabilite')).body;
    assert.equal(board.prestations.length, 0);
    assert.equal(board.sansVente[0].prestation, 'Plaidoirie');
    assert.equal((await call('DELETE', `/rentabilite/prestations/${saved.body.id}`)).status, 204);
    board = (await call('GET', '/rentabilite')).body;
    assert.equal(board.sansVente.length, 0);
    const stranger = await t.adult();
    assert.ok([403, 404].includes((await call('GET', '/rentabilite', undefined, stranger)).status));
  });
});
