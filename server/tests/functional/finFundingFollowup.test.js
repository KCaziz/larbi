import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// TST-00174 (24/12): the follow-up after a funding, with default rules to be confirmed by the client.
// A bank loan of 3 000 000 DA, confirmed and expected on 2026-11-01. Paid since then: 1 200 000 (machine)
// and 300 000 (fitting); a rejected 900 000 and a 500 000 paid in EUR do not count; an expense paid
// before the funding (2026-10-01) does not count either. Used 1 500 000 → remaining 1 500 000, 50 %.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const D = (s) => new Date(`${s}T12:00:00.000Z`);

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-05' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  const project = (await call('POST', '/projets', { name: 'Atelier neuf', nature: 'industrie', budget: C(5_000_000), currency: 'DZD' })).body.projet;
  const loan = await call('POST', `/projets/${project.id}/financements`, { kind: 'credit', label: 'Crédit banque', amount: C(3_000_000), currency: 'DZD', status: 'confirmed', expectedAt: '2026-11-01', annualCostRate: 0.07, durationMonths: 60 });
  assert.equal(loan.status, 201, JSON.stringify(loan.body));
  return { owner, call, project, loan: loan.body.source, as };
}

async function expense(projectId, createdById, amount, currency, spentAt, status, paidAt) {
  await t.prisma.finBusinessProjectExpense.create({ data: { projectId, label: `Dépense ${amount}`, amount: C(amount), currency, spentAt: D(spentAt), status, paidAt: paidAt ? D(paidAt) : null, proofRef: 'FAC-1', createdById, ...(currency !== 'DZD' ? { rate: 250, rateDate: D(spentAt), rateSource: 'BA' } : {}) } });
}

describe('TST-00174 the follow-up after a funding', () => {
  test('figures, a late engagement, closing only with evidence, a verified snapshot', async () => {
    const { owner, call, project, loan } = await setUp();
    const base = `/projets/${project.id}/financements/${loan.id}`;
    await expense(project.id, owner.id, 1_200_000, 'DZD', '2026-11-10', 'validated', '2026-11-12');
    await expense(project.id, owner.id, 300_000, 'DZD', '2026-12-01', 'submitted', '2026-12-02');
    await expense(project.id, owner.id, 900_000, 'DZD', '2026-11-15', 'rejected', '2026-11-16');
    await expense(project.id, owner.id, 2_000, 'EUR', '2026-11-20', 'validated', '2026-11-21');
    await expense(project.id, owner.id, 400_000, 'DZD', '2026-10-01', 'validated', '2026-10-02');
    await expense(project.id, owner.id, 700_000, 'DZD', '2026-12-05', 'validated', null);

    const late = await call('POST', `${base}/suivi`, { kind: 'report', label: 'Rapport trimestriel', dueAt: '2026-12-15' });
    assert.equal(late.status, 201, JSON.stringify(late.body));
    const later = await call('POST', `${base}/suivi`, { kind: 'repayment', label: 'Première échéance', dueAt: '2099-01-31' });
    assert.equal(later.status, 201);

    const r = await call('GET', `${base}/suivi`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.figures.used, C(1_500_000), 'only paid, non-rejected DZD expenses since the funding');
    assert.equal(r.body.figures.remaining, C(1_500_000));
    assert.equal(r.body.figures.usedRate, 50);
    assert.equal(r.body.figures.overUsed, false);
    assert.equal(r.body.figures.engagements.late, 1);
    assert.equal(r.body.engagements.find((e) => e.label === 'Rapport trimestriel').late, true);
    assert.equal(r.body.engagements.find((e) => e.label === 'Première échéance').late, false);

    const id = late.body.engagement.id;
    const noProof = await call('PUT', `${base}/suivi/${id}`, { status: 'done' });
    assert.equal(noProof.status, 422);
    assert.equal(noProof.body.error.details.reason, 'evidenceRequired');
    const done = await call('PUT', `${base}/suivi/${id}`, { status: 'done', evidence: 'RAP-T4-2026' });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.equal(done.body.engagement.late, false);
    assert.ok(done.body.engagement.doneAt);

    const snap = await call('POST', `${base}/instantanes`, {});
    assert.equal(snap.status, 201, JSON.stringify(snap.body));
    assert.match(snap.body.snapshot.fingerprint, /^[0-9a-f]{64}$/);
    const again = await call('GET', `${base}/suivi`);
    assert.equal(again.body.snapshots.length, 1);
    assert.equal(again.body.snapshots[0].verified, true);
    assert.equal(again.body.snapshots[0].figures.engagements.late, 0);

    // An altered snapshot is no longer verified.
    await t.prisma.finProjectFundingSnapshot.update({ where: { id: snap.body.snapshot.id }, data: { figures: { ...again.body.snapshots[0].figures, used: 1 } } });
    assert.equal((await call('GET', `${base}/suivi`)).body.snapshots[0].verified, false);

    const journal = await t.prisma.finOrganizationJournal.findMany({ where: { objectId: project.id, action: { startsWith: 'funding.' } } });
    const actions = journal.map((j) => j.action);
    for (const a of ['funding.followupCreated', 'funding.followupUpdated', 'funding.snapshotTaken']) assert.ok(actions.includes(a), a);
  });

  test('a planned funding has no follow-up; a stranger sees nothing; a bad body is refused', async () => {
    const { call, project } = await setUp();
    const planned = (await call('POST', `/projets/${project.id}/financements`, { kind: 'aide_publique', label: 'Aide', amount: C(500_000), currency: 'DZD', status: 'planned' })).body.source;
    const base = `/projets/${project.id}/financements/${planned.id}`;
    const r = await call('POST', `${base}/suivi`, { kind: 'report', label: 'Rapport', dueAt: '2027-01-31' });
    assert.equal(r.status, 409);
    assert.equal(r.body.error.details.reason, 'fundingNotObtained');
    assert.equal((await call('POST', `${base}/instantanes`, {})).status, 409);
    assert.equal((await call('GET', `${base}/suivi`)).body.obtained, false);
    assert.equal((await call('POST', `${base}/suivi`, { kind: 'loan', label: 'X', dueAt: '2027-01-31' })).status, 400);

    const stranger = await t.adult();
    const other = (await t.request('POST', '/fin/entreprise', { user: stranger, json: { name: 'Autre', currency: 'DZD', publicKey: 'PUB-05' } })).body.entreprise;
    const seen = await t.request('GET', `/fin/entreprise${base}/suivi`, { user: stranger, headers: { 'X-Organisation': other.id } });
    assert.equal(seen.status, 404);
  });
});
