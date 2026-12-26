import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { tradeReady, tradeSetUp } from '../helpers/tradeFile.js';

// R61-23 (2026-12-26): the test cases of the sheet « Recette » of the trade cahier for a guarantee received (GRE,
// T-100 to T-108) and the call of a guarantee (GAP, T-109 to T-117) that had no test. Contract 10 000 EUR = 1 000 000.
// T-104 (no local issue without its counter-guarantee), T-108 (two discharges for an indirect guarantee) and T-110
// (the place of presentation) are checked since R61-23 (migration 20270529183000_trade_guarantee_controls).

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
// A guarantee issued with its bank's act, ready to be called.
const issued = async (s, body) => {
  const go = at(s);
  const g = (await go('garanties', body)).body.garantie;
  await go(`garanties/${g.id}/demande`);
  return (await go(`garanties/${g.id}/actes`, { kind: 'issue', externalRef: `MT760-${g.id.slice(0, 5)}`, docId: await s.proof('MT760'), at: '2027-01-10' })).body.garantie;
};

describe('GRE — a guarantee received', () => {
  test('T-100, T-101: a guarantee is real only on its bank act, never on a notice alone', async () => {
    const s = await ready('RBE', 'export');
    const go = at(s);
    const g = (await go('garanties', { direction: 'received', type: 'advance', beneficiary: 'Exportateur', bank: 'BNP Paris', amount: 100_000, expiresAt: '2027-12-31' })).body.garantie;
    assert.equal(g.sens, 'received');
    await go(`garanties/${g.id}/demande`);
    // T-101: an act without its authenticated reference is refused.
    assert.equal((await go(`garanties/${g.id}/actes`, { kind: 'issue', docId: await s.proof('Avis') })).status, 400);
    const v = (await go(`garanties/${g.id}/actes`, { kind: 'issue', externalRef: 'MT760-AUTH', docId: await s.proof('MT760') })).body.garantie;
    assert.deepEqual([v.statut, v.reference], ['issued', 'MT760-AUTH']);
  });

  test('T-102, T-105, T-113: the local act and its counter-guarantee are compared, never added', async () => {
    const s = await ready('RBE', 'export');
    const go = at(s);
    const local = await issued(s, { direction: 'issued', type: 'performance', beneficiary: 'Client', bank: 'CPA', amount: 50_000, expiresAt: '2027-12-31' });
    await go('garanties', { direction: 'received', type: 'counter', beneficiary: 'CPA', bank: 'Santander', amount: 40_000, expiresAt: '2027-12-01', counterOfId: local.id });
    let [c] = (await file(s)).engagements.concordances;
    assert.deepEqual([c.ecartMontant, c.margeJours, c.aExaminer], [10_000, -30, true], 'T-102 and T-105: 10 000 short, 30 days too early');
    // T-113: extending the local act alone makes the gap of dates worse, and it stays to be examined.
    await go(`garanties/${local.id}/actes`, { kind: 'extend', newExpiry: '2028-03-31', externalRef: 'MT767-EXT', docId: await s.proof() });
    [c] = (await file(s)).engagements.concordances;
    assert.ok(c.margeJours < -30 && c.aExaminer, 'T-113');
    assert.equal((await file(s)).engagements.garanties.find((g) => g.id === local.id).montant, 50_000, 'never added to the counter');
  });

  test('T-103: an amendment is a new act, the text it changes is kept', async () => {
    const s = await ready('RBE', 'export');
    const go = at(s);
    const g = await issued(s, { direction: 'received', type: 'performance', beneficiary: 'Exportateur', bank: 'BNP Paris', amount: 100_000, expiresAt: '2027-12-31' });
    const v = (await go(`garanties/${g.id}/actes`, { kind: 'amend', externalRef: 'MT767-AM1', docId: await s.proof('Avenant') })).body.garantie;
    assert.deepEqual(v.actes.map((a) => a.nature).sort(), ['amend', 'issue']);
    assert.equal(v.actes.find((a) => a.nature === 'issue').reference, g.reference, 'the issued text is kept');
  });

  test('T-104, T-108: an indirect guarantee is issued after its counter-guarantee and released after it', async () => {
    const s = await ready('RBE', 'export');
    const go = at(s);
    const local = (await go('garanties', { direction: 'issued', type: 'performance', beneficiary: 'Client', bank: 'CPA', amount: 50_000, expiresAt: '2027-12-31', indirect: true })).body.garantie;
    assert.equal(local.indirecte, true);
    await go(`garanties/${local.id}/demande`);
    assert.equal(reason(await go(`garanties/${local.id}/actes`, { kind: 'issue', externalRef: 'LOC-1', docId: await s.proof() })), 'counterRequired', 'T-104: no counter-guarantee yet');
    const counter = (await go('garanties', { direction: 'received', type: 'counter', beneficiary: 'CPA', bank: 'Santander', amount: 50_000, expiresAt: '2028-01-15', counterOfId: local.id })).body.garantie;
    assert.equal(counter.indirecte, false, 'a counter-guarantee is never itself indirect');
    await go(`garanties/${counter.id}/demande`);
    assert.equal(reason(await go(`garanties/${local.id}/actes`, { kind: 'issue', externalRef: 'LOC-1', docId: await s.proof() })), 'counterRequired', 'T-104: requested is not issued');
    await go(`garanties/${counter.id}/actes`, { kind: 'issue', externalRef: 'MT760-CTR', docId: await s.proof('MT760') });
    assert.equal((await go(`garanties/${local.id}/actes`, { kind: 'issue', externalRef: 'LOC-1', docId: await s.proof() })).body.garantie.statut, 'issued');
    assert.equal(reason(await go(`garanties/${local.id}/actes`, { kind: 'release', externalRef: 'ML-LOC', docId: await s.proof() })), 'counterNotReleased', 'T-108: the local discharge alone');
    await go(`garanties/${counter.id}/actes`, { kind: 'release', externalRef: 'ML-CTR', docId: await s.proof('Décharge') });
    assert.equal((await go(`garanties/${local.id}/actes`, { kind: 'release', externalRef: 'ML-LOC', docId: await s.proof('Mainlevée') })).body.garantie.statut, 'released', 'T-108: two proofs');
  });
});

describe('GAP and GRE — the place of presentation, the call and its settlement', () => {
  test('T-110: the act prescribes a place; a call elsewhere is flagged and not paid', async () => {
    const s = await ready('RBE', 'export');
    const go = at(s);
    const g = await issued(s, { direction: 'issued', type: 'performance', beneficiary: 'Ministère X', bank: 'CPA', amount: 100_000, expiresAt: '2027-12-31', presentationPlace: 'CPA Alger Centre' });
    assert.equal(g.lieuPresentation, 'CPA Alger Centre');
    assert.equal(reason(await go(`garanties/${g.id}/appels`, { receivedAt: '2027-06-01', amount: 10_000, docId: await s.proof('Appel') })), 'placeRequired');
    let v = (await go(`garanties/${g.id}/appels`, { receivedAt: '2027-06-01', amount: 10_000, place: 'CPA Oran', docId: await s.proof('Appel') })).body.garantie;
    assert.deepEqual([v.appels[0].lieu, v.appels[0].horsLieu], ['CPA Oran', true]);
    assert.equal(reason(await go(`appels/${v.appels[0].id}/decision`, { decision: 'paid', externalRef: 'P', docId: await s.proof() })), 'callOffPlace');
    assert.equal((await go(`appels/${v.appels[0].id}/decision`, { decision: 'rejected', externalRef: 'REJ-LIEU', docId: await s.proof() })).status, 200);
    v = (await go(`garanties/${g.id}/appels`, { receivedAt: '2027-06-02', amount: 10_000, place: 'cpa alger  centre', docId: await s.proof('Appel') })).body.garantie;
    assert.equal(v.appels[1].horsLieu, false, 'the same place, written otherwise');
    assert.equal((await go(`appels/${v.appels[1].id}/decision`, { decision: 'paid', externalRef: 'PAY-LIEU', docId: await s.proof() })).status, 200);
  });

  test('T-106, T-107: a call states its document; a settlement is no receipt without its flow', async () => {
    const s = await ready('RBE', 'export');
    const go = at(s);
    const g = await issued(s, { direction: 'received', type: 'advance', beneficiary: 'Exportateur', bank: 'BNP Paris', amount: 100_000, expiresAt: '2027-12-31' });
    assert.equal((await go(`garanties/${g.id}/appels`, { receivedAt: '2027-06-01', amount: 20_000 })).status, 400, 'T-106');
    const v = (await go(`garanties/${g.id}/appels`, { receivedAt: '2027-06-01', amount: 20_000, docId: await s.proof('Appel') })).body.garantie;
    await go(`appels/${v.appels[0].id}/decision`, { decision: 'paid', externalRef: 'PAY-1', docId: await s.proof() });
    assert.equal((await file(s)).argent.soldes.regle, 0, 'T-107: the decision is not the payment of the contract');
  });
});

describe('GAP — the call of a guarantee', () => {
  test('T-109, T-116, T-266: a call on the last day is taken and freezes every release', async () => {
    const s = await ready('RBE', 'export');
    const go = at(s);
    const g = await issued(s, { direction: 'issued', type: 'performance', beneficiary: 'Ministère X', bank: 'CPA', amount: 100_000, expiresAt: '2027-12-31', claimDeadline: '2027-12-31' });
    const cover = (await go('couvertures', { kind: 'deposit', guaranteeId: g.id, amountDa: 1_000_000, blockedAt: '2027-01-10', externalRef: 'DEP-1', docId: await s.proof() })).body.couverture;
    const v = (await go(`garanties/${g.id}/appels`, { receivedAt: '2027-12-31', amount: 30_000, extendOrPay: true, docId: await s.proof('Appel') })).body.garantie;
    assert.deepEqual([v.statut, v.appels[0].prorogerOuPayer], ['called', true], 'T-109: an extend-or-pay is told apart');
    assert.equal(reason(await go(`garanties/${g.id}/actes`, { kind: 'release', externalRef: 'ML', docId: await s.proof() })), 'callPending', 'T-116');
    assert.equal(reason(await go(`couvertures/${cover.id}/mainlevee`, { externalRef: 'ML', docId: await s.proof() })), 'callPending', 'T-116');
    assert.equal(reason(await go(`garanties/${g.id}/appels`, { receivedAt: '2028-01-01', amount: 1_000, docId: await s.proof() })), 'callTooLate');
  });

  test('T-111, T-114: no more paid than may be called; one call is decided once', async () => {
    const s = await ready('RBE', 'export');
    const go = at(s);
    const g = await issued(s, { direction: 'issued', type: 'performance', beneficiary: 'Ministère X', bank: 'CPA', amount: 100_000, expiresAt: '2027-12-31' });
    await go(`garanties/${g.id}/actes`, { kind: 'reduce', amountDelta: 60_000, externalRef: 'MT767-R', docId: await s.proof() });
    const v = (await go(`garanties/${g.id}/appels`, { receivedAt: '2027-06-01', amount: 45_000, docId: await s.proof('Appel') })).body.garantie;
    assert.equal(v.encours, 40_000);
    assert.equal(reason(await go(`appels/${v.appels[0].id}/decision`, { decision: 'paid', externalRef: 'P', docId: await s.proof() })), 'callExcess', 'T-111: 45 000 asked, 40 000 available');
    assert.equal((await go(`appels/${v.appels[0].id}/decision`, { decision: 'rejected', externalRef: 'REJ-1', docId: await s.proof() })).status, 200);
    assert.equal(reason(await go(`appels/${v.appels[0].id}/decision`, { decision: 'rejected', externalRef: 'REJ-1', docId: await s.proof() })), 'callDecided', 'T-114');
  });

  test('T-112: a decision is the bank one, with its reference and its notice', async () => {
    const s = await ready('RBE', 'export');
    const go = at(s);
    const g = await issued(s, { direction: 'issued', type: 'performance', beneficiary: 'Ministère X', bank: 'CPA', amount: 100_000, expiresAt: '2027-12-31' });
    const v = (await go(`garanties/${g.id}/appels`, { receivedAt: '2027-06-01', amount: 10_000, docId: await s.proof('Appel') })).body.garantie;
    assert.equal((await go(`appels/${v.appels[0].id}/decision`, { decision: 'paid' })).status, 400);
    assert.equal((await file(s)).engagements.garanties[0].appels[0].decision, 'pending');
  });

  test('T-115, T-117: a paid call leaves an incident of its own; a cover still blocked keeps the file open', async () => {
    const s = await ready('RBE', 'export');
    const go = at(s);
    const g = await issued(s, { direction: 'issued', type: 'performance', beneficiary: 'Ministère X', bank: 'CPA', amount: 100_000, expiresAt: '2027-12-31' });
    const cover = (await go('couvertures', { kind: 'deposit', guaranteeId: g.id, amountDa: 1_000_000, blockedAt: '2027-01-10', externalRef: 'DEP-2', docId: await s.proof() })).body.couverture;
    const v = (await go(`garanties/${g.id}/appels`, { receivedAt: '2027-06-01', amount: 100_000, docId: await s.proof('Appel') })).body.garantie;
    await go(`appels/${v.appels[0].id}/decision`, { decision: 'paid', externalRef: 'PAY-G', docId: await s.proof() });
    assert.equal((await go('incidents', { kind: 'guarantee_called', description: 'Recours contre le donneur d’ordre' })).status, 201, 'T-115');
    const after = (await file(s)).engagements.garanties[0];
    assert.equal(after.encours, 0);
    const c = (await file(s)).cloture;
    assert.equal(c.conditions.commitmentsFollowed, false);
    assert.ok(c.blocages.commitmentsFollowed.includes(`cover:${cover.id}`), 'T-117: a nil balance, the cover still blocked');
  });
});
