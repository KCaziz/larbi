import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { createNotification } from './finNotification.service.js';
import { neutralise } from '../utils/csvSafe.js';
import { retentionMap, retentionState } from './finVaultRetention.service.js';

// ECR-0006 « Coffre des documents » (2026-12-07, test.txt section 2), common to every public.
//   « Liste versionnée, statut pièce, rattachement objet. » « Téléverser ; Prévisualiser ; Exporter ; Révoquer. »
//   « Index sur métadonnées, droit d'accès, empreinte du fichier ; jamais analyser un secret professionnel. »
//   « Coffre vide : déposer première pièce. » « Fichier infecté ou trop gros : refus. »
//   « Document arrive à expiration : rappel. »
// The vault's own documents, and — read only, each with the object it belongs to — the files already attached
// elsewhere in the organisation: the scans of invoices and purchases, the documents of the investors' data room.
// Nothing is read inside a file: only its metadata and its fingerprint.

export const VAULT_TYPES = ['juridique', 'fiscal', 'social', 'banque', 'assurance', 'contrat', 'facture', 'justificatif', 'rh', 'autre'];
const DAY = 86_400_000;
// « Rappel » 30 days before the end of validity (DEFAULT).
export const EXPIRY_NOTICE_DAYS = 30;

const dayOf = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

/** Where a document stands about its end of validity. */
export function expiryState(expiresAt, now = new Date()) {
  if (!expiresAt) return null;
  const days = Math.ceil((new Date(expiresAt) - now) / DAY);
  if (days < 0) return { etat: 'expire', jours: days };
  if (days <= EXPIRY_NOTICE_DAYS) return { etat: 'bientot', jours: days };
  return { etat: 'valide', jours: days };
}

const ownView = (d, now, rules = new Map()) => ({
  id: d.id,
  origine: 'coffre',
  type: d.docType,
  titre: d.title,
  date: d.docDate,
  expireLe: d.expiresAt,
  expiration: expiryState(d.expiresAt, now),
  confidentiel: d.confidential,
  statut: d.status,
  revoqueLe: d.revokedAt,
  motifRevocation: d.revokeReason,
  note: d.note,
  tiers: d.contact ? { id: d.contact.id, nom: d.contact.name } : null,
  rattachement: d.contact ? { objet: 'tiers', libelle: d.contact.name } : null,
  version: d.version,
  fichier: d.file ? { nom: d.file.originalName, taille: d.file.sizeBytes, type: d.file.mimeType } : null,
  versions: (d.versions ?? []).map((v) => ({ version: v.version, nom: v.originalName, taille: v.sizeBytes, empreinte: v.sha256, le: v.uploadedAt })),
  creeLe: d.createdAt,
  // R60-10: the duration the organisation gave to this type (none: « à définir ») and the legal hold.
  conservation: retentionState(d, rules, now),
  gelLegal: d.legalHold,
  motifGel: d.holdReason,
  gelLe: d.holdAt,
  lien: `/fin/entreprise/coffre/${d.id}/fichier`,
});

// One document's view with the organisation's retention durations.
const viewOf = async (prisma, ctx, doc) => ownView(doc, new Date(), await retentionMap(prisma, ctx.business.id));

const withFile = { file: { select: { originalName: true, sizeBytes: true, mimeType: true, storageKey: true } }, versions: { orderBy: { version: 'desc' } }, contact: { select: { id: true, name: true } } };

const canDo = (ctx, action) => (ctx.permissions ?? []).includes(action);

export async function ownVaultDoc(prisma, ctx, id) {
  const doc = await prisma.finBusinessVaultDoc.findFirst({ where: { id, businessId: ctx.business.id }, include: withFile });
  // A confidential document does not exist for a role that may not read it.
  if (!doc || (doc.confidential && !canDo(ctx, 'vault.confidential'))) throw new HttpError(404, 'Not found');
  return doc;
}

/** The files attached elsewhere in the organisation, as lines of the vault (read only). */
async function attachedFiles(prisma, ctx) {
  const rows = [];
  if (canDo(ctx, 'finance.read')) {
    const docs = await prisma.finBusinessDocument.findMany({
      where: { businessId: ctx.business.id, deletedAt: null, attachment: { isNot: null } },
      select: { id: true, kind: true, docType: true, number: true, label: true, issuedAt: true, attachment: { select: { originalName: true, sizeBytes: true, mimeType: true, createdAt: true } }, contact: { select: { id: true, name: true } } },
    });
    for (const d of docs) {
      rows.push({
        id: `document:${d.id}`,
        origine: d.kind === 'purchase' ? 'achat' : 'vente',
        type: 'facture',
        titre: [d.number, d.label].filter(Boolean).join(' — ').slice(0, 200),
        date: d.issuedAt,
        expireLe: null,
        expiration: null,
        confidentiel: false,
        statut: 'actif',
        tiers: d.contact ? { id: d.contact.id, nom: d.contact.name } : null,
        rattachement: { objet: d.kind === 'purchase' ? 'achat' : 'vente', libelle: d.number ?? d.label },
        version: 1,
        fichier: { nom: d.attachment.originalName, taille: d.attachment.sizeBytes, type: d.attachment.mimeType },
        versions: [],
        creeLe: d.attachment.createdAt,
        lien: `/fin/entreprise/documents/${d.id}/justificatif`,
      });
    }
  }
  if (canDo(ctx, 'investors.read')) {
    const room = await prisma.finBusinessDataRoomDoc.findMany({
      where: { businessId: ctx.business.id, file: { isNot: null }, ...(canDo(ctx, 'vault.confidential') ? {} : { confidential: false }) },
      include: { file: { select: { originalName: true, sizeBytes: true, mimeType: true, createdAt: true } } },
    });
    for (const d of room) {
      rows.push({
        id: `salle:${d.id}`,
        origine: 'salle',
        type: d.category === 'comptes' || d.category === 'previsionnel' ? 'fiscal' : d.category === 'contrats' ? 'contrat' : d.category === 'equipe' ? 'rh' : 'juridique',
        titre: d.title,
        date: d.file.createdAt,
        expireLe: null,
        expiration: null,
        confidentiel: d.confidential,
        statut: 'actif',
        tiers: null,
        rattachement: { objet: 'salle', libelle: d.title },
        version: d.version,
        fichier: { nom: d.file.originalName, taille: d.file.sizeBytes, type: d.file.mimeType },
        versions: [],
        creeLe: d.file.createdAt,
        lien: `/fin/entreprise/salle-documentaire/${d.id}/fichier`,
      });
    }
  }
  return rows;
}

/** « Document arrive à expiration : rappel » — generated when the vault is read (no background job here). */
async function remindExpiries(prisma, ctx, docs, now) {
  const due = docs.filter((d) => d.status === 'actif' && d.expiresAt && expiryState(d.expiresAt, now)?.etat === 'bientot');
  if (due.length === 0) return;
  const managers = await prisma.finOrganizationMember.findMany({ where: { businessId: ctx.business.id, status: 'active', role: { in: ['owner', 'finance_manager'] }, userId: { not: null } }, select: { userId: true } });
  for (const d of due) {
    for (const { userId } of managers) {
      await createNotification(prisma, userId, { type: 'vault_expiry', params: { organisation: ctx.business.name, title: d.title, date: dayOf(d.expiresAt) }, link: '/entreprise', referenceId: `vault:${d.id}:${dayOf(d.expiresAt)}` });
    }
  }
}

export async function vault(prisma, ctx, { type = null, q = null, revoques = false } = {}) {
  const now = new Date();
  const own = await prisma.finBusinessVaultDoc.findMany({
    where: { businessId: ctx.business.id, ...(canDo(ctx, 'vault.confidential') ? {} : { confidential: false }) },
    include: withFile,
    orderBy: [{ createdAt: 'desc' }],
  });
  await remindExpiries(prisma, ctx, own, now);
  const rules = await retentionMap(prisma, ctx.business.id);
  const all = [...own.map((d) => ownView(d, now, rules)), ...(await attachedFiles(prisma, ctx))];
  const needle = q ? q.toLowerCase() : null;
  const shown = all
    .filter((d) => revoques || d.statut !== 'revoque')
    .filter((d) => !type || d.type === type)
    .filter((d) => !needle || `${d.titre} ${d.tiers?.nom ?? ''} ${d.fichier?.nom ?? ''}`.toLowerCase().includes(needle))
    .sort((a, b) => new Date(b.date ?? b.creeLe) - new Date(a.date ?? a.creeLe));
  const actifs = all.filter((d) => d.statut === 'actif');
  return {
    documents: shown,
    totaux: {
      documents: actifs.length,
      coffre: own.filter((d) => d.status === 'actif').length,
      sansFichier: own.filter((d) => d.status === 'actif' && !d.file).length,
      bientotExpires: actifs.filter((d) => d.expiration?.etat === 'bientot').length,
      expires: actifs.filter((d) => d.expiration?.etat === 'expire').length,
      revoques: all.length - actifs.length,
      parType: Object.fromEntries(VAULT_TYPES.map((t) => [t, actifs.filter((d) => d.type === t).length])),
    },
    types: VAULT_TYPES,
    vide: all.length === 0,
    joursRappel: EXPIRY_NOTICE_DAYS,
  };
}

async function assertContact(prisma, businessId, contactId) {
  if (!contactId) return;
  const contact = await prisma.finBusinessContact.findFirst({ where: { id: contactId, businessId, deletedAt: null } });
  if (!contact) throw new HttpError(404, 'Contact not found', { reason: 'contactNotFound' });
}

const vaultData = (body) => ({
  ...(body.type !== undefined ? { docType: body.type } : {}),
  ...(body.titre !== undefined ? { title: body.titre } : {}),
  ...(body.date !== undefined ? { docDate: body.date ? new Date(body.date) : null } : {}),
  ...(body.expireLe !== undefined ? { expiresAt: body.expireLe ? new Date(body.expireLe) : null } : {}),
  ...(body.confidentiel !== undefined ? { confidential: body.confidentiel } : {}),
  ...(body.tiersId !== undefined ? { contactId: body.tiersId || null } : {}),
  ...(body.note !== undefined ? { note: body.note || null } : {}),
});

export async function createVaultDoc(prisma, ctx, body) {
  if (body.confidentiel && !canDo(ctx, 'vault.confidential')) throw new HttpError(403, 'Not allowed', { reason: 'confidentialNotAllowed' });
  if (body.expireLe && body.date && body.expireLe < body.date) throw new HttpError(422, 'Ends before its date', { reason: 'expiresBeforeDate' });
  await assertContact(prisma, ctx.business.id, body.tiersId);
  const doc = await prisma.$transaction(async (tx) => {
    const created = await tx.finBusinessVaultDoc.create({ data: { businessId: ctx.business.id, ...vaultData(body), createdById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'vault.created', objectType: 'vaultDoc', objectId: created.id, details: { type: body.type } });
    return created;
  });
  return (await viewOf(prisma, ctx, await ownVaultDoc(prisma, ctx, doc.id)));
}

export async function updateVaultDoc(prisma, ctx, id, body) {
  const doc = await ownVaultDoc(prisma, ctx, id);
  if (doc.status === 'revoque') throw new HttpError(409, 'Revoked', { reason: 'vaultRevoked' });
  if (body.confidentiel !== undefined && !canDo(ctx, 'vault.confidential')) throw new HttpError(403, 'Not allowed', { reason: 'confidentialNotAllowed' });
  const date = body.date !== undefined ? body.date : dayOf(doc.docDate);
  const ends = body.expireLe !== undefined ? body.expireLe : dayOf(doc.expiresAt);
  if (date && ends && ends < date) throw new HttpError(422, 'Ends before its date', { reason: 'expiresBeforeDate' });
  if (body.tiersId) await assertContact(prisma, ctx.business.id, body.tiersId);
  await prisma.finBusinessVaultDoc.update({ where: { id }, data: vaultData(body) });
  return (await viewOf(prisma, ctx, await ownVaultDoc(prisma, ctx, id)));
}

/** A new file: a new version, dated and fingerprinted. The previous file is replaced; its fingerprint stays. */
export async function recordVaultVersion(prisma, ctx, id, stored, fingerprint) {
  return prisma.$transaction(async (tx) => {
    const doc = await tx.finBusinessVaultDoc.findFirst({ where: { id, businessId: ctx.business.id }, include: { file: { select: { id: true, storageKey: true } } } });
    if (!doc || (doc.confidential && !canDo(ctx, 'vault.confidential'))) throw new HttpError(404, 'Not found');
    if (doc.status === 'revoque') throw new HttpError(409, 'Revoked', { reason: 'vaultRevoked' });
    // A document under legal hold keeps its file: replacing it would destroy the one that is held.
    if (doc.legalHold) throw new HttpError(409, 'Under legal hold', { reason: 'legalHold' });
    const version = doc.version + 1;
    if (doc.file) await tx.media.delete({ where: { id: doc.file.id } });
    await tx.media.create({ data: { ...stored, uploadedById: ctx.member.userId, vaultDocId: id } });
    await tx.finBusinessVaultVersion.create({ data: { docId: id, version, originalName: stored.originalName, sizeBytes: stored.sizeBytes, sha256: fingerprint, uploadedById: ctx.member.userId } });
    await tx.finBusinessVaultDoc.update({ where: { id }, data: { version } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'vault.version', objectType: 'vaultDoc', objectId: id, details: { version, sha256: fingerprint } });
    return { previousKey: doc.file?.storageKey ?? null };
  });
}

/** « Révoquer »: the document is withdrawn — kept, with its versions and the reason, never shown as current. */
export async function revokeVaultDoc(prisma, ctx, id, reason) {
  const doc = await ownVaultDoc(prisma, ctx, id);
  if (doc.status === 'revoque') throw new HttpError(409, 'Already revoked', { reason: 'vaultRevoked' });
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessVaultDoc.update({ where: { id }, data: { status: 'revoque', revokedAt: new Date(), revokeReason: reason } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'vault.revoked', objectType: 'vaultDoc', objectId: id, details: { reason } });
  });
  return (await viewOf(prisma, ctx, await ownVaultDoc(prisma, ctx, id)));
}

const csvCell = (v) => {
  const text = v === null || v === undefined ? '' : neutralise(v);
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** « Exporter »: the index of the vault (metadata and fingerprints, never the files). */
export async function vaultCsv(prisma, ctx, query) {
  const view = await vault(prisma, ctx, { ...query, revoques: true });
  const header = ['Type', 'Titre', 'Date', 'Fin de validité', 'Confidentiel', 'Statut', 'Rattachement', 'Tiers', 'Version', 'Fichier', 'Empreinte SHA-256'];
  const lines = view.documents.map((d) => [d.type, d.titre, dayOf(d.date), dayOf(d.expireLe), d.confidentiel ? 'oui' : 'non', d.statut, d.rattachement?.objet ?? '', d.tiers?.nom ?? '', d.version, d.fichier?.nom ?? '', d.versions[0]?.empreinte ?? '']);
  return '﻿' + [header, ...lines].map((row) => row.map(csvCell).join(';')).join('\r\n') + '\r\n';
}
