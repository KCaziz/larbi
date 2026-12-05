import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { PDF, PNG, fileForm } from '../helpers/fixtures.js';

// R32 (2026-12-05, the client's remarks):
//   1. the safety reserve: 2 to 6 months of SALARY, a goal of its own (not the sum of the savings accounts);
//   2. « revenu réel de la période non calculé » — the calendar follows the account chosen;
//   3. a contribution clicked several times made several transfers, not removable on the spot;
//   4. « je ne trouve pas comment répartir en 50/30/20 »;
//   5. the savings book credits its interest every three months.

let t;
let user;
const now = new Date();
const monthStart = (offset) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
const day = (offset, date) => {
  const at = new Date(Date.UTC(monthStart(offset).getUTCFullYear(), monthStart(offset).getUTCMonth(), date, 10));
  return (at > now ? new Date(Math.max(monthStart(offset).getTime() + 3_600_000, now.getTime() - 3_600_000)) : at).toISOString();
};

before(async () => {
  t = await boot({ subscribers: true });
});
beforeEach(async () => {
  await t.reset();
  user = await t.adult({ name: 'Client R32', finCurrency: 'DZD', finPublic: 'SAL' });
});
after(() => t.close());

const call = (method, path, json, headers) => t.request(method, `/fin${path}`, { user, json, headers });
const ok = async (method, path, json, headers) => {
  const res = await call(method, path, json, headers);
  assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
  return res.body;
};
const cat = async (key) => (await t.prisma.finCategory.findFirst({ where: { key, userId: null }, select: { id: true } })).id;
const salary = async (accountId) => {
  const recurrence = (await ok('POST', '/recurrences', { label: 'Salaire', kind: 'income', value: 6_000_000, currency: 'DZD', frequency: 'mensuel', nextDate: day(-1, 27), accountId, categoryId: await cat('income.salaire_net'), weekendRule: 'none' })).recurrence;
  await ok('POST', '/calendrier/occurrences', { recurrenceId: recurrence.id, dueDate: day(-1, 27), action: 'confirm' });
  return recurrence;
};

describe('R32-01 — the safety reserve, in months of salary', () => {
  test('a goal « Réserve de sécurité »: target = salary × months; covered = its own capital ÷ salary; the savings accounts do not count', async () => {
    const courant = (await ok('POST', '/comptes', { label: 'Courant', type: 'AC-02', currency: 'DZD', openingBalance: 5_000_000, openingDate: day(-2, 1) })).account;
    await ok('POST', '/comptes', { label: 'Épargne long terme', type: 'AC-04', currency: 'DZD', openingBalance: 9_000_000, openingDate: day(-2, 1) });
    await salary(courant.id);
    const before = await ok('GET', '/reserve/securite');
    assert.equal(before.salaireMensuel, 6_000_000, 'the declared salary');
    assert.equal(before.hasReserve, false);
    assert.equal(before.capital, null, 'a savings account is NOT the reserve');
    const catalogue = (await ok('GET', '/goals/references')).catalogue;
    assert.ok(catalogue.some((goal) => goal.key === 'safety_reserve' && goal.label === 'Réserve de sécurité'), 'offered when creating a goal');
    const goal = (await ok('POST', '/goals', { label: 'Réserve de sécurité', templateKey: 'safety_reserve', target: 4 * 6_000_000, currency: 'DZD' })).goal;
    await ok('POST', `/goals/${goal.id}/contributions`, { fromAccountId: courant.id, value: 3_000_000, occurredAt: day(0, 1) });
    const after = await ok('GET', '/reserve/securite');
    assert.equal(after.hasReserve, true);
    assert.equal(after.cibleMois, 4);
    assert.equal(after.capital, 3_000_000);
    assert.equal(after.moisReserve.resultat, 0.5, 'half a month of salary');
    assert.equal(after.manque.resultat, 24_000_000 - 3_000_000);
    const home = (await ok('GET', '/accueil')).reserve;
    assert.equal(home.moisReserve.resultat, 0.5, 'the same on the Accueil');
    // The emergency fund stays measured on the essential spending, and feeds the health index.
    const fund = await ok('GET', '/reserve');
    const health = (await ok('GET', '/aujourdhui')).aujourdhui.santeFinanciere;
    const dimension = health.dimensions.find((row) => row.key === 'reserve');
    assert.equal(dimension.mesure ?? null, fund.moisReserve.resultat ?? null);
  });
});

describe('R32-02 — the calendar follows the account chosen', () => {
  test('an account kept apart from the total: chosen, its salary is real income; on the total, its planned income is left out too', async () => {
    const courant = (await ok('POST', '/comptes', { label: 'Compte courant', type: 'AC-02', currency: 'DZD', openingBalance: 2_000_000, openingDate: day(-2, 1), includeInTotal: false })).account;
    await ok('POST', '/comptes', { label: 'Espèces', type: 'AC-01', currency: 'DZD', openingBalance: 100_000, openingDate: day(-2, 1) });
    await salary(courant.id);
    const chosen = (await ok('GET', `/calendrier?accountId=${courant.id}`)).calendrier;
    assert.equal(chosen.totalReelEntrees.resultat, 6_000_000, 'the salary of the 27th funds this month');
    const total = (await ok('GET', '/calendrier')).calendrier;
    assert.equal(total.totalReelEntrees.resultat ?? 0, 0, 'not in the total');
    const plannedOnTotal = total.jours.flatMap((d) => d.evenements).filter((e) => e.kind === 'recurrence' && e.inflow);
    assert.equal(plannedOnTotal.length, 0, 'its planned salary is not in the total either');
  });
});

describe('R32-03 — a contribution is made once, and removed on the spot', () => {
  test('two clicks with the same key make one transfer; the contribution can be deleted from the goal', async () => {
    const courant = (await ok('POST', '/comptes', { label: 'Courant', type: 'AC-02', currency: 'DZD', openingBalance: 5_000_000, openingDate: day(-2, 1) })).account;
    const goal = (await ok('POST', '/goals', { templateKey: 'emergency', label: "Fonds d'urgence", target: 10_000_000, currency: 'DZD' })).goal;
    const body = { fromAccountId: courant.id, value: 800_000, occurredAt: day(0, 1) };
    const headers = { 'Idempotency-Key': 'contribution-test-1' };
    const [first, second] = await Promise.all([call('POST', `/goals/${goal.id}/contributions`, body, headers), call('POST', `/goals/${goal.id}/contributions`, body, headers)]);
    assert.ok([first.status, second.status].includes(201), `${first.status} / ${second.status}`);
    const third = await call('POST', `/goals/${goal.id}/contributions`, body, headers);
    assert.ok(third.status === 201 || third.status === 409, `replayed: ${third.status}`);
    let detail = await ok('GET', `/goals/${goal.id}`);
    assert.equal(detail.contributions.length, 1, 'one transfer, whatever the clicks');
    await ok('DELETE', `/transferts/${detail.contributions[0].transferId}`, { reason: 'Contribution supprimée depuis l’objectif' });
    detail = await ok('GET', `/goals/${goal.id}`);
    assert.equal(detail.contributions.length, 0);
  });
});

describe('R32-04 — the 50/30/20 distribution', () => {
  test('proposed from the income of the period, then applied: needs 50 %, wants 30 %, savings 20 %', async () => {
    const courant = (await ok('POST', '/comptes', { label: 'Courant', type: 'AC-02', currency: 'DZD', openingBalance: 1_000_000, openingDate: day(-2, 1) })).account;
    await salary(courant.id);
    const budget = (await ok('POST', '/budgets', { label: 'Mois', periodStart: monthStart(0).toISOString(), periodEnd: new Date(monthStart(1).getTime() - 86_400_000).toISOString(), currency: 'DZD', accountId: courant.id, envelopes: [{ categoryId: await cat('fixed.loyer'), kind: 'fixed', value: 2_000_000 }, { categoryId: await cat('variable.alimentation_boissons'), kind: 'variable', value: 1_000_000 }] })).budget;
    const proposal = await ok('GET', `/budgets/${budget.id}/methode/repartition?methode=M-01`);
    assert.equal(proposal.disponible, true, JSON.stringify(proposal));
    assert.equal(proposal.base, 6_000_000);
    const pocket = (key) => proposal.poches.find((row) => row.cle === key);
    assert.equal(pocket('needs').cible, 3_000_000);
    assert.equal(pocket('wants').cible, 1_800_000);
    assert.equal(pocket('savings').cible, 1_200_000);
    for (const row of proposal.poches.filter((p) => p.enveloppes.length > 0)) {
      assert.equal(row.enveloppes.reduce((sum, e) => sum + e.propose, 0), row.cible, `${row.cle}: the envelopes make the pocket`);
    }
    const applied = await ok('POST', `/budgets/${budget.id}/methode/repartition`, { methode: 'M-01' });
    const view = (await ok('GET', `/budgets/${budget.id}`)).vue;
    const planned = applied.poches.filter((p) => p.enveloppes.length > 0).reduce((sum, p) => sum + p.cible, 0);
    assert.equal(view.totalPrevu.resultat, planned, 'the envelopes now follow the method');
    assert.ok(applied.poches.find((p) => p.cle === 'savings').enveloppes.length >= 1, 'a savings envelope was created');
  });
});

describe('R32-05 — the savings book credits its interest every quarter', () => {
  test('flat within a quarter, a step at the end of March, June, September, December', async () => {
    const { marketSupports } = await import('../../src/services/finance/realMarket.js');
    const livret = marketSupports(new Date('2026-12-05T00:00:00Z')).find((support) => support.key === 'livret');
    const price = (month) => livret.series.find((p) => p.month === month)?.price;
    assert.equal(price('2025-01'), price('2025-02'), 'no interest mid-quarter');
    assert.ok(price('2025-03') > price('2025-02'), 'credited at the end of March');
    assert.equal(price('2025-04'), price('2025-03'));
    assert.equal(price('2025-05'), price('2025-03'));
    assert.ok(price('2025-06') > price('2025-05'));
  });
});

describe('R32-08 — an invoice already issued is recorded with its own number and its scan', () => {
  test('number kept, file attached, served to the organisation only, replaced, removed', async () => {
    const created = await t.request('POST', '/fin/entreprise', { user, json: { name: 'Atelier R32', currency: 'DZD', publicKey: 'PUB-01' } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const as = { 'X-Organisation': created.body.entreprise.id };
    const doc = await t.request('POST', '/fin/entreprise/documents', { user, headers: as, json: { kind: 'sale', number: 'F-2026-118', label: 'Facture papier', issuedAt: '2026-11-20T00:00:00.000Z', lines: [{ label: 'Prestation', quantity: 1, unitPrice: 5_000_000 }], currency: 'DZD' } });
    assert.equal(doc.status, 201, JSON.stringify(doc.body));
    assert.equal(doc.body.document.number, 'F-2026-118', 'its own number');
    const path = `/fin/entreprise/documents/${doc.body.document.id}/justificatif`;
    assert.equal((await t.request('POST', path, { user, headers: as, form: fileForm(PNG, { name: 'facture.png' }) })).status, 201);
    let listed = (await t.request('GET', '/fin/entreprise/documents', { user, headers: as })).body.documents[0];
    assert.equal(listed.attachment.originalName, 'facture.png');
    assert.equal(listed.attachment.storageKey, undefined, 'never the storage key');
    assert.equal((await t.request('GET', path, { user, headers: as, raw: false })).status, 200);
    const stranger = await t.adult({ name: 'Autre' });
    assert.ok([403, 404].includes((await t.request('GET', path, { user: stranger, headers: as })).status), 'not to someone outside');
    assert.equal((await t.request('POST', path, { user, headers: as, form: fileForm(PDF, { name: 'facture.pdf', type: 'application/pdf' }) })).status, 201);
    listed = (await t.request('GET', '/fin/entreprise/documents', { user, headers: as })).body.documents[0];
    assert.equal(listed.attachment.originalName, 'facture.pdf', 'replaced');
    assert.equal(await t.prisma.media.count({ where: { businessDocumentId: listed.id } }), 1);
    assert.equal((await t.request('DELETE', path, { user, headers: as })).status, 200);
    assert.equal((await t.request('GET', path, { user, headers: as })).status, 404);
  });
});

describe('R32-09 — the professional account: a personal account linked to the organisation', () => {
  test('linked by the owner only; a sale received → income, a purchase paid → expense, on that account', async () => {
    const created = await t.request('POST', '/fin/entreprise', { user, json: { name: 'Atelier Pro', currency: 'DZD', publicKey: 'PUB-01' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, who = user) => t.request(method, `/fin/entreprise${path}`, { user: who, headers: as, json });
    const pro = (await ok('POST', '/comptes', { label: 'Compte professionnel', type: 'AC-02', currency: 'DZD', openingBalance: 0, openingDate: day(-1, 1), includeInTotal: false })).account;
    const euro = (await ok('POST', '/comptes', { label: 'Compte euro', type: 'AC-02', currency: 'EUR', openingBalance: 0, openingDate: day(-1, 1) })).account;
    assert.equal((await call('PUT', '', { linkedAccountId: euro.id })).status, 422, 'another currency');
    const stranger = await t.adult({ name: 'Autre' });
    const other = (await t.request('POST', '/fin/comptes', { user: stranger, json: { label: 'Le sien', type: 'AC-02', currency: 'DZD', openingBalance: 0, openingDate: day(-1, 1) } })).body.account;
    assert.equal((await call('PUT', '', { linkedAccountId: other.id })).status, 404, 'never someone else’s account');
    const accountant = await t.adult({ name: 'Comptable' });
    const invited = await call('POST', '/membres', { email: accountant.email, role: 'finance_manager' });
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: accountant });
    const tried = await call('PUT', '', { linkedAccountId: pro.id }, accountant);
    assert.ok([403].includes(tried.status), `owner only: ${tried.status}`);
    const linked = await call('PUT', '', { linkedAccountId: pro.id });
    assert.equal(linked.status, 200, JSON.stringify(linked.body));

    const issuedAt = day(0, 1);
    const sale = (await call('POST', '/documents', { kind: 'sale', label: 'Prestation', issuedAt, lines: [{ label: 'Mission', quantity: 1, unitPrice: 3_000_000 }], currency: 'DZD' })).body.document;
    const paid = await call('POST', `/documents/${sale.id}/reglements`, { value: 1_000_000, currency: 'DZD', receivedAt: issuedAt, method: 'virement' });
    assert.equal(paid.status, 201, JSON.stringify(paid.body));
    await call('POST', '/documents', { kind: 'purchase', number: 'FRN-77', label: 'Fournitures', issuedAt, amountExcl: 400_000, currency: 'DZD', reglement: { receivedAt: issuedAt, method: 'especes' } });
    const rows = await t.prisma.finTransaction.findMany({ where: { accountId: pro.id }, orderBy: { value: 'desc' } });
    assert.deepEqual(rows.map((r) => [r.kind, r.value, r.userId]), [['income', 1_000_000, user.id], ['expense', 400_000, user.id]]);
    const movements = (await ok('GET', `/transactions?accountId=${pro.id}`));
    assert.ok(JSON.stringify(movements).includes('Encaissement'), 'seen in Mouvements');

    assert.equal((await call('PUT', '', { linkedAccountId: null })).status, 200, 'unlinked');
    await call('POST', `/documents/${sale.id}/reglements`, { value: 500_000, currency: 'DZD', receivedAt: issuedAt });
    assert.equal(await t.prisma.finTransaction.count({ where: { accountId: pro.id } }), 2, 'nothing more once unlinked');
  });
});

describe('R32-11 — the net flow tells every movement in and out (the client’s capture of 11:56)', () => {
  test('salary 60 000, two transfers of 8 000 to savings accounts: per account and on the total', async () => {
    const courant = (await ok('POST', '/comptes', { label: 'Compte courant', type: 'AC-02', currency: 'DZD', openingBalance: 0, openingDate: day(-2, 1) })).account;
    const fonds = (await ok('POST', '/comptes', { label: "Fonds d'urgence", type: 'AC-04', currency: 'DZD', openingBalance: 0, openingDate: day(-2, 1), includeInTotal: false })).account;
    const longTerm = (await ok('POST', '/comptes', { label: 'Épargne long terme', type: 'AC-04', currency: 'DZD', openingBalance: 0, openingDate: day(-2, 1) })).account;
    await ok('POST', '/transactions', { kind: 'income', value: 6_000_000, currency: 'DZD', occurredAt: day(0, 1), accountId: courant.id, categoryId: await cat('income.salaire_net') });
    await ok('POST', '/transferts', { fromAccountId: courant.id, toAccountId: fonds.id, value: 800_000, occurredAt: day(0, 2) });
    await ok('POST', '/transferts', { fromAccountId: courant.id, toAccountId: longTerm.id, value: 800_000, occurredAt: day(0, 2) });

    const one = (await ok('GET', `/accueil?accountId=${courant.id}`)).synthese;
    assert.equal(one.revenus.resultat, 6_000_000, 'income stays income');
    assert.equal(one.fluxNet.resultat, 6_000_000 - 1_600_000, 'the current account: both transfers went out');
    assert.equal(one.fluxDetail.virementsSortants, 1_600_000);

    const total = (await ok('GET', '/accueil')).synthese;
    assert.equal(total.fluxNet.resultat, 6_000_000 - 800_000, 'the total: only the transfer to the account kept apart leaves it');
    // R33: the transfer between two accounts of the total is never shown twice — only the one that left it.
    assert.equal(total.fluxDetail.virementsSortants, 800_000);
    assert.equal(total.fluxDetail.virementsEntrants, 0);

    const got = await ok('GET', `/rapport?accountId=${courant.id}`);
    const report = got.rapport ?? got;
    assert.ok(report.sections?.R01, Object.keys(report).join());
    {
      const r = report.sections.R01;
      assert.equal(r.soldeFin.resultat, r.soldeDebut.resultat + r.fluxNet.resultat, 'start + flux = end');
    }
  });
});

describe('R32-12 — the safety reserve: the person chooses the method', () => {
  test('salary months by default; the ratio of the savings (C12) kept and chosen; the Accueil follows', async () => {
    const courant = (await ok('POST', '/comptes', { label: 'Courant', type: 'AC-02', currency: 'DZD', openingBalance: 5_000_000, openingDate: day(-2, 1) })).account;
    await ok('POST', '/comptes', { label: 'Livret', type: 'AC-04', currency: 'DZD', openingBalance: 9_000_000, openingDate: day(-2, 1) });
    await salary(courant.id);
    const first = await ok('GET', '/reserve/securite');
    assert.equal(first.methode, 'salaire', 'the default');
    assert.deepEqual(first.methodes, ['salaire', 'epargne']);
    assert.equal(first.capital, null, 'no goal yet');
    assert.equal(first.parMethode.epargne.epargneLiquide, 9_000_000, 'the ratio is computed beside');
    assert.equal((await call('PUT', '/reserve/securite/methode', { methode: 'autre' })).status, 400);
    const chosen = await ok('PUT', '/reserve/securite/methode', { methode: 'epargne' });
    assert.equal(chosen.methode, 'epargne');
    assert.equal(chosen.capital, 9_000_000);
    assert.equal(chosen.moisReserve.formule_id, 'F014');
    const home = (await ok('GET', '/accueil')).reserve;
    assert.equal(home.capital, 9_000_000, 'the Accueil reads the method chosen');
    assert.equal(home.hasReserve, true);
    assert.equal((await ok('GET', '/reserve/securite')).methode, 'epargne', 'remembered');
  });
});
