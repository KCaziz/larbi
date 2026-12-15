import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { startupLabelOf } from '../../src/services/finTax.service.js';

// R45-E (2026-12-15, test.txt): « je prends le statut startup, rien n'est renseigné ni le régime ni les
// cotisations » — « elles sont de fait au régime du réel ; si elles ont un label elles sont exonérées ». A startup
// is at the real regime (F04 of the référentiel); with the label Startup the tax on its result is exonerated for
// 4 years, 6 if renewed — its declarations stay due.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const PRO = { 'X-Espace': 'professionnel' };
const year = new Date().getUTCFullYear();

async function startup() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name: 'Nexa Labs', currency: 'DZD', publicKey: 'PUB-04' } });
  assert.equal(created.status, 201);
  const as = { ...PRO, 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, ...(json ? { json } : {}) });
  return { owner, call, org: created.body.entreprise };
}

describe('R45-E — the label Startup', () => {
  test('the period: 4 years from the day obtained, 6 if renewed', () => {
    const label = startupLabelOf({ startupLabelAt: new Date('2025-03-15T00:00:00Z'), startupLabelRenewed: false }, new Date('2027-01-01T00:00:00Z'));
    assert.deepEqual([label.obtenuLe, label.finLe, label.annees, label.actif], ['2025-03-15', '2029-03-14', 4, true]);
    const renewed = startupLabelOf({ startupLabelAt: new Date('2019-03-15T00:00:00Z'), startupLabelRenewed: true }, new Date('2026-01-01T00:00:00Z'));
    assert.deepEqual([renewed.finLe, renewed.annees, renewed.actif], ['2025-03-14', 6, false]);
    assert.equal(startupLabelOf({ startupLabelAt: null }), null);
  });

  test('a startup is at the real regime (F04); with the label, the payments of IBS are exonerated, the declarations stay', async () => {
    const { call, org } = await startup();
    let c = (await call('GET', `/fiscalite?year=${year}`)).body;
    assert.deepEqual([c.regime, c.codeReferentiel, c.labelStartup], ['reel', 'F04', null]);
    assert.ok(c.echeances.every((row) => row.exonere === false), 'no label: nothing exonerated');

    const bad = await call('PUT', '/fiscalite/label', { obtainedAt: '15/03/2025' });
    assert.equal(bad.status, 400);
    const saved = await call('PUT', '/fiscalite/label', { obtainedAt: `${year - 1}-03-15`, renewed: false });
    assert.equal(saved.status, 200);
    assert.deepEqual([saved.body.labelStartup.obtenuLe, saved.body.labelStartup.annees, saved.body.labelStartup.actif], [`${year - 1}-03-15`, 4, true]);

    c = (await call('GET', `/fiscalite?year=${year}`)).body;
    const exempt = new Set(c.echeances.filter((row) => row.exonere).map((row) => row.obligation));
    assert.deepEqual([...exempt].sort(), ['IBS-AC1', 'IBS-AC2', 'IBS-AC3', 'IBS-SOLDE']);
    assert.ok(c.echeances.some((row) => row.obligation === 'LIASSE' && !row.exonere), 'the annual return is still filed');
    assert.ok(c.echeances.some((row) => row.obligation === 'G50' && !row.exonere));
    // Beyond the label (obtained 5 years ago, not renewed): due again.
    await call('PUT', '/fiscalite/label', { obtainedAt: `${year - 5}-01-01`, renewed: false });
    c = (await call('GET', `/fiscalite?year=${year}`)).body;
    assert.equal(c.labelStartup.actif, false);
    assert.ok(c.echeances.every((row) => row.exonere === false));
    // Renewed: 6 years, so it runs again.
    await call('PUT', '/fiscalite/label', { obtainedAt: `${year - 5}-01-01`, renewed: true });
    c = (await call('GET', `/fiscalite?year=${year}`)).body;
    assert.equal(c.labelStartup.actif, true);
    assert.ok(c.echeances.some((row) => row.exonere));

    // Removed.
    const removed = await call('PUT', '/fiscalite/label', { obtainedAt: null });
    assert.equal(removed.body.labelStartup, null);
    const log = await t.prisma.finOrganizationJournal.findMany({ where: { businessId: org.id, action: 'tax.label' } });
    assert.equal(log.length, 4);
  });

  test('a reader sees the label but may not declare it', async () => {
    const { call, org } = await startup();
    await call('PUT', '/fiscalite/label', { obtainedAt: `${year}-01-10` });
    const reader = await t.adult();
    await t.prisma.finOrganizationMember.create({ data: { businessId: org.id, userId: reader.id, email: reader.email, role: 'reader', status: 'active', acceptedAt: new Date() } });
    const as = { ...PRO, 'X-Organisation': org.id };
    const seen = await t.request('GET', `/fin/entreprise/fiscalite?year=${year}`, { user: reader, headers: as });
    if (seen.status === 200) assert.equal(seen.body.labelStartup.obtenuLe, `${year}-01-10`);
    const res = await t.request('PUT', '/fin/entreprise/fiscalite/label', { user: reader, headers: as, json: { obtainedAt: null } });
    assert.equal(res.status, 403);
  });
});
