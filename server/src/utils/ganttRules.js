import { planningOf } from './planningRules.js';

/**
 * test.txt V2-R (2026-12-23) — the computed Gantt of a project.
 *
 * A link is end-to-start by default: an activity waits for the end of the ones it follows (`after`). DATA-21: a link can
 * also be start-to-start (`dd`: it starts once the other has started) or end-to-end (`ff`: it ends once the other has ended). An overlap is allowed but
 * shown, never hidden. The critical path is computed only when the data allow it (every activity has its window and at
 * least one link exists), in window units; otherwise it says why it is not computed. The delay is the revised or actual
 * end against the reference; nothing here writes: the reference stays intact, and a later end only suggests a revision.
 *
 * GP-F15 (2026-12-23): each activity shows its duration in windows and in working days; the milestones of the project are
 * placed on the same windows from T0 (the window that holds their due date), with their weight, status and lateness.
 */

const length = (item) => (item.revisedFrom && item.revisedTo ? item.revisedTo - item.revisedFrom + 1 : item.to - item.from + 1);
const kindOf = (item, p) => item.linkTypes?.[p] ?? 'fd';
const windowOf = (item) => (item.revisedFrom && item.revisedTo ? [item.revisedFrom, item.revisedTo] : [item.from, item.to]);

/** Critical path by the classic forward and backward pass over the links; the unit is the window of the project. */
export function criticalPath(items) {
  if (items.length === 0) return { suffisant: false, motif: 'noActivity' };
  const linked = items.some((i) => (i.after ?? []).length > 0);
  if (!linked) return { suffisant: false, motif: 'noLink' };
  if (items.some((i) => !(length(i) > 0))) return { suffisant: false, motif: 'noDuration' };
  const byId = new Map(items.map((i) => [i.id, i]));
  const succ = new Map(items.map((i) => [i.id, []]));
  for (const i of items) for (const p of i.after ?? []) succ.get(p)?.push(i.id);
  // Forward pass, in topological order (the dependencies hold no cycle: the schema refuses it).
  const order = [];
  const seen = new Set();
  const visit = (id) => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const p of byId.get(id).after ?? []) visit(p);
    order.push(id);
  };
  items.forEach((i) => visit(i.id));
  const es = new Map();
  const ef = new Map();
  for (const id of order) {
    const it = byId.get(id);
    const start = Math.max(0, ...(it.after ?? []).map((p) => { const k = kindOf(it, p); return k === 'dd' ? es.get(p) ?? 0 : k === 'ff' ? (ef.get(p) ?? 0) - length(it) : ef.get(p) ?? 0; }));
    es.set(id, start);
    ef.set(id, start + length(byId.get(id)));
  }
  const duration = Math.max(...ef.values());
  const lf = new Map();
  const ls = new Map();
  for (const id of [...order].reverse()) {
    const next = succ.get(id) ?? [];
    const len = length(byId.get(id));
    const finish = next.length === 0 ? duration : Math.min(duration, ...next.map((n) => { const k = kindOf(byId.get(n), id); return k === 'dd' ? ls.get(n) + len : k === 'ff' ? lf.get(n) : ls.get(n); }));
    lf.set(id, finish);
    ls.set(id, finish - length(byId.get(id)));
  }
  const marge = Object.fromEntries(items.map((i) => [i.id, ls.get(i.id) - es.get(i.id)]));
  return { suffisant: true, motif: null, duree: duration, ids: items.filter((i) => marge[i.id] === 0).map((i) => i.id), marge };
}

const DAY = 86_400_000;
const dayOf = (d) => (d ? new Date(`${String(d instanceof Date ? d.toISOString() : d).slice(0, 10)}T00:00:00Z`) : null);

/** The window (1-based, from T0) that holds a date, in the unit of the chronogram; null before T0 or without dates. */
export function windowOfDate(startAt, unit, date) {
  const t0 = dayOf(startAt);
  const d = dayOf(date);
  if (!t0 || !d || d < t0) return null;
  if (unit === 'jour') return Math.round((d - t0) / DAY) + 1;
  if (unit === 'mois') {
    let n = (d.getUTCFullYear() - t0.getUTCFullYear()) * 12 + d.getUTCMonth() - t0.getUTCMonth();
    if (d.getUTCDate() < t0.getUTCDate()) n -= 1;
    return n + 1;
  }
  return Math.floor((d - t0) / (7 * DAY)) + 1;
}

/** The milestones on the Gantt: their window from T0, and late when the due date is past and they are not accepted. */
export function ganttMilestones(milestones, startAt, unit, now = new Date()) {
  const today = dayOf(now);
  return (milestones ?? []).map((m) => {
    const due = m.dueAt ? dayOf(m.dueAt) : null;
    return {
      id: m.id,
      libelle: m.label,
      poids: m.weight,
      echeance: due ? due.toISOString().slice(0, 10) : null,
      statut: m.status,
      fenetre: windowOfDate(startAt, unit, due),
      avantT0: Boolean(due && dayOf(startAt) && due < dayOf(startAt)),
      enRetard: Boolean(due && due < today && m.status !== 'accepted'),
    };
  }).sort((a, b) => (a.echeance ?? '9999').localeCompare(b.echeance ?? '9999'));
}

/** The Gantt: the planning dates, the links, the overlaps, the unlifted prerequisites, the critical path and the milestones. */
export function ganttOf(chrono, frozen = null, milestones = [], now = new Date()) {
  const items = chrono?.items ?? [];
  const plan = planningOf(chrono, frozen, now);
  const path = criticalPath(items);
  const byId = new Map(items.map((i) => [i.id, i]));
  const ref = new Map((frozen?.items ?? []).map((i) => [i.id, i]));
  const activities = plan.activites.map((a) => {
    const item = byId.get(a.id);
    // R13: the window after the links (a late predecessor pushes it).
    const [from, to] = a.fenetreRevisee ?? windowOf(item);
    const after = item.after ?? [];
    // Overlap: this activity starts in or before the window where a predecessor ends. Allowed, but shown.
    const overlaps = after
      .filter((p) => kindOf(item, p) === 'fd')
      .map((p) => {
        const pw = plan.activites.find((x) => x.id === p)?.fenetreRevisee ?? windowOf(byId.get(p));
        return from <= pw[1] ? { avec: p, fenetres: Math.min(to, pw[1]) - from + 1 } : null;
      })
      .filter(Boolean);
    // A prerequisite not lifted: this activity is under way or done while one it follows is not done.
    const started = item.status === 'en_cours' || item.status === 'fait' || Boolean(item.actualStart);
    const notLifted = started ? after.filter((p) => { const o = byId.get(p); if (kindOf(item, p) === 'dd') return o.status !== 'en_cours' && o.status !== 'fait' && !o.actualStart; if (kindOf(item, p) === 'ff') return item.status === 'fait' && o.status !== 'fait' && !o.actualEnd; return o.status !== 'fait' && !o.actualEnd; }) : [];
    const r = ref.get(a.id);
    return {
      ...a,
      apres: after,
      typesLiens: Object.fromEntries(after.map((p) => [p, kindOf(item, p)])),
      fenetre: [from, to],
      dureeFenetres: to - from + 1,
      retardFenetres: r ? to - r.to : null,
      chevauchements: overlaps,
      prerequisNonLeves: notLifted,
      critique: path.suffisant ? path.marge[a.id] === 0 : null,
      marge: path.suffisant ? path.marge[a.id] : null,
    };
  });
  // Successors worth revising: they overlap a predecessor that is itself late against its reference.
  // R13: or pushed by a late predecessor (its revised window was recalculated, the reference stays).
  const aReviser = activities.filter((a) => (a.decaleeDe ?? 0) > 0 || a.chevauchements.some((o) => (activities.find((x) => x.id === o.avec)?.retardFenetres ?? 0) > 0)).map((a) => a.id);
  return {
    t0: plan.t0,
    unite: plan.unite,
    datesCalculees: plan.datesCalculees,
    referenceIntacte: Boolean(frozen),
    activites: activities,
    cheminCritique: path,
    aReviser,
    retardMaxJours: plan.retardMaxJours,
    depassementsOfficiels: plan.depassementsOfficiels,
    calendrier: plan.calendrier,
    jalons: ganttMilestones(milestones, plan.t0, plan.unite, now),
  };
}
