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

// R45-B: the activity profile — the common questions, and those of every public (each account keeps its own).
const PROFILE = { residence: 'resident', wilaya: '16 — Alger', activityNature: 'services', annualRevenue: 0, headcount: 0, holderSocial: 'aucun', profession: 'Consultant', stage: 'idee', tradeFlow: 'import', projectKind: 'creation', firmKind: 'expert_comptable', orderNumber: 'OEC-1234', aeCard: 'AE-16-0001', microImportCard: 'MI-16-0001' };
const COMPANY = {
  profile: PROFILE,
  companyCreated: true,
  companyName: 'Atelier Kaci SARL',
  legalForm: 'J03',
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
    const res = await register({ firstName: 'Nadia', lastName: 'Kaci', accountType: 'pme', identity: { companyCreated: false, taxId: '000016001234567', profile: PROFILE } });
    assert.equal(res.status, 201);
    const row = await t.prisma.userProIdentity.findUnique({ where: { userId: res.body.user.id } });
    assert.equal(row.companyCreated, false);
    assert.equal(row.taxId, null);
  });

  // 2026-12-20 (the client): « il faut ajouter l'option juste pas d'entreprise » — nothing more is asked.
  test('no company at all: no profile question is asked, only « noCompany » is stored', async () => {
    const res = await register({ firstName: 'Lina', lastName: 'Saadi', accountType: 'pme', identity: { companyCreated: false, profile: { noCompany: true, activityNature: 'services' } } });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.user.identityMissing ?? [], []);
    const row = await t.prisma.userProIdentity.findUnique({ where: { userId: res.body.user.id } });
    assert.equal(row.companyCreated, false);
    assert.deepEqual(row.profile, { noCompany: true });
    const project = await register({ firstName: 'Lina', lastName: 'Saadi', accountType: 'pme', identity: { companyCreated: false, profile: {} } });
    assert.equal(project.status, 422);
  });

  test('company created: every required field is named when missing', async () => {
    const res = await register({ firstName: 'Nadia', lastName: 'Kaci', accountType: 'pme', identity: { companyCreated: true, companyName: 'Atelier', profile: PROFILE } });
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

  test('a form without trade register (J12 auto-entrepreneur) needs no RC', async () => {
    const { tradeRegister, ...rest } = COMPANY;
    void tradeRegister;
    const res = await register({ firstName: 'Nadia', lastName: 'Kaci', accountType: 'auto-entrepreneur', identity: { ...rest, legalForm: 'J12', profile: { ...rest.profile, aeStatus: 'actif' } } });
    assert.equal(res.status, 201, JSON.stringify(res.body));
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
    const res = await register({ firstName: 'Samir', lastName: 'Benali', accountType: 'comptable', identity: { companyCreated: false, profile: PROFILE } });
    assert.equal(res.status, 201);
    const member = await t.prisma.finPartnerSpaceMember.findFirst({ where: { userId: res.body.user.id }, include: { space: true } });
    assert.equal(member.space.name, 'Cabinet Samir Benali');
  });

  test('a comptable must give the professional identity', async () => {
    assert.equal((await register({ firstName: 'Samir', lastName: 'Benali', accountType: 'comptable' })).status, 422);
  });

  // 2026-12-26 (the client: « ajoute-le aux espaces sélectionnables, avec la diaspora, la PME, la PMI ») — it opens on
  // demand like another space: premium only, and with it the account's own firm, its manager, as at sign-up.
  test('the cabinet space opens on demand like another space: premium only, with its own firm', async () => {
    const standard = await t.adult();
    const refused = await t.request('POST', '/auth/espaces', { user: standard, json: { space: 'cabinet' } });
    assert.equal(refused.status, 403);
    assert.equal(refused.body.error.details.reason, 'premiumRequired');
    assert.equal(await t.prisma.finPartnerSpaceMember.count({ where: { userId: standard.id } }), 0, 'no firm without premium');

    const premium = await t.adult({ name: 'Nadia Premium', accessLevel: 'premium' });
    const opened = await t.request('POST', '/auth/espaces', { user: premium, json: { space: 'cabinet' } });
    assert.equal(opened.status, 201, JSON.stringify(opened.body).slice(0, 200));
    assert.ok(opened.body.user.spaces.includes('cabinet'));
    const member = await t.prisma.finPartnerSpaceMember.findFirst({ where: { userId: premium.id }, include: { space: true } });
    assert.equal(member.role, 'manager');
    assert.equal(member.space.kind, 'accounting');
    assert.equal(member.space.name, 'Cabinet Nadia Premium');
    assert.equal((await t.request('GET', `/fin/partenaire/espaces/${member.spaceId}/cabinet`, { user: premium })).status, 200, 'the firm opens');

    assert.equal((await t.request('POST', '/auth/espaces', { user: premium, json: { space: 'cabinet' } })).status, 201, 'asked again');
    assert.equal(await t.prisma.finPartnerSpaceMember.count({ where: { userId: premium.id } }), 1, 'still one firm');
  });

  test('an accountant already in a firm opens the space without a second firm', async () => {
    const res = await register({ firstName: 'Samir', lastName: 'Benali', accountType: 'comptable', identity: { companyCreated: false, profile: PROFILE } });
    const id = res.body.user.id;
    await t.prisma.user.update({ where: { id }, data: { accessLevel: 'premium' } });
    const user = await t.prisma.user.findUnique({ where: { id } });
    assert.equal((await t.request('POST', '/auth/espaces', { user, json: { space: 'cabinet' } })).status, 201);
    assert.equal(await t.prisma.finPartnerSpaceMember.count({ where: { userId: id } }), 1);
  });

  test('the manager adds and removes team members; others cannot', async () => {
    const res = await register({ firstName: 'Samir', lastName: 'Benali', accountType: 'comptable', identity: { companyCreated: false, profile: PROFILE } });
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

describe('R45-B — the activity profile of each public', () => {
  const pme = (profile, extra = {}) => register({ firstName: 'Nadia', lastName: 'Kaci', accountType: 'pme', identity: { companyCreated: false, profile, ...extra } });
  const missing = (res) => [...res.body.error.details.fields].sort();

  test('the common questions: residence, activity, turnover, staff, social status — then the wilaya or the country', async () => {
    let res = await pme(undefined);
    assert.equal(res.status, 422);
    assert.deepEqual(missing(res), ['profile.activityNature', 'profile.annualRevenue', 'profile.headcount', 'profile.holderSocial', 'profile.residence']);
    res = await pme({ residence: 'resident', activityNature: 'commerce', annualRevenue: 1_500_000, headcount: 2, holderSocial: 'casnos' });
    assert.deepEqual(missing(res), ['profile.wilaya'], 'living in Algeria: the wilaya');
    res = await pme({ residence: 'non_resident', activityNature: 'commerce', annualRevenue: 0, headcount: 0, holderSocial: 'aucun' });
    assert.deepEqual(missing(res), ['profile.residenceCountry'], 'abroad: the country');
    assert.equal((await pme({ ...PROFILE, residence: 'abroad' })).status, 400, 'an unknown choice');
    assert.equal((await pme({ ...PROFILE, annualRevenue: -1 })).status, 400);
    assert.equal((await pme({ ...PROFILE, hobby: 'x' })).status, 400, 'an unknown field');
  });

  test('each public adds its own questions: the liberal profession, the startup, the importer, the diaspora, the firm', async () => {
    const base = { residence: 'resident', wilaya: '16 — Alger', activityNature: 'services', annualRevenue: 0, headcount: 0, holderSocial: 'aucun' };
    const as = (accountType, profile, created = false) => register({ firstName: 'Nadia', lastName: 'Kaci', accountType, identity: created ? { ...COMPANY, profile } : { companyCreated: false, profile } });
    assert.deepEqual(missing(await as('profession-liberale', base)), ['profile.profession']);
    assert.deepEqual(missing(await as('startup', base)), ['profile.stage']);
    assert.deepEqual(missing(await as('startup', { ...base, stage: 'mvp', startupLabel: true })), ['profile.startupLabelAt'], 'a label: since when');
    assert.deepEqual(missing(await as('import-export', base)), ['profile.tradeFlow']);
    assert.deepEqual(missing(await as('diaspora', { ...base, residence: 'non_resident', wilaya: undefined, residenceCountry: 'France' })), ['profile.projectKind']);
    assert.deepEqual(missing(await as('comptable', base)), ['profile.firmKind']);
    // Once created: the card of the auto-entrepreneur, the order number of the firm.
    // AE correctifs §2 (2026-12-20): the auto-entrepreneur says its situation (project, in progress, active, ceased).
    assert.deepEqual(missing(await as('auto-entrepreneur', base)), ['profile.aeStatus']);
    assert.equal((await as('auto-entrepreneur', { ...base, aeStatus: 'projet' })).status, 201, 'not created: no card yet');
    assert.deepEqual(missing(await as('auto-entrepreneur', { ...base, aeStatus: 'actif' }, true)), ['profile.aeCard']);
    assert.deepEqual(missing(await as('comptable', { ...base, firmKind: 'expert_comptable' }, true)), ['profile.orderNumber']);
  });

  test('stored with the fields of its public only, served with the kind of profile', async () => {
    const res = await pme(PROFILE);
    assert.equal(res.status, 201);
    assert.equal(res.body.user.profileKind, 'PUB-06');
    const row = await t.prisma.userProIdentity.findUnique({ where: { userId: res.body.user.id } });
    assert.deepEqual(row.profile, { residence: 'resident', wilaya: '16 — Alger', activityNature: 'services', annualRevenue: 0, headcount: 0, holderSocial: 'aucun' }, 'a PME keeps no startup stage nor profession');
    assert.deepEqual(res.body.user.identity.profile, row.profile);
  });

  test('R45: the VAT liability and the accounting regime (C01 to C03), optional, kept when given; an unknown value refused', async () => {
    const res = await pme({ ...PROFILE, vatStatus: 'assujetti', accountingRegime: 'C03' });
    assert.equal(res.status, 201, JSON.stringify(res.body).slice(0, 300));
    const row = await t.prisma.userProIdentity.findUnique({ where: { userId: res.body.user.id } });
    assert.equal(row.profile.vatStatus, 'assujetti');
    assert.equal(row.profile.accountingRegime, 'C03');
    assert.equal((await pme({ ...PROFILE, accountingRegime: 'C04' })).status, 400);
  });

  test('an existing account with an identity but no profile completes it on its next entry', async () => {
    const user = await t.adult({ spaces: ['professionnel'] });
    await t.prisma.userProIdentity.update({ where: { userId: user.id }, data: { profile: null } });
    const me = await t.request('GET', '/auth/me', { user });
    assert.ok(me.body.user.identityMissing.includes('profile.residence'));
    const done = await t.request('PUT', '/auth/me/identite', { user, json: { firstName: 'Karim', lastName: 'Saadi', identity: { companyCreated: false, profile: PROFILE } } });
    assert.equal(done.status, 200);
    assert.deepEqual(done.body.user.identityMissing, []);
  });

  test('the organisation of its own public is prefilled: identifiers, wilaya, activity, regime, label Startup', async () => {
    const profile = { ...PROFILE, activityCode: '620101', taxRegime: 'reel', stage: 'commercialisation', startupLabel: true, startupLabelAt: '2025-03-15', startupLabelRenewed: false, startedAt: '2025-01-06' };
    const res = await register({ firstName: 'Yacine', lastName: 'Amrani', accountType: 'startup', identity: { ...COMPANY, legalForm: 'J08', profile } });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    // An adult (the organisations are reserved to the 18+).
    const user = await t.prisma.user.update({ where: { id: res.body.user.id }, data: { finAgeRange: '25-34' } });
    const created = await t.request('POST', '/fin/entreprise', { user, json: { name: 'Nexa Labs', currency: 'DZD', publicKey: 'PUB-04' } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const business = await t.prisma.finBusiness.findUnique({ where: { id: created.body.entreprise.id } });
    assert.deepEqual(
      [business.taxId, business.tradeRegister, business.wilaya, business.activity, business.taxRegime, business.startupLabelAt?.toISOString().slice(0, 10), business.activityStartedAt?.toISOString().slice(0, 10)],
      [COMPANY.taxId, COMPANY.tradeRegister, '16 — Alger', '620101', 'reel', '2025-03-15', '2025-01-06'],
    );
  });
});
