import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { runFormula, FORMULAS } from '../../src/services/finFormulas.js';
import { closingDelay, progressionMeasures } from '../../src/services/finProgressionMeasures.service.js';
import { ratiosFrom } from '../../src/services/finRatios.service.js';

// R61-21 (2026-12-26): the 14 formulas the audit of the client's files found with no trace in the application.
const r = (code, entrees) => runFormula(code, entrees).resultat;

describe('R61-21 — the 14 formulas found missing by the audit', () => {
  test('all 14 are in the catalogue', () => {
    for (const id of ['0076', '0094', '0144', '0199', '0217', '0250', '0306', '0313', '0332', '0334', '0482', '0519', '0578', '0684']) {
      assert.ok(FORMULAS[`CAL-${id}`], `CAL-${id}`);
    }
  });

  test('CAL-0076 profile completeness: validated ÷ required, never above 100 %', () => {
    assert.equal(r('CAL-0076', { champsValides: 3, champsObligatoires: 4 }), 75);
    assert.equal(r('CAL-0076', { champsValides: 5, champsObligatoires: 4 }), null);
    assert.equal(r('CAL-0076', { champsValides: 0, champsObligatoires: 0 }), null);
    assert.deepEqual(runFormula('CAL-0076', { champsValides: 3 }).manquantes, ['champsObligatoires']);
  });

  test('CAL-0094 weighted progress index, weights of the client', () => {
    const all = { f74: 1, f75: 1, f76: 1, f77: 1, f78: 1, f79: 1 };
    assert.equal(r('CAL-0094', all), 1);
    assert.equal(r('CAL-0094', { ...all, f74: 0, f78: 0 }), 0.7);
    assert.equal(r('CAL-0094', { ...all, f79: 1.5 }), null);
  });

  test('CAL-0144 cash after financing', () => {
    assert.equal(r('CAL-0144', { cashBase: 100_000, decaissementFinancement: 500_000, echeances: 20_000, coutInitial: 450_000 }), 130_000);
  });

  test('CAL-0199 cash freed by a lower DSO', () => {
    assert.equal(r('CAL-0199', { caCredit: 3_650_000, joursPeriode: 365, joursGagnes: 10 }), 100_000);
    assert.equal(r('CAL-0199', { caCredit: 3_650_000, joursPeriode: 0, joursGagnes: 10 }), null);
  });

  test('CAL-0217 average closing delay', () => {
    assert.equal(r('CAL-0217', { delaisJours: [10, 20, 0] }), 10);
    assert.equal(runFormula('CAL-0217', { delaisJours: [] }).resultat, null);
  });

  test('CAL-0250, 0306, 0313, 0482: products and shares', () => {
    assert.equal(r('CAL-0250', { joursNonPris: 12, coutJournalier: 2_500 }), 30_000);
    assert.equal(r('CAL-0306', { montantConfirme: 1_500_000, cible: 2_000_000 }), 0.75);
    assert.equal(r('CAL-0313', { affectes: 8, eligibles: 10 }), 80);
    assert.equal(r('CAL-0313', { affectes: 11, eligibles: 10 }), null);
    assert.equal(r('CAL-0482', { projetsAtteignantJalon: 3, projetsSuivis: 12 }), 25);
  });

  test('CAL-0332 fixed-cost coverage in months, 0334 cash after provisions', () => {
    assert.equal(r('CAL-0332', { tresorerieLibre: 600_000, chargesFixesMensuelles: 200_000 }), 3);
    assert.equal(r('CAL-0332', { tresorerieLibre: -50_000, chargesFixesMensuelles: 200_000 }), 0);
    assert.equal(r('CAL-0332', { tresorerieLibre: 600_000, chargesFixesMensuelles: 0 }), null);
    assert.equal(r('CAL-0334', { cashLibre: 500_000, provisions: [120_000, 30_000] }), 350_000);
  });

  test('CAL-0519 weighted scenario cash: an expected value', () => {
    assert.equal(r('CAL-0519', { cashInitial: 100_000, flux: [{ probabilite: 0.5, montant: 200_000 }, { probabilite: 1, montant: -50_000 }] }), 150_000);
    assert.equal(r('CAL-0519', { cashInitial: 100_000, flux: [{ probabilite: 1.2, montant: 1 }] }), null);
  });

  test('CAL-0578 net debt ÷ EBITDA, EBITDA ≤ 0 is not computable', () => {
    assert.equal(r('CAL-0578', { detteFinanciere: 900_000, cash: 300_000, ebitda: 200_000 }), 3);
    assert.equal(r('CAL-0578', { detteFinanciere: 900_000, cash: 300_000, ebitda: 0 }), null);
  });

  test('CAL-0684 GRR capped at 100 %, expansion never counts', () => {
    assert.equal(r('CAL-0684', { mrrDebut: 1_000, contraction: 50, churn: 100 }), 85);
    assert.equal(r('CAL-0684', { mrrDebut: 0, contraction: 0, churn: 0 }), null);
  });
});

describe('R61-21 — wired to the screens', () => {
  test('closing delay: days after the end of the month, a closing before the end counts 0', () => {
    const m = closingDelay([
      { period: '2026-10', closedAt: '2026-11-11T09:00:00Z' },
      { period: '2026-11', closedAt: '2026-12-21T09:00:00Z' },
      { period: '2026-12', closedAt: '2026-12-28T09:00:00Z' },
    ]);
    assert.equal(m.resultat, 10);
    assert.equal(m.entrees.clotures, 3);
    assert.equal(closingDelay([]).raison, 'noDatedClosing');
  });

  test('the progression measures keep accepting the closed months as text', () => {
    const now = new Date('2026-12-26T12:00:00Z');
    const m = progressionMeasures({ createdAt: '2026-10-01', closedPeriods: ['2026-10', { period: '2026-11', closedAt: '2026-12-05T00:00:00Z' }], now });
    assert.equal(m.discipline.entrees.cloturesFaites, 2);
    assert.equal(m.cloture.resultat, 4);
  });

  test('net debt ÷ EBITDA ratio, negative when cash exceeds borrowings', () => {
    const figures = { borrowings: 900, netDebt: 600, ebitda: 200, cash: 300 };
    const by = (f) => ratiosFrom(f, 365).find((x) => x.id === 'netDebtToEbitda');
    assert.equal(by(figures).value, 3);
    assert.equal(by({ ...figures, netDebt: -100 }).value, -0.5);
    assert.equal(by({ ...figures, ebitda: 0 }).reason, 'denominatorNotPositive');
  });
});
