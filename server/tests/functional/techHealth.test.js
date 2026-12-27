import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { requestContext } from '../../src/services/techRequestContext.js';
import { recordIncident } from '../../src/services/techIncidents.service.js';
import { resetQueryStats } from '../../src/services/techQueries.service.js';
import { startProfile } from '../../src/services/techProfiler.service.js';

// 2026-12-27 (/admin/incidents): the four measures the administration asked for — the live state of the server, the
// database time of a slow answer, the slowest queries and the processor measure (flame graph). Administrators only.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

describe('server health', () => {
  test('only an administrator reads the state, the queries and the measures', async () => {
    const user = await t.user();
    for (const [method, path] of [['GET', '/admin/serveur'], ['GET', '/admin/requetes-lentes'], ['GET', '/admin/profils'], ['POST', '/admin/profils']]) {
      assert.equal((await t.request(method, path, { user, json: method === 'POST' ? { secondes: 10 } : undefined })).status, 403, path);
    }
    const admin = await t.admin();
    const state = await t.request('GET', '/admin/serveur', { user: admin });
    assert.equal(state.status, 200);
    assert.ok(state.body.memoire.totalMo > 0);
  });

  test('the database queries of a real answer are timed and listed, with « ? » in place of the values', async () => {
    resetQueryStats();
    const admin = await t.admin();
    await t.request('GET', '/admin/metrics?heures=24', { user: admin });
    const board = await t.request('GET', '/admin/requetes-lentes?tri=total', { user: admin });
    assert.equal(board.status, 200);
    assert.ok(board.body.appels > 0);
    assert.ok(board.body.requetes.every((r) => r.appels >= 1 && r.totalMs >= 0));
    assert.ok(!JSON.stringify(board.body).includes(admin.email), 'no value of a query is kept');
    const reset = await t.request('POST', '/admin/requetes-lentes/reinitialiser', { user: admin, json: {} });
    assert.equal(reset.status, 200);
  });

  test('the queries of one answer are added to it — a slow answer keeps its database time', async () => {
    const store = { dbQueries: 0, dbMs: 0 };
    await requestContext.run(store, async () => {
      await t.prisma.user.count();
      await t.prisma.techIncident.count();
    });
    assert.equal(store.dbQueries, 2);
    assert.ok(store.dbMs > 0);
    recordIncident({ kind: 'slow', method: 'GET', route: '/api/x', status: 200, durationMs: 2500, dbMs: 1800.4, dbQueries: 14 });
    let row = null;
    for (let i = 0; i < 50 && !row; i += 1) {
      row = await t.prisma.techIncident.findFirst({ where: { kind: 'slow' } });
      if (!row) await new Promise((r) => setTimeout(r, 50));
    }
    assert.deepEqual([row.dbMs, row.dbQueries], [1800, 14]);
    const admin = await t.admin();
    const list = await t.request('GET', '/admin/incidents?jours=1&type=slow', { user: admin });
    assert.equal(list.body.incidents[0].dbMs, 1800);
    assert.equal(list.body.routes[0].avgDbMs, 1800);
  });

  test('a measure: one at a time, kept with its flame tree, downloadable, then deleted; only 10, 30 or 60 seconds', async () => {
    const admin = await t.admin();
    assert.equal((await t.request('POST', '/admin/profils', { user: admin, json: { secondes: 5 } })).status, 400);
    const started = await startProfile(0.4, admin.id);
    const busy = await t.request('POST', '/admin/profils', { user: admin, json: { secondes: 10 } });
    assert.equal(busy.status, 409);
    assert.equal(busy.body.error.details.reason, 'profileRunning');
    const running = await t.request('GET', '/admin/profils', { user: admin });
    assert.equal(running.body.enCours.id, started.id);
    for (let i = 0; i < 200000; i += 1) Math.sqrt(i); // something to measure
    await started.done;

    const list = await t.request('GET', '/admin/profils', { user: admin });
    assert.equal(list.body.enCours, null);
    assert.equal(list.body.mesures[0].id, started.id);
    const one = await t.request('GET', `/admin/profils/${started.id}`, { user: admin });
    assert.equal(one.status, 200, JSON.stringify(one.body).slice(0, 300));
    assert.ok(one.body.arbre && one.body.arbre.t > 0);
    assert.ok(one.body.echantillons > 0);
    const file = await t.request('GET', `/admin/profils/${started.id}/fichier`, { user: admin });
    assert.equal(file.status, 200, JSON.stringify(file.body));
    assert.match(file.headers.get('content-disposition') ?? '', /cpuprofile/);
    assert.equal((await t.request('GET', '/admin/profils/../../etc', { user: admin })).status, 404);
    assert.equal((await t.request('GET', '/admin/profils/abc', { user: admin })).status, 404);
    assert.equal((await t.request('DELETE', `/admin/profils/${started.id}`, { user: admin })).status, 204);
    assert.equal((await t.request('GET', `/admin/profils/${started.id}`, { user: admin })).status, 404);
  });
});
