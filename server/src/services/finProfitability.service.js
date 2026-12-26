import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { isIssuedInvoice } from './finBusinessView.service.js';
import { runFormula } from './finFormulas.js';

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

/**
 * Point 19 (24/12): the fixed costs of the period (loyer, assurance…) tied to no service are shared between the services.
 * The key is the revenue of each service (default) or its direct cost, at the person's choice. The shares are whole minor
 * units and ALWAYS add up to the fixed costs (the largest remainders take the last units). Nothing is shared when the costs
 * are not declared, when a service has no direct cost for a share by cost, or when the base is empty: the reason says so and
 * no share is ever 0 by default. The result after fixed costs is the margin minus the share.
 */
export function allocateFixedCosts(services, fixedCosts, key = 'ca') {
  const none = (raison) => ({ cle: key, fraisFixes: fixedCosts ?? null, raison, parts: null });
  if (fixedCosts === undefined || fixedCosts === null) return none('noFixedCosts');
  if (services.length === 0) return none('noService');
  const base = services.map((s) => (key === 'coutDirect' ? s.coutDirect : s.ca));
  if (base.some((b) => b === null || b === undefined)) return none('costsMissing');
  const total = base.reduce((sum, b) => sum + b, 0);
  if (!(total > 0)) return none('noBase');
  const exact = base.map((b) => (fixedCosts * b) / total);
  const parts = exact.map(Math.floor);
  let left = fixedCosts - parts.reduce((sum, p) => sum + p, 0);
  [...exact.keys()]
    .sort((a, b) => exact[b] - Math.floor(exact[b]) - (exact[a] - Math.floor(exact[a])) || a - b)
    .forEach((i) => {
      if (left > 0) {
        parts[i] += 1;
        left -= 1;
      }
    });
  return { cle: key, fraisFixes: fixedCosts, raison: null, parts };
}

export async function profitability(prisma, { business }, { from, to, availableHours, fixedCosts, targetContribution, allocationKey } = {}) {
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
  // Point 14 of the client: the purchase lines attached to a service, invoiced in the period (credit notes deducted in proportion).
  const attached = new Map();
  for (const d of documents) {
    if (!isIssuedInvoice(d) || d.kind !== 'purchase' || d.currency !== business.currency) continue;
    if (new Date(d.issuedAt) < start || new Date(d.issuedAt) > end) continue;
    const ratio = d.amountExcl > 0 ? Math.max(0, (d.amountExcl - (credited.get(d.id) ?? 0)) / d.amountExcl) : 1;
    for (const line of d.lines) if (line.serviceProfileId) attached.set(line.serviceProfileId, (attached.get(line.serviceProfileId) ?? 0) + line.amount * ratio);
  }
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
      // Attached purchases replace the hand-entered unit cost for the period (never both: the same cost would count twice).
      const purchases = profile && attached.has(profile.id) ? round(attached.get(profile.id)) : null;
      const cost = purchases !== null ? purchases : profile?.directCost != null ? round(row.volume * profile.directCost) : null;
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
        sourceCout: cost === null ? null : purchases !== null ? 'achats' : 'saisie',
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

  const sharing = allocateFixedCosts(services, fixedCosts, allocationKey ?? 'ca');
  services.forEach((s, i) => {
    s.fraisFixes = sharing.parts ? sharing.parts[i] : null;
    s.resultatApresFraisFixes = sharing.parts && s.marge !== null ? s.marge - sharing.parts[i] : null;
    // « Coût total chargé » (workbook case): direct cost plus the share of fixed costs.
    s.coutComplet = sharing.parts && s.coutDirect !== null ? s.coutDirect + sharing.parts[i] : null;
  });

  const withHours = services.filter((s) => s.heures);
  const totalHours = withHours.reduce((sum, s) => sum + s.heures, 0);
  const totalRevenue = services.reduce((sum, s) => sum + s.ca, 0);
  const revenueWithHours = withHours.reduce((sum, s) => sum + s.ca, 0);
  const allCosts = services.length > 0 && services.every((s) => s.coutDirect !== null);
  const hourly = hourlyView({
    totalHours,
    totalRevenue: revenueWithHours,
    directCosts: allCosts ? services.reduce((sum, s) => sum + s.coutDirect, 0) : null,
    partial: services.some((s) => s.ca > 0 && !s.heures),
    availableHours,
    fixedCosts,
    targetContribution,
  });
  return {
    periode: { du: start.toISOString().slice(0, 10), au: end.toISOString().slice(0, 10) },
    devise: business.currency,
    prestations: services,
    repartition: { cle: sharing.cle, fraisFixes: sharing.fraisFixes, raison: sharing.raison },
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
    horaire: hourly,
    avertissement: 'invoiced',
  };
}

/**
 * ECR-0197 « Rentabilité horaire » — the two formulas the workbook attaches to this screen, run on the person's own figures:
 *   - CAL-0161 taux d'occupation facturable = heures facturées ÷ heures disponibles (hours available are declared, never guessed);
 *   - CAL-0105 tarif minimum d'équilibre = (coûts directs + frais fixes + contribution cible) ÷ heures facturables.
 * Each stays « null » with the reason when an input is missing; fixed costs and target contribution are declared for the
 * period (0 is a valid declaration, an empty field is not). With revenue whose time is unknown, the minimum rate is not
 * computed: the costs would cover more work than the hours do.
 */
function hourlyView({ totalHours, totalRevenue, directCosts, partial, availableHours, fixedCosts, targetContribution }) {
  const billed = totalHours ? round2(totalHours) : null;
  const occupancy = runFormula('CAL-0161', { heuresFacturables: billed ?? undefined, heuresDisponibles: availableHours > 0 ? availableHours : undefined });
  let minimumRate = null;
  let minimumReason = null;
  if (billed === null) minimumReason = 'noHours';
  else if (partial) minimumReason = 'hoursPartial';
  else if (directCosts === null) minimumReason = 'costsMissing';
  else if (fixedCosts === undefined || targetContribution === undefined) minimumReason = 'inputsMissing';
  else {
    minimumRate = runFormula('CAL-0105', {
      coutDirectUnitaire: directCosts,
      fraisIndirectsParUnite: fixedCosts,
      contributionCible: targetContribution,
      unitesTarifaires: billed,
    });
  }
  const minimum = minimumRate?.resultat == null ? null : round(minimumRate.resultat);
  const actual = billed ? round(totalRevenue / billed) : null;
  return {
    heuresFacturees: billed,
    heuresDisponibles: availableHours > 0 ? availableHours : null,
    tauxOccupation: occupancy.resultat,
    tarifMinimum: minimum,
    tarifMinimumRaison: minimum === null ? minimumReason ?? 'notComputable' : null,
    tarifReel: actual,
    sousTarifMinimum: minimum !== null && actual !== null && actual < minimum,
    formules: ['CAL-0161', 'CAL-0105'],
  };
}

const PROFILE_FIELDS = ['label', 'directCost', 'minutesPerUnit', 'targetHourly', 'note'];

/** The versions of a service of the catalogue: the current values and each earlier one, newest first. */
export async function serviceProfileHistory(prisma, { business }, id) {
  const row = await prisma.finBusinessServiceProfile.findFirst({ where: { id, businessId: business.id } });
  if (!row) throw new HttpError(404, 'Service not found', { reason: 'serviceNotFound' });
  const current = { version: row.version, at: row.updatedAt.toISOString().slice(0, 10), by: null, values: Object.fromEntries(PROFILE_FIELDS.map((k) => [k, row[k] ?? null])), current: true };
  return { id: row.id, prestation: row.label, versions: [current, ...[...(row.history ?? [])].reverse()] };
}

export async function saveServiceProfile(prisma, ctx, body, now = new Date()) {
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
    // TST-00085, TST-00140: a change of a value keeps the previous version (values, date, author); a save that changes nothing makes none.
    const before = await tx.finBusinessServiceProfile.findUnique({ where: { businessId_labelKey: { businessId: business.id, labelKey } } });
    const changed = before && PROFILE_FIELDS.some((k) => (before[k] ?? null) !== (data[k] ?? null));
    const versioned = changed
      ? { version: before.version + 1, history: [...(before.history ?? []), { version: before.version, at: now.toISOString().slice(0, 10), by: member.userId, values: Object.fromEntries(PROFILE_FIELDS.map((k) => [k, before[k] ?? null])) }] }
      : {};
    const saved = await tx.finBusinessServiceProfile.upsert({
      where: { businessId_labelKey: { businessId: business.id, labelKey } },
      update: { ...data, ...versioned },
      create: { businessId: business.id, labelKey, ...data },
    });
    await journal(tx, { businessId: business.id, actorId: member.userId, action: 'profitability.saved', objectType: 'service', objectId: saved.id, details: { label: data.label } });
    return { id: saved.id };
  });
}

/** Point 14: the purchase lines of the period, each with the service it is attached to (or none). */
export async function purchaseLines(prisma, { business }, { from, to } = {}) {
  const end = to ? new Date(to) : new Date();
  const start = from ? new Date(from) : new Date(Date.UTC(end.getUTCFullYear(), 0, 1));
  const documents = await prisma.finBusinessDocument.findMany({
    where: { businessId: business.id, kind: 'purchase', archivedAt: null, deletedAt: null, issuedAt: { gte: start, lte: end } },
    include: { lines: { orderBy: { position: 'asc' } }, contact: { select: { name: true } } },
    orderBy: { issuedAt: 'desc' },
  });
  return {
    periode: { du: start.toISOString().slice(0, 10), au: end.toISOString().slice(0, 10) },
    lignes: documents
      .filter((d) => isIssuedInvoice(d))
      .flatMap((d) => d.lines.map((l) => ({ id: l.id, document: d.number ?? d.label, fournisseur: d.contact?.name ?? null, date: d.issuedAt, libelle: l.label, montant: l.amount, devise: d.currency, prestationId: l.serviceProfileId ?? null }))),
  };
}

/** Point 14: attach a purchase line to a service of the organisation, or detach it (`serviceProfileId: null`). */
export async function attachPurchaseLine(prisma, ctx, lineId, { serviceProfileId }) {
  const { business, member } = ctx;
  const line = await prisma.finBusinessDocumentLine.findFirst({ where: { id: lineId, document: { businessId: business.id, kind: 'purchase', deletedAt: null } } });
  if (!line) throw new HttpError(404, 'Purchase line not found', { reason: 'lineNotFound' });
  if (serviceProfileId && !(await prisma.finBusinessServiceProfile.findFirst({ where: { id: serviceProfileId, businessId: business.id } }))) {
    throw new HttpError(404, 'Service not found', { reason: 'serviceNotFound' });
  }
  return prisma.$transaction(async (tx) => {
    await tx.finBusinessDocumentLine.update({ where: { id: lineId }, data: { serviceProfileId: serviceProfileId ?? null } });
    await journal(tx, { businessId: business.id, actorId: member.userId, action: 'profitability.purchaseAttached', objectType: 'documentLine', objectId: lineId, details: { serviceProfileId: serviceProfileId ?? null } });
    return { id: lineId, prestationId: serviceProfileId ?? null };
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

/**
 * R60-21 — MES-0044 « Calcul tarif minimum d'équilibre » on the quote: each line whose label is a declared service gets its
 * minimum rate per unit, CAL-0105 = (direct cost + indirect costs + target contribution) ÷ expected units. The indirect costs,
 * the contribution and the units are what the person types for this quote; a missing one, or a service with no direct cost
 * declared, gives « non calculé » with its reason, never 0.
 */
export async function minimumRates(prisma, { business }, { prestations, fraisIndirects, contributionCible, unites }) {
  const profiles = await prisma.finBusinessServiceProfile.findMany({ where: { businessId: business.id, labelKey: { in: prestations.map(key) } } });
  const byKey = new Map(profiles.map((p) => [p.labelKey, p]));
  return {
    prestations: prestations.map((label) => {
      const profile = byKey.get(key(label)) ?? null;
      let reason = null;
      if (!profile) reason = 'noProfile';
      else if (profile.directCost == null) reason = 'costMissing';
      else if (fraisIndirects == null || contributionCible == null || !(unites > 0)) reason = 'inputsMissing';
      const result = reason ? null : runFormula('CAL-0105', { coutDirectUnitaire: profile.directCost, fraisIndirectsParUnite: fraisIndirects, contributionCible, unitesTarifaires: unites });
      const minimum = result?.resultat == null ? null : round(result.resultat);
      return { prestation: label, tarifMinimum: minimum, raison: minimum === null ? reason ?? 'notComputable' : null, formule: 'CAL-0105' };
    }),
  };
}

