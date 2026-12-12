import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// 2026-12-12 (the client): first and last name for every account; the
// professional identity (company created or not, legal form, NIF, NIS, social
// security, RC) for the professional spaces; and a fourth space for the
// accounting firms, opened at registration as « Comptable / expert-comptable ».

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const email = () => `id-${Math.random().toString(36).slice(2)}@example.com`;
const register = (json) => t.request('POST', '/auth/register', { json: { email: email(), password: 'motdepasse-solide', ...json } });
const sessionOf = (res) => res.headers.getSetCookie().find((c) => c.startsWith('session='))?.split(';')[0].slice('session='.length);

const COMPANY = {
  companyCreated: true,
  companyName: 'Atelier Kaci SARL',
  legalForm: 'J06',
  taxId: '000016001234567',
  statisticalId: '000116001234567',
  socialSecurityNumber: '16 1234567 89',
  tradeRegister: '16/00-1234567B21',
};

describe('names', () => {
  test('every account gives first and last name; name is kept as their join', async () => {
    const res = await register({ firstName: ' Amel ', lastName: 'Haddad', accountType: 'etudiant' });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.firstName, 'Amel');
    assert.equal(res.body.user.name, 'Amel Haddad');
    assert.equal(res.body.user.proIdentityRequired, false);
    assert.deepEqual(res.body.user.identityMissing, []);
  });

  test('a missing first or last name is refused', async () => {
    assert.equal((await register({ lastName: 'Haddad', accountType: 'etudiant' })).status, 400);
    assert.equal((await register({ firstName: 'Amel', lastName: '  ', accountType: 'etudiant' })).status, 400);
  });

  test('a personal account needs no professional identity', async () => {
    const res = await register({ firstName: 'Yanis', lastName: 'Ould', accountType: 'salarie' });
    assert.equal(res.status, 201);
    assert.equal(await t.prisma.userProIdentity.count({ where: { userId: res.body.user.id } }), 0);
  });
});

describe('professional identity', () => {
  test('a professional account without identity is refused (422)', async () => {
    const res = await register({ firstName: 'Nadia', lastName: 'Kaci', accountType: 'pme' });
    assert.equal(res.status, 422);
    assert.equal(res.body.error.details.reason, 'identityIncomplete');
  });

  test('company not created: names are enough, no company field is stored', async () => {
    const res = await register({ firstName: 'Nadia', lastName: 'Kaci', accountType: 'pme', identity: { companyCreated: false, taxId: '000016001234567' } });
    assert.equal(res.status, 201);
    const row = await t.prisma.userProIdentity.findUnique({ where: { userId: res.body.user.id } });
    assert.equal(row.companyCreated, false);
    assert.equal(row.taxId, null);
  });

  test('company created: every required field is named when missing', async () => {
    const res = await register({ firstName: 'Nadia', lastName: 'Kaci', accountType: 'pme', identity: { companyCreated: true, companyName: 'Atelier' } });
    assert.equal(res.status, 422);
    // The RC depends on the legal form: asked once the form is known.
    assert.deepEqual([...res.body.error.details.fields].sort(), ['legalForm', 'socialSecurityNumber', 'statisticalId', 'taxId']);
  });

  test('company created and complete is stored and served', async () => {
    const res = await register({ firstName: 'Nadia', lastName: 'Kaci', accountType: 'pme', identity: COMPANY });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.proIdentityRequired, true);
    assert.equal(res.body.user.identity.taxId, COMPANY.taxId);
    assert.deepEqual(res.body.user.identityMissing, []);
  });

  test('a form without trade register (J02 auto-entrepreneur) needs no RC', async () => {
    const { tradeRegister, ...rest } = COMPANY;
    void tradeRegister;
    const res = await register({ firstName: 'Nadia', lastName: 'Kaci', accountType: 'auto-entrepreneur', identity: { ...rest, legalForm: 'J02' } });
    assert.equal(res.status, 201);
    const withoutRcSarl = await register({ firstName: 'Nadia', lastName: 'Kaci', accountType: 'pme', identity: rest });
    assert.equal(withoutRcSarl.status, 422);
    assert.deepEqual(withoutRcSarl.body.error.details.fields, ['tradeRegister']);
  });

  test('malformed NIF, NIS or unknown legal form are refused', async () => {
    for (const bad of [{ taxId: '12' }, { statisticalId: 'abc' }, { legalForm: 'J99' }, { socialSecurityNumber: 'xx' }]) {
      const res = await register({ firstName: 'Nadia', lastName: 'Kaci', accountType: 'pme', identity: { ...COMPANY, ...bad } });
      assert.equal(res.status, 400, JSON.stringify(bad));
    }
  });
});

describe('completing the identity (existing accounts)', () => {
  test('an existing professional account without identity is told what is missing, then completes it', async () => {
    const user = await t.adult({ spaces: ['professionnel'] });
    await t.prisma.userProIdentity.deleteMany({ where: { userId: user.id } });
    await t.prisma.user.update({ where: { id: user.id }, data: { firstName: null, lastName: null } });
    const me = await t.request('GET', '/auth/me', { user });
    assert.deepEqual(me.body.user.identityMissing, ['firstName', 'lastName', 'companyCreated']);

    const incomplete = await t.request('PUT', '/auth/me/identite', { user, json: { firstName: 'Karim', lastName: 'Saadi' } });
    assert.equal(incomplete.status, 422);

    const done = await t.request('PUT', '/auth/me/identite', { user, json: { firstName: 'Karim', lastName: 'Saadi', identity: COMPANY } });
    assert.equal(done.status, 200);
    assert.equal(done.body.user.name, 'Karim Saadi');
    assert.deepEqual(done.body.user.identityMissing, []);
  });

  test('a personal account completes its names without any identity', async () => {
    const user = await t.adult({ spaces: ['particulier'] });
    await t.prisma.user.update({ where: { id: user.id }, data: { firstName: null } });
    assert.deepEqual((await t.request('GET', '/auth/me', { user })).body.user.identityMissing, ['firstName']);
    const done = await t.request('PUT', '/auth/me/identite', { user, json: { firstName: 'Lina', lastName: 'Bey' } });
    assert.equal(done.status, 200);
    assert.deepEqual(done.body.user.identityMissing, []);
  });

  test('anonymous visitors cannot complete an identity', async () => {
    assert.equal((await t.request('PUT', '/auth/me/identite', { json: { firstName: 'A', lastName: 'B' } })).status, 401);
  });
});

describe('accounting firms space', () => {
  test('registering as comptable opens the cabinet space and creates the firm, the account its manager', async () => {
    const res = await register({ firstName: 'Samir', lastName: 'Benali', accountType: 'comptable', identity: { ...COMPANY, companyName: 'Cabinet Benali & Associés' } });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.user.spaces, ['cabinet']);
    const member = await t.prisma.finPartnerSpaceMember.findFirst({ where: { userId: res.body.user.id }, include: { space: true } });
    assert.equal(member.role, 'manager');
    assert.equal(member.space.kind, 'accounting');
    assert.equal(member.space.name, 'Cabinet Benali & Associés');
    const token = sessionOf(res);
    const mine = await t.request('GET', '/fin/partenaire/espaces', { token });
    assert.equal(mine.status, 200);
    assert.equal(JSON.stringify(mine.body).includes(member.spaceId), true);
    assert.equal((await t.request('GET', `/fin/partenaire/espaces/${member.spaceId}/cabinet`, { token })).status, 200);
  });

  test('a comptable without company created gets a firm named after them', async () => {
    const res = await register({ firstName: 'Samir', lastName: 'Benali', accountType: 'comptable', identity: { companyCreated: false } });
    assert.equal(res.status, 201);
    const member = await t.prisma.finPartnerSpaceMember.findFirst({ where: { userId: res.body.user.id }, include: { space: true } });
    assert.equal(member.space.name, 'Cabinet Samir Benali');
  });

  test('a comptable must give the professional identity', async () => {
    assert.equal((await register({ firstName: 'Samir', lastName: 'Benali', accountType: 'comptable' })).status, 422);
  });

  test('the cabinet space cannot be opened by another account on demand', async () => {
    const user = await t.adult();
    const res = await t.request('POST', '/auth/espaces', { user, json: { space: 'cabinet' } });
    assert.ok([400, 404].includes(res.status), String(res.status));
  });

  test('the manager adds and removes team members; others cannot', async () => {
    const res = await register({ firstName: 'Samir', lastName: 'Benali', accountType: 'comptable', identity: { companyCreated: false } });
    const token = sessionOf(res);
    const spaceId = (await t.prisma.finPartnerSpaceMember.findFirst({ where: { userId: res.body.user.id } })).spaceId;
    const base = `/fin/partenaire/espaces/${spaceId}/cabinet/membres`;
    const colleague = await t.adult();

    assert.equal((await t.request('POST', base, { token, json: { email: 'personne@example.com', role: 'member' } })).status, 404);
    const added = await t.request('POST', base, { token, json: { email: colleague.email, role: 'controller' } });
    assert.equal(added.status, 201, JSON.stringify(added.body).slice(0, 200));
    assert.equal((await t.request('POST', base, { token, json: { email: colleague.email, role: 'member' } })).status, 409);
    const spaces = (await t.prisma.user.findUnique({ where: { id: colleague.id } })).spaces;
    assert.ok(spaces.includes('cabinet'));

    // The colleague is not a manager: no adding, no removing.
    const outsider = await t.adult();
    assert.equal((await t.request('POST', base, { user: colleague, json: { email: outsider.email, role: 'member' } })).status, 403);
    const managerRow = await t.prisma.finPartnerSpaceMember.findFirst({ where: { spaceId, role: 'manager' } });
    assert.equal((await t.request('DELETE', `${base}/${managerRow.id}`, { user: colleague })).status, 403);

    // The last manager stays.
    assert.equal((await t.request('DELETE', `${base}/${managerRow.id}`, { token })).status, 409);
    const colleagueRow = await t.prisma.finPartnerSpaceMember.findFirst({ where: { spaceId, userId: colleague.id } });
    assert.equal((await t.request('DELETE', `${base}/${colleagueRow.id}`, { token })).status, 200);
    assert.equal(await t.prisma.finPartnerSpaceMember.count({ where: { spaceId } }), 1);
  });
});
