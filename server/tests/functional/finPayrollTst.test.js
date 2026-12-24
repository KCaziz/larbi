import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { declarations } from '../../src/services/finPayrollEngine.js';
import { startingVariables } from '../../src/services/finPayrollRun.service.js';
import { payrollDeadlines } from '../../src/services/finHrFile.service.js';

// TST-00154, 00155, 00157, 00158 (2026-12-24): the payroll cases of the client's recipe, each on its own.
// Amounts in centimes.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const DA = (n) => n * 100;

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  const hr = await t.adult();
  const invited = await call('POST', '/membres', { email: hr.email, role: 'hr_manager' });
  await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: hr });
  const employee = (await call('POST', '/personnel', { fullName: 'Nadia B.', position: 'Comptable', contract: 'cdi', startedAt: '2020-01-01T00:00:00.000Z' })).body.salarie;
  assert.equal((await call('PUT', `/paie/salaries/${employee.id}`, { baseSalary: DA(60000) })).status, 200);
  return { owner, hr, call, employee };
}

describe('TST-00154 — the monthly variables, on their own', () => {
  test('a person who enters in the month is prorated on the days present; unpaid leave and overtime come from the approved records', () => {
    const employee = { startedAt: '2026-10-16T00:00:00Z', baseSalary: DA(62000) };
    const absences = [{ kind: 'sans_solde', status: 'approved', startsAt: '2026-10-20T00:00:00Z', days: 2 }, { kind: 'sans_solde', status: 'pending', startsAt: '2026-10-22T00:00:00Z', days: 5 }];
    const sheets = [
      { status: 'approved', workedOn: '2026-10-21T00:00:00Z', overtimeHours: 10, nightHours: 0, holidayHours: 0 },
      { status: 'pending', workedOn: '2026-10-22T00:00:00Z', overtimeHours: 40, nightHours: 0, holidayHours: 0 },
    ];
    const v = startingVariables(employee, absences, '2026-10', sheets, {});
    assert.equal(v.baseSalary, DA(32000), '16 days of 31: 62 000 × 16 / 31');
    assert.equal(v.absenceDeduction, Math.round((DA(62000) / 30) * 2), 'only the approved leave, at base / 30 per day');
    assert.equal(v.overtimeHours, 10, 'a pending sheet counts for nothing');
    assert.equal(v.overtime, Math.round((DA(62000) / 173.33) * 1.5 * 10));
  });

  test('a night hour without a rate invents nothing: the slip asks for the rate', () => {
    const v = startingVariables({ startedAt: '2020-01-01T00:00:00Z', baseSalary: DA(60000) }, [], '2026-10', [{ status: 'approved', workedOn: '2026-10-05T00:00:00Z', overtimeHours: 0, nightHours: 8, holidayHours: 0 }], {});
    assert.deepEqual(v.missingRates, ['nightPremiumMissing']);
    assert.equal(v.bonuses, 0);
  });

  test('an authorised person changes the variables of a draft slip; the figures follow; nobody else can; the entry is in the journal', async () => {
    const { owner, call } = await setUp();
    const run = (await call('POST', '/paie/lots', { period: '2026-10' })).body.lot;
    const slip = (await call('GET', `/paie/lots/${run.id}`)).body.lot.slips[0];
    const done = await call('PUT', `/paie/lots/${run.id}/bulletins/${slip.id}`, { bonuses: DA(5000), note: 'prime du mois' });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    const after = (await call('GET', `/paie/lots/${run.id}`)).body.lot.slips[0];
    assert.equal(after.bonuses, DA(5000));
    assert.equal(after.gross, slip.gross + DA(5000));
    assert.equal(after.note, 'prime du mois');
    const stranger = await t.adult();
    assert.equal((await call('PUT', `/paie/lots/${run.id}/bulletins/${slip.id}`, { bonuses: DA(1) }, stranger)).status, 404, 'outside the organisation, the run does not even exist');
    assert.equal((await call('GET', `/paie/lots/${run.id}`)).body.lot.slips[0].bonuses, DA(5000), 'nothing changed');
    assert.ok(owner);
    const entry = await t.prisma.finOrganizationJournal.findFirst({ where: { action: 'payroll.slipUpdated' } });
    assert.ok(entry, 'the change is recorded');
  });

  test('once the run is validated, its bulletins no longer change', async () => {
    const { hr, call } = await setUp();
    const run = (await call('POST', '/paie/lots', { period: '2026-10' })).body.lot;
    const slip = (await call('GET', `/paie/lots/${run.id}`)).body.lot.slips[0];
    assert.equal((await call('POST', `/paie/lots/${run.id}/controler`, {}, hr)).status, 200);
    assert.equal((await call('POST', `/paie/lots/${run.id}/valider`, {}, hr)).status, 200);
    const late = await call('PUT', `/paie/lots/${run.id}/bulletins/${slip.id}`, { bonuses: DA(1) });
    assert.equal(late.status, 409);
    assert.equal(late.body.error.details.reason, 'runLocked');
  });
});

describe('TST-00155 — the simulated payslip and its verified snapshot', () => {
  test('a simulation computes the slip without saving anything', async () => {
    const { call } = await setUp();
    const before = await t.prisma.finPayrollRun.count();
    const sim = await call('POST', '/paie/simulation', { baseSalary: DA(60000) });
    assert.equal(sim.status, 200, JSON.stringify(sim.body));
    assert.equal(sim.body.simulation.employeeContrib, DA(5400), '9 % of 60 000');
    assert.equal(sim.body.simulation.employerContrib, DA(15000), '25 % employer');
    assert.equal(sim.body.simulation.provisoire, true, 'default rules: said provisional');
    assert.equal(await t.prisma.finPayrollRun.count(), before, 'nothing written');
  });

  test('the snapshot is the seal of the validated bulletin: a copy with changed figures no longer matches', async () => {
    const { hr, call } = await setUp();
    const run = (await call('POST', '/paie/lots', { period: '2026-10' })).body.lot;
    assert.equal((await call('GET', `/paie/lots/${run.id}`)).body.lot.slips[0].sceau, null, 'no seal on a draft');
    await call('POST', `/paie/lots/${run.id}/controler`, {}, hr);
    await call('POST', `/paie/lots/${run.id}/valider`, {}, hr);
    const seal = (await call('GET', `/paie/lots/${run.id}`)).body.lot.slips[0].sceau;
    assert.match(seal, /^[0-9a-f]{64}$/);
    const ok = await call('POST', '/paie/verifier', { seal });
    assert.equal(ok.body.valide, true);
    assert.equal(ok.body.periode, '2026-10');
    const wrong = await call('POST', '/paie/verifier', { seal: `${seal.slice(0, 63)}${seal.endsWith('0') ? '1' : '0'}` });
    assert.equal(wrong.body.valide, false);
  });
});

describe('TST-00157 — the payslips the employer makes available', () => {
  test('the person sees their payslip only once the run is validated, and only theirs', async () => {
    const { hr, call, employee } = await setUp();
    const worker = await t.adult();
    assert.equal((await call('PUT', `/paie/salaries/${employee.id}/acces`, { email: worker.email })).status, 200);
    const run = (await call('POST', '/paie/lots', { period: '2026-10' })).body.lot;
    const mine = () => t.request('GET', '/fin/mes-bulletins', { user: worker });
    assert.deepEqual((await mine()).body.bulletins, [], 'a draft is not made available');
    await call('POST', `/paie/lots/${run.id}/controler`, {}, hr);
    assert.deepEqual((await mine()).body.bulletins, [], 'neither a controlled run');
    await call('POST', `/paie/lots/${run.id}/valider`, {}, hr);
    const list = (await mine()).body.bulletins;
    assert.equal(list.length, 1);
    assert.equal(list[0].periode, '2026-10');
    assert.equal(list[0].gross, DA(60000));
    const other = await t.adult();
    assert.deepEqual((await t.request('GET', '/fin/mes-bulletins', { user: other })).body.bulletins, [], 'another account sees nothing');
  });

  test('withdrawing the access closes it at once and the journal says who gave and who withdrew it', async () => {
    const { hr, call, employee } = await setUp();
    const worker = await t.adult();
    await call('PUT', `/paie/salaries/${employee.id}/acces`, { email: worker.email });
    const run = (await call('POST', '/paie/lots', { period: '2026-10' })).body.lot;
    await call('POST', `/paie/lots/${run.id}/controler`, {}, hr);
    await call('POST', `/paie/lots/${run.id}/valider`, {}, hr);
    assert.equal((await t.request('GET', '/fin/mes-bulletins', { user: worker })).body.bulletins.length, 1);
    await call('PUT', `/paie/salaries/${employee.id}/acces`, { email: null });
    assert.deepEqual((await t.request('GET', '/fin/mes-bulletins', { user: worker })).body.bulletins, []);
    const actions = (await t.prisma.finOrganizationJournal.findMany({ where: { action: { in: ['payroll.accessGranted', 'payroll.accessRevoked'] } }, orderBy: { createdAt: 'asc' } })).map((j) => j.action);
    assert.deepEqual(actions, ['payroll.accessGranted', 'payroll.accessRevoked']);
  });
});

describe('TST-00158 — the employer’s social declarations (CNAS)', () => {
  const calendar = { irgDay: 20, socialDays: 30, quarterlyBelow: 10 };
  const slip = { contributionBase: DA(60000), employeeContrib: DA(5400), employerContrib: DA(15000), socialWorks: DA(300), irg: DA(1000), irgIrregular: 0 };

  test('the base, the contributions and the withholding add up from the bulletins', () => {
    const d = declarations('2026-10', [slip, slip], 12, { calendar });
    assert.equal(d.assiette, DA(120000));
    assert.equal(d.cotisations, 2 * (DA(5400) + DA(15000) + DA(300)), 'employee + employer + the fund of 0.5 %');
    assert.equal(d.irgRetenu, DA(2000));
  });

  test('the monthly declaration falls 30 days after the month; below 10 employees it is quarterly', () => {
    assert.equal(declarations('2026-10', [slip], 12, { calendar }).echeanceCotisations, '2026-11-30');
    const small = declarations('2026-10', [slip], 3, { calendar });
    assert.equal(small.trimestriel, true);
    assert.equal(small.echeanceCotisations, '2027-01-30');
  });

  test('the calendar lists the declaration, the same dates as the run', () => {
    const now = new Date('2026-12-21T00:00:00Z');
    const big = payrollDeadlines(12, now, 'reel').filter((d) => d.code === 'DAC');
    assert.deepEqual(big.slice(0, 2), [{ code: 'DAC', periode: '2026-11', echeance: '2026-12-30' }, { code: 'DAC', periode: '2026-12', echeance: '2027-01-30' }]);
    assert.deepEqual(payrollDeadlines(3, now, 'reel').filter((d) => d.code === 'DAC'), [{ code: 'DAC', periode: '2026-T4', echeance: '2027-01-30' }]);
    assert.ok(payrollDeadlines(3, now, 'reel').some((d) => d.code === 'DAS' && d.echeance === '2027-01-30'), 'the annual statement on 30 January');
  });

  test('the run shows the declarations next to its totals', async () => {
    const { call } = await setUp();
    const run = (await call('POST', '/paie/lots', { period: '2026-10' })).body.lot;
    const view = (await call('GET', `/paie/lots/${run.id}`)).body.lot;
    assert.equal(view.declarations.assiette, view.slips[0].contributionBase);
    assert.equal(view.declarations.cotisations, view.totaux.employeeContrib + view.totaux.employerContrib + view.totaux.socialWorks);
    assert.equal(view.declarations.trimestriel, true, 'one employee: quarterly');
    assert.equal(view.declarations.echeanceCotisations, '2027-01-30');
  });
});
