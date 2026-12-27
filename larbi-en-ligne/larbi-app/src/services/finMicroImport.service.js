import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { checkProof } from './tradeFile.service.js';
import { convert } from './finTradeView.service.js';
import {
  MI_AUTHORIZATION_MONTHS,
  MI_CASNOS_FLAT,
  MI_CASNOS_GENERAL_RATE,
  MI_DELIVERY_WORKING_DAYS,
  MI_DUTY_RATE,
  MI_EXCLUDED_CATEGORIES,
  MI_FLAT_MARGIN,
  MI_GOODS_PER_TRIP,
  MI_IFU_RATE,
  MI_IMPORT_VAT,
  MI_MIN_AGE,
  MI_REMINDER_DAYS,
  MI_TRIPS_PER_MONTH,
} from '../constants/finMicroImport.js';
import { MICRO_IMPORT_PUBLIC } from '../constants/finTrade.js';

/**
 * MI-02 to MI-12 (le client, 2026-12-26): the micro-importer's own file and checks.
 *
 *   - the holder's file (MI-02): identity, residence, exclusivity, ANAE card, CASNOS, register, BEA account — the
 *     account number is masked everywhere but the form that typed it;
 *   - the authorisations (MI-04): deposited, granted or refused, one row each, never renewed by itself;
 *   - the conditions of a trip (MI-03), each « à compléter », « conforme » or « bloquant », with its proof and date;
 *   - the trip (MI-05, MI-06, MI-08): dates, the month it counts in, its rank (reserved in a transaction at
 *     confirmation), the goods of every invoice of the trip against 1 800 000 DA, the goods' admissibility;
 *   - the customs (MI-09, MI-10): duties at 5 %, no VAT, the IFU at 0,5 % of (customs value + duties) × 1,30 —
 *     the estimate and the official liquidation side by side, a gap explained, never overwritten;
 *   - the BEA account and the cash in foreign currency (MI-07): one line per real flow, never a sale;
 *   - the yearly CASNOS (MI-12): the flat 24 000 DA or 15 % of a validated base, its notice and its payments.
 *
 * FINCLUDIA checks against no official register: a « conforme » means the file holds what the rule asks, with its
 * proof — the decision stays the administration's.
 */

const DAY = 86_400_000;
const dayOf = (value) => (value ? new Date(`${new Date(value).toISOString().slice(0, 10)}T00:00:00.000Z`) : null);
const iso = (value) => (value ? new Date(value).toISOString().slice(0, 10) : null);
const monthOf = (value) => new Date(value).toISOString().slice(0, 7);
const userOf = (ctx) => ctx.member?.userId ?? null;

// MI-32: the micro-importer's space is closed to the other publics; a refused access is kept in the journal of the
// organisation that tried it, never silent (the refusal itself never depends on the journal).
async function assertMicroImporter(prisma, ctx) {
  if (ctx.business.publicKey === MICRO_IMPORT_PUBLIC) return;
  try {
    await journal(prisma, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'microImport.accessRefused', objectType: 'business', objectId: ctx.business.id, details: { publicKey: ctx.business.publicKey } });
  } catch {
    // the journal is a trace, not a condition of the refusal
  }
  throw new HttpError(403, 'Only for the micro-importer', { reason: 'moduleNotForPublic' });
}

// ---- the holder's file (MI-02) -----------------------------------------------------------------------------------

/** The account number seen anywhere but its own form: its last four characters only. */
export const maskAccount = (value) => (value ? `•••• ${String(value).slice(-4)}` : null);

const profileOf = (business) => (business.microImportProfile && typeof business.microImportProfile === 'object' ? business.microImportProfile : {});

function profileView(profile, { reveal = false } = {}) {
  return { ...profile, beaAccountRef: reveal ? (profile.beaAccountRef ?? null) : maskAccount(profile.beaAccountRef) };
}

export async function getProfile(prisma, ctx, { reveal = false } = {}) {
  await assertMicroImporter(prisma, ctx);
  const row = await prisma.finBusiness.findUnique({ where: { id: ctx.business.id }, select: { microImportProfile: true, name: true, taxId: true } });
  const profile = profileOf(row);
  const authorizations = await listAuthorizations(prisma, ctx);
  return {
    titulaire: profileView(profile, { reveal }),
    // MI-02: the micro-importer is a person — no capital, no partners, no trade register asked.
    sansCapital: true,
    registreCommerce: 'dispense',
    autorisationActive: authorizations.active,
  };
}

export async function putProfile(prisma, ctx, body) {
  await assertMicroImporter(prisma, ctx);
  for (const key of ['casnosProofDocId', 'beaProofDocId', 'identityProofDocId', 'cardProofDocId']) if (body[key]) await checkProof(prisma, ctx, body[key]);
  return prisma.$transaction(async (tx) => {
    const row = await tx.finBusiness.findUnique({ where: { id: ctx.business.id }, select: { microImportProfile: true } });
    const before = profileOf(row);
    // A field left out keeps its value; a null clears it.
    const next = { ...before, ...body, updatedAt: new Date().toISOString() };
    // The NIF typed here is the organisation's too.
    await tx.finBusiness.update({ where: { id: ctx.business.id }, data: { microImportProfile: next, ...(body.nif ? { taxId: body.nif } : {}) } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'microImport.profile.updated', objectType: 'business', objectId: ctx.business.id, details: { champs: Object.keys(body) } });
    return { titulaire: profileView(next, { reveal: true }) };
  });
}

// ---- the authorisations (MI-04) ----------------------------------------------------------------------------------

/** The working days of Algeria: Sunday to Thursday. */
export function addWorkingDays(date, days) {
  let at = dayOf(date);
  let left = days;
  while (left > 0) {
    at = new Date(at.getTime() + DAY);
    const weekday = at.getUTCDay();
    if (weekday !== 5 && weekday !== 6) left -= 1;
  }
  return at;
}

/** The authorisation in force on a day: granted, and the day within the dates written on the title. */
export function activeAuthorization(rows, at = new Date()) {
  const day = dayOf(at);
  return rows.filter((row) => row.status === 'granted' && row.validFrom && row.validUntil && dayOf(row.validFrom) <= day && day <= dayOf(row.validUntil)).sort((a, b) => dayOf(b.validUntil) - dayOf(a.validUntil))[0] ?? null;
}

/** The reminders proposed before the end of a title (J-60, J-30, J-7): their date and whether it is reached. */
export function authorizationReminders(validUntil, now = new Date()) {
  if (!validUntil) return [];
  return MI_REMINDER_DAYS.map((days) => {
    const at = new Date(dayOf(validUntil).getTime() - days * DAY);
    return { jalon: `J-${days}`, date: iso(at), atteint: dayOf(now) >= at };
  });
}

export async function listAuthorizations(prisma, ctx, now = new Date()) {
  await assertMicroImporter(prisma, ctx);
  const rows = await prisma.finMicroImportAuthorization.findMany({ where: { businessId: ctx.business.id }, orderBy: [{ depositedAt: 'desc' }, { createdAt: 'desc' }] });
  const active = activeAuthorization(rows, now);
  return {
    autorisations: rows.map((row) => ({
      ...row,
      // R1 art. 11: the delivery is due within five working days — an absence of answer is never an authorisation.
      delivranceAttendue: row.status === 'deposited' ? iso(addWorkingDays(row.depositedAt, MI_DELIVERY_WORKING_DAYS)) : null,
      expiree: row.status === 'granted' && row.validUntil ? dayOf(row.validUntil) < dayOf(now) : false,
    })),
    active,
    rappels: active ? authorizationReminders(active.validUntil, now) : [],
    // The latest title ended and no other one is in force: a new import is not open, whatever was deposited.
    importationsOuvertes: Boolean(active),
  };
}

export async function addAuthorization(prisma, ctx, body) {
  await assertMicroImporter(prisma, ctx);
  if (dayOf(body.depositedAt) > dayOf(new Date())) throw new HttpError(422, 'A deposit is not dated in the future', { reason: 'authorizationFutureDeposit' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finMicroImportAuthorization.create({
      data: { businessId: ctx.business.id, status: 'deposited', depositedAt: body.depositedAt, receiptRef: body.receiptRef ?? null, note: body.note ?? null, createdById: userOf(ctx) },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'microImport.authorization.deposited', objectType: 'microImportAuthorization', objectId: row.id, details: { depositedAt: iso(body.depositedAt) } });
    return row;
  });
}

export async function decideAuthorization(prisma, ctx, id, body) {
  await assertMicroImporter(prisma, ctx);
  const row = await prisma.finMicroImportAuthorization.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!row) throw new HttpError(404, 'Authorisation not found', { reason: 'authorizationNotFound' });
  if (row.status !== 'deposited') throw new HttpError(409, 'This authorisation is already decided', { reason: 'authorizationDecided' });
  // Never backdated: no decision before its deposit, no title in force before the deposit either.
  if (dayOf(body.decidedAt) < dayOf(row.depositedAt)) throw new HttpError(422, 'A decision is not dated before its deposit', { reason: 'authorizationBackdated' });
  if (dayOf(body.decidedAt) > dayOf(new Date())) throw new HttpError(422, 'A decision is not dated in the future', { reason: 'authorizationBackdated' });
  let data = { status: body.status, decidedAt: body.decidedAt, titleRef: body.titleRef ?? null, proofDocId: body.proofDocId ?? null, note: body.note ?? row.note };
  if (body.status === 'granted') {
    if (!body.validFrom || !body.validUntil) throw new HttpError(422, 'A title has its dates of validity', { reason: 'authorizationDatesMissing' });
    if (dayOf(body.validFrom) < dayOf(row.depositedAt)) throw new HttpError(422, 'A title does not start before its deposit', { reason: 'authorizationBackdated' });
    const limit = new Date(dayOf(body.validFrom));
    limit.setUTCMonth(limit.getUTCMonth() + MI_AUTHORIZATION_MONTHS);
    if (dayOf(body.validUntil) <= dayOf(body.validFrom) || dayOf(body.validUntil) > limit) {
      throw new HttpError(422, 'A title lasts one year at most', { reason: 'authorizationTooLong' });
    }
    data = { ...data, validFrom: body.validFrom, validUntil: body.validUntil };
  }
  if (body.proofDocId) await checkProof(prisma, ctx, body.proofDocId);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finMicroImportAuthorization.update({ where: { id: row.id }, data });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: `microImport.authorization.${body.status}`, objectType: 'microImportAuthorization', objectId: row.id, details: { titleRef: data.titleRef, validUntil: iso(data.validUntil) } });
    return updated;
  });
}

// ---- the goods of a trip (MI-08) ---------------------------------------------------------------------------------

/** The goods list of a trip and the date of its last change (stored together: `{ liste, modifieeLe }`). */
export const goodsOf = (operation) => {
  const raw = operation?.tripGoods;
  if (raw && Array.isArray(raw.liste)) return { liste: raw.liste, modifieeLe: raw.modifieeLe ?? null };
  return { liste: [], modifieeLe: null };
};

/**
 * R1 art. 6: a good with a limited life keeps strictly more than half of it on the day of import (90 days left out of
 * 180 is blocked, 91 is not). A good without dates says why it is not concerned.
 */
export function lifeCheck(good, importAt) {
  if (good.notPerishable) return { etat: 'conforme', raison: 'nonConcerne' };
  if (!good.manufacturedAt || !good.expiresAt || !importAt) return { etat: 'a_completer', raison: 'datesManquantes' };
  const total = dayOf(good.expiresAt) - dayOf(good.manufacturedAt);
  const left = dayOf(good.expiresAt) - dayOf(importAt);
  if (total <= 0) return { etat: 'a_completer', raison: 'datesIncoherentes' };
  return left * 2 > total ? { etat: 'conforme', raison: null, reste: Math.round(left / DAY), duree: Math.round(total / DAY) } : { etat: 'bloquant', raison: 'dureeDeVie', reste: Math.round(left / DAY), duree: Math.round(total / DAY) };
}

export function goodCheck(good, importAt) {
  if (MI_EXCLUDED_CATEGORIES.includes(good.category)) return { etat: 'bloquant', raison: 'categorieExclue' };
  if (good.category === 'incertain') return { etat: 'a_completer', raison: 'revue' };
  return lifeCheck(good, importAt);
}

// ---- the quota of a trip (MI-06) ---------------------------------------------------------------------------------

/**
 * The goods of every invoice of the trip, in DA at the control rate (or, without one, at the line's own rate), against
 * 1 800 000 DA included. The stay, the transport and the duties are never in the quota; nothing carries to another trip.
 */
export function tripQuota(operation, costs, base = 'DZD') {
  const goods = costs.filter((cost) => cost.kind === 'goods');
  let missing = 0;
  let used = 0;
  for (const cost of goods) {
    const rate = cost.currency === base ? null : (operation.controlRate ?? cost.rate ?? null);
    const value = convert(cost.amount, cost.currency, base, rate);
    if (value === null) missing += 1;
    else used += value;
  }
  const known = goods.length > 0 && missing === 0;
  return {
    plafond: MI_GOODS_PER_TRIP,
    utilise: known ? Math.round(used) : null,
    disponible: known ? MI_GOODS_PER_TRIP - Math.round(used) : null,
    depassement: known ? Math.max(0, Math.round(used) - MI_GOODS_PER_TRIP) : null,
    depasse: known ? Math.round(used) > MI_GOODS_PER_TRIP : null,
    coursControle: operation.controlRate ?? null,
    lignes: goods.length,
    coursManquants: missing,
  };
}

// ---- the customs (MI-09, MI-10) ----------------------------------------------------------------------------------

/**
 * R2 art. 143: duties at 5 % of the customs value, no VAT nor other levies at import, and the IFU at 0,5 % of
 * (customs value + duties) × 1,30 — the 30 % only builds the base, it is never a payment nor a price. The estimate
 * is computed from the costs (goods, transport, insurance); the official liquidation, when typed, is kept beside it.
 */
export function customsEstimate(customsValue) {
  if (customsValue === null || customsValue === undefined) return null;
  const duties = Math.round(customsValue * MI_DUTY_RATE);
  const subtotal = customsValue + duties;
  const margin = Math.round(subtotal * MI_FLAT_MARGIN);
  const base = subtotal + margin;
  const ifu = Math.round(base * MI_IFU_RATE);
  return { valeurEnDouane: customsValue, droits: duties, valeurMajoree: subtotal, majorationForfaitaire: margin, assietteIfu: base, ifu, tvaImportation: MI_IMPORT_VAT, totalDouane: duties + ifu + MI_IMPORT_VAT };
}

export function customsView(operation, costs, base = 'DZD') {
  const by = {};
  let missing = 0;
  for (const cost of costs) {
    if (!['goods', 'transport', 'insurance'].includes(cost.kind)) continue;
    const value = convert(cost.amount, cost.currency, base, cost.rate);
    if (value === null) missing += 1;
    else by[cost.kind] = (by[cost.kind] ?? 0) + value;
  }
  const customsValue = by.goods === undefined || missing > 0 ? null : Math.round(by.goods + (by.transport ?? 0) + (by.insurance ?? 0));
  const estimate = customsEstimate(customsValue);
  const official =
    operation.customsValueOfficial === null || operation.customsValueOfficial === undefined
      ? null
      : {
          reference: operation.customsRef ?? null,
          valeurEnDouane: operation.customsValueOfficial,
          droits: operation.dutiesOfficial ?? null,
          ifu: operation.ifuOfficial ?? null,
          quittance: operation.customsReceiptRef ?? null,
          misALaConsommation: operation.clearedAt ?? null,
          // The IFU the official values give, to check the receipt against.
          ifuAttendu: operation.dutiesOfficial === null || operation.dutiesOfficial === undefined ? null : customsEstimateFrom(operation.customsValueOfficial, operation.dutiesOfficial).ifu,
        };
  const gap = official && estimate ? { valeurEnDouane: official.valeurEnDouane - estimate.valeurEnDouane, droits: official.droits === null ? null : official.droits - estimate.droits, ifu: official.ifu === null ? null : official.ifu - estimate.ifu } : null;
  return { estimation: estimate, liquidation: official, ecart: gap, motifEcart: operation.customsGapReason ?? null, coursManquants: missing };
}

/** The IFU of official values: the duties as liquidated, the same 30 % and 0,5 %. */
export function customsEstimateFrom(customsValue, duties) {
  const subtotal = customsValue + duties;
  const margin = Math.round(subtotal * MI_FLAT_MARGIN);
  return { assietteIfu: subtotal + margin, ifu: Math.round((subtotal + margin) * MI_IFU_RATE) };
}

// ---- the conditions of a trip (MI-03) ----------------------------------------------------------------------------

const ageOn = (birth, at) => {
  const b = new Date(birth);
  const d = new Date(at);
  let years = d.getUTCFullYear() - b.getUTCFullYear();
  if (d.getUTCMonth() < b.getUTCMonth() || (d.getUTCMonth() === b.getUTCMonth() && d.getUTCDate() < b.getUTCDate())) years -= 1;
  return years;
};

/**
 * The list of the workbook « Conditions », for one trip on its date: each rule « a_completer », « conforme » or
 * « bloquant », whether it holds the confirmation (`requis`), its proof and the date it was checked on. Pure.
 */
export function tripConditions({ profile = {}, authorizations = [], operation, costs = [], trips = {}, at }) {
  const day = at ?? operation?.tripDepartAt ?? new Date();
  const importAt = operation?.tripReturnAt ?? operation?.tripDepartAt ?? null;
  const rows = [];
  const add = (cle, etape, etat, { requis = true, preuve = null, motif = null } = {}) => rows.push({ cle, etape, etat, requis, preuve, motif, verifieLe: iso(day) });

  if (!profile.birthDate) add('age', 'titulaire', 'a_completer');
  else add('age', 'titulaire', ageOn(profile.birthDate, day) >= MI_MIN_AGE ? 'conforme' : 'bloquant', { preuve: profile.identityProofDocId ?? null });
  add('nationalite', 'titulaire', !profile.nationality ? 'a_completer' : profile.nationality === 'DZ' ? 'conforme' : 'bloquant', { preuve: profile.identityProofDocId ?? null });
  add('residence', 'titulaire', !profile.residence ? 'a_completer' : profile.residence === 'DZ' ? 'conforme' : 'bloquant');
  // R1 art. 5: no other paid activity (salaried, commercial, liberal) — declared and dated.
  add('exclusivite', 'titulaire', profile.otherPaidActivity === true ? 'bloquant' : profile.otherPaidActivity === false && profile.exclusivityDeclaredAt ? 'conforme' : 'a_completer', { motif: profile.otherPaidActivity === true ? 'autreActivite' : null });
  add('casnos', 'titulaire', profile.casnosRef && profile.casnosAffiliatedAt ? 'conforme' : 'bloquant', { preuve: profile.casnosProofDocId ?? null, motif: profile.casnosRef ? null : 'affiliationNonJustifiee' });
  // R1 art. 4: the ANAE card carries the micro-import activity and is valid on the trip's day.
  if (!profile.anaeCardRef) add('carte', 'titulaire', 'a_completer');
  else if (profile.anaeCardMicroImport !== true) add('carte', 'titulaire', 'bloquant', { motif: 'carteSansMention', preuve: profile.cardProofDocId ?? null });
  else if (profile.anaeCardValidUntil && dayOf(profile.anaeCardValidUntil) < dayOf(day)) add('carte', 'titulaire', 'bloquant', { motif: 'carteExpiree', preuve: profile.cardProofDocId ?? null });
  else add('carte', 'titulaire', 'conforme', { preuve: profile.cardProofDocId ?? null });
  add('registre', 'titulaire', profile.registerRef ? 'conforme' : 'a_completer', { requis: false });
  add('compteBea', 'titulaire', profile.beaAccountRef && profile.beaCurrency ? 'conforme' : 'a_completer', { preuve: profile.beaProofDocId ?? null });

  const active = activeAuthorization(authorizations, day);
  const deposited = authorizations.some((row) => row.status === 'deposited');
  add('autorisation', 'autorisation', active ? 'conforme' : authorizations.length ? 'bloquant' : 'a_completer', { preuve: active?.proofDocId ?? null, motif: active ? null : deposited ? 'depotNeVautPasTitre' : authorizations.length ? 'titreExpire' : null });

  if (operation) {
    const { liste: goods, modifieeLe: goodsAt } = goodsOf(operation);
    const checks = goods.map((good) => goodCheck(good, importAt));
    add('marchandises', 'voyage', goods.length === 0 ? 'a_completer' : checks.some((c) => c.etat === 'bloquant') ? 'bloquant' : checks.some((c) => c.etat === 'a_completer') ? 'a_completer' : 'conforme');
    // R1 art. 13: a prior declaration per trip, after the last change of the list.
    const declared = Boolean(operation.declarationRef && operation.declarationAt);
    add('declarationPrealable', 'voyage', declared && (!goodsAt || dayOf(operation.declarationAt) >= dayOf(goodsAt)) ? 'conforme' : 'a_completer', { motif: declared ? 'listeModifiee' : null });
    const quota = tripQuota(operation, costs);
    add('plafond', 'voyage', quota.depasse === null ? 'a_completer' : quota.depasse ? 'bloquant' : 'conforme');
    const count = trips[operation.id];
    add('deplacements', 'voyage', count && count.rang !== null && count.rang > MI_TRIPS_PER_MONTH ? 'bloquant' : 'conforme', { requis: true });
  }
  const blocking = rows.filter((row) => row.requis && row.etat !== 'conforme');
  return { conditions: rows, bloquantes: blocking.map((row) => row.cle), confirmable: blocking.length === 0 };
}

// ---- the trip itself (MI-05, MI-06, MI-08) -----------------------------------------------------------------------

async function microOperation(prisma, ctx, id) {
  await assertMicroImporter(prisma, ctx);
  const operation = await prisma.finBusinessOperation.findFirst({ where: { id, businessId: ctx.business.id, kind: 'micro_import' }, include: { costs: true } });
  if (!operation) throw new HttpError(404, 'Operation not found', { reason: 'operationNotFound' });
  return operation;
}

async function holderOf(prisma, ctx) {
  const row = await prisma.finBusiness.findUnique({ where: { id: ctx.business.id }, select: { microImportProfile: true } });
  const authorizations = await prisma.finMicroImportAuthorization.findMany({ where: { businessId: ctx.business.id } });
  return { profile: profileOf(row), authorizations };
}

/** The confirmed trips of a month, but this one: the rank this one would take. */
async function rankFor(tx, businessId, month, exceptId) {
  const taken = await tx.finBusinessOperation.findMany({ where: { businessId, kind: 'micro_import', tripMonth: month, tripRank: { not: null }, status: { not: 'cancelled' }, id: { not: exceptId } }, select: { tripRank: true } });
  const ranks = new Set(taken.map((row) => row.tripRank));
  for (let rank = 1; rank <= MI_TRIPS_PER_MONTH; rank += 1) if (!ranks.has(rank)) return rank;
  return null;
}

export async function tripView(prisma, ctx, id, now = new Date()) {
  const operation = await microOperation(prisma, ctx, id);
  const { profile, authorizations } = await holderOf(prisma, ctx);
  const month = operation.tripMonth ?? (operation.tripDepartAt ? monthOf(operation.tripDepartAt) : null);
  const projected = operation.tripRank ?? (month ? await rankFor(prisma, ctx.business.id, month, operation.id) : null);
  const trips = { [operation.id]: { rang: projected === null && month ? MI_TRIPS_PER_MONTH + 1 : projected } };
  const at = operation.tripDepartAt ?? now;
  return {
    voyage: {
      id: operation.id,
      reference: operation.reference,
      depart: operation.tripDepartAt,
      retour: operation.tripReturnAt,
      mois: month,
      // R1 art. 2: a trip on two months has its month chosen at confirmation.
      chevauche: Boolean(operation.tripDepartAt && operation.tripReturnAt && monthOf(operation.tripDepartAt) !== monthOf(operation.tripReturnAt)),
      rang: operation.tripRank,
      rangPrevu: projected,
      confirme: operation.tripRank !== null,
      confirmeLe: operation.tripConfirmedAt,
      declaration: { reference: operation.declarationRef, date: operation.declarationAt },
      marchandises: goodsOf(operation).liste.map((good) => ({ ...good, controle: goodCheck(good, operation.tripReturnAt ?? operation.tripDepartAt) })),
      listeModifieeLe: goodsOf(operation).modifieeLe,
      cours: { controle: operation.controlRate, date: operation.controlRateDate, source: operation.controlRateSource },
    },
    plafond: tripQuota(operation, operation.costs, ctx.business.currency),
    douane: customsView(operation, operation.costs, ctx.business.currency),
    ...tripConditions({ profile, authorizations, operation, costs: operation.costs, trips, at }),
    controleALaConfirmation: operation.tripChecks ?? null,
  };
}

export async function updateTrip(prisma, ctx, id, body) {
  const operation = await microOperation(prisma, ctx, id);
  if (['closed', 'cancelled'].includes(operation.status)) throw new HttpError(409, 'A closed or cancelled operation is not changed', { reason: 'operationClosed' });
  const departAt = 'departAt' in body ? body.departAt : operation.tripDepartAt;
  const returnAt = 'returnAt' in body ? body.returnAt : operation.tripReturnAt;
  if (departAt && returnAt && dayOf(returnAt) < dayOf(departAt)) throw new HttpError(422, 'The return is not before the departure', { reason: 'tripDatesInverted' });
  const data = {};
  if ('departAt' in body) data.tripDepartAt = body.departAt;
  if ('returnAt' in body) data.tripReturnAt = body.returnAt;
  for (const [field, column] of [['declarationRef', 'declarationRef'], ['declarationAt', 'declarationAt'], ['controlRate', 'controlRate'], ['controlRateDate', 'controlRateDate'], ['controlRateSource', 'controlRateSource']]) {
    if (field in body) data[column] = body[field];
  }
  const before = goodsOf(operation).liste;
  const list = 'goods' in body ? body.goods.map((good, index) => ({ ...good, id: good.id ?? `M${index + 1}` })) : before;
  const goodsChanged = 'goods' in body && JSON.stringify(list) !== JSON.stringify(before);
  // The list keeps the date of its last change: a prior declaration older than it is to be made again (R1 art. 13).
  if (goodsChanged) data.tripGoods = { liste: list, modifieeLe: new Date().toISOString() };
  const datesChanged = ('departAt' in body && iso(body.departAt) !== iso(operation.tripDepartAt)) || ('returnAt' in body && iso(body.returnAt) !== iso(operation.tripReturnAt));
  const rateChanged = 'controlRate' in body && body.controlRate !== operation.controlRate;
  // MI-05: a confirmed trip whose dates, goods or control rate change is checked again — its rank is given back.
  const unconfirm = operation.tripRank !== null && (datesChanged || goodsChanged || rateChanged);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finBusinessOperation.update({
      where: { id: operation.id },
      data: {
        ...data,
        ...(unconfirm ? { tripRank: null, tripMonth: null, tripConfirmedAt: null } : {}),
        // The planned date of the operation follows the departure.
        ...(datesChanged && body.departAt ? { plannedAt: body.departAt } : {}),
        version: { increment: 1 },
      },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'microImport.trip.updated', objectType: 'operation', objectId: operation.id, details: { champs: Object.keys(body), aReconfirmer: unconfirm } });
    return { voyage: updated, aReconfirmer: unconfirm };
  });
}

/**
 * MI-05: the confirmation of a trip — its month (the departure's, or the one chosen when it spans two), its rank
 * reserved in a transaction (a third trip of the month is refused, two confirmations at once cannot both take the
 * second rank), the goods within the quota and every required condition met. The checks are kept as they were.
 */
export async function confirmTrip(prisma, ctx, id, body = {}, now = new Date()) {
  const operation = await microOperation(prisma, ctx, id);
  if (['closed', 'cancelled'].includes(operation.status)) throw new HttpError(409, 'A closed or cancelled operation is not changed', { reason: 'operationClosed' });
  if (!operation.tripDepartAt) throw new HttpError(422, 'A trip has its departure date', { reason: 'tripDateMissing' });
  const months = [monthOf(operation.tripDepartAt), monthOf(operation.tripReturnAt ?? operation.tripDepartAt)];
  let month = months[0];
  if (months[0] !== months[1]) {
    if (!body.month) throw new HttpError(409, 'The trip spans two months: choose the one it counts in', { reason: 'tripMonthToChoose', mois: months });
    if (!months.includes(body.month)) throw new HttpError(422, 'The month is the departure or the return one', { reason: 'tripMonthInvalid', mois: months });
    month = body.month;
  } else if (body.month && body.month !== month) throw new HttpError(422, 'The month is the departure or the return one', { reason: 'tripMonthInvalid', mois: months });
  const { profile, authorizations } = await holderOf(prisma, ctx);
  try {
    return await prisma.$transaction(async (tx) => {
      const rank = await rankFor(tx, ctx.business.id, month, operation.id);
      if (rank === null) throw new HttpError(409, 'Two trips are already confirmed this month', { reason: 'tripsPerMonthExceeded', mois: month });
      const checked = tripConditions({ profile, authorizations, operation, costs: operation.costs, trips: { [operation.id]: { rang: rank } }, at: operation.tripDepartAt });
      if (!checked.confirmable) throw new HttpError(409, 'A condition of the trip is not met', { reason: 'tripConditionsNotMet', bloquantes: checked.bloquantes });
      const updated = await tx.finBusinessOperation.update({
        where: { id: operation.id },
        data: { tripMonth: month, tripRank: rank, tripConfirmedAt: now, tripChecks: { at: now.toISOString(), conditions: checked.conditions }, version: { increment: 1 } },
      });
      await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'microImport.trip.confirmed', objectType: 'operation', objectId: operation.id, details: { mois: month, rang: rank } });
      return { voyage: updated, rang: rank, mois: month };
    });
  } catch (error) {
    // Another confirmation took the rank between our count and our write: the trip is not confirmed, and says why.
    if (error?.code === 'P2002') throw new HttpError(409, 'Another trip took this rank: try again', { reason: 'tripRankTaken' });
    throw error;
  }
}

/** MI-09 / MI-10: the official liquidation, typed from the customs document; a gap with the estimate is explained. */
export async function putCustoms(prisma, ctx, id, body) {
  const operation = await microOperation(prisma, ctx, id);
  if (['closed', 'cancelled'].includes(operation.status)) throw new HttpError(409, 'A closed or cancelled operation is not changed', { reason: 'operationClosed' });
  const next = { ...operation, ...body };
  const view = customsView(next, operation.costs, ctx.business.currency);
  const differs = view.ecart && Object.values(view.ecart).some((value) => value !== null && value !== 0);
  if (differs && !(body.customsGapReason ?? operation.customsGapReason)) {
    throw new HttpError(422, 'The gap with the estimate is explained', { reason: 'customsGapReasonRequired', ecart: view.ecart });
  }
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finBusinessOperation.update({ where: { id: operation.id }, data: { ...body, version: { increment: 1 } } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'microImport.customs.recorded', objectType: 'operation', objectId: operation.id, details: { reference: body.customsRef ?? operation.customsRef, quittance: body.customsReceiptRef ?? null } });
    return { douane: customsView(updated, operation.costs, ctx.business.currency) };
  });
}

// ---- the BEA account and the cash in foreign currency (MI-07) ----------------------------------------------------

/** Each flow's effect on each account, in its own currency: a withdrawal moves the money, it creates none. */
function effects(move) {
  if (move.kind === 'apport') return [{ account: move.account, delta: move.amount }];
  if (move.kind === 'retrait') return [{ account: 'bea', delta: -move.amount }, { account: 'caisse', delta: move.amount }];
  return [{ account: move.account, delta: -move.amount }];
}

export function accountBalances(moves) {
  const out = {};
  for (const move of moves) {
    for (const { account, delta } of effects(move)) {
      const key = `${account}:${move.currency}`;
      out[key] ??= { compte: account, devise: move.currency, solde: 0, apports: 0, paiements: 0 };
      out[key].solde += delta;
      if (move.kind === 'apport') out[key].apports += move.amount;
      if (move.kind === 'paiement') out[key].paiements += move.amount;
    }
  }
  return Object.values(out);
}

export async function listAccount(prisma, ctx) {
  await assertMicroImporter(prisma, ctx);
  const row = await prisma.finBusiness.findUnique({ where: { id: ctx.business.id }, select: { microImportProfile: true } });
  const moves = await prisma.finMicroImportAccountMove.findMany({ where: { businessId: ctx.business.id }, orderBy: [{ occurredAt: 'asc' }, { createdAt: 'asc' }] });
  const profile = profileOf(row);
  return {
    compte: { banque: 'BEA', reference: maskAccount(profile.beaAccountRef), devise: profile.beaCurrency ?? null, ouvert: Boolean(profile.beaAccountRef) },
    soldes: accountBalances(moves),
    mouvements: moves,
    // A contribution is the holder's own money: it is never a sale, it never enters the turnover.
    apportHorsChiffreAffaires: true,
  };
}

export async function addAccountMove(prisma, ctx, body) {
  await assertMicroImporter(prisma, ctx);
  const row = await prisma.finBusiness.findUnique({ where: { id: ctx.business.id }, select: { microImportProfile: true } });
  const profile = profileOf(row);
  const touchesBea = body.account === 'bea' || body.kind === 'retrait';
  if (touchesBea && !profile.beaAccountRef) throw new HttpError(409, 'The BEA account of the holder is not filled in', { reason: 'beaAccountMissing' });
  if (body.kind === 'retrait' && body.account !== 'bea') throw new HttpError(422, 'A withdrawal leaves the BEA account', { reason: 'accountMoveInvalid' });
  if (body.kind === 'paiement') {
    if (!body.operationId) throw new HttpError(422, 'A payment is tied to its operation', { reason: 'accountMoveOperationMissing' });
    const operation = await prisma.finBusinessOperation.findFirst({ where: { id: body.operationId, businessId: ctx.business.id, kind: 'micro_import' } });
    if (!operation) throw new HttpError(404, 'Operation not found', { reason: 'operationNotFound' });
  }
  if (body.proofDocId) await checkProof(prisma, ctx, body.proofDocId);
  try {
    return await prisma.$transaction(async (tx) => {
      const moves = await tx.finMicroImportAccountMove.findMany({ where: { businessId: ctx.business.id, currency: body.currency } });
      // Money only leaves an account that holds it: never a negative balance.
      const after = accountBalances([...moves, { ...body }]);
      const short = after.find((b) => b.devise === body.currency && b.solde < 0);
      if (short) throw new HttpError(409, 'The account does not hold this amount', { reason: 'accountInsufficient', compte: short.compte });
      const move = await tx.finMicroImportAccountMove.create({
        data: {
          businessId: ctx.business.id,
          account: body.kind === 'retrait' ? 'bea' : body.account,
          kind: body.kind,
          currency: body.currency,
          amount: body.amount,
          rate: body.rate ?? null,
          rateKind: body.rateKind ?? null,
          rateDate: body.rateDate ?? null,
          rateSource: body.rateSource ?? null,
          occurredAt: body.occurredAt,
          operationId: body.operationId ?? null,
          externalRef: body.externalRef,
          proofDocId: body.proofDocId ?? null,
          note: body.note ?? null,
          createdById: userOf(ctx),
        },
      });
      await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: `microImport.account.${body.kind}`, objectType: 'microImportAccountMove', objectId: move.id, details: { devise: body.currency, montant: body.amount, reference: body.externalRef } });
      return move;
    });
  } catch (error) {
    // The same bank line typed twice is one flow (T-09).
    if (error?.code === 'P2002') throw new HttpError(409, 'This bank line is already recorded', { reason: 'accountMoveDuplicate' });
    throw error;
  }
}

// ---- the yearly CASNOS (MI-12) -----------------------------------------------------------------------------------

export function casnosView(row) {
  const theoretical = row.option === 'forfait' ? MI_CASNOS_FLAT : row.base === null || row.base === undefined ? null : Math.round(row.base * MI_CASNOS_GENERAL_RATE);
  const payments = Array.isArray(row.payments) ? row.payments : [];
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);
  // The notice of the CASNOS prevails over the simulation.
  const due = row.noticeDue ?? theoretical;
  return { ...row, theorique: theoretical, du: due, paye: paid, reste: due === null ? null : due - paid, sourceDuMontant: row.noticeDue === null || row.noticeDue === undefined ? 'simulation' : 'avis' };
}

export async function listCasnos(prisma, ctx) {
  await assertMicroImporter(prisma, ctx);
  const rows = await prisma.finMicroImportCasnos.findMany({ where: { businessId: ctx.business.id }, orderBy: { year: 'desc' } });
  return { annees: rows.map(casnosView), forfait: MI_CASNOS_FLAT, tauxRegimeGeneral: MI_CASNOS_GENERAL_RATE };
}

export async function putCasnosYear(prisma, ctx, year, body) {
  await assertMicroImporter(prisma, ctx);
  if (body.option === 'general' && (body.base === null || body.base === undefined)) throw new HttpError(422, 'The general scheme needs its validated base', { reason: 'casnosBaseMissing' });
  return prisma.$transaction(async (tx) => {
    const existing = await tx.finMicroImportCasnos.findUnique({ where: { businessId_year: { businessId: ctx.business.id, year } } });
    const data = { option: body.option, base: body.option === 'general' ? body.base : null, noticeRef: body.noticeRef ?? null, noticeDue: body.noticeDue ?? null };
    const row = existing
      ? await tx.finMicroImportCasnos.update({ where: { id: existing.id }, data: { ...data, version: { increment: 1 } } })
      : await tx.finMicroImportCasnos.create({ data: { businessId: ctx.business.id, year, payments: [], ...data } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'microImport.casnos.updated', objectType: 'microImportCasnos', objectId: row.id, details: { annee: year, option: body.option } });
    return casnosView(row);
  });
}

export async function addCasnosPayment(prisma, ctx, year, body) {
  await assertMicroImporter(prisma, ctx);
  return prisma.$transaction(async (tx) => {
    const row = await tx.finMicroImportCasnos.findUnique({ where: { businessId_year: { businessId: ctx.business.id, year } } });
    if (!row) throw new HttpError(404, 'This year has no CASNOS file yet', { reason: 'casnosYearNotFound' });
    const payments = Array.isArray(row.payments) ? row.payments : [];
    if (payments.some((p) => p.reference === body.reference)) throw new HttpError(409, 'This payment is already recorded', { reason: 'casnosPaymentDuplicate' });
    const updated = await tx.finMicroImportCasnos.update({ where: { id: row.id }, data: { payments: [...payments, { amount: body.amount, paidAt: iso(body.paidAt), reference: body.reference }], version: { increment: 1 } } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'microImport.casnos.paid', objectType: 'microImportCasnos', objectId: row.id, details: { annee: year, montant: body.amount } });
    return casnosView(updated);
  });
}

// ---- the dashboard of the micro-importer (MI-28) and its closing report (MI-29) ----------------------------------

const valueOf = (answer) => (answer && typeof answer === 'object' ? (answer.resultat ?? null) : (answer ?? null));
const sumKnown = (rows, pick) => {
  const values = rows.map(pick).filter((v) => v !== null && v !== undefined);
  return values.length === 0 ? null : values.reduce((a, b) => a + b, 0);
};

/**
 * MI-28: the figures the micro-importer needs, and only them — trips of the month and quota left, the authorisation,
 * the BEA balance by currency, the stock, the landed cost per unit, the real margin, cash in, what is owed and what is
 * late — filtered by period and by trip. Every figure comes from the operations, the account and the invoices; each
 * margin opens its own detail (sales, cost of the units sold, costs attached), never the personal budget.
 */
export async function microImportBoard(prisma, ctx, { from = null, to = null, operationId = null } = {}, now = new Date()) {
  await assertMicroImporter(prisma, ctx);
  const { listOperations } = await import('./finTrade.service.js');
  const { buildBusinessDashboard } = await import('./finBusinessView.service.js');
  const all = await listOperations(prisma, ctx);
  const inPeriod = (op) => {
    const at = op.tripDepartAt ?? op.plannedAt ?? op.createdAt;
    return (!from || new Date(at) >= new Date(from)) && (!to || new Date(at) <= new Date(to));
  };
  const operations = all.filter((op) => (operationId ? op.id === operationId : inPeriod(op)));
  if (operationId && operations.length === 0) throw new HttpError(404, 'Operation not found', { reason: 'operationNotFound' });
  const ids = operations.map((op) => op.id);
  const documents = await prisma.finBusinessDocument.findMany({ where: { businessId: ctx.business.id, archivedAt: null, deletedAt: null, OR: [{ operationId: { in: ids } }, { docType: 'credit_note' }] } });
  const docIds = documents.map((d) => d.id);
  const payments = await prisma.finBusinessPayment.findMany({ where: { businessId: ctx.business.id, archivedAt: null, deletedAt: null, documentId: { in: docIds } } });
  const figures = buildBusinessDashboard({ business: ctx.business, documents, payments, now });
  const authorizations = await listAuthorizations(prisma, ctx, now);
  const moves = await prisma.finMicroImportAccountMove.findMany({ where: { businessId: ctx.business.id } });
  const month = now.toISOString().slice(0, 7);
  const confirmedThisMonth = all.filter((op) => op.tripRank !== null && op.tripMonth === month && op.status !== 'cancelled').length;

  const trips = operations.map((op) => {
    const lots = op.calcul.lots ?? [];
    return {
      id: op.id,
      reference: op.reference,
      libelle: op.label,
      statut: op.status,
      depart: op.tripDepartAt ?? op.plannedAt ?? null,
      rang: op.tripRank ?? null,
      mois: op.tripMonth ?? null,
      plafond: tripQuota(op, op.costs, ctx.business.currency),
      coutRendu: valueOf(op.calcul.coutRendu),
      coutUnitaire: valueOf(op.calcul.coutUnitaire),
      ventes: op.calcul.ventes ?? null,
      marge: valueOf(op.calcul.marge),
      stock: sumKnown(lots, (lot) => lot.value),
      ifu: customsView(op, op.costs, ctx.business.currency),
    };
  });
  return {
    periode: { debut: from, fin: to, operation: operationId },
    voyagesDuMois: { mois: month, confirmes: confirmedThisMonth, plafond: MI_TRIPS_PER_MONTH, restants: Math.max(0, MI_TRIPS_PER_MONTH - confirmedThisMonth) },
    autorisation: { active: authorizations.active, rappels: authorizations.rappels, importationsOuvertes: authorizations.importationsOuvertes },
    soldesBea: accountBalances(moves),
    stock: sumKnown(trips, (trip) => trip.stock),
    marge: sumKnown(trips, (trip) => trip.marge),
    ventes: sumKnown(trips, (trip) => trip.ventes),
    encaissements: valueOf(figures.encaissements),
    creances: valueOf(figures.creances),
    dettes: valueOf(figures.dettes),
    enRetard: figures.enRetard,
    voyages: trips,
  };
}

/**
 * MI-29: the year of the holder — each trip and its lots, what is left unsold, what is owed to and by him, the duties
 * and the IFU paid at customs, the yearly CASNOS. The customs closing and the commercial follow-up are separate: an
 * open invoice or an unsold lot stays open on the next year, nothing is reset.
 */
export async function microImportYear(prisma, ctx, year, now = new Date()) {
  const from = new Date(Date.UTC(year, 0, 1));
  const to = new Date(Date.UTC(year, 11, 31, 23, 59, 59));
  const board = await microImportBoard(prisma, ctx, { from, to }, now);
  const casnos = await prisma.finMicroImportCasnos.findUnique({ where: { businessId_year: { businessId: ctx.business.id, year } } });
  const customsPaid = sumKnown(board.voyages, (trip) => (trip.ifu.liquidation ? (trip.ifu.liquidation.droits ?? 0) + (trip.ifu.liquidation.ifu ?? 0) : null));
  return {
    annee: year,
    voyages: board.voyages,
    invendus: board.stock,
    creances: board.creances,
    dettes: board.dettes,
    enRetard: board.enRetard,
    douanePayee: customsPaid,
    casnos: casnos ? casnosView(casnos) : null,
    // The open items carry over: the year ends, the follow-up does not.
    suiviContinue: (board.creances ?? 0) > 0 || (board.stock ?? 0) > 0,
  };
}
