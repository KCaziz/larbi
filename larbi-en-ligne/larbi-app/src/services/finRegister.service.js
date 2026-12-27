/**
 * 2026-12-19 — the C01 level of the référentiel: the « registre des recettes et des achats / dépenses » of the
 * organisations that keep no SCF accounts (auto-entrepreneur, IFU micro-enterprise, liberal profession, micro-importer).
 * Manual 11.1: « Registre recettes et achats/dépenses utile ; IFU spécifique, CASNOS ; factures TTC » and « un module de
 * gestion ne doit pas transformer une simple obligation de registre en obligation générale SCF complète ».
 *
 * Nothing is entered twice: a receipt is a settlement of a sale invoice, an expense a settlement of a purchase
 * invoice (a refund on a credit note is a negative line). The turnover of the year is what was invoiced, credit notes
 * deducted, tax included (under the IFU a sale carries no VAT, so invoiced = TTC). The IFU and the CASNOS shown are
 * indicative: what is due is what the return declares. Amounts in centimes.
 */
import { DEFAULT_REGIME_OF_PUBLIC } from '../constants/finTaxRules.js';
import { CASNOS, IFU_AE, IFU_GENERAL } from '../constants/finFiscalSocialRules.js';
import { neutralise } from '../utils/csvSafe.js';
import { documentSettlement } from './finBusinessView.service.js';
import { cashPosition } from './finOwnerMoves.service.js';
import { aeClosingState } from './finAeClosing.service.js';

const yearBounds = (year) => [new Date(Date.UTC(year, 0, 1)), new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999))];
const active = { archivedAt: null, deletedAt: null };
const inYear = (date, [from, to]) => {
  const at = new Date(date);
  return at >= from && at <= to;
};
const isoDay = (date) => new Date(date).toISOString().slice(0, 10);
// The natures the IFU taxes at the sales rate (5 %); the others (services, liberal professions) at 12 %.
const SALES_NATURES = ['commerce', 'production', 'artisanat', 'importation', 'exportation', 'agriculture'];
const OTHER_NATURES = ['services', 'profession_liberale'];

/**
 * The turnover of a year, excluding tax (2026-12-20, the client: « pour l'IFU la TVA ne devrait pas être incluse »):
 * issued sale invoices less their credit notes. Under the IFU a sale carries no VAT, so it is also what was invoiced;
 * an invoice issued with VAT before that rule counts for its amount excluding tax.
 */
export function invoicedTurnover(sales, bounds) {
  let total = 0;
  for (const d of sales) {
    if (!inYear(d.issuedAt, bounds)) continue;
    if (d.docType === 'invoice') total += d.amountExcl;
    if (d.docType === 'credit_note') total -= d.amountExcl;
  }
  return Math.round(total);
}

/**
 * The refunds of a year (FINCLUDIA_PRO_Auto_Entrepreneur_Correctifs §3–4, 2026-12-20: « avoir lié à la facture → réduire
 * créance non payée ou créer solde à rembourser si déjà encaissé → remboursement effectif lié à l'avoir → mise à jour
 * unique du CA net et de la trésorerie. Avoir seul sans remboursement : pas de flux fictif »): one negative line per
 * refund actually paid on a credit note, at its date. A credit note alone moves no money — it lowers what is due or
 * leaves an amount to refund (« a_rembourser » in the list of invoices). The same for a supplier refund received.
 */
function refundLines(documents, payments, bounds) {
  const lines = [];
  const byId = new Map(documents.map((d) => [d.id, d]));
  for (const p of payments) {
    const c = byId.get(p.documentId);
    if (!c || c.docType !== 'credit_note' || !inYear(p.receivedAt, bounds)) continue;
    const invoice = byId.get(c.relatedId) ?? c;
    const ttc = c.amountExcl + c.taxAmount;
    const tva = ttc > 0 ? -Math.round((p.value * c.taxAmount) / ttc) : 0;
    const date = isoDay(p.receivedAt);
    lines.push({ documentId: invoice.id, avoirId: c.id, date, piece: c.number ?? null, nature: 'remboursement', libelle: c.label ?? invoice.label, tiers: invoice.contact?.name ?? c.contact?.name ?? null, mode: p.method ?? null, montant: -p.value, ht: -p.value - tva, tva, rembourse: { montant: p.value, date, mode: p.method ?? null } });
  }
  return lines;
}

/** The lines of the register of one kind (sale: receipts, purchase: expenses), in date order. */
function registerLines(documents, payments, bounds) {
  const byId = new Map(documents.map((d) => [d.id, d]));
  const lines = [...refundLines(documents, payments, bounds)];
  for (const p of payments) {
    const d = byId.get(p.documentId);
    if (!d || !inYear(p.receivedAt, bounds) || d.docType === 'credit_note') continue;
    const sign = d.docType === 'credit_note' ? -1 : 1;
    // 2026-12-20 (the client: « il faut faire la différence entre tout cela »): a settlement is split between its
    // amount excluding tax and its VAT, in the proportion of its document.
    const ttc = d.amountExcl + d.taxAmount;
    const montant = Math.round(sign * p.value);
    const tva = ttc > 0 ? Math.round((montant * d.taxAmount) / ttc) : 0;
    lines.push({
      documentId: d.id,
      date: isoDay(p.receivedAt),
      piece: d.number ?? null,
      nature: d.docType === 'credit_note' ? 'avoir' : 'facture',
      libelle: d.label,
      tiers: d.contact?.name ?? null,
      mode: p.method ?? null,
      montant,
      ht: montant - tva,
      tva,
    });
  }
  lines.sort((a, b) => a.date.localeCompare(b.date) || String(a.piece).localeCompare(String(b.piece)));
  let cumul = 0;
  for (const line of lines) line.cumul = cumul += line.montant;
  return lines;
}

/** The IFU part (« biens » 5 %, « services » 12 %) of a sale: its own, else the activity declared in the profile. */
export const ifuPartOf = (document, nature) => document.ifuNature ?? (SALES_NATURES.includes(nature) ? 'biens' : OTHER_NATURES.includes(nature) ? 'services' : null);

/**
 * The taxable turnover of the year (2026-12-20, the client: « le chiffre d'affaires est calculé sur l'ensemble des
 * factures encaissées, pas émises et non réglées ; c'est sur la base du net et les seules charges à déduire sont celles
 * des remboursements clients qui ont résilié leurs contrats et les avoirs, pas d'autres »): the sale invoices collected
 * in the year, excluding tax, less the refunds and the credit notes — never the expenses. The register of receipts and
 * expenses is the auto-entrepreneur's own table; it is not the base of the IFU.
 */
export function taxableTurnover(receiptLines) {
  const encaisse = receiptLines.filter((l) => l.nature === 'facture').reduce((s, l) => s + l.ht, 0);
  const remboursements = -receiptLines.filter((l) => l.nature !== 'facture').reduce((s, l) => s + l.ht, 0);
  return { encaisse, remboursements, net: Math.max(0, encaisse - remboursements) };
}

/**
 * The indicative IFU of the year: the base is the taxable turnover (taxableTurnover) — the invoices collected, excluding
 * tax, less the refunds and credit notes, never below zero. Auto-entrepreneur: 0,5 %. General IFU: a
 * mixed activity is taxed at the rate of each part, the net being shared in the proportion of the receipts of each
 * part (goods 5 %, services 12 %); a receipt whose part is unknown leaves the IFU not computed. The minimum applies to
 * the total. `receipts` = { biens, services, inconnue } (centimes).
 */
export function indicativeIfu({ publicKey }, { encaisse, remboursements = 0, receipts = {} }) {
  const net = Math.max(0, encaisse - remboursements);
  const base = { encaisse, remboursements, net };
  if (publicKey === 'PUB-02') {
    const avant = Math.round(net * IFU_AE.rate);
    return { bareme: 'ae', base, taux: IFU_AE.rate, minimum: IFU_AE.minimum, avantMinimum: avant, montant: Math.max(avant, IFU_AE.minimum), plafond: IFU_AE.ceiling };
  }
  const { biens = 0, services = 0, inconnue = 0 } = receipts;
  if (inconnue > 0 || (biens <= 0 && services <= 0 && encaisse > 0)) {
    return { bareme: 'general', base, taux: null, minimum: IFU_GENERAL.minimum, avantMinimum: null, montant: null, plafond: IFU_GENERAL.ceiling, manque: 'nature' };
  }
  const shareBiens = biens + services > 0 ? biens / (biens + services) : 0;
  const baseBiens = Math.round(net * shareBiens);
  const parts = [
    { partie: 'biens', base: baseBiens, taux: IFU_GENERAL.salesRate, montant: Math.round(baseBiens * IFU_GENERAL.salesRate) },
    { partie: 'services', base: net - baseBiens, taux: IFU_GENERAL.otherRate, montant: Math.round((net - baseBiens) * IFU_GENERAL.otherRate) },
  ].filter((p) => p.base > 0 || (p.partie === 'biens' ? biens > 0 : services > 0));
  const avant = parts.reduce((sum, p) => sum + p.montant, 0);
  const taux = parts.length === 1 ? parts[0].taux : null;
  return { bareme: 'general', base, taux, ventilation: parts.length > 1 ? parts : null, minimum: IFU_GENERAL.minimum, avantMinimum: avant, montant: Math.max(avant, IFU_GENERAL.minimum), plafond: IFU_GENERAL.ceiling };
}

/** What the register of a year holds: its lines, totals, the turnover against the ceiling, the indicative IFU. */
export async function registerFigures(prisma, business, year, period = null) {
  // AE correctifs T12: a year wholly before a change of status is read under the status it had then (the AE register,
  // its IFU and ceiling), the following ones under the new one.
  const later = await prisma.finBusinessStatusChange.findFirst({ where: { businessId: business.id, effectiveAt: { gt: new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)) } }, orderBy: { effectiveAt: 'asc' } });
  if (later) business = { ...business, publicKey: later.fromPublic, taxRegime: later.fromRegime, legalForm: later.fromLegalForm };
  const bounds = yearBounds(year);
  const [documents, payments, identity] = await Promise.all([
    prisma.finBusinessDocument.findMany({
      where: { businessId: business.id, ...active, OR: [{ docType: 'invoice', state: 'issued' }, { docType: 'credit_note' }] },
      select: { id: true, kind: true, docType: true, number: true, label: true, issuedAt: true, dueAt: true, amountExcl: true, taxAmount: true, ifuNature: true, relatedId: true, currency: true, foreignCurrency: true, foreignAmountExcl: true, foreignTaxAmount: true, archivedAt: true, deletedAt: true, contact: { select: { name: true } } },
    }),
    prisma.finBusinessPayment.findMany({ where: { businessId: business.id, status: 'active', ...active }, select: { id: true, documentId: true, value: true, currency: true, status: true, archivedAt: true, deletedAt: true, receivedAt: true, method: true } }),
    business.userId ? prisma.userProIdentity.findUnique({ where: { userId: business.userId }, select: { profile: true } }) : null,
  ]);
  const sales = documents.filter((d) => d.kind === 'sale');
  const purchases = documents.filter((d) => d.kind === 'purchase');
  const recettes = registerLines(sales, payments, bounds);
  const depenses = registerLines(purchases, payments, bounds);
  const total = (lines, key = 'montant') => lines.reduce((s, l) => s + l[key], 0);
  const caFacture = invoicedTurnover(sales, bounds);
  const caPrecedent = invoicedTurnover(sales, yearBounds(year - 1));
  const regime = business.taxRegime ?? DEFAULT_REGIME_OF_PUBLIC[business.publicKey] ?? null;
  const nature = identity?.profile?.activityNature ?? null;
  const sommeRecettes = total(recettes);
  const sommeDepenses = total(depenses);
  const saleById = new Map(sales.map((d) => [d.id, d]));
  const receipts = { biens: 0, services: 0, inconnue: 0 };
  for (const l of recettes) receipts[ifuPartOf(saleById.get(l.documentId) ?? {}, nature) ?? 'inconnue'] += l.ht;
  const imposable = taxableTurnover(recettes);
  const imposablePrecedent = taxableTurnover(registerLines(sales, payments, yearBounds(year - 1)));
  // 2026-12-20 (the client: « il faut signaler celles qui n'ont pas été totalement ou partiellement payées »): the
  // receipts are the base, so a sale invoice not or partly collected at the end of the year is listed with what is
  // still due — it is not in the base of the year.
  const [, end] = bounds;
  const nonEncaissees = [];
  for (const d of sales) {
    if (d.docType !== 'invoice' || new Date(d.issuedAt) > end) continue;
    const paidByEnd = payments.filter((p) => p.documentId === d.id && new Date(p.receivedAt) <= end);
    const st = documentSettlement(d, paidByEnd, sales.filter((c) => c.docType === 'credit_note' && new Date(c.issuedAt) <= end));
    if (st.outstanding > 0 && st.state !== 'cancelled') {
      nonEncaissees.push({ documentId: d.id, piece: d.number ?? null, date: isoDay(d.issuedAt), tiers: d.contact?.name ?? null, libelle: d.label, total: st.net, encaisse: st.settled, reste: st.outstanding, pourcentageDu: st.net > 0 ? Math.round((st.outstanding / st.net) * 1000) / 10 : null, etat: st.settled > 0 ? 'partielle' : 'impayee' });
    }
  }
  nonEncaissees.sort((a, b) => a.date.localeCompare(b.date));
  // 2026-12-20 (the client: « recenser les factures échues, payées, non payées, et les fournisseurs payés, non payés »):
  // every invoice of the year, sales and purchases, with what was paid, what is still due (and its share), and its state
  // today — paid, partly paid, unpaid, overdue, or money owed back after a credit note.
  const now = new Date();
  const invoicesOf = (docs) =>
    docs
      .filter((d) => d.docType === 'invoice' && inYear(d.issuedAt, bounds))
      .map((d) => {
        const st = documentSettlement(d, payments, docs.filter((c) => c.docType === 'credit_note'));
        const late = d.dueAt && st.outstanding > 0 && new Date(d.dueAt) < now;
        const etat = st.state === 'cancelled' ? 'annulee' : st.outstanding < 0 ? 'a_rembourser' : st.outstanding === 0 ? 'payee' : late ? 'echue' : st.settled > 0 ? 'partielle' : 'impayee';
        // The credit note to refund on (the latest one), when money is owed back.
        const avoir = st.outstanding < 0 ? docs.filter((c) => c.docType === 'credit_note' && c.relatedId === d.id).sort((a, b) => new Date(b.issuedAt) - new Date(a.issuedAt))[0] : null;
        return { documentId: d.id, piece: d.number ?? null, date: isoDay(d.issuedAt), echeance: d.dueAt ? isoDay(d.dueAt) : null, tiers: d.contact?.name ?? null, libelle: d.label, total: st.net, regle: st.settled - st.refunded, reste: st.outstanding, pourcentageDu: st.net > 0 && st.outstanding > 0 ? Math.round((st.outstanding / st.net) * 1000) / 10 : 0, etat, ...(avoir ? { avoirId: avoir.id, avoirDate: isoDay(avoir.issuedAt) } : {}) };
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  const factures = { ventes: invoicesOf(sales), achats: invoicesOf(purchases) };
  const resume = (rows) => ({ nombre: rows.length, reste: rows.filter((r) => r.reste > 0).reduce((s, r) => s + r.reste, 0), payees: rows.filter((r) => r.etat === 'payee').length, partielles: rows.filter((r) => r.etat === 'partielle').length, impayees: rows.filter((r) => r.etat === 'impayee').length, echues: rows.filter((r) => r.etat === 'echue').length });
  factures.resume = { ventes: resume(factures.ventes), achats: resume(factures.achats) };
  const ifu = regime === 'ifu' ? { ...indicativeIfu({ publicKey: business.publicKey }, { encaisse: imposable.encaisse, remboursements: imposable.remboursements, receipts }), encaissementsParPartie: receipts } : null;
  const plafond = ifu?.plafond ?? null;
  // AE correctifs §2 « Accueil et filtres » (2026-12-20): the management figures of a chosen period (the month, the
  // year, or from one day to another) — the IFU, the ceiling and the register stay those of the year.
  const pb = period ? [new Date(`${period.from}T00:00:00.000Z`), new Date(`${period.to}T23:59:59.999Z`)] : bounds;
  const sumLines = (lines) => lines.reduce((sum, l) => sum + l.montant, 0);
  const gestion = await managementFigures(prisma, business, pb, {
    recettes: period ? sumLines(registerLines(sales, payments, pb)) : sommeRecettes,
    depenses: period ? sumLines(registerLines(purchases, payments, pb)) : sommeDepenses,
    caFacture: period ? invoicedTurnover(sales, pb) : caFacture,
    balances: { ventes: openBalances(sales, payments, pb[1]), achats: openBalances(purchases, payments, pb[1]) },
  });
  gestion.periode = { debut: isoDay(pb[0]), fin: isoDay(pb[1]) };
  const tvaCollectee = total(recettes, 'tva');
  const tvaDeductible = total(depenses, 'tva');
  return {
    annee: year,
    regime,
    nature,
    niveau: identity?.profile?.accountingRegime ?? null,
    recettes,
    depenses,
    totaux: { recettes: sommeRecettes, depenses: sommeDepenses, solde: sommeRecettes - sommeDepenses },
    // Excluding tax, and the VAT apart: collected on the receipts, deductible on the expenses (IFU: none on the sales,
    // and the VAT paid on a purchase is part of its cost, it is not deducted).
    horsTaxe: regime === 'ifu' ? null : { recettes: sommeRecettes - tvaCollectee, depenses: sommeDepenses - tvaDeductible, solde: sommeRecettes - tvaCollectee - (sommeDepenses - tvaDeductible) },
    tva: regime === 'ifu' ? null : { collectee: tvaCollectee, deductible: tvaDeductible, nette: tvaCollectee - tvaDeductible },
    chiffreAffaires: { facture: caFacture, encaisse: sommeRecettes, anneePrecedente: caPrecedent },
    // The taxable turnover, apart from the register's receipts and expenses (the client, 2026-12-20).
    caImposable: imposable,
    // 2026-12-20 (the client: « pour le plafond, pas facturé : encaissé, avec soustraction des avoirs et des
    // remboursements des contrats annulés des clients »): the ceiling is read against the taxable turnover.
    seuil: plafond === null ? null : { plafond, base: imposable.net, part: Math.round((imposable.net / plafond) * 10000) / 10000, depasse: imposable.net > plafond, depassePrecedent: imposablePrecedent.net > plafond },
    ifu,
    factures,
    nonEncaissees: { lignes: nonEncaissees, nombre: nonEncaissees.length, reste: nonEncaissees.reduce((sum, l) => sum + l.reste, 0), impayees: nonEncaissees.filter((l) => l.etat === 'impayee').length, partielles: nonEncaissees.filter((l) => l.etat === 'partielle').length },
    // The auto-entrepreneur's flat CASNOS (optional: at the ordinary rate, 15 % of the income).
    casnos: business.publicKey === 'PUB-02' ? { forfait: CASNOS.aeFlat, tauxOrdinaire: CASNOS.rate } : null,
    gestion,
    cloture: business.publicKey === 'PUB-02' ? await aeClosingState(prisma, business, year) : null,
    vide: recettes.length === 0 && depenses.length === 0 && caFacture === 0,
  };
}

/**
 * The management figures of a year (FINCLUDIA_PRO_Auto_Entrepreneur_Correctifs §4 and §6, 2026-12-20), all made of the
 * same confirmed events as the register:
 * - CA facturé net: invoices issued − credit notes (commercial, never added to the collected turnover);
 * - CA encaissé net: receipts − refunds actually paid; dépenses nettes: purchases paid TTC − supplier refunds received;
 * - marge de trésorerie d'activité = CA encaissé net − dépenses nettes, its rate if the turnover is above 0 (not a profit);
 * - créances / dettes still due (and overdue) at the end of the year, the credits to refund apart;
 * - the cash: opening (with the opening balances of the year), in, out, end and change, by account (bank, till), the
 *   movements outside the activity by nature;
 * - excédent après obligations = marge − IFU paid − CASNOS paid − interest paid; loans and the owner's money apart.
 */
/**
 * What every invoice issued up to the end of the period still owes at that date, whatever its year (AE correctifs §4:
 * « les soldes de créances/dettes sont calculés à la date de fin de période sur l'historique complet »): its amount
 * after its credit notes, less what was settled, plus what was refunded, all up to that date. Overdue when its due
 * date is passed at that date (or today, if earlier).
 */
function openBalances(docs, payments, end) {
  const at = new Date(Math.min(end.getTime(), Date.now()));
  const credits = docs.filter((c) => c.docType === 'credit_note' && new Date(c.issuedAt) <= end);
  const paid = payments.filter((p) => new Date(p.receivedAt) <= end);
  let reste = 0;
  let echues = 0;
  let aRembourser = 0;
  for (const d of docs) {
    if (d.docType !== 'invoice' || new Date(d.issuedAt) > end) continue;
    const st = documentSettlement(d, paid, credits);
    if (st.state === 'cancelled') continue;
    if (st.outstanding > 0) {
      reste += st.outstanding;
      if (d.dueAt && new Date(d.dueAt) < at) echues += st.outstanding;
    } else if (st.outstanding < 0) aRembourser -= st.outstanding;
  }
  return { reste, echues, aRembourser };
}

async function managementFigures(prisma, business, [from, to], { recettes, depenses, caFacture, balances }) {
  const [avant, fin, openings] = await Promise.all([
    cashPosition(prisma, business, new Date(from.getTime() - 1)),
    cashPosition(prisma, business, to),
    prisma.finBusinessOwnerMove.findMany({ where: { businessId: business.id, deletedAt: null, kind: 'solde_initial', movedAt: { gte: from, lte: to } }, select: { value: true, method: true } }),
  ]);
  const delta = (k) => (fin.parNature[k] ?? 0) - (avant.parNature[k] ?? 0);
  const openTill = openings.filter((m) => m.method === 'cash').reduce((sum, m) => sum + m.value, 0);
  const openBank = openings.reduce((sum, m) => sum + m.value, 0) - openTill;
  const ouverture = { total: avant.fin + openBank + openTill, banque: avant.comptes.banque + openBank, caisse: avant.comptes.caisse + openTill };
  const entrees = fin.encaissements - avant.encaissements + fin.horsActivite.entrees - avant.horsActivite.entrees;
  const sorties = fin.decaissements - avant.decaissements + fin.horsActivite.sorties - avant.horsActivite.sorties;
  const marge = recettes - depenses;
  const horsActivite = Object.fromEntries(['apport', 'retrait', 'emprunt', 'remb_emprunt', 'interets', 'impot', 'cotisation', 'vers_caisse', 'vers_banque'].map((k) => [k, delta(k)]));
  return {
    caFactureNet: caFacture,
    caEncaisseNet: recettes,
    depensesNettes: depenses,
    marge: { montant: marge, taux: recettes > 0 ? Math.round((marge / recettes) * 10000) / 100 : null },
    creances: { reste: balances.ventes.reste, echues: balances.ventes.echues },
    dettes: { reste: balances.achats.reste, echues: balances.achats.echues },
    aRembourser: { clients: balances.ventes.aRembourser, fournisseurs: balances.achats.aRembourser },
    tresorerie: { ouverture, entrees, sorties, fin: { total: fin.fin, banque: fin.comptes.banque, caisse: fin.comptes.caisse }, variation: fin.fin - ouverture.total, soldeDepartSaisi: fin.soldeDepartSaisi },
    horsActivite,
    excedent: marge - horsActivite.impot - horsActivite.cotisation - horsActivite.interets,
  };
}

export async function register(prisma, ctx, { year, from, to } = {}) {
  const y = Number(year) || new Date().getUTCFullYear();
  return registerFigures(prisma, ctx.business, y, from && to ? { from, to } : null);
}

/** The register as a CSV file (one line per receipt or expense, then the totals). */
export function registerCsv(r) {
  const money = (v) => (v === null || v === undefined ? '' : (v / 100).toFixed(2));
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : neutralise(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [['registre', 'date', 'piece', 'nature', 'libelle', 'tiers', 'mode', 'montant', 'cumul', 'hors_taxe', 'tva']];
  for (const [name, lines] of [['recettes', r.recettes], ['depenses', r.depenses]]) {
    for (const l of lines) rows.push([name, l.date, l.piece, l.nature, l.libelle, l.tiers, l.mode, money(l.montant), money(l.cumul), money(l.ht), money(l.tva)]);
  }
  rows.push(['total_recettes', '', '', '', '', '', '', money(r.totaux.recettes), '']);
  rows.push(['total_depenses', '', '', '', '', '', '', money(r.totaux.depenses), '']);
  rows.push(['chiffre_affaires_facture', '', '', '', '', '', '', money(r.chiffreAffaires.facture), '']);
  if (r.ifu) rows.push(['ifu_indicatif', '', '', '', '', '', '', money(r.ifu.montant), '']);
  if (r.tva) {
    rows.push(['recettes_hors_taxe', '', '', '', '', '', '', money(r.horsTaxe.recettes), '']);
    rows.push(['depenses_hors_taxe', '', '', '', '', '', '', money(r.horsTaxe.depenses), '']);
    rows.push(['tva_collectee', '', '', '', '', '', '', money(r.tva.collectee), '']);
    rows.push(['tva_deductible', '', '', '', '', '', '', money(r.tva.deductible), '']);
  }
  return `﻿${rows.map((row) => row.map(esc).join(';')).join('\r\n')}\r\n`;
}
