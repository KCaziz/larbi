import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R29 (2026-12-03, the tester): « j'ai déclaré une récurrence puis un revenu
// Salaire : deux occurrences de salaire. Il faut unifier les sources de revenus ».

let t;
let user;
before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  user = await t.adult({ name: 'Revenus R29' });
});
after(() => t.close());

const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString();
const incomeRecurrences = async () => (await t.request('GET', '/fin/recurrences', { user })).body.recurrences.filter((r) => r.kind === 'income');
const incomes = async () => (await t.request('GET', '/fin/revenus', { user })).body.incomes ?? (await t.request('GET', '/fin/revenus', { user })).body.revenus;

describe('R29 — one income, whichever side it is entered from', () => {
  test('an income followed in the calendar is listed with the declared incomes', async () => {
    const res = await t.request('POST', '/fin/recurrences', { user, json: { label: 'Salaire', kind: 'income', value: 6_000_000, currency: 'DZD', frequency: 'mensuel', nextDate: day(5) } });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.ok(res.body.recurrence.incomeId);
    const list = await incomes();
    assert.equal(list.length, 1);
    assert.equal(list[0].label, 'Salaire');
  });

  test('declaring afterwards the same income takes over the recurrence: one salary, not two', async () => {
    await t.request('POST', '/fin/recurrences', { user, json: { label: 'Salaire', kind: 'income', value: 6_000_000, currency: 'DZD', frequency: 'mensuel', nextDate: day(5) } });
    // A legacy recurrence, followed before the unification: no income of its own.
    await t.prisma.finRecurrence.updateMany({ where: { userId: user.id }, data: { incomeId: null } });
    await t.prisma.finIncome.updateMany({ where: { userId: user.id }, data: { deletedAt: new Date() } });
    const res = await t.request('POST', '/fin/revenus', { user, json: { label: 'Salaire', value: 6_500_000, currency: 'DZD', frequency: 'mensuel', startDate: day(-30) } });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const rows = await incomeRecurrences();
    assert.equal(rows.length, 1, 'one recurrence');
    assert.equal(rows[0].value, 6_500_000);
    assert.equal(rows[0].incomeId, res.body.income.id);
  });

  test('a recurrence created after an income of the same name links to it instead of declaring it again', async () => {
    const declared = await t.request('POST', '/fin/revenus', { user, json: { label: 'Prime', value: 1_000_000, currency: 'DZD', frequency: 'annuel', startDate: day(-30) } });
    await t.prisma.finRecurrence.deleteMany({ where: { userId: user.id } });
    const res = await t.request('POST', '/fin/recurrences', { user, json: { label: 'Prime', kind: 'income', value: 1_000_000, currency: 'DZD', frequency: 'annuel', nextDate: day(5) } });
    assert.equal(res.body.recurrence.incomeId, declared.body.income.id);
    assert.equal((await incomes()).length, 1);
  });

  test('corrected, archived or deleted in the calendar, the income follows', async () => {
    const rec = (await t.request('POST', '/fin/recurrences', { user, json: { label: 'Loyer perçu', kind: 'income', value: 3_000_000, currency: 'DZD', frequency: 'mensuel', nextDate: day(5) } })).body.recurrence;
    await t.request('PATCH', `/fin/recurrences/${rec.id}`, { user, json: { value: 3_200_000 } });
    assert.equal((await incomes())[0].value, 3_200_000);
    await t.request('DELETE', `/fin/recurrences/${rec.id}`, { user, json: {} });
    assert.equal((await incomes()).length, 0);
  });

  test('an expense recurrence declares no income', async () => {
    await t.request('POST', '/fin/recurrences', { user, json: { label: 'Loyer', kind: 'expense', value: 3_000_000, currency: 'DZD', frequency: 'mensuel', nextDate: day(5) } });
    assert.equal((await incomes()).length, 0);
  });

  test('the « funds next month » choice is taken from the income form too', async () => {
    const res = await t.request('POST', '/fin/revenus', { user, json: { label: 'Salaire', value: 6_000_000, currency: 'DZD', frequency: 'mensuel', startDate: day(-30), fundsNextMonth: false } });
    assert.equal(res.body.recurrence.fundsNextMonth, false);
    await t.request('PATCH', `/fin/revenus/${res.body.income.id}`, { user, json: { fundsNextMonth: true } });
    assert.equal((await incomeRecurrences())[0].fundsNextMonth, true);
  });
});

describe('R29 — each public is a window of its own', () => {
  const PRO = { 'X-Espace': 'professionnel' };
  test('in the PME window without a PME organisation, the PMI one is never answered', async () => {
    const owner = await t.adult({ accountType: 'pme', spaces: ['professionnel'] });
    const pmi = (await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name: 'Usine', currency: 'DZD', publicKey: 'PUB-07' } })).body.entreprise;
    const inPme = await t.request('GET', '/fin/entreprise', { user: owner, headers: { ...PRO, 'X-Public': 'PUB-06', 'X-Organisation': pmi.id } });
    assert.ok(!inPme.body.entreprise, JSON.stringify(inPme.body).slice(0, 200));
    const inPmi = await t.request('GET', '/fin/entreprise', { user: owner, headers: { ...PRO, 'X-Public': 'PUB-07' } });
    assert.equal(inPmi.body.entreprise.id, pmi.id);
    // Without the header, as before: the person's organisation.
    assert.equal((await t.request('GET', '/fin/entreprise', { user: owner, headers: PRO })).body.entreprise.id, pmi.id);
  });
});

describe('R29 — two budgets over the same days never share a name', () => {
  const month = (offset) => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
  };
  const budget = (label, offset) => t.request('POST', '/fin/budgets', { user, json: { label, periodStart: month(offset).toISOString(), periodEnd: new Date(month(offset + 1).getTime() - 86_400_000).toISOString(), currency: 'DZD' } });
  test('refused over the same period, allowed the next month', async () => {
    assert.equal((await budget('Courant', 0)).status, 201);
    const twice = await budget('courant', 0);
    assert.equal(twice.status, 409);
    assert.equal(twice.body.error?.details?.reason ?? twice.body.details?.reason, 'budgetNameTaken');
    assert.equal((await budget('Courant', 1)).status, 201);
  });
});
