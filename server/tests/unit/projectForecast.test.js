import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FORECAST, financingPlan, forecastScenario, rollingCash } from '../../../client/src/pages/projets/projectModels.js';

// test.txt B5 (2026-12-16), part 07 « Intégration financière » of the client's project référentiel: the 36-month
// forecast in three scenarios and the 13-week rolling cash, on the document's own illustration (part 09): 20 missions
// × 5 000 DA = 100 000 DA; variable costs 20 × 1 500 = 30 000; margin 70 000, i.e. 70 %; fixed costs 35 000 →
// break-even 35 000 / 70 % = 50 000 DA, i.e. 10 missions.

const CASE = { ...DEFAULT_FORECAST, horizon: 3, startAt: '2027-01-01', openingCash: 10_000, price: 5_000, quantity: 20, variableCost: 1_500, fixedCosts: 35_000 };

describe('B5 — the project forecast', () => {
  test('the central scenario: margin 70 %, break-even 50 000 DA or 10 missions, cash month by month', () => {
    const c = forecastScenario(CASE, 'central');
    assert.equal(c.months.length, 3);
    assert.deepEqual([c.months[0].revenue, c.months[0].variable, c.months[0].margin, c.months[0].result], [100_000, 30_000, 70_000, 35_000]);
    assert.equal(c.marginRate, 0.7);
    assert.equal(c.breakEven, 50_000);
    assert.equal(c.breakEvenUnits, 10);
    assert.deepEqual(c.months.map((m) => m.cash), [45_000, 80_000, 115_000]);
    assert.equal(c.firstAlert, null);
    assert.equal(c.runway, null, 'no net consumption: no runway, never a number');
  });

  test('the prudent scenario: 80 % of the volume, costs + 10 %', () => {
    const p = forecastScenario(CASE, 'prudent');
    assert.deepEqual([p.months[0].quantity, p.months[0].revenue, p.months[0].variable, p.months[0].fixed, p.months[0].result], [16, 80_000, 26_400, 38_500, 15_100]);
  });

  test('a project that consumes cash: the alert month and the runway', () => {
    const loss = forecastScenario({ ...CASE, fixedCosts: 80_000 }, 'central');
    assert.deepEqual(loss.months.map((m) => m.cash), [0, -10_000, -20_000]);
    assert.equal(loss.firstAlert, 2, 'below the minimum cash (0) in month 2');
    assert.equal(loss.runway, 1, '10 000 available / 10 000 consumed a month');
  });

  test('the 13-week rolling cash: each week carries its share of its month', () => {
    const weeks = rollingCash(CASE, new Date(Date.UTC(2027, 0, 4)));
    assert.equal(weeks.length, 13);
    assert.equal(weeks[0].from, '2027-01-04');
    assert.deepEqual([weeks[0].receipts, weeks[0].payments, weeks[0].cash], [22_580.65, 14_677.42, 17_903.23]);
    assert.ok(weeks.every((w) => !w.outside), 'the 13 weeks are inside the 3 months of the forecast');
  });

  // AE correctifs T10 (2026-12-20): « Achat prévu 150 000 + besoin de caisse 50 000 ; apport projet 120 000 → besoin
  // 200 000, financement manquant 80 000 » — and the month-1 cash of the forecast shows the same hole.
  test('T10: the equipment project of an auto-entrepreneur — need 200 000, contribution 120 000, missing 80 000', () => {
    const f = { ...DEFAULT_FORECAST, horizon: 3, capex: 150_000, minCash: 50_000, funding: 120_000 };
    assert.deepEqual(financingPlan(f), { need: 200_000, resources: 120_000, gap: 80_000, surplus: 0 });
    assert.equal(forecastScenario(f, 'central').months[0].cash, -30_000, 'below the 50 000 kept: 80 000 missing');
    assert.deepEqual(financingPlan({ ...f, funding: 230_000 }), { need: 200_000, resources: 230_000, gap: 0, surplus: 30_000 });
  });
});
