import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R28 (2026-12-03, the client):
//   1. « les ressources en fin de période donnent un doublon et devraient
//      donner un total de 8 millions et quelques, pas 14 millions » — a salary
//      paid on the 27th was in the starting balance AND counted again as
//      expected at the end of the month;
//   2. « lorsque j'ai créé un deuxième budget […] le compte est revenu à
//      l'avant allocation du premier budget » — the other budgets of the
//      same account were not taken from what is left to allocate.

let t;
let user;
let food;
const monthStart = (offset) => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
};
const monthEnd = (offset) => new Date(monthStart(offset + 1).getTime() - 86_400_000);
const day27 = (offset) => new Date(Date.UTC(monthStart(offset).getUTCFullYear(), monthStart(offset).getUTCMonth(), 27));

before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  user = await t.adult({ name: 'Budget R28' });
  food = (await t.prisma.finCategory.findFirst({ where: { key: 'variable.alimentation_boissons', userId: null }, select: { id: true } })).id;
});
after(() => t.close());

// An account opened last month with 28 350 DZD, a salary of 60 000 DZD on the
// 27th, last month's salary confirmed: 88 350 DZD at the start of this month.
async function setUp() {
  const account = (await t.request('POST', '/fin/comptes', { user, json: { label: 'Compte courant', type: 'AC-02', currency: 'DZD', openingBalance: 2_835_000, openingDate: monthStart(-1).toISOString() } })).body.account;
  const recurrence = (
    await t.request('POST', '/fin/recurrences', { user, json: { label: 'Salaire', kind: 'income', value: 6_000_000, currency: 'DZD', frequency: 'mensuel', nextDate: day27(-1).toISOString(), accountId: account.id, weekendRule: 'none' } })
  ).body.recurrence;
  assert.equal(recurrence.fundsNextMonth, true, 'a salary on the 27th funds the next month by default');
  const confirmed = await t.request('POST', '/fin/calendrier/occurrences', { user, json: { recurrenceId: recurrence.id, dueDate: day27(-1).toISOString(), action: 'confirm' } });
  assert.equal(confirmed.status, 201, JSON.stringify(confirmed.body));
  return { account, recurrence };
}
const budgetOf = async (account, label) =>
  (await t.request('POST', '/fin/budgets', { user, json: { label, periodStart: monthStart(0).toISOString(), periodEnd: monthEnd(0).toISOString(), currency: 'DZD', countBalance: true, accountId: account.id } })).body.budget;
const view = async (budget) => (await t.request('GET', `/fin/budgets/${budget.id}`, { user })).body.vue;

describe('R28 — a salary on the 27th counts once, for the month it funds', () => {
  test('this month: the starting balance (which holds last month’s salary), not the salary again', async () => {
    const { account } = await setUp();
    const v = await view(await budgetOf(account, 'Décembre'));
    // R31: last month's salary is shown as THIS month's income, out of the starting balance.
    assert.equal(v.soldeDebut.resultat, 2_835_000);
    assert.equal(v.revenusRecus.resultat, 6_000_000);
    assert.equal(v.revenusRecusAvant.total, 6_000_000);
    assert.equal(v.revenusAttendus.resultat ?? 0, 0, 'the salary of the 27th of this month funds next month');
    assert.equal(v.ressourcesTotales.resultat, 8_835_000, '88 350 DZD, not 148 350 DZD');
  });

  test('received early, this month’s salary still belongs to next month', async () => {
    const { account, recurrence } = await setUp();
    const budget = await budgetOf(account, 'Décembre');
    const early = await t.request('POST', '/fin/calendrier/occurrences', { user, json: { recurrenceId: recurrence.id, dueDate: day27(0).toISOString(), action: 'modify', occurredAt: new Date(Math.max(monthStart(0).getTime(), Date.now() - 3_600_000)).toISOString() } });
    assert.equal(early.status, 201, JSON.stringify(early.body));
    assert.equal((await view(budget)).ressourcesTotales.resultat, 8_835_000);
  });

  test('a salary marked as funding its own month is counted in it, as before', async () => {
    const { account, recurrence } = await setUp();
    await t.request('PATCH', `/fin/recurrences/${recurrence.id}`, { user, json: { fundsNextMonth: false } });
    const v = await view(await budgetOf(account, 'Décembre'));
    assert.equal(v.ressourcesTotales.resultat, 8_835_000 + 6_000_000);
  });
});

describe('R28 — the budgets of one account follow one another', () => {
  test('a second budget on the same account sees what the first one already allocates', async () => {
    const { account } = await setUp();
    const first = await budgetOf(account, 'Courant');
    await t.request('POST', `/fin/budgets/${first.id}/enveloppes`, { user, json: { categoryId: food, kind: 'variable', value: 5_000_000 } });
    const second = await budgetOf(account, 'Épargne');
    const v = await view(second);
    assert.equal(v.autresBudgets.total, 5_000_000);
    assert.equal(v.autresBudgets.liste[0].libelle, 'Courant');
    const before = v.resteAAffecter.resultat;
    const firstView = await view(first);
    assert.equal(before, firstView.resteAAffecter.resultat, 'both budgets show what is left on the account');
    assert.equal(v.ressourcesTotales.resultat - before, 5_000_000);
  });
});
