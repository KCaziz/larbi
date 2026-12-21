import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// test.txt E2 (2026-12-22) — the comparators of the annex « CMP » that had no trace: documented offers, and FIFO against CMUP.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const today = () => new Date().toISOString().slice(0, 10);

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Sétif', currency: 'DZD', publicKey: 'PUB-09' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  return (path, json, user = owner) => t.request('POST', `/fin/entreprise/comparateurs${path}`, { user, headers: as, json });
}

describe('E2 — documented offers', () => {
  test('the cost over the period is the arithmetic of what is typed; an offer without a dated source is not ranked', async () => {
    const post = await setUp();
    const res = await post('/offres', {
      kind: 'payment', currency: 'DZD', horizonMonths: 12, units: 1000, volumeAmount: C(5_000_000),
      offers: [
        { label: 'A', setupCost: C(10_000), monthlyCost: C(2_000), commissionRate: 0.01, commitmentMonths: 24, source: 'Devis du 12/12', sourceDate: today() },
        { label: 'B', monthlyCost: 0, unitCost: C(50) },
        { label: 'C', setupCost: C(5_000), monthlyCost: C(1_000), source: 'Tarif publié', sourceDate: today() },
      ],
    });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 300));
    const [a, b, c] = res.body.offres;
    assert.equal(a.cout.total, C(10_000) + C(2_000) * 12 + C(50_000), '10 000 + 12 × 2 000 + 1 % × 5 000 000 = 84 000');
    assert.equal(b.cout.total, C(50) * 1000, '1 000 unités × 50 = 50 000');
    assert.equal(b.classable, false);
    assert.ok(b.avertissements.includes('unsourced'));
    assert.ok(a.avertissements.includes('commitmentBeyondHorizon'));
    assert.equal(c.cout.total, C(5_000) + C(1_000) * 12);
    assert.deepEqual(res.body.meilleurs.total, [2], 'only A and C are ranked: C is the lowest');
  });

  test('a cost that needs the volume stays « not computed » without it, never 0', async () => {
    const post = await setUp();
    const res = await post('/offres', { kind: 'brokers', currency: 'DZD', horizonMonths: 6, offers: [{ label: 'X', commissionRate: 0.02, source: 's', sourceDate: today() }, { label: 'Y', monthlyCost: C(100), source: 's', sourceDate: today() }] });
    assert.equal(res.status, 200);
    assert.equal(res.body.offres[0].cout.total, null);
    assert.ok(res.body.offres[0].avertissements.includes('volumeMissing'));
    assert.equal(res.body.offres[0].classable, false);
  });

  test('refusals: one offer only, five offers, an unknown kind, an unknown field', async () => {
    const post = await setUp();
    const base = { kind: 'payment', currency: 'DZD', horizonMonths: 12 };
    const one = { label: 'A', monthlyCost: 1 };
    assert.equal((await post('/offres', { ...base, offers: [one] })).status, 400);
    assert.equal((await post('/offres', { ...base, offers: [one, one, one, one, one] })).status, 400);
    assert.equal((await post('/offres', { ...base, kind: 'nothing', offers: [one, one] })).status, 400);
    assert.equal((await post('/offres', { ...base, offers: [one, { ...one, extra: 1 }] })).status, 400);
  });
});

describe('E2 — FIFO against CMUP', () => {
  test('100 at 10 then 100 at 20, 150 sold: FIFO 2 000 / 1 000, CMUP 2 250 / 750', async () => {
    const post = await setUp();
    const res = await post('/methodes-stock', { currency: 'DZD', openingQty: 100, openingUnitCost: C(10), movements: [{ type: 'in', quantity: 100, unitCost: C(20) }, { type: 'out', quantity: 150 }] });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 300));
    assert.equal(res.body.fifo.coutVentes, C(2000));
    assert.equal(res.body.fifo.stockFinalValeur, C(1000));
    assert.equal(res.body.cmup.coutUnitaireMoyen, C(15));
    assert.equal(res.body.cmup.coutVentes, C(2250));
    assert.equal(res.body.cmup.stockFinalValeur, C(750));
    assert.equal(res.body.ecart.coutVentes, C(250));
    assert.equal(res.body.fifo.coutVentes + res.body.fifo.stockFinalValeur, res.body.cmup.coutVentes + res.body.cmup.stockFinalValeur, 'same total, only the split moves');
  });

  test('more goods leaving than the stock holds is refused; an entry needs its unit cost', async () => {
    const post = await setUp();
    const over = await post('/methodes-stock', { currency: 'DZD', openingQty: 10, openingUnitCost: C(5), movements: [{ type: 'out', quantity: 11 }] });
    assert.equal(over.status, 422);
    assert.equal(over.body.error.details.reason, 'insufficientStock');
    assert.equal((await post('/methodes-stock', { currency: 'DZD', movements: [{ type: 'in', quantity: 5 }] })).status, 400);
  });
});
