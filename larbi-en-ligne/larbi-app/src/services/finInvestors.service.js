import { createHash, randomBytes } from 'node:crypto';
import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { capTable, modelFigures, valueProposition } from './finStartupModel.service.js';
import { pilotFigures } from './finBusinessPilot.service.js';
import { isIssuedInvoice } from './finBusinessView.service.js';

// Startups — capital et investisseurs (2026-12-07, test.txt section 2).
//   ECR-0068 / ECR-0218 « Valorisation et dilution » : « Valorisation après = avant + apport ; part des nouveaux
//     investisseurs = apport / après, hors clauses particulières. » « Aucune cap table : créer registre fondateur. »
//     « Valorisation <= 0 : expliquer limites. » « Dilution projetée > plafond choisi : avertissement. »
//   ECR-0220 « Salle documentaire investisseur » : complétude, preuves horodatées ; « exposition uniquement après
//     consentement et autorisation ».
//   ECR-0070 « Dossier investisseurs » : synthèse marché, traction, burn, autonomie, montant, preuves, annexes ;
//     « Pas de traction : état « avant revenus » » ; « Pièce confidentielle non autorisée : exclure » ;
//     « Invitation expirée : révocation du lien » ; « aucun investissement automatisé ».
// Amounts: minor units of the organisation's currency.

const DAY = 86_400_000;
const round = (v) => Math.round(v);
const ratio = (v) => Math.round(v * 10_000) / 10_000;
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

// ---- ECR-0068 / ECR-0218: rounds ----------------------------------------------------------------

/**
 * One round on the current register. The options (pool) are created before the round, in the pre-money
 * (the usual reading): with S shares today, the round's investors holding a = apport / post and the pool p of
 * the capital after, the capital after counts T = S / (1 − a − p) shares; price per share = post / T.
 */
export function roundFigures({ preMoney, amount, optionPool = 0, dilutionCap = null }, register) {
  const alertes = [];
  if (!(preMoney > 0)) return { calculable: false, alertes: ['valuationNotPositive'] };
  const post = preMoney + amount;
  const investors = amount / post;
  if (investors + optionPool >= 1) return { calculable: false, alertes: ['poolTooLarge'] };
  const existing = register.partsEmises;
  const base = {
    calculable: true,
    valorisationAvant: round(preMoney),
    apport: round(amount),
    valorisationApres: round(post),
    partInvestisseurs: ratio(investors),
    partOptions: ratio(optionPool),
    // What the holders of today keep, together.
    partExistants: ratio(1 - investors - optionPool),
    dilution: ratio(investors + optionPool),
  };
  if (dilutionCap !== null && dilutionCap !== undefined && base.dilution > dilutionCap) alertes.push('aboveCap');
  if (existing === 0) {
    // « Aucune cap table : créer registre fondateur » — the percentages only, no number of shares.
    alertes.push('noCapTable');
    return { ...base, prixParPart: null, partsNouvelles: null, partsOptions: null, partsApres: null, lignes: [], partFondateursApres: null, alertes };
  }
  const total = existing / (1 - investors - optionPool);
  const newShares = round(total * investors);
  const poolShares = round(total * optionPool);
  const after = existing + newShares + poolShares;
  const lignes = [
    ...register.associes.map((a) => ({ id: a.id, nom: a.nom, categorie: a.categorie, partsAvant: a.parts, pourcentageAvant: a.pourcentage, partsApres: a.parts, pourcentageApres: ratio(a.parts / after) })),
    ...(poolShares > 0 ? [{ id: null, nom: null, categorie: 'options', partsAvant: 0, pourcentageAvant: null, partsApres: poolShares, pourcentageApres: ratio(poolShares / after) }] : []),
    { id: null, nom: null, categorie: 'nouveaux', partsAvant: 0, pourcentageAvant: null, partsApres: newShares, pourcentageApres: ratio(newShares / after) },
  ];
  const founders = register.associes.filter((a) => a.categorie === 'fondateur').reduce((s, a) => s + a.parts, 0);
  return {
    ...base,
    prixParPart: newShares > 0 ? round(amount / newShares) : null,
    partsAvant: existing,
    partsNouvelles: newShares,
    partsOptions: poolShares,
    partsApres: after,
    partFondateursAvant: ratio(founders / existing),
    partFondateursApres: ratio(founders / after),
    lignes,
    alertes,
  };
}

const roundView = (row, register) => ({
  id: row.id,
  libelle: row.label,
  valorisationAvant: row.preMoney,
  apport: row.amount,
  options: row.optionPool,
  plafondDilution: row.dilutionCap,
  note: row.note,
  version: row.version,
  modifieLe: row.updatedAt,
  resultat: roundFigures(row, register),
});

export async function rounds(prisma, ctx) {
  const [rows, register] = await Promise.all([prisma.finBusinessRoundScenario.findMany({ where: { businessId: ctx.business.id }, orderBy: { createdAt: 'asc' } }), capTable(prisma, ctx)]);
  return { registre: { partsEmises: register.partsEmises, associes: register.associes.length, parCategorie: register.parCategorie }, scenarios: rows.map((r) => roundView(r, register)) };
}

const roundData = (body) => ({
  ...(body.libelle !== undefined ? { label: body.libelle } : {}),
  ...(body.valorisationAvant !== undefined ? { preMoney: body.valorisationAvant } : {}),
  ...(body.apport !== undefined ? { amount: body.apport } : {}),
  ...(body.options !== undefined ? { optionPool: body.options } : {}),
  ...(body.plafondDilution !== undefined ? { dilutionCap: body.plafondDilution } : {}),
  ...(body.note !== undefined ? { note: body.note } : {}),
});

export async function simulateRound(prisma, ctx, body) {
  return roundFigures({ preMoney: body.valorisationAvant, amount: body.apport, optionPool: body.options ?? 0, dilutionCap: body.plafondDilution ?? null }, await capTable(prisma, ctx));
}

export async function createRound(prisma, ctx, body) {
  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.finBusinessRoundScenario.create({ data: { businessId: ctx.business.id, createdById: ctx.member.userId, ...roundData(body) } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'round.created', objectType: 'roundScenario', objectId: created.id, details: { label: created.label } });
    return created;
  });
  return roundView(row, await capTable(prisma, ctx));
}

async function ownRound(prisma, businessId, id) {
  const row = await prisma.finBusinessRoundScenario.findFirst({ where: { id, businessId } });
  if (!row) throw new HttpError(404, 'Not found');
  return row;
}

export async function updateRound(prisma, ctx, id, body) {
  await ownRound(prisma, ctx.business.id, id);
  const { count } = await prisma.finBusinessRoundScenario.updateMany({ where: { id, businessId: ctx.business.id, version: body.version }, data: { ...roundData(body), version: { increment: 1 } } });
  if (count === 0) throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict' });
  return roundView(await ownRound(prisma, ctx.business.id, id), await capTable(prisma, ctx));
}

export async function deleteRound(prisma, ctx, id) {
  await ownRound(prisma, ctx.business.id, id);
  await prisma.finBusinessRoundScenario.delete({ where: { id } });
  return { id };
}

/** « Exporter cap table » after the round (ECR-0218). */
export async function roundCsv(prisma, ctx, id) {
  const view = roundView(await ownRound(prisma, ctx.business.id, id), await capTable(prisma, ctx));
  const label = (l) => l.nom ?? (l.categorie === 'options' ? 'Options' : 'Nouveaux investisseurs');
  const pct = (v) => (v === null || v === undefined ? '' : (v * 100).toFixed(2).replace('.', ','));
  const rows = (view.resultat.lignes ?? []).map((l) => [label(l), l.categorie, l.partsAvant, pct(l.pourcentageAvant), l.partsApres, pct(l.pourcentageApres)].join(';'));
  return `﻿${['associe;categorie;parts_avant;pourcentage_avant;parts_apres;pourcentage_apres', ...rows].join('\r\n')}\r\n`;
}

// ---- ECR-0220: the data room --------------------------------------------------------------------

// The documents an investor expects (« dossiers attendus »); `autre` is never required.
export const DATA_ROOM_EXPECTED = ['statuts', 'registre', 'pacte', 'comptes', 'previsionnel', 'captable', 'contrats', 'propriete', 'equipe'];
export const DATA_ROOM_CATEGORIES = [...DATA_ROOM_EXPECTED, 'autre'];

const docView = (d) => ({
  id: d.id,
  categorie: d.category,
  titre: d.title,
  confidentiel: d.confidential,
  statut: d.status,
  version: d.version,
  fichier: d.file ? { nom: d.file.originalName, taille: d.file.sizeBytes } : null,
  controleLe: d.checkedAt,
  versions: (d.versions ?? []).map((v) => ({ version: v.version, nom: v.originalName, taille: v.sizeBytes, empreinte: v.sha256, le: v.uploadedAt })),
});

const withFile = { file: { select: { originalName: true, sizeBytes: true } }, versions: { orderBy: { version: 'desc' } } };

export async function dataRoom(prisma, { business }) {
  const docs = await prisma.finBusinessDataRoomDoc.findMany({ where: { businessId: business.id }, include: withFile, orderBy: [{ category: 'asc' }, { createdAt: 'asc' }] });
  const filed = new Set(docs.filter((d) => d.file).map((d) => d.category));
  const complete = DATA_ROOM_EXPECTED.filter((c) => filed.has(c));
  return {
    documents: docs.map(docView),
    completude: { attendus: DATA_ROOM_EXPECTED.length, complets: complete.length, taux: ratio(complete.length / DATA_ROOM_EXPECTED.length), manquants: DATA_ROOM_EXPECTED.filter((c) => !filed.has(c)) },
    categories: DATA_ROOM_CATEGORIES,
  };
}

export async function ownDataRoomDoc(prisma, businessId, id) {
  const doc = await prisma.finBusinessDataRoomDoc.findFirst({ where: { id, businessId }, include: withFile });
  if (!doc) throw new HttpError(404, 'Not found');
  return doc;
}

export async function createDataRoomDoc(prisma, ctx, body) {
  const doc = await prisma.$transaction(async (tx) => {
    const created = await tx.finBusinessDataRoomDoc.create({ data: { businessId: ctx.business.id, category: body.categorie, title: body.titre, confidential: body.confidentiel ?? false, createdById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'dataroom.created', objectType: 'dataRoomDoc', objectId: created.id, details: { category: body.categorie } });
    return created;
  });
  return docView({ ...doc, file: null, versions: [] });
}

export async function updateDataRoomDoc(prisma, ctx, id, body) {
  await ownDataRoomDoc(prisma, ctx.business.id, id);
  await prisma.finBusinessDataRoomDoc.update({ where: { id }, data: { ...(body.titre !== undefined ? { title: body.titre } : {}), ...(body.confidentiel !== undefined ? { confidential: body.confidentiel } : {}) } });
  return docView(await ownDataRoomDoc(prisma, ctx.business.id, id));
}

/** A new file: a new version, dated and fingerprinted; the document is to be checked again. */
export async function recordDataRoomVersion(prisma, ctx, id, stored, fingerprint) {
  return prisma.$transaction(async (tx) => {
    const doc = await tx.finBusinessDataRoomDoc.findFirst({ where: { id, businessId: ctx.business.id }, include: { file: { select: { id: true, storageKey: true } } } });
    if (!doc) throw new HttpError(404, 'Not found');
    const version = doc.version + 1;
    if (doc.file) await tx.media.delete({ where: { id: doc.file.id } });
    await tx.media.create({ data: { ...stored, uploadedById: ctx.member.userId, dataRoomDocId: id } });
    await tx.finBusinessDataRoomVersion.create({ data: { docId: id, version, originalName: stored.originalName, sizeBytes: stored.sizeBytes, sha256: fingerprint, uploadedById: ctx.member.userId } });
    await tx.finBusinessDataRoomDoc.update({ where: { id }, data: { version, status: 'depose', checkedAt: null, checkedById: null } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'dataroom.version', objectType: 'dataRoomDoc', objectId: id, details: { version, sha256: fingerprint } });
    return { previousKey: doc.file?.storageKey ?? null };
  });
}

/** « Contrôler »: someone of the organisation has read the current version. */
export async function checkDataRoomDoc(prisma, ctx, id) {
  const doc = await ownDataRoomDoc(prisma, ctx.business.id, id);
  if (!doc.file) throw new HttpError(422, 'Nothing to check', { reason: 'noFile' });
  await prisma.finBusinessDataRoomDoc.update({ where: { id }, data: { status: 'controle', checkedAt: new Date(), checkedById: ctx.member.userId } });
  return docView(await ownDataRoomDoc(prisma, ctx.business.id, id));
}

export async function deleteDataRoomDoc(prisma, ctx, id) {
  const doc = await prisma.finBusinessDataRoomDoc.findFirst({ where: { id, businessId: ctx.business.id }, include: { file: { select: { storageKey: true } } } });
  if (!doc) throw new HttpError(404, 'Not found');
  await prisma.finBusinessDataRoomDoc.delete({ where: { id } });
  return { id, storageKey: doc.file?.storageKey ?? null };
}

// ---- ECR-0070: investor packs ------------------------------------------------------------------

const MONTHS_OF = { mensuel: 1, trimestriel: 3, semestriel: 6, annuel: 12 };
const monthKey = (d) => new Date(d).toISOString().slice(0, 7);

/** The pack's content, computed on the organisation's own records — a preview saves nothing. */
export async function packContent(prisma, ctx, { du, au, documents = [], autoriserConfidentiels = false, scenarioId = null }) {
  const { business } = ctx;
  const from = new Date(du);
  const to = new Date(au);
  const [docs, pays, cashPositions, contracts, proposition, model, room, register, roundRow] = await Promise.all([
    prisma.finBusinessDocument.findMany({ where: { businessId: business.id, archivedAt: null, deletedAt: null } }),
    prisma.finBusinessPayment.findMany({ where: { businessId: business.id, archivedAt: null, deletedAt: null } }),
    prisma.finBusinessCashPosition.findMany({ where: { businessId: business.id } }),
    prisma.finBusinessRecurringContract.findMany({ where: { businessId: business.id, status: 'actif' } }),
    valueProposition(prisma, ctx),
    prisma.finBusinessModelScenario.findFirst({ where: { businessId: business.id }, orderBy: { createdAt: 'asc' } }),
    prisma.finBusinessDataRoomDoc.findMany({ where: { businessId: business.id, id: { in: documents } }, include: { versions: { orderBy: { version: 'desc' }, take: 1 }, file: { select: { id: true } } } }),
    capTable(prisma, ctx),
    scenarioId ? prisma.finBusinessRoundScenario.findFirst({ where: { id: scenarioId, businessId: business.id } }) : null,
  ]);
  const sales = docs.filter((d) => d.kind === 'sale' && isIssuedInvoice(d) && d.currency === business.currency && new Date(d.issuedAt) >= from && new Date(d.issuedAt) <= to);
  const byMonth = new Map();
  for (const d of sales) byMonth.set(monthKey(d.issuedAt), (byMonth.get(monthKey(d.issuedAt)) ?? 0) + d.amountExcl);
  const months = [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([mois, ventes]) => ({ mois, ventes: round(ventes) }));
  const mrr = contracts.length ? round(contracts.reduce((s, c) => s + c.amountExcl / MONTHS_OF[c.periodicity], 0)) : null;
  const pilot = pilotFigures({ business, documents: docs, payments: pays, cashPositions, now: to < new Date() ? to : new Date() });

  // « Comparer prévision / réel »: the first business model's months against the invoiced ones.
  let prevision = null;
  if (model) {
    const figures = modelFigures(model);
    if (!figures.bloque) {
      const planned = figures.mois.slice(0, Math.max(1, months.length)).reduce((s, m) => s + m.ventes, 0);
      prevision = { scenario: model.name, moisCompares: Math.max(1, months.length), ventesPrevues: round(planned), ventesReelles: round(sales.reduce((s, d) => s + d.amountExcl, 0)) };
    }
  }

  // « Pièce confidentielle non autorisée : exclure. » A document without a file has nothing to show.
  const excluded = [];
  const annexes = [];
  for (const d of room) {
    if (!d.file) excluded.push({ id: d.id, titre: d.title, raison: 'noFile' });
    else if (d.confidential && !autoriserConfidentiels) excluded.push({ id: d.id, titre: d.title, raison: 'confidential' });
    else annexes.push({ id: d.id, categorie: d.category, titre: d.title, version: d.version, le: d.versions[0]?.uploadedAt ?? null, empreinte: d.versions[0]?.sha256 ?? null, controle: d.status === 'controle' });
  }

  const vp = proposition.actuelle;
  return {
    organisation: { nom: business.name, secteur: business.sector ?? null, formeJuridique: business.legalForm ?? null, wilaya: business.wilaya ?? null, devise: business.currency },
    periode: { du: from, au: to },
    marche: vp ? { segment: vp.segment, probleme: vp.probleme, benefice: vp.benefice, statut: vp.statut, nonDemontres: vp.nonDemontres, tailleMarche: model?.marketSize ?? null } : model?.marketSize ? { tailleMarche: model.marketSize } : null,
    traction: sales.length === 0 && mrr === null
      ? { etat: 'avantRevenus' }
      : { etat: 'revenus', chiffreAffaires: round(sales.reduce((s, d) => s + d.amountExcl, 0)), parMois: months, clients: new Set(sales.map((d) => d.contactId).filter(Boolean)).size, revenuRecurrentMensuel: mrr },
    tresorerie: { disponible: pilot.tresorerieDisponible.resultat, autonomieMois: pilot.autonomie.resultat, consommationMensuelle: pilot.autonomie.entrees_snapshot?.consommation_mensuelle ?? null },
    montantRecherche: roundRow ? { libelle: roundRow.label, ...roundFigures(roundRow, register) } : null,
    capital: register.partsEmises > 0 ? register.parCategorie : null,
    preuves: (proposition.hypotheses ?? []).filter((h) => h.status === 'validee').map((h) => ({ enonce: h.statement, resultat: h.result, le: h.testedAt })),
    prevision,
    annexes,
    exclues: excluded,
    // « Pistes de vérification »: where each figure comes from.
    verification: { facturesEmises: sales.length, reglements: pays.length, soldeConstate: cashPositions.length > 0, documentsControles: annexes.filter((a) => a.controle).length },
    avertissement: 'noAutomatedInvestment',
  };
}

const packStatus = (p, now = new Date()) => (p.revokedAt ? 'revoque' : p.expiresAt <= now ? 'expire' : 'actif');

const packView = (p) => ({
  id: p.id,
  numero: p.number,
  destinataire: p.recipient,
  periode: { du: p.periodFrom, au: p.periodTo },
  statut: packStatus(p),
  expireLe: p.expiresAt,
  revoqueLe: p.revokedAt,
  creeLe: p.createdAt,
  consultations: (p.accesses ?? []).filter((a) => a.kind === 'vue').length,
  telechargements: (p.accesses ?? []).filter((a) => a.kind === 'piece').length,
  derniereConsultation: (p.accesses ?? []).reduce((last, a) => (!last || a.accessedAt > last ? a.accessedAt : last), null),
});

export async function investorPacks(prisma, { business }) {
  const rows = await prisma.finBusinessInvestorPack.findMany({ where: { businessId: business.id }, include: { accesses: { select: { kind: true, accessedAt: true } } }, orderBy: { number: 'desc' } });
  return rows.map(packView);
}

/** « Générer » with the explicit consent: the link's secret is returned ONCE. */
export async function createInvestorPack(prisma, ctx, body) {
  const content = await packContent(prisma, ctx, body);
  const secret = randomBytes(24).toString('base64url');
  const pack = await prisma.$transaction(async (tx) => {
    const last = await tx.finBusinessInvestorPack.findFirst({ where: { businessId: ctx.business.id }, orderBy: { number: 'desc' }, select: { number: true } });
    const created = await tx.finBusinessInvestorPack.create({
      data: {
        businessId: ctx.business.id,
        number: (last?.number ?? 0) + 1,
        recipient: body.destinataire,
        periodFrom: new Date(body.du),
        periodTo: new Date(body.au),
        content,
        documentIds: content.annexes.map((a) => a.id),
        tokenHash: sha256(secret),
        consentAt: new Date(),
        expiresAt: new Date(Date.now() + body.joursValidite * DAY),
        createdById: ctx.member.userId,
      },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'investorPack.shared', objectType: 'investorPack', objectId: created.id, details: { recipient: body.destinataire, documents: content.annexes.length, days: body.joursValidite } });
    return created;
  });
  return { dossier: packView({ ...pack, accesses: [] }), secret };
}

export async function revokeInvestorPack(prisma, ctx, id) {
  const pack = await prisma.finBusinessInvestorPack.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!pack) throw new HttpError(404, 'Not found');
  if (pack.revokedAt) throw new HttpError(409, 'Already revoked', { reason: 'alreadyRevoked' });
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessInvestorPack.update({ where: { id }, data: { revokedAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'investorPack.revoked', objectType: 'investorPack', objectId: id, details: {} });
  });
  return packView(await prisma.finBusinessInvestorPack.findUnique({ where: { id }, include: { accesses: { select: { kind: true, accessedAt: true } } } }));
}

// ---- the investor's side: a link, no account --------------------------------------------------

async function livePack(prisma, secret) {
  const pack = await prisma.finBusinessInvestorPack.findUnique({ where: { tokenHash: sha256(String(secret)) }, include: { business: { select: { name: true } } } });
  if (!pack) throw new HttpError(404, 'Not found');
  // « Invitation expirée : révocation du lien » — the same answer whether expired or revoked.
  if (packStatus(pack) !== 'actif') throw new HttpError(410, 'This link is no longer valid', { reason: 'linkExpired' });
  return pack;
}

export async function openInvestorPack(prisma, secret) {
  const pack = await livePack(prisma, secret);
  await prisma.finBusinessInvestorPackAccess.create({ data: { packId: pack.id, kind: 'vue' } });
  return { numero: pack.number, destinataire: pack.recipient, expireLe: pack.expiresAt, prepareLe: pack.createdAt, contenu: pack.content };
}

/** A document of the pack: only one it includes, its current file. */
export async function investorPackFile(prisma, secret, docId) {
  const pack = await livePack(prisma, secret);
  const ids = Array.isArray(pack.documentIds) ? pack.documentIds : [];
  if (!ids.includes(docId)) throw new HttpError(404, 'Not found');
  const media = await prisma.media.findUnique({ where: { dataRoomDocId: docId }, select: { storageKey: true, mimeType: true, originalName: true, kind: true } });
  if (!media) throw new HttpError(404, 'Not found');
  await prisma.finBusinessInvestorPackAccess.create({ data: { packId: pack.id, kind: 'piece', docId } });
  return media;
}
