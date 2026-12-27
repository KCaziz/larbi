import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { removeStored } from './storage.service.js';
import { VAULT_TYPES } from './finVault.service.js';

// R60-10 (SRV-0012, 0039, 0153: « politique de durée selon type de document, droit de suppression, gel légal, purge
// contrôlée »). The platform gives NO duration: each organisation says how long it keeps each type of document, from the
// document's date (its filing date when it has none). A type with no duration is « à définir » and its documents are never
// purged. A document under legal hold can be neither purged nor have its file replaced. A purge only concerns a document
// that was revoked, whose duration ended, with no hold — and it leaves a line in the journal with the files' fingerprints.

export const MAX_RETENTION_YEARS = 99;

const addYears = (date, years) => {
  const d = new Date(date);
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d;
};

/** The duration map of an organisation: type → years. */
export async function retentionMap(prisma, businessId) {
  const rows = await prisma.finBusinessRetentionRule.findMany({ where: { businessId } });
  return new Map(rows.map((r) => [r.docType, r.years]));
}

/** Where a document stands about its retention: never a date invented when no duration was given. */
export function retentionState(doc, rules, now = new Date()) {
  const years = rules.get(doc.docType) ?? null;
  if (years === null) return { etat: 'a_definir', annees: null, jusqu: null };
  const until = addYears(doc.docDate ?? doc.createdAt, years);
  return { etat: until <= now ? 'echue' : 'en_cours', annees: years, jusqu: until };
}

export async function retentionRules(prisma, ctx) {
  const rules = await retentionMap(prisma, ctx.business.id);
  return { types: VAULT_TYPES.map((type) => ({ type, annees: rules.get(type) ?? null })), maxAnnees: MAX_RETENTION_YEARS };
}

/** Sets (or clears, with null) the duration of a type. */
export async function setRetentionRule(prisma, ctx, { type, annees }) {
  await prisma.$transaction(async (tx) => {
    if (annees === null) await tx.finBusinessRetentionRule.deleteMany({ where: { businessId: ctx.business.id, docType: type } });
    else
      await tx.finBusinessRetentionRule.upsert({
        where: { businessId_docType: { businessId: ctx.business.id, docType: type } },
        update: { years: annees, updatedById: ctx.member.userId },
        create: { businessId: ctx.business.id, docType: type, years: annees, updatedById: ctx.member.userId },
      });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'vault.retentionSet', objectType: 'retentionRule', objectId: null, details: { type, annees } });
  });
  return retentionRules(prisma, ctx);
}

async function docOf(prisma, ctx, id) {
  const doc = await prisma.finBusinessVaultDoc.findFirst({ where: { id, businessId: ctx.business.id }, include: { file: { select: { storageKey: true } }, versions: { select: { version: true, sha256: true } } } });
  if (!doc || (doc.confidential && !(ctx.permissions ?? []).includes('vault.confidential'))) throw new HttpError(404, 'Not found');
  return doc;
}

/** Puts or lifts a legal hold; the reason is required to put it. */
export async function setLegalHold(prisma, ctx, id, { actif, motif }) {
  const doc = await docOf(prisma, ctx, id);
  if (actif && !motif) throw new HttpError(422, 'A legal hold needs its reason', { reason: 'holdReasonRequired' });
  if (doc.legalHold === actif) throw new HttpError(409, actif ? 'Already under legal hold' : 'Not under legal hold', { reason: actif ? 'alreadyHeld' : 'notHeld' });
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessVaultDoc.update({ where: { id }, data: actif ? { legalHold: true, holdReason: motif, holdAt: new Date() } : { legalHold: false, holdReason: null, holdAt: null } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: actif ? 'vault.holdPut' : 'vault.holdLifted', objectType: 'vaultDoc', objectId: id, details: actif ? { motif } : {} });
  });
  return { id, gelLegal: actif };
}

/** The controlled purge: revoked, duration ended, no hold, not used elsewhere. The journal keeps the fingerprints. */
export async function purgeVaultDoc(prisma, ctx, id, now = new Date()) {
  const doc = await docOf(prisma, ctx, id);
  if (doc.legalHold) throw new HttpError(409, 'Under legal hold', { reason: 'legalHold' });
  if (doc.status !== 'revoque') throw new HttpError(409, 'Revoke the document first', { reason: 'notRevoked' });
  const state = retentionState(doc, await retentionMap(prisma, ctx.business.id), now);
  if (state.etat === 'a_definir') throw new HttpError(422, 'No retention duration for this type', { reason: 'retentionUndefined' });
  if (state.etat === 'en_cours') throw new HttpError(422, 'The retention duration has not ended', { reason: 'retentionNotElapsed', until: state.jusqu });
  const [pieces, letters, messages] = await Promise.all([
    prisma.finFirmPiece.count({ where: { vaultDocId: id } }),
    prisma.finFirmMandate.count({ where: { engagementDocId: id } }),
    prisma.finPartnerMessage.count({ where: { vaultDocId: id } }),
  ]);
  if (pieces || letters || messages) throw new HttpError(409, 'The document is used elsewhere', { reason: 'inUse' });
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessVaultDoc.delete({ where: { id } });
    await journal(tx, {
      businessId: ctx.business.id,
      actorId: ctx.member.userId,
      action: 'vault.purged',
      objectType: 'vaultDoc',
      objectId: id,
      details: { type: doc.docType, titre: doc.title, empreintes: doc.versions.map((v) => ({ version: v.version, sha256: v.sha256 })), conservationJusqua: state.jusqu },
    });
  });
  if (doc.file?.storageKey) await removeStored([doc.file.storageKey]);
  return { id, purge: true };
}
