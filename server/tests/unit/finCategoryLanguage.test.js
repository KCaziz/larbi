import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { translateCategories } from '../../src/middleware/categoryLanguage.js';
import { CATEGORY_NAMES } from '../../src/constants/finCategoryNames.js';

// 2026-12-03: the official categories in English and Arabic — and never a name
// the person typed (an edit form would save it back translated).
const en = CATEGORY_NAMES.en;

describe('official category names in the reading language', () => {
  test('a category, a breakdown line, an envelope, a picker family, the groups', () => {
    const body = {
      groups: [{ code: 'fixed', label: 'Dépenses fixes / obligatoires', categories: [{ id: 'c', key: 'fixed.loyer', family: 'fixed', label: 'Loyer', group: 'Logement', icon: '🏠' }] }],
      repartition: [{ categoryId: 'c', total: 100, label: 'Courses alimentaires', group: 'Alimentation' }],
      enveloppes: [{ id: 'e', categoryId: 'c', categoryGroup: 'Logement', prevu: 1, reel: 0, label: 'Loyer' }],
      transactions: [{ id: 't', kind: 'expense', value: 5, note: 'Loyer', category: { label: 'Loyer', icon: '🏠' } }],
    };
    const out = translateCategories(body, en);
    assert.equal(out.groups[0].label, 'Fixed / mandatory expenses');
    assert.equal(out.groups[0].categories[0].label, 'Rent');
    assert.equal(out.groups[0].categories[0].group, 'Housing');
    assert.equal(out.repartition[0].label, 'Food shopping');
    assert.equal(out.enveloppes[0].label, 'Rent');
    assert.equal(out.enveloppes[0].categoryGroup, 'Housing');
    assert.equal(out.transactions[0].category.label, 'Rent');
    assert.equal(out.transactions[0].note, 'Loyer', 'a note the person typed stays as typed');
  });

  test('never a name the person typed: a goal, a recurrence, an account, a budget', () => {
    const body = {
      goal: { id: 'g', label: 'Voyage', target: 100, categoryId: 'c' },
      recurrence: { id: 'r', label: 'Loyer', kind: 'expense', value: 10, frequency: 'mensuel', categoryId: 'c' },
      account: { id: 'a', label: 'Épargne', type: 'AC-04' },
      budget: { id: 'b', label: 'Courses' },
    };
    assert.deepEqual(translateCategories(body, en), body);
  });

  test('every official label has an English and an Arabic name', () => {
    assert.equal(Object.keys(CATEGORY_NAMES.en).length, Object.keys(CATEGORY_NAMES.ar).length);
    for (const name of Object.values(CATEGORY_NAMES.ar)) assert.ok(/[؀-ۿ]/.test(name), name);
  });
});
