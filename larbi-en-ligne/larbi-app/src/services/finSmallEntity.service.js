/**
 * test.txt C1 / C2 (2026-12-16) — the financial statements of the small entities that keep a cash accounting
 * (« comptabilité de trésorerie », arrêté du 26 juillet 2008, annexe 2, JO n° 19 du 25 mars 2009, p. 65 à 67):
 * PE01 / PE02 (situation de fin d'exercice, minimal model and model with significant headings), PE03 (compte de
 * résultat simplifié) and PE04 (variation de trésorerie).
 *
 * The receipts and expenses are those the organisation already recorded: the settlements of its sale and purchase
 * invoices (nothing is entered twice). What the text asks the manager to establish at the closing by an
 * « inventaire extra-comptable » — treasury, stocks, fixed assets, loans, contributions, receipts and expenses
 * outside the invoices — is entered once per year (fin_small_entity_closings). The receivables and debts come from
 * the invoices still due. Nothing is forced to balance: the gaps are shown as controls. Presented, never certified.
 * Amounts in centimes.
 */
import { HttpError } from '../utils/httpError.js';

// The thresholds of the simplified accounting (arrêté du 26 juillet 2008, art. 2, p. 76): turnover excluding tax over
// two successive years, and 9 full-time employees at most. Not the IFU's thresholds.
export const SMALL_ENTITY_THRESHOLDS = { commerce: 1_000_000_000, production: 600_000_000, services: 300_000_000 };
export const SMALL_ENTITY_MAX_STAFF = 9;
export const SMALL_ENTITY_NATURES = Object.keys(SMALL_ENTITY_THRESHOLDS);
// The publics that may keep a cash accounting: liberal profession, auto-entrepreneur, micro-enterprise,
// micro-importer (manual, ch. 11.1 « Matrice des parcours »).
export const SMALL_ENTITY_PUBLICS = ['PUB-01', 'PUB-02', 'PUB-05', 'PUB-08'];
const NATURE_OF_PUBLIC = { 'PUB-01': 'services', 'PUB-08': 'commerce' };

// The figures of the closing inventory, all in centimes (the bank may be negative, the corrections signed).
export const CLOSING_FIELDS = [
  'caisseOuverture',
  'banqueOuverture',
  'caisseCloture',
  'banqueCloture',
  'stocksOuverture',
  'stocksCloture',
  'immobilisationsCloture',
  'dotations',
  'plusMoinsValues',
  'empruntsCloture',
  'correctionsEmprunts',
  'apportsNets',
  'autresRecettes',
  'autresDepenses',
  'autresMouvements',
];

const yearBounds = (year) => [new Date(Date.UTC(year, 0, 1)), new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999))];
const active = { archivedAt: null, deletedAt: null };

/** What remains due on the issued invoices of a kind at a date (each invoice at least 0). */
function dueAt(documents, payments, date) {
  const paid = new Map();
  for (const p of payments) if (new Date(p.receivedAt) <= date) paid.set(p.documentId, (paid.get(p.documentId) ?? 0) + p.value);
  const credited = new Map();
  for (const d of documents) {
    if (d.docType === 'credit_note' && d.relatedId && new Date(d.issuedAt) <= date) credited.set(d.relatedId, (credited.get(d.relatedId) ?? 0) + d.amountExcl + d.taxAmount);
  }
  let total = 0;
  for (const d of documents) {
    if (d.docType !== 'invoice' || new Date(d.issuedAt) > date) continue;
    total += Math.max(0, d.amountExcl + d.taxAmount - (credited.get(d.id) ?? 0) - (paid.get(d.id) ?? 0));
  }
  return Math.round(total);
}

/** The cash received (sales) or paid (purchases) in the year: settlements of invoices, less refunds on credit notes. */
function settledIn(documents, payments, [from, to]) {
  const kindOf = new Map(documents.map((d) => [d.id, d.docType]));
  let total = 0;
  for (const p of payments) {
    const at = new Date(p.receivedAt);
    if (at < from || at > to || !kindOf.has(p.documentId)) continue;
    total += kindOf.get(p.documentId) === 'credit_note' ? -p.value : p.value;
  }
  return Math.round(total);
}

/** The turnover excluding tax of a year: issued invoices less credit notes (deposits included, as invoiced). */
function turnoverOf(sales, [from, to]) {
  let total = 0;
  for (const d of sales) {
    const at = new Date(d.issuedAt);
    if (at < from || at > to) continue;
    if (d.docType === 'invoice') total += d.amountExcl;
    if (d.docType === 'credit_note') total -= d.amountExcl;
  }
  return Math.round(total);
}

const n = (values, key) => (Number.isFinite(values?.[key]) ? values[key] : 0);

export async function smallEntityStatements(prisma, ctx, { year } = {}) {
  const y = Number(year) || new Date().getUTCFullYear();
  const businessId = ctx.business.id;
  const [documents, payments, closing, previous, staff] = await Promise.all([
    prisma.finBusinessDocument.findMany({
      where: { businessId, ...active, OR: [{ docType: 'invoice', state: 'issued' }, { docType: 'credit_note' }] },
      select: { id: true, kind: true, docType: true, relatedId: true, issuedAt: true, amountExcl: true, taxAmount: true },
    }),
    prisma.finBusinessPayment.findMany({ where: { businessId, status: 'active', ...active }, select: { documentId: true, value: true, receivedAt: true } }),
    prisma.finSmallEntityClosing.findUnique({ where: { businessId_year: { businessId, year: y } } }),
    prisma.finSmallEntityClosing.findUnique({ where: { businessId_year: { businessId, year: y - 1 } } }),
    prisma.finBusinessEmployee.count({ where: { businessId, OR: [{ endedAt: null }, { endedAt: { gte: yearBounds(y)[1] } }], startedAt: { lte: yearBounds(y)[1] } } }),
  ]);
  const sales = documents.filter((d) => d.kind === 'sale');
  const purchases = documents.filter((d) => d.kind === 'purchase');
  const ids = (list) => new Set(list.map((d) => d.id));
  const [saleIds, purchaseIds] = [ids(sales), ids(purchases)];
  const salePayments = payments.filter((p) => saleIds.has(p.documentId));
  const purchasePayments = payments.filter((p) => purchaseIds.has(p.documentId));
  const bounds = yearBounds(y);
  const openingDate = new Date(bounds[0].getTime() - 1);

  // What the previous year's closing inventory said is this year's opening, unless this year's says otherwise.
  const own = closing?.values ?? {};
  const before = previous?.values ?? {};
  const v = { ...own };
  for (const [key, from] of [
    ['caisseOuverture', 'caisseCloture'],
    ['banqueOuverture', 'banqueCloture'],
    ['stocksOuverture', 'stocksCloture'],
  ]) {
    if (!Number.isFinite(v[key]) && Number.isFinite(before[from])) v[key] = before[from];
  }

  const recettesVentes = settledIn(sales, salePayments, bounds);
  const depensesAchats = settledIn(purchases, purchasePayments, bounds);
  const creances = { ouverture: dueAt(sales, salePayments, openingDate), cloture: dueAt(sales, salePayments, bounds[1]) };
  const dettes = { ouverture: dueAt(purchases, purchasePayments, openingDate), cloture: dueAt(purchases, purchasePayments, bounds[1]) };

  // PE03 — compte de résultat simplifié.
  const totalRecettes = recettesVentes + n(v, 'autresRecettes');
  const totalDepenses = depensesAchats + n(v, 'autresDepenses');
  const solde = totalRecettes - totalDepenses;
  const variationCreances = creances.cloture - creances.ouverture;
  const variationDettes = -(dettes.cloture - dettes.ouverture);
  const variationStocks = n(v, 'stocksCloture') - n(v, 'stocksOuverture');
  const correctionsEmprunts = n(v, 'correctionsEmprunts');
  const correctionsImmobilisations = -n(v, 'dotations') + n(v, 'plusMoinsValues');
  const resultat = solde + variationCreances + variationDettes + variationStocks + correctionsEmprunts + correctionsImmobilisations;
  const compteResultat = [
    { cle: 'recettesVentes', montant: recettesVentes, source: 'factures' },
    { cle: 'autresRecettes', montant: n(v, 'autresRecettes'), source: 'inventaire' },
    { cle: 'totalRecettes', montant: totalRecettes, nature: 'total' },
    { cle: 'depensesAchats', montant: depensesAchats, source: 'factures' },
    { cle: 'autresDepenses', montant: n(v, 'autresDepenses'), source: 'inventaire' },
    { cle: 'totalDepenses', montant: totalDepenses, nature: 'total' },
    { cle: 'solde', montant: solde, nature: 'total' },
    { cle: 'variationCreances', montant: variationCreances, source: 'factures' },
    { cle: 'variationDettes', montant: variationDettes, source: 'factures' },
    { cle: 'variationStocks', montant: variationStocks, source: 'inventaire' },
    { cle: 'correctionsEmprunts', montant: correctionsEmprunts, source: 'inventaire' },
    { cle: 'correctionsImmobilisations', montant: correctionsImmobilisations, source: 'inventaire' },
    { cle: 'resultat', montant: resultat, nature: 'total' },
  ];

  // PE04 — variation de trésorerie.
  const ouverture = n(v, 'caisseOuverture') + n(v, 'banqueOuverture');
  const cloture = n(v, 'caisseCloture') + n(v, 'banqueCloture');
  const variation = cloture - ouverture;
  const explique = n(v, 'apportsNets') + solde + n(v, 'autresMouvements');
  const variationTresorerie = [
    { cle: 'tresorerieOuverture', montant: ouverture },
    { cle: 'tresorerieCloture', montant: cloture },
    { cle: 'variation', montant: variation, nature: 'total' },
    { cle: 'apportsNets', montant: n(v, 'apportsNets'), source: 'inventaire' },
    { cle: 'solde', montant: solde },
    { cle: 'autresMouvements', montant: n(v, 'autresMouvements'), source: 'inventaire' },
    { cle: 'variationExpliquee', montant: explique, nature: 'total' },
  ];

  // PE01 / PE02 — situation de fin d'exercice. The capital (the holder's net worth) is what the assets leave once the
  // result and the debts are taken: it is deduced, never entered, so the two sides always meet.
  const caisse = n(v, 'caisseCloture');
  const banque = n(v, 'banqueCloture');
  const minimal = { actif: [{ cle: 'caisse', montant: caisse }, { cle: 'banque', montant: banque }], totalActif: caisse + banque };
  minimal.passif = [{ cle: 'capital', montant: minimal.totalActif - resultat, deduit: true }, { cle: 'resultat', montant: resultat }];
  minimal.totalPassif = minimal.totalActif;
  const assets = [
    { cle: 'immobilisations', montant: n(v, 'immobilisationsCloture') },
    { cle: 'stocks', montant: n(v, 'stocksCloture') },
    { cle: 'creances', montant: creances.cloture },
    { cle: 'caisse', montant: caisse },
    { cle: 'banque', montant: banque },
  ];
  const totalActif = assets.reduce((total, line) => total + line.montant, 0);
  const emprunts = n(v, 'empruntsCloture');
  const capital = totalActif - resultat - emprunts - dettes.cloture;
  const significant = assets.some((line) => !['caisse', 'banque'].includes(line.cle) && line.montant !== 0) || emprunts !== 0 || dettes.cloture !== 0;

  // Eligibility (art. 2): the turnover of the two last years and the staff, against the threshold of the nature.
  const nature = SMALL_ENTITY_NATURES.includes(v.nature) ? v.nature : (NATURE_OF_PUBLIC[ctx.business.publicKey] ?? null);
  const seuil = nature ? SMALL_ENTITY_THRESHOLDS[nature] : null;
  const ca = turnoverOf(sales, bounds);
  const caN1 = turnoverOf(sales, yearBounds(y - 1));
  const effectif = Number.isInteger(v.effectif) ? v.effectif : staff;
  const eligible = seuil === null ? null : ca <= seuil && caN1 <= seuil && effectif <= SMALL_ENTITY_MAX_STAFF;

  return {
    annee: y,
    source: 'Arrêté du 26 juillet 2008, annexe 2, JO n° 19 du 25 mars 2009, p. 65 à 67 et 76',
    inventaire: closing ? { ...closing.values, version: closing.version, majLe: closing.updatedAt } : null,
    ouverturesReprises: !closing && Boolean(previous),
    proposition: { ...v, nature, effectif },
    eligibilite: { nature, seuil, chiffreAffaires: ca, chiffreAffairesN1: caN1, effectif, effectifMax: SMALL_ENTITY_MAX_STAFF, eligible },
    factures: { creances, dettes, recettesVentes, depensesAchats },
    modeleSituation: significant ? 'PE02' : 'PE01',
    situationMinimale: minimal,
    situation: { actif: assets, totalActif, passif: [{ cle: 'capital', montant: capital, deduit: true }, { cle: 'resultat', montant: resultat }, { cle: 'sousTotal', montant: capital + resultat, nature: 'total' }, { cle: 'emprunts', montant: emprunts }, { cle: 'dettes', montant: dettes.cloture }], totalPassif: totalActif },
    compteResultat,
    variationTresorerie,
    controles: {
      resultat,
      // The treasury change the receipts, expenses and movements entered explain, against the real one.
      ecartTresorerie: variation - explique,
      inventaireSaisi: Boolean(closing),
    },
  };
}

/** Records (or corrects) the closing inventory of a year. */
export async function saveSmallEntityClosing(prisma, ctx, { annee, version, ...values }) {
  const businessId = ctx.business.id;
  const existing = await prisma.finSmallEntityClosing.findUnique({ where: { businessId_year: { businessId, year: annee } } });
  if (existing && version !== undefined && existing.version !== version) throw new HttpError(409, 'The closing inventory changed meanwhile', { reason: 'versionConflict' });
  const data = { values, updatedById: ctx.member?.userId ?? null };
  if (existing) return prisma.finSmallEntityClosing.update({ where: { id: existing.id }, data: { ...data, version: { increment: 1 } } });
  return prisma.finSmallEntityClosing.create({ data: { ...data, businessId, year: annee } });
}
