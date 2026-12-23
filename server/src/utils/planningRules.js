/**
 * test.txt V2-H (2026-12-23) — the internal planning of a project. A window counts from T0: week 1 (S1) includes T0,
 * month 1 starts on T0. Each activity has its reference dates (frozen at the approval), its revised dates and its actual
 * dates; the delay is the revised or actual end against the reference. An official due date is never moved by the
 * planning: a later end is shown as going past it. Without T0 no date is calculated.
 */

// The working week by default: Sunday to Thursday (the Friday–Saturday weekend). The project may set its own.
export const DEFAULT_WORK_DAYS = [0, 1, 2, 3, 4];
const DAY = 86_400_000;

const parse = (day) => (day ? new Date(`${day}T00:00:00Z`) : null);
const iso = (date) => (date ? date.toISOString().slice(0, 10) : null);
const addDays = (date, n) => new Date(date.getTime() + n * DAY);
function addMonths(date, n) {
  const d = new Date(date.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

/** The dates of the windows `from` to `to` (1-based) counted from T0. */
export function windowDates(startAt, unit, from, to) {
  const t0 = parse(startAt);
  if (!t0 || !from || !to) return { debut: null, fin: null };
  if (unit === 'mois') return { debut: iso(addMonths(t0, from - 1)), fin: iso(addDays(addMonths(t0, to), -1)) };
  return { debut: iso(addDays(t0, 7 * (from - 1))), fin: iso(addDays(t0, 7 * to - 1)) };
}

/** The working days between two dates, both included, by the project's calendar. */
export function workingDays(start, end, calendar = {}) {
  const a = parse(start);
  const b = parse(end);
  if (!a || !b || b < a) return null;
  const work = new Set(calendar.workDays?.length ? calendar.workDays : DEFAULT_WORK_DAYS);
  const off = new Set(calendar.holidays ?? []);
  let count = 0;
  for (let d = a; d <= b; d = addDays(d, 1)) if (work.has(d.getUTCDay()) && !off.has(iso(d))) count += 1;
  return count;
}

const daysBetween = (a, b) => (a && b ? Math.round((parse(b) - parse(a)) / DAY) : null);

/** The planning of a project: each activity with its reference, revised and actual dates, its delay and its official due date. */
export function planningOf(chrono, frozen = null) {
  const startAt = frozen?.startAt ?? chrono?.startAt ?? null;
  const unit = frozen?.unit ?? chrono?.unit ?? 'semaine';
  const calendar = chrono?.calendar ?? {};
  const reference = new Map((frozen?.items ?? []).map((i) => [i.id, i]));
  const activities = (chrono?.items ?? []).map((item) => {
    const ref = reference.get(item.id) ?? item;
    const refDates = windowDates(startAt, unit, ref.from, ref.to);
    const revised = item.revisedFrom && item.revisedTo ? windowDates(startAt, unit, item.revisedFrom, item.revisedTo) : windowDates(startAt, unit, item.from, item.to);
    const end = item.actualEnd ?? revised.fin;
    const official = ref.officialDue ?? item.officialDue ?? null;
    return {
      id: item.id,
      libelle: item.label,
      etat: item.status,
      reference: { ...refDates, fenetre: [ref.from, ref.to] },
      revisee: revised,
      reelle: { debut: item.actualStart ?? null, fin: item.actualEnd ?? null, preuve: item.proofRef ?? null },
      joursOuvres: workingDays(revised.debut, revised.fin, calendar),
      retardJours: daysBetween(refDates.fin, end),
      echeanceOfficielle: official,
      depasseEcheanceOfficielle: Boolean(official && end && end > official),
      ajouteeApresReference: Boolean(frozen) && !reference.has(item.id),
    };
  });
  const delays = activities.map((a) => a.retardJours).filter((d) => d !== null);
  return {
    t0: startAt,
    unite: unit,
    calendrier: { joursOuvres: calendar.workDays?.length ? calendar.workDays : DEFAULT_WORK_DAYS, feries: calendar.holidays ?? [], parDefaut: !calendar.workDays?.length },
    referenceFigee: Boolean(frozen),
    datesCalculees: Boolean(startAt),
    activites: activities,
    retardMaxJours: delays.length ? Math.max(...delays) : null,
    depassementsOfficiels: activities.filter((a) => a.depasseEcheanceOfficielle).map((a) => a.id),
  };
}

/** What the approval freezes in the planning: T0, the unit, and each activity's reference window and official date. */
export function frozenPlanning(chrono) {
  // DATA-19 (2026-12-23): the frozen planning is version 1; each approved change that moves a window adds one.
  return { version: 1, startAt: chrono?.startAt ?? null, unit: chrono?.unit ?? 'semaine', items: (chrono?.items ?? []).map((i) => ({ id: i.id, from: i.from, to: i.to, officialDue: i.officialDue ?? null })) };
}

/** The frozen parts a save would change: T0, the unit, an activity's reference window or official date, or its removal. */
export function planningViolations(frozen, chrono) {
  if (!frozen) return [];
  const out = [];
  if ((frozen.startAt ?? null) !== (chrono?.startAt ?? null)) out.push('t0');
  if (frozen.unit !== (chrono?.unit ?? 'semaine')) out.push('unit');
  const byId = new Map((chrono?.items ?? []).map((i) => [i.id, i]));
  for (const f of frozen.items) {
    const now = byId.get(f.id);
    if (!now || now.from !== f.from || now.to !== f.to || (now.officialDue ?? null) !== (f.officialDue ?? null)) out.push(f.id);
  }
  return out;
}
