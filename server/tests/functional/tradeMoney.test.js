import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { tradeDomiciliate, tradeReady, tradeSetUp } from '../helpers/tradeFile.js';
import { PACS008 } from '../unit/tradeMessages.test.js';

// plan.txt lot L2 (2026-12-24): orders and flows of the international-trade file — T-020 (an order is not a debit),
// T-021, T-022 (the same advice replayed is not a second flow), T-023 (a return tied to its debit), CAL-016 to CAL-019,
// T-041 (only a credit counts on an export), the allocations, the bank messages (D6). Contract 10 000 EUR = 1 000 000.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const ready = async (kind = 'import') => {
  const s = await tradeSetUp(t, { kind });
  const circuit = kind === 'export' ? 'RBE' : 'TLI';
  assert.equal((await s.call('POST', `${s.base}/qualification`, { nature: 'goods', circuit })).status, 200);
  await tradeReady(t, s);
  return s;
};
const reason = (res) => res.body?.error?.details?.reason;

describe('TLI — orders and confirmed flows of an import', () => {
  test('T-020 to T-023, CAL-016 to CAL-019', async () => {
    const s = await ready();
    const account = (await s.call('GET', s.base)).body.contrepartie.comptes.find((a) => a.statut === 'verified');
    const order = (json) => s.call('POST', `${s.base}/ordres`, { accountId: account.id, currency: 'EUR', purpose: 'Acompte machines', fees: 'SHA', ...json });
    assert.equal(reason(await order({ amount: 200_000 })), 'domiciliationRequired');
    await tradeDomiciliate(t, s);
    assert.equal(reason(await order({ amount: 200_000, currency: 'USD' })), 'currencyMismatch');
    assert.equal(reason(await order({ amount: 1_100_000 })), 'overTransferable');
    const o = (await order({ amount: 200_000 })).body.ordre;
    assert.equal(o.statut, 'draft');
    assert.equal(reason(await order({ amount: 900_000 })), 'overTransferable', 'an open order counts against what remains');
    // Signed by another person than its author, a manager.
    assert.equal(reason(await s.call('POST', `${s.base}/ordres/${o.id}/signature`, { docId: await s.proof('Ordre signé') })), 'fourEyes');
    const manager = await s.colleague('finance_manager');
    assert.equal((await s.call('POST', `${s.base}/ordres/${o.id}/signature`, { docId: await s.proof('Ordre signé') }, manager)).body.ordre.statut, 'signed');
    assert.equal((await s.call('POST', `${s.base}/ordres/${o.id}/envoi`, {})).body.ordre.statut, 'sent');
    let file = (await s.call('GET', s.base)).body;
    assert.equal(file.argent.soldes.regle, 0, 'T-020: an order handed to the bank is not a debit');
    assert.equal(file.axes.find((a) => a.axe === 'finance').etat, 'unpaid');

    // T-022: the debit advice; replayed, the same flow.
    const debit = { direction: 'debit', amount: 200_000, currency: 'EUR', valueDate: '2027-02-01', bankRef: 'FT27032ABC01', orderId: o.id };
    assert.ok([400, 422].includes((await s.call('POST', `${s.base}/flux`, debit)).status), 'the advice is required');
    const proof = await s.proof('Avis de débit');
    const first = await s.call('POST', `${s.base}/flux`, { ...debit, docId: proof });
    assert.equal(first.status, 201);
    assert.equal(first.body.soldes.reste, 800_000);
    const replay = await s.call('POST', `${s.base}/flux`, { ...debit, docId: proof });
    assert.equal(replay.status, 200);
    assert.equal(replay.body.doublon, true);
    assert.equal(reason(await s.call('POST', `${s.base}/flux`, { ...debit, amount: 250_000, docId: proof })), 'bankRefConflict', 'T-270: same key, another amount');
    assert.equal(reason(await s.call('POST', `${s.base}/ordres/${o.id}/annulation`, { reason: 'erreur' })), 'orderExecuted');
    assert.equal(reason(await s.call('POST', `${s.base}/flux`, { direction: 'credit', amount: 1, currency: 'EUR', valueDate: '2027-02-01', bankRef: 'X1', docId: proof })), 'directionNotForCircuit');
    assert.equal(reason(await s.call('POST', `${s.base}/flux`, { direction: 'debit', amount: 1, currency: 'EUR', valueDate: '2027-02-01', bankRef: 'X2', rate: 150, docId: proof })), 'rateIncomplete');

    // CAL-018: an overpayment is shown, never capped.
    const second = (await s.call('POST', `${s.base}/flux`, { direction: 'debit', amount: 900_000, currency: 'EUR', valueDate: '2027-03-01', bankRef: 'FT27060ABC02', rate: 150, rateDate: '2027-03-01', rateSource: 'Cours banque du jour', docId: await s.proof('Avis de débit') })).body;
    assert.equal(second.soldes.regle, 1_100_000);
    assert.equal(second.soldes.surpaiement, 100_000);
    assert.equal(second.flux.equivalentDa, 135_000_000);
    assert.equal((await s.call('GET', s.base)).body.axes.find((a) => a.axe === 'finance').etat, 'overpaid');

    // T-023, CAL-019: the return is tied to the debit it returns.
    const back = { direction: 'return', amount: 300_000, currency: 'EUR', valueDate: '2027-03-10', bankRef: 'RT27069ABC03', docId: await s.proof('Avis de retour') };
    assert.equal(reason(await s.call('POST', `${s.base}/flux`, back)), 'originalRequired');
    assert.equal(reason(await s.call('POST', `${s.base}/flux`, { ...back, amount: 950_000, originalFlowId: second.flux.id })), 'overReturn');
    const returned = (await s.call('POST', `${s.base}/flux`, { ...back, originalFlowId: second.flux.id })).body;
    assert.deepEqual([returned.soldes.regle, returned.soldes.reste, returned.soldes.surpaiement], [800_000, 200_000, 0]);

    // Fees in another currency stay apart (CAL-023: 4 500 DA).
    const fee = (await s.call('POST', `${s.base}/flux`, { direction: 'fee', amount: 450_000, currency: 'DZD', valueDate: '2027-02-01', bankRef: 'COM-27-01', docId: await s.proof('Relevé de commissions') })).body;
    assert.deepEqual(fee.soldes.frais, [{ devise: 'DZD', montant: 450_000 }]);
    assert.equal(fee.soldes.regle, 800_000);

    // Allocations: never above the flow; the same key replayed is the same allocation.
    const alloc = (json) => s.call('POST', `${s.base}/flux/${first.body.flux.id}/allocations`, json);
    assert.equal((await alloc({ chargeKind: 'deposit', amount: 150_000, idempotencyKey: 'alloc-1' })).status, 201);
    assert.equal((await alloc({ chargeKind: 'deposit', amount: 150_000, idempotencyKey: 'alloc-1' })).body.doublon, true);
    const over = await alloc({ chargeKind: 'deposit', amount: 100_000, idempotencyKey: 'alloc-2' });
    assert.equal(reason(over), 'overAllocated');
    assert.equal(over.body.error.details.available, 50_000);
    file = (await s.call('GET', s.base)).body;
    assert.equal(file.argent.flux.find((f) => f.id === first.body.flux.id).alloue, 150_000);
    assert.equal(file.argent.flux.length, 4);
  });
});

describe('RBE — an export is credited; the bank message imported once', () => {
  test('T-041, D6', async () => {
    const s = await ready('export');
    assert.equal(reason(await s.call('POST', `${s.base}/ordres`, { accountId: '00000000-0000-4000-8000-000000000000', amount: 1, currency: 'EUR', purpose: 'x', fees: 'OUR' })), 'orderNotForExport');
    const imported = await s.call('POST', `${s.base}/messages`, { content: PACS008 });
    assert.equal(imported.status, 201);
    assert.equal(imported.body.message.format, 'pacs.008');
    assert.equal(imported.body.message.champs.amount, 1_000_000);
    const again = await s.call('POST', `${s.base}/messages`, { content: PACS008.replace(/\n/g, '\r\n') });
    assert.equal(again.body.doublon, true, 'APE-F006 (T-160): the same message is imported once');
    assert.equal(reason(await s.call('POST', `${s.base}/messages`, { content: 'texte libre' })), 'formatUnknown');
    assert.equal(reason(await s.call('POST', `${s.base}/flux`, { direction: 'debit', messageId: imported.body.message.id, docId: await s.proof() })), 'directionNotForCircuit');
    const credit = (await s.call('POST', `${s.base}/flux`, { direction: 'credit', messageId: imported.body.message.id, docId: await s.proof('Avis de crédit') })).body;
    assert.equal(credit.flux.referenceBanque, 'PACS-2027-0099');
    assert.equal(credit.flux.uetr, '3f2504e0-4f89-41d3-9a0c-0305e82c3301');
    assert.equal(credit.soldes.regle, 1_000_000);
    const file = (await s.call('GET', s.base)).body;
    assert.equal(file.axes.find((a) => a.axe === 'finance').etat, 'paid');
    assert.deepEqual(file.argent.messages[0].lie, { type: 'flow', id: credit.flux.id });
  });
});
