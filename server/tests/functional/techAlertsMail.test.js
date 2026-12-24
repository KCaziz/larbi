import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { outbox } from '../../src/services/mail.service.js';
import { checkAlert, checkJobs, countAnswer, resetMetricsState } from '../../src/services/techMetrics.service.js';

// SRV-0022, 0069, 0158 (2026-12-24): an alert leaves the application by e-mail to the administrators; a stuck event queue
// raises an alert too.

let t;
before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  resetMetricsState();
  outbox.length = 0;
});
after(() => t.close());

const settle = () => new Promise((r) => setTimeout(r, 300));

describe('technical alerts', () => {
  test('too many server errors → an incident and an e-mail to each administrator, once an hour', async () => {
    const admin = await t.admin();
    await t.adult();
    const now = Date.now();
    for (let i = 0; i < 60; i += 1) countAnswer({ method: 'GET', route: '/api/x', status: i < 20 ? 500 : 200, durationMs: 50 }, now);
    const message = checkAlert(now);
    assert.match(message, /erreur serveur/);
    await settle();
    assert.deepEqual(outbox.map((m) => m.to), [admin.email], 'administrators only');
    assert.match(outbox[0].text, /Incidents techniques/);
    assert.equal(checkAlert(now + 60_000), null, 'not twice in the hour');
  });

  test('an event not published after 15 minutes raises an alert', async () => {
    const admin = await t.admin();
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
    assert.equal(await checkJobs(t.prisma, Date.now()), null, 'nothing waiting long: no alert');
    await t.prisma.finOutboxEvent.updateMany({ where: { businessId: created.body.entreprise.id }, data: { publishedAt: null, occurredAt: new Date(Date.now() - 20 * 60_000) } });
    const message = await checkJobs(t.prisma, Date.now() + 1);
    assert.match(message, /non publié/);
    await settle();
    assert.ok(outbox.some((m) => m.to === admin.email));
    const incident = await t.prisma.techIncident.findFirst({ where: { kind: 'alert', method: 'JOB' } });
    assert.ok(incident);
  });
});
