import { HttpError } from '../utils/httpError.js';
import { createNotification } from './finNotification.service.js';
import { spaceOf } from './finPartnerPortal.service.js';

// ECR-0143 (2026-12-07) « Gérer les offres et places attribuées » (Institution).
//   Entrées : offre, nombre de places, dates, contrat, responsable.
//   Actions : acheter service ; attribuer places ; voir factures.
//   Résultats : droits d'usage et facturation institutionnelle.
//   Règle : « achat de modules séparé de la permission aux données individuelles » — buying places gives no
//   access to a learner's data: a learner still accepts the invitation in their own account (consent), and
//   the institution keeps seeing aggregates only.
//   États : aucune donnée → « Acheter service » et une aide ; quota atteint → refus ou demande d'extension
//   (NOT-00143) ; modifié ailleurs → 409.
// DEFAULTS (to validate): the offers and their prices are the administrator's (never invented); the rights
// open when the administrator records the payment, from the start date for the offer's duration; an
// extension is a new purchase of the same offer, from today; a cohort with places takes them, one per
// learner who accepts; a cohort without places keeps the licences of the space; the institution's members
// are notified when a cohort's quota is reached; invoice numbers INS-<year>-<0001>.

export const PURCHASE_STATUSES = ['invoiced', 'paid', 'cancelled'];
const startOfDay = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const addMonths = (date, months) => {
  const d = new Date(date);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d;
};
const inForce = (p, now = new Date()) => p.status === 'paid' && new Date(p.startsAt) <= now && now < new Date(p.endsAt);

async function log(tx, spaceId, actorId, action, objectId, details = null) {
  await tx.finInstitutionLog.create({ data: { spaceId, actorId, action, objectId, details: { event: 'abonnement.modification.validee.v1', ...(details ?? {}) } } });
}

/** The places a cohort holds now (paid purchases in force) and how many learners took one. */
export async function cohortPlaces(prisma, cohortId, now = new Date()) {
  const allocations = await prisma.finInstitutionAllocation.findMany({ where: { cohortId, purchase: { status: { not: 'cancelled' } } }, include: { purchase: true } });
  if (!allocations.length) return null;
  const places = allocations.filter((a) => inForce(a.purchase, now)).reduce((n, a) => n + a.places, 0);
  const taken = await prisma.finPartnerCohortMember.count({ where: { cohortId, status: 'active', userId: { not: null } } });
  return { places, taken };
}

/** Called when a learner accepts: refused when the cohort's places are all taken; the institution is told. */
export async function assertCohortPlace(prisma, cohort, space) {
  const state = await cohortPlaces(prisma, cohort.id);
  if (!state || state.taken < state.places) return;
  // Places given but not yet paid (or no longer in force): refused, but no quota was reached.
  const members = state.places > 0 ? await prisma.finPartnerSpaceMember.findMany({ where: { spaceId: space.id, role: { not: 'trainer' } }, select: { userId: true } }) : [];
  for (const { userId } of members) {
    // One notice per cohort and level of places: buying more makes a new quota a new fact.
    await createNotification(prisma, userId, { type: 'seats_quota', params: { institution: space.name, cohort: cohort.name, places: state.places }, link: '/partenaire', referenceId: `${cohort.id}:${state.places}` });
  }
  throw new HttpError(409, 'No place left', { reason: 'noLicenceLeft' });
}

function purchaseView(p, now) {
  const allocated = p.allocations.reduce((n, a) => n + a.places, 0);
  return {
    id: p.id,
    facture: p.invoiceNumber,
    offre: p.offerName,
    offreId: p.offerId,
    nature: p.kind,
    prolonge: p.extendsId,
    places: p.places,
    prixUnitaire: p.unitAmount,
    montant: p.amount,
    devise: p.currency,
    debut: p.startsAt,
    fin: p.endsAt,
    contrat: p.contractRef,
    responsable: p.responsible,
    statut: p.status,
    enVigueur: inForce(p, now),
    expire: p.status === 'paid' && now >= new Date(p.endsAt),
    payeeLe: p.paidAt,
    annuleeLe: p.cancelledAt,
    motifAnnulation: p.cancelNote,
    attribuees: allocated,
    libres: p.places - allocated,
    attributions: p.allocations.map((a) => ({ id: a.id, cohorteId: a.cohortId, cohorte: a.cohort.name, places: a.places })),
    version: p.version,
    emiseLe: p.createdAt,
  };
}

const include = { allocations: { include: { cohort: { select: { name: true } } }, orderBy: { createdAt: 'asc' } } };

/** « Voir factures » and the rights in force: the offers on sale, the purchases, the places per cohort. */
export async function seatsView(prisma, user, spaceId, now = new Date()) {
  const space = await spaceOf(prisma, user, spaceId, 'institution');
  const [offers, purchases, cohorts, logs] = await Promise.all([
    prisma.finInstitutionOffer.findMany({ where: { active: true }, orderBy: { name: 'asc' } }),
    prisma.finInstitutionPurchase.findMany({ where: { spaceId }, include, orderBy: { createdAt: 'desc' } }),
    prisma.finPartnerCohort.findMany({ where: { program: { spaceId } }, include: { program: { select: { name: true } } }, orderBy: { createdAt: 'asc' } }),
    prisma.finInstitutionLog.findMany({ where: { spaceId }, orderBy: { createdAt: 'desc' }, take: 20 }),
  ]);
  const rows = purchases.map((p) => purchaseView(p, now));
  const live = rows.filter((p) => p.enVigueur);
  const perCohort = [];
  for (const c of cohorts) {
    const state = await cohortPlaces(prisma, c.id, now);
    perCohort.push({ id: c.id, nom: c.name, programme: c.program.name, places: state?.places ?? null, occupees: state?.taken ?? null, complet: Boolean(state) && state.taken >= state.places });
  }
  return {
    espace: { id: space.id, nom: space.name },
    offres: offers.map((o) => ({ id: o.id, nom: o.name, description: o.description, prixUnitaire: o.unitAmount, devise: o.currency, dureeMois: o.durationMonths })),
    synthese: {
      placesEnVigueur: live.reduce((n, p) => n + p.places, 0),
      attribuees: live.reduce((n, p) => n + p.attribuees, 0),
      occupees: perCohort.reduce((n, c) => n + (c.occupees ?? 0), 0),
      aRegler: rows.filter((p) => p.statut === 'invoiced').length,
      cohortesCompletes: perCohort.filter((c) => c.complet).length,
    },
    achats: rows,
    cohortes: perCohort,
    journal: logs.map((l) => ({ id: l.id, action: l.action, objet: l.objectId, details: l.details, le: l.createdAt })),
  };
}

async function nextInvoiceNumber(tx, now) {
  const year = now.getUTCFullYear();
  const prefix = `INS-${year}-`;
  const last = await tx.finInstitutionPurchase.findFirst({ where: { invoiceNumber: { startsWith: prefix } }, orderBy: { invoiceNumber: 'desc' }, select: { invoiceNumber: true } });
  const n = last ? Number(last.invoiceNumber.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(n).padStart(4, '0')}`;
}

/** « Acheter service »: an invoice of the offer's price × places; the rights open once it is paid. */
export async function buySeats(prisma, user, spaceId, body, now = new Date()) {
  const space = await spaceOf(prisma, user, spaceId, 'institution');
  const offer = await prisma.finInstitutionOffer.findUnique({ where: { id: body.offerId } });
  if (!offer) throw new HttpError(404, 'Offer not found', { reason: 'offerNotFound' });
  if (!offer.active) throw new HttpError(422, 'Offer not on sale', { reason: 'offerInactive' });
  let extended = null;
  if (body.extendsId) {
    extended = await prisma.finInstitutionPurchase.findFirst({ where: { id: body.extendsId, spaceId } });
    if (!extended || extended.status === 'cancelled') throw new HttpError(404, 'Purchase not found', { reason: 'purchaseNotFound' });
  }
  const startsAt = body.startsAt ? new Date(body.startsAt) : startOfDay(now);
  if (startsAt < startOfDay(now)) throw new HttpError(422, 'Starts in the past', { reason: 'startInPast' });
  const endsAt = addMonths(startsAt, offer.durationMonths);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const purchase = await tx.finInstitutionPurchase.create({
          data: {
            spaceId,
            offerId: offer.id,
            offerName: offer.name,
            unitAmount: offer.unitAmount,
            currency: offer.currency,
            places: body.places,
            amount: offer.unitAmount * body.places,
            startsAt,
            endsAt,
            contractRef: body.contractRef,
            responsible: body.responsible,
            kind: extended ? 'extension' : 'purchase',
            extendsId: extended?.id ?? null,
            invoiceNumber: await nextInvoiceNumber(tx, now),
            createdById: user.id,
          },
          include,
        });
        await log(tx, space.id, user.id, extended ? 'seats.extension' : 'seats.purchase', purchase.id, { invoice: purchase.invoiceNumber, places: purchase.places });
        return purchaseView(purchase, now);
      });
    } catch (err) {
      // Two purchases at the same moment drew the same number: draw again.
      if (err?.code !== 'P2002' || attempt === 2) throw err;
    }
  }
  return null;
}

/** « Attribuer places »: give places of a purchase to a cohort (set the number; 0 takes them back). */
export async function allocateSeats(prisma, user, spaceId, purchaseId, body) {
  await spaceOf(prisma, user, spaceId, 'institution');
  const purchase = await prisma.finInstitutionPurchase.findFirst({ where: { id: purchaseId, spaceId }, include });
  if (!purchase) throw new HttpError(404, 'Purchase not found', { reason: 'purchaseNotFound' });
  if (purchase.status === 'cancelled') throw new HttpError(409, 'Purchase cancelled', { reason: 'purchaseCancelled' });
  if (body.version !== purchase.version) throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict' });
  const cohort = await prisma.finPartnerCohort.findFirst({ where: { id: body.cohortId, program: { spaceId } } });
  if (!cohort) throw new HttpError(404, 'Cohort not found', { reason: 'cohortNotFound' });
  const others = purchase.allocations.filter((a) => a.cohortId !== cohort.id).reduce((n, a) => n + a.places, 0);
  const free = purchase.places - others;
  if (body.places > free) throw new HttpError(422, 'Quota reached', { reason: 'quotaReached', count: free });
  // Never fewer places than learners already in: they keep theirs.
  if (inForce(purchase)) {
    const live = await prisma.finInstitutionAllocation.findMany({ where: { cohortId: cohort.id, purchaseId: { not: purchaseId } }, include: { purchase: true } });
    const after = live.filter((a) => inForce(a.purchase)).reduce((n, a) => n + a.places, 0) + body.places;
    const taken = await prisma.finPartnerCohortMember.count({ where: { cohortId: cohort.id, status: 'active', userId: { not: null } } });
    if (after < taken) throw new HttpError(422, 'Learners hold these places', { reason: 'placesTaken', count: taken });
  }
  return prisma.$transaction(async (tx) => {
    if (body.places === 0) await tx.finInstitutionAllocation.deleteMany({ where: { purchaseId, cohortId: cohort.id } });
    else await tx.finInstitutionAllocation.upsert({ where: { purchaseId_cohortId: { purchaseId, cohortId: cohort.id } }, update: { places: body.places }, create: { purchaseId, cohortId: cohort.id, places: body.places } });
    const updated = await tx.finInstitutionPurchase.update({ where: { id: purchaseId }, data: { version: { increment: 1 } }, include });
    await log(tx, spaceId, user.id, 'seats.allocated', purchaseId, { cohort: cohort.name, places: body.places });
    return purchaseView(updated, new Date());
  });
}

// ---- administration: the catalogue and the payments --------------------------------------------

export const adminListSeatOffers = (prisma) => prisma.finInstitutionOffer.findMany({ orderBy: [{ active: 'desc' }, { name: 'asc' }], include: { _count: { select: { purchases: true } } } });

export const adminCreateSeatOffer = (prisma, body) =>
  prisma.finInstitutionOffer.create({ data: { name: body.name, description: body.description ?? null, unitAmount: body.unitAmount, currency: body.currency, durationMonths: body.durationMonths, active: body.active ?? true } });

export async function adminUpdateSeatOffer(prisma, id, body) {
  const offer = await prisma.finInstitutionOffer.findUnique({ where: { id } });
  if (!offer) throw new HttpError(404, 'Offer not found', { reason: 'offerNotFound' });
  return prisma.finInstitutionOffer.update({ where: { id }, data: body });
}

export async function adminListSeatInvoices(prisma) {
  const rows = await prisma.finInstitutionPurchase.findMany({ include: { ...include, space: { select: { name: true } } }, orderBy: { createdAt: 'desc' } });
  return rows.map((p) => ({ ...purchaseView(p, new Date()), institution: p.space.name }));
}

/** The administrator records the payment (the rights open) or cancels an unpaid invoice, with a reason. */
export async function adminSettleSeatInvoice(prisma, adminId, id, { action, note }) {
  const purchase = await prisma.finInstitutionPurchase.findUnique({ where: { id }, include });
  if (!purchase) throw new HttpError(404, 'Purchase not found', { reason: 'purchaseNotFound' });
  if (purchase.status !== 'invoiced') throw new HttpError(409, 'Already settled', { reason: 'notInvoiced' });
  if (action === 'cancel' && !note) throw new HttpError(422, 'A reason is needed', { reason: 'noteRequired' });
  return prisma.$transaction(async (tx) => {
    const data = action === 'pay' ? { status: 'paid', paidAt: new Date() } : { status: 'cancelled', cancelledAt: new Date(), cancelNote: note };
    const updated = await tx.finInstitutionPurchase.update({ where: { id }, data: { ...data, version: { increment: 1 } }, include });
    await log(tx, purchase.spaceId, adminId, action === 'pay' ? 'seats.paid' : 'seats.cancelled', id, { invoice: purchase.invoiceNumber, ...(note ? { note } : {}) });
    return purchaseView(updated, new Date());
  });
}
