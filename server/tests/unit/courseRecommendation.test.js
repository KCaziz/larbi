import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recommendCourses } from '../../src/utils/courseRecommendation.js';

// CAL-0678 (2026-12-24): the recommended courses, by profile and by level.
const f = (slug, level, forProfile = false, termine = false) => ({ slug, title: slug, level, forProfile, termine });

test('the profile first, then the level; a higher level waits for the level below', () => {
  const { recommended, locked } = recommendCourses([f('avance', 'advanced', true), f('base', 'beginner', false), f('moyen', 'intermediate', true), f('debut', 'beginner', true)]);
  assert.deepEqual(recommended.map((x) => x.slug), ['debut', 'base']);
  assert.deepEqual(locked.map((x) => [x.slug, x.requiresLevel]), [['moyen', 'beginner'], ['avance', 'intermediate']]);
});

test('finishing a beginner formation opens the intermediate ones; a finished formation is not proposed again', () => {
  const { recommended, locked } = recommendCourses([f('debut', 'beginner', true, true), f('moyen', 'intermediate', true), f('avance', 'advanced', true)]);
  assert.deepEqual(recommended.map((x) => x.slug), ['moyen']);
  assert.deepEqual(locked.map((x) => x.slug), ['avance']);
});

test('the same input always gives the same list; a formation with no level is open', () => {
  const input = [f('b', null), f('a', 'beginner'), f('c', 'beginner')];
  assert.deepEqual(recommendCourses(input).recommended.map((x) => x.slug), ['a', 'b', 'c']);
  assert.deepEqual(recommendCourses([...input].reverse()).recommended.map((x) => x.slug), ['a', 'b', 'c']);
});
