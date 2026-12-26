import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { runSimulator } from '../../src/services/finBusinessSimulators.js';
import { allocateFixedCosts } from '../../src/services/finProfitability.service.js';

// 2026-12-26 — the six calculation cases of the sheet « 30_TESTS_CALCUL » of the nine workbooks by public (07/12) that no
// test replayed with the client's own figures. Each test gives the case, its inputs and the result the workbook expects.
// Amounts in centimes (the site stores money in minor units), so 85 000 DA is 8 500 000.

const DA = (n) => Math.round(n * 100);
const output = (result, key) => result.outputs.find((o) => o.key === key)?.value;

describe('workbook cases (30_TESTS_CALCUL): the six that had no test', () => {
  test('Marge brute en % : 85 000 − 32 000 = 53 000, soit 62,35 % de 85 000', () => {
    const r = runSimulator('serviceMargin', { price: DA(85_000), directCost: DA(32_000), volume: 1 });
    assert.equal(output(r, 'contribution'), DA(53_000));
    assert.equal(Math.round(output(r, 'marginRate') * 10000) / 100, 62.35);
  });

  test('Marge brute en % : un prix nul n\'est pas calculable (jamais 0 ni infini)', () => {
    const r = runSimulator('serviceMargin', { price: 0, directCost: DA(32_000), volume: 1 });
    assert.equal(output(r, 'marginRate'), null);
  });

  test('Coût total chargé : 200 000 direct + 40 000 personnel + 15 000 frais affectés = 255 000', () => {
    // No single function returns this sum: the direct cost of a service holds the direct and the staff costs, and the
    // fixed costs are shared between the services by allocateFixedCosts. One service carries all the fixed costs.
    const direct = DA(200_000) + DA(40_000);
    const sharing = allocateFixedCosts([{ ca: DA(400_000), coutDirect: direct }], DA(15_000));
    assert.deepEqual(sharing.parts, [DA(15_000)], 'the whole fixed cost lands on the only service');
    assert.equal(direct + sharing.parts[0], DA(255_000));
  });

  test('Besoin de trésorerie avant vente : sorties prévues 1 500 000 − fonds confirmés 870 000 = 630 000', () => {
    // Before any sale: the confirmed funds are the opening cash, the planned outflows leave and nothing comes in.
    const r = runSimulator('cashForecast', { opening: DA(870_000), inflowPerPeriod: 0, outflowPerPeriod: DA(1_500_000), periods: 1 });
    assert.equal(output(r, 'need'), DA(630_000));
    assert.equal(output(r, 'firstNegativePeriod'), 1);
  });

  test('Besoin de trésorerie avant vente : des fonds qui couvrent les sorties ne laissent aucun besoin', () => {
    const r = runSimulator('cashForecast', { opening: DA(1_600_000), inflowPerPeriod: 0, outflowPerPeriod: DA(1_500_000), periods: 1 });
    assert.equal(output(r, 'need'), 0);
    assert.equal(output(r, 'firstNegativePeriod'), null);
  });

  test('Montant restant à financer : budget restant 7 500 000 − fonds confirmés 3 400 000 = 4 100 000', () => {
    const r = runSimulator('projectBudget', { budget: DA(7_500_000), validatedSpend: 0, confirmedFunds: DA(3_400_000) });
    assert.equal(output(r, 'toFinance'), DA(4_100_000));
    assert.equal(output(r, 'remaining'), DA(7_500_000));
  });

  test('Montant restant à financer : jamais négatif quand les fonds dépassent le budget', () => {
    const r = runSimulator('projectBudget', { budget: DA(7_500_000), validatedSpend: 0, confirmedFunds: DA(9_000_000) });
    assert.equal(output(r, 'toFinance'), 0);
  });

  test('Liquidité générale : actifs courants 2 000 000 / passifs courants 1 500 000 = 1,33', () => {
    const r = runSimulator('liquidity', { currentAssets: DA(2_000_000), currentLiabilities: DA(1_500_000) });
    assert.equal(Math.round(output(r, 'currentRatio') * 100) / 100, 1.33);
  });

  test('Liquidité générale : des passifs courants nuls ne sont pas calculables', () => {
    const r = runSimulator('liquidity', { currentAssets: DA(2_000_000), currentLiabilities: 0 });
    assert.equal(output(r, 'currentRatio'), null);
  });

  test('DSCR : flux disponible 2 000 000 / service de la dette 1 500 000 = 1,33', () => {
    const r = runSimulator('debtCoverage', { cashAvailable: DA(2_000_000), debtService: DA(1_500_000) });
    assert.equal(Math.round(output(r, 'dscr') * 100) / 100, 1.33);
  });

  test('DSCR : un service de la dette nul n\'est pas calculable', () => {
    const r = runSimulator('debtCoverage', { cashAvailable: DA(2_000_000), debtService: 0 });
    assert.equal(output(r, 'dscr'), null);
  });
});
