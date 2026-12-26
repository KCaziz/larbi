import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { tradeDomiciliate, tradeReady, tradeSetUp } from '../helpers/tradeFile.js';

// R61-23 (2026-12-26): the test cases of the sheet « Recette » of the trade cahier on the financial standing (RIS), the
// access (SOC), the amounts and the commitments of a file that had no test. Contract 10 000 EUR = 1 000 000.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const reason = (res) => res.body?.error?.details?.reason;
const qualified = async (circuit = 'TLI', kind = 'import', nature = 'goods') => {
  const s = await tradeSetUp(t, { kind, name: `Dossier ${circuit}` });
  assert.equal((await s.call('POST', `${s.base}/qualification`, { nature, circuit })).status, 200);
  return s;
};
const file = async (s) => (await s.call('GET', s.base)).body;
const at = (s) => (path, json = {}) => s.call('POST', `${s.base}/${path}`, json);
const check = (s, json) => s.call('POST', `${s.base}/capacite`, { checkedAt: '2027-01-05', netAssets: 25_000_000, capital: 10_000_000, ownFunds: 20_000_000, outstanding: [], requestDa: 1_000_000, ...json });

describe('RIS — the financial standing', () => {
  test('T-132: net assets of 9 M for a capital of 10 M — a deficit of 1 M sent to review', async () => {
    const s = await qualified();
    const c = (await check(s, { netAssets: 9_000_000, capital: 10_000_000 })).body.capacite;
    assert.deepEqual([c.constats.actifNetMoinsCapital, c.resultat], [-1_000_000, 'review']);
    const equal = (await check(s, { netAssets: 10_000_000, capital: 10_000_000 })).body.capacite;
    assert.deepEqual([equal.constats.actifNetMoinsCapital, equal.resultat], [0, 'within'], 'equality is admitted');
  });

  test('T-133: a new company without an opening balance is a review, never a made-up balance sheet', async () => {
    const s = await qualified();
    const c = (await check(s, { newCompany: true })).body.capacite;
    assert.deepEqual([c.nouvelle, c.resultat], [true, 'review']);
  });

  test('T-135: the same external commitment entered twice is refused', async () => {
    const s = await qualified();
    const line = { bank: 'BNA', amountDa: 5_000_000, at: '2027-01-05' };
    assert.equal(reason(await check(s, { outstanding: [line, { ...line, bank: ' bna ' }] })), 'outstandingDuplicate');
    const two = (await check(s, { outstanding: [line, { ...line, amountDa: 3_000_000 }] })).body.capacite;
    assert.equal(two.constats.encoursApres, 9_000_000, 'two distinct lines of one bank are kept');
  });

  test('T-136: the customs received, the credit still open — the commitment stays', async () => {
    const s = await qualified('CDI');
    await tradeReady(t, s);
    await tradeDomiciliate(t, s);
    const go = at(s);
    const lc = (await go('instruments', { mode: 'sight', bank: 'BEA Oran', amount: 1_000_000, currency: 'EUR', expiresAt: '2027-07-31' })).body.instrument;
    await go(`instruments/${lc.id}/demande`);
    await go(`instruments/${lc.id}/emission`, { externalRef: 'MT700-136', docId: await s.proof() });
    await go('axes', { axis: 'clearance', to: 'due' });
    await go('axes', { axis: 'clearance', to: 'cleared', externalRef: 'APUR-136', proofDocId: await s.proof('Avis d’apurement') });
    const f = await file(s);
    assert.equal(f.axes.find((a) => a.axe === 'clearance').etat, 'cleared');
    assert.ok(f.cloture.blocages.commitmentsFollowed.includes(`instrument:${lc.id}`), 'the credit is still followed');
  });
});

describe('SOC — the access, the amounts and the commitments', () => {
  test('T-127, T-269: a reader validates nothing; a member removed is refused at once, the journal kept', async () => {
    const s = await qualified();
    const reader = await s.colleague('reader');
    assert.equal((await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'requested' }, reader)).status, 403, 'T-127');
    const clerk = await s.colleague('collaborator');
    assert.equal((await s.call('POST', `${s.base}/incidents`, { kind: 'overpayment', description: 'Avant retrait' }, clerk)).status, 201);
    const members = (await s.call('GET', '/membres')).body.membres;
    const member = members.find((m) => m.userId === clerk.id);
    assert.ok([200, 204].includes((await s.call('DELETE', `/membres/${member.id}`, {})).status));
    assert.ok([403, 404].includes((await s.call('POST', `${s.base}/incidents`, { kind: 'overpayment', description: 'Après retrait' }, clerk)).status), 'T-269: refused at once');
    assert.equal((await file(s)).incidents.filter((i) => i.description === 'Avant retrait').length, 1, 'what was done stays');
  });

  test('T-261: shipped on 09/01 for a stamp of 10/01 — the normal circuit is blocked and an incident is opened', async () => {
    const s = await qualified();
    await tradeReady(t, s);
    const go = at(s);
    assert.equal(reason(await go('axes', { axis: 'realisation', to: 'shipped', externalRef: 'BL-0901', proofDocId: await s.proof('Connaissement') })), 'domiciliationRequired');
    const i = (await go('incidents', { kind: 'shipped_before_visa', description: 'Transport du 09/01, visa du 10/01' })).body.incident;
    assert.deepEqual([i.code, i.statut], ['INC-F002', 'open']);
    assert.equal((await file(s)).cloture.conditions.commitmentsFollowed, false);
  });

  test('T-262: 2 000 advance and 3 000 balance on an invoice of 10 000 — 5 000 still due, no clearance by itself', async () => {
    const s = await qualified();
    await tradeReady(t, s);
    await tradeDomiciliate(t, s);
    const debit = async (amount, bankRef) => s.call('POST', `${s.base}/flux`, { direction: 'debit', amount, currency: 'EUR', valueDate: '2027-04-01', bankRef, docId: await s.proof('Avis de débit') });
    await debit(200_000, 'FT-262-A');
    await debit(300_000, 'FT-262-B');
    const f = await file(s);
    assert.deepEqual([f.argent.soldes.regle, f.argent.soldes.reste], [500_000, 500_000]);
    assert.notEqual(f.axes.find((a) => a.axe === 'clearance').etat, 'cleared');
  });

  test('T-263: an invoice in another currency is a documentary reserve, decided apart from the payment', async () => {
    const s = await qualified('CDI');
    await tradeReady(t, s);
    await tradeDomiciliate(t, s);
    const go = at(s);
    const lc = (await go('instruments', { mode: 'sight', bank: 'BEA Oran', amount: 1_000_000, currency: 'EUR', expiresAt: '2027-07-31' })).body.instrument;
    await go(`instruments/${lc.id}/demande`);
    await go(`instruments/${lc.id}/emission`, { externalRef: 'MT700-263', docId: await s.proof() });
    const p = (await go(`instruments/${lc.id}/presentations`, { shippedAt: '2027-06-01', presentedAt: '2027-06-05', amount: 1_000_000, documents: ['DOC-F005'] })).body.instrument.presentations[0];
    const v = (await go(`presentations/${p.id}/decision`, { decision: 'discrepant', externalRef: 'MT734-263', docId: await s.proof(), reserves: ['Facture en USD'] })).body.instrument;
    await go(`reserves/${v.presentations[0].reserves[0].id}/decision`, { decision: 'lifted', externalRef: 'MT752-263', docId: await s.proof() });
    assert.equal((await file(s)).argent.soldes.regle, 0, 'lifting the reserve is not a payment');
  });

  test('T-272: a local act and its counter-guarantee of 50 000 each are one exposure, discharged separately', async () => {
    const s = await qualified('RBE', 'export');
    await tradeReady(t, s);
    const go = at(s);
    const local = (await go('garanties', { direction: 'issued', type: 'bid', beneficiary: 'Ministère X', bank: 'CPA', amount: 500_000, expiresAt: '2027-12-31', indirect: true })).body.garantie;
    const counter = (await go('garanties', { direction: 'received', type: 'counter', beneficiary: 'CPA', bank: 'Santander', amount: 500_000, expiresAt: '2028-01-31', counterOfId: local.id })).body.garantie;
    for (const g of [counter, local]) {
      await go(`garanties/${g.id}/demande`);
      await go(`garanties/${g.id}/actes`, { kind: 'issue', externalRef: `ACT-${g.id.slice(0, 5)}`, docId: await s.proof() });
    }
    const f = await file(s);
    assert.equal(f.engagements.garanties.length, 2, 'two files');
    const [c] = f.engagements.concordances;
    assert.equal(c.ecartMontant, 0, 'compared, never added: 5 000 EUR of exposure, not 10 000');
    assert.equal(reason(await go(`garanties/${local.id}/actes`, { kind: 'release', externalRef: 'ML-L', docId: await s.proof() })), 'counterNotReleased', 'discharged separately');
  });
});

describe('SOC and circuits — the qualification and the order of the steps', () => {
  test('T-120: an import of services takes no goods step, the domiciliation tax stays', async () => {
    const s = await qualified('TLS', 'import', 'services');
    const parts = new Set((await file(s)).taches.map((x) => x.code.split('-')[0]));
    assert.ok(parts.has('TDB') && parts.has('TLS'));
    assert.ok(!parts.has('TLI') && !parts.has('RIS'), 'no step of an import of goods');
  });

  test('T-276: once the file has started, its qualification no longer changes', async () => {
    const s = await qualified();
    await tradeReady(t, s);
    await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'requested' });
    assert.equal(reason(await s.call('POST', `${s.base}/qualification`, { nature: 'services', circuit: 'TLS' })), 'fileAlreadyStarted');
  });

  test('T-074: a collection of an import — no transport before the stamp', async () => {
    const s = await qualified('RDI');
    await tradeReady(t, s);
    assert.equal(reason(await s.call('POST', `${s.base}/axes`, { axis: 'realisation', to: 'shipped', externalRef: 'BL-1', proofDocId: await s.proof() })), 'domiciliationRequired');
  });

  test('T-083: a collection of an export without domiciliation or waiver is not cleared', async () => {
    const s = await qualified('RDE', 'export');
    await tradeReady(t, s);
    await s.call('POST', `${s.base}/axes`, { axis: 'clearance', to: 'due' });
    assert.equal(reason(await s.call('POST', `${s.base}/axes`, { axis: 'clearance', to: 'cleared', externalRef: 'APUR', proofDocId: await s.proof() })), 'clearanceNotDomiciled');
  });

  test('T-039: an export invoice without a receipt leaves the whole amount due', async () => {
    const s = await qualified('RBE', 'export');
    await tradeReady(t, s);
    const f = await file(s);
    assert.deepEqual([f.argent.soldes.regle, f.argent.soldes.reste], [0, 1_000_000]);
  });

  test('T-070: a reserve corrected, the documents are presented again', async () => {
    const s = await qualified('CDE', 'export');
    await tradeReady(t, s);
    await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'requested' });
    await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'visaed', externalRef: 'DOM-070', proofDocId: await s.proof() });
    const go = at(s);
    const lc = (await go('instruments', { mode: 'sight', bank: 'BEA Alger', amount: 1_000_000, currency: 'EUR', expiresAt: '2027-09-30', partialAllowed: true })).body.instrument;
    await go(`instruments/${lc.id}/demande`);
    await go(`instruments/${lc.id}/emission`, { externalRef: 'MT700-070', docId: await s.proof() });
    const first = (await go(`instruments/${lc.id}/presentations`, { shippedAt: '2027-06-01', presentedAt: '2027-06-05', amount: 1_000_000 })).body.instrument.presentations[0];
    await go(`presentations/${first.id}/decision`, { decision: 'refused', externalRef: 'MT734-R', docId: await s.proof() });
    const v = (await go(`instruments/${lc.id}/presentations`, { shippedAt: '2027-06-01', presentedAt: '2027-06-12', amount: 1_000_000 })).body.instrument;
    assert.equal(v.presentations.length, 2, 'presented again');
    const again = v.presentations.find((p) => p.id !== first.id);
    await go(`presentations/${again.id}/decision`, { decision: 'compliant', externalRef: 'HON-070', docId: await s.proof() });
    assert.equal((await file(s)).engagements.instruments[0].utilise, 1_000_000, 'only the compliant set draws');
  });
});
