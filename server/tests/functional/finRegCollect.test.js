import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { collectDueSources, textPrint } from '../../src/services/finRegCollect.service.js';

// SRV-0015 (2026-12-24): the official sources are read again by the server; a change is flagged « à relire », never applied.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const ago = (hours) => new Date(Date.now() - hours * 3_600_000);
const page = (body) => async () => ({ ok: true, status: 200, text: async () => `<html><head><script>var t=${Math.random()}</script></head><body>${body}</body></html>` });

describe('collecting the official sources', () => {
  test('the first reading records the print; a changed text flags the source and tells the administrators; an error is kept', async () => {
    assert.equal(textPrint('<p>Article  1</p>'), textPrint('<div>Article 1</div><script>x()</script>'), 'tags, scripts and spaces do not count');
    const admin = await t.admin();
    const source = (await t.request('POST', '/admin/veille/sources', { user: admin, json: { name: 'JORADP', authority: 'SGG', url: 'https://www.joradp.dz/', frequencyDays: 30 } })).body.source;
    // The source was checked by a person 10 days ago.
    await t.prisma.finRegSource.update({ where: { id: source.id }, data: { lastCheckedAt: ago(240) } });
    const now = ago(120);
    assert.deepEqual((await collectDueSources(t.prisma, { fetchImpl: page('<p>Loi 1</p>'), now })).map((r) => r.changed), [false], 'first reading: a print, no change');
    assert.deepEqual(await collectDueSources(t.prisma, { fetchImpl: page('<p>Loi 2</p>'), now: ago(116) }), [], 'read once a day');
    const later = ago(95);
    assert.deepEqual((await collectDueSources(t.prisma, { fetchImpl: page('<p>Loi 1</p>'), now: later })).map((r) => r.changed), [false], 'the script changed, not the text');
    const next = ago(70);
    assert.deepEqual((await collectDueSources(t.prisma, { fetchImpl: page('<p>Loi 1, modifiée</p>'), now: next })).map((r) => r.changed), [true]);
    const listed = (await t.request('GET', '/admin/veille/sources', { user: admin })).body.sources.find((s) => s.id === source.id);
    assert.equal(listed.aRelire, true);
    assert.equal(listed.modifieeLe, next.toISOString());
    assert.equal(await t.prisma.finNotification.count({ where: { userId: admin.id, type: 'reg_source_changed' } }), 1);
    // A person reads it again: no longer « à relire ». The server's reading never counts as a check.
    await t.request('POST', `/admin/veille/sources/${source.id}/verification`, { user: admin, json: {} });
    assert.equal((await t.request('GET', '/admin/veille/sources', { user: admin })).body.sources.find((s) => s.id === source.id).aRelire, false);
    const failing = async () => ({ ok: false, status: 503, text: async () => '' });
    await collectDueSources(t.prisma, { fetchImpl: failing, now: ago(1) });
    assert.equal((await t.prisma.finRegSource.findUnique({ where: { id: source.id } })).collectError, 'HTTP 503');
    assert.equal((await t.request('POST', `/admin/veille/sources/${source.id}/collecte`, { user: await t.user(), json: {} })).status, 403);
  });
});
