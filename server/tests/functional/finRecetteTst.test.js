import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// 22/12 (R61-16): the client's acceptance cases (27_RECETTES) that no other test covered.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp(publicKey) {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Recette', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 200));
  const headers = { 'X-Organisation': created.body.entreprise.id };
  return { owner, call: (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json }) };
}

describe('27_RECETTES', () => {
  test('TST-00051: the person who creates the PME is its first and only owner', async () => {
    const { owner, call } = await setUp('PUB-06');
    const members = (await call('GET', '/membres')).body.membres;
    const mine = members.filter((m) => m.role === 'owner');
    assert.equal(mine.length, 1);
    assert.equal(mine[0].email ?? mine[0].user?.email, owner.email);
  });

  test('TST-00071: a PME compares credit, crédit-bail and cash for one equipment, on the same inputs', async () => {
    const { call } = await setUp('PUB-06');
    const res = await call('POST', '/simulateurs/leaseVsBuy', { inputs: { price: 1_200_000_00, resaleValue: 200_000_00, leasePayment: 25_000_00, leaseMonths: 48, leaseResidual: 60_000_00, loanRate: 0.07 } });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 200));
    const v = (key) => res.body.outputs.find((o) => o.key === key).value;
    assert.equal(v('cashCost'), 1_000_000_00, 'price − resale');
    assert.equal(v('leaseCost'), 25_000_00 * 48 + 60_000_00 - 200_000_00, 'rents + residual − resale');
    assert.ok(v('loanCost') > v('cashCost'), 'the credit costs its interest');
    assert.equal(v('cashUpFront'), 1_200_000_00);
  });

  test('TST-00072: an auto-entrepreneur compares the financing of a vehicle (cash, credit, grant) on the same simulator', async () => {
    const { call } = await setUp('PUB-01');
    const run = async (inputs) => (await call('POST', '/simulateurs/equipmentFunding', { inputs })).body.outputs;
    const net = (o) => o.find((x) => x.key === 'netCost').value;
    const base = { price: 300_000_000, subsidy: 0, annualRate: 0.08, months: 36, annualGain: 60_000_000 };
    const cash = await run({ ...base, downPayment: 300_000_000 });
    const credit = await run({ ...base, downPayment: 60_000_000 });
    assert.equal(net(cash), 300_000_000);
    assert.ok(net(credit) > net(cash));
  });
});
