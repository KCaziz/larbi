import { createHash, randomBytes } from 'node:crypto';
import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { documentSettlement, documentTotal } from './finBusinessView.service.js';
import { neutralise } from '../utils/csvSafe.js';
import { bankGap, informationAge } from './finFreshnessMeasures.service.js';

// Rapports (2026-12-07, test.txt section 2):
//   ECR-0149 « Choisir un rapport de gestion » : catalogue, modèles et paramètres (période, devise, périmètre) ;
//     « Prévisualiser ; Configurer ; Générer » ; « Aucun historique : modèle vierge ».
//   ECR-0150 « Sélectionner indicateurs et présentation » : modèle, champs, groupements, filtres, règles
//     d'agrégation ; « Seulement colonnes et formules préapprouvées, pas requête SQL libre » ; « Champ hors droit :
//     refus » ; « Générer ; Sauvegarder modèle ; Contrôler ».
//   ECR-0151 « Suivre les rapports produits et partagés » : « Instantané immuable, lien signé court et audit des
//     destinataires » ; « Télécharger ; Annuler partage ; Voir audit » ; « Lien expiré : demander nouveau ».
// A report reads the organisation's own records only, in its currency; what cannot be counted in that currency
// (an invoice in another currency for what was settled) is said, never guessed.

const DAY = 86_400_000;
export const MAX_SHARE_DAYS = 30;
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const round = (v) => (v === null ? null : Math.round(v));

// ---- the pre-approved columns ------------------------------------------------------------------------

export const AGGREGATIONS = ['somme', 'moyenne', 'min', 'max', 'nombre'];
export const SOURCES = {
  documents: {
    dimensions: ['mois', 'trimestre', 'annee', 'sens', 'tiers', 'famille', 'etat', 'anciennete'],
    mesures: ['montantHT', 'tva', 'montantTTC', 'encaisse', 'resteDu', 'nombre'],
    filtres: ['sens', 'etat', 'tiersId', 'famille'],
  },
  paiements: {
    dimensions: ['mois', 'trimestre', 'annee', 'sens', 'tiers', 'mode'],
    mesures: ['montant', 'nombre'],
    filtres: ['sens', 'tiersId', 'mode'],
  },
};
const MONEY_MEASURES = new Set(['montantHT', 'tva', 'montantTTC', 'encaisse', 'resteDu', 'montant']);
const AGE_ORDER = ['nonEchu', 'retard0_30', 'retard31_60', 'retard61_90', 'retardPlus90', 'solde'];

// ECR-0149: the catalogue — each report is a model of the builder, with its title and its default period.
export const CATALOGUE = {
  activite: { source: 'documents', groupements: ['mois', 'sens'], mesures: [{ champ: 'montantHT', agregation: 'somme' }, { champ: 'montantTTC', agregation: 'somme' }, { champ: 'nombre', agregation: 'nombre' }], filtres: {} },
  ventes: { source: 'documents', groupements: ['tiers'], mesures: [{ champ: 'montantHT', agregation: 'somme' }, { champ: 'encaisse', agregation: 'somme' }, { champ: 'resteDu', agregation: 'somme' }, { champ: 'nombre', agregation: 'nombre' }], filtres: { sens: 'vente' } },
  achats: { source: 'documents', groupements: ['famille'], mesures: [{ champ: 'montantHT', agregation: 'somme' }, { champ: 'tva', agregation: 'somme' }, { champ: 'nombre', agregation: 'nombre' }], filtres: { sens: 'achat' } },
  creances: { source: 'documents', groupements: ['anciennete'], mesures: [{ champ: 'resteDu', agregation: 'somme' }, { champ: 'nombre', agregation: 'nombre' }], filtres: { sens: 'vente' } },
  dettes: { source: 'documents', groupements: ['anciennete'], mesures: [{ champ: 'resteDu', agregation: 'somme' }, { champ: 'nombre', agregation: 'nombre' }], filtres: { sens: 'achat' } },
  encaissements: { source: 'paiements', groupements: ['mois', 'sens'], mesures: [{ champ: 'montant', agregation: 'somme' }, { champ: 'nombre', agregation: 'nombre' }], filtres: {} },
};
export const CATALOGUE_KEYS = Object.keys(CATALOGUE);

/** « Contrôler »: only pre-approved names; « Champ hors droit : refus ». Returns the problems (empty = valid). */
export function checkDefinition(def) {
  const problems = [];
  const source = SOURCES[def.source];
  if (!source) return [{ element: 'source', valeur: def.source, raison: 'unknownSource' }];
  if (!Array.isArray(def.mesures) || def.mesures.length === 0) problems.push({ element: 'mesures', valeur: null, raison: 'measureRequired' });
  for (const m of def.mesures ?? []) {
    if (!source.mesures.includes(m.champ)) problems.push({ element: 'mesures', valeur: m.champ, raison: 'fieldNotAllowed' });
    if (!AGGREGATIONS.includes(m.agregation)) problems.push({ element: 'agregation', valeur: m.agregation, raison: 'aggregationNotAllowed' });
    if (m.champ === 'nombre' && m.agregation !== 'nombre') problems.push({ element: 'agregation', valeur: m.agregation, raison: 'countOnly' });
  }
  for (const g of def.groupements ?? []) if (!source.dimensions.includes(g)) problems.push({ element: 'groupements', valeur: g, raison: 'fieldNotAllowed' });
  if (new Set(def.groupements ?? []).size !== (def.groupements ?? []).length) problems.push({ element: 'groupements', valeur: null, raison: 'groupingTwice' });
  for (const k of Object.keys(def.filtres ?? {})) if (!source.filtres.includes(k)) problems.push({ element: 'filtres', valeur: k, raison: 'fieldNotAllowed' });
  return problems;
}

// ---- reading the rows -----------------------------------------------------------------------------

const monthOf = (d) => new Date(d).toISOString().slice(0, 7);
const quarterOf = (d) => {
  const date = new Date(d);
  return `${date.getUTCFullYear()}-T${Math.floor(date.getUTCMonth() / 3) + 1}`;
};
const SENS = { sale: 'vente', purchase: 'achat' };
const STATE = { paid: 'payee', overpaid: 'payee', partial: 'partielle', unpaid: 'impayee', cancelled: 'annulee' };

function ageOf(doc, outstanding, at) {
  if (outstanding === null || outstanding <= 0) return 'solde';
  if (!doc.dueAt || new Date(doc.dueAt) >= at) return 'nonEchu';
  const late = Math.floor((at - new Date(doc.dueAt)) / DAY);
  if (late <= 30) return 'retard0_30';
  if (late <= 60) return 'retard31_60';
  if (late <= 90) return 'retard61_90';
  return 'retardPlus90';
}

async function documentRows(prisma, business, { du, au }) {
  const [docs, pays] = await Promise.all([
    prisma.finBusinessDocument.findMany({ where: { businessId: business.id, archivedAt: null, deletedAt: null, docType: { in: ['invoice', 'credit_note'] }, state: 'issued' }, include: { contact: { select: { id: true, name: true } } } }),
    prisma.finBusinessPayment.findMany({ where: { businessId: business.id, archivedAt: null, deletedAt: null, status: 'active' } }),
  ]);
  const from = new Date(du);
  const to = new Date(`${au}T23:59:59.999Z`);
  const at = to < new Date() ? to : new Date();
  const quality = { foreign: 0, noContact: 0, noCategory: 0 };
  const rows = [];
  for (const d of docs) {
    if (d.docType !== 'invoice') continue;
    if (new Date(d.issuedAt) < from || new Date(d.issuedAt) > to) continue;
    const settlement = d.foreignCurrency ? null : documentSettlement(d, pays.filter((p) => new Date(p.receivedAt) <= at), docs);
    if (d.foreignCurrency) quality.foreign += 1;
    if (!d.contact) quality.noContact += 1;
    if (d.kind === 'purchase' && !d.category) quality.noCategory += 1;
    const outstanding = settlement ? settlement.outstanding : null;
    rows.push({
      dims: {
        mois: monthOf(d.issuedAt),
        trimestre: quarterOf(d.issuedAt),
        annee: String(new Date(d.issuedAt).getUTCFullYear()),
        sens: SENS[d.kind],
        tiers: d.contact?.name ?? null,
        famille: d.category ?? null,
        etat: settlement ? STATE[settlement.state] ?? 'impayee' : null,
        anciennete: ageOf(d, outstanding, at),
      },
      filterValues: { sens: SENS[d.kind], etat: settlement ? STATE[settlement.state] ?? 'impayee' : null, tiersId: d.contact?.id ?? null, famille: d.category ?? null },
      values: { montantHT: d.amountExcl, tva: d.taxAmount, montantTTC: documentTotal(d), encaisse: settlement ? settlement.settled : null, resteDu: outstanding, nombre: 1 },
    });
  }
  return { rows, quality, label: 'documents' };
}

async function paymentRows(prisma, business, { du, au }) {
  const pays = await prisma.finBusinessPayment.findMany({
    where: { businessId: business.id, archivedAt: null, deletedAt: null, status: 'active', receivedAt: { gte: new Date(du), lte: new Date(`${au}T23:59:59.999Z`) } },
    include: { document: { select: { kind: true, contact: { select: { id: true, name: true } } } } },
  });
  const quality = { foreign: 0, noContact: 0, noCategory: 0 };
  const rows = [];
  for (const p of pays) {
    if (p.currency !== business.currency) {
      quality.foreign += 1;
      continue;
    }
    if (!p.document?.contact) quality.noContact += 1;
    rows.push({
      dims: { mois: monthOf(p.receivedAt), trimestre: quarterOf(p.receivedAt), annee: String(new Date(p.receivedAt).getUTCFullYear()), sens: p.document?.kind === 'purchase' ? 'decaissement' : 'encaissement', tiers: p.document?.contact?.name ?? null, mode: p.method ?? null },
      filterValues: { sens: p.document?.kind === 'purchase' ? 'achat' : 'vente', tiersId: p.document?.contact?.id ?? null, mode: p.method ?? null },
      values: { montant: p.value, nombre: 1 },
    });
  }
  return { rows, quality, label: 'paiements' };
}

function aggregate(values, agregation) {
  const known = values.filter((v) => v !== null && v !== undefined);
  if (agregation === 'nombre') return values.length;
  if (known.length === 0) return null;
  if (agregation === 'somme') return known.reduce((s, v) => s + v, 0);
  if (agregation === 'moyenne') return known.reduce((s, v) => s + v, 0) / known.length;
  if (agregation === 'min') return Math.min(...known);
  return Math.max(...known);
}

const sortKey = (dim, value) => (dim === 'anciennete' ? String(AGE_ORDER.indexOf(value)).padStart(2, '0') : value ?? '￿');

/** Runs a definition on the organisation's records: the table, its totals, its source and its quality. */
export async function runDefinition(prisma, ctx, def, { du, au }) {
  const problems = checkDefinition(def);
  if (problems.length) throw new HttpError(422, 'Invalid report model', { reason: problems[0].raison, problemes: problems });
  if (au < du) throw new HttpError(422, 'The period ends before it starts', { reason: 'datesOutOfOrder' });
  const { rows, quality } = def.source === 'documents' ? await documentRows(prisma, ctx.business, { du, au }) : await paymentRows(prisma, ctx.business, { du, au });
  const filters = Object.entries(def.filtres ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== '');
  const kept = rows.filter((r) => filters.every(([k, v]) => r.filterValues[k] === v));
  const groups = new Map();
  for (const r of kept) {
    const key = JSON.stringify((def.groupements ?? []).map((g) => r.dims[g]));
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const measure = (list) => def.mesures.map((m) => {
    const v = aggregate(list.map((r) => r.values[m.champ]), m.agregation);
    return v === null ? null : m.agregation === 'nombre' ? v : MONEY_MEASURES.has(m.champ) ? round(v) : Math.round(v * 100) / 100;
  });
  const lignes = [...groups.entries()]
    .map(([key, list]) => ({ groupes: JSON.parse(key), valeurs: measure(list) }))
    .sort((a, b) => {
      for (let i = 0; i < (def.groupements ?? []).length; i += 1) {
        const ka = sortKey(def.groupements[i], a.groupes[i]);
        const kb = sortKey(def.groupements[i], b.groupes[i]);
        if (ka !== kb) return ka < kb ? -1 : 1;
      }
      return 0;
    });
  const missingValues = def.mesures.some((m) => ['encaisse', 'resteDu'].includes(m.champ)) ? quality.foreign : 0;
  return {
    colonnes: { groupements: def.groupements ?? [], mesures: def.mesures },
    lignes,
    totaux: measure(kept),
    source: { type: def.source, periode: { du, au }, devise: ctx.business.currency, lignesSource: kept.length, calculeLe: new Date().toISOString() },
    // ETAT « Partiel » : « Certaines données sont manquantes ou non confirmées » — listed, never hidden.
    qualite: {
      partiel: missingValues > 0 || (def.source === 'paiements' && quality.foreign > 0),
      manquants: [
        ...(missingValues > 0 ? [{ raison: 'foreignSettlement', nombre: missingValues }] : []),
        ...(def.source === 'paiements' && quality.foreign > 0 ? [{ raison: 'foreignPayment', nombre: quality.foreign }] : []),
        ...((def.groupements ?? []).includes('tiers') && quality.noContact > 0 ? [{ raison: 'noContact', nombre: quality.noContact }] : []),
        ...((def.groupements ?? []).includes('famille') && quality.noCategory > 0 ? [{ raison: 'noCategory', nombre: quality.noCategory }] : []),
      ],
    },
  };
}

// ---- catalogue, models ----------------------------------------------------------------------------

const templateView = (t) => ({ id: t.id, nom: t.name, source: t.source, definition: t.definition, version: t.version, modifieLe: t.updatedAt });

export async function reportsHome(prisma, ctx) {
  const [templates, count] = await Promise.all([
    prisma.finBusinessReportTemplate.findMany({ where: { businessId: ctx.business.id }, orderBy: { name: 'asc' } }),
    prisma.finBusinessReport.count({ where: { businessId: ctx.business.id } }),
  ]);
  return {
    catalogue: CATALOGUE_KEYS.map((key) => ({ cle: key, ...CATALOGUE[key] })),
    sources: SOURCES,
    agregations: AGGREGATIONS,
    modeles: templates.map(templateView),
    devise: ctx.business.currency,
    // « Aucun historique : modèle vierge ».
    aucunHistorique: count === 0,
  };
}

/** The definition of a request: a catalogue report (with an optional scope) or a model, saved or not. */
async function definitionOf(prisma, ctx, body) {
  if (body.devise && body.devise !== ctx.business.currency) throw new HttpError(422, 'Only the organisation’s currency', { reason: 'currencyNotAvailable' });
  if (body.rapport) {
    const base = CATALOGUE[body.rapport];
    if (!base) throw new HttpError(422, 'Unknown report', { reason: 'unknownReport' });
    const filtres = { ...base.filtres, ...(body.tiersId ? { tiersId: body.tiersId } : {}) };
    return { kind: body.rapport, template: null, def: { ...base, filtres } };
  }
  if (body.modeleId) {
    const template = await prisma.finBusinessReportTemplate.findFirst({ where: { id: body.modeleId, businessId: ctx.business.id } });
    if (!template) throw new HttpError(404, 'Not found', { reason: 'templateNotFound' });
    return { kind: 'modele', template, def: { source: template.source, ...template.definition } };
  }
  if (body.definition) return { kind: 'modele', template: null, def: body.definition };
  throw new HttpError(422, 'Nothing to run', { reason: 'measureRequired' });
}

/** « Prévisualiser » / « Générer » without saving: the result only. */
export async function previewReport(prisma, ctx, body) {
  const { def } = await definitionOf(prisma, ctx, body);
  return runDefinition(prisma, ctx, def, body);
}

export function controlDefinition(def) {
  const problems = checkDefinition(def);
  return { valide: problems.length === 0, problemes: problems };
}

export async function saveTemplate(prisma, ctx, body, id = null) {
  const { nom, definition } = body;
  const problems = checkDefinition(definition);
  if (problems.length) throw new HttpError(422, 'Invalid report model', { reason: problems[0].raison, problemes: problems });
  const { source, ...rest } = definition;
  try {
    const saved = await prisma.$transaction(async (tx) => {
      let row;
      if (id) {
        const current = await tx.finBusinessReportTemplate.findFirst({ where: { id, businessId: ctx.business.id } });
        if (!current) throw new HttpError(404, 'Not found', { reason: 'templateNotFound' });
        if (body.version !== undefined && body.version !== current.version) throw new HttpError(409, 'Changed elsewhere', { reason: 'versionConflict' });
        row = await tx.finBusinessReportTemplate.update({ where: { id }, data: { name: nom, source, definition: rest, version: { increment: 1 } } });
      } else {
        row = await tx.finBusinessReportTemplate.create({ data: { businessId: ctx.business.id, name: nom, source, definition: rest, createdById: ctx.member.userId } });
      }
      await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: id ? 'reportTemplate.updated' : 'reportTemplate.created', objectType: 'reportTemplate', objectId: row.id, details: { name: nom } });
      return row;
    });
    return templateView(saved);
  } catch (err) {
    if (err?.code === 'P2002') throw new HttpError(409, 'Name taken', { reason: 'templateNameTaken' });
    throw err;
  }
}

export async function deleteTemplate(prisma, ctx, id) {
  const row = await prisma.finBusinessReportTemplate.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!row) throw new HttpError(404, 'Not found', { reason: 'templateNotFound' });
  await prisma.finBusinessReportTemplate.delete({ where: { id } });
  return { id };
}

// ---- ECR-0151: generated reports, shares, audit ----------------------------------------------------

const shareStatus = (s, now = new Date()) => (s.revokedAt ? 'annule' : s.expiresAt <= now ? 'expire' : 'actif');
const shareView = (s) => ({ id: s.id, destinataire: s.recipient, statut: shareStatus(s), expireLe: s.expiresAt, annuleLe: s.revokedAt, creeLe: s.createdAt, consultations: (s.accesses ?? []).length });
const reportView = (r, withResult = false) => ({
  id: r.id,
  numero: r.number,
  titre: r.title,
  type: r.kind,
  version: r.version,
  periode: { du: r.params.du, au: r.params.au },
  devise: r.result.source?.devise ?? null,
  lignes: r.result.lignes?.length ?? 0,
  partiel: Boolean(r.result.qualite?.partiel),
  creeLe: r.createdAt,
  partages: (r.shares ?? []).map(shareView),
  ...(withResult ? { resultat: r.result, parametres: r.params } : {}),
});

/** « Générer »: an immutable snapshot, numbered; its version counts the earlier snapshots of the same report. */
export async function generateReport(prisma, ctx, body) {
  const { kind, template, def } = await definitionOf(prisma, ctx, body);
  const result = await runDefinition(prisma, ctx, def, body);
  const title = (body.titre || template?.name || kind).slice(0, 160);
  const report = await prisma.$transaction(async (tx) => {
    const last = await tx.finBusinessReport.findFirst({ where: { businessId: ctx.business.id }, orderBy: { number: 'desc' }, select: { number: true } });
    const sameKind = await tx.finBusinessReport.count({ where: { businessId: ctx.business.id, kind, ...(template ? { templateId: template.id } : kind === 'modele' ? { title } : {}) } });
    const created = await tx.finBusinessReport.create({
      data: {
        businessId: ctx.business.id,
        number: (last?.number ?? 0) + 1,
        title,
        kind,
        templateId: template?.id ?? null,
        version: sameKind + 1,
        params: { du: body.du, au: body.au, devise: ctx.business.currency, ...(body.tiersId ? { tiersId: body.tiersId } : {}), definition: def },
        result,
        createdById: ctx.member.userId,
      },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'report.generated', objectType: 'report', objectId: created.id, details: { kind, version: created.version } });
    return created;
  });
  return reportView({ ...report, shares: [] }, true);
}

const withShares = { shares: { include: { accesses: { select: { kind: true, accessedAt: true } } }, orderBy: { createdAt: 'desc' } } };

export async function reportHistory(prisma, ctx) {
  const rows = await prisma.finBusinessReport.findMany({ where: { businessId: ctx.business.id }, include: withShares, orderBy: { number: 'desc' }, take: 100 });
  return rows.map((r) => reportView(r));
}

async function ownReport(prisma, ctx, id) {
  const report = await prisma.finBusinessReport.findFirst({ where: { id, businessId: ctx.business.id }, include: withShares });
  if (!report) throw new HttpError(404, 'Not found', { reason: 'reportNotFound' });
  return report;
}

export async function reportDetail(prisma, ctx, id) {
  return reportView(await ownReport(prisma, ctx, id), true);
}

const csvCell = (v) => {
  const text = v === null || v === undefined ? '' : neutralise(v);
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const COLUMN_LABEL = { mois: 'Mois', trimestre: 'Trimestre', annee: 'Année', sens: 'Sens', tiers: 'Tiers', famille: 'Famille', etat: 'État', anciennete: 'Ancienneté', mode: 'Mode', montantHT: 'Montant HT', tva: 'TVA', montantTTC: 'Montant TTC', encaisse: 'Réglé', resteDu: 'Reste dû', nombre: 'Nombre', montant: 'Montant' };
const AGG_LABEL = { somme: 'somme', moyenne: 'moyenne', min: 'minimum', max: 'maximum', nombre: 'nombre' };
const money = (v) => (v === null || v === undefined ? '' : (v / 100).toFixed(2).replace('.', ','));

/** The snapshot as CSV: what was generated, never recomputed. */
export function snapshotCsv(report) {
  const { result, params } = report;
  const mesures = result.colonnes.mesures;
  const header = [...result.colonnes.groupements.map((g) => COLUMN_LABEL[g] ?? g), ...mesures.map((m) => (m.agregation === 'nombre' ? 'Nombre' : `${COLUMN_LABEL[m.champ] ?? m.champ} (${AGG_LABEL[m.agregation]})`))];
  const cell = (m, v) => (m.agregation !== 'nombre' && MONEY_MEASURES.has(m.champ) ? money(v) : v ?? '');
  const lines = result.lignes.map((l) => [...l.groupes.map((g) => g ?? '—'), ...l.valeurs.map((v, i) => cell(mesures[i], v))]);
  const total = ['Total', ...result.colonnes.groupements.slice(1).map(() => ''), ...result.totaux.map((v, i) => cell(mesures[i], v))];
  const meta = [[`${report.title} — n° ${report.number}, version ${report.version}`], [`Période du ${params.du} au ${params.au} ; devise ${result.source.devise} ; calculé le ${result.source.calculeLe.slice(0, 10)}`]];
  const rows = [...meta, [], header, ...lines, ...(result.colonnes.groupements.length ? [total] : [])];
  return '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

export async function reportCsv(prisma, ctx, id) {
  const report = await ownReport(prisma, ctx, id);
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'report.downloaded', objectType: 'report', objectId: id, details: { format: 'csv' } });
  return { name: `rapport-${report.number}-v${report.version}.csv`, body: snapshotCsv(report) };
}

// ---- R56-13 (ECR-0016, 0189, 0322, 0349): the exports and archives centre -------------------------------
// « Fichier, date, responsable, niveau qualité et droits » ; « CSV/Excel/PDF générés depuis même vue datée » ; « Taille
// maximale dépassée : export asynchrone côté serveur, pas de promesse de contenu ». What this does with those words:
//   - the archive is the list of the generated reports: each is an immutable snapshot, numbered and versioned, with its author,
//     its quality (complete or partial) and a fingerprint (SHA-256 of its parameters and result) that proves it was not changed;
//   - the same snapshot leaves as CSV, as Excel, or as a PDF by printing — never recomputed, so the three always agree;
//   - an Excel file over the row limit is refused (413) with the way out (a narrower period) instead of a promise of content;
//     there is no background queue: on this host the application sleeps when idle, a job could be lost;
//   - the journal of exports lists who took what, and when, across the organisation (reports, invoices, customers, projects).
export const MAX_XLSX_ROWS = 20000;
export const fingerprint = (report) => createHash('sha256').update(JSON.stringify({ params: report.params, result: report.result })).digest('hex');
const EXPORT_ACTION = [{ action: { endsWith: '.exported' } }, { action: { endsWith: '.downloaded' } }];

// R60-53 (MES-0062, MES-0147, MES-0149 on ECR-0174 and ECR-0187): the same state of the books — age of the latest
// entry and gap of the latest bank check — for the treasury and the documents screens; only for those who read the ledger.
export async function dataState(prisma, ctx) {
  const businessId = ctx.business.id;
  const [lastEntry, lastCheck] = await Promise.all([
    prisma.finLedgerEntry.aggregate({ where: { businessId }, _max: { createdAt: true } }),
    prisma.finLedgerBankCheck.findFirst({ where: { businessId }, orderBy: { checkedAt: 'desc' } }),
  ]);
  return { age: informationAge(lastEntry._max.createdAt), rapprochement: bankGap(lastCheck, ctx.business.currency) };
}

export async function exportCenter(prisma, ctx) {
  const businessId = ctx.business.id;
  const [reports, entries] = await Promise.all([
    prisma.finBusinessReport.findMany({ where: { businessId }, include: withShares, orderBy: { number: 'desc' }, take: 100 }),
    prisma.finOrganizationJournal.findMany({ where: { businessId, OR: EXPORT_ACTION }, orderBy: { createdAt: 'desc' }, take: 100 }),
  ]);
  const ids = [...new Set([...reports.map((r) => r.createdById), ...entries.map((e) => e.actorId)].filter(Boolean))];
  const people = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  // R60-23 (MES-0157, MES-0167 on ECR-0188 / ECR-0189): how old the books are and the gap of the last bank check, for those who read the ledger.
  const reads = (ctx.permissions ?? []).includes('ledger.read');
  const [lastEntry, lastCheck] = reads
    ? await Promise.all([prisma.finLedgerEntry.aggregate({ where: { businessId }, _max: { createdAt: true } }), prisma.finLedgerBankCheck.findFirst({ where: { businessId }, orderBy: { checkedAt: 'desc' } })])
    : [null, null];
  return {
    donnees: reads ? { age: informationAge(lastEntry._max.createdAt), rapprochement: bankGap(lastCheck, ctx.business.currency) } : null,
    archives: reports.map((r) => ({ ...reportView(r), auteur: nameOf.get(r.createdById) ?? null, empreinte: fingerprint(r) })),
    exports: entries.map((e) => ({ id: e.id, le: e.createdAt, action: e.action, objet: e.objectType, format: e.details?.format ?? null, qui: nameOf.get(e.actorId) ?? null })),
    formats: ['csv', 'xlsx', 'pdf', 'json'],
    // R60-4 (ECR-0322): the exports of the other modules, downloadable from here — only those the person's role may take.
    modules: MODULE_EXPORTS.filter((m) => (ctx.permissions ?? []).includes(m.droit)).map(({ cle, chemin }) => ({ cle, chemin })),
    limiteLignes: MAX_XLSX_ROWS,
    droits: { generer: (ctx.permissions ?? []).includes('reports.write') },
  };
}

// The module exports the centre offers (each route checks its own permission again when called).
const MODULE_EXPORTS = [
  { cle: 'documents', chemin: '/fin/entreprise/documents/export', droit: 'finance.read' },
  { cle: 'clients', chemin: '/fin/entreprise/clients/export', droit: 'customers.read' },
  { cle: 'tresorerie', chemin: '/fin/entreprise/tresorerie/export', droit: 'finance.read' },
  { cle: 'coffre', chemin: '/fin/entreprise/coffre/export', droit: 'vault.read' },
];

/** R60-4 (ECR-0322): the snapshot as JSON — the same stored result as the CSV and the Excel file, with its fingerprint. */
export async function reportJson(prisma, ctx, id) {
  const report = await ownReport(prisma, ctx, id);
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'report.downloaded', objectType: 'report', objectId: id, details: { format: 'json' } });
  const body = { numero: report.number, version: report.version, titre: report.title, genereLe: report.createdAt, parametres: report.params, resultat: report.result, empreinte: fingerprint(report) };
  return { name: `rapport-${report.number}-v${report.version}.json`, body: `${JSON.stringify(body, null, 2)}\n` };
}

/** « PDF »: the snapshot is printed by the browser; the journal records the take like any other. */
export async function reportPrinted(prisma, ctx, id) {
  await ownReport(prisma, ctx, id);
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'report.downloaded', objectType: 'report', objectId: id, details: { format: 'pdf' } });
  return { imprime: true };
}

/** The snapshot as an Excel file: the amounts are numbers (not text), the information sheet carries the fingerprint. */
export async function reportXlsx(prisma, ctx, id) {
  const report = await ownReport(prisma, ctx, id);
  const { result, params } = report;
  if (result.lignes.length > MAX_XLSX_ROWS) throw new HttpError(413, 'This report is too large for one Excel file', { reason: 'exportTooLarge', limit: MAX_XLSX_ROWS });
  const { default: ExcelJS } = await import('exceljs'); // loaded when used, not at startup
  const mesures = result.colonnes.mesures;
  const money = (m) => m.agregation !== 'nombre' && MONEY_MEASURES.has(m.champ);
  const text = (v) => (typeof v === 'string' ? neutralise(v) : v);
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Rapport');
  const header = [...result.colonnes.groupements.map((g) => COLUMN_LABEL[g] ?? g), ...mesures.map((m) => (m.agregation === 'nombre' ? 'Nombre' : `${COLUMN_LABEL[m.champ] ?? m.champ} (${AGG_LABEL[m.agregation]})`))];
  sheet.addRow(header).font = { bold: true };
  const groups = result.colonnes.groupements.length;
  const put = (cells) => {
    const row = sheet.addRow(cells.map((c, i) => (i >= groups && money(mesures[i - groups]) && typeof c === 'number' ? c / 100 : text(c))));
    row.eachCell((cell, i) => {
      if (i > groups && money(mesures[i - groups - 1])) cell.numFmt = '#,##0.00';
    });
  };
  for (const l of result.lignes) put([...l.groupes.map((g) => g ?? '—'), ...l.valeurs.map((v) => v ?? null)]);
  if (groups) put(['Total', ...result.colonnes.groupements.slice(1).map(() => ''), ...result.totaux.map((v) => v ?? null)]);
  const info = book.addWorksheet('Informations');
  for (const row of [
    ['Rapport', text(report.title)],
    ['Numéro', report.number],
    ['Version', report.version],
    ['Période', `${params.du} → ${params.au}`],
    ['Devise', result.source.devise],
    ['Calculé le', result.source.calculeLe],
    ['Qualité', result.qualite?.partiel ? 'partielle' : 'complète'],
    ['Empreinte SHA-256', fingerprint(report)],
  ])
    info.addRow(row);
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'report.downloaded', objectType: 'report', objectId: id, details: { format: 'xlsx' } });
  return { name: `rapport-${report.number}-v${report.version}.xlsx`, body: Buffer.from(await book.xlsx.writeBuffer()) };
}

/** A short link for a named recipient (at most 30 days): the secret is returned ONCE, its fingerprint stored. */
export async function shareReport(prisma, ctx, id, { destinataire, joursValidite }) {
  await ownReport(prisma, ctx, id);
  const secret = randomBytes(24).toString('base64url');
  const share = await prisma.$transaction(async (tx) => {
    const created = await tx.finBusinessReportShare.create({ data: { reportId: id, recipient: destinataire, tokenHash: sha256(secret), expiresAt: new Date(Date.now() + joursValidite * DAY), createdById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'report.shared', objectType: 'report', objectId: id, details: { recipient: destinataire, days: joursValidite, shareId: created.id } });
    return created;
  });
  return { partage: shareView({ ...share, accesses: [] }), secret };
}

export async function revokeReportShare(prisma, ctx, id, shareId) {
  await ownReport(prisma, ctx, id);
  const share = await prisma.finBusinessReportShare.findFirst({ where: { id: shareId, reportId: id } });
  if (!share) throw new HttpError(404, 'Not found', { reason: 'shareNotFound' });
  if (share.revokedAt) throw new HttpError(409, 'Already cancelled', { reason: 'shareCancelled' });
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessReportShare.update({ where: { id: shareId }, data: { revokedAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'report.unshared', objectType: 'report', objectId: id, details: { recipient: share.recipient, shareId } });
  });
  return reportView(await ownReport(prisma, ctx, id));
}

/** « Voir audit »: who generated, downloaded, shared, cancelled; each opening by a recipient. */
export async function reportAudit(prisma, ctx, id) {
  const report = await ownReport(prisma, ctx, id);
  const entries = await prisma.finOrganizationJournal.findMany({ where: { businessId: ctx.business.id, objectType: 'report', objectId: id }, orderBy: { createdAt: 'asc' } });
  const actors = await prisma.user.findMany({ where: { id: { in: [...new Set(entries.map((e) => e.actorId).filter(Boolean))] } }, select: { id: true, name: true } });
  const nameOf = new Map(actors.map((a) => [a.id, a.name]));
  const events = [
    ...entries.map((e) => ({ le: e.createdAt, action: e.action.replace('report.', ''), qui: nameOf.get(e.actorId) ?? null, destinataire: e.details?.recipient ?? null })),
    ...report.shares.flatMap((s) => s.accesses.map((a) => ({ le: a.accessedAt, action: a.kind === 'csv' ? 'recipientDownloaded' : 'recipientOpened', qui: null, destinataire: s.recipient }))),
  ].sort((a, b) => new Date(a.le) - new Date(b.le));
  return { rapport: reportView(report), evenements: events };
}

// ---- the recipient's side: a link, no account ------------------------------------------------------

async function liveShare(prisma, secret) {
  const share = await prisma.finBusinessReportShare.findUnique({ where: { tokenHash: sha256(String(secret)) }, include: { report: { include: { business: { select: { name: true } } } } } });
  if (!share) throw new HttpError(404, 'Not found');
  // « Lien expiré : demander nouveau » — the same answer whether expired or cancelled.
  if (shareStatus(share) !== 'actif') throw new HttpError(410, 'This link is no longer valid', { reason: 'linkExpired' });
  return share;
}

export async function openSharedReport(prisma, secret) {
  const share = await liveShare(prisma, secret);
  await prisma.finBusinessReportShareAccess.create({ data: { shareId: share.id, kind: 'vue' } });
  const r = share.report;
  return { organisation: r.business.name, titre: r.title, type: r.kind, numero: r.number, version: r.version, destinataire: share.recipient, expireLe: share.expiresAt, genereLe: r.createdAt, parametres: { du: r.params.du, au: r.params.au }, resultat: r.result };
}

export async function sharedReportCsv(prisma, secret) {
  const share = await liveShare(prisma, secret);
  await prisma.finBusinessReportShareAccess.create({ data: { shareId: share.id, kind: 'csv' } });
  return { name: `rapport-${share.report.number}-v${share.report.version}.csv`, body: snapshotCsv(share.report) };
}
