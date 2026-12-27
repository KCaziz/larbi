/**
 * test.txt V2-H (2026-12-23) — the internal planning of a project. A window counts from T0: day 1 (D1) is T0, week 1 (S1)
 * includes T0, month 1 starts on T0 (GP-F15: the day, the week or the month). Each activity has its reference dates (frozen at the approval), its revised dates and its actual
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
  if (unit === 'jour') return { debut: iso(addDays(t0, from - 1)), fin: iso(addDays(t0, to - 1)) };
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

/**
 * SOC-F023 (2026-12-23): the firm horizon of the planning, in windows from today: beyond it a window is « indicatif » — a
 * plan, never a commitment nor a proof. DEFAULT (to validate with the client): 13 weeks, or 3 months; the project may set
 * its own (`chrono.firmHorizon`, 1 to the last window of the unit). GP-F15: in days, 91 (the same 13 weeks).
 */
export const FIRM_HORIZON_DEFAULT = { jour: 91, semaine: 13, mois: 3 };
const HORIZON_MAX = { jour: 730, semaine: 104, mois: 104 };
export function firmHorizonEnd(unit, horizon, now = new Date()) {
  const valid = Number.isInteger(horizon) && horizon >= 1 && horizon <= (HORIZON_MAX[unit] ?? 104);
  const n = valid ? horizon : FIRM_HORIZON_DEFAULT[unit] ?? 13;
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return { fenetres: n, parDefaut: !valid, fin: iso(unit === 'mois' ? addMonths(today, n) : addDays(today, (unit === 'jour' ? 1 : 7) * n)) };
}

/** The gaps of a pair of date ranges, in days: start and end of `b` against `a` (a positive gap is later). */
const gapOf = (a, b) => (a?.debut && b?.debut ? { debutJours: daysBetween(a.debut, b.debut), finJours: daysBetween(a.fin, b.fin) } : null);

/**
 * R05, R13 (2026-12-23): the revised windows pushed by the links. Each activity keeps its own revised window (or its
 * reference one); when a predecessor moves later than planned, the successor moves by the same amount — end-to-start and
 * end-to-end by the move of the end, start-to-start by the move of the start. A planned overlap stays (GP-F15: allowed,
 * shown); only a delay travels. The reference never moves. No cycle (the schema refuses one). id -> { from, to, decalage, par }.
 */
export function propagatedWindows(items) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const done = new Map();
  const own = (i) => (i.revisedFrom && i.revisedTo ? [i.revisedFrom, i.revisedTo] : [i.from, i.to]);
  const place = (item, depth = 0) => {
    if (done.has(item.id)) return done.get(item.id);
    const [from, to] = own(item);
    const len = to - from;
    let start = from;
    const by = [];
    for (const id of item.after ?? []) {
      const p = byId.get(id);
      if (!p || depth > items.length) continue;
      const w = place(p, depth + 1);
      const kind = item.linkTypes?.[id] ?? 'fd';
      // How much later than its reference the predecessor now starts or ends; the successor's reference moves as much.
      const moved = kind === 'dd' ? w.from - p.from : w.to - p.to;
      const earliest = item.from + moved;
      if (earliest > start) { start = earliest; by.push(id); }
    }
    const result = { from: start, to: start + len, decalage: start - from, par: start > from ? by : [] };
    done.set(item.id, result);
    return result;
  };
  for (const item of items) place(item);
  return done;
}

/** The planning of a project: each activity with its reference, revised and actual dates, its delay and its official due date. */
export function planningOf(chrono, frozen = null, now = new Date()) {
  const startAt = frozen?.startAt ?? chrono?.startAt ?? null;
  // R05: once approved, T0 stays in the reference; a later start goes in the revised T0, which moves only the revised dates.
  const revisedStart = chrono?.revisedStartAt ?? startAt;
  const pushed = propagatedWindows(chrono?.items ?? []);
  const unit = frozen?.unit ?? chrono?.unit ?? 'semaine';
  const horizon = firmHorizonEnd(unit, chrono?.firmHorizon, now);
  const calendar = chrono?.calendar ?? {};
  const reference = new Map((frozen?.items ?? []).map((i) => [i.id, i]));
  const activities = (chrono?.items ?? []).map((item) => {
    const ref = reference.get(item.id) ?? item;
    const refDates = windowDates(startAt, unit, ref.from, ref.to);
    const w = pushed.get(item.id);
    const revised = windowDates(revisedStart, unit, w.from, w.to);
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
      // R13: the window after the links, and the predecessors that pushed it.
      fenetreRevisee: [w.from, w.to],
      decaleeDe: w.decalage,
      decaleePar: w.par,
      // SOC-F023: the gaps, each against the reference. An actual date counts only with its proof: a planned window, or an
      // actual date typed without proof, is never the real.
      ecartRevise: gapOf(refDates, revised),
      ecartReel: item.proofRef && item.actualStart && item.actualEnd ? gapOf(refDates, { debut: item.actualStart, fin: item.actualEnd }) : null,
      ecartReelRevise: item.proofRef && item.actualEnd && revised.fin ? daysBetween(revised.fin, item.actualEnd) : null,
      reelSansPreuve: Boolean((item.actualStart || item.actualEnd) && !item.proofRef),
      indicatif: Boolean(revised.debut && horizon.fin && revised.debut > horizon.fin),
    };
  });
  const delays = activities.map((a) => a.retardJours).filter((d) => d !== null);
  return {
    t0: startAt,
    t0Revise: revisedStart !== startAt ? revisedStart : null,
    unite: unit,
    calendrier: { joursOuvres: calendar.workDays?.length ? calendar.workDays : DEFAULT_WORK_DAYS, feries: calendar.holidays ?? [], parDefaut: !calendar.workDays?.length },
    referenceFigee: Boolean(frozen),
    datesCalculees: Boolean(startAt),
    activites: activities,
    retardMaxJours: delays.length ? Math.max(...delays) : null,
    depassementsOfficiels: activities.filter((a) => a.depasseEcheanceOfficielle).map((a) => a.id),
    horizonFerme: horizon,
    indicatives: activities.filter((a) => a.indicatif).map((a) => a.id),
    // SOC-F023: the summary of the gaps: late or early on the revised end, late on the proven actual end.
    ecarts: {
      reviseesEnRetard: activities.filter((a) => (a.ecartRevise?.finJours ?? 0) > 0).map((a) => a.id),
      reviseesEnAvance: activities.filter((a) => (a.ecartRevise?.finJours ?? 0) < 0).map((a) => a.id),
      reellesEnRetard: activities.filter((a) => (a.ecartReel?.finJours ?? 0) > 0).map((a) => a.id),
      reellesProuvees: activities.filter((a) => a.ecartReel).length,
      reellesSansPreuve: activities.filter((a) => a.reelSansPreuve).map((a) => a.id),
    },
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
