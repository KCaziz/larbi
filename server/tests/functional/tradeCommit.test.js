import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { tradeDomiciliate, tradeReady, tradeSetUp } from '../helpers/tradeFile.js';

// plan.txt lot L2 (2026-12-24): the commitments of the international-trade file — CDI (T-053 to T-062: a draft is not a
// commitment, the confirmation apart, the active version, the reserves decided by the bank, the ceiling), the cover and
// its release (T-054, T-062), RDI D/A (T-078: accepted is not paid), the guarantees (T-091 to T-099: acts, calls, the
// exposure while a call is pending, the counter-guarantee compared, never added). Contract 10 000 EUR = 1 000 000.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const ready = async (circuit, kind = 'import') => {
  const s = await tradeSetUp(t, { kind });
  assert.equal((await s.call('POST', `${s.base}/qualification`, { nature: 'goods', circuit })).status, 200);
  await tradeReady(t, s);
  return s;
};
const reason = (res) => res.body?.error?.details?.reason;
const axis = async (s, key) => (await s.call('GET', s.base)).body.axes.find((a) => a.axe === key).etat;

describe('CDI — a documentary credit of an import', () => {
  test('T-053 to T-062 (T-150, T-151)', async () => {
    const s = await ready('CDI');
    const add = (json) => s.call('POST', `${s.base}/instruments`, { bank: 'BEA Oran', amount: 1_000_000, currency: 'EUR', ...json });
    assert.equal(reason(await add({ mode: 'dp' })), 'modeNotForType');
    const lc = (await add({ mode: 'sight', tolerancePct: 0.05, partialAllowed: true, expiresAt: '2027-07-31', presentationDays: 21 })).body.instrument;
    assert.equal(lc.plafond, 1_050_000, 'the ceiling with its tolerance');
    const at = (path, json = {}) => s.call('POST', `${s.base}/${path}`, json);
    assert.equal(reason(await at(`instruments/${lc.id}/demande`)), 'domiciliationRequired');
    await tradeDomiciliate(t, s);
    assert.equal((await at(`instruments/${lc.id}/demande`)).body.instrument.statut, 'requested');
    assert.equal(await axis(s, 'instrument'), 'requested', 'T-056: a request is not an issue');
    assert.ok([400, 422].includes((await at(`instruments/${lc.id}/emission`, { externalRef: 'LC-ALG-2027-0042' })).status), 'the issue needs its proof');
    assert.equal((await at(`instruments/${lc.id}/emission`, { externalRef: 'LC-ALG-2027-0042', docId: await s.proof('MT700') })).body.instrument.statut, 'issued');
    assert.equal(await axis(s, 'instrument'), 'issued');
    assert.equal((await at(`instruments/${lc.id}/confirmation`, { externalRef: 'CONF-77', docId: await s.proof('Confirmation') })).body.instrument.confirme, true);

    // T-058: the refused amendment stays in the history; only the accepted one becomes the active version.
    const amend = (changes) => at(`instruments/${lc.id}/avenants`, { changes, externalRef: 'MT707-1' });
    let v = (await amend({ amount: 1_200_000 })).body.instrument;
    assert.equal(reason(await amend({ amount: 1_300_000 })), 'amendmentPending');
    v = (await at(`avenants/${v.versions[0].id}/decision`, { decision: 'refused', externalRef: 'REF-BEN-1', docId: await s.proof() })).body.instrument;
    assert.deepEqual([v.version, v.montant], [1, 1_000_000]);
    v = (await amend({ expiresAt: '2027-08-31' })).body.instrument;
    v = (await at(`avenants/${v.versions[1].id}/decision`, { decision: 'accepted', externalRef: 'ACC-BEN-2', docId: await s.proof() })).body.instrument;
    assert.deepEqual([v.version, v.expiration], [3, '2027-08-31']);
    assert.equal(await axis(s, 'instrument'), 'amended');

    // T-059: the deadline is the earlier of shipment + 21 days and the expiry; T-060: reserves decided by the bank.
    let p = (await at(`instruments/${lc.id}/presentations`, { shippedAt: '2027-07-01', presentedAt: '2027-07-30', amount: 600_000, documents: ['DOC-F005', 'DOC-F006'] })).body.instrument.presentations[0];
    assert.deepEqual([p.limite, p.tardive, p.version], ['2027-07-22', true, 3]);
    assert.equal(reason(await at(`presentations/${p.id}/decision`, { decision: 'discrepant', externalRef: 'MT734-1', docId: await s.proof() })), 'reservesRequired');
    v = (await at(`presentations/${p.id}/decision`, { decision: 'discrepant', externalRef: 'MT734-1', docId: await s.proof(), reserves: ['Présentation tardive'] })).body.instrument;
    assert.equal(v.utilise, 0, 'a discrepant presentation is not drawn');
    const reserve = v.presentations[0].reserves[0];
    assert.ok([400, 422].includes((await at(`reserves/${reserve.id}/decision`, { decision: 'lifted' })).status), 'never lifted without the bank');
    v = (await at(`reserves/${reserve.id}/decision`, { decision: 'lifted', externalRef: 'LEVEE-1', docId: await s.proof() })).body.instrument;
    assert.deepEqual([v.utilise, v.disponible, v.statut], [600_000, 450_000, 'used']);
    assert.equal(await axis(s, 'instrument'), 'used');
    assert.equal(reason(await at(`instruments/${lc.id}/presentations`, { presentedAt: '2027-08-01', amount: 500_000 })), 'overDrawn');

    // T-054, T-062: a cover is neither a fee nor a payment; released on the extinction and the bank's confirmation.
    const cover = (await at('couvertures', { kind: 'cash_margin', instrumentId: lc.id, baseDa: 150_000_000, rate: 0.3, blockedAt: '2027-01-20', externalRef: 'DEP-1', docId: await s.proof() })).body.couverture;
    assert.equal(cover.montantDa, 45_000_000);
    assert.equal((await s.call('GET', s.base)).body.argent.soldes.regle, 0);
    assert.equal(reason(await at(`couvertures/${cover.id}/mainlevee`, { externalRef: 'ML-1', docId: await s.proof() })), 'commitmentNotExtinct');
    assert.equal((await at(`instruments/${lc.id}/cloture`, { to: 'settled', externalRef: 'PAY-1', docId: await s.proof() })).body.instrument.statut, 'settled');
    assert.equal(await axis(s, 'instrument'), 'settled');
    assert.equal(reason(await at(`couvertures/${cover.id}/mainlevee`, {})), 'externalRefRequired');
    assert.ok((await at(`couvertures/${cover.id}/mainlevee`, { externalRef: 'ML-1', docId: await s.proof() })).body.couverture.libereLe);
  });
});

describe('RDI — a D/A collection', () => {
  test('T-078: accepted is not paid', async () => {
    const s = await ready('RDI');
    await tradeDomiciliate(t, s);
    const at = (path, json = {}) => s.call('POST', `${s.base}/${path}`, json);
    assert.equal(reason(await at('instruments', { mode: 'sight', bank: 'BNA', amount: 1_000_000, currency: 'EUR' })), 'modeNotForType');
    const da = (await at('instruments', { mode: 'da', bank: 'BNA', amount: 1_000_000, currency: 'EUR', refusalInstructions: 'Protêt à défaut d’acceptation ; marchandises en magasin à nos frais' })).body.instrument;
    assert.equal(da.type, 'collection');
    await at(`instruments/${da.id}/demande`);
    await at(`instruments/${da.id}/emission`, { externalRef: 'REM-2027-9', docId: await s.proof('Avis de présentation') });
    assert.equal(reason(await at(`instruments/${da.id}/confirmation`, { externalRef: 'X', docId: await s.proof() })), 'confirmationNotForCollection');
    const bill = { amount: 1_000_000, currency: 'EUR', acceptedAt: '2027-03-01', dueAt: '2027-05-30', acceptanceRef: 'EFF-1', docId: await s.proof('Effet accepté') };
    assert.equal(reason(await at(`instruments/${da.id}/effets`, { ...bill, dueAt: '2027-02-01' })), 'dueBeforeAcceptance');
    const b = (await at(`instruments/${da.id}/effets`, bill)).body.instrument.effets[0];
    assert.deepEqual([b.statut, b.reste], ['accepted', 1_000_000]);
    assert.equal((await s.call('GET', s.base)).body.argent.soldes.regle, 0, 'an accepted bill is not a payment');
    assert.equal(reason(await at(`instruments/${da.id}/cloture`, { to: 'settled', externalRef: 'P', docId: await s.proof() })), 'billOpen');
    assert.equal((await at(`effets/${b.id}/sort`, { status: 'paid', externalRef: 'SORT-1', docId: await s.proof('Avis de sort') })).body.instrument.effets[0].statut, 'paid');
    assert.equal((await at(`instruments/${da.id}/cloture`, { to: 'settled', externalRef: 'P', docId: await s.proof() })).body.instrument.statut, 'settled');
    assert.equal(await axis(s, 'instrument'), 'settled');
  });
});

describe('GSE — a guarantee issued for an export', () => {
  test('T-091 to T-099', async () => {
    const s = await ready('RBE', 'export');
    const at = (path, json = {}) => s.call('POST', `${s.base}/${path}`, json);
    const g = (await at('garanties', { direction: 'issued', type: 'performance', beneficiary: 'Ministère X', bank: 'CPA', contractPct: 0.1, expiresAt: '2027-12-31', rules: 'URDG758' })).body.garantie;
    assert.equal(g.montant, 100_000, 'CAL: 10 % of the contract');
    await at(`garanties/${g.id}/demande`);
    assert.equal(reason(await at(`garanties/${g.id}/actes`, { kind: 'reduce', amountDelta: 10_000, externalRef: 'R', docId: await s.proof() })), 'transitionNotAllowed');
    assert.equal((await at(`garanties/${g.id}/actes`, { kind: 'issue', externalRef: 'MT760-55', docId: await s.proof('MT760'), at: '2027-01-10' })).body.garantie.statut, 'issued');
    assert.equal(await axis(s, 'guarantee'), 'issued');
    assert.equal((await at(`garanties/${g.id}/actes`, { kind: 'reduce', amountDelta: 30_000, externalRef: 'MT767-1', docId: await s.proof() })).body.garantie.encours, 70_000);
    const cover = (await at('couvertures', { kind: 'deposit', guaranteeId: g.id, amountDa: 1_000_000, blockedAt: '2027-01-10', externalRef: 'DEP-G', docId: await s.proof() })).body.couverture;

    // T-098: the exposure stays while the call is pending.
    let v = (await at(`garanties/${g.id}/appels`, { receivedAt: '2027-06-01', amount: 50_000, docId: await s.proof('Appel') })).body.garantie;
    assert.deepEqual([v.statut, v.encours, v.appelable, v.appelsEnCours], ['called', 70_000, 20_000, 50_000]);
    assert.equal(reason(await at(`garanties/${g.id}/actes`, { kind: 'release', externalRef: 'ML', docId: await s.proof() })), 'callPending');
    assert.equal(reason(await at(`couvertures/${cover.id}/mainlevee`, { externalRef: 'ML', docId: await s.proof() })), 'callPending');
    v = (await at(`appels/${v.appels[0].id}/decision`, { decision: 'paid', externalRef: 'PAY-G', docId: await s.proof() })).body.garantie;
    assert.deepEqual([v.statut, v.encours], ['issued', 20_000]);
    v = (await at(`garanties/${g.id}/appels`, { receivedAt: '2027-07-01', amount: 30_000, docId: await s.proof('Appel') })).body;
    assert.equal(v.garantie.excedentAppel, 10_000);
    assert.equal(reason(await at(`appels/${v.garantie.appels[1].id}/decision`, { decision: 'paid', externalRef: 'P2', docId: await s.proof() })), 'callExcess');
    assert.equal((await at(`appels/${v.garantie.appels[1].id}/decision`, { decision: 'rejected', externalRef: 'REJ', docId: await s.proof() })).body.garantie.statut, 'issued');
    assert.equal(reason(await at(`garanties/${g.id}/appels`, { receivedAt: '2028-02-01', amount: 1_000, docId: await s.proof() })), 'callTooLate');
    assert.equal(reason(await at(`garanties/${g.id}/actes`, { kind: 'extend', newExpiry: '2027-06-30', externalRef: 'E', docId: await s.proof() })), 'extensionNotLater');
    assert.equal((await at(`garanties/${g.id}/actes`, { kind: 'release', externalRef: 'ML-G', docId: await s.proof('Mainlevée') })).body.garantie.statut, 'released');
    assert.equal(await axis(s, 'guarantee'), 'released');
    assert.ok((await at(`couvertures/${cover.id}/mainlevee`, { externalRef: 'ML-D', docId: await s.proof() })).body.couverture.libereLe, 'T-099: released after the extinction');
  });

  test('T-095: a counter-guarantee is compared with the local one', async () => {
    const s = await ready('RBE', 'export');
    const at = (path, json = {}) => s.call('POST', `${s.base}/${path}`, json);
    const local = (await at('garanties', { direction: 'issued', type: 'performance', beneficiary: 'Client', bank: 'CPA', amount: 100_000, expiresAt: '2027-12-31' })).body.garantie;
    assert.equal(reason(await at('garanties', { direction: 'received', type: 'performance', beneficiary: 'CPA', bank: 'Santander', amount: 90_000, counterOfId: local.id })), 'counterType');
    await at('garanties', { direction: 'received', type: 'counter', beneficiary: 'CPA', bank: 'Santander', amount: 90_000, expiresAt: '2027-12-15', counterOfId: local.id });
    const [c] = (await s.call('GET', s.base)).body.engagements.concordances;
    assert.deepEqual([c.ecartMontant, c.margeJours, c.aExaminer], [10_000, -16, true]);
  });
});
