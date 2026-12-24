import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { marginsOf } from '../../src/services/finMargins.service.js';

// TST-00109 and TST-00118 (2026-12-24) — the margin by product and by client, figures computed by hand.
const d = (s) => new Date(s);
const moves = [
  { id: 'L1', itemId: 'P1', kind: 'in', quantity: 100, totalCost: 50_000, movedAt: d('2026-10-01') }, // 500 DA a unit
  { id: 'L2', itemId: 'P2', kind: 'in', quantity: 10, totalCost: 80_000, movedAt: d('2026-10-01') }, // 8 000 DA a unit
  { id: 'O1', itemId: 'P1', kind: 'out', quantity: 20, lotId: 'L1', documentId: 'F1', movedAt: d('2026-11-01') },
  { id: 'O2', itemId: 'P2', kind: 'out', quantity: 5, lotId: 'L2', documentId: 'F1', movedAt: d('2026-11-01') },
  { id: 'O3', itemId: 'P1', kind: 'out', quantity: 40, lotId: 'L1', documentId: 'F2', movedAt: d('2026-11-05') },
];
const items = [{ id: 'P1', name: 'Farine' }, { id: 'P2', name: 'Four' }];
const contacts = [{ id: 'C1', name: 'Boulangerie A' }, { id: 'C2', name: 'Grand magasin B' }];
const invoices = [
  { id: 'F1', contactId: 'C1', amountExcl: 80_000, lines: [{ itemId: 'P1', amount: 20_000 }, { itemId: 'P2', amount: 60_000 }] },
  { id: 'F2', contactId: 'C2', amountExcl: 200_000, lines: [{ itemId: 'P1', amount: 24_000 }, { itemId: null, amount: 176_000 }] },
];

describe('the margin by product and by client', () => {
  const m = marginsOf({ invoices, moves, items, contacts });
  test('a product: sales less the cost of the lots drawn', () => {
    const farine = m.produits.find((p) => p.id === 'P1');
    // Sold 20 + 40 units: revenue 44 000; cost 60 × 500 = 30 000; margin 14 000 = 31.82 %.
    assert.deepEqual([farine.chiffreAffaires, farine.cout, farine.marge, farine.tauxMarge], [44_000, 30_000, 14_000, 0.3182]);
    const four = m.produits.find((p) => p.id === 'P2');
    // 5 units at 8 000 = 40 000 of cost against 60 000: margin 20 000 = 33.33 %.
    assert.deepEqual([four.cout, four.marge, four.tauxMarge], [40_000, 20_000, 0.3333]);
  });
  test('a client: the margin is read on the goods only; the big seller with the thin margin is flagged', () => {
    const a = m.clients.find((c) => c.id === 'C1');
    // Goods 80 000, cost 10 000 + 40 000 = 50 000; margin 30 000 = 37.5 %.
    assert.deepEqual([a.chiffreAffaires, a.marge, a.tauxMarge, a.grosCaFaibleMarge], [80_000, 30_000, 0.375, false]);
    const b = m.clients.find((c) => c.id === 'C2');
    // Goods 24 000, cost 40 × 500 = 20 000; margin 4 000 = 16.67 %; revenue 200 000 is above the mean of 140 000.
    assert.deepEqual([b.chiffreAffaires, b.chiffreAffairesMarchandises, b.marge, b.tauxMarge, b.grosCaFaibleMarge], [200_000, 24_000, 4_000, 0.1667, true]);
    assert.equal(m.tauxMargeGlobal, 0.3269); // (30 000 + 4 000) / (80 000 + 24 000)
  });
  test('an unknown lot cost leaves the product and the client not computed, never a 100 % margin', () => {
    const unknown = marginsOf({ invoices: [invoices[0]], moves: [{ ...moves[0], totalCost: null }, ...moves.slice(1)], items, contacts });
    assert.equal(unknown.produits.find((p) => p.id === 'P1').marge, null);
    assert.equal(unknown.clients[0].tauxMarge, null);
  });
});
