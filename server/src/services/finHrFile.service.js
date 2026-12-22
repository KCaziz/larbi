import { HttpError } from '../utils/httpError.js';
import { openSecret, sealSecret } from '../utils/secretBox.js';
import { journal } from './finOrganization.service.js';
import { hrIndicators, leaveBalance } from './finLotG.service.js';
import { PAYROLL_CALENDAR } from '../constants/finEmployerRules.js';
import { regimeOf } from './finTax.service.js';

/**
 * Complement 3, « Paie et ressources humaines » (2026-12-19):
 *  - 01 the employer file (CNAS employer number, agency, start, convention,
 *    establishment, the manager's status CNAS or CASNOS, never assumed);
 *  - 02 the individual file of an employee (contract details, affiliation,
 *    assignment, integration, departure): stored on the employee (`dossier`),
 *    checked here and turned into alerts, never blocking;
 *  - 08 the HR dashboard (headcount, payroll, cost by centre, absenteeism,
 *    turnover, leave, social debts, deadlines), filtered by period and site.
 * Amounts are centimes, as in the payroll and the books. They are shown only to
 * those who read payroll or finance (DRT-005).
 */

// AE and micro-importer: the right to employ is checked, not assumed.
export const CHECK_RIGHT_TO_EMPLOY = ['PUB-02', 'PUB-08'];
export const MANAGER_STATUSES = ['cnas', 'casnos', 'a_qualifier'];
export const EMPLOYER_FIELDS = ['cnasNumber', 'cnasAgency', 'cnasSince', 'affiliationProof', 'convention', 'establishment', 'managerStatus', 'managerMandate', 'rightToEmploy', 'nightPremium', 'holidayPremium'];
export const DOSSIER_FIELDS = [
  'birthDate', 'address', 'phone', 'nationality',
  'cddReason', 'cddEndsAt', 'trialEndsAt', 'classification', 'weeklyHours',
  'affiliatedAt', 'affiliationProof',
  'site', 'service', 'costCentre', 'bankName', 'rib',
  'medicalAt', 'safetyTrainingAt', 'equipmentAt', 'rulesAt',
  'exitReason', 'noticeDays', 'finalPayAt', 'certificateAt', 'socialExitAt',
];
const INTEGRATION = ['medicalAt', 'safetyTrainingAt', 'equipmentAt', 'rulesAt'];
const DEPARTURE = ['exitReason', 'finalPayAt', 'certificateAt', 'socialExitAt'];

const readsAmounts = (ctx) => ctx.permissions.includes('payroll.read') || ctx.permissions.includes('finance.read');
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

// ---- 01 the employer file ------------------------------------------------------------------

async function activeHeadcount(prisma, businessId, at = new Date()) {
  return prisma.finBusinessEmployee.count({ where: { businessId, startedAt: { lte: at }, OR: [{ endedAt: null }, { endedAt: { gt: at } }] } });
}

function employerView(business, headcount) {
  const file = business.employerFile ?? {};
  const checkRight = CHECK_RIGHT_TO_EMPLOY.includes(business.publicKey);
  const missing = ['cnasNumber', 'cnasAgency', 'cnasSince', 'affiliationProof', 'managerStatus'].filter((k) => !file[k] || file[k] === 'a_qualifier');
  if (checkRight && !file.rightToEmploy) missing.push('rightToEmploy');
  return {
    dossier: Object.fromEntries(EMPLOYER_FIELDS.map((k) => [k, file[k] ?? null])),
    version: file.version ?? 0,
    effectif: headcount,
    // complement 3, 07: below 10 employees the DAC is quarterly, from 10 monthly; 30 days after the period (the client, 2026-12-16).
    declarationSociale: { periodicite: headcount < PAYROLL_CALENDAR.quarterlyBelow ? 'trimestrielle' : 'mensuelle', jours: PAYROLL_CALENDAR.socialDays },
    verifierDroitEmployer: checkRight,
    manquants: missing,
    complet: missing.length === 0,
  };
}

export async function getEmployerFile(prisma, ctx) {
  return employerView(ctx.business, await activeHeadcount(prisma, ctx.business.id));
}

export async function saveEmployerFile(prisma, ctx, body) {
  const current = ctx.business.employerFile ?? {};
  if ((body.version ?? 0) !== (current.version ?? 0)) throw new HttpError(409, 'Changed since you read it', { reason: 'versionConflict' });
  const next = { ...current };
  for (const k of EMPLOYER_FIELDS) if (body[k] !== undefined) next[k] = body[k];
  next.version = (current.version ?? 0) + 1;
  const business = await prisma.$transaction(async (tx) => {
    const updated = await tx.finBusiness.update({ where: { id: ctx.business.id }, data: { employerFile: next } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'employer.file.saved', objectType: 'business', objectId: ctx.business.id, details: { fields: Object.keys(body).filter((k) => k !== 'version') } });
    return updated;
  });
  return employerView(business, await activeHeadcount(prisma, ctx.business.id));
}

// ---- 02 the individual file -----------------------------------------------------------------

// R60-6 (SRV-0011, 0035, 0099, 0124, 0148): the bank details (RIB) and the social security number are stored encrypted
// (AES-256-GCM, utils/secretBox.js) and read back only for those who read the payroll. A value stored before this change is
// read as it is and encrypted at its next write.
export const openRib = (employee) => openSecret(employee?.dossier?.rib ?? null) ?? null;
export const sealSocialNumber = (data) => (typeof data.socialNumber === 'string' && data.socialNumber ? { ...data, socialNumber: sealSecret(data.socialNumber) } : data);
export const openSocialNumber = (employee) => openSecret(employee?.socialNumber ?? null) ?? null;

/** What leaves the API of an employee row: the salary, the social number and the bank details only for payroll readers. */
export function employeeOut(employee, ctx) {
  const pay = ctx.permissions.includes('payroll.read');
  return {
    ...employee,
    baseSalary: pay ? employee.baseSalary : undefined,
    socialNumber: pay ? openSocialNumber(employee) : undefined,
    dossier: dossierView(employee, ctx),
  };
}

/** The alerts of one employee's file (complement 3, 02 and 08). Never blocking. */
export function dossierAlerts(employee, others = []) {
  const d = employee.dossier ?? {};
  const alerts = [];
  if (employee.contract === 'cdd' && (!d.cddReason || !d.cddEndsAt)) alerts.push('cddTerms');
  if (!d.affiliatedAt) alerts.push('affiliation');
  if (d.affiliatedAt && !d.affiliationProof) alerts.push('affiliationProof');
  if (!employee.endedAt && INTEGRATION.some((k) => !d[k])) alerts.push('integration');
  if (d.trialEndsAt && new Date(d.trialEndsAt) < new Date(employee.startedAt)) alerts.push('trialDates');
  const rib = openRib(employee);
  if (rib && others.some((o) => o.id !== employee.id && openRib(o) === rib)) alerts.push('ribDuplicate');
  if (employee.endedAt && DEPARTURE.some((k) => !d[k])) alerts.push('departure');
  return alerts;
}

/** What a reader may see of the file: the bank details belong to payroll. */
export function dossierView(employee, ctx) {
  const d = employee.dossier ?? {};
  const pay = ctx.permissions.includes('payroll.read');
  const rib = pay ? openRib(employee) : undefined;
  // The contract history: the salary's values stay with those who read the payroll.
  const historique = (d.historique ?? []).map((h) => ({ ...h, changes: h.changes.map((c) => (c.field === 'baseSalary' && !pay ? { field: c.field } : c)) }));
  return { ...Object.fromEntries(DOSSIER_FIELDS.map((k) => [k, d[k] ?? null])), rib, historique };
}

// complement 3: the fields of the contract whose every change is kept in the employee's contract history.
export const CONTRACT_FIELDS = ['contract', 'position', 'department', 'baseSalary', 'partTime', 'startedAt', 'endedAt', 'managerName'];
const plain = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ?? null);

/** The history line of an update: the contract fields that change, before → after, with the amendment if any. */
export function contractHistoryLine(employee, body, ctx, now = new Date()) {
  const changes = CONTRACT_FIELDS.filter((k) => body[k] !== undefined && plain(body[k]) !== plain(employee[k])).map((k) => ({ field: k, before: plain(employee[k]), after: plain(body[k]) }));
  if (changes.length === 0 && !body.amendment) return null;
  return { at: now.toISOString().slice(0, 10), by: ctx.member.userId, ...(body.amendment ? { amendment: body.amendment } : {}), changes };
}

/** Merges a partial file into the stored one (null clears a field). */
export function mergeDossier(employee, patch, ctx) {
  if (patch.rib !== undefined && !ctx.permissions.includes('payroll.manage')) throw new HttpError(403, 'The bank details belong to payroll', { reason: 'roleForbidden' });
  const next = { ...(employee.dossier ?? {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'historique') continue;
    if (v === null || v === '') delete next[k];
    else next[k] = k === 'rib' ? sealSecret(v) : v;
  }
  return next;
}

// ---- 08 the dashboard -----------------------------------------------------------------------

const ym = (d) => d.toISOString().slice(0, 7);
function balanceOf(lines, prefixes) {
  return lines.filter((l) => prefixes.some((p) => l.account.startsWith(p))).reduce((sum, l) => sum + (l.credit ?? 0) - (l.debit ?? 0), 0);
}

/** The next legal deadlines of the employer, from the reference calendar (prepared, filed, paid apart). */
// 2026-12-21 (complement 3, « Paie et RH » § 07): the withholding return follows the employer's regime — G50 every month
// (réel, IRG), G50 every quarter (BNC), G50 ter every quarter (IFU employer); the social declaration follows the headcount.
export function payrollDeadlines(headcount, now = new Date(), regime = null) {
  const irgQuarterly = regime === 'bnc' || regime === 'ifu';
  const irgCode = regime === 'ifu' ? 'G50TER' : 'G50';
  const quarterly = headcount < PAYROLL_CALENDAR.quarterlyBelow;
  const out = [];
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  for (let k = -1; k < 4; k += 1) {
    const end = new Date(Date.UTC(y, m + k + 1, 0));
    const period = ym(end);
    if (!irgQuarterly) out.push({ code: irgCode, periode: period, echeance: day(new Date(Date.UTC(y, m + k + 1, PAYROLL_CALENDAR.irgDay))) });
    else if ([2, 5, 8, 11].includes(end.getUTCMonth())) out.push({ code: irgCode, periode: `${end.getUTCFullYear()}-T${Math.floor(end.getUTCMonth() / 3) + 1}`, echeance: day(new Date(Date.UTC(y, m + k + 1, PAYROLL_CALENDAR.irgDay))) });
    if (!quarterly || [2, 5, 8, 11].includes(end.getUTCMonth())) out.push({ code: 'DAC', periode: quarterly ? `${end.getUTCFullYear()}-T${Math.floor(end.getUTCMonth() / 3) + 1}` : period, echeance: day(new Date(end.getTime() + PAYROLL_CALENDAR.socialDays * 86400000)) });
  }
  out.push({ code: 'DAS', periode: String(y - 1), echeance: `${y}-01-30` });
  out.push({ code: 'DAS', periode: String(y), echeance: `${y + 1}-01-30` });
  const today = day(now);
  return out.filter((d) => d.echeance >= today).sort((a, b) => a.echeance.localeCompare(b.echeance)).slice(0, 6);
}

export async function hrDashboard(prisma, ctx, { from, to, site } = {}) {
  const businessId = ctx.business.id;
  const now = new Date();
  const end = to ? new Date(`${day(to)}T23:59:59.999Z`) : now;
  const start = from ? new Date(`${day(from)}T00:00:00.000Z`) : new Date(Date.UTC(end.getUTCFullYear(), 0, 1));
  const all = await prisma.finBusinessEmployee.findMany({ where: { businessId }, include: { absences: true } });
  const employees = site ? all.filter((e) => (e.dossier?.site ?? null) === site) : all;
  const ids = new Set(employees.map((e) => e.id));
  const amounts = readsAmounts(ctx);
  const indicators = hrIndicators(employees, employees.flatMap((e) => e.absences), { from: start.toISOString(), to: end.toISOString(), now });
  const active = employees.filter((e) => new Date(e.startedAt) <= end && (!e.endedAt || new Date(e.endedAt) > end));

  let payroll = null;
  let debts = null;
  if (amounts) {
    const runs = await prisma.finPayrollRun.findMany({
      where: { businessId, status: { in: ['validated', 'closed'] }, period: { gte: ym(start), lte: ym(end) } },
      include: { slips: { select: { employeeId: true, gross: true, net: true, employerContrib: true, employerCost: true, employeeContrib: true, irg: true } } },
    });
    const slips = runs.flatMap((r) => r.slips).filter((s) => ids.has(s.employeeId));
    const centreOf = new Map(employees.map((e) => [e.id, e.dossier?.costCentre ?? null]));
    const byCentre = new Map();
    for (const s of slips) {
      const c = centreOf.get(s.employeeId);
      byCentre.set(c, (byCentre.get(c) ?? 0) + s.employerCost);
    }
    const sum = (f) => slips.reduce((t, s) => t + (s[f] ?? 0), 0);
    payroll = {
      periodes: runs.map((r) => r.period).sort(),
      masseSalariale: runs.length ? sum('gross') : null,
      net: runs.length ? sum('net') : null,
      coutEmployeur: runs.length ? sum('employerCost') : null,
      parCentre: [...byCentre.entries()].map(([centre, cout]) => ({ centre, cout })).sort((a, b) => b.cout - a.cout),
    };
    // The social and tax debts still due: credit balance of 43 (social bodies) and 442 (tax withheld) in the validated books.
    const lines = await prisma.finLedgerLine.findMany({ where: { entry: { businessId, status: 'validated', date: { lte: end } }, OR: [{ account: { startsWith: '43' } }, { account: { startsWith: '442' } }] }, select: { account: true, debit: true, credit: true } });
    debts = lines.length ? { organismesSociaux: balanceOf(lines, ['43']), irgRetenu: balanceOf(lines, ['442']) } : null;
  }
  const leave = active.map((e) => leaveBalance(e, e.absences, now));
  const sites = [...new Set(all.map((e) => e.dossier?.site).filter(Boolean))].sort();
  const alerts = active.map((e) => ({ id: e.id, nom: e.fullName, alertes: dossierAlerts(e, all) })).filter((a) => a.alertes.length);
  return {
    du: day(start),
    au: day(end),
    site: site ?? null,
    sites,
    effectif: indicators.effectif,
    rotation: indicators.rotation,
    absenteisme: indicators.absenteisme,
    entrees: indicators.entrees,
    sorties: indicators.sorties,
    conges: { soldeJours: leave.reduce((t, l) => t + (l.balance ?? 0), 0), salaries: leave.length },
    paie: payroll,
    dettesSociales: debts,
    montantsVisibles: amounts,
    echeances: payrollDeadlines(active.length, now, regimeOf(ctx.business)),
    alertesDossiers: alerts,
  };
}
