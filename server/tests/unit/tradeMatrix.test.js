import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countryRisk, tradeMatrix } from '../../src/utils/tradeMatrix.js';

// CAL-0620 (2026-12-24): the comparative matrix of the international operations.
const now = new Date('2026-12-24T10:00:00Z');
const op = (id, country, extra = {}) => ({ id, label: id, country, currency: 'EUR', status: 'open', plannedAt: null, counterparty: { id: `c-${id}`, name: `Contrepartie ${id}` }, ...extra });

test('the risk of a country is the worst the register says; an unknown country is unknown, never none', () => {
  assert.equal(countryRisk({ fatf: 'call_action', euListed: true }), 'call_action');
  assert.equal(countryRisk({ fatf: 'grey', euListed: false }), 'grey');
  assert.equal(countryRisk({ fatf: 'none', euListed: true }), 'eu_listed');
  assert.equal(countryRisk({ fatf: 'none', euListed: false }), 'none');
  assert.equal(countryRisk(undefined), 'unknown');
});

test('one cell per country and instrument, the worst risk first; a risky country with no instrument is to watch', () => {
  const view = tradeMatrix({
    operations: [op('a', 'ES'), op('b', 'VN', { plannedAt: '2026-12-14' }), op('c', 'VN'), op('d', 'ES', { status: 'closed' })],
    bankItems: [{ operationId: 'a', kind: 'documentary_credit', status: 'issued' }, { operationId: 'c', kind: 'bank_guarantee', status: 'requested' }],
    countries: { ES: { fatf: 'none', euListed: false }, VN: { fatf: 'grey', euListed: false } },
    now,
  });
  assert.equal(view.matrix.length, 2);
  assert.deepEqual([view.matrix[0].country, view.matrix[0].instrument, view.matrix[0].operations, view.matrix[0].risk], ['VN', 'none', 2, 'grey']);
  assert.equal(view.matrix[0].maxDelayDays, 10);
  assert.deepEqual([view.matrix[1].country, view.matrix[1].instrument], ['ES', 'documentary_credit']);
  // a requested guarantee is not an instrument yet; the closed operation is out of the matrix
  assert.deepEqual(view.watch.map((w) => w.id).sort(), ['b', 'c']);
});

test('nothing: an empty matrix, not an invented one', () => {
  const view = tradeMatrix({ operations: [], now });
  assert.deepEqual(view, { rows: [], matrix: [], watch: [] });
});
