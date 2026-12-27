import { HttpError } from '../utils/httpError.js';

/**
 * REC-142 / 143 / 147 / 148 / 150 (2026-12-24) — the search INSIDE the HR screen, with the HR rights. The general search
 * never holds a person of the payroll (the client asks that HR and payroll be masked by role); this one answers only to
 * those who read HR (the staff, contracts, absences, hours, skills, trainings) and, for the payslips and the variable
 * elements of the pay, only to those who read the payroll. Never an amount, a salary or a social security number.
 */
const fold = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const score = (query, ...fields) => {
  let best = 0;
  for (const field of fields) {
    const value = fold(field);
    if (!value) continue;
    if (value === query) best = Math.max(best, 100);
    else if (value.startsWith(query)) best = Math.max(best, 50);
    else if (value.includes(query)) best = Math.max(best, 10);
  }
  return best;
};

const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const KINDS = ['employee', 'contract', 'absence', 'timesheet', 'skill', 'training', 'payslip', 'variable'];

export async function searchHr(prisma, ctx, q, { type = null, page = 1, taille = 30 } = {}) {
  const can = (action) => (ctx.permissions ?? []).includes(action);
  if (!can('hr.read') && !can('payroll.read')) throw new HttpError(403, 'Not allowed to search the staff', { reason: 'forbidden' });
  const query = fold(q);
  if (query.length < 2) return { resultats: [], total: 0, page, taille, pages: 1, types: KINDS };
  const businessId = ctx.business.id;
  const results = [];
  const push = (kind, row, title, subtitle, at, ...fields) => {
    const s = score(query, title, ...fields);
    if (s > 0) results.push({ type: kind, id: row.id, title, subtitle, score: s, at: at ?? null, employeeId: row.employeeId ?? row.id });
  };

  const employees = await prisma.finBusinessEmployee.findMany({
    where: { businessId },
    select: { id: true, fullName: true, position: true, department: true, contract: true, employeeNumber: true, managerName: true, startedAt: true, endedAt: true, updatedAt: true },
    take: 2000,
  });
  const byId = new Map(employees.map((e) => [e.id, e]));
  const name = (id) => byId.get(id)?.fullName ?? '—';

  if (can('hr.read')) {
    for (const e of employees) {
      push('employee', e, e.fullName, `${e.position}|${e.endedAt ? 'sorti' : 'actif'}`, e.updatedAt, e.position, e.department, e.employeeNumber, e.managerName);
      // REC-148: the contract (its kind and dates) is found by the person, the kind or the start date.
      push('contract', { id: e.id, employeeId: e.id }, `${e.fullName} — ${e.contract}`, `${e.contract}|${day(e.startedAt)}${e.endedAt ? ` → ${day(e.endedAt)}` : ''}`, e.updatedAt, e.contract, day(e.startedAt));
    }
    const [absences, timesheets, skills, trainings] = await Promise.all([
      prisma.finBusinessAbsence.findMany({ where: { employee: { businessId } }, orderBy: { startsAt: 'desc' }, take: 1500 }),
      prisma.finBusinessTimesheet.findMany({ where: { employee: { businessId } }, orderBy: { workedOn: 'desc' }, take: 3000 }),
      prisma.finBusinessSkill.findMany({ where: { employee: { businessId } }, take: 2000 }),
      prisma.finBusinessTraining.findMany({ where: { businessId }, take: 1000 }),
    ]);
    for (const a of absences) push('absence', a, `${name(a.employeeId)} — ${a.kind}`, `${day(a.startsAt)} → ${day(a.endsAt)}|${a.status}`, a.updatedAt, a.kind, day(a.startsAt), a.note);
    // REC-150: the hours worked, by person or day — hours, never pay.
    for (const s of timesheets) push('timesheet', s, `${name(s.employeeId)} — ${day(s.workedOn)}`, `${s.hours} h|${s.status}`, s.updatedAt, day(s.workedOn), s.note);
    for (const s of skills) push('skill', s, `${name(s.employeeId)} — ${s.skill}`, `${s.level}/5`, s.createdAt, s.skill);
    for (const t of trainings) push('training', t, t.employeeId ? `${name(t.employeeId)} — ${t.title}` : t.title, `${day(t.plannedAt)}|${t.status}`, t.updatedAt, t.title, t.provider);
  }
  if (can('payroll.read')) {
    // REC-142 / 143: the payslips by person and month, and the variable elements (hours) of each — no amount, no net, no tax.
    const slips = await prisma.finPayrollSlip.findMany({
      where: { run: { businessId } },
      select: { id: true, employeeId: true, overtimeHours: true, nightHours: true, holidayHours: true, anomalies: true, updatedAt: true, run: { select: { period: true, status: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 3000,
    });
    for (const s of slips) {
      const anomalies = Array.isArray(s.anomalies) ? s.anomalies.length : 0;
      push('payslip', s, `${name(s.employeeId)} — ${s.run.period}`, `${anomalies > 0 ? `${anomalies} anomalie(s)` : 'sans anomalie'}|${s.run.status}`, s.updatedAt, s.run.period);
      const variable = [s.overtimeHours > 0 && `${s.overtimeHours} h sup.`, s.nightHours > 0 && `${s.nightHours} h nuit`, s.holidayHours > 0 && `${s.holidayHours} h fériées`].filter(Boolean);
      if (variable.length > 0) push('variable', s, `${name(s.employeeId)} — ${s.run.period}`, `${variable.join(', ')}|${s.run.status}`, s.updatedAt, s.run.period, 'heures supplémentaires', 'nuit', 'jours fériés');
    }
  }

  const kept = results.filter((r) => !type || r.type === type);
  kept.sort((a, b) => b.score - a.score || (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0) || String(a.id).localeCompare(String(b.id)));
  const start = (page - 1) * taille;
  return {
    resultats: kept.slice(start, start + taille).map(({ at, score: _s, ...row }) => ({ ...row, misAJourLe: at })),
    total: kept.length,
    page,
    taille,
    pages: Math.max(1, Math.ceil(kept.length / taille)),
    types: KINDS,
  };
}
