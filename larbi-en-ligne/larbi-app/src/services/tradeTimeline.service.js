import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { GUARANTEE_TIMELINES, TIMELINE, TIMELINE_STATUSES, TIMELINE_WEEKS } from '../constants/tradeTimeline.js';

/**
 * R61-22 (2026-12-26) — the client's sheet « Chronogrammes » (PL-001 to PL-052) on one international-trade file.
 *   - week 0 (J0) is the day the file was qualified; each activity has its indicative window, from its first to its last
 *     week (S1 to S8). The legal and contractual dates stay the clocks of the file: the weeks are never a deadline;
 *   - the activities shown are those of the file's circuit, plus GSE for a guarantee issued, GRE for one received and GAP
 *     once a call is received;
 *   - an activity is « à planifier » until someone moves it; « bloqué » states its reason; an activity whose window is over
 *     and that is not accepted is « hors fenêtre »;
 *   - the four counts are the ones the sheet puts at its top.
 */
const DAY = 86_400_000;
const iso = (d) => new Date(d).toISOString().slice(0, 10);

/** The circuits whose activities apply to this file. */
export function timelineCircuits(circuit, guarantees = []) {
  const list = circuit ? [circuit] : [];
  if (guarantees.some((g) => g.direction === 'issued')) list.push(GUARANTEE_TIMELINES.issued);
  if (guarantees.some((g) => g.direction === 'received')) list.push(GUARANTEE_TIMELINES.received);
  if (guarantees.some((g) => (g.calls?.length ?? 0) > 0)) list.push(GUARANTEE_TIMELINES.call);
  return list;
}

/** PURE: the planning of a file from its opening day, its circuits and the statuses recorded. */
export function timelineOf({ openedAt, circuits, steps = [], now = new Date() }) {
  if (!openedAt || circuits.length === 0) return null;
  const start = new Date(`${iso(openedAt)}T00:00:00.000Z`).getTime();
  const byId = new Map(steps.map((s) => [s.activity, s]));
  const activites = TIMELINE.filter((a) => circuits.includes(a.circuit)).map((a) => {
    const step = byId.get(a.id);
    const statut = step?.status ?? 'planned';
    const du = iso(start + a.debut * 7 * DAY);
    // The last week ends the day before the next one starts.
    const au = iso(start + (a.fin + 1) * 7 * DAY - DAY);
    const horsFenetre = statut !== 'accepted' && iso(now) > au;
    return { id: a.id, circuit: a.circuit, debut: a.debut, fin: a.fin, responsables: a.responsables, du, au, statut, motif: step?.note ?? null, misAJourLe: step?.updatedAt ?? null, horsFenetre };
  });
  const count = (s) => activites.filter((a) => a.statut === s).length;
  return {
    ouverture: iso(openedAt),
    semaines: TIMELINE_WEEKS,
    semaineCourante: Math.floor((new Date(now).getTime() - start) / (7 * DAY)),
    activites,
    compteurs: { planned: count('planned'), in_progress: count('in_progress'), accepted: count('accepted'), blocked: count('blocked'), horsFenetre: activites.filter((a) => a.horsFenetre).length },
  };
}

/** Reads what the planning needs for one operation (already checked to be this organisation's). */
export async function timelineView(prisma, operation, now = new Date()) {
  if (!operation.circuit) return null;
  const [steps, guarantees] = await Promise.all([
    prisma.finTradeTimelineStep.findMany({ where: { operationId: operation.id } }),
    prisma.finTradeGuarantee.findMany({ where: { operationId: operation.id }, select: { direction: true, calls: { select: { id: true } } } }),
  ]);
  return timelineOf({ openedAt: operation.qualifiedAt ?? operation.createdAt, circuits: timelineCircuits(operation.circuit, guarantees), steps, now });
}

/** Moves one activity of the planning. A blocked activity states its reason. */
export async function setTimelineStep(prisma, ctx, operation, activity, { status, note = null }) {
  if (!TIMELINE_STATUSES.includes(status)) throw new HttpError(422, 'Unknown status', { reason: 'timelineStatus' });
  const guarantees = await prisma.finTradeGuarantee.findMany({ where: { operationId: operation.id }, select: { direction: true, calls: { select: { id: true } } } });
  const def = TIMELINE.find((a) => a.id === activity);
  if (!def || !timelineCircuits(operation.circuit, guarantees).includes(def.circuit)) {
    throw new HttpError(404, 'This activity is not in the planning of this file', { reason: 'timelineActivity' });
  }
  const reason = typeof note === 'string' && note.trim() ? note.trim().slice(0, 300) : null;
  if (status === 'blocked' && !reason) throw new HttpError(422, 'A blocked activity states its reason', { reason: 'timelineReason' });
  const actorId = ctx.member?.userId ?? null;
  return prisma.$transaction(async (tx) => {
    const row = await tx.finTradeTimelineStep.upsert({
      where: { operationId_activity: { operationId: operation.id, activity } },
      create: { operationId: operation.id, activity, status, note: reason, updatedById: actorId },
      update: { status, note: reason, updatedById: actorId },
    });
    await journal(tx, { businessId: ctx.business.id, actorId, action: 'trade.timelineMoved', objectType: 'operation', objectId: operation.id, details: { activity, status } });
    return { id: row.activity, statut: row.status, motif: row.note, misAJourLe: row.updatedAt };
  });
}
