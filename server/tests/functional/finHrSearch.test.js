import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// REC-142 / 143 / 147 / 148 / 150 — the search inside the HR screen, with the HR rights; and the objects added to the general search
// (REC-009 segments, REC-012 indicators, REC-197 due-diligence points).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const PRO = { 'X-Espace': 'professionnel' };
async function company(publicKey = 'PUB-06') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name: 'Atelier Kaci', currency: 'DZD', publicKey } });
  const businessId = created.body.entreprise.id;
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: { ...PRO, 'X-Organisation': businessId }, json });
  const addMember = async (role) => {
    const user = await t.adult();
    const invited = await call('POST', '/membres', { email: user.email, role });
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user });
    return user;
  };
  return { owner, call, addMember, businessId };
}

describe('the search inside the HR screen', () => {
  test('finds a person, a contract and hours with the HR rights, and never a salary or a social number', async () => {
    const { call } = await company();
    const a = (await call('POST', '/personnel', { fullName: 'Amel Benali', position: 'Comptable', contract: 'cdd', startedAt: '2026-02-01', baseSalary: 8000000 })).body.salarie;
    await call('PUT', `/paie/salaries/${a.id}`, { socialNumber: '16 1234 5678 90' });
    await call('POST', '/personnel', { fullName: 'Karim Daoud', position: 'Vendeur', contract: 'cdi', startedAt: '2026-03-01' });

    const person = (await call('GET', '/rh/recherche?q=benali')).body;
    assert.ok(person.resultats.some((r) => r.type === 'employee' && r.title === 'Amel Benali'));
    assert.ok(!JSON.stringify(person).includes('1234 5678'), 'no social number');
    assert.ok(!JSON.stringify(person).includes('8000000'), 'no salary');
    assert.ok(person.resultats.some((r) => r.type === 'contract'), 'the contract is found with the person');

    const byContract = (await call('GET', '/rh/recherche?q=cdd&type=contract')).body;
    assert.equal(byContract.total, 1, 'by contract kind');
    assert.equal(byContract.resultats[0].title.startsWith('Amel'), true);

    // The accents do not matter, and a too short search answers nothing.
    assert.ok((await call('GET', '/rh/recherche?q=comptable')).body.resultats.length >= 1);
    assert.equal((await call('GET', '/rh/recherche?q=a')).status, 400);
  });

  test('a person with no HR or payroll right, and a stranger, are refused', async () => {
    const { call, addMember } = await company();
    await call('POST', '/personnel', { fullName: 'Amel Benali', position: 'Comptable', contract: 'cdi', startedAt: '2026-02-01' });
    const viewer = await addMember('accountant_external');
    const refused = await call('GET', '/rh/recherche?q=benali', undefined, viewer);
    assert.equal(refused.status, 403, JSON.stringify(refused.body));
    const stranger = await t.adult();
    assert.equal((await call('GET', '/rh/recherche?q=benali', undefined, stranger)).status, 404);
  });
});

describe('the objects added to the general search', () => {
  test('the indicators of the dashboards are found by name, with no figure', async () => {
    const { call } = await company();
    const found = (await call('GET', '/recherche?q=honoraires')).body;
    const none = (await call('GET', '/recherche?q=encaissements&module=dashboards')).body;
    assert.ok(Array.isArray(found.resultats));
    assert.ok(none.resultats.every((r) => r.type === 'indicator'));
    assert.ok(none.total >= 1, JSON.stringify(none).slice(0, 200));
    assert.ok(none.resultats.every((r) => r.montant === undefined), 'a definition carries no amount');
  });

  test('a segment of the workshop is found by its name or need', async () => {
    const { call, businessId } = await company('PUB-04');
    await t.prisma.finStartupSegment.create({ data: { businessId, name: 'Boulangeries de quartier', needs: 'Suivi des invendus', channel: 'Visite terrain' } });
    const byName = (await call('GET', '/recherche?q=boulangeries')).body;
    assert.ok(byName.resultats.some((r) => r.type === 'segment'));
    const byNeed = (await call('GET', '/recherche?q=invendus&module=validation')).body;
    assert.equal(byNeed.total, 1);
  });
});
