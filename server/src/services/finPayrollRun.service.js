import { createHash } from 'node:crypto';
import { Prisma } from '../generated/prisma/index.js';
import { HttpError } from '../utils/httpError.js';
import { computed } from './finance/contract.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { declarations, employerRules, payslip, sumSlips } from './finPayrollEngine.js';
import { OVERTIME } from '../constants/finEmployerRules.js';
import { neutralise } from '../utils/csvSafe.js';
import { openSocialNumber, sealSocialNumber } from './finHrFile.service.js';

/**
 * P13-05, lot G, second part — payroll (ECR-0265 to 0271), on default rules
 * until the administration confirms them. A run is prepared, validated by
 * ANOTHER person (double control, also checked by the database), then closed.
 * While a rule is provisional, every figure carries the warning and every
 * bulletin is a draft (« brouillon, valeurs provisoires »).
 */

const DAY = 86400000;
const PROVISIONAL = 'Valeurs réglementaires provisoires : à confirmer avant tout usage réel.';
const VARIABLES = ['baseSalary', 'overtime', 'bonuses', 'irregularBonuses', 'nonContributable', 'absenceDeduction', 'netDeductions'];

const monthBounds = (period) => {
  const [year, month] = period.split('-').map(Number);
  return { start: new Date(Date.UTC(year, month - 1, 1)), end: new Date(Date.UTC(year, month, 1)), days: new Date(Date.UTC(year, month, 0)).getUTCDate() };
};

/**
 * The month's starting variables for one employee: the base salary, prorated
 * on the calendar days of presence when the person entered or left during the
 * month, the unpaid leave approved in the month (base / 30 per day), and the
 * overtime hours approved in the timesheets (hourly rate + 50 %). Default rules.
 * complement 3: the night hours and the hours worked on a public holiday add their premium (the collective
 * agreement's rate, from the employer file) to the bonuses; with hours but no rate, nothing is invented: the
 * bulletin carries the hours and an anomaly asks for the rate.
 */
export function startingVariables(employee, absences, period, timesheets = [], premiums = {}) {
  const { start, end, days } = monthBounds(period);
  const from = new Date(employee.startedAt) > start ? new Date(employee.startedAt) : start;
  const until = employee.endedAt && new Date(employee.endedAt) < end ? new Date(new Date(employee.endedAt).getTime() + DAY) : end;
  const present = Math.max(0, Math.round((until - from) / DAY));
  const base = employee.baseSalary ?? 0;
  const baseSalary = present >= days ? base : Math.round((base * present) / days);
  const unpaid = absences.filter((a) => a.kind === 'sans_solde' && a.status === 'approved' && new Date(a.startsAt) >= start && new Date(a.startsAt) < end).reduce((sum, a) => sum + a.days, 0);
  const overtimeHours = timesheets.filter((s) => s.status === 'approved' && new Date(s.workedOn) >= start && new Date(s.workedOn) < end).reduce((sum, s) => sum + s.overtimeHours, 0);
  const overtime = Math.round((base / OVERTIME.monthlyHours) * (1 + OVERTIME.premium) * overtimeHours);
  const month = timesheets.filter((s) => s.status === 'approved' && new Date(s.workedOn) >= start && new Date(s.workedOn) < end);
  const nightHours = month.reduce((sum, s) => sum + (s.nightHours ?? 0), 0);
  const holidayHours = month.reduce((sum, s) => sum + (s.holidayHours ?? 0), 0);
  const hourly = base / OVERTIME.monthlyHours;
  const premiumOf = (hours, rate) => (hours > 0 && rate !== null && rate !== undefined ? Math.round(hourly * (rate / 100) * hours) : 0);
  const missingRates = [...(nightHours > 0 && premiums.night == null ? ['nightPremiumMissing'] : []), ...(holidayHours > 0 && premiums.holiday == null ? ['holidayPremiumMissing'] : [])];
  return { baseSalary, overtime, overtimeHours, nightHours, holidayHours, missingRates, bonuses: premiumOf(nightHours, premiums.night) + premiumOf(holidayHours, premiums.holiday), irregularBonuses: 0, nonContributable: 0, absenceDeduction: Math.min(baseSalary, Math.round((base * unpaid) / 30)), netDeductions: 0 };
}

const slipData = (variables, rules, partTime) => {
  const { missingRates = [], nightHours, holidayHours, ...rest } = variables;
  const result = payslip({ ...rest, partTime }, rules);
  const { anomalies, ...figures } = result;
  return {
    ...figures,
    anomalies: [...anomalies, ...missingRates],
    ...(variables.overtimeHours !== undefined ? { overtimeHours: variables.overtimeHours } : {}),
    ...(nightHours !== undefined ? { nightHours, holidayHours } : {}),
  };
};

const rulesSnapshot = (rules) => ({
  snmg: rules.snmg,
  employeeRate: rules.employeeRate,
  employerRate: rules.employerRate,
  socialWorksRate: rules.socialWorksRate,
  irg: rules.irg,
  calendar: rules.calendar,
  provisoires: rules.provisoires.filter((key) => key.startsWith('PAIE-')),
});

// complement 3, 01 part 06 step 03 « Comparer mois précédent, effectif, brut, net, cotisations, IRG ».
function comparison(run, previous) {
  if (!previous) return null;
  const now = sumSlips(run.slips);
  const before = sumSlips(previous.slips);
  const line = (key) => ({ actuel: now[key], precedent: before[key], ecart: now[key] - before[key], ecartPct: before[key] ? Math.round(((now[key] - before[key]) / before[key]) * 10000) / 100 : null });
  return {
    periodePrecedente: previous.period,
    effectif: { actuel: run.slips.length, precedent: previous.slips.length, ecart: run.slips.length - previous.slips.length },
    brut: line('gross'),
    net: line('net'),
    cotisations: line('employeeContrib'),
    cotisationsEmployeur: line('employerContrib'),
    irg: line('irg'),
  };
}

// complement 3 « bulletins en PDF signé »: once the run is validated, each bulletin carries a seal — the SHA-256 of
// its figures, its period, its organisation and the people who controlled and validated it. The printed bulletin
// shows it: a copy whose figures were changed no longer matches. It is an integrity seal, not a qualified electronic
// signature (that needs an accredited provider).
const SEALED = ['validated', 'closed'];
const SEAL_FIELDS = ['employeeId', 'baseSalary', 'overtime', 'overtimeHours', 'nightHours', 'holidayHours', 'bonuses', 'irregularBonuses', 'nonContributable', 'absenceDeduction', 'netDeductions', 'gross', 'contributionBase', 'employeeContrib', 'taxable', 'irg', 'irgIrregular', 'net', 'employerContrib', 'socialWorks', 'employerCost'];
export function slipSeal(run, slip) {
  if (!SEALED.includes(run.status)) return null;
  const payload = JSON.stringify({ run: run.id, business: run.businessId, period: run.period, controlledBy: run.controlledById ?? null, validatedBy: run.validatedById, validatedAt: run.validatedAt, slip: slip.id, figures: SEAL_FIELDS.map((k) => slip[k] ?? null) });
  return createHash('sha256').update(payload).digest('hex');
}

/**
 * MES-0554: the totals frozen when the run was validated, checked again against its bulletins. A gap means a bulletin
 * changed after the approval. A run validated before the freeze existed has no frozen totals: not checked, never « ok ».
 */
export function reconcileRun(frozen, totals) {
  if (!frozen) return { etat: 'nonFige', ecarts: [] };
  const ecarts = Object.keys(totals).filter((k) => (frozen[k] ?? 0) !== totals[k]).map((k) => ({ champ: k, fige: frozen[k] ?? 0, bulletins: totals[k], ecart: totals[k] - (frozen[k] ?? 0) }));
  return { etat: ecarts.length ? 'ecart' : 'reconcilie', ecarts };
}

function runView(run, ctx, previous = null) {
  const totals = sumSlips(run.slips);
  const currency = ctx.business.currency;
  const warnings = run.provisional ? [PROVISIONAL] : [];
  const inputs = { periode: run.period, bulletins: run.slips.length };
  const headcount = run.slips.length;
  return {
    ...run,
    slips: run.slips.map((s) => ({ ...s, nom: s.employee?.fullName, matricule: s.employee?.employeeNumber ?? null, poste: s.employee?.position, employee: undefined, sceau: slipSeal(run, s) })),
    totaux: totals,
    reconciliation: SEALED.includes(run.status) ? reconcileRun(run.frozenTotals, totals) : null,
    // MES-0551 (24/12): the totals of the validated bulletins stay as they were; the corrections are shown apart, by
    // version, with the totals once they are applied.
    regularisations: correctionsOf(run),
    masse: computed('E043', run.slips.length ? totals.employerCost : null, { inputs, currency, warnings }),
    declarations: declarations(run.period, run.slips, headcount, run.rules),
    // complement 3: the control by another person than the preparer, then the approval (never by the preparer).
    peutControler: run.status === 'draft' && run.preparedById !== ctx.member.userId && run.slips.length > 0,
    peutValider: run.status === 'controlled' && run.preparedById !== ctx.member.userId,
    comparaison: comparison(run, previous),
    anomalies: run.slips.reduce((n, s) => n + (s.anomalies?.length ?? 0), 0),
  };
}

const runInclude = { slips: { include: { employee: { select: { fullName: true, employeeNumber: true, position: true } }, corrections: { orderBy: { version: 'asc' } } }, orderBy: { createdAt: 'asc' } } };

/** The payroll screen: the rules in force, the runs, the payroll mass of the last 12 months (ECR-0271). */
export async function payrollOverview(prisma, ctx) {
  const rules = await employerRules();
  const runs = await prisma.finPayrollRun.findMany({ where: { businessId: ctx.business.id }, orderBy: { period: 'desc' }, take: 24, include: runInclude });
  const views = runs.map((r, i) => runView(r, ctx, runs.slice(i + 1).find((p) => p.status !== 'draft') ?? null));
  const kept = views.filter((r) => r.status !== 'draft').slice(0, 12);
  const currency = ctx.business.currency;
  const total = kept.reduce((sum, r) => sum + r.totaux.employerCost, 0);
  const staff = await prisma.finBusinessEmployee.findMany({
    where: { businessId: ctx.business.id },
    orderBy: [{ endedAt: 'asc' }, { fullName: 'asc' }],
    select: { id: true, fullName: true, position: true, employeeNumber: true, socialNumber: true, userId: true, baseSalary: true, partTime: true, startedAt: true, endedAt: true, version: true },
  });
  return {
    salaries: staff.map(({ userId, ...e }) => ({ ...e, socialNumber: openSocialNumber(e), acces: Boolean(userId) })),
    regles: { ...rulesSnapshot(rules), provisoire: rules.paieProvisoire },
    lots: views,
    masse12mois: computed('E043', kept.length ? total : null, { inputs: { mois: kept.length }, currency, warnings: rules.paieProvisoire ? [PROVISIONAL] : [] }),
    parMois: kept.map((r) => ({ periode: r.period, brut: r.totaux.gross, cout: r.totaux.employerCost, salaries: r.slips.length })).reverse(),
  };
}

/** A bulletin simulated, never saved (ECR-0267). */
export async function simulatePayslip(ctx, body) {
  const rules = await employerRules();
  const slip = payslip(body, rules);
  const currency = ctx.business.currency;
  const warnings = rules.paieProvisoire ? [PROVISIONAL] : [];
  const inputs = Object.fromEntries(VARIABLES.map((k) => [k, body[k] ?? 0]));
  return { ...slip, netEstime: computed('E041', slip.net, { inputs, currency, warnings }), coutEmployeur: computed('E042', slip.employerCost, { inputs, currency, warnings }), provisoire: rules.paieProvisoire };
}

async function findRun(prisma, ctx, id) {
  const run = await prisma.finPayrollRun.findFirst({ where: { id, businessId: ctx.business.id }, include: runInclude });
  if (!run) throw new HttpError(404, 'Payroll run not found', { reason: 'runNotFound' });
  return run;
}

export async function getRun(prisma, ctx, id) {
  const run = await findRun(prisma, ctx, id);
  const previous = await prisma.finPayrollRun.findFirst({ where: { businessId: ctx.business.id, period: { lt: run.period }, status: { not: 'draft' } }, orderBy: { period: 'desc' }, include: runInclude });
  // R60-6 (SRV-0035): every opening of a month's bulletins is kept in the journal (who read whose pay, when).
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'payroll.read', objectType: 'payrollRun', objectId: id, details: { period: run.period } });
  return runView(run, ctx, previous);
}

/** Prepares the run of a month: one bulletin per person under contract that month. */
export async function createRun(prisma, ctx, { period }) {
  const { start, end } = monthBounds(period);
  const exists = await prisma.finPayrollRun.findFirst({ where: { businessId: ctx.business.id, period } });
  if (exists) throw new HttpError(409, 'This month already has a run', { reason: 'runExists' });
  const employees = await prisma.finBusinessEmployee.findMany({ where: { businessId: ctx.business.id, startedAt: { lt: end }, OR: [{ endedAt: null }, { endedAt: { gte: start } }] }, include: { absences: true, timesheets: true }, orderBy: { fullName: 'asc' } });
  if (employees.length === 0) throw new HttpError(422, 'Nobody under contract this month', { reason: 'noEmployee' });
  const rules = await employerRules(start);
  const file = (await prisma.finBusiness.findUnique({ where: { id: ctx.business.id }, select: { employerFile: true } }))?.employerFile ?? {};
  const premiums = { night: file.nightPremium ?? null, holiday: file.holidayPremium ?? null };
  return prisma.$transaction(async (tx) => {
    const run = await tx.finPayrollRun.create({ data: { businessId: ctx.business.id, period, status: 'draft', provisional: rules.paieProvisoire, rules: rulesSnapshot(rules), preparedById: ctx.member.userId } });
    for (const e of employees) {
      await tx.finPayrollSlip.create({ data: { runId: run.id, employeeId: e.id, ...slipData(startingVariables(e, e.absences, period, e.timesheets, premiums), rules, e.partTime) } });
    }
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'payroll.prepared', objectType: 'payrollRun', objectId: run.id, details: { period, slips: employees.length } });
    return run;
  });
}

const CORRECTED = ['gross', 'employeeContrib', 'irg', 'irgIrregular', 'net', 'netDeductions', 'employerContrib', 'socialWorks', 'employerCost'];

function correctionsOf(run) {
  const rows = run.slips.flatMap((s) => (s.corrections ?? []).map((c) => ({ id: c.id, bulletin: s.id, nom: s.employee?.fullName, version: c.version, motif: c.reason, ecarts: c.deltas, le: c.createdAt })));
  if (rows.length === 0) return { lignes: [], ecarts: null, totauxApres: null };
  const ecarts = Object.fromEntries(CORRECTED.map((k) => [k, rows.reduce((sum, r) => sum + (r.ecarts?.[k] ?? 0), 0)]));
  const totals = sumSlips(run.slips);
  return { lignes: rows, ecarts, totauxApres: Object.fromEntries(CORRECTED.map((k) => [k, (totals[k] ?? 0) + ecarts[k]])) };
}

/**
 * MES-0551 (24/12) — the correction of a validated or closed bulletin (« bulletin rectificatif »). The bulletin itself is
 * never rewritten (its seal stays true); the correction carries the new variables, the figures recomputed with the
 * run's own rules, and the differences with the version before (the bulletin, or the last correction). A reason is
 * required; each correction is a new version, kept for good, and journaled.
 */
export async function correctSlip(prisma, ctx, runId, slipId, { reason, ...body }) {
  const run = await findRun(prisma, ctx, runId);
  if (!SEALED.includes(run.status)) throw new HttpError(409, 'A draft bulletin is changed, not corrected', { reason: 'runNotValidated' });
  const slip = run.slips.find((s) => s.id === slipId);
  if (!slip) throw new HttpError(404, 'Bulletin not found', { reason: 'slipNotFound' });
  const last = slip.corrections?.at(-1) ?? null;
  const before = last ? { ...last.variables, ...last.figures } : slip;
  const employee = await prisma.finBusinessEmployee.findUnique({ where: { id: slip.employeeId } });
  const variables = Object.fromEntries(VARIABLES.map((k) => [k, body[k] ?? before[k] ?? 0]));
  const { anomalies, ...figures } = slipData(variables, run.rules, employee.partTime);
  const deltas = Object.fromEntries(CORRECTED.map((k) => [k, Math.round(((figures[k] ?? 0) - (before[k] ?? 0)) * 100) / 100]));
  if (CORRECTED.every((k) => deltas[k] === 0)) throw new HttpError(422, 'The correction changes nothing', { reason: 'nothingCorrected' });
  return prisma.$transaction(async (tx) => {
    const version = (last?.version ?? 0) + 1;
    const row = await tx.finPayrollCorrection.create({ data: { slipId, version, reason, variables, figures: { ...figures, anomalies }, deltas, createdById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'payroll.slipCorrected', objectType: 'payrollRun', objectId: runId, details: { slip: slipId, version, reason, deltas } });
    return { id: row.id, version, motif: reason, ecarts: deltas, chiffres: figures };
  });
}

/** The month's variables of one bulletin, while the run is a draft (ECR-0266). */
export async function updateSlip(prisma, ctx, runId, slipId, body) {
  const run = await findRun(prisma, ctx, runId);
  if (run.status !== 'draft') throw new HttpError(409, 'Only a draft run changes', { reason: 'runLocked' });
  const slip = run.slips.find((s) => s.id === slipId);
  if (!slip) throw new HttpError(404, 'Bulletin not found', { reason: 'slipNotFound' });
  const employee = await prisma.finBusinessEmployee.findUnique({ where: { id: slip.employeeId } });
  const variables = Object.fromEntries(VARIABLES.map((k) => [k, body[k] ?? slip[k]]));
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finPayrollSlip.update({ where: { id: slipId }, data: { ...slipData(variables, run.rules, employee.partTime), note: body.note ?? slip.note } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'payroll.slipUpdated', objectType: 'payrollRun', objectId: runId, details: { fields: Object.keys(body) } });
    return updated;
  });
}

/**
 * recalculer: a draft run takes the rules in force now (after a confirmation);
 * valider: by another person than the one who prepared it, never with a negative net;
 * rouvrir: a validated run back to draft; cloturer: a validated run is closed for good.
 */
export async function moveRun(prisma, ctx, id, step, ifMatch, body = {}) {
  const run = await findRun(prisma, ctx, id);
  if (ifMatch !== undefined) checkVersion(run, ifMatch);
  // complement 3: « 03 Contrôle — contrôleur distinct » comes before « 04 Approbation ».
  const allowed = { recalculer: ['draft'], controler: ['draft'], valider: ['controlled'], rouvrir: ['controlled', 'validated'], cloturer: ['validated'] }[step];
  if (!allowed.includes(run.status)) throw new HttpError(409, 'This step does not apply now', { reason: 'invalidTransition', state: run.status });
  if ((step === 'controler' || step === 'valider') && run.preparedById === ctx.member.userId) throw new HttpError(409, 'Another person validates', { reason: 'secondPersonRequired' });
  if (step === 'controler' && run.slips.length === 0) throw new HttpError(422, 'Nothing to control', { reason: 'noEmployee' });
  if ((step === 'controler' || step === 'valider') && run.slips.some((s) => s.net < 0 || s.gross < 0)) throw new HttpError(422, 'A bulletin has a negative amount', { reason: 'negativeSlip' });
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    let data;
    if (step === 'recalculer') {
      const rules = await employerRules(monthBounds(run.period).start);
      for (const s of run.slips) {
        const employee = await tx.finBusinessEmployee.findUnique({ where: { id: s.employeeId } });
        await tx.finPayrollSlip.update({ where: { id: s.id }, data: slipData(Object.fromEntries(VARIABLES.map((k) => [k, s[k]])), rules, employee.partTime) });
      }
      data = { rules: rulesSnapshot(rules), provisional: rules.paieProvisoire };
    } else if (step === 'controler') data = { status: 'controlled', controlledById: ctx.member.userId, controlledAt: now, controlNote: body.note?.trim() || null };
    else if (step === 'valider') data = { status: 'validated', validatedById: ctx.member.userId, validatedAt: now, frozenTotals: sumSlips(run.slips) };
    else if (step === 'rouvrir') data = { status: 'draft', validatedById: null, validatedAt: null, controlledById: null, controlledAt: null, controlNote: null, frozenTotals: Prisma.DbNull };
    else data = { status: 'closed', closedAt: now };
    const { count } = await tx.finPayrollRun.updateMany({ where: { id, status: run.status, version: run.version }, data: { ...data, version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'stateChanged' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: `payroll.${step}`, objectType: 'payrollRun', objectId: id, details: { period: run.period } });
  });
  // The whole view (with the comparison and who may act next), as the screen reads it.
  return getRun(prisma, ctx, id);
}

export async function discardRun(prisma, ctx, id) {
  const run = await findRun(prisma, ctx, id);
  if (run.status !== 'draft') throw new HttpError(409, 'Only a draft run is discarded', { reason: 'runLocked' });
  return prisma.$transaction(async (tx) => {
    await tx.finPayrollRun.delete({ where: { id } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'payroll.discarded', objectType: 'payrollRun', objectId: id, details: { period: run.period } });
    return { id };
  });
}

/** The payroll conditions of one employee (ECR-0265): matricule, base salary, part time. */
export async function setConditions(prisma, ctx, id, body, ifMatch) {
  const employee = await prisma.finBusinessEmployee.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!employee) throw new HttpError(404, 'Employee not found', { reason: 'employeeNotFound' });
  checkVersion(employee, ifMatch);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finBusinessEmployee.update({ where: { id }, data: { ...sealSocialNumber(body), version: { increment: 1 } } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'payroll.conditions', objectType: 'employee', objectId: id, details: { fields: Object.keys(body) } });
    return { ...updated, socialNumber: openSocialNumber(updated) };
  });
}

/** Links an employee to their FINCLUDIA account (by e-mail), so they read their own payslips (ECR-0269). */
export async function linkEmployeeAccount(prisma, ctx, id, { email }) {
  const employee = await prisma.finBusinessEmployee.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!employee) throw new HttpError(404, 'Employee not found', { reason: 'employeeNotFound' });
  let userId = null;
  if (email) {
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user) throw new HttpError(404, 'No account with this e-mail', { reason: 'accountNotFound' });
    userId = user.id;
  }
  return prisma.$transaction(async (tx) => {
    await tx.finBusinessEmployee.update({ where: { id }, data: { userId, version: { increment: 1 } } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: userId ? 'payroll.accessGranted' : 'payroll.accessRevoked', objectType: 'employee', objectId: id, details: {} });
    return { lie: Boolean(userId) };
  });
}

/** The payslips of the person, in every organisation that linked them: validated or closed runs only. */
export async function myPayslips(prisma, user) {
  const slips = await prisma.finPayrollSlip.findMany({
    where: { employee: { userId: user.id }, run: { status: { in: ['validated', 'closed'] } } },
    include: { run: { select: { period: true, provisional: true, status: true, business: { select: { name: true, tradeName: true, currency: true, wilaya: true } } } }, employee: { select: { fullName: true, position: true, employeeNumber: true } } },
    orderBy: { createdAt: 'desc' },
    take: 120,
  });
  return slips.map(({ run, employee, ...s }) => ({ ...s, periode: run.period, provisoire: run.provisional, organisation: run.business, nom: employee.fullName, poste: employee.position, matricule: employee.employeeNumber }));
}

const csvCell = (value) => {
  const text = value === null || value === undefined ? '' : neutralise(value);
  return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The annual statement of salaries (one line per employee), from validated and closed runs. */
export async function annualStatement(prisma, ctx, year) {
  const runs = await prisma.finPayrollRun.findMany({
    where: { businessId: ctx.business.id, status: { in: ['validated', 'closed'] }, period: { startsWith: `${year}-` } },
    include: { slips: { include: { employee: { select: { fullName: true, employeeNumber: true, socialNumber: true } } } } },
  });
  const rows = new Map();
  for (const run of runs) {
    for (const s of run.slips) {
      const row = rows.get(s.employeeId) ?? { nom: s.employee.fullName, matricule: s.employee.employeeNumber ?? '', secu: openSocialNumber(s.employee) ?? '', mois: 0, brut: 0, assiette: 0, cotisations: 0, imposable: 0, irg: 0, net: 0 };
      row.mois += 1;
      row.brut += s.gross;
      row.assiette += s.contributionBase;
      row.cotisations += s.employeeContrib;
      row.imposable += s.taxable;
      row.irg += s.irg + s.irgIrregular;
      row.net += s.net;
      rows.set(s.employeeId, row);
    }
  }
  const money = (v) => (v / 100).toFixed(2);
  const header = ['annee', 'matricule', 'numero_securite_sociale', 'nom', 'mois_payes', 'brut', 'assiette_cotisations', 'cotisations_salariales', 'imposable', 'irg_retenu', 'net'];
  const lines = [...rows.values()].map((r) => [year, r.matricule, r.secu, r.nom, r.mois, money(r.brut), money(r.assiette), money(r.cotisations), money(r.imposable), money(r.irg), money(r.net)].map(csvCell).join(';'));
  const entry = await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'payroll.exported', objectType: 'payrollStatement', objectId: String(year), details: { format: 'csv', year, rows: lines.length } });
  // SRV-0035: every payroll file that leaves carries its watermark — confidential, who, when, the journal line that traces it.
  return `\uFEFF${[header.join(';'), ...lines, await payrollWatermark(prisma, ctx, entry)].join('\r\n')}\r\n`;
}

/** The watermark of a payroll export: « confidential », the organisation, who took it out, when, and its journal trace. */
async function payrollWatermark(prisma, ctx, entry) {
  const who = await prisma.user.findUnique({ where: { id: ctx.member.userId }, select: { firstName: true, lastName: true, email: true } });
  const name = [who?.firstName, who?.lastName].filter(Boolean).join(' ') || who?.email || ctx.member.userId;
  return `# CONFIDENTIEL PAIE · ${neutralise(ctx.business.tradeName || ctx.business.name)} · exporté par ${neutralise(name)} le ${entry.createdAt.toISOString()} · trace ${entry.id}`;
}

/**
 * SRV-0035: printing a bulletin is an export. The server checks the export policy, journals it and gives the
 * watermark the sheet carries (who, when, trace) — a print nobody can trace does not exist.
 */
export async function payslipPrint(prisma, ctx, runId, slipId) {
  const slip = await prisma.finPayrollSlip.findFirst({ where: { id: slipId, run: { id: runId, businessId: ctx.business.id } }, include: { run: { select: { period: true } } } });
  if (!slip) throw new HttpError(404, 'Bulletin not found', { reason: 'payslipNotFound' });
  const entry = await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'payroll.printed', objectType: 'payrollSlip', objectId: slip.id, details: { period: slip.run.period, employeeId: slip.employeeId } });
  const who = await prisma.user.findUnique({ where: { id: ctx.member.userId }, select: { firstName: true, lastName: true, email: true } });
  return { par: [who?.firstName, who?.lastName].filter(Boolean).join(' ') || who?.email || null, le: entry.createdAt, trace: entry.id };
}

/** complement 3: checks a seal printed on a bulletin against the organisation's validated runs. */
export async function verifySeal(prisma, ctx, seal) {
  const runs = await prisma.finPayrollRun.findMany({ where: { businessId: ctx.business.id, status: { in: SEALED } }, include: runInclude });
  for (const run of runs) {
    const slip = run.slips.find((s) => slipSeal(run, s) === seal);
    if (slip) return { valide: true, periode: run.period, salarie: slip.employee?.fullName ?? null, net: slip.net, valideLe: run.validatedAt };
  }
  return { valide: false };
}
