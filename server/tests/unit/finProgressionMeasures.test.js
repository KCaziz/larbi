import '../helpers/setup-env.js';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { dueMonths, progressionMeasures } from '../../src/services/finProgressionMeasures.service.js';

// R61-8 (2026-12-22) — the progression of the management capabilities (MES), worked by hand.

const NOW = new Date('2026-12-22T10:00:00Z');
const at = (iso) => new Date(`${iso}T08:00:00Z`);

describe('R61-8 — progression measures worked by hand', () => {
  test('closings (CAL-0153): created in June, June to November are due (6), the current month is not; 3 closed = 0.5', () => {
    assert.deepEqual(dueMonths({ createdAt: at('2026-06-15'), now: NOW }), ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
    const m = progressionMeasures({ createdAt: at('2026-06-15'), closedPeriods: ['2026-06', '2026-07', '2026-09', '2026-12'], now: NOW }).discipline;
    // December is closed in advance: it is not due, so it does not count in the 3.
    assert.deepEqual([m.resultat, m.entrees.cloturesFaites, m.entrees.cloturesDues], [0.5, 3, 6]);
  });

  test('closings: an old organisation counts the last 12 months only; one created this month has nothing due, never 0', () => {
    assert.equal(dueMonths({ createdAt: at('2024-01-10'), now: NOW }).length, 12);
    const none = progressionMeasures({ createdAt: at('2026-12-02'), now: NOW }).discipline;
    assert.deepEqual([none.resultat, none.raison], [null, 'noClosingDue']);
  });

  test('actions (CAL-0154): 4 due (on time, late, open and past, due today), one finished by its date = 0.25; not-due, cancelled, undated are out', () => {
    const actions = [
      { status: 'done', dueAt: at('2026-11-10'), doneAt: at('2026-11-09') },
      { status: 'done', dueAt: at('2026-11-10'), doneAt: at('2026-11-12') },
      { status: 'open', dueAt: at('2026-12-01'), doneAt: null },
      { status: 'open', dueAt: at('2026-12-22'), doneAt: null },
      { status: 'open', dueAt: at('2027-01-05'), doneAt: null },
      { status: 'cancelled', dueAt: at('2026-11-20'), doneAt: null },
      { status: 'open', dueAt: null, doneAt: null },
    ];
    const m = progressionMeasures({ createdAt: at('2026-01-01'), actions, now: NOW }).actions;
    assert.deepEqual([m.resultat, m.entrees.actionsTerminees, m.entrees.actionsPrevues], [0.25, 1, 4]);
    assert.equal(progressionMeasures({ createdAt: at('2026-01-01'), actions: [], now: NOW }).actions.raison, 'noActionDue');
  });

  test('projects (CAL-0155): only ACCEPTED milestones count; declared, rejected and planned ones do not; 1 of 3 due = 0.333', () => {
    const milestones = [
      { status: 'accepted', dueAt: at('2026-10-01') },
      { status: 'declared', dueAt: at('2026-11-01') },
      { status: 'rejected', dueAt: at('2026-09-01') },
      { status: 'planned', dueAt: at('2027-03-01') },
      { status: 'accepted', dueAt: null },
    ];
    const m = progressionMeasures({ createdAt: at('2026-01-01'), milestones, now: NOW }).projets;
    assert.deepEqual([m.resultat, m.entrees.jalonsAcceptes, m.entrees.jalonsPrevus], [0.333, 1, 3]);
  });

  test('finance (CAL-0157): the objectives are the organisation\'s own ratio limits; none set = not computable, never 0', () => {
    const none = progressionMeasures({ createdAt: at('2026-01-01'), now: NOW }).finance;
    assert.deepEqual([none.resultat, none.raison], [null, 'noObjectiveSet']);
    const two = progressionMeasures({ createdAt: at('2026-01-01'), objectives: { objectifsAtteints: 1, objectifsExigibles: 2 }, now: NOW }).finance;
    assert.deepEqual([two.resultat, two.raison, two.entrees.objectifsAtteints, two.entrees.objectifsExigibles], [0.5, null, 1, 2]);
  });
});
