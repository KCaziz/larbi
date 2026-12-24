import '../helpers/setup-env.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// SRV-0043 (2026-12-24): « base transactionnelle ». The amounts of loans and campaigns are DOUBLE columns holding whole
// centimes; the database itself refuses a fractional centime (migration 20270524130000_whole_centimes), whatever writes it.

let t;
before(async () => {
  t = await boot();
  await t.reset();
});
after(() => t.close());

describe('the database keeps whole centimes', () => {
  test('a loan, a loan payment, a campaign and a commitment refuse a fractional centime and accept a whole one', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
    const businessId = created.body.entreprise.id;
    const base = { businessId, kind: 'loan', lender: 'Banque', label: 'Équipement', frequency: 'monthly', startAt: new Date('2026-01-01'), endAt: new Date('2030-01-01'), createdById: owner.id };
    const refused = async (promise) => {
      await assert.rejects(promise, (err) => /constraint|CONSTRAINT|check/i.test(String(err?.message ?? err)));
    };
    await refused(t.prisma.finBusinessLoan.create({ data: { ...base, principal: 100_000.5, outstanding: 100_000, installment: 2_000 } }));
    const loan = await t.prisma.finBusinessLoan.create({ data: { ...base, principal: 100_000, outstanding: 100_000, installment: 2_000 } });
    await refused(t.prisma.finBusinessLoan.update({ where: { id: loan.id }, data: { outstanding: { decrement: 0.25 } } }));
    await refused(t.prisma.finBusinessLoanPayment.create({ data: { loanId: loan.id, businessId, paidAt: new Date('2026-02-01'), amount: 2_000, principalPart: 1_500.4, createdById: owner.id } }));
    await t.prisma.finBusinessLoanPayment.create({ data: { loanId: loan.id, businessId, paidAt: new Date('2026-02-01'), amount: 2_000, principalPart: null, createdById: owner.id } });
    const rows = await t.prisma.$queryRawUnsafe(
      "SELECT TABLE_NAME AS name FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'CHECK' AND CONSTRAINT_NAME LIKE 'chk\\_%whole\\_centimes'",
    );
    assert.deepEqual(rows.map((r) => r.name).sort(), ['fin_business_campaign_commitments', 'fin_business_campaigns', 'fin_business_loan_payments', 'fin_business_loans']);
  });
});
