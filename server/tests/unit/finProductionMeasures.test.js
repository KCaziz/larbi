import '../helpers/setup-env.js';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { executionDelay, materialYield, monthlyMaterialYield } from '../../src/services/finProductionMeasures.service.js';

// R61-6 (2026-12-22) — the industrial measures (MES), worked by hand.

const NOW = new Date('2026-12-22T10:00:00Z');
const FROM = new Date('2026-11-01T00:00:00Z');
const TO = new Date('2026-12-01T00:00:00Z');

describe('R61-6 — industrial measures worked by hand', () => {
  test('material yield (CAL-0204): 90 kg good for 100 kg of material = 0.9', () => {
    const m = materialYield({ quantiteBonne: 90, unite: 'kg', consommations: [{ consomme: 60, unite: 'kg' }, { consomme: 40, unite: 'kg' }] });
    assert.deepEqual([m.resultat, m.unite, m.raison], [0.9, 'ratio', null]);
  });

  test('material yield: other units, nothing consumed or an order not done are not computable, never 0', () => {
    assert.equal(materialYield({ quantiteBonne: 90, unite: 'paquet', consommations: [{ consomme: 100, unite: 'kg' }] }).raison, 'unitsDiffer');
    assert.equal(materialYield({ quantiteBonne: 90, unite: 'kg', consommations: [{ consomme: 60, unite: 'kg' }, { consomme: 40, unite: 'g' }] }).raison, 'unitsDiffer');
    assert.equal(materialYield({ quantiteBonne: 90, unite: 'kg', consommations: [] }).raison, 'noConsumption');
    assert.equal(materialYield({ quantiteBonne: null, unite: 'kg', consommations: [{ consomme: 10, unite: 'kg' }], termine: false }).raison, 'notDone');
    // A good quantity of 0 is a real answer: 0 % yield.
    assert.equal(materialYield({ quantiteBonne: 0, unite: 'kg', consommations: [{ consomme: 10, unite: 'kg' }] }).resultat, 0);
  });

  test('monthly yield: (90 + 45) good for (100 + 50) consumed = 0.9; mixed units are not computable', () => {
    const order = (good, used, unite = 'kg') => ({ statut: 'done', unite, rendementMatiere: materialYield({ quantiteBonne: good, unite, consommations: [{ consomme: used, unite }] }) });
    assert.equal(monthlyMaterialYield([order(90, 100), order(45, 50)]).resultat, 0.9);
    assert.equal(monthlyMaterialYield([order(90, 100), order(45, 50, 'paquet')]).raison, 'unitsDiffer');
    assert.equal(monthlyMaterialYield([]).raison, 'notDone');
  });

  test('execution delay (CAL-0134): 4 orders due in November, 1 not done = 0.25; cancelled and not-yet-due ones do not count', () => {
    const o = (statut, finPrevue) => ({ statut, finPrevue });
    const orders = [o('done', '2026-11-05'), o('done', '2026-11-12'), o('done', '2026-11-20'), o('running', '2026-11-25'), o('cancelled', '2026-11-10'), o('planned', '2026-12-05')];
    const m = executionDelay(orders, { from: FROM, to: TO, now: NOW });
    assert.deepEqual([m.resultat, m.entrees.tachesEchuesNonValidees, m.entrees.tachesExigibles], [0.25, 1, 4]);
    // Seen from 15 November the order of the 25th is not due yet: 3 due, none late = 0 (a real answer: nothing is late).
    assert.equal(executionDelay(orders, { from: FROM, to: TO, now: new Date('2026-11-15T00:00:00Z') }).resultat, 0);
    // Nothing due in the period: not computable, never 0 %.
    const none = executionDelay([o('planned', '2026-12-05')], { from: FROM, to: TO, now: NOW });
    assert.deepEqual([none.resultat, none.raison], [null, 'noDueOrder']);
  });
});
