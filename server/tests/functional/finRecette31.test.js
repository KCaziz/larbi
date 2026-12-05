import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R31 (2026-12-03): the client's captures, replayed on his own figures — a
// current account opened on 11 November with 60 000 DZD, a salary of
// 60 000 DZD on the 27th (« finance le mois suivant »), 19 150 DZD spent in
// November, 8 000 DZD moved to a savings account named « Fonds d'urgence »,
// and two December budgets on the current account.

let t;
let user;
const now = new Date();
const monthStart = (offset) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
const monthEnd = (offset) => new Date(monthStart(offset + 1).getTime() - 86_400_000);
const day = (offset, date) => new Date(Date.UTC(monthStart(offset).getUTCFullYear(), monthStart(offset).getUTCMonth(), date, 10)).toISOString();
const ym = (offset) => monthStart(offset).toISOString().slice(0, 7);
// The transfer of this month, made today at the latest (never in the future).
const thisMonth = () => new Date(Math.max(monthStart(0).getTime() + 3_600_000, Math.min(Date.now() - 3_600_000, monthStart(0).getTime() + 86_400_000))).toISOString();

before(async () => {
  t = await boot({ subscribers: true });
});
beforeEach(async () => {
  await t.reset();
  user = await t.adult({ name: 'Client R31', finCurrency: 'DZD', finPublic: 'SAL' });
});
after(() => t.close());

const req = async (method, path, json) => {
  const res = await t.request(method, `/fin${path}`, { user, json });
  assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
  return res.body;
};

async function clientData() {
  const food = (await t.prisma.finCategory.findFirst({ where: { key: 'variable.alimentation_boissons', userId: null }, select: { id: true } })).id;
  const courant = (await req('POST', '/comptes', { label: 'Compte courant', type: 'AC-02', currency: 'DZD', openingBalance: 6_000_000, openingDate: day(-1, 11) })).account;
  const fonds = (await req('POST', '/comptes', { label: "Fonds d'urgence", type: 'AC-04', currency: 'DZD', openingBalance: 0, openingDate: day(-1, 11) })).account;
  const longTerm = (await req('POST', '/comptes', { label: 'Épargne long terme', type: 'AC-04', currency: 'DZD', openingBalance: 0, openingDate: day(-1, 11) })).account;
  const salaryCategory = (await t.prisma.finCategory.findFirst({ where: { key: 'income.salaire_net', userId: null }, select: { id: true } })).id;
  const salary = (await req('POST', '/recurrences', { label: 'Salaire', kind: 'income', value: 6_000_000, currency: 'DZD', frequency: 'mensuel', nextDate: day(-1, 27), accountId: courant.id, categoryId: salaryCategory, weekendRule: 'none' })).recurrence;
  assert.equal(salary.fundsNextMonth, true);
  await req('POST', '/calendrier/occurrences', { recurrenceId: salary.id, dueDate: day(-1, 27), action: 'confirm' });
  await req('POST', '/transactions', { kind: 'expense', value: 1_915_000, currency: 'DZD', occurredAt: day(-1, 15), accountId: courant.id, categoryId: food });
  // 12 500 DZD set aside in November: 88 350 DZD on the current account on 1 December.
  await req('POST', '/transferts', { fromAccountId: courant.id, toAccountId: longTerm.id, value: 1_250_000, occurredAt: day(-1, 28) });
  await req('POST', '/transferts', { fromAccountId: courant.id, toAccountId: fonds.id, value: 800_000, occurredAt: thisMonth() });
  const budget = async (label, value) => {
    const row = (await req('POST', '/budgets', { label, periodStart: monthStart(0).toISOString(), periodEnd: monthEnd(0).toISOString(), currency: 'DZD', countBalance: true, accountId: courant.id })).budget;
    await req('POST', `/budgets/${row.id}/enveloppes`, { categoryId: food, kind: 'variable', value });
    return row;
  };
  return { courant, fonds, courses: await budget('Courses', 4_635_000), epargne: await budget('Épargne', 1_200_000) };
}

describe('R31-01 — the budget of the month shows the salary that funds it', () => {
  test('received on the 27th, it is this budget’s income, out of the starting balance; the total is unchanged', async () => {
    const data = await clientData();
    const v = (await req('GET', `/budgets/${data.courses.id}`)).vue;
    assert.equal(v.revenusRecus.resultat, 6_000_000, '« Revenus de la période » is no longer « non calculé »');
    assert.equal(v.revenusRecusAvant.liste[0].libelle, 'Salaire');
    assert.equal(v.soldeDebut.resultat, 2_835_000, '88 350 − the salary already counted in the income');
    assert.equal(v.ressourcesTotales.resultat, 8_835_000, 'nothing counted twice');
  });

  test('the reste à affecter is the same on both budgets of the account, and its subtraction adds up', async () => {
    const data = await clientData();
    const a = (await req('GET', `/budgets/${data.courses.id}`)).vue;
    const b = (await req('GET', `/budgets/${data.epargne.id}`)).vue;
    assert.equal(a.resteAAffecter.resultat, 3_000_000, '88 350 − 46 350 − 12 000');
    assert.equal(b.resteAAffecter.resultat, a.resteAAffecter.resultat);
    const parts = a.resteAAffecter.entrees_snapshot;
    assert.equal(a.ressourcesTotales.resultat - a.totalPrevu.resultat - a.autresBudgets.total - parts.contributions_objectifs - parts.provisions, a.resteAAffecter.resultat);
  });
});

describe('R31-02/03/06 — one rule for the salary of the end of the month, on every screen', () => {
  test('the Accueil of this month shows the salary in its income and flux', async () => {
    const data = await clientData();
    const home = (await req('GET', '/accueil')).synthese;
    assert.equal(home.revenus.resultat, 6_000_000);
    assert.equal(home.fluxNet.resultat, 6_000_000);
    assert.equal(home.revenusAvance.recusAvant[0].libelle, 'Salaire');
    assert.equal(home.revenusAttendus.total, 0, 'the salary of the 27th of this month funds the next one: not « encore attendu »');
    const onAccount = (await req('GET', `/accueil?accountId=${data.courant.id}`)).synthese;
    assert.equal(onAccount.revenus.resultat, 6_000_000, 'the same on the account chosen');
    const flow = await req('GET', `/comptes/${data.courant.id}/flux`);
    assert.equal(flow.entrees.revenus, 6_000_000, 'and on the account page');
  });

  test('the Synthèse curve: last month is the revenu initial minus the spending, this month the salary — each explained', async () => {
    await clientData();
    const points = (await req('GET', '/argent/synthese/historique')).points;
    const last = points.find((point) => point.month === ym(-1));
    const current = points.find((point) => point.month === ym(0));
    assert.equal(last.revenus, 6_000_000);
    assert.equal(last.fluxNet, 6_000_000 - 1_915_000);
    assert.equal(last.detail.revenuInitial, 6_000_000);
    assert.equal(current.fluxNet, 6_000_000);
    assert.equal(current.detail.recusAvant[0].montant, 6_000_000);
  });

  test('the monthly report still adds up: début + flux (+ reçu pour le mois suivant) = fin', async () => {
    await clientData();
    for (const offset of [-1, 0]) {
      const r01 = (await req('GET', `/rapport?mois=${ym(offset)}`)).rapport.sections.R01;
      assert.equal(r01.soldeDebut.resultat + r01.fluxNet.resultat + r01.recuPourMoisSuivant, r01.soldeFin.resultat, ym(offset));
    }
  });

  test('a transfer is never « à catégoriser »', async () => {
    await clientData();
    const home = await req('GET', '/aujourdhui');
    assert.ok(!(home.aujourdhui.actions ?? []).some((action) => action.key === 'categoriseMovements'), JSON.stringify(home.aujourdhui.actions));
  });
});

describe('R31-04 — the safety reserve is not the emergency fund', () => {
  // R32 (2026-12-05): the safety reserve is a goal counted in months of salary;
  // the savings accounts are not added to it any more (tested in finRecette32).
  test('the fund is its goal, and offers to tie the account named after it; the savings accounts are not the safety reserve', async () => {
    const data = await clientData();
    await req('POST', '/goals', { templateKey: 'emergency', label: "Fonds d'urgence", target: 26_700_000, currency: 'DZD' });
    const reserve = await req('GET', '/reserve/securite');
    assert.equal(reserve.hasReserve, false, 'no safety reserve goal yet');
    assert.equal(reserve.capital, null);
    const fund = await req('GET', '/reserve');
    assert.equal(fund.epargneLiquide, 0, 'the goal holds nothing yet');
    assert.equal(fund.comptesARattacher[0].id, data.fonds.id);
    await req('PATCH', `/goals/${fund.fonds[0].id}`, { accountId: data.fonds.id });
    assert.equal((await req('GET', '/reserve')).epargneLiquide, 800_000, 'tied, the fund follows the account');
  });
});

describe('R31-05 — the health index reads every ratio of the client’s grid', () => {
  test('flux / revenu, réserve, dette (none recorded: 0 %), épargne — each with the ratio it was read from', async () => {
    await clientData();
    const health = (await req('GET', '/aujourdhui')).aujourdhui.santeFinanciere;
    const by = Object.fromEntries(health.dimensions.map((row) => [row.key, row]));
    assert.equal(by.balance.mesure, 1);
    assert.equal(by.balance.score, 100);
    assert.equal(by.debt.mesure, 0);
    assert.equal(by.debt.score, 100);
    // The reserve dimension (« mois de dépenses essentielles couverts ») is the emergency fund's (R32).
    const fund = await req('GET', '/reserve');
    assert.equal(by.reserve.mesure ?? null, fund.moisReserve.resultat ?? null);
    assert.ok(Math.abs(by.savings.mesure - 800_000 / 6_000_000) < 1e-9);
    assert.equal(by.savings.score, 80);
  });
});
