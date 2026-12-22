import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { administrativeProgress, bankGap, informationAge, sourceAge } from '../../src/services/finFreshnessMeasures.service.js';

// R61-4 (2026-12-22) — freshness and progress measures (MES), worked by hand.

const NOW = new Date('2026-12-22T10:00:00Z');

describe('R61-4 — freshness measures worked by hand', () => {
  test('age of an information (CAL-0078): collected 01/12 → 21 whole days; today → 0; never → not computed', () => {
    assert.equal(informationAge(new Date('2026-12-01T23:59:00Z'), NOW).resultat, 21);
    assert.equal(informationAge(new Date('2026-12-22T01:00:00Z'), NOW).resultat, 0);
    const never = informationAge(null, NOW);
    assert.deepEqual([never.resultat, never.raison], [null, 'neverCollected']);
    assert.deepEqual([informationAge(new Date('2027-01-05'), NOW).resultat, informationAge(new Date('2027-01-05'), NOW).raison], [null, 'future']);
  });

  test('age of a source (CAL-0244): checked 23/10 → 60 days, out of date for a 30-day frequency; 10/12 → 12 days, up to date', () => {
    const old = sourceAge(new Date('2026-10-23'), 30, NOW);
    assert.deepEqual([old.resultat, old.perimee, old.entrees.frequenceJours], [60, true, 30]);
    const recent = sourceAge(new Date('2026-12-10'), 30, NOW);
    assert.deepEqual([recent.resultat, recent.perimee], [12, false]);
    assert.equal(sourceAge(new Date('2026-11-22'), 30, NOW).perimee, false, '30 days exactly is still within the frequency');
  });

  test('a source never checked is out of date; without a frequency there is nothing to compare with', () => {
    const never = sourceAge(null, 30, NOW);
    assert.deepEqual([never.resultat, never.raison, never.perimee], [null, 'neverChecked', true]);
    assert.equal(sourceAge(new Date('2026-12-10'), null, NOW).perimee, null);
  });

  test('administrative progress (CAL-0079): 3 of 4 due = 75 %; nothing due is not 0 %', () => {
    assert.deepEqual([administrativeProgress(3, 4).resultat, administrativeProgress(3, 4).unite], [0.75, 'ratio']);
    assert.equal(administrativeProgress(0, 2).resultat, 0);
    const none = administrativeProgress(0, 0);
    assert.deepEqual([none.resultat, none.raison], [null, 'noStepDue']);
  });

  test('bank gap (CAL-0111): statement 70 500 − platform 70 000 = 500; no check is not computed', () => {
    const gap = bankGap({ account: '512', checkedAt: new Date('2026-12-15'), statementBalance: 70_500, bookBalance: 70_000 }, 'DZD');
    assert.deepEqual([gap.resultat, gap.unite, gap.entrees], [500, 'DZD', { compte: '512', date: '2026-12-15' }]);
    assert.deepEqual([bankGap(null, 'DZD').resultat, bankGap(null, 'DZD').raison], [null, 'noCheck']);
  });
});
