import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { tradeDomiciliate, tradeReady, tradeSetUp } from '../helpers/tradeFile.js';
import { notifyTradeClocks } from '../../src/services/tradeClose.service.js';

// plan.txt lot L3 (2026-12-24): the end of the international-trade file — APE-F001 and CAL-057, CAL-058 (five conditions),
// APE-F003 (a waiver is not a clearance), INC-F001, F004, F007 and the overpayment, the limits that follow the commitments
// and their alerts sent once per tier (REG-25), the repatriation of an export (RBE-F010, CAL-027 to CAL-029), the 17
// indicators (CAL-022, CAL-059, CAL-061). Contract 10 000 EUR = 1 000 000.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const ready = async (circuit = 'TLI', kind = 'import') => {
  const s = await tradeSetUp(t, { kind });
  assert.equal((await s.call('POST', `${s.base}/qualification`, { nature: 'goods', circuit })).status, 200);
  await tradeReady(t, s);
  return s;
};
const reason = (res) => res.body?.error?.details?.reason;
const day = (offset, from = new Date()) => new Date(from.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
const move = (s, axis, to, extra = {}) => s.call('POST', `${s.base}/axes`, { axis, to, ...extra });

describe('APE — the five conditions of the closing', () => {
  test('CAL-057, CAL-058, APE-F003 (T-145)', async () => {
    const s = await ready();
    await tradeDomiciliate(t, s);
    const file = async () => (await s.call('GET', s.base)).body;
    let c = (await file()).cloture;
    assert.equal(c.etat, 'to_regularise');
    assert.deepEqual(c.manquantes, ['balanceJustified', 'piecesComplete', 'bankDecision', 'auditDone']);
    // The full payment.
    await s.call('POST', `${s.base}/flux`, { direction: 'debit', amount: 1_000_000, currency: 'EUR', valueDate: day(0), bankRef: 'FT-CLOSE-1', docId: await s.proof('Avis de débit') });
    assert.equal(reason(await s.call('POST', `${s.base}/cloture/audit`, {})), 'closingIncomplete', 'the audit comes last');
    await t.prisma.finTradeChecklistItem.updateMany({ where: { operationId: s.op.id }, data: { status: 'verified' } });
    c = (await file()).cloture;
    assert.deepEqual(c.manquantes, ['bankDecision', 'auditDone'], 'CAL-057: paid and documented is not yet closable');
    assert.equal(reason(await move(s, 'clearance', 'dispensed', { reason: 'Dispense', externalRef: 'D-1', proofDocId: await s.proof() })), 'dispenseNotDomiciliation');
    await move(s, 'clearance', 'due');
    assert.equal((await move(s, 'clearance', 'cleared', { externalRef: 'APUR-2027-9', proofDocId: await s.proof('Avis d’apurement') })).status, 200);
    await move(s, 'file', 'in_progress');
    assert.equal(reason(await move(s, 'file', 'closable')), 'closingIncomplete');
    const clerk = await s.colleague('collaborator');
    assert.equal(reason(await s.call('POST', `${s.base}/cloture/audit`, {}, clerk)), 'notAuditor');
    c = (await s.call('POST', `${s.base}/cloture/audit`, { note: 'Dossier revu' })).body.cloture;
    assert.equal(c.etat, 'closable', 'CAL-058');
    assert.equal((await move(s, 'file', 'closable')).status, 200);
  });
});

describe('INC — incidents opened by events, regularised, then closed by another person', () => {
  test('INC-F004 suspends the orders; INC-F007; the overpayment; INC-F001 (T-165, T-168, T-171, T-172)', async () => {
    const s = await ready();
    await tradeDomiciliate(t, s);
    const file = async () => (await s.call('GET', s.base)).body;
    const account = (await file()).contrepartie.comptes.find((a) => a.statut === 'verified');
    const order = (await s.call('POST', `${s.base}/ordres`, { accountId: account.id, amount: 200_000, currency: 'EUR', purpose: 'Acompte', fees: 'SHA' })).body.ordre;
    const clerk = await s.colleague('collaborator');
    await s.call('POST', `/tiers/${s.contactId}/comptes-bancaires`, { accountNumber: 'ES0000000000000000000001', bankName: 'Otra banca' }, clerk);
    let incidents = (await file()).incidents;
    const changed = incidents.find((i) => i.nature === 'bank_details_changed');
    assert.deepEqual([changed.code, changed.statut, changed.automatique], ['INC-F004', 'open', true]);
    const manager = await s.colleague('finance_manager');
    assert.equal(reason(await s.call('POST', `${s.base}/ordres/${order.id}/signature`, { docId: await s.proof() }, manager)), 'bankDetailsIncident');
    assert.equal((await file()).cloture.conditions.commitmentsFollowed, false, 'an open incident blocks the closing');
    // Regularised with its decision and its proof, then closed by another person.
    assert.ok([400, 422].includes((await s.call('POST', `${s.base}/incidents/${changed.id}/regularisation`, { decision: 'Confirmé par rappel' })).status));
    await s.call('POST', `${s.base}/incidents/${changed.id}/regularisation`, { decision: 'Nouveau compte confirmé par rappel au fournisseur', docId: await s.proof('Rappel') });
    assert.equal(reason(await s.call('POST', `${s.base}/incidents/${changed.id}/cloture`, {})), 'fourEyes');
    assert.equal((await s.call('POST', `${s.base}/incidents/${changed.id}/cloture`, {}, manager)).body.incident.statut, 'closed');
    assert.equal((await s.call('POST', `${s.base}/ordres/${order.id}/signature`, { docId: await s.proof() }, manager)).status, 200);

    // INC-F007 a return; the overpayment.
    const debit = (await s.call('POST', `${s.base}/flux`, { direction: 'debit', amount: 1_100_000, currency: 'EUR', valueDate: day(0), bankRef: 'FT-INC-1', docId: await s.proof() })).body.flux;
    await s.call('POST', `${s.base}/flux`, { direction: 'return', amount: 100_000, currency: 'EUR', valueDate: day(0), bankRef: 'RT-INC-1', originalFlowId: debit.id, docId: await s.proof() });
    incidents = (await file()).incidents;
    assert.ok(incidents.some((i) => i.nature === 'overpayment'));
    assert.ok(incidents.some((i) => i.nature === 'transfer_returned' && i.code === 'INC-F007'));
    assert.equal(incidents.length, 3, 'each event opens its incident once');
    const manual = await s.call('POST', `${s.base}/incidents`, { kind: 'customs_missing', description: 'D10 non reçu' });
    assert.equal(manual.body.incident.code, 'INC-F008');
  });

  test('INC-F001: a refused domiciliation (T-165)', async () => {
    const s = await ready();
    await move(s, 'domiciliation', 'requested');
    await move(s, 'domiciliation', 'refused', { externalRef: 'REF-1', proofDocId: await s.proof(), reason: 'Pièce manquante' });
    const [i] = (await s.call('GET', s.base)).body.incidents;
    assert.deepEqual([i.nature, i.code], ['domiciliation_refused', 'INC-F001']);
  });
});

describe('Limits and alerts', () => {
  test('a credit issued gives its limit; each tier is sent once', async () => {
    const s = await ready('CDI');
    await tradeDomiciliate(t, s);
    const lc = (await s.call('POST', `${s.base}/instruments`, { mode: 'sight', bank: 'BEA', amount: 1_000_000, currency: 'EUR', expiresAt: day(10) })).body.instrument;
    await s.call('POST', `${s.base}/instruments/${lc.id}/demande`, {});
    await s.call('POST', `${s.base}/instruments/${lc.id}/emission`, { externalRef: 'LC-1', docId: await s.proof() });
    let clock = (await s.call('GET', s.base)).body.echeances.find((e) => e.nature === 'expiry');
    assert.deepEqual([clock.echeance, clock.tier], [day(10), 'J-15']);
    await notifyTradeClocks(t.prisma, s.owner.id);
    await notifyTradeClocks(t.prisma, s.owner.id);
    const sent = () => t.prisma.finNotification.findMany({ where: { userId: s.owner.id, type: 'trade_clock' } });
    assert.equal((await sent()).length, 1, 'J-15 once');
    await notifyTradeClocks(t.prisma, s.owner.id, new Date(Date.now() + 4 * 86_400_000));
    assert.equal((await sent()).length, 2, 'then J-7');
    assert.deepEqual(Object.keys((await t.prisma.finTradeClock.findFirst({ where: { operationId: s.op.id, kind: 'expiry' } })).alertsSent).sort(), ['J-15', 'J-7']);
    await s.call('POST', `${s.base}/instruments/${lc.id}/cloture`, { to: 'expired', externalRef: 'EXP', docId: await s.proof() });
    clock = (await s.call('GET', s.base)).body.echeances.find((e) => e.nature === 'expiry');
    assert.equal(clock.close, true, 'the limit ends with its commitment');
  });

  test('RBE-F010: each shipment of an export has its repatriation limit; passed, it opens INC-F009 (T-035, T-038, T-139, T-173, T-265)', async () => {
    const s = await ready('RBE', 'export');
    const rep = (json) => s.call('POST', `${s.base}/rapatriement`, { reference: 'EXP-1', realisedAt: day(-130), contractDays: 150, ...json });
    assert.equal(reason(await rep({ insured: true })), 'proofRequired');
    const r = (await rep({})).body.echeance;
    assert.deepEqual([r.terme, r.jours, r.echeance, r.tier, r.simulation], ['review', 120, day(-10), 'late', true], 'CAL-027 without insurance');
    assert.equal(reason(await rep({})), 'repatriationExists');
    assert.equal((await rep({ reference: 'EXP-2', realisedAt: day(0), insured: true, insuranceDocId: await s.proof('Police') })).body.echeance.terme, 'insured', 'CAL-028');
    assert.equal((await rep({ reference: 'EXP-3', realisedAt: day(0), contractDays: 120 })).body.echeance.terme, 'within', 'CAL-029');
    await notifyTradeClocks(t.prisma, s.owner.id);
    const incidents = (await s.call('GET', s.base)).body.incidents;
    assert.equal(incidents.filter((i) => i.nature === 'late_repatriation').length, 1);
    const imp = await ready();
    assert.equal(reason(await imp.call('POST', `${imp.base}/rapatriement`, { reference: 'X', realisedAt: day(0), contractDays: 30 })), 'repatriationNotForImport');
  });
});

describe('The 17 indicators', () => {
  test('per currency, n.a. on a nil base, CAL-022', async () => {
    const s = await ready();
    await tradeDomiciliate(t, s);
    await s.call('POST', `${s.base}/flux`, { direction: 'debit', amount: 1_000_000, currency: 'EUR', valueDate: day(0), bankRef: 'FT-KPI-1', rate: 155, rateDate: day(0), rateSource: 'Cours banque', docId: await s.proof() });
    await s.call('POST', `${s.base}/flux`, { direction: 'fee', amount: 450_000, currency: 'DZD', valueDate: day(0), bankRef: 'COM-KPI', docId: await s.proof() });
    const k = (await s.call('GET', '/dossiers-commerce/indicateurs')).body;
    const get = (key) => k.indicateurs.find((x) => x.cle === key);
    assert.equal(k.indicateurs.length, 17);
    assert.equal(get('domiciled').valeur, 1);
    assert.deepEqual(get('toPay').parDevise, []);
    assert.deepEqual(get('bankCosts').parDevise, [{ devise: 'DZD', montant: 450_000 }]);
    assert.deepEqual(get('fxDifference').parDevise, [{ devise: 'DZD', montant: 5_000_000 }], 'CAL-022: 10 000 EUR × (155 − 150)');
    assert.equal(get('clearanceRate').taux[0].taux, null, 'n.a. while no file is due');
    assert.equal(get('progress').taux[0].taux, 0);
    assert.equal(get('domiciled').dossiers[0].id, s.op.id, 'each figure leads to its files');
  });
});
