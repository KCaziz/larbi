import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { instalmentsWithin12Months } from '../../src/services/finBusinessDebt.service.js';

// ECR-0103 « Dette et couverture » (2026-12-09, R41-04): the financial debts of an organisation, the instalments
// of the coming 12 months, and their coverage by what the activity really brought in.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const DAY = 86_400_000;

async function pme() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'PME Dette', currency: 'DZD', publicKey: 'PUB-06' } });
  assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 200));
  const businessId = created.body.entreprise.id;
  const headers = { 'X-Organisation': businessId };
  return { owner, businessId, call: (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers, json }) };
}

describe('ECR-0103 — debts and coverage', () => {
  test('the instalments of the coming 12 months stop at the end of the loan and never exceed what remains owed', () => {
    const now = new Date('2027-01-15T00:00:00Z');
    const loan = { status: 'active', installment: 100, outstanding: 10_000, frequency: 'monthly', startAt: new Date('2026-01-01T00:00:00Z'), endAt: new Date('2030-01-01T00:00:00Z') };
    assert.deepEqual(instalmentsWithin12Months(loan, now), { count: 12, amount: 1_200 });
    assert.deepEqual(instalmentsWithin12Months({ ...loan, endAt: new Date('2027-06-01T00:00:00Z') }, now), { count: 5, amount: 500 });
    assert.deepEqual(instalmentsWithin12Months({ ...loan, frequency: 'quarterly' }, now), { count: 4, amount: 400 });
    assert.equal(instalmentsWithin12Months({ ...loan, outstanding: 250 }, now).amount, 250);
    assert.equal(instalmentsWithin12Months({ ...loan, status: 'repaid' }, now).amount, 0);
  });

  test('a PME declares a loan; the dashboards read the debt, the coming instalments and the coverage', async () => {
    const { call, owner, businessId } = await pme();
    const start = new Date(Date.now() - 30 * DAY).toISOString();
    const end = new Date(Date.now() + 5 * 365 * DAY).toISOString();
    const loan = { kind: 'loan', lender: 'Banque', label: 'Équipement', principal: 12_000_000, outstanding: 10_000_000, installment: 250_000, frequency: 'monthly', ratePct: 6.5, startAt: start, endAt: end };

    assert.equal((await call('POST', '/dettes', { ...loan, outstanding: 13_000_000 })).body.error.details.reason, 'outstandingAbovePrincipal');
    assert.equal((await call('POST', '/dettes', { ...loan, endAt: start, startAt: end })).body.error.details.reason, 'endBeforeStart');
    const created = await call('POST', '/dettes', loan);
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));

    // What the activity brought in: a sale of 6 000 000 received, a purchase of 1 000 000 paid.
    const today = new Date().toISOString();
    const sale = (await call('POST', '/documents', { kind: 'sale', label: 'Vente', issuedAt: today, amountExcl: 6_000_000, currency: 'DZD', number: 'F-1' })).body.document;
    const purchase = (await call('POST', '/documents', { kind: 'purchase', label: 'Achat', issuedAt: today, amountExcl: 1_000_000, currency: 'DZD', number: 'A-1' })).body.document;
    assert.equal((await call('POST', `/documents/${sale.id}/reglements`, { value: 6_000_000, currency: 'DZD', receivedAt: today })).status, 201);
    assert.equal((await call('POST', `/documents/${purchase.id}/reglements`, { value: 1_000_000, currency: 'DZD', receivedAt: today })).status, 201);

    const board = (await call('GET', '/dettes')).body;
    assert.equal(board.detteFinanciere.resultat, 10_000_000);
    assert.equal(board.echeances12Mois.resultat, 3_000_000, '12 monthly instalments of 250 000');
    assert.equal(board.couvertureDette.resultat, 1.67, '5 000 000 / 3 000 000');
    assert.equal(board.emprunts[0].prochaines.count, 12);

    const dashboards = (await call('GET', '/tableaux')).body.tableaux;
    const find = (id, cle) => dashboards.find((b) => b.id === id).indicateurs.find((i) => i.cle === cle).reponse;
    assert.equal(find('TDB-015', 'dette_totale').resultat, 10_000_000);
    assert.equal(find('TDB-015', 'echeances_12_mois').resultat, 3_000_000);
    assert.equal(find('TDB-011', 'dscr').resultat, 1.67);
    assert.equal(find('TDB-015', 'completude_dossier').resultat, 0.2, 'issued invoices only, of the five elements');

    // Repaid: no more debt; a stale version is refused; a reader cannot write.
    const id = created.body.emprunt.id;
    assert.equal((await call('PUT', `/dettes/${id}`, { status: 'repaid', version: 9 })).status, 409);
    assert.equal((await call('PUT', `/dettes/${id}`, { status: 'repaid', version: 1 })).status, 200);
    assert.equal((await call('GET', '/dettes')).body.detteFinanciere.resultat, null);
    const reader = await t.adult();
    await t.prisma.finOrganizationMember.create({ data: { businessId, userId: reader.id, email: reader.email, role: 'reader', status: 'active', acceptedAt: new Date() } });
    assert.equal((await call('POST', '/dettes', loan, reader)).status, 403);
    assert.ok(owner);
  });
});
