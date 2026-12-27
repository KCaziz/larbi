import { HttpError } from '../utils/httpError.js';
import { AE_CARD_WARNING_DAYS, AE_STEPS } from '../constants/finAeFormalities.js';
import { journal } from './finOrganization.service.js';
import { administrativeProgress } from './finFreshnessMeasures.service.js';

// R42-04 (2026-12-10): the formalities of an auto-entrepreneur (ECR-0036 registration and status, ECR-0037 the
// activity, ECR-0201 the card). Kept on the organisation; every change is journaled.

const DAY = 24 * 60 * 60 * 1000;
const dayOf = (value) => (value ? new Date(value).toISOString().slice(0, 10) : null);

function stored(row) {
  const raw = row.aeFormalities && typeof row.aeFormalities === 'object' ? row.aeFormalities : {};
  return {
    residence: raw.residence ?? null,
    activite: raw.activite ?? null,
    debutLe: raw.debutLe ?? null,
    carte: raw.carte ?? null,
    etapes: raw.etapes && typeof raw.etapes === 'object' ? raw.etapes : {},
  };
}

export function cardStatus(carte, now = new Date()) {
  if (!carte?.expireLe) return { statut: carte?.delivreeLe ? 'sans_expiration' : 'absente', joursRestants: null };
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const days = Math.round((Date.parse(carte.expireLe) - today) / DAY);
  if (days < 0) return { statut: 'expiree', joursRestants: days };
  return { statut: days <= AE_CARD_WARNING_DAYS ? 'expire_bientot' : 'valide', joursRestants: days };
}

function view(publicKey, data, now) {
  const etapes = AE_STEPS.map((key) => ({ key, faiteLe: data.etapes[key] ?? null }));
  const faites = etapes.filter((step) => step.faiteLe).length;
  return {
    public: publicKey,
    residence: data.residence,
    // Never confirmed by FINCLUDIA: the official list of activities is not loaded.
    activite: data.activite ? { ...data.activite, statut: 'declaree' } : null,
    listeOfficielle: false,
    debutLe: data.debutLe,
    carte: data.carte ? { ...data.carte, ...cardStatus(data.carte, now) } : { delivreeLe: null, expireLe: null, ...cardStatus(null, now) },
    etapes,
    faites,
    total: etapes.length,
    // R61-4 (MES-0216, CAL-0079): steps done over steps due — every step of the list is due.
    progression: administrativeProgress(faites, etapes.length),
    seuilRappelJours: AE_CARD_WARNING_DAYS,
  };
}

async function load(prisma, business) {
  const row = await prisma.finBusiness.findUnique({ where: { id: business.id }, select: { publicKey: true, aeFormalities: true } });
  return { publicKey: row.publicKey, data: stored(row) };
}

export async function aeFormalities(prisma, { business }, now = new Date()) {
  const { publicKey, data } = await load(prisma, business);
  return view(publicKey, data, now);
}

export async function updateAeFormalities(prisma, ctx, body, now = new Date()) {
  const { publicKey, data } = await load(prisma, ctx.business);
  const next = { ...data };
  if ('residence' in body) next.residence = body.residence ?? null;
  if ('debutLe' in body) next.debutLe = dayOf(body.debutLe);
  if ('activite' in body) next.activite = body.activite ? { code: body.activite.code || null, intitule: body.activite.intitule, domaine: body.activite.domaine || null } : null;
  if ('carte' in body) {
    const carte = body.carte ? { delivreeLe: dayOf(body.carte.delivreeLe), expireLe: dayOf(body.carte.expireLe) } : null;
    if (carte?.delivreeLe && carte?.expireLe && carte.expireLe <= carte.delivreeLe) throw new HttpError(422, 'The card ends before it is issued', { reason: 'cardEndsBeforeIssue' });
    next.carte = carte && (carte.delivreeLe || carte.expireLe) ? carte : null;
  }
  await prisma.$transaction(async (tx) => {
    await tx.finBusiness.update({ where: { id: ctx.business.id }, data: { aeFormalities: next } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'formalities.updated', objectType: 'organisation', objectId: ctx.business.id, details: { fields: Object.keys(body) } });
  });
  return view(publicKey, next, now);
}

export async function tickAeStep(prisma, ctx, key, done, now = new Date()) {
  if (!AE_STEPS.includes(key)) throw new HttpError(404, 'Not found');
  const { publicKey, data } = await load(prisma, ctx.business);
  const etapes = { ...data.etapes };
  if (done) etapes[key] = etapes[key] ?? now.toISOString().slice(0, 10);
  else delete etapes[key];
  const next = { ...data, etapes };
  await prisma.$transaction(async (tx) => {
    await tx.finBusiness.update({ where: { id: ctx.business.id }, data: { aeFormalities: next } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: done ? 'formalities.stepDone' : 'formalities.stepReopened', objectType: 'organisation', objectId: ctx.business.id, details: { step: key } });
  });
  return view(publicKey, next, now);
}
