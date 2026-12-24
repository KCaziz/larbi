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

describe('SRV-0011 / SRV-0035 — payroll leaves the platform under its own policy, watermarked and traced', () => {
  test('reading payroll is not exporting it; the annual statement and a printed bulletin carry who, when and the journal trace', async () => {
    const { hr, call } = await setUp();
    const finance = await t.adult();
    const invited = await call('POST', '/membres', { email: finance.email, role: 'finance_manager' });
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: finance });
    const run = (await call('POST', '/paie/lots', { period: '2026-10' })).body.lot;
    const slip = (await call('GET', `/paie/lots/${run.id}`)).body.lot.slips[0];
    assert.equal((await call('POST', `/paie/lots/${run.id}/controler`, {}, hr)).status, 200);
    assert.equal((await call('POST', `/paie/lots/${run.id}/valider`, {}, hr)).status, 200);
    // The finance manager reads the payroll, but neither exports nor prints it.
    assert.equal((await call('GET', `/paie/lots/${run.id}`, undefined, finance)).status, 200);
    assert.equal((await call('GET', '/paie/declaration-annuelle?year=2026', undefined, finance)).status, 403);
    assert.equal((await call('POST', `/paie/lots/${run.id}/bulletins/${slip.id}/impression`, {}, finance)).status, 403);
    // The HR manager does, and each export is a journal line its watermark points to.
    const csv = await call('GET', '/paie/declaration-annuelle?year=2026', undefined, hr);
    assert.equal(csv.status, 200);
    const mark = csv.text.trim().split('\r\n').at(-1);
    assert.match(mark, /^# CONFIDENTIEL PAIE · Atelier · exporté par .+ le \d{4}-\d{2}-\d{2}T.+ · trace [0-9a-f-]{36}$/);
    const exported = await t.prisma.finOrganizationJournal.findFirst({ where: { action: 'payroll.exported' } });
    assert.ok(mark.endsWith(exported.id));
    assert.equal(exported.actorId, hr.id);
    const printed = await call('POST', `/paie/lots/${run.id}/bulletins/${slip.id}/impression`, {}, hr);
    assert.equal(printed.status, 200);
    const line = await t.prisma.finOrganizationJournal.findFirst({ where: { action: 'payroll.printed' } });
    assert.equal(printed.body.impression.trace, line.id);
    assert.equal(line.objectId, slip.id);
    assert.equal((await call('POST', `/paie/lots/${run.id}/bulletins/00000000-0000-4000-8000-000000000000/impression`, {}, hr)).status, 404);
  });
});

describe('SRV-0039 — what the law keeps, and the right to rectify a bulletin', () => {
  test('the employee asks to rectify a bulletin; payroll treats it with the corrective version or refuses it with a reason', async () => {
    const { hr, call, employee } = await setUp();
    const worker = await t.adult();
    await call('PUT', `/paie/salaries/${employee.id}/acces`, { email: worker.email });
    const run = (await call('POST', '/paie/lots', { period: '2026-10' })).body.lot;
    const slip = (await call('GET', `/paie/lots/${run.id}`)).body.lot.slips[0];
    const ask = (s = slip.id) => t.request('POST', `/fin/mes-bulletins/${s}/rectification`, { user: worker, json: { motif: 'Mes heures supplémentaires manquent' } });
    assert.equal((await ask()).status, 404, 'a draft bulletin is not the person’s yet');
    await call('POST', `/paie/lots/${run.id}/controler`, {}, hr);
    await call('POST', `/paie/lots/${run.id}/valider`, {}, hr);
    const other = await t.adult();
    assert.equal((await t.request('POST', `/fin/mes-bulletins/${slip.id}/rectification`, { user: other, json: { motif: 'Pas mon bulletin' } })).status, 404);
    const asked = await ask();
    assert.equal(asked.status, 201, JSON.stringify(asked.body));
    assert.equal((await ask()).status, 409, 'one open request per bulletin');
    const id = asked.body.demande.id;
    const open = (await call('GET', '/paie/rectifications?status=open', undefined, hr)).body.demandes;
    assert.deepEqual(open.map((d) => [d.id, d.salarie, d.periode]), [[id, 'Nadia B.', '2026-10']]);
    // Treated only once the corrective bulletin exists.
    const early = await call('POST', `/paie/rectifications/${id}/traiter`, {}, hr);
    assert.equal(early.status, 409);
    assert.equal(early.body.error.details.reason, 'correctionMissing');
    assert.equal((await call('POST', `/paie/lots/${run.id}/bulletins/${slip.id}/rectificatif`, { overtime: DA(3000), reason: 'Heures oubliées' }, hr)).status, 201);
    const treated = await call('POST', `/paie/rectifications/${id}/traiter`, { reponse: 'Bulletin rectificatif émis' }, hr);
    assert.equal(treated.status, 200, JSON.stringify(treated.body));
    assert.equal(treated.body.demande.statut, 'treated');
    assert.equal(treated.body.demande.versionRectificative, 1);
    assert.equal((await call('POST', `/paie/rectifications/${id}/refuser`, { reponse: 'non' }, hr)).status, 409, 'an answered request no longer changes');
    // A refusal says why.
    const again = (await ask()).body.demande.id;
    assert.equal((await call('POST', `/paie/rectifications/${again}/refuser`, {}, hr)).status, 422);
    assert.equal((await call('POST', `/paie/rectifications/${again}/refuser`, { reponse: 'Les heures du 12 ne sont pas validées' }, hr)).status, 200);
    const mine = (await t.request('GET', '/fin/mes-bulletins/rectifications', { user: worker })).body.demandes;
    assert.deepEqual(mine.map((d) => d.statut).sort(), ['refused', 'treated']);
    const actions = (await t.prisma.finOrganizationJournal.findMany({ where: { action: { startsWith: 'payroll.rectify' } } })).map((j) => j.action).sort();
    assert.deepEqual(actions, ['payroll.rectifyAsked', 'payroll.rectifyAsked', 'payroll.rectifyRefused', 'payroll.rectifyTreated']);
  });

  test('validated payslips are kept ten years: deleting the owner’s account closes the organisation and keeps them', async () => {
    const { owner, hr, call } = await setUp();
    const run = (await call('POST', '/paie/lots', { period: '2026-10' })).body.lot;
    await call('POST', `/paie/lots/${run.id}/controler`, {}, hr);
    await call('POST', `/paie/lots/${run.id}/valider`, {}, hr);
    const kept = (await call('GET', '/conservation-legale')).body.conservationLegale;
    assert.equal(kept.bulletins.nombre, 1);
    assert.equal(kept.bulletins.annees, 10);
    assert.equal(new Date(kept.bulletins.jusqu).toISOString().slice(0, 10), '2036-11-01');
    const business = await t.prisma.finPayrollRun.findUnique({ where: { id: run.id }, select: { businessId: true } });
    const { deleteAccount } = await import('../../src/services/finTrust.service.js');
    await deleteAccount(t.prisma, owner.id);
    assert.equal(await t.prisma.user.count({ where: { id: owner.id } }), 0, 'the person is erased');
    const org = await t.prisma.finBusiness.findUnique({ where: { id: business.businessId } });
    assert.ok(org, 'the organisation is kept');
    assert.ok(org.deletedAt, 'and closed');
    assert.notEqual(org.userId, owner.id);
    assert.equal(await t.prisma.finPayrollSlip.count({ where: { runId: run.id } }), 1, 'its payslips are kept');
    assert.equal(await t.prisma.finOrganizationJournal.count({ where: { action: 'organisation.keptByLaw', businessId: org.id } }), 1);
  });
});
