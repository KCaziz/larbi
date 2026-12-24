import '../helpers/setup-env.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { impactOn } from '../../src/services/finRegWatch.service.js';

// CAL-0487 (2026-12-24): the conditions of a rule are checked one by one.
const rule = (conditions, extra = {}) => ({ publics: [], wilayas: [], conditions, ...extra });
const business = { publicKey: 'PUB-06', wilaya: '16', taxRegime: 'reel', ibsActivity: 'production', headcount: 12 };

test('a rule with no condition concerns whoever its public and wilaya reach', () => {
  assert.equal(impactOn(rule(null), business), 'concerned');
  assert.equal(impactOn(rule({}), business), 'concerned');
});

test('the tax regime: listed, concerned; not listed, not concerned; undeclared, indeterminate', () => {
  assert.equal(impactOn(rule({ regimes: ['reel', 'bnc'] }), business), 'concerned');
  assert.equal(impactOn(rule({ regimes: ['ifu'] }), business), null);
  assert.equal(impactOn(rule({ regimes: ['ifu'] }), { ...business, taxRegime: null }), 'indeterminate');
});

test('the IBS activity, one by one', () => {
  assert.equal(impactOn(rule({ activities: ['production'] }), business), 'concerned');
  assert.equal(impactOn(rule({ activities: ['btph_tourisme'] }), business), null);
  assert.equal(impactOn(rule({ activities: ['production'] }), { ...business, ibsActivity: null }), 'indeterminate');
});

test('the headcount: inside the bounds, concerned; outside, not; unknown, indeterminate; bounds are inclusive', () => {
  assert.equal(impactOn(rule({ minHeadcount: 10 }), business), 'concerned');
  assert.equal(impactOn(rule({ minHeadcount: 12, maxHeadcount: 12 }), business), 'concerned');
  assert.equal(impactOn(rule({ minHeadcount: 20 }), business), null);
  assert.equal(impactOn(rule({ maxHeadcount: 9 }), business), null);
  assert.equal(impactOn(rule({ minHeadcount: 10 }), { ...business, headcount: undefined }), 'indeterminate');
});

test('a closed condition wins over an open one: the public out, the rest does not matter', () => {
  assert.equal(impactOn(rule({ regimes: ['ifu'] }, { publics: ['PUB-02'] }), business), null);
  assert.equal(impactOn(rule({ regimes: ['reel'], minHeadcount: 50 }), business), null);
});
