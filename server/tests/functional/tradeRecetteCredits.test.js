import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { tradeDomiciliate, tradeReady, tradeSetUp } from '../helpers/tradeFile.js';

// R61-23 (2026-12-26): the test cases of the sheet « Recette » of the trade cahier for the documentary credit of an export
// (CDE) and the documentary collections (RDI import, RDE export) that had no test. Contract 10 000 EUR = 1 000 000.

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
const axis = async (s, name) => (await file(s)).axes.find((a) => a.axe === name).etat;
const stamp = async (s) => {
  await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'requested' });
  assert.equal((await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'visaed', externalRef: `DOM-${s.op.id.slice(0, 6)}`, proofDocId: await s.proof() })).status, 200);
};
const at = (s) => (path, json = {}) => s.call('POST', `${s.base}/${path}`, json);

describe('CDE — a documentary credit of an export', () => {
  test('T-064, T-065, T-067: no request before the domiciliation; a notification is no receipt; a confirmation only when given', async () => {
    const s = await ready('CDE', 'export');
    const go = at(s);
    const lc = (await go('instruments', { mode: 'sight', bank: 'BEA Alger', amount: 1_000_000, currency: 'EUR', expiresAt: '2027-07-31', presentationDays: 21 })).body.instrument;
    // T-064: on an export the instrument comes from the buyer's bank, so nothing refuses it here; what the missing
    // domiciliation stops is the clearance of the file, which follows a stamped domiciliation only.
    assert.equal(await axis(s, 'domiciliation'), 'none', 'T-064');
    await s.call('POST', `${s.base}/axes`, { axis: 'clearance', to: 'due' });
    assert.equal(reason(await s.call('POST', `${s.base}/axes`, { axis: 'clearance', to: 'cleared', externalRef: 'APUR-1', proofDocId: await s.proof() })), 'clearanceNotDomiciled', 'T-064');
    await stamp(s);
    await go(`instruments/${lc.id}/demande`);
    const notified = (await go(`instruments/${lc.id}/emission`, { externalRef: 'MT700-NOTIF-1', docId: await s.proof('Avis de notification') })).body.instrument;
    assert.equal(notified.statut, 'issued');
    assert.equal(notified.confirme, false, 'T-067: not confirmed while no bank has confirmed');
    const f = await file(s);
    assert.equal(f.argent.soldes.regle, 0, 'T-065: a notification is no receipt');
    assert.equal(f.axes.find((a) => a.axe === 'finance').etat, 'unpaid');
  });

  test('T-069, T-071: a late presentation is flagged; an acceptance at term without funds is no receipt', async () => {
    const s = await ready('CDE', 'export');
    await stamp(s);
    const go = at(s);
    const lc = (await go('instruments', { mode: 'acceptance', bank: 'BEA Alger', amount: 1_000_000, currency: 'EUR', expiresAt: '2027-09-30', presentationDays: 21 })).body.instrument;
    await go(`instruments/${lc.id}/demande`);
    await go(`instruments/${lc.id}/emission`, { externalRef: 'MT700-2', docId: await s.proof() });
    const p = (await go(`instruments/${lc.id}/presentations`, { shippedAt: '2027-07-01', presentedAt: '2027-07-25', amount: 1_000_000 })).body.instrument.presentations[0];
    assert.deepEqual([p.limite, p.tardive], ['2027-07-22', true], 'T-069: beyond 21 days after the shipment');
    await go(`presentations/${p.id}/decision`, { decision: 'compliant', externalRef: 'ACC-1', docId: await s.proof('Acceptation') });
    assert.equal((await file(s)).argent.soldes.regle, 0, 'T-071: only the credit received in Algeria counts');
  });

  test('T-072: the funds received with a cover still open — the file is not closable', async () => {
    const s = await ready('CDE', 'export');
    await stamp(s);
    const go = at(s);
    const lc = (await go('instruments', { mode: 'sight', bank: 'BEA Alger', amount: 1_000_000, currency: 'EUR', expiresAt: '2027-07-31' })).body.instrument;
    await go(`instruments/${lc.id}/demande`);
    await go(`instruments/${lc.id}/emission`, { externalRef: 'MT700-3', docId: await s.proof() });
    const cover = await go('couvertures', { kind: 'deposit', instrumentId: lc.id, amountDa: 10_000_000, blockedAt: '2027-01-20', externalRef: 'DEP-72', docId: await s.proof() });
    assert.equal(cover.status, 201, JSON.stringify(cover.body).slice(0, 200));
    await s.call('POST', `${s.base}/flux`, { direction: 'credit', amount: 1_000_000, currency: 'EUR', valueDate: '2027-04-01', bankRef: 'CR-T072', docId: await s.proof('Avis de crédit') });
    const c = (await file(s)).cloture;
    assert.equal(c.conditions.commitmentsFollowed, false);
    assert.ok(c.blocages.commitmentsFollowed.some((x) => x.startsWith('cover:')));
  });
});

describe('RDI — a documentary collection of an import', () => {
  test('T-073: a D/A without its due date is refused; T-076: a presentation is no payment', async () => {
    const s = await ready('RDI', 'import');
    await tradeDomiciliate(t, s);
    const go = at(s);
    const da = (await go('instruments', { mode: 'da', bank: 'BNA', amount: 1_000_000, currency: 'EUR', refusalInstructions: 'Protêt à défaut d’acceptation ; marchandises en magasin à nos frais' })).body.instrument;
    await go(`instruments/${da.id}/demande`);
    await go(`instruments/${da.id}/emission`, { externalRef: 'REM-73', docId: await s.proof('Avis de présentation') });
    assert.equal((await file(s)).argent.soldes.regle, 0, 'T-076');
    const noDue = await go(`instruments/${da.id}/effets`, { amount: 1_000_000, currency: 'EUR', acceptedAt: '2027-03-01', acceptanceRef: 'EFF-73', docId: await s.proof() });
    assert.equal(noDue.status, 400, 'T-073: a D/A states its due date');
  });

  test('T-079, T-080: a bill past due without a debit stays open; the drawee’s refusal opens an incident', async () => {
    const s = await ready('RDI', 'import');
    await tradeDomiciliate(t, s);
    const go = at(s);
    const da = (await go('instruments', { mode: 'da', bank: 'BNA', amount: 1_000_000, currency: 'EUR', refusalInstructions: 'Protêt à défaut d’acceptation ; marchandises en magasin à nos frais' })).body.instrument;
    await go(`instruments/${da.id}/demande`);
    await go(`instruments/${da.id}/emission`, { externalRef: 'REM-79', docId: await s.proof() });
    const bill = (await go(`instruments/${da.id}/effets`, { amount: 1_000_000, currency: 'EUR', acceptedAt: '2026-01-01', dueAt: '2026-03-01', acceptanceRef: 'EFF-79', docId: await s.proof() })).body.instrument.effets[0];
    assert.equal(bill.statut, 'accepted', 'T-079: past due, still to pay');
    assert.equal(reason(await go(`instruments/${da.id}/cloture`, { to: 'settled', externalRef: 'P', docId: await s.proof() })), 'billOpen');
    await go(`effets/${bill.id}/sort`, { status: 'unpaid', externalRef: 'SORT-80', docId: await s.proof('Avis de sort') });
    const f = await file(s);
    assert.ok(f.incidents.some((i) => i.nature === 'collection_unpaid'), 'T-080: the refusal opens its incident');
    assert.equal(f.argent.soldes.regle, 0, 'an advice of fate is no transfer');
  });
});

describe('RDE — a documentary collection of an export', () => {
  test('T-087: a D/A accepted is still to collect', async () => {
    const s = await ready('RDE', 'export');
    await stamp(s);
    const go = at(s);
    const da = (await go('instruments', { mode: 'da', bank: 'CPA', amount: 1_000_000, currency: 'EUR', refusalInstructions: 'Protêt à défaut d’acceptation', insuranceRef: 'CAGEX-2027-77' })).body.instrument;
    await go(`instruments/${da.id}/demande`);
    await go(`instruments/${da.id}/emission`, { externalRef: 'REM-87', docId: await s.proof() });
    const bill = (await go(`instruments/${da.id}/effets`, { amount: 1_000_000, currency: 'EUR', acceptedAt: '2027-03-01', dueAt: '2027-06-01', acceptanceRef: 'EFF-87', docId: await s.proof() })).body.instrument.effets[0];
    assert.deepEqual([bill.statut, bill.reste], ['accepted', 1_000_000]);
    const f = await file(s);
    assert.equal(f.argent.soldes.reste, 1_000_000);
    assert.equal(f.axes.find((a) => a.axe === 'finance').etat, 'unpaid');
  });

  test('T-089: a partial credit then the balance, counted once each', async () => {
    const s = await ready('RDE', 'export');
    const advice = async (amount, bankRef) => s.call('POST', `${s.base}/flux`, { direction: 'credit', amount, currency: 'EUR', valueDate: '2027-05-01', bankRef, docId: await s.proof('Avis de crédit') });
    assert.equal((await advice(400_000, 'CR-89-1')).status, 201);
    assert.equal(await axis(s, 'finance'), 'partial');
    assert.equal((await advice(400_000, 'CR-89-1')).body.doublon, true, 'the same advice is not counted twice');
    assert.equal((await advice(600_000, 'CR-89-2')).status, 201);
    const soldes = (await file(s)).argent.soldes;
    assert.deepEqual([soldes.regle, soldes.reste], [1_000_000, 0]);
    assert.equal(await axis(s, 'finance'), 'paid');
  });

  test('T-090: a D/P refused opens an incident and the file does not close', async () => {
    const s = await ready('RDE', 'export');
    await stamp(s);
    const go = at(s);
    const dp = (await go('instruments', { mode: 'dp', bank: 'CPA', amount: 1_000_000, currency: 'EUR', refusalInstructions: 'Retour des documents à défaut de paiement' })).body.instrument;
    await go(`instruments/${dp.id}/demande`);
    await go(`instruments/${dp.id}/emission`, { externalRef: 'REM-90', docId: await s.proof() });
    const incident = await go('incidents', { kind: 'collection_unpaid', description: 'Refus de payer du tiré, marchandises bloquées' });
    assert.ok(incident.status < 300, JSON.stringify(incident.body).slice(0, 200));
    const c = (await file(s)).cloture;
    assert.notEqual(c.etat, 'closable');
    assert.ok(c.blocages.commitmentsFollowed.some((x) => x.startsWith('incident:')));
  });
});
