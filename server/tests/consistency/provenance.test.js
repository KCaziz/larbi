import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { PROVENANCES, PROVENANCE_MAP, PROVENANCE_VOCABULARIES, provenanceOf } from '../../src/constants/finProvenance.js';

// SRV-0092 (2026-12-24): one provenance vocabulary over every module's own words.
describe('uniform provenance', () => {
  test('every word of every vocabulary has its uniform provenance, and only the four words are used', () => {
    for (const [name, words] of Object.entries(PROVENANCE_VOCABULARIES)) {
      for (const word of words) assert.ok(word in PROVENANCE_MAP[name], `${name}.${word} has no provenance`);
      for (const value of Object.values(PROVENANCE_MAP[name])) assert.ok(value === null || PROVENANCES.includes(value), `${name}: ${value}`);
    }
  });

  test('a check wins, a simulation has none, then the source, then the status', () => {
    assert.equal(provenanceOf({ source: 'manual', status: 'official' }), 'verifie');
    assert.equal(provenanceOf({ source: 'imported', status: 'fictional' }), null);
    assert.equal(provenanceOf({ source: 'document', status: 'real' }), 'importe');
    assert.equal(provenanceOf({ status: 'computed' }), 'calcule');
    assert.equal(provenanceOf({ valuationMode: 'estimated' }), 'calcule');
    assert.equal(provenanceOf({}), undefined);
  });
});
