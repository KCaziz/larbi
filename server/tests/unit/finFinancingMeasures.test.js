import '../helpers/setup-env.js';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { amountToFinance, campaignCoverage, ownContributionRate } from '../../src/services/finFinancingMeasures.service.js';
import { runSimulator } from '../../src/services/finBusinessSimulators.js';

// R61-5 (2026-12-22) — the financing measures (MES), worked by hand.

describe('R61-5 — financing measures worked by hand', () => {
  test('own contribution (CAL-0138): 2 000 000 on a cost of 10 000 000 = 20 %', () => {
    const m = ownContributionRate({ apport: 2_000_000, coutProjet: 10_000_000 });
    assert.deepEqual([m.resultat, m.unite, m.raison], [0.2, 'ratio', null]);
  });

  test('own contribution: a cost of 0 or no cost is not computable, never 0 %; no contribution given is said so', () => {
    assert.deepEqual([ownContributionRate({ apport: 100, coutProjet: 0 }).resultat, ownContributionRate({ apport: 100, coutProjet: 0 }).raison], [null, 'noCost']);
    assert.equal(ownContributionRate({ apport: 100, coutProjet: null }).raison, 'noCost');
    assert.equal(ownContributionRate({ apport: null, coutProjet: 1000 }).raison, 'noContribution');
    // A contribution of 0 is a real answer: 0 % of the cost, not « not computed ».
    assert.equal(ownContributionRate({ apport: 0, coutProjet: 1000 }).resultat, 0);
  });

  test('amount to finance (CAL-0139): 10 000 000 + 2 000 000 + 500 000 − 3 000 000 own funds = 9 500 000', () => {
    const m = amountToFinance({ investissement: 10_000_000, bfrInitial: 2_000_000, reserve: 500_000, fondsPropres: 3_000_000 });
    assert.deepEqual([m.resultat, m.unite, m.subventionEcartee], [9_500_000, 'montant', null]);
  });

  test('a subsidy not obtained is a hypothesis: left out, and said; once obtained it is deducted', () => {
    const base = { investissement: 10_000_000, bfrInitial: 2_000_000, reserve: 500_000, fondsPropres: 3_000_000, subvention: 1_000_000 };
    const hypothetical = amountToFinance(base);
    assert.deepEqual([hypothetical.resultat, hypothetical.subventionEcartee], [9_500_000, 1_000_000]);
    const sure = amountToFinance({ ...base, subventionObtenue: true });
    assert.deepEqual([sure.resultat, sure.subventionEcartee], [8_500_000, null]);
  });

  test('own funds above the need: nothing to finance (0), never a negative amount; a missing figure is not computable', () => {
    assert.equal(amountToFinance({ investissement: 1000, bfrInitial: 0, reserve: 0, fondsPropres: 5000 }).resultat, 0);
    const noPlan = amountToFinance({ investissement: null, bfrInitial: null, reserve: null, fondsPropres: 5000 });
    assert.deepEqual([noPlan.resultat, noPlan.raison], [null, 'noInvestment']);
    const noFunds = amountToFinance({ investissement: 1000, bfrInitial: 0, reserve: 0, fondsPropres: null });
    assert.deepEqual([noFunds.resultat, noFunds.raison], [null, 'noContribution']);
  });

  test('equipment simulator: price 10 000 000, contribution 2 000 000, subsidy 1 000 000 → 20 % and 8 000 000 left (subsidy left out)', () => {
    const r = runSimulator('equipmentFunding', { price: 10_000_000, downPayment: 2_000_000, subsidy: 1_000_000, annualRate: 0.06, months: 60, annualGain: 3_000_000 });
    const get = (key) => r.outputs.find((o) => o.key === key).value;
    assert.equal(get('ownContribution'), 0.2);
    assert.equal(get('needToFinance'), 8_000_000);
    assert.equal(get('financed'), 7_000_000, 'the credit itself still counts the subsidy the person hopes for');
    // A missing input leaves the two new figures empty, not 0.
    const missing = runSimulator('equipmentFunding', { price: 10_000_000, annualRate: 0.06, months: 60 });
    assert.equal(missing.outputs.find((o) => o.key === 'ownContribution').value, null);
  });

  test('campaign preparation coverage (CAL-0298): 3 pieces validated of 7 applicable = 0.429; none applicable is not computable; the platform status is only declared', () => {
    const m = campaignCoverage({ faits: 3, attendus: 7, plateformeVerifiee: false });
    assert.deepEqual([m.resultat, m.entrees.elementsValides, m.entrees.elementsRequis, m.statutCip], [0.429, 3, 7, 'toVerify']);
    assert.equal(campaignCoverage({ faits: 7, attendus: 7, plateformeVerifiee: true }).resultat, 1);
    assert.equal(campaignCoverage({ faits: 0, attendus: 7 }).resultat, 0, 'nothing validated yet is a real 0');
    const none = campaignCoverage({ faits: 0, attendus: 0 });
    assert.deepEqual([none.resultat, none.raison], [null, 'noPiece']);
  });
});
