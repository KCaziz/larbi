import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { resealSecrets } from '../../src/services/resealSecrets.service.js';
import { openSecret, sealSecret } from '../../src/utils/secretBox.js';

// SRV-0099, 0124, 0148, 0117 (2026-12-24): the one-off encryption of the values stored in clear before going online.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

describe('the values stored in clear are encrypted once', () => {
  test('a dry run only counts; « apply » encrypts; the values read the same; a second run changes nothing', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
    const businessId = created.body.entreprise.id;
    const old = await t.prisma.finBusinessEmployee.create({ data: { businessId, fullName: 'Ancien', position: 'Agent', contract: 'cdi', startedAt: new Date('2020-01-01'), socialNumber: '1234567890', dossier: { rib: '00799999000123456789', adresse: 'Oran' } } });
    const recent = await t.prisma.finBusinessEmployee.create({ data: { businessId, fullName: 'Récent', position: 'Agent', contract: 'cdi', startedAt: new Date('2024-01-01'), socialNumber: sealSecret('999') } });
    await t.prisma.user.update({ where: { id: owner.id }, data: { mfaSecret: 'JBSWY3DPEHPK3PXP' } });

    const dry = await resealSecrets(t.prisma);
    assert.deepEqual([dry.applique, dry.aChiffrer.socialNumber, dry.aChiffrer.rib, dry.aChiffrer.mfaSecret], [false, 1, 1, 1]);
    assert.equal((await t.prisma.finBusinessEmployee.findUnique({ where: { id: old.id } })).socialNumber, '1234567890', 'nothing changed by the dry run');

    const done = await resealSecrets(t.prisma, { apply: true });
    assert.equal(done.total, 3);
    const after1 = await t.prisma.finBusinessEmployee.findUnique({ where: { id: old.id } });
    assert.match(after1.socialNumber, /^v1:/);
    assert.equal(openSecret(after1.socialNumber), '1234567890');
    assert.equal(openSecret(after1.dossier.rib), '00799999000123456789');
    assert.equal(after1.dossier.adresse, 'Oran', 'the rest of the file is kept');
    assert.equal(openSecret((await t.prisma.user.findUnique({ where: { id: owner.id } })).mfaSecret), 'JBSWY3DPEHPK3PXP');
    const untouched = await t.prisma.finBusinessEmployee.findUnique({ where: { id: recent.id } });
    assert.equal(openSecret(untouched.socialNumber), '999');

    const again = await resealSecrets(t.prisma, { apply: true });
    assert.equal(again.total, 0, 'running it twice changes nothing');
  });
});
