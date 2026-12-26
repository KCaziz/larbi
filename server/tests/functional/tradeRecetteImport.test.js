import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { tradeDomiciliate, tradeReady, tradeSetUp } from '../helpers/tradeFile.js';

// R61-23 (2026-12-26): the test cases of the sheet « Recette » of the trade cahier that had no test — the domiciliation tax
// (TDB) and the import circuits (TLI, TLS). Each test names the case it proves. Amounts in minor units (1 DA = 100).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const reason = (res) => res.body?.error?.details?.reason;
const axis = async (s, name) => (await s.call('GET', s.base)).body.axes.find((a) => a.axe === name).etat;
const qualified = async (circuit = 'TLI', nature = 'goods', options = {}) => {
  const s = await tradeSetUp(t, options);
  assert.equal((await s.call('POST', `${s.base}/qualification`, { nature, circuit })).status, 200);
  return s;
};
const contract = async (s, amount, currency = 'EUR') => {
  const c = (await s.call('POST', `${s.base}/contrats`, { reference: `PF-${amount}`, amount, currency })).body.contrat;
  assert.equal((await s.call('POST', `${s.base}/contrats/${c.id}/validation`, {})).status, 200);
  return c;
};
const verifiedAccount = async (s) => (await s.call('GET', s.base)).body.contrepartie.comptes.find((a) => a.statut === 'verified');

describe('TDB — the domiciliation tax', () => {
  test('T-011: a contract of 2 000 000 DA for services, rate 4 % — 80 000 DA, at the rate of 1 for dinars', async () => {
    const s = await qualified('TLS', 'services');
    await contract(s, 200_000_000, 'DZD');
    assert.equal(reason(await s.call('POST', `${s.base}/taxe`, { category: 'services', fiscalRate: 150, fiscalRateDate: '2027-01-02', fiscalRateSource: 'DGI' })), 'rateNotOne');
    const tax = (await s.call('POST', `${s.base}/taxe`, { category: 'services', fiscalRate: 1, fiscalRateDate: '2027-01-02', fiscalRateSource: 'Contrat en dinars' })).body.taxe;
    assert.equal(tax.baseDa, 200_000_000);
    assert.equal(tax.taux, 0.04);
    assert.equal(tax.taxeDa, 8_000_000);
    assert.equal(tax.simulation, true, 'not final while the rule is not confirmed');
  });

  test('T-013: an estimate without a receipt is not a payment — the receipt and its proof are required', async () => {
    const s = await qualified();
    await contract(s, 1_000_000);
    await s.call('POST', `${s.base}/taxe`, { category: 'resale', fiscalRate: 150, fiscalRateDate: '2027-01-02', fiscalRateSource: 'DGI' });
    await s.call('POST', `${s.base}/taxe/declaration`, { c25Ref: 'C25-13' });
    assert.equal((await s.call('POST', `${s.base}/taxe/paiement`, { paidDa: 8_000_000 })).status, 400, 'no receipt, no payment');
    assert.equal(await axis(s, 'tax'), 'declared', 'due is not paid');
  });

  test('T-014: a receipt of 70 000 DA against 80 000 DA due is a gap, and the bank cannot stamp the domiciliation', async () => {
    // 100 000 EUR × 160 = 16 000 000 DA, × 0,5 % = 80 000 DA due.
    const s2 = await qualified();
    await contract(s2, 10_000_000);
    await s2.call('POST', `${s2.base}/taxe`, { category: 'resale', fiscalRate: 160, fiscalRateDate: '2027-01-02', fiscalRateSource: 'DGI' });
    await s2.call('POST', `${s2.base}/taxe/declaration`, { c25Ref: 'C25-14' });
    const short = (await s2.call('POST', `${s2.base}/taxe/paiement`, { paidDa: 7_000_000, receiptRef: 'Q-14', receiptDocId: await s2.proof('Quittance') })).body.taxe;
    assert.equal(short.taxeDa, 8_000_000);
    assert.equal(short.ecartDa, 1_000_000);
    assert.equal(await axis(s2, 'tax'), 'gap');
    const blocked = await s2.call('POST', `${s2.base}/axes`, { axis: 'domiciliation', to: 'requested' });
    assert.equal(reason(blocked), 'prerequisitesMissing');
    assert.ok(blocked.body.error.details.missing.includes('tax'));
  });

  test('T-016: a contract reduced after payment shows the difference — never a refund made automatically', async () => {
    const s = await qualified();
    await tradeReady(t, s, { amount: 10_000_000, fiscalRate: 160 });
    assert.equal((await s.call('GET', s.base)).body.taxe.ecartDa, 0);
    await contract(s, 5_000_000); // the amendment: 50 000 EUR
    const file = (await s.call('GET', s.base)).body;
    assert.equal(file.taxe.taxeDa, 4_000_000);
    assert.equal(file.taxe.ecartDa, -4_000_000, 'the overpayment is shown, for the tax office to decide');
    assert.equal(file.axes.find((a) => a.axe === 'tax').etat, 'gap');
    assert.equal(file.argent?.flux?.length ?? 0, 0, 'no refund is booked');
  });

  test('T-027: an exemption without its reason is refused', async () => {
    const s = await qualified('TLS', 'services');
    await contract(s, 1_000_000);
    assert.equal(reason(await s.call('POST', `${s.base}/taxe`, { category: 'exempt', fiscalRate: 150, fiscalRateDate: '2027-01-02', fiscalRateSource: 'DGI', exemptionRef: 'EX-1', exemptionDocId: await s.proof() })), 'reasonRequired');
  });
});

describe('TLI — an import of goods', () => {
  test('T-008: a domiciliation only requested is not a stamp — no order and no shipment', async () => {
    const s = await qualified();
    await tradeReady(t, s);
    assert.equal((await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'requested' })).status, 200);
    const account = await verifiedAccount(s);
    assert.equal(reason(await s.call('POST', `${s.base}/ordres`, { accountId: account.id, amount: 100_000, currency: 'EUR', purpose: 'Acompte', fees: 'SHA' })), 'domiciliationRequired');
    assert.equal(reason(await s.call('POST', `${s.base}/axes`, { axis: 'realisation', to: 'shipped' })), 'domiciliationRequired');
  });

  test('T-009: the same domiciliation number twice with the same bank is refused; a waiver states its reason', async () => {
    const s = await qualified();
    await tradeReady(t, s);
    await tradeDomiciliate(t, s); // DOM-16001-2027-0042
    const op2 = (await s.call('POST', '/operations', { kind: 'import', label: 'Pièces Valence', country: 'ES', currency: 'EUR', incoterm: 'FOB', namedPlace: 'Port de Valence', counterpartyId: s.contactId, plannedAt: new Date(Date.now() + 20 * 86_400_000).toISOString() })).body.operation;
    const base2 = `/operations/${op2.id}/dossier`;
    assert.equal((await s.call('POST', `${base2}/qualification`, { nature: 'goods', circuit: 'TLI' })).status, 200);
    await t.prisma.finTradeAxisState.updateMany({ where: { operationId: op2.id, axis: 'domiciliation' }, data: { state: 'requested' } });
    const twice = await s.call('POST', `${base2}/axes`, { axis: 'domiciliation', to: 'visaed', externalRef: 'DOM-16001-2027-0042', proofDocId: await s.proof() });
    assert.equal(twice.status, 409);
    assert.equal(reason(twice), 'domiciliationRefTaken');
    assert.equal((await s.call('POST', `${base2}/axes`, { axis: 'domiciliation', to: 'visaed', externalRef: 'DOM-16001-2027-0043', proofDocId: await s.proof() })).status, 200);

    const s3 = await qualified('TLI', 'goods', { name: 'Import Béjaïa' });
    await tradeReady(t, s3);
    assert.equal(reason(await s3.call('POST', `${s3.base}/axes`, { axis: 'domiciliation', to: 'dispensed', externalRef: 'DISP-1', proofDocId: await s3.proof() })), 'reasonRequired');
    assert.equal((await s3.call('POST', `${s3.base}/axes`, { axis: 'domiciliation', to: 'dispensed', reason: 'Dispense prévue par la réglementation', externalRef: 'DISP-1', proofDocId: await s3.proof('Décision de dispense') })).status, 200);
  });

  test('T-017: no transfer while the tax due is not paid', async () => {
    const s = await qualified();
    await contract(s, 1_000_000);
    await s.call('POST', `${s.base}/taxe`, { category: 'resale', fiscalRate: 150, fiscalRateDate: '2027-01-02', fiscalRateSource: 'DGI' });
    const blocked = await s.call('POST', `${s.base}/axes`, { axis: 'domiciliation', to: 'requested' });
    assert.ok(blocked.body.error.details.missing.includes('tax'));
    const account = { id: '00000000-0000-4000-8000-000000000000' };
    assert.equal(reason(await s.call('POST', `${s.base}/ordres`, { accountId: account.id, amount: 100_000, currency: 'EUR', purpose: 'Paiement', fees: 'SHA' })), 'domiciliationRequired');
  });

  test('T-025: a balance at zero without the bank’s clearance stays under control — the file is not closable', async () => {
    const s = await qualified();
    await tradeReady(t, s);
    await tradeDomiciliate(t, s);
    await s.call('POST', `${s.base}/flux`, { direction: 'debit', amount: 1_000_000, currency: 'EUR', valueDate: '2027-02-01', bankRef: 'FT-T025', docId: await s.proof('Avis de débit') });
    const file = (await s.call('GET', s.base)).body;
    assert.equal(file.argent.soldes.reste, 0);
    assert.notEqual(file.cloture.etat, 'closable');
    assert.ok(file.cloture.manquantes.includes('bankDecision'), 'balance 0 is not cleared');
  });
});

describe('TLS — an import of services', () => {
  test('T-033: the same debit advice imported again after its allocation is not a second debit', async () => {
    const s = await qualified('TLS', 'services');
    await tradeReady(t, s);
    await tradeDomiciliate(t, s);
    const advice = { direction: 'debit', amount: 600_000, currency: 'EUR', valueDate: '2027-03-05', bankRef: 'FT-T033', docId: await s.proof('Avis de débit') };
    const first = await s.call('POST', `${s.base}/flux`, advice);
    assert.equal(first.status, 201, JSON.stringify(first.body).slice(0, 200));
    const again = await s.call('POST', `${s.base}/flux`, advice);
    assert.equal(again.status, 200);
    assert.equal(again.body.doublon, true);
    const other = await s.call('POST', `${s.base}/flux`, { ...advice, amount: 700_000 });
    assert.equal(reason(other), 'bankRefConflict', 'the same reference with other figures is a conflict');
    assert.equal((await s.call('GET', s.base)).body.argent.soldes.reste, 400_000);
  });
});
