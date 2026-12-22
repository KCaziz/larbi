import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R60-6 — SRV-0011, 0035, 0099, 0124, 0148: the bank details and the social security number of an employee are stored
// encrypted, read back in clear only by payroll readers; every opening of a month's bulletins and the annual statement is
// kept in the journal.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const PRO = { 'X-Espace': 'professionnel' };
async function company() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name: 'Atelier Kaci', currency: 'DZD', publicKey: 'PUB-06' } });
  assert.equal(created.status, 201);
  const businessId = created.body.entreprise.id;
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: { ...PRO, 'X-Organisation': businessId }, json });
  return { owner, businessId, call };
}

describe('R60-6 — données RH protégées', () => {
  test('the RIB and the social number are encrypted at rest and read in clear by payroll readers; a duplicate RIB is still found', async () => {
    const { call, businessId } = await company();
    const a = (await call('POST', '/personnel', { fullName: 'Amel B.', position: 'Comptable', contract: 'cdi', startedAt: '2026-02-01' })).body.salarie;
    const b = (await call('POST', '/personnel', { fullName: 'Karim D.', position: 'Vendeur', contract: 'cdi', startedAt: '2026-02-01' })).body.salarie;
    assert.equal((await call('PUT', `/personnel/${a.id}`, { dossier: { rib: '00799999000123456789' } })).status, 200);
    assert.equal((await call('PUT', `/personnel/${b.id}`, { dossier: { rib: '00799999000123456789' } })).status, 200);
    const set = await call('PUT', `/paie/salaries/${a.id}`, { socialNumber: '16 1234 5678 90' });
    assert.equal(set.status, 200, JSON.stringify(set.body).slice(0, 200));
    assert.equal(set.body.salarie.socialNumber, '16 1234 5678 90', 'the answer is in clear');

    const raw = await t.prisma.finBusinessEmployee.findUnique({ where: { id: a.id } });
    assert.ok(raw.socialNumber.startsWith('v1:'), 'stored encrypted');
    assert.ok(!raw.socialNumber.includes('1234'));
    assert.ok(raw.dossier.rib.startsWith('v1:'));
    assert.ok(!JSON.stringify(raw.dossier).includes('00799999'));

    const list = (await call('GET', '/personnel')).body.salaries;
    const amel = list.find((e) => e.id === a.id);
    assert.equal(amel.dossier.rib, '00799999000123456789');
    assert.equal(amel.socialNumber, '16 1234 5678 90');
    assert.ok(amel.alertes.includes('ribDuplicate'), 'two employees with the same RIB, compared in clear');
    const payroll = (await call('GET', '/paie')).body;
    assert.equal(payroll.salaries.find((e) => e.id === a.id).socialNumber, '16 1234 5678 90');
    assert.equal(businessId.length > 0, true);
  });

  test('a value stored before the encryption is read as it is, and encrypted at its next write', async () => {
    const { call } = await company();
    const a = (await call('POST', '/personnel', { fullName: 'Amel B.', position: 'Comptable', contract: 'cdi', startedAt: '2026-02-01' })).body.salarie;
    await t.prisma.finBusinessEmployee.update({ where: { id: a.id }, data: { socialNumber: '99 0000', dossier: { rib: '00111111000000000001' } } });
    const amel = (await call('GET', '/personnel')).body.salaries.find((e) => e.id === a.id);
    assert.equal(amel.socialNumber, '99 0000');
    assert.equal(amel.dossier.rib, '00111111000000000001');
    const rewrite = await call('PUT', `/personnel/${a.id}`, { dossier: { rib: '00222222000000000002' } });
    assert.equal(rewrite.status, 200, JSON.stringify(rewrite.body).slice(0, 200));
    assert.ok((await t.prisma.finBusinessEmployee.findUnique({ where: { id: a.id } })).dossier.rib.startsWith('v1:'));
  });
});
