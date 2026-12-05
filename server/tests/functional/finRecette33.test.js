import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R33 (2026-12-05, the client's remarks in test.txt):
//   2. a transfer: the account debited — a spending « Transfert », in the flux; the account credited — an
//      income « Transfert » (an « alimentation »); on the total, two own accounts cancel out (no double);
//   3. the balance left from the month before: apart from the income of the month, another colour;
//   4. spending beyond the income of the month is signalled;
//   5. a negative balance left: settled with the income, left visible, or hidden — the person chooses.

let t;
let user;
const now = new Date();
const monthStart = (offset) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
const inMonth = (offset, date) => {
  const at = new Date(Date.UTC(monthStart(offset).getUTCFullYear(), monthStart(offset).getUTCMonth(), date, 10));
  return (at > now ? new Date(Math.max(monthStart(offset).getTime() + 3_600_000, now.getTime() - 3_600_000)) : at).toISOString();
};

before(async () => {
  t = await boot({ subscribers: true });
});
beforeEach(async () => {
  await t.reset();
  user = await t.adult({ name: 'Client R33', finCurrency: 'DZD', finPublic: 'SAL' });
});
after(() => t.close());

const call = (method, path, json) => t.request(method, `/fin${path}`, { user, json });
const ok = async (method, path, json) => {
  const res = await call(method, path, json);
  assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
  return res.body;
};
const cat = async (key) => (await t.prisma.finCategory.findFirst({ where: { key, userId: null }, select: { id: true } })).id;
const account = async (label, type, opening, extra = {}) => (await ok('POST', '/comptes', { label, type, currency: 'DZD', openingBalance: opening, openingDate: inMonth(-2, 1), ...extra })).account;

describe('R33-02 — transfers: a spending on the account debited, an income on the account credited, never twice', () => {
  test('per account and on the total', async () => {
    const courant = await account('Courant', 'AC-02', 0);
    const livret = await account('Livret', 'AC-04', 0);
    const apart = await account('Fonds hors total', 'AC-04', 0, { includeInTotal: false });
    await ok('POST', '/transactions', { kind: 'income', value: 6_000_000, currency: 'DZD', occurredAt: inMonth(0, 1), accountId: courant.id, categoryId: await cat('income.salaire_net') });
    await ok('POST', '/transferts', { fromAccountId: courant.id, toAccountId: livret.id, value: 1_000_000, occurredAt: inMonth(0, 1) });
    await ok('POST', '/transferts', { fromAccountId: courant.id, toAccountId: apart.id, value: 500_000, occurredAt: inMonth(0, 1) });

    const c = (await ok('GET', `/accueil?accountId=${courant.id}`)).synthese;
    assert.equal(c.revenus.resultat, 6_000_000);
    assert.equal(c.depenses.resultat, 1_500_000, 'both transfers are spending of the current account');
    assert.ok(c.depensesParCategorie.some((row) => row.transfer && row.total === 1_500_000), 'as « Transfert »');
    assert.equal(c.fluxNet.resultat, 4_500_000);

    const l = (await ok('GET', `/accueil?accountId=${livret.id}`)).synthese;
    assert.equal(l.revenus.resultat, 1_000_000, 'an income « Transfert » for the savings account');
    assert.ok(l.revenusParCategorie.some((row) => row.transfer && row.total === 1_000_000));

    const total = (await ok('GET', '/accueil')).synthese;
    assert.equal(total.revenus.resultat, 6_000_000, 'the transfer between two accounts of the total is not counted twice');
    assert.equal(total.depenses.resultat, 500_000, 'only the one that left the total');
    assert.equal(total.fluxNet.resultat, 5_500_000);
    const health = (await ok('GET', '/aujourdhui')).aujourdhui;
    assert.ok(health, 'the health index still reads the activity');
  });
});

describe('R33-03/04/05 — the balance left from the month before', () => {
  test('positive: apart from the income; spending beyond the income of the month is signalled', async () => {
    const courant = await account('Courant', 'AC-02', 2_000_000);
    await ok('POST', '/transactions', { kind: 'income', value: 1_000_000, currency: 'DZD', occurredAt: inMonth(0, 1), accountId: courant.id, categoryId: await cat('income.salaire_net') });
    await ok('POST', '/transactions', { kind: 'expense', value: 1_300_000, currency: 'DZD', occurredAt: inMonth(0, 1), accountId: courant.id, categoryId: await cat('variable.alimentation_boissons') });
    const s = (await ok('GET', `/accueil?accountId=${courant.id}`)).synthese;
    assert.equal(s.soldeRestant.montant, 2_000_000, 'the balance at the start of the month');
    assert.equal(s.revenus.resultat, 1_000_000, 'NOT added to the income of the month');
    assert.equal(s.depassement.montant, 300_000);
    assert.equal(s.depassement.entameSoldeRestant, true, 'it eats into the balance left');
  });

  test('negative: settled by default, then left visible or hidden as the person chooses — the budget follows', async () => {
    const courant = await account('Courant', 'AC-02', 0);
    await ok('POST', '/transactions', { kind: 'expense', value: 400_000, currency: 'DZD', occurredAt: inMonth(-1, 10), accountId: courant.id, categoryId: await cat('variable.alimentation_boissons') });
    await ok('POST', '/transactions', { kind: 'income', value: 1_000_000, currency: 'DZD', occurredAt: inMonth(0, 1), accountId: courant.id, categoryId: await cat('income.salaire_net') });
    let s = (await ok('GET', `/accueil?accountId=${courant.id}`)).synthese;
    assert.equal(s.soldeRestant.montant, -400_000);
    assert.equal(s.soldeRestant.choix, 'settle', 'default');
    assert.equal(s.soldeRestant.choixFait, false, 'the person is asked');
    assert.equal(s.soldeRestant.deduit, 400_000);
    assert.equal(s.depassement.reste, 600_000, 'the income less the overdraft settled');

    const budget = (await ok('POST', '/budgets', { label: 'Mois', periodStart: monthStart(0).toISOString(), periodEnd: new Date(monthStart(1).getTime() - 86_400_000).toISOString(), currency: 'DZD', accountId: courant.id, countBalance: true, envelopes: [{ categoryId: await cat('variable.alimentation_boissons'), kind: 'variable', value: 100_000 }] })).budget;
    const settled = (await ok('GET', `/budgets/${budget.id}`)).vue;
    assert.equal((await call('PUT', '/solde-restant', { cle: s.soldeRestant.cle, choix: 'n-importe' })).status, 400);
    await ok('PUT', '/solde-restant', { cle: s.soldeRestant.cle, choix: 'visible' });
    s = (await ok('GET', `/accueil?accountId=${courant.id}`)).synthese;
    assert.equal(s.soldeRestant.choix, 'visible');
    assert.equal(s.soldeRestant.deduit, 0);
    assert.equal(s.soldeRestant.affiche, true);
    const kept = (await ok('GET', `/budgets/${budget.id}`)).vue;
    assert.equal(kept.ressourcesTotales.resultat - settled.ressourcesTotales.resultat, 400_000, 'the budget no longer deducts it');
    await ok('PUT', '/solde-restant', { cle: s.soldeRestant.cle, choix: 'hide' });
    s = (await ok('GET', `/accueil?accountId=${courant.id}`)).synthese;
    assert.equal(s.soldeRestant.affiche, false);
  });
});
