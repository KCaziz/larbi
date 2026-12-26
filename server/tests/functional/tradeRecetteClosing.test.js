import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { tradeReady, tradeSetUp } from '../helpers/tradeFile.js';

// R61-23 (2026-12-26): the test cases of the sheet « Recette » of the trade cahier on the closing (APE), the money seen
// across the file (SOC) and the access between companies that had no test. Contract 10 000 EUR = 1 000 000.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const reason = (res) => res.body?.error?.details?.reason;
const ready = async (circuit, kind) => {
  const s = await tradeSetUp(t, { kind, name: `Dossier ${circuit}` });
  assert.equal((await s.call('POST', `${s.base}/qualification`, { nature: 'goods', circuit })).status, 200);
  await tradeReady(t, s);
  return s;
};
const file = async (s) => (await s.call('GET', s.base)).body;
const at = (s) => (path, json = {}) => s.call('POST', `${s.base}/${path}`, json);
const credit = (s, amount, bankRef, json = {}) => s.call('POST', `${s.base}/flux`, { direction: 'credit', amount, currency: 'EUR', valueDate: '2027-04-01', bankRef, ...json });
const stamp = async (s) => {
  await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'requested' });
  assert.equal((await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'visaed', externalRef: `DOM-${s.op.id.slice(0, 6)}`, proofDocId: await s.proof() })).status, 200);
};

describe('APE — the closing of a file', () => {
  test('T-143, T-131: paid in full, no clearance and a guarantee still open — only the money is settled, the file stays open', async () => {
    const s = await ready('RBE', 'export');
    await stamp(s);
    const go = at(s);
    assert.equal((await credit(s, 1_000_000, 'CR-T143', { docId: await s.proof('Avis de crédit') })).status, 201);
    const g = (await go('garanties', { direction: 'issued', type: 'performance', beneficiary: 'Client', bank: 'CPA', amount: 100_000, expiresAt: '2027-12-31' })).body.garantie;
    await go(`garanties/${g.id}/demande`);
    await go(`garanties/${g.id}/actes`, { kind: 'issue', externalRef: 'MT760-T143', docId: await s.proof() });
    const f = await file(s);
    assert.equal(f.axes.find((a) => a.axe === 'finance').etat, 'paid', 'T-131: the finance axis alone is settled');
    assert.equal(f.cloture.conditions.balanceJustified, true);
    assert.equal(f.cloture.conditions.bankDecision, false, 'T-143: no clearance yet');
    assert.ok(f.cloture.blocages.commitmentsFollowed.includes(`guarantee:${g.id}`), 'T-143: the guarantee is still open');
    assert.notEqual(f.axes.find((a) => a.axe === 'clearance').etat, 'cleared');
  });

  test('T-161, T-164: a gap without its justification and a payment without the bank advice keep the balance open', async () => {
    const s = await ready('RBE', 'export');
    await stamp(s);
    // T-164: a payment without the bank's advice is not taken.
    assert.ok([400, 422].includes((await credit(s, 1_000_000, 'CR-T164')).status), 'T-164');
    assert.equal((await file(s)).argent.soldes.regle, 0);
    // T-161: 15 000 short (150 EUR) and nothing to justify it.
    await credit(s, 985_000, 'CR-T161', { docId: await s.proof('Avis de crédit') });
    const f = await file(s);
    assert.equal(f.argent.soldes.reste, 15_000);
    assert.equal(f.cloture.conditions.balanceJustified, false);
    assert.ok(f.cloture.blocages.balanceJustified.includes('remaining'), 'T-161');
  });
});

describe('SOC — the money across the file and the access', () => {
  test('T-126, T-274: without a rate no amount in dinars is made up; the currency is kept as received', async () => {
    const s = await ready('RBE', 'export');
    await stamp(s);
    const noRate = (await credit(s, 400_000, 'CR-NORATE', { docId: await s.proof() })).body.flux;
    assert.deepEqual([noRate.devise ?? noRate.currency ?? 'EUR', noRate.equivalentDa], ['EUR', null]);
    const withRate = (await credit(s, 500_000, 'CR-RATE', { rate: 150, rateDate: '2027-04-01', rateSource: 'Cours banque', docId: await s.proof() })).body.flux;
    assert.equal(withRate.equivalentDa, 75_000_000, '5 000 EUR at 150');
  });

  test('T-268: a company reaches nothing of another company’s file', async () => {
    const s = await ready('RBE', 'export');
    const other = await tradeSetUp(t, { name: 'Entreprise B' });
    assert.equal((await other.call('GET', s.base)).status, 404);
    assert.equal((await other.call('POST', `${s.base}/flux`, { direction: 'credit', amount: 1, currency: 'EUR', valueDate: '2027-04-01', bankRef: 'X', docId: await other.proof() })).status, 404);
    assert.equal((await other.call('POST', `${s.base}/incidents`, { kind: 'overpayment', description: 'x' })).status, 404);
  });

  test('T-138: 2 000 advance and 8 000 balance of an import — nothing remains only after the second debit', async () => {
    const s = await ready('TLI', 'import');
    await stamp(s);
    const debit = (amount, bankRef, name) => s.call('POST', `${s.base}/flux`, { direction: 'debit', amount, currency: 'EUR', valueDate: '2027-04-01', bankRef, docId: name });
    assert.equal((await debit(200_000, 'FT-ADV', await s.proof('Avis de débit acompte'))).status, 201);
    assert.equal((await file(s)).argent.soldes.reste, 800_000);
    assert.equal((await debit(800_000, 'FT-BAL', await s.proof('Avis de débit solde'))).status, 201);
    const f = await file(s);
    assert.deepEqual([f.argent.soldes.regle, f.argent.soldes.reste], [1_000_000, 0]);
  });
});
