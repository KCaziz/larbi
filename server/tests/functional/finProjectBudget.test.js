import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { basesOf, changedLines, frozenLines, inCurrency, measureRegistry, planProblem, planView, reconcile } from '../../src/utils/projectBudgetRules.js';

// test.txt V2-M and V2-N (2026-12-23) — the budget plan (lot, period, nature, scenarios, owner flows) and the register of
// measures: one figure per base, an unknown stays unknown, the approval freezes the lines, never an official entry.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const LINES = [
  { id: 'L1', label: 'Machines', lot: 'Équipement', period: '2027-01', nature: 'capex', currency: 'DZD', amount: 600_000 },
  { id: 'L2', label: 'Loyer', lot: 'Exploitation', period: '2027-01', nature: 'opex', currency: 'DZD', amount: 200_000 },
  { id: 'L3', label: 'Salaires', lot: 'Exploitation', period: '2027-02', nature: 'opex', currency: 'DZD', amount: 200_000 },
];

describe('the rules of the budget plan', () => {
  test('totals by nature, period and lot; the scenarios move each nature and write nothing', () => {
    const v = planView({ plan: { lines: LINES, scenarios: [{ id: 'S1', name: 'Prudent', capexPct: 10, opexPct: 20 }], flows: [] }, currency: 'DZD' });
    assert.equal(v.total, 1_000_000);
    assert.deepEqual(v.parNature, { capex: 600_000, opex: 400_000 });
    assert.deepEqual(v.parPeriode.map((p) => [p.name, p.total]), [['2027-01', 800_000], ['2027-02', 200_000]]);
    assert.deepEqual(v.parLot.map((p) => [p.name, p.total]), [['Équipement', 600_000], ['Exploitation', 400_000]]);
    // 600 000 x 1,10 + 400 000 x 1,20 = 660 000 + 480 000
    assert.equal(v.scenarios[0].total, 1_140_000);
    assert.equal(v.scenarios[0].ecart, 140_000);
    assert.equal(v.scenarios[0].officiel, false);
    assert.equal(v.previsionnel.ecritureOfficielle, false);
  });

  test('a foreign amount without its rate is an unknown, never 0', () => {
    assert.equal(inCurrency(100, 'EUR', 'DZD', 150), 15_000);
    assert.equal(inCurrency(100, 'EUR', 'DZD', null), null);
    const v = planView({ plan: { lines: [...LINES, { id: 'L4', label: 'Import', nature: 'capex', currency: 'EUR', amount: 100 }], scenarios: [], flows: [] }, currency: 'DZD' });
    assert.equal(v.total, null);
    assert.equal(v.cours_manquants, 1);
    assert.equal(v.parNature.capex, null);
    assert.equal(v.parNature.opex, 400_000, 'the other nature is still known');
  });

  test('requested and confirmed financing stay apart; the owner flows are outside revenue, a transfer has two legs', () => {
    const fundings = [
      { status: 'planned', amount: 500_000, currency: 'DZD' },
      { status: 'confirmed', amount: 300_000, currency: 'DZD' },
      { status: 'received', amount: 100_000, currency: 'DZD' },
    ];
    const flows = [
      { id: 'F1', kind: 'contribution', amount: 250_000, currency: 'DZD', date: '2027-01-05' },
      { id: 'F2', kind: 'withdrawal', amount: 50_000, currency: 'DZD', date: '2027-02-05' },
      { id: 'F3', kind: 'transfer', amount: 80_000, currency: 'DZD', date: '2027-02-06', from: 'Compte pro', to: 'Compte épargne' },
    ];
    const v = planView({ plan: { lines: LINES, scenarios: [], flows }, currency: 'DZD', fundings });
    assert.equal(v.financement.demande, 500_000);
    assert.equal(v.financement.confirme, 400_000);
    assert.deepEqual([v.flux.apports, v.flux.retraits, v.flux.net, v.flux.virements, v.flux.horsChiffreAffaires], [250_000, 50_000, 200_000, 1, true]);
    assert.equal(planProblem({ flows: [{ id: 'F', kind: 'transfer', amount: 1, currency: 'DZD', date: '2027-01-01', from: 'A' }] }).reason, 'transferNeedsTwoLegs');
    assert.equal(planProblem({ flows: [{ id: 'F', kind: 'transfer', amount: 1, currency: 'DZD', date: '2027-01-01', from: 'A', to: 'A' }] }).reason, 'transferSameAccount');
    assert.equal(planProblem({ flows: [{ id: 'F', kind: 'contribution', amount: 1, currency: 'DZD', date: '2027-01-01', from: 'A' }] }).reason, 'legsOnlyForTransfer');
    assert.equal(planProblem({ lines: [LINES[0], LINES[0]] }).reason, 'duplicateId');
  });

  test('the bases never overlap: final cost = realised + committed + rest to do', () => {
    const b = basesOf({ referenceBudget: 1_000_000, realised: 400_000, committed: 250_000, restToDo: 300_000, paid: 350_000 });
    assert.equal(b.coutFinalPrevu, 950_000);
    assert.equal(b.ecart, -50_000);
    assert.equal(b.paye, 350_000);
    assert.equal(basesOf({ referenceBudget: 1_000_000, realised: 400_000, committed: 250_000, restToDo: null, paid: 0 }).coutFinalPrevu, null, 'no rest to do declared: unknown');
  });

  test('frozen lines: any change, removal or addition is named', () => {
    const frozen = frozenLines({ lines: LINES });
    assert.deepEqual(changedLines(frozen, LINES), []);
    assert.deepEqual(changedLines(frozen, LINES.map((l) => (l.id === 'L2' ? { ...l, amount: 250_000 } : l))), ['L2']);
    assert.deepEqual(changedLines(frozen, LINES.slice(0, 2)), ['L3']);
    assert.deepEqual(changedLines(frozen, [...LINES, { id: 'L9', label: 'Nouveau', nature: 'opex', currency: 'DZD', amount: 1 }]), ['L9']);
    assert.deepEqual(changedLines(null, LINES), [], 'before the approval nothing is frozen');
  });
});

describe('the register of measures', () => {
  const answer = (resultat, unite, entrees = {}) => ({ resultat, unite, entrees_snapshot: entrees, calcule_le: '2026-12-23T10:00:00.000Z' });
  const view = {
    realise: answer(400_000, 'DZD'), resteEngage: answer(250_000, 'DZD'), reste: answer(600_000, 'DZD'), justifie: answer(1, 'ratio'), avancement: answer(0.5, 'ratio'),
    aFinancer: answer(200_000, 'DZD'), valeurAcquise: answer(null, 'DZD', { budget_reference: null, poids_total: 0 }), valeurPlanifiee: answer(null, 'DZD'),
    cpi: answer(null, 'ratio'), spi: answer(null, 'ratio'), eac: answer(null, 'DZD'), coutFinal: answer(null, 'DZD', { realise: 400_000, reste_a_faire: null }),
  };

  test('one definition per measure; a measure without its base is not computable and names what is missing', () => {
    const r = measureRegistry({ view, now: new Date('2026-12-23T10:00:00Z') });
    assert.equal(r.mesures.length, 12);
    const real = r.mesures.find((m) => m.code === 'M-REAL');
    assert.deepEqual([real.value, real.computable, real.unit, real.version, real.scope], [400_000, true, 'DZD', '1.0', 'project']);
    const cfe = r.mesures.find((m) => m.code === 'M-CFE');
    assert.equal(cfe.computable, false);
    assert.deepEqual(cfe.missing, ['reste_a_faire']);
    assert.equal(r.mesures.find((m) => m.code === 'M-EV').missing.includes('budget_reference'), true);
    assert.equal(new Set(r.mesures.map((m) => m.code)).size, 12, 'a code is defined once');
  });

  test('the same figures give the same event; another figure gives another one', () => {
    const a = measureRegistry({ view, now: new Date('2026-12-23T10:00:00Z') });
    const b = measureRegistry({ view, now: new Date('2026-12-24T10:00:00Z') });
    assert.equal(a.eventId, b.eventId);
    assert.notEqual(a.eventId, measureRegistry({ view: { ...view, realise: answer(401_000, 'DZD') } }).eventId);
  });

  test('the realised detail adds up to its figure, or says it does not', () => {
    const lignes = [
      { id: 'e1', label: 'Fondations', status: 'validated', stage: 'invoiced', converted: 300_000, currency: 'DZD', spentAt: '2026-11-01' },
      { id: 'e2', label: 'Murs', status: 'validated', stage: 'invoiced', converted: 100_000, currency: 'DZD', spentAt: '2026-11-10' },
      { id: 'e3', label: 'Commande', status: 'validated', stage: 'committed', converted: 999, currency: 'DZD', spentAt: '2026-11-11' },
      { id: 'e4', label: 'Brouillon', status: 'to_justify', stage: 'invoiced', converted: 777, currency: 'DZD', spentAt: '2026-11-12' },
    ];
    const ok = reconcile({ lignes, realise: answer(400_000, 'DZD') });
    assert.equal(ok.totalDetail, 400_000);
    assert.equal(ok.reconcilie, true);
    assert.equal(ok.lignes.length, 2, 'a committed or unjustified line is not in the realised');
    assert.equal(reconcile({ lignes, realise: answer(401_000, 'DZD') }).reconcilie, false);
  });
});

describe('the budget of a project through the API', () => {
  test('saved with its version, journalled, frozen at the approval; the measures answer for the project', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    const project = (await call('POST', '/projets', { name: 'Nouvel atelier', nature: 'construction', budget: C(1_000_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;
    const version = async () => String((await call('GET', '/projets')).body.projets.find((p) => p.id === project.id).version);
    const plan = (lines, extra = {}) => ({ lines, scenarios: [], flows: [], ...extra });

    const empty = (await call('GET', `${base}/budget-suivi`)).body;
    assert.equal(empty.plan.total, 0);
    assert.equal(empty.bases.reference, C(1_000_000));
    assert.equal(empty.approuve, false);

    assert.equal((await call('PUT', `${base}/budget-suivi`, plan(LINES), { 'If-Match': await version() })).status, 200);
    assert.equal((await call('PUT', `${base}/budget-suivi`, plan([{ ...LINES[0], currency: 'EUR' }]), { 'If-Match': await version() })).body.error.details.reason, 'rateRequired');
    assert.equal((await call('PUT', `${base}/budget-suivi`, plan([LINES[0], LINES[0]]), { 'If-Match': await version() })).body.error.details.reason, 'duplicateId');
    assert.equal((await call('PUT', `${base}/budget-suivi`, plan(LINES, { flows: [{ id: 'F', kind: 'transfer', amount: 5, currency: 'DZD', date: '2027-01-01', from: 'A' }] }), { 'If-Match': await version() })).body.error.details.reason, 'transferNeedsTwoLegs');
    assert.equal((await call('PUT', `${base}/budget-suivi`, plan(LINES), { 'If-Match': '0' })).status, 412, 'a stale version is refused');

    const read = (await call('GET', `${base}/budget-suivi`)).body;
    assert.equal(read.plan.total, 1_000_000);
    assert.equal(read.ecartPlanReference, 1_000_000 - C(1_000_000), 'the plan is compared with the reference, not corrected');

    // Walk to the approval: the lines freeze, the scenarios and flows still move.
    assert.equal((await call('PUT', `${base}/dossier`, { model: 'GP01', mode: 'structure', tools: ['smart', 'checklist'], swot: [], strategies: [], smart: [], bmc: { segments: 'Artisans', valeur: 'Devis rapide', canaux: 'Bouche à oreille', relations: 'Suivi', revenus: 'Abonnement', ressources: 'Équipe', activites: 'Développer', partenaires: 'Fournisseurs', couts: 'Salaires' }, chrono: { startAt: '2027-01-04', unit: 'semaine', items: [] }, checklist: [], indicators: [] }, { 'If-Match': await version() })).status, 200);
    assert.equal((await call('PUT', `${base}/fiche`, { objective: 'Ouvrir un atelier', deliverables: ['Local'] })).status, 200);
    await call('PUT', base, { managerName: 'Karim' });
    await call('PUT', `${base}/qualification`, { context: 'creation', objective: 'Ouvrir un atelier', activity: 'Menuiserie' });
    await call('POST', `${base}/budget/approuver`, {});
    await call('POST', `${base}/jalons`, { label: 'Gros œuvre', weight: 50 });
    await call('POST', '/risques-projets', { scope: 'Atelier', projectId: project.id, title: 'Retard', category: 'delai', probability: 2, impact: 2, ownerName: 'Karim' });
    for (const to of ['framed', 'validating', 'approved']) assert.equal((await call('POST', `${base}/cycle`, { to })).status, 200, to);

    const frozen = await call('PUT', `${base}/budget-suivi`, plan(LINES.map((l) => (l.id === 'L2' ? { ...l, amount: 250_000 } : l))), { 'If-Match': await version() });
    assert.equal(frozen.status, 422);
    assert.equal(frozen.body.error.details.reason, 'budgetPlanFrozen');
    assert.deepEqual(frozen.body.error.details.ids, ['L2']);
    const goOn = await call('PUT', `${base}/budget-suivi`, plan(LINES, { scenarios: [{ id: 'S1', name: 'Prudent', capexPct: 10, opexPct: 20 }], flows: [{ id: 'F1', kind: 'contribution', amount: 100_000, currency: 'DZD', date: '2027-01-05' }] }), { 'If-Match': await version() });
    assert.equal(goOn.status, 200, JSON.stringify(goOn.body));
    assert.equal(goOn.body.scenarios[0].total, 1_140_000);
    assert.equal((await call('GET', `${base}/budget-suivi`)).body.plan.figeLe, true);

    const measures = (await call('GET', `${base}/mesures`)).body;
    assert.equal(measures.mesures.length, 12);
    assert.match(measures.eventId, /^[0-9a-f]{16}$/);
    assert.equal(measures.mesures.find((m) => m.code === 'M-CFE').computable, false, 'no rest to do declared: not computable');
    assert.equal(measures.rapprochement.reconcilie, true);

    // A stranger to the organisation sees nothing.
    const stranger = await t.adult();
    assert.equal((await t.request('GET', `/fin/entreprise${base}/mesures`, { user: stranger, headers: as })).status === 200, false);
  });
});
