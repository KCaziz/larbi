import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../../src/utils/tradeCalc.js';

// plan.txt lot L0 (2026-12-24): sheet « Calculs tests » of the cahier « Paiements, Garanties et Commerce International » —
// each line is [id, computed, expected from the sheet]. The rates are the sheet's test hypotheses, never a legal validation.
const CASES = [
  ['CAL-001', c.toDa(10000, 150), 1500000],
  ['CAL-002', c.domiciliationTax(2000000, 0.04), 80000],
  ['CAL-003', c.domiciliationTax(2000000, 0.05), 100000],
  ['CAL-004', c.domiciliationTax(1500000, 0.005, { floorDa: 20000 }), 20000],
  ['CAL-005', c.domiciliationTax(6000000, 0.005, { floorDa: 20000 }), 30000],
  ['CAL-006', c.domiciliationTax(1500000, 0.01, { floorDa: 20000 }), 20000],
  ['CAL-007', c.domiciliationTax(2000000, 0.04, { exempt: true }), 0],
  ['CAL-008', c.taxGap(80000, 70000), 10000],
  ['CAL-009', c.taxGap(40000, 80000), -40000],
  ['CAL-010', c.netAssetsGap(9000000, 10000000), -1000000],
  ['CAL-011', c.residualCapacity(20000000, 13000000), 7000000],
  ['CAL-012', c.outstandingAfter(13000000, 8000000), 21000000],
  ['CAL-013', c.overCeiling(20000000, 13000000, 8000000), 1000000],
  ['CAL-014', c.ownFundsUsage(21000000, 20000000), 1.05],
  ['CAL-015', c.ownFundsUsage(1000000, 0), null],
  ['CAL-016', c.totalTransferred(2000, 8000), 10000],
  ['CAL-017', c.remainingDue(10000, 2000, 3000), 5000],
  ['CAL-018', c.overpayment(10000, 11000), 1000],
  ['CAL-019', c.dueAfterReturn(10000, 8000, 3000), 5000],
  ['CAL-020', c.landedCost(1500000, 80000, 10000, 75000, 25000), 1690000],
  ['CAL-021', c.unitCost(1690000, 100), 16900],
  ['CAL-022', c.fxDifference(10000, 150, 155), 50000],
  ['CAL-023', c.bankCommission(1500000, 0.002, 1500), 4500],
  ['CAL-024', c.netTransferable(10000, 1500, 0), 8500],
  ['CAL-025', c.serviceBalance(10000, 1500, 6000), 2500],
  ['CAL-026', c.serviceDone(5000, 10000), 0.5],
  ['CAL-027', c.repatriationTerm(150, 120, 180, false), 'review'],
  ['CAL-028', c.repatriationTerm(150, 120, 180, true), 'insured'],
  ['CAL-029', c.repatriationTerm(120, 120, 180, false), 'within'],
  ['CAL-030', c.repatriationTerm(181, 120, 180, true), 'review'],
  ['CAL-031', c.lateDays(132, 120), 12],
  ['CAL-032', c.repatriationGap(10000, 9850, 150, 0), 0],
  ['CAL-033', c.repatriated(10000, 0), 0],
  ['CAL-034', c.platformNet(1000, 50, 10), 940],
  ['CAL-035', c.unexplainedGap(1000, 900, 50), 50],
  ['CAL-036', c.fxDifference(1000, 150, 155), 5000],
  ['CAL-037', c.lcCeiling(100000, 0.05), 105000],
  ['CAL-038', c.lcAvailable(105000, 60000), 45000],
  ['CAL-039', c.lcOverrun(105000, 106000), 1000],
  ['CAL-040', c.coverMargin(15000000, 0.3), 4500000],
  ['CAL-041', c.fundsAfterCover(8000000, 4500000, 500000), 3000000],
  ['CAL-042', c.presentationLimit(0, 21, 18), 18],
  ['CAL-043', c.lateDays(19, 18), 1],
  ['CAL-044', c.lateDays(6, 5), 1],
  ['CAL-045', c.billBalance(10000, 0), 10000],
  ['CAL-046', c.dpRelease(10000, 5000, false), 'blocked'],
  ['CAL-047', c.receivableLeft(10000, 4000, 500), 5500],
  ['CAL-048', c.lateDays(90, 60), 30],
  ['CAL-049', c.guaranteeAmount(200000, 0.1), 20000],
  ['CAL-050', c.guaranteeResidual(50000, 20000, 0), 30000],
  ['CAL-051', c.proRataCommission(50000, 0.02, 90, 360), 250],
  ['CAL-052', c.coverageGap(50000, 40000), 10000],
  ['CAL-053', c.expiryMargin(110, 120), -10],
  ['CAL-054', c.callable(50000, 10000, 5000, 5000), 30000],
  ['CAL-055', c.callExcess(45000, 40000), 5000],
  ['CAL-056', c.coverRelease(true, true, true), 'keep'],
  ['CAL-057', c.closingState({ balanceJustified: true, piecesComplete: false, commitmentsFollowed: true, bankDecision: true, auditDone: true }).state, 'to_regularise'],
  ['CAL-058', c.closingState({ balanceJustified: true, piecesComplete: true, commitmentsFollowed: true, bankDecision: true, auditDone: true }).state, 'closable'],
  ['CAL-059', c.ratio(12, 20), 0.6],
  ['CAL-060', c.ratio(8000, 10000), 0.8],
  ['CAL-061', c.ratio(7, 10), 0.7],
];

// The number of the recette case (sheet « Recette ») that each line of the sheet « Calculs tests » answers.
const CASE_NUMBER = {'CAL-001': 'T-200', 'CAL-002': 'T-201', 'CAL-003': 'T-202', 'CAL-004': 'T-203', 'CAL-005': 'T-204', 'CAL-006': 'T-205', 'CAL-007': 'T-206', 'CAL-008': 'T-207', 'CAL-009': 'T-208', 'CAL-010': 'T-209', 'CAL-011': 'T-210', 'CAL-012': 'T-211', 'CAL-013': 'T-212', 'CAL-014': 'T-213', 'CAL-015': 'T-214', 'CAL-016': 'T-215', 'CAL-017': 'T-216', 'CAL-018': 'T-217', 'CAL-019': 'T-218', 'CAL-020': 'T-219', 'CAL-021': 'T-220', 'CAL-022': 'T-221', 'CAL-023': 'T-222', 'CAL-024': 'T-223', 'CAL-025': 'T-224', 'CAL-026': 'T-225', 'CAL-027': 'T-226', 'CAL-028': 'T-227', 'CAL-029': 'T-228', 'CAL-030': 'T-229', 'CAL-031': 'T-230', 'CAL-032': 'T-231', 'CAL-033': 'T-232', 'CAL-034': 'T-233', 'CAL-035': 'T-234', 'CAL-036': 'T-235', 'CAL-037': 'T-236', 'CAL-038': 'T-237', 'CAL-039': 'T-238', 'CAL-040': 'T-239', 'CAL-041': 'T-240', 'CAL-042': 'T-241', 'CAL-043': 'T-242', 'CAL-044': 'T-243', 'CAL-045': 'T-244', 'CAL-046': 'T-245', 'CAL-047': 'T-246', 'CAL-048': 'T-247', 'CAL-049': 'T-248', 'CAL-050': 'T-249', 'CAL-051': 'T-250', 'CAL-052': 'T-251', 'CAL-053': 'T-252', 'CAL-054': 'T-253', 'CAL-055': 'T-254', 'CAL-056': 'T-255', 'CAL-057': 'T-256', 'CAL-058': 'T-257', 'CAL-059': 'T-258', 'CAL-060': 'T-259', 'CAL-061': 'T-260'};

describe('the computations of the international-trade file (CAL-001 to CAL-061)', () => {
  test('all 61 sets of the sheet are here, once each', () => {
    const ids = CASES.map(([id]) => id);
    assert.equal(new Set(ids).size, 61);
    assert.deepEqual(ids, Array.from({ length: 61 }, (_, i) => `CAL-${String(i + 1).padStart(3, '0')}`));
  });
  for (const [id, got, expected] of CASES) test(`${id}${CASE_NUMBER[id] ? ` (${CASE_NUMBER[id]})` : ''} gives ${expected}`, () => assert.equal(got, expected));

  test('the edges: a nil base is « n.a. », a D/P paid in full is released, a cover with no demand and its proofs is released', () => {
    assert.equal(c.ratio(5, 0), null);
    assert.equal(c.unitCost(100, 0), null);
    assert.equal(c.dpRelease(10000, 10000, false), 'release');
    assert.equal(c.dpRelease(10000, 5000, true), 'partial');
    assert.equal(c.coverRelease(true, false, true), 'release');
    assert.equal(c.coverRelease(false, false, true), 'keep', 'the expiry alone never releases a cover');
    assert.deepEqual(c.closingState({}).missing, c.CLOSING_CONDITIONS);
  });
});
