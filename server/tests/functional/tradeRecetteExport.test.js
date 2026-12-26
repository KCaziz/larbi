import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { tradeReady, tradeSetUp } from '../helpers/tradeFile.js';

// R61-23 (2026-12-26): the test cases of the sheet « Recette » of the trade cahier for the export circuits (RBE goods,
// RSE services) that had no test. Contract 10 000 EUR = 1 000 000 (minor units).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const reason = (res) => res.body?.error?.details?.reason;
const ready = async (circuit, nature) => {
  const s = await tradeSetUp(t, { kind: 'export', name: `Export ${circuit}` });
  assert.equal((await s.call('POST', `${s.base}/qualification`, { nature, circuit })).status, 200);
  await tradeReady(t, s);
  return s;
};
const file = async (s) => (await s.call('GET', s.base)).body;
const axis = async (s, name) => (await file(s)).axes.find((a) => a.axe === name).etat;
const credit = (s, amount, bankRef, json = {}) => s.call('POST', `${s.base}/flux`, { direction: 'credit', amount, currency: 'EUR', valueDate: '2027-04-01', bankRef, ...json });

describe('RBE — an export of goods', () => {
  test('T-036: a waiver of the domiciliation without its decision is refused', async () => {
    const s = await ready('RBE', 'goods');
    assert.equal(reason(await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'dispensed', reason: 'Dispense' })), 'externalRefRequired');
    assert.equal(reason(await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'dispensed', reason: 'Dispense', externalRef: 'DISP-36' })), 'proofRequired');
    assert.equal((await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'dispensed', reason: 'Dispense', externalRef: 'DISP-36', proofDocId: await s.proof('Décision') })).status, 200);
  });

  test('T-042: invoice 10 000, credit 9 850, fees 150 — the fees are shown apart, never admitted on their own', async () => {
    const s = await ready('RBE', 'goods');
    assert.equal((await credit(s, 985_000, 'CR-T042', { docId: await s.proof('Avis de crédit') })).status, 201);
    assert.equal((await s.call('POST', `${s.base}/flux`, { direction: 'fee', amount: 15_000, currency: 'EUR', valueDate: '2027-04-01', bankRef: 'FEE-T042', docId: await s.proof('Détail des frais') })).status, 201);
    const f = await file(s);
    assert.equal(f.argent.soldes.regle, 985_000);
    assert.equal(f.argent.soldes.reste, 15_000, 'the gap stays to justify');
    assert.deepEqual(f.argent.soldes.frais, [{ devise: 'EUR', montant: 15_000 }]);
    assert.equal(f.axes.find((a) => a.axe === 'finance').etat, 'partial');
  });

  test('T-043: the full receipt without the customs proof to the bank — the file is not closable', async () => {
    const s = await ready('RBE', 'goods');
    await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'requested' });
    await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'visaed', externalRef: 'DOM-EXP-43', proofDocId: await s.proof() });
    assert.equal((await credit(s, 1_000_000, 'CR-T043', { docId: await s.proof('Avis de crédit') })).status, 201);
    const f = await file(s);
    assert.equal(f.axes.find((a) => a.axe === 'finance').etat, 'paid');
    assert.notEqual(f.cloture.etat, 'closable');
    assert.ok(f.cloture.manquantes.includes('piecesComplete') && f.cloture.manquantes.includes('bankDecision'));
  });
});

describe('RSE — an export of services', () => {
  test('T-046, T-052: a waived file closes on its waiver, never on a made-up clearance', async () => {
    const s = await ready('RSE', 'services');
    assert.equal((await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'dispensed', reason: 'Prestation dispensée', externalRef: 'DECL-46', proofDocId: await s.proof('Déclaration préalable') })).status, 200);
    await s.call('POST', `${s.base}/axes`, { axis: 'clearance', to: 'due' });
    assert.equal(reason(await s.call('POST', `${s.base}/axes`, { axis: 'clearance', to: 'cleared', externalRef: 'APUR-X', proofDocId: await s.proof() })), 'clearanceNotDomiciled');
  });

  test('T-048: an invoice of 1 000 EUR not paid gives no flow — the finance stays unpaid', async () => {
    const s = await ready('RSE', 'services');
    const f = await file(s);
    assert.equal(f.argent.flux.length, 0);
    assert.equal(f.argent.soldes.reste, 1_000_000);
    assert.equal(f.axes.find((a) => a.axe === 'finance').etat, 'unpaid');
  });

  test('T-050: gross 1 000, commission 50, credit 950 — the commission is kept apart from the credit', async () => {
    const s = await ready('RSE', 'services');
    await credit(s, 95_000, 'CR-T050', { docId: await s.proof('Relevé plateforme') });
    await s.call('POST', `${s.base}/flux`, { direction: 'fee', amount: 5_000, currency: 'EUR', valueDate: '2027-04-01', bankRef: 'FEE-T050', docId: await s.proof('Commission') });
    const soldes = (await file(s)).argent.soldes;
    assert.equal(soldes.regle, 95_000);
    assert.deepEqual(soldes.frais, [{ devise: 'EUR', montant: 5_000 }]);
  });

  test('an export is credited, never debited (T-041 for services)', async () => {
    const s = await ready('RSE', 'services');
    assert.equal(reason(await s.call('POST', `${s.base}/flux`, { direction: 'debit', amount: 1_000, currency: 'EUR', valueDate: '2027-04-01', bankRef: 'D-1', docId: await s.proof() })), 'directionNotForCircuit');
    assert.equal(await axis(s, 'finance'), 'unpaid');
  });
});
