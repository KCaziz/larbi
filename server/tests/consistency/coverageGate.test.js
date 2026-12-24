import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// SRV-0071 / SRV-0162 (2026-12-24): « couverture et recette ». The coverage run fails under its thresholds, and
// « npm run recette » chains coverage, the browser journeys and the publication of the test sets. Removing a threshold
// or the recette is a decision, not an accident: this test says so.
const scripts = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).scripts;

describe('coverage gate and recette', () => {
  test('the coverage run carries its thresholds, and the recette chains coverage, journeys and test sets', () => {
    for (const flag of ['--test-coverage-lines=', '--test-coverage-functions=', '--test-coverage-branches=']) assert.ok(scripts['test:coverage'].includes(flag), flag);
    assert.match(scripts.recette, /test:coverage.*test:e2e.*test:sets/);
  });
});
