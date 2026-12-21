import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { isIssuedInvoice } from './finBusinessView.service.js';

/**
 * R57-1 — ECR-0026 « Rentabilité par prestation » and ECR-0197 « Rentabilité horaire » (profession libérale).
 * What the workbook says, and what this does with it:
 *   - « contribution = recettes nettes reconnues − coûts directs » : the net revenue of a service is its invoice lines of the
 *     period, reduced by the credit notes in the same proportion as their invoice; the direct cost is the unit cost entered for
 *     the service times its volume. Nothing is guessed: a service with no cost entered shows « marge indisponible », never 0.
 *   - « heures nulles : ratio indisponible » : revenue per hour needs the time of one unit; without it there is no hourly figure.
 *   - « prestation à marge < 0 : alerte » and « marge horaire insuffisante selon cible déclarée » : both raised from the
 *     organisation's own figures. No threshold comes from us.
 * A service is an invoice line label (trimmed, case ignored): there is no separate catalogue to keep in step.
 */

const key = (label) => String(label).trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 200);
const round = (n) => Math.round(n);
const round2 = (n) => Math.round(n * 100) / 100;

export async function profitability(prisma, { business }, { from, to } = {}) {
  const end = to ? new Date(to) : new Date();
  const start = from ? new Date(from) : new Date(Date.UTC(end.getUTCFullYear(), 0, 1));
  const [documents, profiles] = await Promise.all([
    prisma.finBusinessDocument.findMany({ where: { businessId: business.id, archivedAt: null, deletedAt: null }, include: { lines: true } }),
    prisma.finBusinessServiceProfile.findMany({ where: { businessId: business.id }, orderBy: { label: 'asc' } }),
  ]);
  const credited = new Map();
  for (const d of documents) {
    if (d.docType === 'credit_note' && d.relatedId) credited.set(d.relatedId, (credited.get(d.relatedId) ?? 0) + d.amountExcl);
  }
  const byKey = new Map(profiles.map((p) => [p.labelKey, p]));
  const rows = new Map();
  for (const d of documents) {
    if (!isIssuedInvoice(d) || d.kind !== 'sale' || d.currency !== business.currency) continue;
    if (new Date(d.issuedAt) < start || new Date(d.issuedAt) > end) continue;
    const ratio = d.amountExcl > 0 ? Math.max(0, (d.amountExcl - (credited.get(d.id) ?? 0)) / d.amountExcl) : 1;
    for (const line of d.lines) {
      const k = key(line.label);
      const row = rows.get(k) ?? { label: line.label.trim(), volume: 0, revenue: 0 };
      row.volume += line.quantity;
      row.revenue += line.amount * ratio;
      rows.set(k, row);
    }
  }
  const services = [...rows.entries()]
    .map(([k, row]) => {
      const profile = byKey.get(k) ?? null;
      const revenue = round(row.revenue);
      const cost = profile?.directCost != null ? round(row.volume * profile.directCost) : null;
      const margin = cost === null ? null : revenue - cost;
      const hours = profile?.minutesPerUnit != null ? round2((row.volume * profile.minutesPerUnit) / 60) : null;
      const revenuePerHour = hours ? round(revenue / hours) : null;
      const marginPerHour = hours && margin !== null ? round(margin / hours) : null;
      return {
        id: profile?.id ?? null,
        prestation: row.label,
        volume: round2(row.volume),
        ca: revenue,
        coutDirect: cost,
        marge: margin,
        ratioMarge: margin !== null && revenue > 0 ? Math.round((margin / revenue) * 10000) / 10000 : null,
        heures: hours,
        caParHeure: revenuePerHour,
        margeParHeure: marginPerHour,
        cibleHoraire: profile?.targetHourly ?? null,
        margeNegative: margin !== null && margin < 0,
        sousCible: profile?.targetHourly != null && marginPerHour !== null && marginPerHour < profile.targetHourly,
        note: profile?.note ?? null,
        unitaire: profile ? { coutDirect: profile.directCost, minutes: profile.minutesPerUnit } : null,
      };
    })
    .sort((a, b) => b.ca - a.ca);

  const withHours = services.filter((s) => s.heures);
  const totalHours = withHours.reduce((sum, s) => sum + s.heures, 0);
  const totalRevenue = services.reduce((sum, s) => sum + s.ca, 0);
  const revenueWithHours = withHours.reduce((sum, s) => sum + s.ca, 0);
  return {
    periode: { du: start.toISOString().slice(0, 10), au: end.toISOString().slice(0, 10) },
    devise: business.currency,
    prestations: services,
    // Profiles entered for a service that has no sale in the period: kept visible so it can be corrected or removed.
    sansVente: profiles
      .filter((p) => !rows.has(p.labelKey))
      .map((p) => ({ id: p.id, prestation: p.label, unitaire: { coutDirect: p.directCost, minutes: p.minutesPerUnit }, cibleHoraire: p.targetHourly, note: p.note })),
    total: {
      ca: totalRevenue,
      marge: services.length && services.every((s) => s.marge !== null) ? services.reduce((sum, s) => sum + s.marge, 0) : null,
      coutsComplets: services.length > 0 && services.every((s) => s.coutDirect !== null),
      heures: totalHours ? round2(totalHours) : null,
      caParHeure: totalHours ? round(revenueWithHours / totalHours) : null,
      // Some revenue has no time attached: the hourly figure covers only the services whose time is known.
      heuresPartielles: services.some((s) => s.ca > 0 && !s.heures),
    },
    avertissement: 'invoiced',
  };
}

export async function saveServiceProfile(prisma, ctx, body) {
  const { business, member } = ctx;
  const labelKey = key(body.label);
  if (!labelKey) throw new HttpError(422, 'Name the service', { reason: 'labelRequired' });
  const data = {
    label: body.label.trim(),
    directCost: body.directCost ?? null,
    minutesPerUnit: body.minutesPerUnit ?? null,
    targetHourly: body.targetHourly ?? null,
    note: body.note?.trim() || null,
  };
  return prisma.$transaction(async (tx) => {
    const saved = await tx.finBusinessServiceProfile.upsert({
      where: { businessId_labelKey: { businessId: business.id, labelKey } },
      update: data,
      create: { businessId: business.id, labelKey, ...data },
    });
    await journal(tx, { businessId: business.id, actorId: member.userId, action: 'profitability.saved', objectType: 'service', objectId: saved.id, details: { label: data.label } });
    return { id: saved.id };
  });
}

export async function deleteServiceProfile(prisma, ctx, id) {
  const { business, member } = ctx;
  const row = await prisma.finBusinessServiceProfile.findFirst({ where: { id, businessId: business.id } });
  if (!row) throw new HttpError(404, 'Not found');
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessServiceProfile.delete({ where: { id } });
    await journal(tx, { businessId: business.id, actorId: member.userId, action: 'profitability.removed', objectType: 'service', objectId: id, details: { label: row.label } });
  });
  return { deleted: true };
}

