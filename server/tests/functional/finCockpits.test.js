import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R56-14 — ECR-0052 « Cockpit de la start-up », ECR-0264 « Tableau de pilotage ERP », ECR-0324 « Rapports et tendances ».

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function setUp(publicKey) {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Cockpit SARL', currency: 'DZD', publicKey } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  return { owner, call };
}

describe('ECR-0052 — cockpit de la start-up', () => {
  test('with nothing entered: no runway, no zero revenue, no ERP block', async () => {
    const { call } = await setUp('PUB-04');
    const res = await call('GET', '/cockpit');
    assert.equal(res.status, 200);
    assert.equal(res.body.erp, null, 'a startup has no ERP cockpit');
    const s = res.body.startup;
    assert.equal(s.autonomie.mois, null);
    assert.equal(s.autonomie.suspendue, false);
    assert.equal(s.sansRevenus, true, 'an idea alone: the validation, not a misleading zero');
    assert.equal(s.clientsPayants, 0);
    assert.equal(s.jalons.total, 0);
    assert.deepEqual(s.courbe, []);
  });

  test('a fresh balance gives the runway, an old one suspends it', async () => {
    const { call, owner } = await setUp('PUB-04');
    const today = new Date().toISOString().slice(0, 10);
    const saved = await call('POST', '/tresorerie/soldes', { observedAt: today, amount: 600000 });
    assert.ok([200, 201].includes(saved.status), `balance saved (${saved.status})`);
    const fresh = (await call('GET', '/cockpit')).body.startup;
    assert.equal(fresh.tresorerie.resultat, 600000);
    assert.equal(fresh.autonomie.suspendue, false);
    // 60 days old balance: over the 45-day threshold the runway is suspended.
    await t.prisma.finBusinessCashPosition.deleteMany({});
    await t.prisma.finBusinessCashPosition.create({ data: { businessId: (await t.prisma.finBusiness.findFirst({ where: { name: 'Cockpit SARL' } })).id, observedAt: new Date(Date.now() - 60 * 86_400_000), amount: 600000 } });
    const stale = (await call('GET', '/cockpit')).body.startup;
    assert.equal(stale.autonomie.suspendue, true);
    assert.equal(stale.autonomie.mois, null);
    assert.equal(stale.autonomie.joursDepuisSolde >= 59, true);
    assert.ok(owner);
  });

  test('milestones and hypotheses are counted from what is written', async () => {
    const { call } = await setUp('PUB-03');
    const m = await call('POST', '/validation/jalons', { label: 'Premier client payant' });
    assert.equal(m.status, 201, JSON.stringify(m.body));
    const h = await call('POST', '/validation/hypotheses', { kind: 'prix', statement: 'Les commerçants paieraient 3 000 DA par mois' });
    assert.equal(h.status, 201, JSON.stringify(h.body));
    const s = (await call('GET', '/cockpit')).body.startup;
    assert.equal(s.jalons.total, 1);
    assert.equal(s.jalons.atteints, 0);
    assert.equal(s.jalons.prochain.libelle, 'Premier client payant');
    assert.equal(s.hypotheses.total, 1);
    assert.equal(s.hypotheses.aTester, 1);
  });
});

describe('ECR-0264 — pilotage ERP', () => {
  test('an empty ERP says so, with no invented zero; a startup does not get it', async () => {
    const { call } = await setUp('PUB-06');
    const res = await call('GET', '/cockpit');
    assert.equal(res.status, 200);
    assert.equal(res.body.startup, null);
    assert.equal(res.body.erp.vide, true);
    assert.equal(res.body.erp.bfr.resultat, null);
    assert.equal(res.body.erp.rotationStock.resultat, null);
    assert.deepEqual(res.body.erp.reappro.sousMinimum, []);
  });
});

describe('R60-15 — ECR-0264 simulation d’achat', () => {
  test('paid at once: cash falls and working capital rises by the amount; on credit: cash waits for the due date and working capital does not move; an unknown base stays null', async () => {
    const { call } = await setUp('PUB-06');
    const now = await call('POST', '/cockpit/simulation-achat', { quantite: 50, coutUnitaire: 120_000 });
    assert.equal(now.status, 200, JSON.stringify(now.body));
    assert.equal(now.body.montant, 6_000_000);
    const { tresorerie, bfr } = now.body;
    if (tresorerie.avant === null) assert.equal(tresorerie.apres, null);
    else assert.equal(tresorerie.apres, tresorerie.avant - 6_000_000);
    if (bfr.avant === null) assert.equal(bfr.apres, null);
    else assert.equal(bfr.apres, bfr.avant + 6_000_000);
    assert.equal(now.body.echeance, null);

    const credit = (await call('POST', '/cockpit/simulation-achat', { quantite: 50, coutUnitaire: 120_000, delaiJours: 60 })).body;
    assert.equal(credit.tresorerie.apres, credit.tresorerie.avant, 'nothing leaves before the due date');
    assert.equal(credit.bfr.apres, credit.bfr.avant, 'the stock and the debt grow together');
    assert.match(credit.echeance, /^\d{4}-\d{2}-\d{2}$/);
    if (credit.tresorerie.avant !== null) assert.equal(credit.tresorerie.apresEcheance, credit.tresorerie.avant - 6_000_000);

    assert.equal((await call('POST', '/cockpit/simulation-achat', { quantite: 0, coutUnitaire: 100 })).status, 400);
    assert.equal((await call('POST', '/cockpit/simulation-achat', { quantite: 1, coutUnitaire: 1.5 })).status, 400, 'centimes are whole numbers');
    const stranger = await t.adult();
    assert.ok([403, 404].includes((await call('POST', '/cockpit/simulation-achat', { quantite: 1, coutUnitaire: 100 }, stranger)).status));
  });
});

describe('ECR-0324 — rapports et tendances', () => {
  test('N-1 has the same dates a year earlier; a comparison with nothing is null; the budget is compared to the payments', async () => {
    const { call } = await setUp('PUB-06');
    const res = (await call('GET', '/cockpit?from=2026-01-01&to=2026-12-31')).body.tendances;
    assert.equal(res.periode.du, '2026-01-01');
    assert.equal(res.precedente.du, '2025-01-01');
    assert.equal(res.precedente.au, '2025-12-31');
    const cash = res.lignes.find((l) => l.cle === 'encaissements');
    assert.equal(cash.variation, null, 'nothing to compare: no percentage');
    assert.equal(cash.etat, null);
    const out = res.lignes.find((l) => l.cle === 'decaissements');
    assert.equal(out.budget, null, 'no budget entered: not 0');
    assert.equal(out.ecartBudget, null);
    assert.equal(res.base, 'cash');
    // R60-28: receivables, payables and overdue amounts follow the same N / N-1 reading, null when nothing is known.
    assert.deepEqual(res.lignes.map((l) => l.cle), ['encaissements', 'decaissements', 'tresorerie', 'creances', 'dettes', 'echu']);
  });

  test('R60-12 — the month-by-month trend: the months of the period, never more than twelve, each figure null when nothing is known', async () => {
    const { call } = await setUp('PUB-06');
    const year = (await call('GET', '/cockpit?from=2026-01-01&to=2026-12-31')).body.tendances.mensuel;
    assert.equal(year.length, 12);
    assert.deepEqual([year[0].mois, year[11].mois], ['2026-01', '2026-12']);
    assert.ok(year.every((m) => ['encaissements', 'decaissements', 'tresorerie'].every((k) => m[k] === null || typeof m[k] === 'number')));
    const empty = year.find((m) => m.encaissements === null || m.encaissements === 0);
    assert.ok(empty, 'a month with nothing to show is not invented');
    const long = (await call('GET', '/cockpit?from=2024-01-01&to=2026-12-31')).body.tendances.mensuel;
    assert.equal(long.length, 12, 'the last twelve months of a longer period');
    assert.equal(long[11].mois, '2026-12');
    const short = (await call('GET', '/cockpit?from=2026-03-10&to=2026-05-20')).body.tendances.mensuel;
    assert.deepEqual(short.map((m) => m.mois), ['2026-03', '2026-04', '2026-05']);
  });

  test('a reader can look, a stranger cannot', async () => {
    const { call } = await setUp('PUB-06');
    const stranger = await t.adult();
    const denied = await call('GET', '/cockpit', undefined, stranger);
    assert.ok([403, 404].includes(denied.status), `refused (${denied.status})`);
  });
});
