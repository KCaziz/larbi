import '../helpers/setup-env.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { boot } from '../helpers/server.js';
import { totpAt } from '../../src/utils/totp.js';
import { openSecret, sealSecret } from '../../src/utils/secretBox.js';

// 2026-12-19: simple electronic signatures with their proof, and the secrets stored encrypted.

let t;
before(async () => {
  t = await boot();
  await t.reset();
});
after(() => t.close());

const DA = (n) => n * 100;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

async function company() {
  const owner = await t.adult();
  await t.prisma.user.update({ where: { id: owner.id }, data: { passwordHash: await bcrypt.hash('motdepasse12', 4) } });
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Signé', currency: 'DZD', publicKey: 'PUB-06' } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  let n = 0;
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: { 'X-Organisation': created.body.entreprise.id, 'Idempotency-Key': `sig-${n++}` }, json });
  return { owner, call, businessId: created.body.entreprise.id };
}

describe('simple electronic signatures', () => {
  test('an invoice signed (drawn, then typed by another time), checked in public, invalid once the content changes', async () => {
    const c = await company();
    const draft = await c.call('POST', '/documents', { kind: 'sale', label: 'Mobilier', issuedAt: '2026-12-01', amountExcl: DA(100000), taxAmount: DA(19000), currency: 'DZD', draft: true });
    assert.equal(draft.status, 201, JSON.stringify(draft.body).slice(0, 300));
    const draftId = draft.body.document.id;
    const notYet = await c.call('POST', '/signatures', { objet: 'document', id: draftId, mode: 'nom', nom: 'Karim B.', password: 'motdepasse12' });
    assert.equal(notYet.body.error.details.reason, 'notSignable', 'a draft invoice is not signed');

    const doc = (await c.call('POST', '/documents', { kind: 'sale', label: 'Mobilier', issuedAt: '2026-12-01', amountExcl: DA(100000), taxAmount: DA(19000), currency: 'DZD' })).body.document;
    const wrong = await c.call('POST', '/signatures', { objet: 'document', id: doc.id, mode: 'trace', trace: PNG, password: 'mauvais' });
    assert.equal(wrong.body.error.details.reason, 'wrongPassword');
    const signed = await c.call('POST', '/signatures', { objet: 'document', id: doc.id, mode: 'trace', trace: PNG, password: 'motdepasse12' });
    assert.equal(signed.status, 201, JSON.stringify(signed.body).slice(0, 300));
    assert.equal(signed.body.signature.valide, true);
    assert.equal(signed.body.signature.confirmation, 'password');
    assert.match(signed.body.signature.empreinte, /^[0-9a-f]{64}$/);
    const again = await c.call('POST', '/signatures', { objet: 'document', id: doc.id, mode: 'nom', nom: 'Karim B.', password: 'motdepasse12' });
    assert.equal(again.body.error.details.reason, 'alreadySigned', 'once per signer and version');

    const list = (await c.call('GET', `/signatures?objet=document&id=${doc.id}`)).body;
    assert.equal(list.signatures.length, 1);
    const row = await t.prisma.finSignature.findUnique({ where: { id: signed.body.signature.id } });
    assert.ok(row.ip, 'the address is kept');

    // Public check, without an account.
    const pub = await t.request('GET', `/signatures/${signed.body.signature.id}`);
    assert.equal(pub.status, 200);
    assert.equal(pub.body.valide, true);
    assert.equal(pub.body.organisation, 'Atelier Signé');
    assert.equal(pub.body.image, undefined, 'the drawn signature is not published');
    assert.equal((await t.request('GET', '/signatures/00000000-0000-0000-0000-000000000000')).status, 404);

    // The content changes behind the signature: it no longer matches.
    await t.prisma.finBusinessDocument.update({ where: { id: doc.id }, data: { amountExcl: DA(90000) } });
    assert.equal((await t.request('GET', `/signatures/${signed.body.signature.id}`)).body.valide, false);
    assert.equal((await c.call('GET', `/signatures?objet=document&id=${doc.id}`)).body.signatures[0].valide, false);
  });

  test('with two-factor sign-in on, the code is required; another organisation cannot read or sign', async () => {
    const c = await company();
    const secret = 'JBSWY3DPEHPK3PXP';
    await t.prisma.user.update({ where: { id: c.owner.id }, data: { mfaEnabledAt: new Date(), mfaSecret: sealSecret(secret) } });
    const doc = (await c.call('POST', '/documents', { kind: 'sale', label: 'Étude', issuedAt: '2026-12-02', amountExcl: DA(50000), taxAmount: 0, currency: 'DZD' })).body.document;
    const base = { objet: 'document', id: doc.id, mode: 'nom', nom: 'Karim B.', password: 'motdepasse12' };
    assert.equal((await c.call('POST', '/signatures', base)).body.error.details.reason, 'mfaRequired');
    const ok = await c.call('POST', '/signatures', { ...base, code: totpAt(secret, Math.floor(Date.now() / 30000)) });
    assert.equal(ok.status, 201, JSON.stringify(ok.body).slice(0, 300));
    assert.equal(ok.body.signature.confirmation, 'mfa');
    assert.equal(ok.body.signature.signataire, 'Karim B.');

    const other = await company();
    assert.equal((await other.call('GET', `/signatures?objet=document&id=${doc.id}`)).status, 404, 'not visible from another organisation');
  });
});

describe('secrets stored encrypted', () => {
  test('sealed and opened; a value stored before is read as it is', () => {
    const sealed = sealSecret('JBSWY3DPEHPK3PXP');
    assert.match(sealed, /^v1:/);
    assert.notEqual(sealed, sealSecret('JBSWY3DPEHPK3PXP'), 'a new nonce each time');
    assert.equal(openSecret(sealed), 'JBSWY3DPEHPK3PXP');
    assert.equal(openSecret('JBSWY3DPEHPK3PXP'), 'JBSWY3DPEHPK3PXP');
    assert.equal(openSecret(null), null);
  });

  test('the two-factor secret is no longer in clear in the database', async () => {
    const person = await t.adult();
    const setup = await t.request('POST', '/auth/mfa/preparer', { user: person, json: {} });
    assert.equal(setup.status, 200);
    const stored = await t.prisma.user.findUnique({ where: { id: person.id } });
    assert.match(stored.mfaPendingSecret, /^v1:/);
    assert.ok(!stored.mfaPendingSecret.includes(setup.body.secret));
    const code = totpAt(setup.body.secret, Math.floor(Date.now() / 30000));
    assert.equal((await t.request('POST', '/auth/mfa/activer', { user: person, json: { code } })).status, 200);
    const on = await t.prisma.user.findUnique({ where: { id: person.id } });
    assert.match(on.mfaSecret, /^v1:/);
    assert.equal(openSecret(on.mfaSecret), setup.body.secret);
  });
});

describe('ECR-0349 — fichier signé : un rapport archivé', () => {
  test('signed once per signer and version; the fingerprint is the archive’s; a reader cannot sign', async () => {
    const c = await company();
    const report = (await c.call('POST', '/rapports/generes', { du: '2026-01-01', au: '2026-12-01', rapport: 'ventes', titre: 'Ventes par client' })).body.rapport;
    assert.ok(report?.id, 'the archive exists');
    const before = (await c.call('GET', `/signatures?objet=rapport&id=${report.id}`)).body;
    assert.equal(before.signable, true);
    assert.equal(before.signatures.length, 0);
    const signed = await c.call('POST', '/signatures', { objet: 'rapport', id: report.id, mode: 'nom', nom: 'Karim B.', password: 'motdepasse12' });
    assert.equal(signed.status, 201, JSON.stringify(signed.body).slice(0, 300));
    assert.equal(signed.body.signature.valide, true);
    assert.equal(signed.body.signature.empreinte, before.empreinte);
    const again = await c.call('POST', '/signatures', { objet: 'rapport', id: report.id, mode: 'nom', nom: 'Karim B.', password: 'motdepasse12' });
    assert.equal(again.body.error.details.reason, 'alreadySigned');
    const reader = await t.adult();
    await t.prisma.finOrganizationMember.create({ data: { businessId: c.businessId, userId: reader.id, email: reader.email, role: 'reader', status: 'active', acceptedAt: new Date() } });
    const refused = await c.call('POST', '/signatures', { objet: 'rapport', id: report.id, mode: 'nom', nom: 'Lecteur', password: 'x' }, reader);
    assert.equal(refused.status, 403);
  });
});
