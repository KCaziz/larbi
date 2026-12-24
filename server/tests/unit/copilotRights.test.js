import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INTENT_RIGHT, REQUIRED_FIELDS, needing, rightOf } from '../../src/services/finCopilotMore.service.js';
import { PERMISSIONS } from '../../src/constants/finOrganization.js';

// CAL-0493, CAL-0494, BOT-033, BOT-040, BOT-041 (2026-12-24).
test('every right named by an intent exists, and the HR manager reaches payroll and leave without reading the finances', () => {
  for (const [intent, right] of Object.entries(INTENT_RIGHT)) assert.ok(PERMISSIONS[right], `${intent} → ${right}`);
  assert.equal(rightOf('goPayroll'), 'payroll.read');
  assert.equal(rightOf('earned'), 'finance.read', 'an intent with no right of its own follows the figures');
  assert.ok(PERMISSIONS['payroll.read'].includes('hr_manager'));
  assert.ok(PERMISSIONS['hr.read'].includes('hr_manager'));
  assert.ok(!PERMISSIONS['finance.read'].includes('hr_manager'));
  // a storekeeper reads stock and purchases, not the payroll
  assert.ok(!PERMISSIONS['payroll.read'].includes('storekeeper'));
  assert.ok(PERMISSIONS['stock.read'].includes('storekeeper'));
});

test('a missing field says which list and which version it follows', () => {
  const answer = needing('invoiceStatus', 'invoiceNumber', { options: ['F-1'] });
  assert.deepEqual(answer.required, ['invoiceNumber']);
  assert.equal(answer.fieldsVersion, REQUIRED_FIELDS.version);
  assert.equal(answer.needs, 'invoiceNumber');
  assert.deepEqual(answer.options, ['F-1']);
});
