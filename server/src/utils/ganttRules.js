import { planningOf } from './planningRules.js';

/**
 * test.txt V2-R (2026-12-23) — the computed Gantt of a project.
 *
 * A link is end-to-start by default: an activity waits for the end of the ones it follows (`after`). DATA-21: a link can
 * also be start-to-start (`dd`: it starts once the other has started) or end-to-end (`ff`: it ends once the other has ended). An overlap is allowed but
 * shown, never hidden. The critical path is computed only when the data allow it (every activity has its window and at
 * least one link exists), in window units; otherwise it says why it is not computed. The delay is the revised or actual
 * end against the reference; nothing here writes: the reference stays intact, and a later end only suggests a revision.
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

/** The Gantt: the planning dates, the links, the overlaps, the unlifted prerequisites and the critical path. */
export function ganttOf(chrono, frozen = null) {
  const items = chrono?.items ?? [];
  const plan = planningOf(chrono, frozen);
  const path = criticalPath(items);
  const byId = new Map(items.map((i) => [i.id, i]));
  const ref = new Map((frozen?.items ?? []).map((i) => [i.id, i]));
  const activities = plan.activites.map((a) => {
    const item = byId.get(a.id);
    const [from, to] = windowOf(item);
    const after = item.after ?? [];
    // Overlap: this activity starts in or before the window where a predecessor ends. Allowed, but shown.
    const overlaps = after
      .filter((p) => kindOf(item, p) === 'fd')
      .map((p) => {
        const pw = windowOf(byId.get(p));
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
      retardFenetres: r ? to - r.to : null,
      chevauchements: overlaps,
      prerequisNonLeves: notLifted,
      critique: path.suffisant ? path.marge[a.id] === 0 : null,
      marge: path.suffisant ? path.marge[a.id] : null,
    };
  });
  // Successors worth revising: they overlap a predecessor that is itself late against its reference.
  const aReviser = activities.filter((a) => a.chevauchements.some((o) => (activities.find((x) => x.id === o.avec)?.retardFenetres ?? 0) > 0)).map((a) => a.id);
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
  };
}
