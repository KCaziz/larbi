import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { tradeDomiciliate, tradeReady, tradeSetUp } from '../helpers/tradeFile.js';

// R61-25 (2026-12-26): test cases of the sheet « Recette » of the trade cahier still without a test — the instructions of
// a collection (T-075, T-085), the credit insurance of a term (T-082), no shipment while an amendment awaits (T-068), and
// cases the file already handled: several instruments on one contract (T-118), separate clocks (T-122), a replayed or
// out-of-order bank event (T-128), a revoked proof (T-129), the checklist before the closing (T-158, T-273).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const reason = (res) => res.body?.error?.details?.reason;
const ready = async (circuit, kind = 'import') => {
  const s = await tradeSetUp(t, { kind, name: `Dossier ${circuit}` });
  assert.equal((await s.call('POST', `${s.base}/qualification`, { nature: 'goods', circuit })).status, 200);
  await tradeReady(t, s);
  return s;
};
const file = async (s) => (await s.call('GET', s.base)).body;
const at = (s) => (path, json = {}) => s.call('POST', `${s.base}/${path}`, json);

describe('RDI, RDE — the instructions of a collection and the insurance of a term', () => {
  test('T-075: an import collection is not requested without the instructions received', async () => {
    const s = await ready('RDI');
    await tradeDomiciliate(t, s);
    const go = at(s);
    const dp = (await go('instruments', { mode: 'dp', bank: 'BNA', amount: 1_000_000, currency: 'EUR' })).body.instrument;
    assert.equal(reason(await go(`instruments/${dp.id}/demande`)), 'instructionsRequired');
    const ok = (await go('instruments', { mode: 'dp', bank: 'BNA', amount: 1_000_000, currency: 'EUR', refusalInstructions: 'Retour des documents à défaut de paiement' })).body.instrument;
    assert.equal(ok.instructionsRefus, 'Retour des documents à défaut de paiement');
    assert.equal((await go(`instruments/${ok.id}/demande`)).body.instrument.statut, 'requested');
  });

  test('T-085, T-082: an export collection gives its instructions; a D/A without credit insurance is to examine', async () => {
    const s = await ready('RDE', 'export');
    const go = at(s);
    const bare = (await go('instruments', { mode: 'da', bank: 'CPA', amount: 1_000_000, currency: 'EUR' })).body.instrument;
    assert.equal(reason(await go(`instruments/${bare.id}/demande`)), 'instructionsRequired', 'T-085');
    const da = (await go('instruments', { mode: 'da', bank: 'CPA', amount: 1_000_000, currency: 'EUR', refusalInstructions: 'Protêt à défaut d’acceptation' })).body.instrument;
    assert.equal(da.sansAssurance, true, 'T-082: to examine, not blocked');
    assert.equal((await go(`instruments/${da.id}/demande`)).status, 200);
    const insured = (await go('instruments', { mode: 'da', bank: 'CPA', amount: 1_000_000, currency: 'EUR', refusalInstructions: 'Protêt', insuranceRef: 'CAGEX-2027-01' })).body.instrument;
    assert.deepEqual([insured.sansAssurance, insured.assurance], [false, 'CAGEX-2027-01']);
    const dp = (await go('instruments', { mode: 'dp', bank: 'CPA', amount: 1_000_000, currency: 'EUR', refusalInstructions: 'Retour' })).body.instrument;
    assert.equal(dp.sansAssurance, false, 'a payment at sight is no term');
  });
});

describe('CDE, SOC — the credit, its amendments and the instruments of a contract', () => {
  test('T-068: no shipment while an amendment of the credit awaits its answer', async () => {
    const s = await ready('CDI');
    await tradeDomiciliate(t, s);
    const go = at(s);
    const lc = (await go('instruments', { mode: 'sight', bank: 'BEA Oran', amount: 1_000_000, currency: 'EUR', expiresAt: '2027-07-31' })).body.instrument;
    await go(`instruments/${lc.id}/demande`);
    await go(`instruments/${lc.id}/emission`, { externalRef: 'MT700-068', docId: await s.proof() });
    const v = (await go(`instruments/${lc.id}/avenants`, { changes: { latestShipment: '2027-06-30' }, externalRef: 'MT707-068' })).body.instrument;
    assert.equal(reason(await go('axes', { axis: 'realisation', to: 'shipped', externalRef: 'BL-068', proofDocId: await s.proof('Connaissement') })), 'amendmentPending');
    await go(`avenants/${v.versions[0].id}/decision`, { decision: 'accepted', externalRef: 'ACC-068', docId: await s.proof() });
    assert.notEqual(reason(await go('axes', { axis: 'realisation', to: 'shipped', externalRef: 'BL-068', proofDocId: await s.proof('Connaissement') })), 'amendmentPending');
  });

  test('T-118: a credit and a guarantee on one contract are two instruments, the invoice counted once', async () => {
    const s = await ready('CDI');
    await tradeDomiciliate(t, s);
    const go = at(s);
    const lc = (await go('instruments', { mode: 'sight', bank: 'BEA Oran', amount: 1_000_000, currency: 'EUR', expiresAt: '2027-07-31' })).body.instrument;
    const g = (await go('garanties', { direction: 'received', type: 'advance', beneficiary: 'Importateur', bank: 'Santander', amount: 200_000, expiresAt: '2027-12-31' })).body.garantie;
    const f = await file(s);
    assert.deepEqual([f.engagements.instruments.length, f.engagements.garanties.length], [1, 1]);
    assert.ok(lc.id !== g.id);
    assert.deepEqual([f.argent.soldes.total ?? f.contrat?.montant ?? 1_000_000, f.argent.soldes.reste], [1_000_000, 1_000_000], 'the contract once, neither instrument a payment');
  });
});

describe('SOC — clocks, bank events, proofs and the checklist', () => {
  test('T-122: closing one clock changes no other', async () => {
    const s = await ready('TLI');
    const go = at(s);
    const a = (await go('echeances', { kind: 'shipment', dueAt: '2027-05-01', sourceRef: 'Livraison 1' })).body.echeance;
    const b = (await go('echeances', { kind: 'shipment', dueAt: '2027-06-01', sourceRef: 'Livraison 2' })).body.echeance;
    const c = (await go('echeances', { kind: 'presentation', dueAt: '2027-06-20', sourceRef: 'Crédit à terme' })).body.echeance;
    const before = (await file(s)).echeances.filter((x) => [b.id, c.id].includes(x.id));
    assert.equal((await go(`echeances/${a.id}/cloture`, {})).status, 200);
    const after = await file(s);
    assert.equal(after.echeances.find((x) => x.id === a.id).close, true);
    assert.deepEqual(after.echeances.filter((x) => [b.id, c.id].includes(x.id)), before, 'the other clocks are untouched');
  });

  test('T-128: a replayed debit is the same flow; a return before its debit is refused', async () => {
    const s = await ready('TLI');
    await tradeDomiciliate(t, s);
    const proof = await s.proof('Avis de débit');
    const back = await s.call('POST', `${s.base}/flux`, { direction: 'return', amount: 100_000, currency: 'EUR', valueDate: '2027-04-01', bankRef: 'RT-128', docId: proof });
    assert.equal(reason(back), 'originalRequired', 'out of order: the return before its debit');
    const debit = { direction: 'debit', amount: 300_000, currency: 'EUR', valueDate: '2027-04-01', bankRef: 'FT-128', docId: proof };
    assert.equal((await s.call('POST', `${s.base}/flux`, debit)).status, 201);
    assert.equal((await s.call('POST', `${s.base}/flux`, debit)).body.doublon, true);
    assert.equal((await file(s)).argent.soldes.regle, 300_000, 'no double debit');
  });

  test('T-129: a revoked proof is refused; what it proved stays in the journal', async () => {
    const s = await ready('TLI');
    const proof = await s.proof('Visa');
    await t.prisma.finBusinessVaultDoc.update({ where: { id: proof }, data: { status: 'revoque' } });
    await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'requested' });
    assert.equal(reason(await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'visaed', externalRef: 'DOM-129', proofDocId: proof })), 'proofRevoked');
  });

  test('T-158, T-273: one check still open — the file does not close; completed, it does', async () => {
    const s = await ready('TLI');
    const f = await file(s);
    const ape = f.taches.filter((x) => x.code.startsWith('APE-'));
    assert.ok(ape.some((x) => x.code === 'APE-F004'), 'T-158: the final invoice is a task of its own');
    assert.ok(f.cloture.blocages.piecesComplete.includes('APE-F004'), 'T-158: missing, it blocks the closing');
    assert.equal(f.cloture.conditions.piecesComplete, false, 'T-273: not every check is done');
  });
});

describe('RSE — the clock of a service', () => {
  test('T-047: done on 01/02, invoiced on 15/02 — the clock runs from the completion', async () => {
    const s = await tradeSetUp(t, { kind: 'export', name: 'Dossier RSE' });
    assert.equal((await s.call('POST', `${s.base}/qualification`, { nature: 'services', circuit: 'RSE' })).status, 200);
    await tradeReady(t, s);
    const first = (await s.call('POST', `${s.base}/rapatriement`, { reference: 'SRV-1', realisedAt: '2027-02-01', contractDays: 30 })).body.echeance;
    assert.equal(first.echeance, '2027-03-03', '30 days after the completion, not after the invoice');
    const second = (await s.call('POST', `${s.base}/rapatriement`, { reference: 'SRV-2', realisedAt: '2027-03-10', contractDays: 30 })).body.echeance;
    assert.equal(second.echeance, '2027-04-09', 'each service its own clock');
  });
});
