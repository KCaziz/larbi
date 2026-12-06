import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './server.js';
import { account, audit, budget, cat, ctx, day, expense, income, monthStart, now, req, salary, transfer, value } from './coherence.js';

// Audit de cohérence, deuxième série (2026-12-03) : les parcours où les
// défauts se cachent — corriger, supprimer, déplacer, reporter, archiver,
// rembourser, payer un prévu, les bords de mois. Après CHAQUE action, l'audit
// complet relit tous les écrans (helpers/coherence.js). Les problèmes de toutes
// les étapes sont rassemblés avant d'échouer.

// 2026-12-06 (« beaucoup trop long ») : chaque série de parcours a son propre fichier
// tests/functional/finCoherenceWorkflows.*.test.js, dans son propre processus.

/** Registers the hooks and the series named (all of them when none is named). */
export function registerWorkflows(...names) {
  let t;
  before(async () => {
    t = await boot({ subscribers: true });
    ctx.t = t;
  });
  beforeEach(async () => {
    await t.reset();
    ctx.user = await t.adult({ name: 'Parcours', finCurrency: 'DZD', finPublic: 'SAL' });
  });
  after(() => t.close());

  // Runs the audit after each step, and labels every problem with its step.
  async function steps(list, options = {}) {
    const problems = [];
    for (const [label, action] of list) {
      try {
        await action();
      } catch (err) {
        problems.push(`[${label}] l'action a échoué : ${err.message.slice(0, 300)}`);
        continue;
      }
      const found = await audit(typeof options === 'function' ? await options() : options);
      problems.push(...found.map((problem) => `[${label}] ${problem}`));
    }
    assert.deepEqual(problems, [], `\n${problems.join('\n')}`);
  }
  const reason = { reason: 'Correction du test' };

  if (names.length === 0 || names.includes('Parcours — corriger et supprimer')) {
    describe('Parcours — corriger et supprimer', () => {
      test('W1 — corriger le montant, la catégorie, le compte puis la date d’un mouvement', async () => {
        const courant = await account('Courant', 'AC-02', 5_000_000, day(-2, 1));
        const cash = await account('Espèces', 'AC-01', 400_000, day(-2, 1));
        await income(courant.id, 7_000_000, day(-1, 3));
        const move = (await expense(courant.id, 900_000, day(0, 1))).transaction;
        await steps([
          ['montant', () => req('PATCH', `/transactions/${move.id}`, { value: 1_300_000, ...reason })],
          ['catégorie', async () => req('PATCH', `/transactions/${move.id}`, { categoryId: await cat('fixed.loyer'), ...reason })],
          ['compte', () => req('PATCH', `/transactions/${move.id}`, { accountId: cash.id, ...reason })],
          ['date au mois précédent', () => req('PATCH', `/transactions/${move.id}`, { occurredAt: day(-1, 20), ...reason })],
          ['dépense devenue revenu', () => req('PATCH', `/transactions/${move.id}`, { kind: 'income', categoryId: null, ...reason })],
        ]);
      });

      test('W2 — supprimer un mouvement, puis un virement', async () => {
        const courant = await account('Courant', 'AC-02', 5_000_000, day(-1, 1));
        const livret = await account('Livret', 'AC-04', 0, day(-1, 1));
        const apart = await account('À part', 'AC-02', 0, day(-1, 1), { includeInTotal: false });
        const move = (await expense(courant.id, 700_000, day(0, 1))).transaction;
        const toSavings = await transfer(courant.id, livret.id, 1_000_000, day(-1, 10));
        const toApart = await transfer(courant.id, apart.id, 500_000, day(0, 1));
        const transferId = (body) => body.transfer.transferId;
        await steps([
          ['suppression d’une dépense', () => req('DELETE', `/transactions/${move.id}`, reason)],
          ['suppression d’un virement vers l’épargne', () => req('DELETE', `/transferts/${transferId(toSavings)}`, reason)],
          ['suppression d’un virement vers un compte à part', () => req('DELETE', `/transferts/${transferId(toApart)}`, reason)],
        ]);
      });
    });
  }
  if (names.length === 0 || names.includes('Parcours — les comptes')) {
    describe('Parcours — les comptes', () => {
      test('W3 — changer le solde de départ, sa date, l’inclusion au total', async () => {
        const courant = await account('Courant', 'AC-02', 3_000_000, day(0, 1));
        const second = await account('Second', 'AC-02', 1_000_000, day(-1, 5));
        await expense(courant.id, 200_000, day(0, 1));
        await income(second.id, 500_000, day(-1, 6));
        await steps([
          ['solde de départ corrigé', () => req('PATCH', `/comptes/${courant.id}`, { openingBalance: 4_500_000, ...reason })],
          ['date d’ouverture au mois précédent', () => req('PATCH', `/comptes/${courant.id}`, { openingDate: day(-1, 2), ...reason })],
          ['compte sorti du total', () => req('PATCH', `/comptes/${second.id}`, { includeInTotal: false, ...reason })],
          ['compte remis dans le total', () => req('PATCH', `/comptes/${second.id}`, { includeInTotal: true, ...reason })],
          ['solde de départ négatif', () => req('PATCH', `/comptes/${second.id}`, { openingBalance: -300_000, ...reason })],
        ]);
      });

      test('W4 — archiver puis supprimer un compte qui a des mouvements', async () => {
        const courant = await account('Courant', 'AC-02', 3_000_000, day(-1, 1));
        const vieux = await account('Ancien compte', 'AC-02', 800_000, day(-1, 1));
        await expense(vieux.id, 100_000, day(0, 1));
        await income(vieux.id, 250_000, day(-1, 15));
        await transfer(vieux.id, courant.id, 300_000, day(0, 1));
        // What every screen says before archiving: it must come back, to the unit, once unarchived.
        const snapshot = async () => {
          const figures = {};
          for (const offset of [-1, 0]) {
            const range = `from=${monthStart(offset).toISOString()}&to=${new Date(monthStart(offset + 1).getTime() - 1).toISOString()}`;
            const home = (await req('GET', `/accueil?${range}`)).synthese;
            const r01 = (await req('GET', `/rapport?mois=${monthStart(offset).toISOString().slice(0, 7)}`)).rapport.sections.R01;
            figures[offset] = { revenus: value(home.revenus), depenses: value(home.depenses), flux: value(home.fluxNet), debut: value(r01.soldeDebut), fin: value(r01.soldeFin) };
          }
          const accounts = await req('GET', '/comptes');
          figures.total = value(accounts.totals[0].soldeTotal);
          figures.listed = accounts.accounts.some((a) => a.id === vieux.id);
          figures.movements = (await req('GET', `/transactions?accountId=${vieux.id}`)).total;
          return figures;
        };
        const before = await snapshot();
        let archived = null;
        await steps([
          ['compte archivé', async () => {
            await req('PUT', `/comptes/${vieux.id}/archive`, { archived: true });
            archived = await snapshot();
          }],
          ['compte désarchivé', () => req('PUT', `/comptes/${vieux.id}/archive`, { archived: false })],
        ]);
        // Archived: nothing of it in the figures; its movements are kept.
        assert.notEqual(archived.total, before.total, 'archived, its balance leaves the total');
        assert.equal(archived[0].depenses, null, 'archived, its expense of this month leaves the figures');
        assert.equal(archived.movements, before.movements, 'archived, its movements are kept, not deleted');
        // Unarchived: everything comes back.
        assert.deepEqual(await snapshot(), before, 'unarchived, every figure is back');
        await steps([['compte supprimé', () => req('DELETE', `/comptes/${vieux.id}`, { confirm: true })]]);
      });
    });
  }
  if (names.length === 0 || names.includes('Parcours — le salaire')) {
    describe('Parcours — le salaire', () => {
      test('W5 — salaire confirmé avec un autre montant, reporté, « pas reçu », « déjà dans le solde », puis la case « finance le mois suivant » décochée', async () => {
        const courant = await account('Courant', 'AC-02', 2_000_000, day(-2, 1));
        const recurrence = await salary(courant.id, 6_000_000, 27, 0);
        const prime = (await req('POST', '/recurrences', { label: 'Prime', kind: 'income', value: 1_000_000, currency: 'DZD', frequency: 'mensuel', nextDate: day(-2, 10), accountId: courant.id, categoryId: await cat('income.salaire_net'), weekendRule: 'none' })).recurrence;
        await steps([
          ['salaire de M-2 confirmé à 61 000', () => req('POST', '/calendrier/occurrences', { recurrenceId: recurrence.id, dueDate: day(-2, 27), action: 'modify', value: 6_100_000, occurredAt: day(-2, 27) })],
          ['salaire de M-1 « déjà dans le solde »', () => req('POST', '/calendrier/occurrences', { recurrenceId: recurrence.id, dueDate: day(-1, 27), action: 'included' })],
          ['prime de M-2 « pas reçue »', () => req('POST', '/calendrier/occurrences', { recurrenceId: prime.id, dueDate: day(-2, 10), action: 'missed' })],
          ['prime de M-1 reportée au mois en cours', () => req('POST', '/calendrier/occurrences', { recurrenceId: prime.id, dueDate: day(-1, 10), action: 'postpone', postponedTo: day(0, 1) })],
          ['« finance le mois suivant » décoché', () => req('PATCH', `/recurrences/${recurrence.id}`, { fundsNextMonth: false })],
          ['salaire archivé', () => req('PUT', `/recurrences/${recurrence.id}/archive`, { archived: true })],
        ]);
      });
    });
  }
  if (names.length === 0 || names.includes('Parcours — budgets, objectifs, dettes, prévus')) {
    describe('Parcours — budgets, objectifs, dettes, prévus', () => {
      test('W6 — budget dupliqué, enveloppe modifiée, budget archivé puis supprimé', async () => {
        const courant = await account('Courant', 'AC-02', 5_000_000, day(-1, 1));
        await expense(courant.id, 400_000, day(0, 1));
        const first = await budget(courant.id, 'Mois', 2_000_000);
        const second = await budget(courant.id, 'Loisirs', 500_000);
        const live = [first, second];
        await steps(
          [
            ['budget dupliqué', () => req('POST', `/budgets/${first}/dupliquer`, {})],
            ['enveloppe modifiée', async () => {
              const view = await req('GET', `/budgets/${first}`);
              await req('PATCH', `/budgets/${first}/enveloppes/${view.vue.enveloppes[0].id}`, { value: 2_500_000 });
            }],
            ['budget archivé', async () => {
              await req('PUT', `/budgets/${second}/archive`, { archived: true });
              live.splice(live.indexOf(second), 1);
            }],
            ['budget supprimé', async () => {
              await req('DELETE', `/budgets/${first}`, reason);
              live.splice(live.indexOf(first), 1);
            }],
          ],
          () => ({ budgets: [...live] }),
        );
      });

      test('W7 — prêt accordé, emprunt reçu, remboursement depuis un compte', async () => {
        const courant = await account('Courant', 'AC-02', 5_000_000, day(-1, 1));
        let debtId = null;
        await steps([
          ['argent prêté à un proche', () => req('POST', '/debts/pret', { direction: 'lent', counterparty: 'Karim', accountId: courant.id, value: 1_000_000, occurredAt: day(0, 1) })],
          ['argent emprunté', async () => {
            const body = await req('POST', '/debts/pret', { direction: 'borrowed', counterparty: 'Nadia', accountId: courant.id, value: 2_000_000, occurredAt: day(-1, 12), monthlyInstalment: 500_000 });
            debtId = body.debt?.id ?? body.dette?.id ?? body.id;
          }],
          ['remboursement depuis le compte', () => req('POST', `/debts/${debtId}/paiements`, { amount: 500_000, currency: 'DZD', paidAt: day(0, 1), accountId: courant.id })],
        ]);
      });

      test('W8 — contribution à un objectif depuis un compte, objectif rattaché, dépense prévue payée', async () => {
        const courant = await account('Courant', 'AC-02', 6_000_000, day(-1, 1));
        const livret = await account('Livret', 'AC-04', 200_000, day(-1, 1));
        const goal = (await req('POST', '/goals', { label: 'Voyage', target: 5_000_000, currency: 'DZD', accountId: livret.id, monthlyContribution: 300_000 })).goal;
        const planned = (await req('POST', '/transactions', { kind: 'expense', value: 450_000, currency: 'DZD', occurredAt: day(0, 1), accountId: courant.id, categoryId: await cat('fixed.loyer'), planned: true })).transaction;
        await steps([
          ['contribution à l’objectif', () => req('POST', `/goals/${goal.id}/contributions`, { fromAccountId: courant.id, value: 300_000, occurredAt: day(0, 1) })],
          ['dépense prévue marquée payée', () => req('POST', `/transactions/${planned.id}/payer`, {})],
          ['objectif détaché du compte', () => req('PATCH', `/goals/${goal.id}`, { accountId: null })],
        ]);
      });

      test('W9 — carte de crédit : achats puis règlement depuis le compte courant', async () => {
        const courant = await account('Courant', 'AC-02', 5_000_000, day(-1, 1));
        const carte = await account('Carte', 'AC-07', 0, day(-1, 1));
        await steps([
          ['achat à la carte', () => expense(carte.id, 600_000, day(-1, 20))],
          ['second achat', () => expense(carte.id, 150_000, day(0, 1))],
          ['règlement de la carte', () => transfer(courant.id, carte.id, 600_000, day(0, 1))],
        ]);
      });
    });
  }
  if (names.length === 0 || names.includes('Parcours — les bords')) {
    describe('Parcours — les bords', () => {
      test('W10 — mouvements à minuit, au dernier et au premier jour du mois', async () => {
        const courant = await account('Courant', 'AC-02', 2_000_000, day(-2, 1));
        const lastOfPrevious = new Date(monthStart(0).getTime() - 30 * 60 * 1000).toISOString();
        const firstOfThis = new Date(monthStart(0).getTime() + 10 * 60 * 1000).toISOString();
        await steps([
          ['dépense à 23 h 30 le dernier jour du mois précédent', () => expense(courant.id, 111_000, lastOfPrevious)],
          ['revenu à 0 h 10 le premier jour du mois', () => income(courant.id, 222_000, firstOfThis)],
          ['virement à minuit pile', async () => transfer(courant.id, (await account('Livret', 'AC-04', 0, day(-2, 1))).id, 50_000, monthStart(0).toISOString())],
        ]);
      });

      test('W11 — un mouvement sans compte (Espèces par défaut) et un compte en devise', async () => {
        await account('Courant', 'AC-02', 1_000_000, day(-1, 1));
        await steps([
          ['dépense sans compte', async () => req('POST', '/transactions', { kind: 'expense', value: 80_000, currency: 'DZD', occurredAt: day(0, 1), categoryId: await cat('variable.alimentation_boissons') })],
          ['compte en euros avec un revenu', async () => {
            const euros = (await req('POST', '/comptes', { label: 'Euros', type: 'AC-02', currency: 'EUR', openingBalance: 50_000, openingDate: day(-1, 1) })).account;
            await req('POST', '/transactions', { kind: 'income', value: 20_000, currency: 'EUR', occurredAt: day(0, 1), accountId: euros.id });
          }],
        ]);
      });

      test('W12 — un salaire du 27 confirmé en avance, le jour même où il est déclaré', async () => {
        const courant = await account('Courant', 'AC-02', 2_835_000, day(-1, 2));
        const recurrence = await salary(courant.id, 6_000_000, 27, 1);
        await steps([
          ['salaire de ce mois reçu en avance aujourd’hui', () => req('POST', '/calendrier/occurrences', { recurrenceId: recurrence.id, dueDate: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 27)).toISOString(), action: 'modify', occurredAt: day(0, 2) })],
        ]);
        assert.equal(value((await req('GET', '/accueil')).synthese.revenus), 6_000_000, 'received early, it still funds next month: this month keeps last month’s salary only');
      });
    });
  }
}
