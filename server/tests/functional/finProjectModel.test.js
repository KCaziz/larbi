import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { SHEETS } from '../../src/constants/finProjectModelSheets.js';

// test.txt V2-J, models GP03 to GP10 (2026-12-23) — the client's own recipe cases (workbook, sheet Recette), read through
// the pure checks, then one round trip through the API.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const NOW = new Date('2026-12-23');
const run = (id, input, all = {}) => {
  const model = id.slice(0, 4);
  const section = SHEETS[model].find((s) => s.id === id);
  return section.calc(input, NOW, all);
};

describe('GP03, the innovative project', () => {
  test('15 interviews with 1 duplicate count 14; 10 testers and 3 intentions give 30 % (GP03-T002, GP03-T004)', () => {
    const rows = Array.from({ length: 14 }, (_, i) => ({ id: `e${i + 1}`, consent: true })).concat([{ id: 'E1', consent: true }]);
    const interviews = run('GP03-F002', rows);
    assert.equal(interviews.valeur, 14);
    assert.equal(interviews.etat, 'a_verifier', 'a duplicate is named');
    const testers = Array.from({ length: 10 }, (_, i) => ({ testerId: `t${i}`, result: 'vu', intention: i < 3 }));
    assert.equal(run('GP03-F004', testers).valeur, 30);
    assert.equal(run('GP03-F004', []).etat, 'non_calcule');
  });

  test('a test budget of 20 000 with 12 000 spent leaves 8 000; a request without a decision grants nothing; 2 of 3 intentions is short by 1 (GP03-T005, GP03-T006, GP03-T007)', () => {
    assert.equal(run('GP03-F005', { budget: C(20_000), spent: C(12_000) }).valeur, C(8_000));
    assert.equal(run('GP03-F005', { budget: C(20_000), spent: C(25_000) }).etat, 'bloque');
    assert.equal(run('GP03-F006', { status: 'deposee' }).etat, 'a_verifier');
    const decision = run('GP03-F007', { choice: 'pivot', reason: 'Cible non atteinte', target: 3, reached: 2, validatedBy: 'Porteur' });
    assert.equal(decision.valeur, 1);
    assert.equal(decision.etat, 'ok');
    assert.equal(run('GP03-F007', { choice: 'pivot', target: 3, reached: 2 }).etat, 'a_verifier', 'a decision needs its validation');
  });

  test('no company status is required before the creation (GP03-T001)', () => {
    assert.equal(run('GP03-F001', { problem: 'Gaspillage', beneficiary: 'Familles', hypothesis: 'Ils paieraient' }).etat, 'ok');
  });
});

describe('GP04, the startup being created', () => {
  test('a capital of 1 M with 400 000 paid leaves 600 000; 9 of 10 critical pieces is not 100 %; promised funds are not received funds (GP04-T001, GP04-T002, GP04-T003)', () => {
    assert.equal(run('GP04-F001', { capitalSubscribed: C(1_000_000), capitalPaid: C(400_000) }).valeur, C(600_000));
    const pieces = Array.from({ length: 10 }, (_, i) => ({ piece: `p${i}`, critical: true, verified: i < 9 }));
    const done = run('GP04-F002', pieces);
    assert.equal(done.valeur, 90);
    assert.equal(done.etat, 'a_verifier');
    assert.equal(run('GP04-F003', [{ id: 'F1', requested: C(500_000), agreed: C(400_000), received: C(100_000) }]).valeur, C(100_000));
  });

  test('a cash of 600 000 with a burn of 100 000 gives 6 months; without proof of the constitution the transfer is refused (GP04-T004, GP04-T006, GP04-T007)', () => {
    assert.equal(run('GP04-F004', { cash: C(600_000), burn: C(100_000) }).valeur, 6);
    assert.equal(run('GP04-F004', { cash: C(600_000), burn: 0 }).etat, 'non_calcule');
    assert.equal(run('GP04-F007', { constitutionProof: false }).etat, 'bloque');
    assert.equal(run('GP04-F006', { status: 'deposee' }).etat, 'a_verifier', 'a request is not a label');
  });
});

describe('GP05, the startup in operation', () => {
  test('35 h of capacity for 50 h, a cash of 1 200 000 over a burn of 200 000, a recurring revenue from 100 000 to 110 000 (GP05-T001, GP05-T002, GP05-T003)', () => {
    assert.equal(run('GP05-F001', [{ project: 'A', hours: 30, capacity: 35 }, { project: 'B', hours: 20 }]).valeur, 15);
    assert.equal(run('GP05-F002', { cash: C(1_200_000), inflows: 0, outflows: C(200_000) }).valeur, 6);
    assert.equal(run('GP05-F002', { cash: C(1_200_000), inflows: C(300_000), outflows: C(200_000) }).etat, 'non_calcule', 'a burn at 0 or below is not computable');
    assert.equal(run('GP05-F003', { mrrBefore: C(100_000), mrrNow: C(110_000), oneOff: C(30_000) }).valeur, 10);
  });

  test('a cost of 50 000 over 10 customers gives 5 000; 20 defects falling to 16 is −20 %; a payroll of 100 000 split 60/40 (GP05-T004, GP05-T005, GP05-T006, GP05-T007)', () => {
    assert.equal(run('GP05-F004', { cost: C(50_000), newCustomers: 10 }).valeur, C(5_000));
    assert.equal(run('GP05-F004', { cost: C(50_000), newCustomers: 0 }).etat, 'non_calcule');
    assert.equal(run('GP05-F005', { openFirst: 20, openLast: 16 }).valeur, -20);
    assert.equal(run('GP05-F006', { payroll: C(100_000), rd: C(60_000), support: C(40_000) }).etat, 'ok');
    assert.equal(run('GP05-F006', { payroll: C(100_000), rd: C(80_000), support: C(40_000) }).etat, 'bloque');
    assert.equal(run('GP05-F007', { status: 'expire' }).etat, 'a_verifier');
  });
});

describe('GP06, the small business', () => {
  test('100 expected and 80 received; an opening of 10 000 with 30 000 in and 5 000 out counted 34 500; a turnover of 3 (GP06-T001, GP06-T003, GP06-T004, GP06-T005, GP06-T006)', () => {
    assert.equal(run('GP06-F003', [{ article: 'A', ordered: 100, received: 80 }]).valeur, 20);
    assert.equal(run('GP06-F004', { opening: C(10_000), receipts: C(30_000), outflows: C(5_000), counted: C(34_500) }).valeur, -C(500));
    assert.equal(run('GP06-F005', { cogs: C(120_000), averageStock: C(40_000) }).valeur, 3);
    assert.equal(run('GP06-F005', { cogs: C(120_000), averageStock: 0 }).etat, 'non_calcule');
    assert.equal(run('GP06-F006', { stock: C(100_000), receivables: C(80_000), payables: C(50_000) }).valeur, C(130_000));
    assert.equal(run('GP06-F001', { regime: 'TPE', regimeConfirmed: false }).etat, 'a_verifier', 'the regime is never inferred from the size');
  });
});

describe('GP07, the liberal profession', () => {
  test('30 h out of 40 is 75 %; 50 000 billed and 20 000 received leave 30 000; 60 000 over 15 h is 4 000 an hour (GP07-T001, GP07-T002, GP07-T003, GP07-T004, GP07-T005, GP07-T008)', () => {
    assert.equal(run('GP07-F003', { billableHours: 30, availableHours: 40 }).valeur, 75);
    assert.equal(run('GP07-F004', { invoiced: C(50_000), received: C(20_000) }, { 'GP07-F002': { signed: true } }).valeur, C(30_000));
    // GP07-F002 (2026-12-23): invoicing before the signed letter, or an invoice linked to an unsigned letter, is flagged.
    assert.equal(run('GP07-F004', { invoiced: C(50_000), received: 0 }, { 'GP07-F002': { signed: false } }).etat, 'bloque');
    assert.equal(run('GP07-F002', { client: 'X', signed: false, invoiceRef: 'F-12' }).etat, 'bloque');
    assert.equal(run('GP07-F002', { client: 'X', fees: C(10_000), signed: true, quoteRef: 'D-3', invoiceRef: 'F-12' }).etat, 'ok');
    assert.equal(run('GP07-F005', { netFees: C(60_000), hours: 15, costs: C(20_000) }).valeur, C(4_000));
    assert.equal(run('GP07-F005', { netFees: C(60_000), hours: 0 }).etat, 'non_calcule');
    assert.equal(run('GP07-F001', { approvalRequired: true }).etat, 'bloque');
    assert.equal(run('GP07-F002', { client: 'X', fees: C(10_000), signed: false }).valeur, 0, 'an unsigned letter is not revenue');
    assert.equal(run('GP07-F008', { balanceDue: C(30_000) }).valeur, C(30_000));
  });
});

describe('GP08, the investment project', () => {
  test('an investment of 1 M for 1,3 M of gains is 30 %; an order above the delegation is blocked; 2 M, 1,2 M, 0,5 M and 0,4 M make 2,1 M (GP08-T001, GP08-T002, GP08-T004, GP08-T005)', () => {
    assert.equal(run('GP08-F001', [{ scenario: 'A', invest: C(1_000_000), gains: C(1_300_000), horizon: 36 }]).valeur, 30);
    assert.equal(run('GP08-F002', { order: C(600_000), delegation: C(500_000), budgetApproved: true }).etat, 'bloque');
    const final = run('GP08-F004', { budgetRef: C(2_000_000), realised: C(1_200_000), engaged: C(500_000), notEngaged: C(400_000) });
    assert.equal(final.valeur, C(100_000));
    assert.equal(final.etat, 'a_verifier');
    assert.equal(run('GP08-F005', [{ source: C(100_000), lot: 'A', share: 60 }, { lot: 'B', share: 40 }]).valeur, 100);
    assert.equal(run('GP08-F005', [{ source: C(100_000), lot: 'A', share: 70 }, { lot: 'B', share: 40 }]).etat, 'bloque');
  });

  test('9 of 10 criteria with a critical one open forbids the commissioning; no measured gain gives no real return (GP08-T006, GP08-T007, GP08-T008)', () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ criterion: `c${i}`, critical: i === 9, validated: i < 9 }));
    assert.equal(run('GP08-F006', rows).etat, 'bloque');
    assert.equal(run('GP08-F007', { invest: C(1_000_000), plannedGains: C(1_300_000) }).etat, 'non_calcule');
    assert.equal(run('GP08-F008', { suspended: true, openOrders: 1 }).etat, 'a_verifier');
  });
});

describe('GP09, the production line', () => {
  test('90 %, 90 % and 95 % give 76,95 %; 240 000 over 1 200 units is 200; one critical control open of 10 blocks (GP09-T002, GP09-T003, GP09-T004, GP09-T005, GP09-T006, GP09-T007, GP09-T008)', () => {
    assert.equal(run('GP09-F005', { availability: 90, performance: 90, quality: 95 }).valeur, 76.95);
    assert.equal(run('GP09-F006', { attributedCosts: C(240_000), goodUnits: 1200 }).valeur, C(200));
    assert.equal(run('GP09-F006', { attributedCosts: C(240_000), goodUnits: 0 }).etat, 'non_calcule');
    const controls = Array.from({ length: 10 }, (_, i) => ({ criterion: `c${i}`, critical: i === 0, accepted: i > 0 }));
    assert.equal(run('GP09-F004', controls).etat, 'bloque');
    assert.equal(run('GP09-F002', { version: 'v1', approved: false, firmOrder: true }).etat, 'bloque');
    assert.equal(run('GP09-F007', { days: 2, testValidated: false }).etat, 'bloque');
    assert.equal(run('GP09-F008', { trs: 76.95, criticalReserves: 1 }).etat, 'bloque');
    assert.equal(run('GP09-F003', { amount: C(500_000), importApplicable: true, followedByImport: true }).valeur, 0, 'an imported cost is not counted twice');
  });
});

describe('GP10, the diaspora', () => {
  test('10 000 EUR at 150 is 1 500 000 DA; the gap between 150 and 155 is 50 000; 800 000 traced of 1 M leaves 200 000; 8 of 10 pieces (GP10-T003, GP10-T004, GP10-T005, GP10-T007)', () => {
    assert.equal(run('GP10-F003', [{ id: 'F1', nature: 'apport', amount: C(10_000), currency: 'EUR', rate: 150, received: true }]).valeur, C(1_500_000));
    assert.equal(run('GP10-F004', { amount: C(10_000), refRate: 150, realRate: 155 }).valeur, C(50_000));
    assert.equal(run('GP10-F007', { received: C(1_000_000), traced: C(800_000) }).valeur, C(200_000));
    const pieces = Array.from({ length: 10 }, (_, i) => ({ piece: `p${i}`, critical: true, verified: i < 8 }));
    assert.equal(run('GP10-F005', pieces).valeur, 80);
  });

  test('an expired mandate blocks; the residence is never deduced from the nationality; a dividend without bank proof is flagged; no decision, no transfer (GP10-T001, GP10-T002, GP10-T006, GP10-T008)', () => {
    assert.equal(run('GP10-F002', { agent: 'Maître X', mandateEnd: '2026-06-30' }).etat, 'bloque');
    assert.equal(run('GP10-F001', { nationality: 'Algérienne' }).etat, 'a_verifier');
    assert.equal(run('GP10-F006', [{ nature: 'dividende', amount: C(10_000), approved: true, bankProof: false }]).etat, 'a_verifier');
    assert.equal(run('GP10-F008', { decision: false }).etat, 'bloque');
  });
});

describe('the project sheet through the API', () => {
  test('saves the sections of the model, computes the checks, refuses a wrong type, a foreign section and a stale version (GP05-T002, GP05-T004, GP08-T001)', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Startup Sahel', currency: 'DZD', publicKey: 'PUB-09' } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    const project = (await call('POST', '/projets', { name: 'Croissance', nature: 'autre', budget: C(500_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;
    const dossier = (model) => ({ model, mode: 'essentiel', tools: ['checklist'], swot: [], strategies: [], smart: [], bmc: { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' }, chrono: { startAt: '2027-01-03', unit: 'semaine', items: [] }, checklist: [], indicators: [] });

    assert.equal((await call('GET', `${base}/modele`)).body.applicable, false, 'a project without a model sheet has nothing here');
    assert.equal((await call('PUT', `${base}/dossier`, dossier('GP05'))).status, 200);
    const view = (await call('GET', `${base}/modele`)).body;
    assert.equal(view.modele, 'GP05');
    assert.equal(view.sections.length, 8);
    assert.equal(view.controles.find((c) => c.id === 'GP05-F002').etat, 'non_calcule', 'nothing filled: not calculated');

    const saved = await call('PUT', `${base}/modele`, { data: { 'GP05-F002': { cash: C(1_200_000), inflows: 0, outflows: C(200_000) }, 'GP05-F004': { cost: C(50_000), newCustomers: 10 } } }, { 'If-Match': String(view.version) });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.equal(saved.body.controles.find((c) => c.id === 'GP05-F002').valeur, 6);
    assert.equal(saved.body.controles.find((c) => c.id === 'GP05-F004').valeur, C(5_000));

    const after = (await call('GET', `${base}/modele`)).body;
    const wrong = await call('PUT', `${base}/modele`, { data: { 'GP05-F002': { cash: 'beaucoup' } } }, { 'If-Match': String(after.version) });
    assert.equal(wrong.status, 422);
    assert.equal(wrong.body.error.details.reason, 'invalidField');
    const foreign = await call('PUT', `${base}/modele`, { data: { 'GP08-F001': [] } }, { 'If-Match': String(after.version) });
    assert.equal(foreign.body.error.details.reason, 'invalidSection');
    const unknownField = await call('PUT', `${base}/modele`, { data: { 'GP05-F002': { cash: 1, surprise: 2 } } }, { 'If-Match': String(after.version) });
    assert.equal(unknownField.body.error.details.reason, 'invalidField');
    assert.equal((await call('PUT', `${base}/modele`, { data: {} }, { 'If-Match': String(view.version) })).status, 412, 'a stale version is refused');
  });
});

describe('2026-12-23 — the remaining checks of the models, with the workbook cases', () => {
  test('GP03-F003: test v1 then produce v2 — a test on an unknown version is blocked, on v1 it is fine (GP03-T003, GP03-T004)', () => {
    const versions = [{ version: 'v1', ip: 'Dépôt INAPI' }, { version: 'v2', ip: 'Dépôt INAPI' }];
    assert.equal(run('GP03-F003', versions, { 'GP03-F004': [{ testerId: 'T1', version: 'v1', result: 'ok' }] }).etat, 'ok');
    assert.equal(run('GP03-F003', versions, { 'GP03-F004': [{ testerId: 'T1', version: 'v3', result: 'ok' }] }).etat, 'bloque');
  });
  test('GP04-F004: cash 600 000, burn 100 000 → 6 months, 13 weeks covered, 36 months need 3 000 000 more (GP04-T004)', () => {
    const r = run('GP04-F004', { cash: C(600_000), burn: C(100_000) });
    assert.equal(r.valeur, 6);
    assert.match(r.note, /13 semaines : couvertes/);
    assert.match(r.note, /36 mois : 3000000 DA à financer/);
  });
  test('GP04-F005: 3 pilots with one not accepted → 66.67 %; an accepted release without criteria is blocked (GP04-T005)', () => {
    assert.equal(run('GP04-F005', [{ release: 'MVP 1', criteria: 'parcours complet', accepted: true, pilots: 3, pilotsAccepted: 2 }]).valeur, 66.67);
    assert.equal(run('GP04-F005', [{ release: 'MVP 1', accepted: true, pilots: 3, pilotsAccepted: 2 }]).etat, 'bloque');
    assert.equal(run('GP04-F005', [{ release: 'MVP 1', criteria: 'a', pilots: 1 }, { release: 'mvp 1', criteria: 'b', pilots: 1 }]).etat, 'a_verifier');
  });
  test('GP05-F001: two projects share 35 h for 50 h → 15 h to arbitrate; a loop of dependencies is blocked (GP05-T001)', () => {
    const r = run('GP05-F001', [{ project: 'A', hours: 30, capacity: 35 }, { project: 'B', hours: 20, dependsOn: 'A' }]);
    assert.equal(r.etat, 'a_verifier');
    assert.equal(r.valeur, 15);
    assert.equal(run('GP05-F001', [{ project: 'A', hours: 10, capacity: 35, dependsOn: 'B' }, { project: 'B', hours: 10, dependsOn: 'A' }]).etat, 'bloque');
  });
  test('GP07-F006: client B attached to client A’s file is blocked (GP07-T006)', () => {
    assert.equal(run('GP07-F006', [{ clientId: 'A', file: 'Bilan 2026', mandate: 'M1', visibility: 'privee' }, { clientId: 'B', file: 'bilan 2026', visibility: 'privee' }]).etat, 'bloque');
    assert.equal(run('GP07-F006', [{ clientId: 'A', file: 'Bilan 2026', mandate: 'M1', visibility: 'equipe' }]).etat, 'ok');
  });
  test('GP08-F008: a suspended project with an open order keeps it; the essential payments come first (GP08-T008)', () => {
    assert.equal(run('GP08-F008', { suspended: true, openOrders: 1 }).etat, 'a_verifier');
    assert.equal(run('GP08-F008', { cash: C(100_000), essentialDue: C(150_000) }).etat, 'bloque');
    const r = run('GP08-F008', { cash: C(200_000), essentialDue: C(150_000), otherDue: C(80_000) });
    assert.equal(r.etat, 'a_verifier');
    assert.equal(r.valeur, C(-30_000));
  });
  test('GP09-F007: a 2-day stop with the test not validated is blocked; the calendar window counts the days (GP09-T007)', () => {
    assert.equal(run('GP09-F007', { from: '2026-12-28', to: '2026-12-29', days: 2, testValidated: false }).etat, 'bloque');
    assert.equal(run('GP09-F007', { from: '2026-12-28', to: '2026-12-29', days: 2, testValidated: true }).valeur, 2);
    assert.equal(run('GP09-F007', { from: '2026-12-28', to: '2026-12-30', days: 2, testValidated: true }).etat, 'a_verifier');
  });
  test('GP10-F006: a dividend approved without bank proof is flagged; with it but without its convention and tax proof too (GP10-T006)', () => {
    assert.equal(run('GP10-F006', [{ nature: 'dividende', amount: C(1_000_000), approved: true, bankProof: false }]).etat, 'a_verifier');
    assert.match(run('GP10-F006', [{ nature: 'dividende', amount: C(1_000_000), approved: true, bankProof: true }]).note, /convention/);
    assert.equal(run('GP10-F006', [{ nature: 'dividende', amount: C(1_000_000), approved: true, bankProof: true, taxProof: true, convention: 'AG 2026' }]).etat, 'ok');
  });
});

describe('2026-12-23 — the model checks read what the application already holds', () => {
  test('GP05-F006: the payroll typed is compared with the bulletins of the month (GP05-T006)', () => {
    const r = { period: '2026-11', payroll: C(300_000), rd: C(200_000), support: C(50_000) };
    assert.equal(run('GP05-F006', r, { _ctx: { payroll: { period: '2026-11', status: 'validated', total: C(300_000) } } }).etat, 'ok');
    assert.equal(run('GP05-F006', r, { _ctx: { payroll: { period: '2026-11', status: 'validated', total: C(320_000) } } }).valeur, C(20_000));
    assert.equal(run('GP05-F006', r, { _ctx: { payroll: { period: '2026-11', status: null, total: null } } }).etat, 'a_verifier');
    assert.equal(run('GP05-F006', r, { _ctx: { payroll: { period: '2026-11', status: 'draft', total: C(300_000) } } }).etat, 'a_verifier');
  });
  test('GP07-F007: a confirmed regime with no obligation tied is flagged (GP07-T007)', () => {
    assert.equal(run('GP07-F007', { regime: 'IFU', confirmed: true }, { _ctx: { obligations: 0 } }).etat, 'a_verifier');
    assert.equal(run('GP07-F007', { regime: 'IFU', confirmed: true }, { _ctx: { obligations: 2 } }).valeur, 2);
  });
  test('GP08-F005: a share to an unknown lot or outside the official chart is flagged (GP08-T005)', () => {
    const rows = [{ source: C(100_000), lot: 'Atelier', account: '615', share: 60 }, { lot: 'Bureau', account: '626', share: 40 }];
    assert.equal(run('GP08-F005', rows, { _ctx: { lots: ['atelier', 'bureau'] } }).etat, 'ok');
    assert.equal(run('GP08-F005', rows, { _ctx: { lots: ['atelier'] } }).etat, 'a_verifier');
    assert.equal(run('GP08-F005', [{ source: C(100_000), lot: 'Atelier', account: '999', share: 60 }], { _ctx: { lots: ['atelier'] } }).etat, 'a_verifier');
  });
  test('GP10-F003 and F005: a flow said received or a piece said verified needs its record on the project (GP10-T003, GP10-T005)', () => {
    assert.equal(run('GP10-F003', [{ id: 'F1', nature: 'apport', amount: 10_000, rate: 150, received: true }], { _ctx: { fundings: { count: 0, total: 0, currency: 'DZD' } } }).etat, 'a_verifier');
    assert.equal(run('GP10-F003', [{ id: 'F1', nature: 'apport', amount: 10_000, rate: 150, received: true }], { _ctx: { fundings: { count: 1, total: 1_500_000, currency: 'DZD' } } }).etat, 'ok');
    assert.equal(run('GP10-F005', [{ piece: 'Statuts', critical: true, verified: true }], { _ctx: { pieces: [] } }).etat, 'a_verifier');
    assert.equal(run('GP10-F005', [{ piece: 'Statuts', critical: true, verified: true }], { _ctx: { pieces: ['statuts'] } }).etat, 'ok');
  });
});
