import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// TST-00084 (24/12): an architect ties invoices and milestones to a mission (a project of the practice).
// Mission « Villa Tipaza »: sketch 40 %, permit file 60 %. Invoice F-1 300 000 DA for the sketch (accepted),
// 120 000 received; invoice F-2 450 000 DA tied to the permit file before it is accepted → flagged.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const day = (iso) => `${iso}T08:00:00.000Z`;

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Archi', currency: 'DZD', publicKey: 'PUB-01' } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const headers = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });
  return { owner, call, headers };
}

const invoice = (number, amount, kind = 'sale') => ({ docType: 'invoice', kind, number, label: number, issuedAt: day('2026-11-10'), dueAt: day('2026-12-10'), currency: 'DZD', lines: [{ label: number, quantity: 1, unitPrice: C(amount) }] });

describe('TST-00084 the invoices and milestones of a mission', () => {
  test('ties, totals, flags and refusals', async () => {
    const { call } = await setUp();
    const p = (await call('POST', '/projets', { name: 'Villa Tipaza', nature: 'services', budget: C(1_000_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${p.id}`;
    const sketch = (await call('POST', `${base}/jalons`, { label: 'Esquisse', weight: 40, dueAt: '2026-11-01' })).body.jalon;
    const permit = (await call('POST', `${base}/jalons`, { label: 'Dossier de permis', weight: 60, dueAt: '2027-02-01' })).body.jalon;
    assert.equal((await call('POST', `${base}/jalons/${sketch.id}/declarer`, { proofRef: 'PV-ESQ' })).status, 200);
    assert.equal((await call('POST', `${base}/jalons/${sketch.id}/accepter`, {})).status, 200);

    const f1 = (await call('POST', '/documents', invoice('F-1', 300_000))).body.document;
    const f2 = (await call('POST', '/documents', invoice('F-2', 450_000))).body.document;
    await call('POST', `/documents/${f1.id}/reglements`, { value: C(120_000), currency: 'DZD', receivedAt: day('2026-11-20') });

    // Before anything is tied, the accepted sketch is « à facturer ».
    let m = (await call('GET', `${base}/mission`)).body;
    assert.equal(m.alertes.aFacturer, 1);

    assert.equal((await call('POST', `${base}/mission/factures`, { documentId: f1.id, milestoneId: sketch.id })).status, 201);
    assert.equal((await call('POST', `${base}/mission/factures`, { documentId: f2.id, milestoneId: permit.id })).status, 201);
    m = (await call('GET', `${base}/mission`)).body;
    assert.deepEqual([m.totaux.facture, m.totaux.encaisse, m.totaux.reste], [C(300_000) + C(450_000), C(120_000), C(630_000)]);
    assert.equal(m.alertes.aFacturer, 0);
    assert.equal(m.alertes.factureAvantAcceptation, 1);
    assert.equal(m.factures.find((f) => f.numero === 'F-2').factureAvantAcceptation, true);
    assert.equal(m.factures.find((f) => f.numero === 'F-1').etat, 'partial');
    assert.deepEqual(m.jalons.find((j) => j.libelle === 'Esquisse').factures.length, 1);

    // One mission per invoice; a purchase or a foreign milestone is refused.
    const p2 = (await call('POST', '/projets', { name: 'Immeuble Oran', nature: 'services', budget: C(500_000), currency: 'DZD' })).body.projet;
    const twice = await call('POST', `/projets/${p2.id}/mission/factures`, { documentId: f1.id });
    assert.deepEqual([twice.status, twice.body.error.details.reason], [409, 'invoiceAlreadyLinked']);
    const buy = (await call('POST', '/documents', invoice('A-1', 10_000, 'purchase'))).body.document;
    const bought = await call('POST', `${base}/mission/factures`, { documentId: buy.id });
    assert.deepEqual([bought.status, bought.body.error.details.reason], [422, 'notAnIssuedInvoice']);
    const foreign = (await call('POST', `/projets/${p2.id}/jalons`, { label: 'Autre', weight: 100 })).body.jalon;
    const wrong = await call('POST', `${base}/mission/factures`, { documentId: f2.id, milestoneId: foreign.id });
    assert.deepEqual([wrong.status, wrong.body.error.details.reason], [422, 'milestoneNotOfProject']);

    // Untying journals it; the invoice is free again.
    const link = m.factures.find((f) => f.numero === 'F-1');
    assert.equal((await call('DELETE', `${base}/mission/factures/${link.id}`)).status, 200);
    assert.equal((await call('POST', `/projets/${p2.id}/mission/factures`, { documentId: f1.id })).status, 201);
    const actions = (await t.prisma.finOrganizationJournal.findMany({ where: { objectId: p.id, action: { startsWith: 'mission.' } } })).map((j) => j.action);
    assert.ok(actions.includes('mission.invoiceLinked') && actions.includes('mission.invoiceUnlinked'));
  });

  test('a stranger sees nothing; a bad body is refused', async () => {
    const { call } = await setUp();
    const p = (await call('POST', '/projets', { name: 'Villa', nature: 'services', budget: C(1_000), currency: 'DZD' })).body.projet;
    assert.equal((await call('POST', `/projets/${p.id}/mission/factures`, { documentId: 'x' })).status, 400);
    const other = await setUp();
    assert.equal((await other.call('GET', `/projets/${p.id}/mission`)).status, 404);
  });
});

describe('TST-00107 a founder ties the MVP delivery to the budget', () => {
  test('the MVP milestone shows its planned share and what was spent by the day it was accepted', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Startup', currency: 'DZD', publicKey: 'PUB-04' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
    const p = (await call('POST', '/projets', { name: 'Appli', nature: 'services', budget: C(2_000_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${p.id}`;
    const mvp = (await call('POST', `${base}/jalons`, { label: 'MVP livré', weight: 30, dueAt: '2026-10-01' })).body.jalon;
    await call('POST', `${base}/jalons`, { label: 'Lancement', weight: 70, dueAt: '2099-01-01' });
    for (const [amount, spentAt, status] of [[400_000, '2026-08-01', 'validated'], [300_000, '2026-09-15', 'submitted'], [500_000, '2026-09-20', 'rejected']]) {
      await t.prisma.finBusinessProjectExpense.create({ data: { projectId: p.id, label: 'Dev', amount: C(amount), currency: 'DZD', spentAt: new Date(`${spentAt}T12:00:00.000Z`), status, proofRef: 'F', createdById: owner.id } });
    }
    await call('POST', `${base}/jalons/${mvp.id}/declarer`, { proofRef: 'DEMO' });
    assert.equal((await call('POST', `${base}/jalons/${mvp.id}/accepter`, {})).status, 200);
    // Spent after the acceptance does not count for the MVP.
    await t.prisma.finBusinessProjectExpense.create({ data: { projectId: p.id, label: 'Après', amount: C(100_000), currency: 'DZD', spentAt: new Date(Date.now() + 86_400_000), status: 'validated', proofRef: 'F', createdById: owner.id } });
    const m = (await call('GET', `${base}/mission`)).body;
    const row = m.jalons.find((j) => j.libelle === 'MVP livré');
    assert.equal(row.budget.prevuCumule, C(600_000), '30 % of 2 000 000');
    assert.equal(row.budget.depenseALaDate, C(700_000), 'rejected excluded, later excluded');
    assert.equal(row.budget.depassement, true);
    assert.equal(row.budget.ecart, -C(100_000));
  });
});
