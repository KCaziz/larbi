import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { tradeDomiciliate, tradeReady, tradeSetUp } from '../helpers/tradeFile.js';

// plan.txt, mise en service (2026-12-24): the withholdings of an import of services — T-028 (no double tax), T-030
// (gross 10 000, withholding 1 500, net 8 500), T-034 (a withholding not justified settles nothing and keeps the file
// open), CAL-024, CAL-025 — and the accounting entries the file proposes (sheet « Comptabilité SCF »), CAL-022.
// Contract 10 000 EUR = 1 000 000 minor units; DA amounts in centimes.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const ready = async (nature, circuit) => {
  const s = await tradeSetUp(t);
  assert.equal((await s.call('POST', `${s.base}/qualification`, { nature, circuit })).status, 200);
  await tradeReady(t, s);
  return s;
};
const reason = (res) => res.body?.error?.details?.reason;

describe('TLS — withholding at source on an import of services', () => {
  test('T-028, T-030, T-034, CAL-024, CAL-025', async () => {
    const s = await ready('services', 'TLS');
    const note = await s.proof('Note fiscale validée');
    const wh = (json, user) => s.call('POST', `${s.base}/retenues`, { tax: 'income', currency: 'EUR', baseAmount: 1_000_000, amount: 150_000, noteRef: 'NF-2027-01', noteDocId: note, ...json }, user);
    assert.equal(reason(await wh({ currency: 'USD' })), 'currencyMismatch');
    assert.equal(reason(await wh({ amount: 1_100_000 })), 'withholdingAboveBase');
    const created = await wh({});
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));
    const w = created.body.retenue;
    assert.equal(w.statut, 'computed');
    assert.equal(reason(await wh({ amount: 100_000 })), 'doubleTax', 'T-028: the same tax is withheld once per invoice');

    // T-034: computed, not justified: it settles nothing and keeps the file from closing.
    let file = (await s.call('GET', s.base)).body;
    assert.equal(file.argent.retenuesOuvertes, true);
    assert.equal(file.argent.soldes.reste, 1_000_000);
    assert.equal(file.argent.soldes.retenuesAJustifier, 150_000);
    assert.ok(file.cloture.blocages.balanceJustified.includes('withholding'));

    // Justified by its receipt, by another person than its author.
    const receipt = { paidDa: 22_500_000, paidAt: '2027-03-01', receiptRef: 'G50-2027-12', receiptDocId: await s.proof('Quittance G50') };
    assert.equal(reason(await s.call('POST', `${s.base}/retenues/${w.id}/justification`, receipt)), 'fourEyes');
    const manager = await s.colleague('finance_manager');
    const justified = await s.call('POST', `${s.base}/retenues/${w.id}/justification`, receipt, manager);
    assert.equal(justified.body.retenue.statut, 'justified', JSON.stringify(justified.body).slice(0, 300));
    assert.equal(reason(await s.call('DELETE', `${s.base}/retenues/${w.id}`)), 'withholdingJustified');
    file = (await s.call('GET', s.base)).body;
    assert.equal(file.argent.soldes.reste, 850_000, 'CAL-024: 10 000 − 1 500 = 8 500 left to transfer');
    assert.ok(!file.cloture.blocages.balanceJustified.includes('withholding'));

    // TLS-F007 (T-032): the order is checked against the net transferable; CAL-025 after a debit of 6 000.
    await tradeDomiciliate(t, s);
    const account = file.contrepartie.comptes.find((a) => a.statut === 'verified');
    assert.equal(reason(await s.call('POST', `${s.base}/ordres`, { accountId: account.id, amount: 900_000, currency: 'EUR', purpose: 'Prestation', fees: 'SHA' })), 'overTransferable');
    const debit = await s.call('POST', `${s.base}/flux`, { direction: 'debit', amount: 600_000, currency: 'EUR', valueDate: '2027-03-05', bankRef: 'FT27064SRV01', docId: await s.proof('Avis de débit') });
    assert.equal(debit.status, 201);
    assert.equal(debit.body.soldes.reste, 250_000, 'CAL-025: 10 000 − 1 500 − 6 000 = 2 500');
  });

  test('a withholding belongs to an import of services', async () => {
    const s = await ready('goods', 'TLI');
    const res = await s.call('POST', `${s.base}/retenues`, { tax: 'income', currency: 'EUR', baseAmount: 1_000_000, amount: 150_000, noteRef: 'NF-1', noteDocId: await s.proof('Note') });
    assert.equal(reason(res), 'withholdingNotService');
    assert.equal((await s.call('GET', s.base)).body.argent.retenuesOuvertes, false);
  });
});

describe('SCF — the entries the file proposes', () => {
  test('payment at the booked rate with its exchange loss (CAL-022), bank fee, tax, deposit; once only', async () => {
    const s = await ready('goods', 'TLI');
    await tradeDomiciliate(t, s);
    const invoice = await t.prisma.finBusinessDocument.create({
      data: {
        businessId: s.businessId, operationId: s.op.id, kind: 'purchase', docType: 'invoice', state: 'issued', number: 'FA-VAL-01', label: 'Machines Valence', issuedAt: new Date('2027-02-01'),
        amountExcl: 150_000_000, currency: 'DZD', foreignCurrency: 'EUR', foreignAmountExcl: 1_000_000, foreignTaxAmount: 0, bookingRate: 150, rateDate: new Date('2027-02-01'), source: 'manual', status: 'active',
      },
    });
    const flow = await s.call('POST', `${s.base}/flux`, { direction: 'debit', amount: 1_000_000, currency: 'EUR', valueDate: '2027-03-10', bankRef: 'FT27069PAY01', rate: 155, rateDate: '2027-03-10', rateSource: 'Avis de la banque', docId: await s.proof('Avis de débit') });
    assert.equal(flow.status, 201, JSON.stringify(flow.body).slice(0, 300));
    const flowId = (await s.call('GET', s.base)).body.argent.flux[0].id;
    const allocated = await s.call('POST', `${s.base}/flux/${flowId}/allocations`, { documentId: invoice.id, amount: 1_000_000, idempotencyKey: 'alloc-1' });
    assert.ok(allocated.status < 300, JSON.stringify(allocated.body).slice(0, 300));
    assert.equal((await s.call('POST', `${s.base}/flux`, { direction: 'fee', amount: 450_000, currency: 'DZD', valueDate: '2027-03-10', bankRef: 'COM27069', docId: await s.proof('Avis de commission') })).status, 201);
    await t.prisma.finTradeSecurity.create({ data: { operationId: s.op.id, kind: 'deposit', amountDa: 450_000_000, externalRef: 'DEP-27-01', docId: await s.proof('Avis de blocage'), blockedAt: new Date('2027-02-15'), createdById: s.owner.id } });

    const proposed = await t.request('POST', '/fin/entreprise/compta/propositions', { user: s.owner, headers: { 'X-Organisation': s.businessId }, json: {} });
    assert.ok(proposed.status < 300, JSON.stringify(proposed.body).slice(0, 300));
    const entries = await t.prisma.finLedgerEntry.findMany({ where: { businessId: s.businessId, sourceKey: { startsWith: 'trade:' } }, include: { lines: true } });
    const byKey = (prefix) => entries.find((e) => e.sourceKey.startsWith(prefix));
    const amounts = (e) => Object.fromEntries(e.lines.map((l) => [l.account, l.debit || -l.credit]));
    assert.ok(entries.every((e) => e.status === 'draft'), 'every proposal is a draft to validate');
    assert.deepEqual(amounts(byKey('trade:alloc:')), { 401: 150_000_000, 512: -155_000_000, 666: 5_000_000 }, 'CAL-022: 10 000 EUR booked at 150, paid at 155, a loss of 50 000 DA');
    assert.deepEqual(amounts(byKey('trade:fee:')), { 627: 450_000, 512: -450_000 });
    const tax = byKey('trade:tax:');
    assert.equal(amounts(tax)[380], -amounts(tax)[512], 'the domiciliation tax goes into the cost of goods');
    assert.deepEqual(amounts(byKey('trade:cover:')), { 275: 450_000_000, 512: -450_000_000 }, 'a deposit is neither a fee nor a payment');

    const again = await t.request('POST', '/fin/entreprise/compta/propositions', { user: s.owner, headers: { 'X-Organisation': s.businessId }, json: {} });
    assert.ok(again.status < 300);
    assert.equal(await t.prisma.finLedgerEntry.count({ where: { businessId: s.businessId, sourceKey: { startsWith: 'trade:' } } }), entries.length, 'one event, one entry');
  });
});
