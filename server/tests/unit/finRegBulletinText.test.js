import '../helpers/setup-env.js';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mailText } from '../../src/services/finRegWatch.service.js';

// R60-54 (MES-0649, ECR-0298): the bulletin sent says how old the check of each official source is.
const now = new Date('2026-12-23T10:00:00Z');
const rule = (source) => ({ title: 'Règle', reference: 'LF 2026', article: null, effectiveFrom: new Date('2026-01-01'), effectiveTo: null, summary: 'Résumé', sourceUrl: null, source });

describe('R60-54 — age of the source in the bulletin', () => {
  test('checked 10 days ago, within its frequency', () => {
    const text = mailText([rule({ url: 'https://exemple.dz', lastCheckedAt: new Date('2026-12-13T09:00:00Z'), frequencyDays: 30 })], null, now);
    assert.match(text, /Source vérifiée il y a 10 jours \(le /);
    assert.doesNotMatch(text, /à revérifier/);
  });
  test('out of date by its own frequency', () => {
    const text = mailText([rule({ url: null, lastCheckedAt: new Date('2026-10-01T09:00:00Z'), frequencyDays: 30 })], null, now);
    assert.match(text, /à revérifier : fréquence de contrôle dépassée/);
  });
  test('never checked says so; a rule without a loaded source adds nothing', () => {
    assert.match(mailText([rule({ url: null, lastCheckedAt: null, frequencyDays: 30 })], null, now), /jamais vérifiée/);
    assert.doesNotMatch(mailText([rule(undefined)], null, now), /Source vérifiée|jamais vérifiée/);
  });
});
