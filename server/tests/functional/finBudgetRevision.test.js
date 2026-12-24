import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// Point 18 de QUESTIONS_AU_CLIENT.md (24/12) — a budget revision is approved by someone other than its author; the variation
// (CAL-0091) reads the last APPROVED amount against the initial one.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const DA = (n) => n * 100;
const MONTH = new Date().toISOString().slice(0, 7);

async function setUp({ withManager }) {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Blida', currency: 'DZD', publicKey: 'PUB-06' } });
  assert.equal(created.status, 201);
  const businessId = created.body.entreprise.id;
  let manager = null;
  if (withManager) {
    manager = await t.adult();
    await t.prisma.finOrganizationMember.create({ data: { businessId, userId: manager.id, email: manager.email, role: 'finance_manager', status: 'active', acceptedAt: new Date() } });
  }
  const as = (user) => (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user, headers: { 'X-Organisation': businessId }, json });
  return { owner, manager, ownerCall: as(owner), managerCall: manager ? as(manager) : null, businessId };
}

describe('budget revision (point 18)', () => {
  test('a sole holder revises at once, and the line says it was approved by its author', async () => {
    const { ownerCall } = await setUp({ withManager: false });
    assert.equal((await ownerCall('PUT', '/budgets', { category: 'loyer', month: MONTH, amount: DA(100_000) })).status, 200);
    const revised = await ownerCall('PUT', '/budgets', { category: 'loyer', month: MONTH, amount: DA(120_000) });
    assert.equal(revised.status, 200, JSON.stringify(revised.body).slice(0, 200));
    assert.equal(revised.body.budget.amount, DA(120_000));
    assert.equal(revised.body.budget.initialAmount, DA(100_000));
    assert.equal(revised.body.budget.selfApproved, true);
    assert.equal(revised.body.budget.revisionAmount, null);
  });

  test('with another approver, a revision waits: the amount in force stays, only the OTHER person approves it', async () => {
    const { ownerCall, managerCall } = await setUp({ withManager: true });
    await ownerCall('PUT', '/budgets', { category: 'loyer', month: MONTH, amount: DA(100_000) });
    const proposed = await ownerCall('PUT', '/budgets', { category: 'loyer', month: MONTH, amount: DA(130_000) });
    assert.equal(proposed.status, 200);
    assert.equal(proposed.body.budget.amount, DA(100_000), 'the amount in force does not move');
    assert.equal(proposed.body.budget.revisionAmount, DA(130_000));
    const id = proposed.body.budget.id;

    // The variation still reads the approved amount: nothing moved yet.
    let board = (await ownerCall('GET', '/tableau-de-bord')).body.mesuresBudget;
    assert.equal(board.variationMois.resultat, 0);

    // The author cannot approve; the list does not offer it to them but offers it to the other.
    assert.equal((await ownerCall('POST', `/budgets/${id}/revision`, { decision: 'approve' })).status, 403);
    const ownerList = (await ownerCall('GET', `/budgets?mois=${MONTH}`)).body.budgets[0];
    const managerList = (await managerCall('GET', `/budgets?mois=${MONTH}`)).body.budgets[0];
    assert.equal(ownerList.peutApprouver, false);
    assert.equal(managerList.peutApprouver, true);

    const approved = await managerCall('POST', `/budgets/${id}/revision`, { decision: 'approve' });
    assert.equal(approved.status, 200, JSON.stringify(approved.body).slice(0, 200));
    assert.equal(approved.body.budget.amount, DA(130_000));
    assert.equal(approved.body.budget.selfApproved, false);
    assert.equal(approved.body.budget.revisionAmount, null);
    board = (await ownerCall('GET', '/tableau-de-bord')).body.mesuresBudget;
    assert.equal(board.variationMois.resultat, DA(30_000), 'last approved − initial');
    // Nothing waits any more.
    assert.equal((await managerCall('POST', `/budgets/${id}/revision`, { decision: 'approve' })).status, 409);
  });

  test('a refused revision leaves the amount; giving back the amount in force withdraws a pending one; a stranger is refused', async () => {
    const { businessId, ownerCall, managerCall } = await setUp({ withManager: true });
    await ownerCall('PUT', '/budgets', { category: 'assurance', month: MONTH, amount: DA(10_000) });
    const id = (await ownerCall('PUT', '/budgets', { category: 'assurance', month: MONTH, amount: DA(15_000) })).body.budget.id;
    const refused = await managerCall('POST', `/budgets/${id}/revision`, { decision: 'refuse' });
    assert.equal(refused.status, 200);
    assert.equal(refused.body.budget.amount, DA(10_000));
    assert.equal(refused.body.budget.revisionAmount, null);

    await ownerCall('PUT', '/budgets', { category: 'assurance', month: MONTH, amount: DA(12_000) });
    const withdrawn = await ownerCall('PUT', '/budgets', { category: 'assurance', month: MONTH, amount: DA(10_000) });
    assert.equal(withdrawn.body.budget.revisionAmount, null);
    assert.equal(withdrawn.body.budget.amount, DA(10_000));

    const stranger = await t.adult();
    const refusedStranger = await t.request('POST', `/fin/entreprise/budgets/${id}/revision`, { user: stranger, headers: { 'X-Organisation': businessId }, json: { decision: 'approve' } });
    assert.ok([403, 404].includes(refusedStranger.status), String(refusedStranger.status));
    // And the line was not approved by the attempt.
    assert.equal((await t.prisma.finBusinessBudget.findUnique({ where: { id } })).amount, DA(10_000));
  });
});
