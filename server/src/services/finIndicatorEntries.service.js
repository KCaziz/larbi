import { dashboardsOf } from '../constants/finDashboards.js';
import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';

// test.txt I.8 (2026-12-16), the client: « oui » to the data the indicators still lack — « temps passé, coûts
// d'acquisition clients, nombre de voyages, rapatriement, apurement, délais et coûts de règlement, cadence, goulots,
// énergie, maintenance, pièces manquantes ». An indicator of the organisation's dashboards that the platform does not
// compute receives a dated value, entered by the organisation, one per month, with its note and its proof. The
// dashboard shows the latest one and says it was entered, not computed (« aucune règle non validée ne déclenche un
// calcul opposable »). A computed indicator is never overwritten by an entry.

export const ENTRY_UNITS = ['money', 'ratio', 'nombre', 'jours', 'mois'];

/** The indicators of the public's dashboards the platform does not compute: the only ones that take an entry. */
export function enterableKeys(publicKey) {
  return [...new Set(dashboardsOf(publicKey).flatMap((board) => board.indicateurs.filter((i) => !i.source).map((i) => i.cle)))];
}

const monthOf = (period) => new Date(`${period}-01T00:00:00Z`);
const periodOf = (date) => new Date(date).toISOString().slice(0, 7);

function present(row) {
  return { id: row.id, cle: row.key, periode: periodOf(row.period), valeur: row.value, unite: row.unit, note: row.note, preuve: row.proof, saisiLe: row.updatedAt };
}

export async function listIndicatorEntries(prisma, ctx) {
  const rows = await prisma.finBusinessIndicatorEntry.findMany({ where: { businessId: ctx.business.id }, orderBy: [{ key: 'asc' }, { period: 'desc' }] });
  return { cles: enterableKeys(ctx.business.publicKey), saisies: rows.map(present) };
}

/** The latest entry of each indicator, for the dashboards. */
export async function latestEntries(prisma, businessId) {
  const rows = await prisma.finBusinessIndicatorEntry.findMany({ where: { businessId }, orderBy: [{ period: 'desc' }, { updatedAt: 'desc' }] });
  const latest = new Map();
  for (const row of rows) if (!latest.has(row.key)) latest.set(row.key, row);
  return latest;
}

/** An entry made, changed, or removed (valeur null). Money comes in currency units and is kept in cents. */
export async function saveIndicatorEntry(prisma, ctx, body) {
  if (!enterableKeys(ctx.business.publicKey).includes(body.cle)) throw new HttpError(422, 'This indicator is computed, or not one of the organisation', { reason: 'notEnterable' });
  const where = { businessId_key_period: { businessId: ctx.business.id, key: body.cle, period: monthOf(body.periode) } };
  const current = await prisma.finBusinessIndicatorEntry.findUnique({ where });
  if (body.valeur === null) {
    if (!current) throw new HttpError(404, 'No entry for this month', { reason: 'entryNotFound' });
    await prisma.$transaction(async (tx) => {
      await tx.finBusinessIndicatorEntry.delete({ where });
      await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'indicators.entryRemoved', objectType: 'indicatorEntry', objectId: current.id, details: { cle: body.cle, periode: body.periode } });
    });
    return listIndicatorEntries(prisma, ctx);
  }
  const value = body.unite === 'money' ? Math.round(body.valeur * 100) : body.unite === 'ratio' ? body.valeur / 100 : body.valeur;
  const data = { value, unit: body.unite, note: body.note ?? null, proof: body.preuve ?? null };
  await prisma.$transaction(async (tx) => {
    const saved = current
      ? await tx.finBusinessIndicatorEntry.update({ where, data })
      : await tx.finBusinessIndicatorEntry.create({ data: { businessId: ctx.business.id, key: body.cle, period: monthOf(body.periode), createdById: ctx.member.userId, ...data } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: current ? 'indicators.entryChanged' : 'indicators.entryAdded', objectType: 'indicatorEntry', objectId: saved.id, details: { cle: body.cle, periode: body.periode, unite: body.unite } });
  });
  return listIndicatorEntries(prisma, ctx);
}

/** What an entered indicator answers on the dashboard: the latest value, said to be entered. */
export function enteredAnswer(row, currency) {
  return {
    resultat: row.value,
    unite: row.unit === 'money' ? currency : row.unit,
    formule_id: 'SAISIE',
    formule_version: 1,
    entrees_snapshot: { periode: periodOf(row.period), note: row.note ?? null, preuve: row.proof ?? null },
    calcule_le: new Date(row.updatedAt).toISOString(),
    avertissements: [`Valeur saisie par l'organisation pour ${periodOf(row.period)}, non calculée par la plateforme.`],
    saisie: { periode: periodOf(row.period), note: row.note ?? null, preuve: row.proof ?? null },
  };
}
