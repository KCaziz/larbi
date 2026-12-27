import { HttpError } from '../utils/httpError.js';

/**
 * test.txt V2-J, model GP02 (2026-12-23) — the micro-importer's project.
 * GP02-F001: no proof, no operation: a draft is possible, the operation is blocked. GP02-F002: the references checked one
 * by one, an authorization never presumed. GP02-F003: the trip budget (landed cost and cost per unit). GP02-F004: the
 * cumulative value of the trips against a limit that comes with its source and its rule version: no real threshold is
 * coded here, a limit nobody validated gives no verdict. GP02-F005/F006: the goods are not available before the proof of
 * their release, and a sale above the stock is refused. GP02-F008: closing a trip never deletes the unsold units.
 * GP02-F009: a new trip reuses the holder's file; costs and stock stay distinct per trip.
 */

const known = (v) => v !== null && v !== undefined && String(v).trim() !== '';
const HOLDER = ['authorizationRef', 'authorizationExpiresAt', 'residence', 'account', 'activityType'];

/** GP02-F001: eligible, or blocked with what is missing or expired. */
export function microEligibility(micro, now = new Date()) {
  const h = micro?.holder ?? {};
  const manquants = HOLDER.filter((f) => !known(h[f]));
  const expire = known(h.authorizationExpiresAt) && new Date(h.authorizationExpiresAt) < now;
  return { statut: manquants.length === 0 && !expire ? 'eligible' : 'bloquee', manquants, expire };
}

/** GP02-F002: the references: an excluded one is never ordered; nothing is presumed authorized. */
export function productsCheck(products = []) {
  const admissibles = products.filter((p) => !p.excluded);
  const exclus = products.filter((p) => p.excluded);
  return { total: products.length, admissibles: admissibles.length, exclus: exclus.map((p) => p.ref), commandeBloquee: exclus.length > 0 };
}

/** GP02-F003: the landed cost of the trip and per unit; an unknown stays unknown. */
export function voyageBudget(budget) {
  if (!budget || !Number.isInteger(budget.purchase) || !Number.isInteger(budget.fees)) return { coutRendu: null, parUnite: null };
  const total = budget.purchase + budget.fees;
  return { coutRendu: total, parUnite: Number.isInteger(budget.units) && budget.units > 0 ? Math.round(total / budget.units) : null };
}

/** GP02-F004: the cumulative declared value per period against the limit. Without a sourced limit: no verdict. */
export function limitCheck(voyages = [], limit) {
  const periods = {};
  for (const v of voyages) {
    const key = v.period ?? '—';
    periods[key] = (periods[key] ?? 0) + (v.valueDeclared ?? 0);
  }
  const ok = limit && Number.isInteger(limit.value) && known(limit.source) && known(limit.ruleVersion);
  if (!ok) return { statut: 'a_valider', periodes: periods, manquants: ['value', 'source', 'ruleVersion'].filter((f) => !known(limit?.[f])) };
  const depasse = Object.entries(periods).filter(([, sum]) => sum > limit.value).map(([period]) => period);
  return { statut: depasse.length > 0 ? 'depasse' : 'respecte', periodes: periods, limite: limit.value, source: limit.source, versionRegle: limit.ruleVersion, depasse };
}

/** GP02-F005/F006: the stock of a trip. The goods are not available until their release is proven. */
export function stockOf(voyage) {
  const u = voyage.units ?? {};
  const received = u.received ?? 0;
  const sold = u.sold ?? 0;
  const available = received + (u.returned ?? 0) - (u.lost ?? 0);
  const released = known(voyage.releaseProof);
  return {
    statut: received === 0 ? 'rien_recu' : released ? 'libere' : 'en_attente_liberation',
    // Not confirmed without the proof: never shown as available.
    disponible: released ? available - sold : null,
    restantes: received === 0 ? null : available - sold,
    tauxVendu: received > 0 ? Math.round((sold / received) * 100) : null,
  };
}

/** GP02-F005: the customs pieces of a trip; delivered goods without them stay waiting, the missing ones named. */
export const CUSTOMS_PIECES = ['invoiceRef', 'paymentRef', 'declarationRef'];
export function customsOf(voyage) {
  const c = voyage.customs ?? {};
  const manquants = CUSTOMS_PIECES.filter((k) => !known(c[k]));
  return { complet: manquants.length === 0, manquants, liberation: known(voyage.releaseProof) ? 'prouvee' : 'en_attente' };
}

/**
 * GP02-F007 (case: 70 sold at 1 000, unit cost 700 → margin 21 000): the margin of a lot. The landed cost is spread over
 * the units of the trip and only the units sold carry it (the unsold keep theirs); the trip's fees are in that landed cost,
 * so « other fees » are only those not already in it — never counted twice. Without net sales or a unit cost: not computed.
 */
export function lotMargin(voyage) {
  const unit = voyageBudget(voyage.budget).parUnite;
  const sold = voyage.units?.sold ?? 0;
  const s = voyage.sales ?? {};
  const prevision = unit !== null && Number.isInteger(s.plannedUnitPrice) && Number.isInteger(voyage.budget?.units) ? (s.plannedUnitPrice - unit) * voyage.budget.units : null;
  if (unit === null || !Number.isInteger(s.revenueNet)) return { realise: null, taux: null, coutVendu: null, prevision, manquant: unit === null ? 'coutUnitaire' : 'chiffreAffairesNet' };
  const coutVendu = unit * sold;
  const realise = s.revenueNet - coutVendu - (s.otherFees ?? 0);
  return { realise, taux: s.revenueNet === 0 ? null : Math.round((realise / s.revenueNet) * 10_000) / 10_000, coutVendu, prevision, manquant: null };
}

/** GP02-F008: the closing keeps the unsold, the missing pieces and what is still to collect; it deletes nothing. */
export function closingOf(voyage) {
  const stock = stockOf(voyage);
  const unsold = stock.restantes ?? 0;
  const s = voyage.sales ?? {};
  const aEncaisser = Number.isInteger(s.revenueNet) ? Math.max(0, s.revenueNet - (s.collected ?? 0)) : null;
  const pieces = customsOf(voyage).manquants;
  const ouvertes = [...(unsold > 0 ? ['invendus'] : []), ...(pieces.length ? ['piecesDouane'] : []), ...(aEncaisser ? ['encaissement'] : [])];
  return { cloture: known(voyage.closedAt), invendus: unsold, aEncaisser, piecesManquantes: pieces, obligationsOuvertes: ouvertes, suiviProlonge: ouvertes.length > 0, preuveLiberation: known(voyage.releaseProof) };
}

export function microView(micro, now = new Date()) {
  const m = micro ?? {};
  const voyages = (m.voyages ?? []).map((v) => ({ id: v.id, label: v.label ?? null, destination: v.destination ?? null, period: v.period ?? null, produits: productsCheck(v.products), budget: voyageBudget(v.budget), stock: stockOf(v), douane: customsOf(v), marge: lotMargin(v), cloture: closingOf(v) }));
  return { eligibilite: microEligibility(m, now), limites: limitCheck(m.voyages, m.limit), voyages };
}

/** The refusals of a save: a duplicate trip, a sale above the stock, a sale before the release proof. */
export function microViolations(micro) {
  const voyages = micro?.voyages ?? [];
  const ids = voyages.map((v) => v.id);
  if (new Set(ids).size !== ids.length) throw new HttpError(422, 'Each trip once', { reason: 'duplicateVoyage' });
  const same = voyages.filter((v) => known(v.destination) && known(v.startAt)).map((v) => `${v.destination.trim().toLowerCase()}|${v.startAt}`);
  if (new Set(same).size !== same.length) throw new HttpError(422, 'This trip already exists', { reason: 'duplicateVoyage' });
  for (const v of voyages) {
    const u = v.units ?? {};
    if ((u.sold ?? 0) > 0 && !known(v.releaseProof)) throw new HttpError(422, 'No sale before the proof of the release', { reason: 'notReleased', voyage: v.id });
    if ((u.sold ?? 0) > (u.received ?? 0) + (u.returned ?? 0) - (u.lost ?? 0)) throw new HttpError(422, 'A sale above the stock', { reason: 'salesExceedStock', voyage: v.id });
  }
}
