import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { ALERT_MIN_REQUESTS, checkAlert, countAnswer, flushMetrics, metricsBoard, recentWindow, resetMetricsState } from '../../src/services/techMetrics.service.js';

// R60-7 (SRV-0022, 0069, 0158, 0207): the answers are counted by hour and route, the administration reads the error rate
// and the latency, and an alert is recorded when the last minutes are bad.

let t;
before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  await t.prisma.techMetricHour.deleteMany({});
  resetMetricsState();
});
after(() => t.close());

describe('technical metrics', () => {
  test('answers are counted by hour and route; the board gives rate, average and the 95 % bound; nothing answered is « non calculé », not 0', async () => {
    const empty = await metricsBoard({ hours: 24 });
    assert.equal(empty.total.reponses, 0);
    assert.equal(empty.total.tauxErreurServeur, null);
    assert.equal(empty.total.moyenneMs, null);

    for (let i = 0; i < 18; i += 1) countAnswer({ method: 'GET', route: '/api/a', status: 200, durationMs: 50 });
    countAnswer({ method: 'GET', route: '/api/a', status: 500, durationMs: 400 });
    countAnswer({ method: 'GET', route: '/api/a', status: 404, durationMs: 3000 });
    await flushMetrics();
    countAnswer({ method: 'GET', route: '/api/a', status: 200, durationMs: 50 }); // second flush adds to the same row
    const board = await metricsBoard({ hours: 24 });
    assert.equal(board.total.reponses, 21);
    assert.equal(board.total.erreursServeur, 1);
    assert.equal(board.total.erreursClient, 1);
    assert.equal(board.total.tauxErreurServeur, Math.round((1 / 21) * 10000) / 10000);
    assert.equal(board.total.lentes, 1);
    assert.equal(board.total.maxMs, 3000);
    assert.equal(board.total.p95SousMs, 1000); // 19 of 21 under 100 ms, 1 under 1 s, 1 beyond 2 s: 95 % reached in the third band
    assert.equal(board.parRoute[0].route, 'GET /api/a');
  });

  test('a real request is counted with its masked route, the health check is not, and the board is for administrators only', async () => {
    await t.request('GET', '/health');
    await t.request('GET', '/nothing-here');
    await new Promise((r) => setTimeout(r, 200));
    await flushMetrics();
    const rows = await t.prisma.techMetricHour.findMany();
    assert.ok(rows.length >= 1);
    assert.ok(rows.every((r) => !r.route.includes('/health')));
    const admin = await t.admin();
    const ok = await t.request('GET', '/admin/metrics?heures=24', { user: admin });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.total.reponses >= 1);
    const user = await t.user();
    assert.equal((await t.request('GET', '/admin/metrics', { user })).status, 403);
  });

  test('the alert needs enough answers, is recorded once an hour, and reports the share — never on a quiet window', async () => {
    for (let i = 0; i < ALERT_MIN_REQUESTS - 1; i += 1) countAnswer({ method: 'GET', route: '/api/x', status: 500, durationMs: 10 });
    assert.equal(checkAlert(), null); // not enough answers: no alert
    for (let i = 0; i < 40; i += 1) countAnswer({ method: 'GET', route: '/api/x', status: 200, durationMs: 10 });
    assert.ok(recentWindow().total >= ALERT_MIN_REQUESTS);
    assert.match(checkAlert(), /erreur serveur/);
    assert.equal(checkAlert(), null); // once an hour
    for (let i = 0; i < 50 && (await t.prisma.techIncident.count({ where: { kind: 'alert' } })) === 0; i += 1) await new Promise((r) => setTimeout(r, 50));
    assert.equal((await t.prisma.techIncident.count({ where: { kind: 'alert' } })), 1);

    resetMetricsState();
    for (let i = 0; i < 100; i += 1) countAnswer({ method: 'GET', route: '/api/x', status: 200, durationMs: 10 });
    assert.equal(checkAlert(), null);
  });

  // SRV-0207 (2026-12-24): the events of the period — made, published, waiting, publication delay.
  test('the board counts the durable events and their publication delay', async () => {
    const empty = (await metricsBoard({ hours: 24 })).evenements;
    assert.equal(empty.delaiPublicationMoyenMs, null, 'nothing published: not computed, not 0');
    const owner = await t.adult();
    const org = (await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Mesures', currency: 'DZD' } })).body.entreprise;
    await t.request('POST', '/fin/entreprise/projets', { user: owner, headers: { 'X-Organisation': org.id }, json: { name: 'P', nature: 'construction', budget: 100000, currency: 'DZD' } });
    const before = (await metricsBoard({ hours: 24 })).evenements;
    assert.ok(before.produits >= 2, 'the organisation and the project are events');
    const one = await t.prisma.finOutboxEvent.findFirst({ where: { businessId: org.id, publishedAt: null }, orderBy: { seq: 'asc' } });
    if (one) await t.prisma.finOutboxEvent.update({ where: { seq: one.seq }, data: { publishedAt: new Date(one.occurredAt.getTime() + 1500) } });
    const after = (await metricsBoard({ hours: 24 })).evenements;
    assert.ok(after.publies >= 1);
    assert.ok(after.delaiPublicationMoyenMs >= 0);
    assert.equal(typeof after.enAttente, 'number');
  });
});
