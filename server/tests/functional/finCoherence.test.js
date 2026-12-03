import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import { boot } from '../helpers/server.js';
import { account, audit, budget, ctx, day, expense, income, report, req, salary, transfer, cat, monthStart } from '../helpers/coherence.js';

// Audit de cohérence (2026-12-03, après R31) : les retours du client venaient
// d'écrans qui, chacun juste de son côté, se contredisaient sur les mêmes
// chiffres. Ce test lit TOUS les écrans pour quelques profils types et vérifie
// les égalités qui doivent toujours tenir. Il rassemble toutes les
// contradictions avant d'échouer, pour qu'un seul passage les montre toutes.
//
// Les égalités (« invariants ») :
//   I1  revenus / dépenses / flux d'un mois : Accueil = Synthèse (rapport) =
//       courbe de la Synthèse = « Mon argent » ;
//   I2  la même chose pour UN compte choisi, et = la page du compte ;
//   I3  rapport : solde début + flux + épargne/virements expliqués = solde fin ;
//   I4  solde total = somme des comptes comptés dans le total ; rapport R-02 =
//       soldes de « Mes comptes » ;
//   I5  santé financière : chaque ratio = les chiffres de l'Accueil et de la
//       réserve ;
//   I6  les budgets d'un même compte et d'une même période ont le même
//       « reste à affecter » ; ressources = revenus + solde de début ;
//   I7  aucun écran ne dit « non calculé » quand un autre donne le chiffre.

let t;
before(async () => {
  t = await boot({ subscribers: true });
  ctx.t = t;
});
beforeEach(async () => {
  await t.reset();
  ctx.user = await t.adult({ name: 'Audit', finCurrency: 'DZD', finPublic: 'SAL' });
});
after(() => t.close());

// ---- the profiles -------------------------------------------------------------

describe('Audit de cohérence entre écrans', () => {
  test('P1 — le client : salaire du 27 « finance le mois suivant », épargne, deux budgets', async () => {
    const courant = await account('Compte courant', 'AC-02', 6_000_000, day(-1, 11));
    const fonds = await account("Fonds d'urgence", 'AC-04', 0, day(-1, 11));
    const longTerm = await account('Épargne long terme', 'AC-04', 0, day(-1, 11));
    await salary(courant.id, 6_000_000, 27, 1);
    await expense(courant.id, 1_915_000, day(-1, 15));
    await transfer(courant.id, longTerm.id, 1_250_000, day(-1, 28));
    await transfer(courant.id, fonds.id, 800_000, day(0, 2));
    const budgets = [await budget(courant.id, 'Courses', 4_635_000), await budget(courant.id, 'Épargne', 1_200_000)];
    report(await audit({ budgets }));
  });

  test('P2 — un compte ouvert ce mois-ci, des dépenses, aucun revenu', async () => {
    const courant = await account('Courant', 'AC-02', 15_000_000, day(0, 1));
    await expense(courant.id, 300_000, day(0, 2));
    report(await audit({ months: [0], budgets: [await budget(courant.id, 'Mois', 2_000_000)] }));
  });

  test('P3 — salaire du 5 (finance son propre mois), trois mois d’historique', async () => {
    const courant = await account('Courant', 'AC-02', 2_000_000, day(-3, 1));
    await salary(courant.id, 8_000_000, 5, 3);
    for (const offset of [-3, -2, -1]) await expense(courant.id, 4_500_000, day(offset, 12), 'fixed.loyer');
    await expense(courant.id, 100_000, day(0, 1));
    report(await audit({ months: [-2, -1, 0] }));
  });

  test('P4 — plusieurs comptes, un compte hors du total, des virements entre eux, des espèces', async () => {
    const courant = await account('Courant', 'AC-02', 5_000_000, day(-2, 1));
    const cash = await account('Espèces', 'AC-01', 300_000, day(-2, 1));
    const apart = await account('Compte du foyer', 'AC-02', 1_000_000, day(-2, 1), { includeInTotal: false });
    await income(courant.id, 7_000_000, day(-1, 3));
    await transfer(courant.id, cash.id, 500_000, day(-1, 4));
    await transfer(courant.id, apart.id, 2_000_000, day(-1, 5));
    await expense(cash.id, 200_000, day(-1, 6));
    await expense(apart.id, 700_000, day(-1, 7));
    await transfer(apart.id, courant.id, 300_000, day(0, 1));
    report(await audit({ months: [-1, 0] }));
  });

  test('P5 — épargne saisie comme dépense « objectif », un retrait, une dette', async () => {
    const courant = await account('Courant', 'AC-02', 3_000_000, day(-1, 1));
    const livret = await account('Livret', 'AC-04', 1_000_000, day(-1, 1));
    await income(courant.id, 9_000_000, day(-1, 2));
    await expense(courant.id, 1_000_000, day(-1, 3), 'goal.ordinateur_equipement');
    await transfer(livret.id, courant.id, 400_000, day(-1, 9));
    await req('POST', '/goals', { label: 'Voiture', templateKey: 'car', target: 20_000_000, currency: 'DZD', accountId: livret.id }).catch(() => req('POST', '/goals', { label: 'Voiture', target: 20_000_000, currency: 'DZD', accountId: livret.id }));
    await req('POST', '/debts', { label: 'Prêt auto', lender: 'Banque', assetFinanced: 'Voiture', outstandingPrincipal: 40_000_000, monthlyInstalment: 2_000_000, currency: 'DZD' });
    await expense(courant.id, 2_000_000, day(-1, 10), 'fixed.loyer');
    report(await audit({ months: [-1, 0] }));
  });

  test('P6 — le compte courant du client hors du total (sa capture), son salaire du 27', async () => {
    const courant = await account('Compte courant', 'AC-02', 6_000_000, day(-1, 11), { includeInTotal: false });
    const chash = await account('Chash', 'AC-01', 1_380_000, day(-2, 1));
    await salary(courant.id, 6_000_000, 27, 1);
    await expense(courant.id, 1_915_000, day(-1, 15));
    await expense(chash.id, 50_000, day(0, 1));
    report(await audit({ months: [-1, 0], budgets: [await budget(courant.id, 'Courses', 4_635_000), await budget(courant.id, 'Épargne', 1_200_000)] }));
  });

  test('P7 — salaire du 27 reçu en retard (le 1er), un mouvement prévu, une carte de crédit', async () => {
    const courant = await account('Courant', 'AC-02', 1_000_000, day(-2, 1));
    const carte = await account('Carte', 'AC-07', 0, day(-2, 1));
    const recurrence = (await req('POST', '/recurrences', { label: 'Salaire', kind: 'income', value: 5_000_000, currency: 'DZD', frequency: 'mensuel', nextDate: day(-1, 27), accountId: courant.id, categoryId: await cat('income.salaire_net'), weekendRule: 'none' })).recurrence;
    await req('POST', '/calendrier/occurrences', { recurrenceId: recurrence.id, dueDate: day(-1, 27), action: 'modify', occurredAt: day(0, 1) });
    await expense(carte.id, 250_000, day(-1, 20));
    await req('POST', '/transactions', { kind: 'expense', value: 999_000, currency: 'DZD', occurredAt: day(0, 1), accountId: courant.id, categoryId: await cat('variable.alimentation_boissons'), planned: true });
    report(await audit({ months: [-1, 0] }));
  });

  test('P8 — budgets sur le solde total, et un budget sans le solde de début', async () => {
    const courant = await account('Courant', 'AC-02', 4_000_000, day(-1, 1));
    const cash = await account('Espèces', 'AC-01', 500_000, day(-1, 1));
    await income(courant.id, 3_000_000, day(0, 1));
    await expense(cash.id, 100_000, day(0, 1));
    const total = await budget(null, 'Foyer', 2_000_000);
    const second = await budget(null, 'Loisirs', 500_000);
    report(await audit({ months: [-1, 0], budgets: [total, second] }));
    report(await audit({ months: [0], budgets: [await budget(courant.id, 'Sans solde', 1_000_000, { countBalance: false })] }));
  });
});
