/**
 * QUESTIONS_AU_CLIENT points 10 to 13, validated by the client on 2026-12-22 — four indicators of the organisation's
 * dashboards. Each one reads data the organisation entered; a missing figure is « non calculé », never 0.
 */
const DAY = 86_400_000;
export const SPRINT_DAYS = 14;
export const SPRINTS_AVERAGED = 3;

/** 10. The declared stage, plus the label: yes or no, and its end date (4 years, 6 if renewed). */
export function stageAndLabel(stage, label) {
  return { stade: stage ?? null, label: label ? { actif: label.actif, finLe: label.finLe } : { actif: false, finLe: null }, calcule: stage !== null && stage !== undefined };
}

/**
 * 11. A prospect is a contact recorded as « prospect »; it is converted at its first issued invoice. The rate is the prospects
 * created in the period that were converted, divided by the prospects created in the period.
 * `prospects`: [{ id, prospectAt }]; `firstInvoiceOf`: Map(contactId → date of its first issued invoice).
 */
export function prospectConversion(prospects, firstInvoiceOf, from, to) {
  const inPeriod = prospects.filter((p) => p.prospectAt && p.prospectAt >= from && p.prospectAt <= to);
  const converted = inPeriod.filter((p) => {
    const first = firstInvoiceOf.get(p.id);
    return first && first >= p.prospectAt;
  });
  return { prospects: inPeriod.length, convertis: converted.length, taux: inPeriod.length === 0 ? null : converted.length / inPeriod.length };
}

/** 12. The share of the action plan's steps that are done; a cancelled step is not counted. */
export function pilotProgress(actions) {
  const counted = actions.filter((a) => a.status !== 'cancelled');
  const done = counted.filter((a) => a.status === 'done').length;
  return { terminees: done, total: counted.length, taux: counted.length === 0 ? null : done / counted.length };
}

/**
 * 13. A sprint is a period of 2 weeks ending today, then the one before, and so on. The velocity is the number of steps done
 * in each of the last 3 sprints, averaged. A sprint that started before the organisation existed is not counted; with no
 * full sprint behind it, the velocity is « non calculé ».
 */
export function sprintVelocity(doneDates, now, since) {
  const sprints = [];
  for (let i = 0; i < SPRINTS_AVERAGED; i += 1) {
    const end = new Date(now.getTime() - i * SPRINT_DAYS * DAY);
    const start = new Date(end.getTime() - SPRINT_DAYS * DAY);
    if (since && start < since) break;
    sprints.push({ du: start.toISOString().slice(0, 10), au: end.toISOString().slice(0, 10), terminees: doneDates.filter((d) => d > start && d <= end).length });
  }
  const velocity = sprints.length === 0 ? null : sprints.reduce((s, x) => s + x.terminees, 0) / sprints.length;
  return { sprints, velocite: velocity === null ? null : Math.round(velocity * 100) / 100 };
}

/**
 * 12 and 13 on a project: the tasks are the steps and their weight the points. The progression is the accepted points over
 * all the points; the velocity is the points accepted in each of the last 3 sprints of 2 weeks, averaged.
 */
export function projectTaskIndicators(tasks, now, since) {
  const total = tasks.reduce((s, x) => s + (x.weight ?? 1), 0);
  const accepted = tasks.filter((x) => x.status === 'accepted');
  const done = accepted.reduce((s, x) => s + (x.weight ?? 1), 0);
  const sprints = [];
  for (let i = 0; i < SPRINTS_AVERAGED; i += 1) {
    const end = new Date(now.getTime() - i * SPRINT_DAYS * DAY);
    const start = new Date(end.getTime() - SPRINT_DAYS * DAY);
    if (since && start < since) break;
    const points = accepted.filter((x) => x.acceptedAt && x.acceptedAt > start && x.acceptedAt <= end).reduce((s, x) => s + (x.weight ?? 1), 0);
    sprints.push({ du: start.toISOString().slice(0, 10), au: end.toISOString().slice(0, 10), points });
  }
  const r2 = (x) => Math.round(x * 100) / 100;
  return {
    progression: { acceptes: r2(done), total: r2(total), taux: total === 0 ? null : done / total },
    velocite: { sprints, points: sprints.length === 0 ? null : r2(sprints.reduce((s, x) => s + x.points, 0) / sprints.length) },
  };
}
