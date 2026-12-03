import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R26 (2026-12-02, the client): « il y a un doublon » — a salary confirmed for
// a date before the account was opened was added on top of the starting
// balance, and the budget's resources counted it twice; « Confirmer à
// réception » led to a page with nothing to confirm before the 27th.

let t;
let user;
const DAY = 86_400_000;
const day = (offsetMonths, dayOfMonth) => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offsetMonths, dayOfMonth));
};
const today = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
};

before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  user = await t.adult({ name: 'Salaire R26' });
});
after(() => t.close());

async function setUp(salaryDay) {
  const account = (await t.request('POST', '/fin/comptes', { user, json: { label: 'Courant', type: 'AC-02', currency: 'DZD', openingBalance: 15000000, openingDate: today().toISOString() } })).body.account;
  const recurrence = (
    await t.request('POST', '/fin/recurrences', { user, json: { label: 'Salaire', kind: 'income', value: 12000000, currency: 'DZD', frequency: 'mensuel', nextDate: salaryDay.toISOString(), accountId: account.id, weekendRule: 'none' } })
  ).body.recurrence;
  const balance = async () => (await t.request('GET', '/fin/comptes', { user })).body.accounts.find((a) => a.id === account.id).solde.resultat;
  return { account, recurrence, balance };
}

describe('R26 — a salary before the account was opened is already in its starting balance', () => {
  test('« Confirmer » and « Déjà dans le solde de départ » give the same balance and the same budget', async () => {
    const results = [];
    for (const action of ['confirm', 'included']) {
      await t.reset();
      user = await t.adult({ name: `Salaire ${action}` });
      const lastMonth = day(-1, 27);
      const { account, recurrence, balance } = await setUp(lastMonth);
      const done = await t.request('POST', '/fin/calendrier/occurrences', { user, json: { recurrenceId: recurrence.id, dueDate: lastMonth.toISOString(), action } });
      assert.equal(done.status, 201, JSON.stringify(done.body));
      const budget = (
        await t.request('POST', '/fin/budgets', { user, json: { label: 'Mois', periodStart: day(0, 1).toISOString(), periodEnd: day(1, 0).toISOString(), currency: 'DZD', countBalance: true, accountId: account.id } })
      ).body.budget;
      const view = (await t.request('GET', `/fin/budgets/${budget.id}`, { user })).body.vue;
      results.push({ balance: await balance(), resources: view.ressourcesTotales.resultat });
    }
    assert.deepEqual(results[0], results[1]);
    assert.equal(results[0].balance, 15000000, 'the balance typed at the opening, not 270 000');
  });

  test('a salary after the opening is credited as before', async () => {
    const { recurrence, balance } = await setUp(today());
    await t.request('POST', '/fin/calendrier/occurrences', { user, json: { recurrenceId: recurrence.id, dueDate: today().toISOString(), action: 'confirm' } });
    assert.equal(await balance(), 27000000);
  });
});

describe('R26 — « Encore attendu ce mois » leads somewhere', () => {
  test('a salary still to come this month is listed, and confirmed the day it arrives early', async () => {
    const end = day(1, 0);
    const later = new Date(today().getTime() + DAY);
    if (later > end) return; // the last day of the month: nothing is still to come
    const { recurrence, balance } = await setUp(later);
    const list = (await t.request('GET', '/fin/aujourdhui', { user })).body;
    const expected = list.aujourdhui.aFaire.revenusAttendus;
    assert.equal(expected.length, 1, JSON.stringify(Object.keys(list)));
    assert.equal(expected[0].sourceId, recurrence.id);
    const early = await t.request('POST', '/fin/calendrier/occurrences', { user, json: { recurrenceId: recurrence.id, dueDate: later.toISOString(), action: 'modify', occurredAt: new Date().toISOString() } });
    assert.equal(early.status, 201, JSON.stringify(early.body));
    assert.equal(await balance(), 27000000);
    const after = (await t.request('GET', '/fin/aujourdhui', { user })).body;
    assert.equal(after.aujourdhui.aFaire.revenusAttendus.length, 0, 'no longer expected');
  });
});
