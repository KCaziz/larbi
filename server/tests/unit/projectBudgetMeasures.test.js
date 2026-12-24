import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectView } from '../../src/services/finDiasporaView.service.js';

// MES-0076… MES-0124 (2026-12-24): the budget measures of a project.
const now = new Date('2026-12-24T10:00:00Z');
const project = (extra = {}) => ({ currency: 'DZD', budget: 1000000, fundsConfirmed: 0, budgetApprovedAt: new Date('2026-01-10'), expectedRevenue: 1500000, remainingToDo: 100000,
  baseline: { version: 2, budget: 1000000, historique: [{ version: 1, budget: 800000 }] }, ...extra });
const expense = (amount, stage, status = 'validated') => ({ amount, currency: 'DZD', rate: null, status, stage });

test('available to commit = approved budget - realised - committed', () => {
  const v = projectView({ project: project(), expenses: [expense(300000, 'invoiced'), expense(200000, 'committed')], milestones: [], now });
  assert.equal(v.disponibleAEngager.resultat, 500000);
});

test('budget variation = revised - first frozen version; unknown without an approved budget', () => {
  assert.equal(projectView({ project: project(), expenses: [], milestones: [], now }).variationBudget.resultat, 200000);
  assert.equal(projectView({ project: project({ budgetApprovedAt: null }), expenses: [], milestones: [], now }).variationBudget.resultat, null);
});

test('margin at completion = (revenue - final cost) / revenue', () => {
  const v = projectView({ project: project(), expenses: [expense(600000, 'invoiced'), expense(100000, 'committed')], milestones: [], now });
  // final cost 600000 + 100000 + 100000 = 800000 -> (1500000-800000)/1500000
  assert.equal(v.margeATerminaison.resultat, 0.4667);
  assert.equal(projectView({ project: project({ expectedRevenue: null }), expenses: [], milestones: [], now }).margeATerminaison.resultat, null);
});

test('milestones on time and execution delay', () => {
  const ms = [
    { id: 'a', weight: 40, status: 'accepted', dueAt: new Date('2026-06-30'), decidedAt: new Date('2026-06-20') },
    { id: 'b', weight: 30, status: 'accepted', dueAt: new Date('2026-07-31'), decidedAt: new Date('2026-08-15') },
    { id: 'c', weight: 30, status: 'planned', dueAt: new Date('2026-09-30'), decidedAt: null },
    { id: 'd', weight: 0, status: 'planned', dueAt: new Date('2027-03-31'), decidedAt: null },
  ];
  const v = projectView({ project: project(), expenses: [], milestones: ms, now });
  assert.equal(v.jalonsATemps.resultat, 0.5);
  // overdue: a, b, c (d is not due yet) — one of three not accepted
  assert.equal(v.indiceRetard.resultat, 0.3333);
  const none = projectView({ project: project(), expenses: [], milestones: [], now });
  assert.equal(none.jalonsATemps.resultat, null);
  assert.equal(none.indiceRetard.resultat, null);
});
