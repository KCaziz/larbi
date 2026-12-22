import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { confirmedValue } from '../../src/services/regulatoryParams.service.js';

// R60-5 — SRV-0019, 0034, 0056, 0095, 0111, 0128, 0149, 0192: a regulatory value as a dated version, through four steps by
// distinct people (project, legal review, approval, publication), with a traced rollback. Nothing applies before publication.

let t;
before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  await t.prisma.platformSetting.deleteMany({ where: { key: 'regulatoryParams' } });
});
after(() => t.close());

const base = '/admin/regulatory-params/PARM-002/versions';
const as = (user) => (method, path, json) => t.request(method, `${base}${path}`, { user, json });

describe('R60-5 — barèmes versionnés', () => {
  test('four steps by three people; nothing applies before publication; a rollback brings the previous value back', async () => {
    const [a, b, c] = [await t.admin(), await t.admin(), await t.admin()];
    const [A, B, C] = [as(a), as(b), as(c)];
    const draft = await A('POST', '', { value: '0,006', effectiveFrom: '2026-01-01', sourceRef: 'LF 2026, art. 12', source: 'https://www.mfdgi.gov.dz/' });
    assert.equal(draft.status, 201, JSON.stringify(draft.body).slice(0, 200));
    const v1 = draft.body.version;
    assert.equal(v1.version, 1);
    assert.equal(v1.value, '0.006');
    assert.equal(v1.status, 'draft');
    assert.equal((await A('POST', `/${v1.id}/approve`, {})).body.error.details.reason, 'wrongStatus', 'no step skipped');
    assert.equal((await A('POST', `/${v1.id}/submit`, {})).status, 200);
    assert.equal((await A('POST', `/${v1.id}/review`, {})).body.error.details.reason, 'sameAsAuthor');
    assert.equal((await B('POST', `/${v1.id}/review`, { comment: 'Conforme à la loi de finances' })).status, 200);
    assert.equal((await B('POST', `/${v1.id}/approve`, {})).body.error.details.reason, 'sameAsReviewer');
    assert.equal((await A('POST', `/${v1.id}/approve`, {})).body.error.details.reason, 'sameAsReviewer');
    assert.equal((await C('POST', `/${v1.id}/approve`, {})).status, 200);
    assert.equal(await confirmedValue('PARM-002', new Date('2026-06-01')), null, 'approved is not published: nothing applies');
    const published = await A('POST', `/${v1.id}/publish`, {});
    assert.equal(published.status, 200);
    assert.equal(published.body.version.validationUnique, false);
    assert.equal(await confirmedValue('PARM-002', new Date('2026-06-01')), '0.006');
    assert.equal(await confirmedValue('PARM-002', new Date('2025-12-31')), null, 'not before its date of effect');

    // A second version from July; then rolled back: the first one applies again.
    const v2 = (await A('POST', '', { value: '0.007', effectiveFrom: '2026-07-01' })).body.version;
    assert.equal(v2.version, 2);
    for (const [who, step] of [[A, 'submit'], [B, 'review'], [C, 'approve'], [C, 'publish']]) assert.equal((await who('POST', `/${v2.id}/${step}`, {})).status, 200, step);
    assert.equal(await confirmedValue('PARM-002', new Date('2026-08-01')), '0.007');
    assert.equal((await A('POST', `/${v2.id}/rollback`, { comment: 'non' })).body.error.details.reason, 'reasonRequired');
    assert.equal((await A('POST', `/${v2.id}/rollback`, { comment: 'Taux annulé par la loi de finances complémentaire' })).status, 200);
    assert.equal(await confirmedValue('PARM-002', new Date('2026-08-01')), '0.006');

    const history = (await A('GET', '')).body;
    assert.equal(history.versions.length, 2);
    assert.deepEqual(history.versions.find((v) => v.version === 2).events.map((e) => e.action), ['drafted', 'review', 'reviewed', 'approved', 'published', 'rolled_back']);
    assert.ok(Object.keys(history.noms).length >= 3);
  });

  test('a rejection needs a reason and ends the version; an unknown key, a bad value and a non-administrator are refused', async () => {
    const [a, b] = [await t.admin(), await t.admin()];
    const v = (await as(a)('POST', '', { value: '0.01', effectiveFrom: '2026-01-01' })).body.version;
    await as(a)('POST', `/${v.id}/submit`, {});
    assert.equal((await as(b)('POST', `/${v.id}/reject`, {})).body.error.details.reason, 'reasonRequired');
    assert.equal((await as(b)('POST', `/${v.id}/reject`, { comment: 'Source non officielle' })).body.version.status, 'rejected');
    assert.equal((await as(b)('POST', `/${v.id}/review`, {})).body.error.details.reason, 'wrongStatus');
    assert.equal((await as(a)('POST', '', { value: '2', effectiveFrom: '2026-01-01' })).body.error.details.reason, 'invalidValue', 'a rate is between 0 and 1');
    assert.equal((await t.request('POST', '/admin/regulatory-params/PARM-999/versions', { user: a, json: { value: '1', effectiveFrom: '2026-01-01' } })).status, 404);
    const someone = await t.user();
    assert.equal((await as(someone)('GET', '')).status, 403);
  });

  test('a platform with a single administrator may take every step; the version says so', async () => {
    const a = await t.admin();
    const A = as(a);
    const v = (await A('POST', '', { value: '0.005', effectiveFrom: '2026-01-01' })).body.version;
    for (const step of ['submit', 'review', 'approve', 'publish']) assert.equal((await A('POST', `/${v.id}/${step}`, {})).status, 200, step);
    const last = (await A('GET', '')).body.versions[0];
    assert.equal(last.validationUnique, true);
    assert.equal(await confirmedValue('PARM-002', new Date('2026-02-01')), '0.005');
  });

  test('the former direct confirmation still counts; the latest date of effect applies', async () => {
    const [a, b, c] = [await t.admin(), await t.admin(), await t.admin()];
    assert.equal((await t.request('PUT', '/admin/regulatory-params/PARM-002', { user: a, json: { value: '0.005', effectiveFrom: '2026-03-01' } })).status, 200);
    const v = (await as(a)('POST', '', { value: '0.004', effectiveFrom: '2026-01-01' })).body.version;
    for (const [who, step] of [[a, 'submit'], [b, 'review'], [c, 'approve'], [a, 'publish']]) assert.equal((await as(who)('POST', `/${v.id}/${step}`, {})).status, 200, step);
    assert.equal(await confirmedValue('PARM-002', new Date('2026-02-01')), '0.004', 'only the version is in force in February');
    assert.equal(await confirmedValue('PARM-002', new Date('2026-04-01')), '0.005', 'the direct confirmation is later');
  });
});
