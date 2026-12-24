import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R57-6 (ECR-0348): closing a month freezes its figures with a fingerprint, and compares them with the previous month.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
  const post = async (date, lines) => {
    const e = await call('POST', '/compta/ecritures', { journal: 'OD', date, label: 'Op', lines });
    assert.equal(e.status, 201, JSON.stringify(e.body));
    assert.equal((await call('POST', `/compta/ecritures/${e.body.ecriture.id}/valider`)).status, 200);
  };
  return { call, post };
}

describe('month snapshot at closing', () => {
  test('the closed month keeps its figures, a fingerprint and the change since the previous month', async () => {
    const { call, post } = await setUp();
    await post('2026-09-10', [{ account: '512', debit: 100000 }, { account: '706', credit: 100000 }]);
    await post('2026-10-10', [{ account: '512', debit: 250000 }, { account: '706', credit: 250000 }]);
    await post('2026-10-12', [{ account: '606', debit: 40000 }, { account: '512', credit: 40000 }]);

    assert.equal((await call('POST', '/compta/periodes/2026-09/cloturer', {})).status, 200);
    assert.equal((await call('POST', '/compta/periodes/2026-10/cloturer', {})).status, 200);
    const periods = (await call('GET', '/compta')).body.periodes;
    const sept = periods.find((p) => p.period === '2026-09');
    const oct = periods.find((p) => p.period === '2026-10');

    assert.equal(sept.snapshot.produits, 100000);
    assert.equal(sept.snapshot.resultat, 100000);
    assert.equal(sept.ecartN1, null, 'no previous month closed');
    assert.equal(oct.snapshot.produits, 250000);
    assert.equal(oct.snapshot.charges, 40000);
    assert.equal(oct.snapshot.resultat, 210000);
    assert.equal(oct.snapshot.tresorerie, 310000, 'cash is cumulative');
    assert.equal(oct.ecartN1.periode, '2026-09');
    assert.equal(oct.ecartN1.resultat, 110000);
    assert.equal(oct.ecartN1.tresorerie, 210000);
    assert.match(oct.snapshotHash, /^[0-9a-f]{64}$/);
    assert.equal(oct.snapshotVersion, 1);
  });

  test('the snapshot keeps the version of each formula; a closed month refuses an entry until it is reopened with a reason (SRV-0031, SRV-0146)', async () => {
    const { call, post } = await setUp();
    await post('2026-10-10', [{ account: '512', debit: 100000 }, { account: '706', credit: 100000 }]);
    assert.equal((await call('POST', '/compta/periodes/2026-10/cloturer', {})).status, 200);
    const closed = (await call('GET', '/compta')).body.periodes[0];
    assert.equal(closed.snapshot.formules.E164, 1);
    assert.ok(Object.keys(closed.snapshot.formules).length > 100);
    const refused = await call('POST', '/compta/ecritures', { journal: 'OD', date: '2026-10-25', label: 'Correction', lines: [{ account: '512', debit: 20000 }, { account: '706', credit: 20000 }] });
    assert.equal(refused.status, 409);
    assert.equal(refused.body.error.details.reason, 'periodClosed');
    assert.equal((await call('POST', '/compta/periodes/2026-10/rouvrir', {})).status, 422, 'a reopening says why');
    assert.equal((await call('POST', '/compta/periodes/2026-10/rouvrir', { reason: 'Facture oubliée' })).status, 200);
    await post('2026-10-25', [{ account: '512', debit: 20000 }, { account: '706', credit: 20000 }]);
    assert.equal((await call('POST', '/compta/periodes/2026-10/cloturer', {})).status, 200);
    const after = (await call('GET', '/compta')).body.periodes[0];
    assert.equal(after.snapshotVersion, 2);
    assert.equal(after.snapshot.produits, 120000, 'the first entry is still there, the correction is added');
  });

  test('closing again after a reopening gives a new version of the snapshot', async () => {
    const { call, post } = await setUp();
    await post('2026-10-10', [{ account: '512', debit: 100000 }, { account: '706', credit: 100000 }]);
    await call('POST', '/compta/periodes/2026-10/cloturer', {});
    const first = (await call('GET', '/compta')).body.periodes[0];
    await call('POST', '/compta/periodes/2026-10/rouvrir', { reason: 'Oubli' });
    await post('2026-10-20', [{ account: '512', debit: 50000 }, { account: '706', credit: 50000 }]);
    await call('POST', '/compta/periodes/2026-10/cloturer', {});
    const second = (await call('GET', '/compta')).body.periodes[0];
    assert.equal(second.snapshotVersion, 2);
    assert.equal(second.snapshot.produits, 150000);
    assert.notEqual(second.snapshotHash, first.snapshotHash);
  });
});

describe('ECR-0348 — notification de clôture', () => {
  test('le responsable financier est prévenu avec la version de l’instantané ; celui qui clôture ne l’est pas', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
    const businessId = created.body.entreprise.id;
    const manager = await t.adult();
    await t.prisma.finOrganizationMember.create({ data: { businessId, userId: manager.id, email: manager.email, role: 'finance_manager', status: 'active', acceptedAt: new Date() } });
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { 'X-Organisation': businessId }, json });
    const e = await call('POST', '/compta/ecritures', { journal: 'OD', date: '2026-10-10', label: 'Op', lines: [{ account: '512', debit: 100000 }, { account: '706', credit: 100000 }] });
    await call('POST', `/compta/ecritures/${e.body.ecriture.id}/valider`);
    assert.equal((await call('POST', '/compta/periodes/2026-10/cloturer', {})).status, 200);
    const mine = await t.prisma.finNotification.findMany({ where: { userId: manager.id, type: 'period_closed' } });
    assert.equal(mine.length, 1);
    assert.equal(mine[0].params.period, '2026-10');
    assert.equal(mine[0].params.version, 1);
    assert.equal(await t.prisma.finNotification.count({ where: { userId: owner.id, type: 'period_closed' } }), 0);
  });
});
