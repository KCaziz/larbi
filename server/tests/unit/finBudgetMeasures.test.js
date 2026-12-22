import '../helpers/setup-env.js';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { budgetMeasures, budgetVariation, landingGap } from '../../src/services/finBudgetMeasures.service.js';

// R61-7 (2026-12-22) — the budget measures (MES), worked by hand.

const row = (category, month, amount, initialAmount) => ({ category, month, amount, initialAmount });

describe('R61-7 — budget measures worked by hand', () => {
  test('variation (CAL-0091): 250 + 50 revised against 200 + 50 first set = +50; the unrevised line adds nothing', () => {
    const m = budgetVariation([row('loyer', '2026-12', 250, 200), row('fournitures', '2026-12', 50, 50)]);
    assert.deepEqual([m.resultat, m.entrees.budgetRevise, m.entrees.budgetInitial, m.revisees, m.sansInitial], [50, 300, 250, 1, 0]);
  });

  test('variation: a line revised before the first amount was kept is left out and counted; none known = not computable; no budget said so', () => {
    const m = budgetVariation([row('loyer', '2026-12', 250, 200), row('eau', '2026-12', 80, null)]);
    assert.deepEqual([m.resultat, m.sansInitial, m.lignes], [50, 1, 2]);
    const none = budgetVariation([row('eau', '2026-12', 80, null)]);
    assert.deepEqual([none.resultat, none.raison], [null, 'noInitial']);
    assert.equal(budgetVariation([]).raison, 'noBudget');
    // A budget never revised is a real variation of 0, not « not computed ».
    assert.equal(budgetVariation([row('loyer', '2026-12', 100, 100)]).resultat, 0);
  });

  test('landing (CAL-0117): January really spent 120 (budget 100), December revised 250 (first 200), fournitures 50 → forecast 420 against 350 = +70', () => {
    const rows = [row('loyer', '2026-01', 100, 100), row('loyer', '2026-12', 250, 200), row('fournitures', '2026-12', 50, 50)];
    const m = landingGap(rows, { year: 2026, currentMonth: '2026-12', actual: (c, month) => (c === 'loyer' && month === '2026-01' ? 120 : 0) });
    assert.deepEqual([m.resultat, m.entrees.forecastFinAnnee, m.entrees.budgetAnnuel], [70, 420, 350]);
  });

  test('landing: one line without its first amount, or no budget in the year, is not computable', () => {
    const actual = () => 0;
    assert.equal(landingGap([row('loyer', '2026-01', 100, null)], { year: 2026, currentMonth: '2026-12', actual }).raison, 'noInitial');
    assert.equal(landingGap([row('loyer', '2025-01', 100, 100)], { year: 2026, currentMonth: '2026-12', actual }).raison, 'noBudget');
  });

  test('dashboard bundle: the real spending comes from the purchase invoices of the family, excluding tax, net of credit notes', () => {
    const documents = [
      { id: 'a', kind: 'purchase', category: 'loyer', issuedAt: '2026-01-10T00:00:00Z', amountExcl: 150 },
      { id: 'b', kind: 'purchase', category: 'loyer', issuedAt: '2026-01-20T00:00:00Z', amountExcl: 20 },
      { id: 'c', kind: 'purchase', category: 'autre', issuedAt: '2026-01-20T00:00:00Z', amountExcl: 999 },
    ];
    const creditNotesOf = (d) => (d.id === 'a' ? [{ amountExcl: 50 }] : []);
    const rows = [row('loyer', '2026-01', 100, 100)];
    const out = budgetMeasures({ rows, documents, creditNotesOf, year: 2026, month: '2026-01', now: new Date('2026-12-22T10:00:00Z') });
    // January spent 150 − 50 + 20 = 120 against a first budget of 100.
    assert.deepEqual([out.ecartAtterrissage.resultat, out.variationMois.resultat], [20, 0]);
  });
});
