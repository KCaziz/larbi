import { HttpError } from '../utils/httpError.js';
import { isNotComputed } from './finance/contract.js';
import { journal } from './finOrganization.service.js';
import { publicDashboards } from './finBusinessDashboards.service.js';

// MES-0026, MES-0125, MES-0177 (R60-52, 23/12): an alert the person sets on any indicator of the dashboards of the
// organisation's public. The threshold is theirs — the platform never assumes a banking or regulatory threshold.
// Rules:
// - an alert fires once when its indicator crosses the threshold (« breached » goes from false to true); it does not
//   fire again while the value stays across it, and is re-armed when the value comes back;
// - an indicator that is not computed (missing data) never fires: the alert says why it was not evaluated;
// - each event keeps the value, the threshold and the version of the alert, and is acknowledged once (read by whom, when);
// - changing the threshold or the direction makes a new version and re-arms the alert.

const DIRECTIONS = ['above', 'below'];
// The user's decision (23/12): a figure older than 30 days is not fresh enough to fire an alert.
export const ALERT_MAX_DATA_AGE_DAYS = 30;
const DAY = 24 * 3600 * 1000;

// The date of the data behind a figure: an entered value is dated by the end of its month; a computed figure is
// recomputed from the records at each read, so it is dated when it was computed.
export function dataDate(answer, now = new Date()) {
  const period = answer?.saisie?.periode;
  if (period && /^\d{4}-\d{2}$/.test(period)) {
    const [y, m] = period.split('-').map(Number);
    return new Date(Date.UTC(y, m, 0, 23, 59, 59));
  }
  return answer?.calcule_le ? new Date(answer.calcule_le) : now;
}
export const dataAgeDays = (answer, now = new Date()) => Math.max(0, Math.floor((now - dataDate(answer, now)) / DAY));

// The indicators of the public's dashboards, by key: { cle, tableau, reponse }.
async function indicatorsByKey(prisma, ctx) {
  const boards = await publicDashboards(prisma, ctx, {});
  const byKey = new Map();
  for (const board of boards.tableaux ?? []) {
    for (const ind of board.indicateurs ?? []) if (!byKey.has(ind.cle)) byKey.set(ind.cle, { cle: ind.cle, tableau: board.id, reponse: ind.reponse });
  }
  return { byKey, devise: boards.devise };
}

const numeric = (answer) => (isNotComputed(answer) || typeof answer.resultat !== 'number' || !Number.isFinite(answer.resultat) ? null : answer.resultat);
export const crosses = (direction, value, threshold) => (direction === 'above' ? value > threshold : value < threshold);

function shape(alert, indicator, now) {
  const value = indicator ? numeric(indicator.reponse) : null;
  const age = indicator && value !== null ? dataAgeDays(indicator.reponse, now) : null;
  return {
    id: alert.id,
    indicateur: alert.indicatorKey,
    tableau: indicator?.tableau ?? null,
    sens: alert.direction,
    seuil: alert.threshold,
    version: alert.version,
    active: alert.active,
    franchie: alert.breached,
    valeur: value,
    unite: indicator?.reponse?.unite ?? null,
    ageDonnee: age,
    raison: !indicator ? 'indicatorUnavailable' : value === null ? 'notComputed' : age > ALERT_MAX_DATA_AGE_DAYS ? 'staleData' : null,
    evenements: (alert.events ?? []).map((e) => ({ id: e.id, valeur: e.value, seuil: e.threshold, version: e.alertVersion, declencheLe: e.triggeredAt, luLe: e.readAt, luPar: e.readById })),
  };
}

// Evaluates every active alert against the current figures: one event per crossing, re-armed when the value comes back.
async function evaluate(prisma, ctx, alerts, byKey, now) {
  const businessId = ctx.business.id;
  for (const alert of alerts) {
    if (!alert.active) continue;
    const answer = byKey.get(alert.indicatorKey)?.reponse;
    const value = numeric(answer);
    // Not computed, or data too old: nothing fires, and the alert keeps its state.
    if (value === null || dataAgeDays(answer, now) > ALERT_MAX_DATA_AGE_DAYS) continue;
    const across = crosses(alert.direction, value, alert.threshold);
    if (across && !alert.breached) {
      // The update only succeeds if nobody marked it breached in between: no double event.
      const won = await prisma.finBusinessIndicatorAlert.updateMany({ where: { id: alert.id, breached: false }, data: { breached: true } });
      if (won.count === 1) {
        const event = await prisma.finBusinessIndicatorAlertEvent.create({ data: { alertId: alert.id, businessId, value, threshold: alert.threshold, alertVersion: alert.version } });
        alert.breached = true;
        alert.events = [event, ...(alert.events ?? [])];
      }
    } else if (!across && alert.breached) {
      await prisma.finBusinessIndicatorAlert.updateMany({ where: { id: alert.id, breached: true }, data: { breached: false } });
      alert.breached = false;
    }
  }
}

const withEvents = { events: { orderBy: { triggeredAt: 'desc' }, take: 10 } };

export async function listIndicatorAlerts(prisma, ctx) {
  const { byKey, devise } = await indicatorsByKey(prisma, ctx);
  const alerts = await prisma.finBusinessIndicatorAlert.findMany({ where: { businessId: ctx.business.id }, orderBy: { createdAt: 'asc' }, include: withEvents });
  const now = new Date();
  await evaluate(prisma, ctx, alerts, byKey, now);
  const indicateurs = [...byKey.values()].map((i) => ({ cle: i.cle, tableau: i.tableau, unite: i.reponse?.unite ?? null }));
  return {
    devise,
    indicateurs,
    ageMaxJours: ALERT_MAX_DATA_AGE_DAYS,
    alertes: alerts.map((a) => shape(a, byKey.get(a.indicatorKey), now)),
    nonLues: alerts.reduce((n, a) => n + (a.events ?? []).filter((e) => !e.readAt).length, 0),
  };
}

function checkInput({ direction, threshold }) {
  if (direction !== undefined && !DIRECTIONS.includes(direction)) throw new HttpError(400, 'Unknown direction', { reason: 'direction' });
  if (threshold !== undefined && !(typeof threshold === 'number' && Number.isFinite(threshold))) throw new HttpError(400, 'Threshold required', { reason: 'threshold' });
}

export async function createIndicatorAlert(prisma, ctx, { indicatorKey, direction, threshold }) {
  checkInput({ direction, threshold });
  const { byKey } = await indicatorsByKey(prisma, ctx);
  if (!byKey.has(indicatorKey)) throw new HttpError(400, 'Not an indicator of this organisation', { reason: 'unknownIndicator' });
  const alert = await prisma.finBusinessIndicatorAlert.create({ data: { businessId: ctx.business.id, indicatorKey, direction, threshold, createdById: ctx.member.userId } });
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'indicatorAlert.created', objectType: 'indicatorAlert', objectId: alert.id, details: { indicatorKey, direction, threshold } });
  return alert;
}

async function own(prisma, ctx, id) {
  const alert = await prisma.finBusinessIndicatorAlert.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!alert) throw new HttpError(404, 'Alert not found', { reason: 'alertNotFound' });
  return alert;
}

export async function updateIndicatorAlert(prisma, ctx, id, { direction, threshold, active }) {
  checkInput({ direction, threshold });
  const alert = await own(prisma, ctx, id);
  const rule = (direction !== undefined && direction !== alert.direction) || (threshold !== undefined && threshold !== alert.threshold);
  const data = {
    ...(direction !== undefined ? { direction } : {}),
    ...(threshold !== undefined ? { threshold } : {}),
    ...(active !== undefined ? { active: Boolean(active) } : {}),
    // A new rule is a new version, evaluated from scratch.
    ...(rule ? { version: alert.version + 1, breached: false } : {}),
  };
  const updated = await prisma.finBusinessIndicatorAlert.update({ where: { id }, data });
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'indicatorAlert.updated', objectType: 'indicatorAlert', objectId: id, details: { ...data } });
  return updated;
}

export async function deleteIndicatorAlert(prisma, ctx, id) {
  await own(prisma, ctx, id);
  await prisma.finBusinessIndicatorAlert.delete({ where: { id } });
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'indicatorAlert.deleted', objectType: 'indicatorAlert', objectId: id, details: {} });
  return { supprime: true };
}

// The acknowledgement: once, by whom and when; a second one keeps the first.
export async function readIndicatorAlertEvent(prisma, ctx, id, eventId) {
  await own(prisma, ctx, id);
  const event = await prisma.finBusinessIndicatorAlertEvent.findFirst({ where: { id: eventId, alertId: id } });
  if (!event) throw new HttpError(404, 'Event not found', { reason: 'eventNotFound' });
  if (event.readAt) return event;
  return prisma.finBusinessIndicatorAlertEvent.update({ where: { id: eventId }, data: { readAt: new Date(), readById: ctx.member.userId } });
}
