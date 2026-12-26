import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// Accueil du budget personnel (cahier, onglet 04_Accueil): ACC-10 « prévu, réel, reste,
// % consommé, moyenne/jour » on the budget card, and ACC-17 « indice + variation ».

let t;
let user;
const DAY = 86_400_000;
const iso = (date) => new Date(date).toISOString();
const as = (method, path, json) => t.request(method, path, { user, ...(json === undefined ? {} : { json }) });
const monthStart = () => new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));

before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  user = await t.adult({ finPublic: 'SAL', finCurrency: 'DZD' });
});
after(() => t.close());

describe('ACC — the personal home page', () => {
  test('ACC-10 — the budget card gives planned, real, what is left and the average per day', async () => {
    const food = await t.prisma.finCategory.findFirst({ where: { key: 'variable.alimentation_boissons', userId: null } });
    const start = monthStart();
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0, 23, 59, 59));
    await as('POST', '/fin/budgets', { label: 'Mois', periodStart: iso(start), periodEnd: iso(end), currency: 'DZD', envelopes: [{ categoryId: food.id, kind: 'variable', value: 100000 }] });
    await as('POST', '/fin/transactions', { kind: 'expense', value: 30000, currency: 'DZD', categoryId: food.id, occurredAt: iso(Math.max(start.getTime(), Date.now() - DAY)) });

    const res = await as('GET', '/fin/accueil');
    assert.equal(res.status, 200);
    const card = res.body.budget;
    assert.equal(card.currency, 'DZD');
    const line = card.enveloppes[0];
    assert.equal(line.prevu, 100000);
    assert.equal(line.reel, 30000);
    assert.equal(line.reste.resultat, 70000);
    assert.equal(card.totalReel.resultat, 30000);
    assert.equal(typeof card.moyenneJournaliere.resultat, 'number');
    assert.ok(card.moyenneJournaliere.resultat > 0 && card.moyenneJournaliere.resultat <= 30000);
  });

  test('ACC-17 — the health index says its change since the last month kept with the same version', async () => {
    await as('POST', '/fin/transactions', { kind: 'income', value: 5000000, currency: 'DZD', occurredAt: iso(Date.now() - 60_000) });
    await as('POST', '/fin/transactions', { kind: 'expense', value: 2000000, currency: 'DZD', occurredAt: iso(Date.now() - 60_000) });
    const first = (await as('GET', '/fin/aujourdhui')).body.aujourdhui.santeFinanciere;
    assert.notEqual(first.answer.resultat, null, 'the index is measured');
    assert.equal(first.variation, null, 'no earlier month: no variation');

    const before = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 2, 1)).toISOString().slice(0, 7);
    await t.prisma.finSnapshot.create({ data: { userId: user.id, kind: 'health', period: before, payload: { valeur: 40, version: first.version, dimensions: [] } } });
    const second = (await as('GET', '/fin/aujourdhui')).body.aujourdhui.santeFinanciere;
    assert.deepEqual(second.variation, { depuis: before, valeur: second.answer.resultat - 40 });

    // Another version of the score is not compared.
    await t.prisma.finSnapshot.updateMany({ where: { userId: user.id, period: before }, data: { payload: { valeur: 40, version: 'autre', dimensions: [] } } });
    const third = (await as('GET', '/fin/aujourdhui')).body.aujourdhui.santeFinanciere;
    assert.equal(third.variation, null);
  });
});
