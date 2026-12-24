import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formulaVersions } from '../../src/services/finClosing.service.js';
import { BUSINESS_FORMULAS } from '../../src/constants/finBusiness.js';

// SRV-0031, SRV-0146 (2026-12-24): a closed year keeps the version of each formula it was computed with.
test('every formula of the catalogue has its version in the snapshot', () => {
  const versions = formulaVersions();
  assert.equal(Object.keys(versions).length, BUSINESS_FORMULAS.length);
  for (const f of BUSINESS_FORMULAS) assert.ok(Number.isInteger(versions[f.id]) && versions[f.id] >= 1, f.id);
  assert.equal(versions.E164, 1);
});
