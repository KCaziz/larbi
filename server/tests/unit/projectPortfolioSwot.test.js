import { test } from 'node:test';
import assert from 'node:assert/strict';
import { portfolioSwot } from '../../src/utils/projectPortfolioSwot.js';

// MOD03 (2026-12-24): the SWOT of the portfolio.
const item = (id, category, label, confirmed) => ({ id, category, label, confirmed });

test('gathers by category, confirmed apart from proposed', () => {
  const view = portfolioSwot([
    { id: 'p1', name: 'A', dossier: { swot: [item('a', 'S', 'Équipe soudée', true), item('b', 'W', 'Peu de cash', false)] } },
    { id: 'p2', name: 'B', dossier: { swot: [item('a', 'S', 'Équipe soudée', false)] } },
  ]);
  assert.deepEqual(view.byCategory.S, { total: 2, confirmed: 1, proposed: 1 });
  assert.deepEqual(view.byCategory.W, { total: 1, confirmed: 0, proposed: 1 });
  assert.deepEqual(view.byCategory.O, { total: 0, confirmed: 0, proposed: 0 });
});

test('a factor in several projects is the portfolio’s own; same wording ignoring case', () => {
  const view = portfolioSwot([
    { id: 'p1', name: 'A', dossier: { swot: [item('a', 'T', 'Change  instable', true)] } },
    { id: 'p2', name: 'B', dossier: { swot: [item('a', 'T', 'change instable', true), item('b', 'O', 'Aide', true)] } },
    { id: 'p3', name: 'C', dossier: { swot: [item('a', 'O', 'Aide', true)] } },
  ]);
  assert.equal(view.recurring.length, 2);
  assert.equal(view.recurring[0].projectCount, 2);
  // the same wording in another category is another factor
  const apart = portfolioSwot([
    { id: 'p1', name: 'A', dossier: { swot: [item('a', 'S', 'Réseau', true)] } },
    { id: 'p2', name: 'B', dossier: { swot: [item('a', 'O', 'Réseau', true)] } },
  ]);
  assert.equal(apart.recurring.length, 0);
});

test('projects with no SWOT are listed, nothing is made up', () => {
  const view = portfolioSwot([{ id: 'p1', name: 'A', dossier: null }, { id: 'p2', name: 'B', dossier: { swot: [] } }]);
  assert.equal(view.withoutSwot.length, 2);
  assert.equal(view.projectCount, 2);
  assert.deepEqual(portfolioSwot([]).recurring, []);
});
