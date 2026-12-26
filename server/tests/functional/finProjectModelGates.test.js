import '../helpers/setup-env.js';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { missingFor } from '../../src/services/finProjectLifecycle.service.js';
import { mandateExpired } from '../../src/services/finProjectWork.service.js';

// GP10-F008, GP09-F008, GP10-F002 (workbook, 2026-12-23): the model's own end and the representative's mandate.
const base = { milestones: [], projectRisks: [], reviews: [], hseItems: [], obligations: [], dossier: {}, modelFile: {} };

describe('the gates of the models', () => {
  test('GP10: no closing without the decision of the exit; with it, that reason is gone (GP10-T008)', () => {
    const p = { ...base, dossier: { model: 'GP10' } };
    assert.ok(missingFor('closed', p, 'Clôture').includes('exitDecisionMissing'));
    assert.ok(!missingFor('closed', { ...p, modelFile: { 'GP10-F008': { decision: true } } }, 'Clôture').includes('exitDecisionMissing'));
    assert.ok(!missingFor('closed', { ...base, dossier: { model: 'GP08' } }, 'Clôture').includes('exitDecisionMissing'), 'another model is not concerned');
  });
  test('GP09: critical reserves open block the reception and the closing (GP09-T008)', () => {
    const p = { ...base, dossier: { model: 'GP09' }, modelFile: { 'GP09-F008': { criticalReserves: 2 } } };
    assert.ok(missingFor('acceptance', p).includes('criticalReservesOpen'));
    assert.ok(!missingFor('acceptance', { ...p, modelFile: { 'GP09-F008': { criticalReserves: 0 } } }).includes('criticalReservesOpen'));
  });
  test('GP10-F002: an expired mandate cuts the pieces for a shared person, never for the managers (GP10-T002)', () => {
    const p = { dossier: { model: 'GP10' }, modelFile: { 'GP10-F002': { mandateEnd: '2026-06-30' } } };
    const now = new Date('2026-12-23');
    assert.equal(mandateExpired(p, 'read', now), true);
    assert.equal(mandateExpired(p, 'contribute', now), true);
    assert.equal(mandateExpired(p, 'manage', now), false);
    assert.equal(mandateExpired({ ...p, modelFile: { 'GP10-F002': { mandateEnd: '2027-06-30' } } }, 'read', now), false);
    assert.equal(mandateExpired({ ...p, dossier: { model: 'GP05' } }, 'read', now), false);
  });
});

describe('GP11-F005 / F008 — cost split, VAT and lot reception of the followed operations (GP11-T005)', async () => {
  const { costSplit, vatOf, lotReception } = await import('../../src/services/finProjectTrade.service.js');
  test('the landed cost is split by nature, a line without rate is left out, never counted as 0', () => {
    assert.deepEqual(costSplit([{ kind: 'goods', converted: 100000 }, { kind: 'duties', converted: 30000 }, { kind: 'goods', converted: 20000 }, { kind: 'transport', converted: null }]), { goods: 120000, duties: 30000 });
  });
  test('the VAT is read on purchase invoices in the base currency only; null without any', () => {
    const docs = [{ kind: 'purchase', docType: 'invoice', currency: 'DZD', taxAmount: 19000 }, { kind: 'purchase', docType: 'invoice', currency: 'EUR', taxAmount: 50 }, { kind: 'sale', docType: 'invoice', currency: 'DZD', taxAmount: 7000 }];
    assert.equal(vatOf(docs, 'DZD'), 19000);
    assert.equal(vatOf([], 'DZD'), null);
  });
  test('each lot gives received, losses, net, drawn and remaining', () => {
    assert.deepEqual(lotReception([{ id: 'a', lotRef: 'L1', received: 100, losses: 5, net: 95, outs: 60, remaining: 35, lossRate: 0.05 }]), [{ lot: 'L1', recu: 100, pertes: 5, net: 95, sorti: 60, reste: 35, tauxAvarie: 0.05 }]);
  });
});

describe('GP11-F002 — a cost already in the price of the Incoterm is not added twice (GP11-T002)', async () => {
  const { includedByIncoterm } = await import('../../src/services/finTrade.service.js');
  test('CIF import: freight and insurance are in the price; FOB: they are not; an export is not checked', () => {
    assert.equal(includedByIncoterm({ kind: 'import', incoterm: 'CIF' }, 'transport'), 'freightInIncoterm');
    assert.equal(includedByIncoterm({ kind: 'import', incoterm: 'CIF' }, 'insurance'), 'insuranceInIncoterm');
    assert.equal(includedByIncoterm({ kind: 'import', incoterm: 'CFR' }, 'insurance'), null);
    assert.equal(includedByIncoterm({ kind: 'import', incoterm: 'FOB' }, 'transport'), null);
    assert.equal(includedByIncoterm({ kind: 'import', incoterm: 'CIF' }, 'duties'), null);
    assert.equal(includedByIncoterm({ kind: 'export', incoterm: 'CIF' }, 'transport'), null);
    assert.equal(includedByIncoterm({ kind: 'import', incoterm: null }, 'transport'), null);
  });
});

describe('GP05-F007 — the scale-up is a separate project, no advantage presumed (GP05-T007)', async () => {
  const { FOLLOW_ON } = await import('../../src/services/finProjectFollowOn.service.js');
  const rule = FOLLOW_ON.GP05;
  const now = new Date('2026-12-23T00:00:00Z');
  test('opened only once asked; an expired or absent label gives the warning, a valid one none', () => {
    assert.equal(rule.to, 'GP05');
    assert.equal(rule.ready({ status: 'acquis' }), false);
    assert.equal(rule.ready({ scaleUp: true }), true);
    assert.match(rule.warning({ status: 'expire', validUntil: '2026-06-30', scaleUp: true }, now), /aucun avantage/);
    assert.match(rule.warning({ status: 'acquis', validUntil: '2026-06-30' }, now), /aucun avantage/);
    assert.equal(rule.warning({ status: 'acquis', validUntil: '2027-06-30' }, now), null);
  });
});

describe('DATA-40 — a risk whose review date has passed is an alert', async () => {
  const { projectAlerts } = await import('../../src/utils/projectAlertRules.js');
  test('an overdue review is listed; a future one is not; a closed risk is not', () => {
    const thresholds = { budgetPct: 80, riskThreshold: 15, milestoneDays: [7, 1] };
    const now = new Date('2026-12-23T10:00:00Z');
    const risks = [
      { id: 'r1', title: 'Retard du fournisseur', status: 'open', probability: 2, impact: 2, reviewAt: '2026-12-20', ownerName: 'Amel' },
      { id: 'r2', title: 'Hausse des prix', status: 'open', probability: 2, impact: 2, reviewAt: '2027-01-10' },
      { id: 'r3', title: 'Clos', status: 'closed', probability: 2, impact: 2, reviewAt: '2026-12-01' },
    ];
    const keys = projectAlerts({ budget: 0, realised: null, finalCost: null, risks, thresholds, now }).map((a) => a.key);
    assert.ok(keys.includes('risk:r1:review'));
    assert.ok(!keys.includes('risk:r2:review'));
    assert.ok(!keys.includes('risk:r3:review'));
  });
});

describe('SOC-F017 — the measure compared per period, the history kept by the server (SOC-T017)', async () => {
  const { keepHistory, byPeriod } = await import('../../src/utils/smartRules.js');
  test('a new dated measure archives the old one; the screen cannot rewrite the history; each month gets its verdict', () => {
    const before = [{ id: 'O1', operator: '>=', target: 50, measure: 40, measuredAt: '2026-10-31', measureSource: 'Registre' }];
    let after = keepHistory(before, [{ ...before[0], measure: 55, measuredAt: '2026-11-30', measureSource: 'Registre' }]);
    assert.deepEqual(after[0].history, [{ period: '2026-10', value: 40, measuredAt: '2026-10-31', source: 'Registre' }]);
    // A screen sending a forged history is ignored: the server keeps its own.
    after = keepHistory(after, [{ ...after[0], history: [{ period: '2026-10', value: 99, measuredAt: '2026-10-31' }] }]);
    assert.equal(after[0].history[0].value, 40);
    const rows = byPeriod(after[0]);
    assert.deepEqual(rows.map((r) => [r.periode, r.valeur, r.resultat, r.variation]), [['2026-10', 40, 'non_atteint', null], ['2026-11', 55, 'atteint', 15]]);
  });
});
