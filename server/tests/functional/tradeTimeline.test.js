import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { tradeSetUp } from '../helpers/tradeFile.js';
import { timelineCircuits, timelineOf } from '../../src/services/tradeTimeline.service.js';
import { TIMELINE } from '../../src/constants/tradeTimeline.js';

// R61-22 (2026-12-26): the sheet « Chronogrammes » (PL-001 to PL-052) of the trade cahier on a file — weeks J0 to S8 from
// the qualification, the statuses « à planifier », « en cours », « accepté », « bloqué », and the activities past their window.

describe('R61-22 — the planning, pure', () => {
  test('the 52 activities of the sheet, each window inside J0 to S8', () => {
    assert.equal(TIMELINE.length, 52);
    for (const a of TIMELINE) assert.ok(a.debut >= 0 && a.fin >= a.debut && a.fin <= 8, a.id);
  });

  test('PL-001 to PL-007 for a TLI file, dated from the opening; the counts of the sheet', () => {
    const plan = timelineOf({ openedAt: '2026-12-01', circuits: ['TLI'], steps: [{ activity: 'PL-001', status: 'accepted' }, { activity: 'PL-002', status: 'blocked', note: 'Quittance attendue' }], now: new Date('2026-12-22T12:00:00Z') });
    assert.deepEqual(plan.activites.map((a) => a.id), ['PL-001', 'PL-002', 'PL-003', 'PL-004', 'PL-005', 'PL-006', 'PL-007']);
    const [first, second, third, fourth] = plan.activites;
    // PL-001 covers weeks 0 and 1: from the opening day to the eve of week 2.
    assert.deepEqual([first.du, first.au], ['2026-12-01', '2026-12-14']);
    assert.equal(first.horsFenetre, false); // accepted, never late
    assert.equal(second.motif, 'Quittance attendue');
    assert.equal(second.au, '2026-12-21');
    assert.equal(second.horsFenetre, true); // blocked and its window is over
    assert.deepEqual([third.du, third.au, third.horsFenetre], ['2026-12-15', '2026-12-21', true]);
    assert.equal(fourth.horsFenetre, false); // weeks 3-4, still open
    assert.deepEqual(plan.compteurs, { planned: 5, in_progress: 0, accepted: 1, blocked: 1, horsFenetre: 2 });
    assert.equal(plan.semaineCourante, 3);
  });

  test('guarantees add their own activities: issued GSE, received GRE, a call GAP', () => {
    assert.deepEqual(timelineCircuits('TLI', []), ['TLI']);
    assert.deepEqual(timelineCircuits('CDI', [{ direction: 'issued', calls: [] }, { direction: 'received', calls: [{ id: 'x' }] }]), ['CDI', 'GSE', 'GRE', 'GAP']);
    assert.equal(timelineOf({ openedAt: null, circuits: ['TLI'] }), null);
  });
});

describe('R61-22 — the planning on a file', () => {
  let t;
  before(async () => {
    t = await boot();
  });
  beforeEach(() => t.reset());
  after(() => t.close());

  test('no planning before the qualification; then the activities of the circuit, moved and journalled', async () => {
    const s = await tradeSetUp(t);
    assert.equal((await s.call('GET', s.base)).body.chronogramme, null);
    assert.equal((await s.call('PUT', `${s.base}/chronogramme/PL-001`, { status: 'in_progress' })).status, 409);
    assert.equal((await s.call('POST', `${s.base}/qualification`, { nature: 'goods', circuit: 'TLI' })).status, 200);

    const plan = (await s.call('GET', s.base)).body.chronogramme;
    assert.equal(plan.activites.length, 7);
    assert.ok(plan.activites.every((a) => a.statut === 'planned'));

    const moved = await s.call('PUT', `${s.base}/chronogramme/PL-001`, { status: 'in_progress' });
    assert.equal(moved.status, 200, JSON.stringify(moved.body).slice(0, 200));
    assert.equal(moved.body.activite.statut, 'in_progress');
    // A blocked activity states its reason; an activity of another circuit is not in this file.
    assert.equal((await s.call('PUT', `${s.base}/chronogramme/PL-002`, { status: 'blocked' })).status, 422);
    assert.equal((await s.call('PUT', `${s.base}/chronogramme/PL-002`, { status: 'blocked', note: 'Quittance attendue' })).status, 200);
    assert.equal((await s.call('PUT', `${s.base}/chronogramme/PL-013`, { status: 'accepted' })).status, 404);
    assert.equal((await s.call('PUT', `${s.base}/chronogramme/PL-001`, { status: 'done' })).status, 400);

    const after = (await s.call('GET', s.base)).body.chronogramme;
    assert.equal(after.compteurs.in_progress, 1);
    assert.equal(after.compteurs.blocked, 1);
    assert.equal(after.activites.find((a) => a.id === 'PL-002').motif, 'Quittance attendue');
    const logged = await t.prisma.finOrganizationJournal.count({ where: { businessId: s.businessId, action: 'trade.timelineMoved' } });
    assert.equal(logged, 2);
  });

  test('a reader sees the planning but cannot move it; another organisation gets nothing', async () => {
    const s = await tradeSetUp(t);
    await s.call('POST', `${s.base}/qualification`, { nature: 'goods', circuit: 'TLI' });
    const reader = await s.colleague('reader');
    assert.ok((await s.call('GET', s.base, undefined, reader)).body.chronogramme);
    assert.equal((await s.call('PUT', `${s.base}/chronogramme/PL-001`, { status: 'accepted' }, reader)).status, 403);
    const other = await tradeSetUp(t, { name: 'Autre' });
    assert.equal((await other.call('PUT', `${s.base}/chronogramme/PL-001`, { status: 'accepted' })).status, 404);
  });
});
