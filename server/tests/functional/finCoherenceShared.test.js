import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { audit as personalAudit, ctx } from '../helpers/coherence.js';

// Audit de cohérence, troisième série (2026-12-03) : la gestion commune. Après
// chaque action, on relit l'espace avec les yeux de CHAQUE membre et on vérifie :
//   G1  la somme des soldes des membres est nulle (ce que l'un avance, les autres le doivent) ;
//   G2  les parts d'une dépense font exactement son montant, au centime, jamais négatives ;
//   G3  le solde de chacun = payé − sa part + règlements versés − règlements reçus ;
//   G4  chaque membre voit les mêmes soldes ;
//   G5  le tableau de bord de l'espace = les dépenses réalisées du mois, les soldes = ceux de « Soldes » ;
//   G6  appliquer le plan de remboursement ramène chaque solde sous le seuil de l'espace ;
//   G7  côté personnel du payeur : l'avance à récupérer = parts des autres − remboursements
//       reçus sur un compte ; et ses écrans personnels restent cohérents (audit I1 à I8).

let t;
let space;
let users;
let ids;
let current;
const iso = (date) => date.toISOString();
const daysAgo = (n) => iso(new Date(Date.now() - n * 86_400_000));

before(async () => {
  t = await boot({ subscribers: true });
  ctx.t = t;
});
beforeEach(async () => {
  await t.reset();
  users = { a: await t.user(), b: await t.user(), c: await t.user() };
  space = (await t.request('POST', '/fin/espaces', { user: users.a, json: { kind: 'flatshare', label: 'Coloc', currency: 'DZD' } })).body.space;
  for (const user of [users.b, users.c]) {
    const invite = await t.request('POST', `/fin/espaces/${space.id}/invitations`, { user: users.a, json: { role: 'member' } });
    assert.equal((await t.request('POST', '/fin/espaces/rejoindre', { user, json: { token: invite.body.token } })).status, 201);
  }
  const mine = async (user) => (await t.request('GET', `/fin/espaces/${space.id}/membres`, { user })).body.membres.find((m) => m.isMe).id;
  ids = { a: await mine(users.a), b: await mine(users.b), c: await mine(users.c) };
  current = (await t.request('POST', '/fin/comptes', { user: users.a, json: { label: 'Courant', type: 'AC-02', currency: 'DZD', openingBalance: 5_000_000, openingDate: daysAgo(60) } })).body.account;
  ctx.user = users.a;
});
after(() => t.close());

const as = async (who, method, path, json) => {
  const res = await t.request(method, `/fin${path}`, { user: users[who], json });
  assert.ok(res.status < 400, `${who} ${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
  return res.body;
};
const spend = (who, json) =>
  as(who, 'POST', `/espaces/${space.id}/depenses`, { label: 'Courses', occurredAt: daysAgo(1), splitMode: 'equal', payerId: ids[who], participants: [{ memberId: ids.a }, { memberId: ids.b }, { memberId: ids.c }], ...json });
const settle = (who, json) => as(who, 'POST', `/espaces/${space.id}/reglements`, { settledAt: iso(new Date()), ...json });

async function auditSpace() {
  const problems = [];
  const check = (ok, message) => ok || problems.push(message);
  const views = {};
  for (const who of ['a', 'b', 'c']) {
    const res = await t.request('GET', `/fin/espaces/${space.id}/soldes`, { user: users[who] });
    if (res.status === 403 || res.status === 404) continue; // a member who left
    views[who] = res.body;
  }
  const reference = views.a ?? Object.values(views)[0];
  const balances = reference.soldes;
  // G1
  const sum = balances.reduce((total, row) => total + row.solde.resultat, 0);
  check(sum === 0, `G1 somme des soldes ${sum} ≠ 0 (${balances.map((row) => row.solde.resultat).join(' / ')})`);
  // G3
  for (const row of balances) {
    const c = row.composition;
    const expected = c.paye_pour_le_groupe - c.quote_part_due + c.reglements_verses - c.reglements_recus;
    check(expected === row.solde.resultat, `G3 solde de ${row.memberId.slice(0, 6)} ${row.solde.resultat} ≠ payé ${c.paye_pour_le_groupe} − part ${c.quote_part_due} + versé ${c.reglements_verses} − reçu ${c.reglements_recus} = ${expected}`);
  }
  // G4
  for (const [who, view] of Object.entries(views)) {
    const mine = new Map(view.soldes.map((row) => [row.memberId, row.solde.resultat]));
    for (const row of balances) check(mine.get(row.memberId) === row.solde.resultat, `G4 ${who} voit ${mine.get(row.memberId)} pour ${row.memberId.slice(0, 6)}, ${row.solde.resultat} ailleurs`);
  }
  // G2
  const expenses = (await as('a', 'GET', `/espaces/${space.id}/depenses`)).expenses;
  for (const expense of expenses) {
    const shares = expense.shares.reduce((total, row) => total + row.share, 0);
    check(shares === expense.value, `G2 « ${expense.label} » (${expense.splitMode}) : parts ${shares} ≠ montant ${expense.value}`);
    check(expense.shares.every((row) => row.share >= 0), `G2 « ${expense.label} » : une part négative`);
  }
  // G5
  const board = (await as('a', 'GET', `/espaces/${space.id}/tableau-de-bord`)).tableau;
  const month = board.month;
  const counted = expenses.filter((e) => e.lifecycle === 'done' && e.status === 'real' && e.occurredAt.slice(0, 7) === month);
  const spent = counted.reduce((total, e) => total + e.value, 0);
  check((board.depenses.total ?? 0) === spent, `G5 tableau de bord ${board.depenses.total} ≠ dépenses réalisées du mois ${spent}`);
  const paid = (board.quiAPaye ?? []).reduce((total, row) => total + row.paid, 0);
  check(paid === spent, `G5 « qui a payé » ${paid} ≠ dépenses du mois ${spent}`);
  const boardBalances = new Map((board.quiDoitQuoi?.soldes ?? []).map((row) => [row.memberId, row.solde.resultat]));
  for (const row of balances) check(!boardBalances.size || boardBalances.get(row.memberId) === row.solde.resultat, `G5 « qui doit quoi » ${boardBalances.get(row.memberId)} ≠ soldes ${row.solde.resultat}`);
  // G6 — the plan (shown transfers + those hidden under the small-balance threshold) settles everybody exactly.
  const after = new Map(balances.map((row) => [row.memberId, row.solde.resultat]));
  const plan = reference.plan ?? {};
  check(plan.equilibre !== false, 'G6 le plan dit que les soldes ne s’annulent pas');
  for (const move of [...(plan.transferts ?? []), ...(plan.masques ?? [])]) {
    after.set(move.from, after.get(move.from) + move.amount);
    after.set(move.to, after.get(move.to) - move.amount);
  }
  for (const [member, left] of after) check(left === 0, `G6 après le plan, ${member.slice(0, 6)} reste à ${left}`);
  for (const move of plan.masques ?? []) check(move.amount < (plan.seuilPetitSolde ?? 0), `G6 transfert masqué ${move.amount} au-dessus du seuil ${plan.seuilPetitSolde}`);
  return problems;
}

async function steps(list, { personal = false } = {}) {
  const problems = [];
  for (const [label, action] of list) {
    try {
      await action();
    } catch (err) {
      problems.push(`[${label}] l'action a échoué : ${err.message.slice(0, 300)}`);
      continue;
    }
    problems.push(...(await auditSpace()).map((p) => `[${label}] ${p}`));
    if (personal) problems.push(...(await personalAudit({ months: [-1, 0] })).map((p) => `[${label}] perso ${p}`));
  }
  assert.deepEqual(problems, [], `\n${problems.join('\n')}`);
}

describe('Gestion commune — partages et arrondis', () => {
  test('S1 — 100,00 à trois, pourcentages, montants, poids, revenus, usage', async () => {
    await steps([
      ['100,00 DA à parts égales', () => spend('a', { value: 10_000 })],
      ['0,02 DA à trois', () => spend('b', { value: 2 })],
      ['pourcentages 33 / 33 / 34', () => spend('a', { value: 99_999, splitMode: 'percent', participants: [{ memberId: ids.a, weight: 3300 }, { memberId: ids.b, weight: 3300 }, { memberId: ids.c, weight: 3400 }] })],
      ['montants fixes', () => spend('c', { value: 50_000, splitMode: 'amounts', participants: [{ memberId: ids.a, weight: 10_000 }, { memberId: ids.b, weight: 15_000 }, { memberId: ids.c, weight: 25_000 }] })],
      ['poids 1 / 2 / 4', () => spend('b', { value: 70_001, splitMode: 'weighted', participants: [{ memberId: ids.a, weight: 1 }, { memberId: ids.b, weight: 2 }, { memberId: ids.c, weight: 4 }] })],
      ['deux participants seulement, payée par le troisième', () => spend('c', { value: 33_333, participants: [{ memberId: ids.a }, { memberId: ids.b }] })],
    ]);
  });
});

describe('Gestion commune — corriger, annuler, régler', () => {
  test('S2 — annuler, supprimer, prévoir puis confirmer une dépense', async () => {
    const first = (await spend('a', { value: 90_000 })).expense;
    const second = (await spend('b', { value: 45_000 })).expense;
    await steps([
      ['dépense annulée', () => as('a', 'POST', `/espaces/${space.id}/depenses/${first.id}/annuler`, { reason: 'Erreur de saisie' })],
      ['dépense supprimée', () => as('b', 'DELETE', `/espaces/${space.id}/depenses/${second.id}`, { reason: 'Doublon' })],
      ['dépense prévue', async () => {
        // Planned for a day that has come: confirmed on that day.
        const planned = (await spend('c', { value: 60_000, occurredAt: iso(new Date(Date.now() - 3_600_000)), planned: true })).expense;
        await as('c', 'POST', `/espaces/${space.id}/depenses/${planned.id}/confirmer`);
      }],
    ]);
  });

  test('S3 — rembourser en partie, suivre le plan, supprimer un règlement', async () => {
    await spend('a', { value: 90_000 });
    await spend('b', { value: 30_000 });
    let last = null;
    await steps([
      ['remboursement partiel', async () => {
        last = (await settle('c', { fromId: ids.c, toId: ids.a, value: 10_000 })).settlement;
      }],
      ['règlements du plan', async () => {
        const plan = (await as('a', 'GET', `/espaces/${space.id}/soldes`)).plan;
        for (const move of plan.transferts ?? []) await settle('a', { fromId: move.from, toId: move.to, value: move.amount });
      }],
      ['règlement supprimé', () => as('a', 'DELETE', `/espaces/${space.id}/reglements/${last.id}`, { reason: 'Erreur' })],
    ]);
  });

  test('S4 — un membre quitte l’espace, un autre en est retiré', async () => {
    await spend('a', { value: 60_000 });
    await settle('b', { fromId: ids.b, toId: ids.a, value: 20_000 });
    await steps([
      ['B, à zéro, quitte l’espace', () => as('b', 'POST', `/espaces/${space.id}/quitter`, {})],
      ['C, qui doit encore, est retiré', async () => {
        const res = await t.request('DELETE', `/fin/espaces/${space.id}/membres/${ids.c}`, { user: users.a, json: {} });
        // Refusing to remove a member who still owes is a fine answer; removing them must keep the sums.
        if (res.status >= 400 && res.status !== 409) throw new Error(`${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      }],
    ]);
  });
});

describe('Gestion commune — le côté personnel du payeur', () => {
  test('S5 — payée avec son propre compte, remboursée sur son compte : avance, compte et écrans personnels', async () => {
    const receivable = async () => ((await as('a', 'GET', '/comptes')).accounts.find((row) => row.type === 'AC-09')?.solde.resultat ?? 0);
    let expected = 0;
    await steps(
      [
        ['dépense payée avec le compte courant', async () => {
          await spend('a', { value: 90_000, personalLink: { accountId: current.id } });
          expected += 60_000;
          assert.equal(await receivable(), expected, 'G7 avance = parts de B et C');
        }],
        ['B rembourse sur le compte courant', async () => {
          // Only the one who was paid says which account received it.
          const res = await settle('a', { fromId: ids.b, toId: ids.a, value: 30_000, accountId: current.id });
          expected -= res.settlement.advanceApplied ?? 0;
          assert.equal(await receivable(), expected, 'G7 avance diminuée du remboursement');
        }],
        ['seconde dépense, partage inégal', async () => {
          await spend('a', { value: 40_000, splitMode: 'amounts', participants: [{ memberId: ids.a, weight: 10_000 }, { memberId: ids.c, weight: 30_000 }], personalLink: { accountId: current.id } });
          expected += 30_000;
          assert.equal(await receivable(), expected, 'G7 avance = part de C');
        }],
      ],
      { personal: true },
    );
  });
});
