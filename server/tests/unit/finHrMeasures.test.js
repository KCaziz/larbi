import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { positionKey, seniority, skillCoverage, trainingCompletion } from '../../src/services/finHrMeasures.service.js';

// R61-3 (2026-12-22) — the HR measures (MES), worked by hand.

const NOW = new Date('2026-12-22T10:00:00Z');

describe('R61-3 — HR measures worked by hand', () => {
  test('seniority (CAL-0277): entered 15/10/2023 → 1 164 days, 3 years and 2 months on 22/12/2026', () => {
    const s = seniority({ startedAt: new Date('2023-10-15') }, NOW);
    assert.deepEqual([s.resultat, s.annees, s.mois, s.unite], [1164, 3, 2, 'jours']);
  });

  test('seniority stops at the leaving date; a future entry is not computed', () => {
    const left = seniority({ startedAt: new Date('2025-01-01'), endedAt: new Date('2025-07-01') }, NOW);
    assert.deepEqual([left.resultat, left.annees, left.mois, left.entrees.arrete], [181, 0, 6, '2025-07-01']);
    const future = seniority({ startedAt: new Date('2027-01-05') }, NOW);
    assert.deepEqual([future.resultat, future.raison], [null, 'notStarted']);
  });

  test('coverage (CAL-0287) and index (CAL-0235): 2 of 3 skills reached; index (2×1 + 1×1 + 1×0,5) / 4 = 87,5 %', () => {
    const requirements = [
      { skill: 'Excel', level: 3, weight: 2 },
      { skill: 'Paie', level: 2, weight: 1 },
      { skill: 'Anglais', level: 4, weight: 1 },
    ];
    const skills = [
      { skill: 'excel', level: 4 },
      { skill: 'Paie', level: 2 },
      { skill: 'Anglais', level: 2 },
    ];
    const c = skillCoverage(skills, requirements);
    assert.equal(c.couverture.resultat, 0.667);
    assert.equal(c.indice.resultat, 0.875);
    assert.deepEqual(c.manquantes, [{ skill: 'Anglais', requis: 4, detenu: 2 }]);
  });

  test('an unheld skill counts 0; no requirement is not computed, never 0', () => {
    const c = skillCoverage([], [{ skill: 'Soudure', level: 2, weight: 1 }]);
    assert.deepEqual([c.couverture.resultat, c.indice.resultat], [0, 0]);
    const none = skillCoverage([{ skill: 'Soudure', level: 2 }], []);
    assert.deepEqual([none.couverture.resultat, none.couverture.raison, none.indice.resultat], [null, 'noRequirement', null]);
  });

  test('training completion (CAL-0288): 2 done of 3 enrolled, the cancelled one left out', () => {
    const c = trainingCompletion([{ status: 'done' }, { status: 'done' }, { status: 'planned' }, { status: 'cancelled' }]);
    assert.deepEqual([c.resultat, c.entrees], [0.667, { inscriptions: 3, terminees: 2 }]);
    assert.deepEqual([trainingCompletion([{ status: 'cancelled' }]).resultat, trainingCompletion([]).raison], [null, 'noTraining']);
  });

  test('a position is matched whatever its case and spaces', () => {
    assert.equal(positionKey('  Agent   de Saisie '), 'agent de saisie');
  });
});
