import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { addMonths, clientChurn, mrrBreakdown } from '../../src/services/finRecurring.service.js';

// ECR-0253 (2026-12-07): facturation récurrente et abonnements.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp(publicKey = 'PUB-01') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Cabinet', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const businessId = created.body.entreprise.id;
  const headers = { 'X-Organisation': businessId };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });
  const ok = async (method, path, json, user = owner) => {
    const res = await call(method, path, json, user);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  const client = (await ok('POST', '/tiers', { kind: 'client', name: 'Clinique des Pins' })).tiers;
  return { owner, businessId, call, ok, client };
}

const iso = (d) => d.toISOString().slice(0, 10);
const monthsAgo = (n) => iso(addMonths(new Date(), -n));

describe('ECR-0253 — recurring invoicing', () => {
  test('the end of a month stays the end of the next ones', () => {
    assert.equal(iso(addMonths('2026-01-31', 1)), '2026-02-28');
    assert.equal(iso(addMonths('2028-01-31', 1)), '2028-02-29');
    assert.equal(iso(addMonths('2026-03-15', 12)), '2027-03-15');
  });

  test('MRR from the contracts in force; drafts generated once, the next date moved on', async () => {
    const { ok, call, businessId, client } = await setUp();
    // Monthly 50 000 DA, started 2 months ago: 3 periods due (2 months ago, 1 month ago, today).
    const monthly = (await ok('POST', '/facturation-recurrente', { clientId: client.id, contrat: 'Maintenance', periodicite: 'mensuel', montantHt: 5_000_000, taxe: 950_000, prochaineEmission: monthsAgo(2) })).contrat;
    // Yearly 120 000 DA, first issue in a month: 10 000 DA a month of MRR, nothing due yet.
    await ok('POST', '/facturation-recurrente', { clientId: client.id, contrat: 'Licence', periodicite: 'annuel', montantHt: 12_000_000, prochaineEmission: monthsAgo(-1) });

    let board = await ok('GET', '/facturation-recurrente');
    assert.equal(board.indicateurs.mrr, 5_000_000 + 1_000_000);
    assert.equal(board.indicateurs.aGenerer, 1);

    const [first, second] = await Promise.all([call('POST', '/facturation-recurrente/generer', {}), call('POST', '/facturation-recurrente/generer', {})]);
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(first.body.generes.length + second.body.generes.length, 3, 'two clicks at once: each period once');

    const drafts = await t.prisma.finBusinessDocument.findMany({ where: { businessId, kind: 'sale' } });
    assert.equal(drafts.length, 3);
    assert.ok(drafts.every((d) => d.state === 'draft' && d.number === null && d.amountExcl === 5_000_000 && d.taxAmount === 950_000));

    board = await ok('GET', '/facturation-recurrente');
    assert.equal(board.indicateurs.aGenerer, 0);
    assert.equal(board.brouillons.length, 3);
    assert.equal(board.contrats.find((c) => c.id === monthly.id).prochaineEmission, monthsAgo(-1));
    assert.equal((await ok('POST', '/facturation-recurrente/generer', {})).generes.length, 0, 'replayed: nothing new');

    // The forecast: the monthly contract each month, the yearly one once.
    assert.equal(board.prevision.reduce((n, p) => n + p.factures, 0), 11 + 1);

    // A draft is issued with the ordinary cycle: it gets its number.
    const issued = await call('POST', `/documents/${drafts[0].id}/emettre`, {});
    assert.equal(issued.status, 200, JSON.stringify(issued.body));
    assert.ok(issued.body.document.number);
  });

  test('suspended: no draft, no MRR; resumed from the version read; an end date ends it', async () => {
    const { ok, call, client } = await setUp();
    const c = (await ok('POST', '/facturation-recurrente', { clientId: client.id, contrat: 'Abonnement', periodicite: 'mensuel', montantHt: 1_000_000, prochaineEmission: monthsAgo(0) })).contrat;
    const suspended = (await ok('PUT', `/facturation-recurrente/${c.id}`, { statut: 'suspendu', version: c.version })).contrat;
    assert.equal((await ok('GET', '/facturation-recurrente')).indicateurs.mrr, null, 'no contract in force: not computable, not 0');
    assert.equal((await ok('POST', '/facturation-recurrente/generer', {})).generes.length, 0);
    assert.equal((await call('PUT', `/facturation-recurrente/${c.id}`, { statut: 'actif', version: c.version })).status, 409, 'an outdated version never overwrites');
    await ok('PUT', `/facturation-recurrente/${c.id}`, { statut: 'actif', version: suspended.version });

    const ending = (await ok('POST', '/facturation-recurrente', { clientId: client.id, contrat: 'Mission courte', periodicite: 'mensuel', montantHt: 2_000_000, prochaineEmission: monthsAgo(1), fin: monthsAgo(0) })).contrat;
    await ok('POST', '/facturation-recurrente/generer', { contratId: ending.id });
    const after = (await ok('GET', '/facturation-recurrente')).contrats.find((x) => x.id === ending.id);
    assert.equal(after.statut, 'termine');
    assert.equal((await call('PUT', `/facturation-recurrente/${ending.id}`, { montantHt: 1, version: after.version })).body.error.details.reason, 'contractEnded');
  });

  // MES-0269 (R60-59): the movements of the MRR — start + new + resumed + raised − lowered − lost = end, from what was written.
  test('the MRR of the month: new, raised, lowered, lost and resumed, start plus movements equals end', async () => {
    const { ok, client } = await setUp();
    const month = new Date().toISOString().slice(0, 7);
    // 30 000 DA a month, then 12 000 DA a quarter (4 000 a month).
    const a = (await ok('POST', '/facturation-recurrente', { clientId: client.id, contrat: 'Suivi A', periodicite: 'mensuel', montantHt: 3_000_000, prochaineEmission: monthsAgo(-1) })).contrat;
    const b = (await ok('POST', '/facturation-recurrente', { clientId: client.id, contrat: 'Suivi B', periodicite: 'trimestriel', montantHt: 1_200_000, prochaineEmission: monthsAgo(-1) })).contrat;
    // A raised to 35 000; B suspended then resumed; a third created then lowered.
    const a2 = (await ok('PUT', `/facturation-recurrente/${a.id}`, { version: a.version, montantHt: 3_500_000 }));
    const b2 = (await ok('PUT', `/facturation-recurrente/${b.id}`, { version: b.version, statut: 'suspendu' }));
    await ok('PUT', `/facturation-recurrente/${b.id}`, { version: (b2.contrat ?? b2).version, statut: 'actif' });
    const c = (await ok('POST', '/facturation-recurrente', { clientId: client.id, contrat: 'Suivi C', periodicite: 'mensuel', montantHt: 1_000_000, prochaineEmission: monthsAgo(-1) })).contrat;
    await ok('PUT', `/facturation-recurrente/${c.id}`, { version: c.version, montantHt: 600_000 });
    // A ended: lost.
    await ok('PUT', `/facturation-recurrente/${a.id}`, { version: (a2.contrat ?? a2).version, statut: 'termine' });
    const board = await ok('GET', '/facturation-recurrente');
    const row = board.mouvementsMrr.mois.find((m) => m.mois === month);
    assert.deepEqual(
      { debut: row.debut, nouveau: row.nouveau, reactivation: row.reactivation, expansion: row.expansion, contraction: row.contraction, perdu: row.perdu, fin: row.fin },
      // new: 30 000 + 4 000 + 10 000; resumed 4 000 after losing 4 000; raised 5 000; lowered 4 000; lost 35 000 + 4 000.
      { debut: 0, nouveau: 4_400_000, reactivation: 400_000, expansion: 500_000, contraction: -400_000, perdu: -3_900_000, fin: 1_000_000 },
    );
    assert.equal(row.debut + row.nouveau + row.reactivation + row.expansion + row.contraction + row.perdu, row.fin);
    assert.equal(row.fin, board.indicateurs.mrr, 'the end of this month is the MRR in force');
    assert.equal(board.mouvementsMrr.sansHistorique, 0);
    assert.equal(board.mouvementsMrr.mois.length, 3);
  });

  test('the breakdown reads a contract’s end date as a loss of that month; an untracked contract is left out', () => {
    const contracts = [{ id: 'k1', endsOn: '2026-11-20' }, { id: 'k2', endsOn: null }, { id: 'k3', endsOn: null }];
    const events = [
      { contractId: 'k1', kind: 'new', delta: 1000, mrrAfter: 1000, occurredAt: '2026-09-05T10:00:00Z' },
      { contractId: 'k2', kind: 'new', delta: 500, mrrAfter: 500, occurredAt: '2026-10-01T10:00:00Z' },
      { contractId: 'k2', kind: 'expansion', delta: 200, mrrAfter: 700, occurredAt: '2026-11-03T10:00:00Z' },
    ];
    assert.deepEqual(mrrBreakdown(contracts, events, '2026-11'), { mois: '2026-11', debut: 1500, nouveau: 0, reactivation: 0, expansion: 200, contraction: 0, perdu: -1000, fin: 700 });
    assert.equal(mrrBreakdown(contracts, events, '2026-12').debut, 700, 'k1 ended before December: not counted');
  });

  test('IND-0313: the client churn is the clients lost in the month over the clients active at its start', () => {
    // Atlas has two contracts (one ends in November, the other goes on): not lost. Beta ends in November: lost.
    // Gamma started in November: not active at the start. Delta has no written movement: left out and counted.
    const contracts = [
      { id: 'a1', contactId: 'atlas', endsOn: '2026-11-20' },
      { id: 'a2', contactId: 'atlas', endsOn: null },
      { id: 'b1', contactId: 'beta', endsOn: '2026-11-10' },
      { id: 'c1', contactId: 'gamma', endsOn: null },
      { id: 'd1', contactId: 'delta', endsOn: null },
    ];
    const events = [
      { contractId: 'a1', kind: 'new', delta: 500, mrrAfter: 500, occurredAt: '2026-08-01T10:00:00Z' },
      { contractId: 'a2', kind: 'new', delta: 300, mrrAfter: 300, occurredAt: '2026-09-01T10:00:00Z' },
      { contractId: 'b1', kind: 'new', delta: 200, mrrAfter: 200, occurredAt: '2026-09-01T10:00:00Z' },
      { contractId: 'c1', kind: 'new', delta: 400, mrrAfter: 400, occurredAt: '2026-11-15T10:00:00Z' },
    ];
    const november = clientChurn(contracts, events, '2026-11');
    assert.equal(november.actifsDebut, 2);
    assert.equal(november.perdus, 1);
    assert.equal(november.taux, 0.5);
    assert.equal(november.sansHistorique, 1);
    assert.equal(clientChurn([], [], '2026-11').taux, null, 'no active client at the start: not calculated, never 0');
  });

  test('a supplier, another organisation’s client, an end before the start are refused', async () => {
    const a = await setUp();
    const b = await setUp();
    const supplier = (await a.ok('POST', '/tiers', { kind: 'supplier', name: 'Fournisseur' })).tiers;
    const base = { contrat: 'X', periodicite: 'mensuel', montantHt: 100, prochaineEmission: '2026-12-01' };
    assert.equal((await a.call('POST', '/facturation-recurrente', { ...base, clientId: supplier.id })).body.error.details.reason, 'contactKindMismatch');
    assert.equal((await a.call('POST', '/facturation-recurrente', { ...base, clientId: b.client.id })).status, 404);
    assert.equal((await a.call('POST', '/facturation-recurrente', { ...base, clientId: a.client.id, fin: '2026-11-01' })).body.error.details.reason, 'endBeforeStart');
    const c = (await a.ok('POST', '/facturation-recurrente', { ...base, clientId: a.client.id })).contrat;
    assert.equal((await b.call('PUT', `/facturation-recurrente/${c.id}`, { statut: 'suspendu', version: 1 })).status, 404);
    assert.equal((await b.ok('GET', '/facturation-recurrente')).contrats.length, 0);
  });

  test('who reads, who writes; a public without sales has no recurring invoicing', async () => {
    const { ok, call, owner } = await setUp('PUB-06');
    const reader = await t.adult();
    const invited = await ok('POST', '/membres', { email: reader.email, role: 'reader' });
    await t.request('POST', `/fin/entreprise/invitations/${invited.membre.id}/accepter`, { user: reader });
    assert.equal((await call('GET', '/facturation-recurrente', undefined, reader)).status, 200);
    assert.equal((await call('POST', '/facturation-recurrente/generer', {}, reader)).status, 403);
    assert.ok(owner);

    const diaspora = await t.adult();
    const org = await t.request('POST', '/fin/entreprise', { user: diaspora, json: { name: 'Projet', currency: 'DZD', publicKey: 'PUB-10' } });
    const refused = await t.request('GET', '/fin/entreprise/facturation-recurrente', { user: diaspora, headers: { 'X-Organisation': org.body.entreprise.id } });
    assert.equal(refused.status, 403);
    assert.equal(refused.body.error.details.reason, 'moduleNotForPublic');
  });
});
