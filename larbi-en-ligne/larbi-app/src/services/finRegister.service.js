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

/** The turnover of a year, tax included: issued sale invoices less their credit notes. */
export function invoicedTurnover(sales, bounds) {
  let total = 0;
  for (const d of sales) {
    if (!inYear(d.issuedAt, bounds)) continue;
    const ttc = d.amountExcl + d.taxAmount;
    if (d.docType === 'invoice') total += ttc;
    if (d.docType === 'credit_note') total -= ttc;
  }
  return Math.round(total);
}

/** The lines of the register of one kind (sale: receipts, purchase: expenses), in date order. */
function registerLines(documents, payments, bounds) {
  const byId = new Map(documents.map((d) => [d.id, d]));
  const lines = [];
  for (const p of payments) {
    const d = byId.get(p.documentId);
    if (!d || !inYear(p.receivedAt, bounds)) continue;
    const sign = d.docType === 'credit_note' ? -1 : 1;
    lines.push({
      date: isoDay(p.receivedAt),
      piece: d.number ?? null,
      nature: d.docType === 'credit_note' ? 'avoir' : 'facture',
      libelle: d.label,
      tiers: d.contact?.name ?? null,
      mode: p.method ?? null,
      montant: Math.round(sign * p.value),
    });
  }
  lines.sort((a, b) => a.date.localeCompare(b.date) || String(a.piece).localeCompare(String(b.piece)));
  let cumul = 0;
  for (const line of lines) line.cumul = cumul += line.montant;
  return lines;
}

/** The indicative IFU of the year on `turnover`, or null with the reason it is not computed. */
export function indicativeIfu({ publicKey, nature }, turnover) {
  if (publicKey === 'PUB-02') {
    const avant = Math.round(turnover * IFU_AE.rate);
    return { bareme: 'ae', taux: IFU_AE.rate, minimum: IFU_AE.minimum, avantMinimum: avant, montant: Math.max(avant, IFU_AE.minimum), plafond: IFU_AE.ceiling };
  }
  const rate = SALES_NATURES.includes(nature) ? IFU_GENERAL.salesRate : OTHER_NATURES.includes(nature) ? IFU_GENERAL.otherRate : null;
  if (rate === null) return { bareme: 'general', taux: null, minimum: IFU_GENERAL.minimum, avantMinimum: null, montant: null, plafond: IFU_GENERAL.ceiling, manque: 'nature' };
  const avant = Math.round(turnover * rate);
  return { bareme: 'general', taux: rate, minimum: IFU_GENERAL.minimum, avantMinimum: avant, montant: Math.max(avant, IFU_GENERAL.minimum), plafond: IFU_GENERAL.ceiling };
}

/** What the register of a year holds: its lines, totals, the turnover against the ceiling, the indicative IFU. */
export async function registerFigures(prisma, business, year) {
  const bounds = yearBounds(year);
  const [documents, payments, identity] = await Promise.all([
    prisma.finBusinessDocument.findMany({
      where: { businessId: business.id, ...active, OR: [{ docType: 'invoice', state: 'issued' }, { docType: 'credit_note' }] },
      select: { id: true, kind: true, docType: true, number: true, label: true, issuedAt: true, amountExcl: true, taxAmount: true, contact: { select: { name: true } } },
    }),
    prisma.finBusinessPayment.findMany({ where: { businessId: business.id, status: 'active', ...active }, select: { documentId: true, value: true, receivedAt: true, method: true } }),
    business.userId ? prisma.userProIdentity.findUnique({ where: { userId: business.userId }, select: { profile: true } }) : null,
  ]);
  const sales = documents.filter((d) => d.kind === 'sale');
  const purchases = documents.filter((d) => d.kind === 'purchase');
  const recettes = registerLines(sales, payments, bounds);
  const depenses = registerLines(purchases, payments, bounds);
  const total = (lines) => lines.reduce((s, l) => s + l.montant, 0);
  const caFacture = invoicedTurnover(sales, bounds);
  const caPrecedent = invoicedTurnover(sales, yearBounds(year - 1));
  const regime = business.taxRegime ?? DEFAULT_REGIME_OF_PUBLIC[business.publicKey] ?? null;
  const nature = identity?.profile?.activityNature ?? null;
  const ifu = regime === 'ifu' ? indicativeIfu({ publicKey: business.publicKey, nature }, caFacture) : null;
  const plafond = ifu?.plafond ?? null;
  const sommeRecettes = total(recettes);
  const sommeDepenses = total(depenses);
  return {
    annee: year,
    regime,
    nature,
    niveau: identity?.profile?.accountingRegime ?? null,
    recettes,
    depenses,
    totaux: { recettes: sommeRecettes, depenses: sommeDepenses, solde: sommeRecettes - sommeDepenses },
    chiffreAffaires: { facture: caFacture, encaisse: sommeRecettes, anneePrecedente: caPrecedent },
    seuil: plafond === null ? null : { plafond, part: Math.round((caFacture / plafond) * 10000) / 10000, depasse: caFacture > plafond, depassePrecedent: caPrecedent > plafond },
    ifu,
    // The auto-entrepreneur's flat CASNOS (optional: at the ordinary rate, 15 % of the income).
    casnos: business.publicKey === 'PUB-02' ? { forfait: CASNOS.aeFlat, tauxOrdinaire: CASNOS.rate } : null,
    vide: recettes.length === 0 && depenses.length === 0 && caFacture === 0,
  };
}

export async function register(prisma, ctx, { year } = {}) {
  const y = Number(year) || new Date().getUTCFullYear();
  return registerFigures(prisma, ctx.business, y);
}

/** The register as a CSV file (one line per receipt or expense, then the totals). */
export function registerCsv(r) {
  const money = (v) => (v === null || v === undefined ? '' : (v / 100).toFixed(2));
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [['registre', 'date', 'piece', 'nature', 'libelle', 'tiers', 'mode', 'montant', 'cumul']];
  for (const [name, lines] of [['recettes', r.recettes], ['depenses', r.depenses]]) {
    for (const l of lines) rows.push([name, l.date, l.piece, l.nature, l.libelle, l.tiers, l.mode, money(l.montant), money(l.cumul)]);
  }
  rows.push(['total_recettes', '', '', '', '', '', '', money(r.totaux.recettes), '']);
  rows.push(['total_depenses', '', '', '', '', '', '', money(r.totaux.depenses), '']);
  rows.push(['chiffre_affaires_facture', '', '', '', '', '', '', money(r.chiffreAffaires.facture), '']);
  if (r.ifu) rows.push(['ifu_indicatif', '', '', '', '', '', '', money(r.ifu.montant), '']);
  return `﻿${rows.map((row) => row.map(esc).join(';')).join('\r\n')}\r\n`;
}
