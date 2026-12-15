import { HttpError } from '../utils/httpError.js';
import { CHECKLIST_COUNTS, DEFAULT_REFERENTIEL_PUBLICS, LEGACY_PUBLICS, MAX_CHECKLIST_PUBLICS, isChecklistAction } from '../constants/finReferentiel.js';
import { LEGACY_ACTIONS } from '../constants/finReferentielLegacy.js';
import { journal } from './finOrganization.service.js';

// R44-07 (2026-12-12): the checklists of the « Référentiel Algérie 2026 », kept on the organisation like the
// auto-entrepreneur's formalities. Stored: { publics: [...] | absent, actions: { 'P05-03': { etat, le, note } } }.
// An action « À faire » is simply not stored; every change is journaled.
// R45-0 (2026-12-14): the publics and actions were renumbered (v: 2). A state saved before (no « v ») is read
// through the correspondence of constants/finReferentielLegacy.js and written in the new numbering at the next change.

const dayOf = (now) => now.toISOString().slice(0, 10);

export function fromLegacy(raw) {
  const publics = Array.isArray(raw.publics)
    ? [...new Set(raw.publics.map((key) => LEGACY_PUBLICS[key]).filter(Boolean))].sort().slice(0, MAX_CHECKLIST_PUBLICS)
    : null;
  const actions = {};
  for (const [id, state] of Object.entries(raw.actions && typeof raw.actions === 'object' ? raw.actions : {})) {
    for (const target of LEGACY_ACTIONS[id] ?? []) if (actions[target]?.etat !== 'fait') actions[target] = state;
  }
  return { v: 2, publics, actions };
}

function stored(row) {
  let raw = row.checklist && typeof row.checklist === 'object' ? row.checklist : {};
  if (raw.v !== 2 && (raw.publics || raw.actions)) raw = fromLegacy(raw);
  return {
    v: 2,
    publics: Array.isArray(raw.publics) ? raw.publics.filter((key) => CHECKLIST_COUNTS[key]) : null,
    actions: raw.actions && typeof raw.actions === 'object' ? raw.actions : {},
  };
}

const actionIds = (publicKey) => Array.from({ length: CHECKLIST_COUNTS[publicKey] }, (_, i) => `${publicKey}-${String(i + 1).padStart(2, '0')}`);

// Tab « Suivi »: total, N/A, done, applicable (total − N/A) and progress (done / applicable).
function progressOf(publicKey, actions) {
  const ids = actionIds(publicKey);
  const na = ids.filter((id) => actions[id]?.etat === 'na').length;
  const faites = ids.filter((id) => actions[id]?.etat === 'fait').length;
  const applicables = ids.length - na;
  return { public: publicKey, total: ids.length, na, faites, applicables, avancement: applicables ? Math.round((faites / applicables) * 100) : 100 };
}

function view(publicKey, data) {
  const publics = data.publics ?? DEFAULT_REFERENTIEL_PUBLICS[publicKey] ?? [];
  const actions = {};
  for (const key of publics) for (const id of actionIds(key)) if (data.actions[id]) actions[id] = data.actions[id];
  return {
    publics,
    // Not chosen yet: the publics shown are the default of the organisation's FINCLUDIA public.
    parDefaut: data.publics === null,
    actions,
    suivi: publics.map((key) => progressOf(key, data.actions)),
  };
}

async function load(prisma, business) {
  const row = await prisma.finBusiness.findUnique({ where: { id: business.id }, select: { publicKey: true, checklist: true } });
  return { publicKey: row.publicKey, data: stored(row) };
}

async function save(prisma, ctx, next, action, details) {
  await prisma.$transaction(async (tx) => {
    await tx.finBusiness.update({ where: { id: ctx.business.id }, data: { checklist: next } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action, objectType: 'organisation', objectId: ctx.business.id, details });
  });
}

export async function referentielChecklist(prisma, { business }) {
  const { publicKey, data } = await load(prisma, business);
  return view(publicKey, data);
}

/** The publics retained (the states of the actions of a public taken out are kept, should it come back). */
export async function setChecklistPublics(prisma, ctx, publics) {
  const { publicKey, data } = await load(prisma, ctx.business);
  const next = { ...data, publics: [...new Set(publics)].sort() };
  await save(prisma, ctx, next, 'checklist.publics', { publics: next.publics });
  return view(publicKey, next);
}

export async function setChecklistAction(prisma, ctx, id, { etat, note }, now = new Date()) {
  if (!isChecklistAction(id)) throw new HttpError(404, 'Not found');
  const { publicKey, data } = await load(prisma, ctx.business);
  const reason = (note ?? '').trim();
  // « N/A si non applicable, avec motif. »
  if (etat === 'na' && !reason) throw new HttpError(422, 'A reason is required for N/A', { reason: 'naNeedsReason' });
  const actions = { ...data.actions };
  if (etat === 'a_faire') delete actions[id];
  else actions[id] = { etat, le: dayOf(now), ...(reason ? { note: reason } : {}) };
  const next = { ...data, actions };
  await save(prisma, ctx, next, 'checklist.action', { action: id, etat });
  return view(publicKey, next);
}
