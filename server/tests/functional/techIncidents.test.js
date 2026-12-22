import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { maskRoute, recordIncident, shortMessage } from '../../src/services/techIncidents.service.js';

// 2026-12-10 (the client: « une erreur est survenue », lenteurs et bugs en ligne): the incidents of the site are
// kept for the administration — the browsers' reports, the server's errors and slow answers — without personal data.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const settle = async (count) => {
  for (let i = 0; i < 50; i += 1) {
    if ((await t.prisma.techIncident.count()) >= count) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
};

describe('technical incidents', () => {
  test('identifiers, numbers and e-mails are masked; the message keeps its last line, never the call above it', () => {
    assert.equal(maskRoute('/api/fin/entreprise/projets/cmj3x9a8b0001abcdefghijkl/jalons?x=1'), '/api/fin/entreprise/projets/:id/jalons');
    assert.equal(maskRoute('/api/users/42/a@b.dz'), '/api/users/:id/:id');
    const prismaError = Object.assign(new Error('\nInvalid `prisma.finBudget.findFirst()` invocation:\n\n→ 12 where: { email: "x@y.dz" }\n\nDatabase error. Message: pool timeout'), { code: 'P2024' });
    assert.equal(shortMessage(prismaError), 'P2024 Database error. Message: pool timeout');
  });

  test('every answer has a reference; a browser reports what it met; only the administration reads the journal', async () => {
    const health = await t.request('GET', '/health');
    assert.match(health.headers.get('x-reference'), /^[0-9a-f]{8}$/);

    const member = await t.adult();
    const reported = await t.request('POST', '/incidents', { user: member, json: { kind: 'network', method: 'GET', route: '/fin/aujourdhui', status: 0, durationMs: 15000, page: '/app' } });
    assert.equal(reported.status, 204);
    assert.equal((await t.request('POST', '/incidents', { json: { kind: 'server', method: 'GET', route: '/x' } })).status, 400, 'a browser cannot claim a server error');
    recordIncident({ kind: 'server', method: 'POST', route: '/api/fin/entreprise/projets/cmj3x9a8b0001abcdefghijkl', status: 500, message: 'P2024 pool timeout', reference: 'abcd1234' });
    recordIncident({ kind: 'slow', method: 'GET', route: '/api/fin/aujourdhui', status: 200, durationMs: 3500 });
    await settle(3);

    assert.equal((await t.request('GET', '/admin/incidents', { user: member })).status, 403);
    const admin = await t.admin();
    const view = (await t.request('GET', '/admin/incidents?jours=7', { user: admin })).body;
    assert.deepEqual(view.counts, { server: 1, slow: 1, client: 0, network: 1, alert: 0 });
    const network = view.incidents.find((row) => row.kind === 'network');
    assert.equal(network.userId, member.id);
    assert.equal(network.page, '/app');
    assert.equal(view.incidents.find((row) => row.kind === 'server').route, '/api/fin/entreprise/projets/:id');
    const onlySlow = (await t.request('GET', '/admin/incidents?type=slow', { user: admin })).body;
    assert.deepEqual(onlySlow.incidents.map((row) => row.durationMs), [3500]);
  });
});
