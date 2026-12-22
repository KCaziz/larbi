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

  test('R60-1 — occupancy rate (CAL-0161) and minimum break-even rate (CAL-0105) come from declared figures only', async () => {
    await sale([{ label: 'Consultation', quantity: 10, unitPrice: DA(3_000) }]);
    let board = (await call('GET', '/rentabilite')).body;
    assert.equal(board.horaire.tauxOccupation, null, 'no hours available declared: no occupancy');
    assert.equal(board.horaire.tarifMinimum, null);
    assert.equal(board.horaire.tarifMinimumRaison, 'noHours', 'no time entered for the service');
    await call('PUT', '/rentabilite/prestations', { label: 'Consultation', directCost: DA(500), minutesPerUnit: 30 });
    board = (await call('GET', '/rentabilite')).body;
    assert.equal(board.horaire.heuresFacturees, 5);
    assert.equal(board.horaire.tarifMinimumRaison, 'inputsMissing', 'fixed costs and target not declared: not computed, not zero');
    board = (await call('GET', `/rentabilite?availableHours=20&fixedCosts=${DA(4_000)}&targetContribution=${DA(6_000)}`)).body;
    assert.equal(board.horaire.tauxOccupation, 25);
    assert.equal(board.horaire.tarifMinimum, DA(3_000), '(5 000 + 4 000 + 6 000) / 5 h');
    assert.equal(board.horaire.tarifReel, DA(6_000));
    assert.equal(board.horaire.sousTarifMinimum, false);
    board = (await call('GET', `/rentabilite?fixedCosts=${DA(40_000)}&targetContribution=0`)).body;
    assert.equal(board.horaire.tarifMinimum, DA(9_000), '0 is a valid declared contribution');
    assert.equal(board.horaire.sousTarifMinimum, true);
    assert.equal(board.horaire.tauxOccupation, null);
    assert.equal((await call('GET', '/rentabilite?availableHours=-3')).status, 400);
  });
});

describe('MES-0044 — tarif minimum d’équilibre d’une prestation sur le devis', () => {
  test('(coût direct + frais indirects + contribution) ÷ unités ; sans valeur saisie ou sans coût direct : non calculé, jamais 0', async () => {
    await call('PUT', '/rentabilite/prestations', { label: 'Consultation', directCost: DA(500) });
    await call('PUT', '/rentabilite/prestations', { label: 'Audit' });
    const ask = (body) => call('POST', '/rentabilite/tarif-minimum', body);
    const ok = await ask({ prestations: [' consultation ', 'Audit', 'Inconnue'], fraisIndirects: DA(30_000), contributionCible: DA(20_000), unites: 100 });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    const [consult, audit, unknown] = ok.body.prestations;
    assert.equal(consult.tarifMinimum, Math.round((DA(500) + DA(30_000) + DA(20_000)) / 100));
    assert.deepEqual([audit.tarifMinimum, audit.raison], [null, 'costMissing']);
    assert.deepEqual([unknown.tarifMinimum, unknown.raison], [null, 'noProfile']);
    const missing = await ask({ prestations: ['Consultation'], fraisIndirects: DA(30_000) });
    assert.deepEqual([missing.body.prestations[0].tarifMinimum, missing.body.prestations[0].raison], [null, 'inputsMissing']);
    assert.equal((await ask({ prestations: [] })).status, 400);
  });
});
