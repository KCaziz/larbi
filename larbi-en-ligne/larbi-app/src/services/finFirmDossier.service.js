import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { firmMember, grantMandate, inForce, mandateFor } from './finAccountingFirm.service.js';
import { createNotification } from './finNotification.service.js';

/**
 * 2026-12-20 — the firm RECEIVES its clients' files (complement 3, « 02 Espace cabinet » and « 03 Circuit de
 * validation »; the client's question: « les espaces comptables … pour recevoir des dossiers de leurs clients »).
 *
 *   C1 a requested piece is answered WITH a file (02 §05 « Client : déposer pièces ») ;
 *   C2 the client deposits its pieces unprompted (invoices, bank statements, payslips, returns) ;
 *   C3 the firm reads the client's vault when the mandate covers « documents » (read only, never the
 *      confidential documents, every opening journaled) ;
 *   C4 a file already received (same sha256 in the client's vault) is refused unless a reason is given
 *      (03 §02 « Doublons : alerte ; confirmation motivée ou rejet ») ;
 *   C6 the firm invites a client; nothing is readable until the client accepts and gives the mandate itself
 *      (02 §02 « aucune lecture avant consentement ») ;
 *   C7 one message thread per mandate (02 §03 « messagerie dossier ; historique horodaté »), never edited ;
 *   C13 the engagement letter is a file attached to the mandate (02 §02 « lettre de mission »).
 *
 * Every file is a document of the CLIENT's vault — the same checks as the vault (content sniffed, size capped,
 * a sha256 per version): the client keeps its pieces, the firm reads them through its mandate.
 */

// The vault type of a piece (finVault.service.js VAULT_TYPES).
const VAULT_TYPE_OF_PIECE = { invoice: 'facture', receipt: 'justificatif', bank: 'banque', payroll: 'social', tax: 'fiscal', other: 'autre' };
const now = () => new Date();

async function firmEvent(tx, { spaceId, businessId, actorId, action, objectId = null, details = null }) {
  await tx.finFirmEvent.create({ data: { spaceId, businessId, actorId, action, objectId, details } });
  await journal(tx, { businessId, actorId, action: `firm.${action}`, objectType: 'firm', objectId, details: { spaceId, ...(details ?? {}) } });
}

/** C4: the document of this organisation's vault that already holds this exact file, if any. */
export async function duplicateOf(prisma, businessId, sha256) {
  const version = await prisma.finBusinessVaultVersion.findFirst({ where: { sha256, doc: { businessId } }, include: { doc: { select: { id: true, title: true } } }, orderBy: { uploadedAt: 'asc' } });
  return version ? { id: version.doc.id, titre: version.doc.title, le: version.uploadedAt } : null;
}

/** A new vault document holding the stored file (one version), inside a transaction. */
async function newVaultDoc(tx, { businessId, actorId, type, title, date, stored, sha256 }) {
  const doc = await tx.finBusinessVaultDoc.create({ data: { businessId, docType: type, title: title.slice(0, 160), docDate: date, confidential: false, version: 1, createdById: actorId } });
  await tx.media.create({ data: { ...stored, uploadedById: actorId, vaultDocId: doc.id } });
  await tx.finBusinessVaultVersion.create({ data: { docId: doc.id, version: 1, originalName: stored.originalName, sizeBytes: stored.sizeBytes, sha256, uploadedById: actorId } });
  await journal(tx, { businessId, actorId, action: 'vault.created', objectType: 'vaultDoc', objectId: doc.id, details: { type, sha256, from: 'firm.piece' } });
  return doc;
}

// C4: what identifies the document itself, kept on the piece (amount in centimes).
const identityData = ({ reference, amount, documentDate }) => ({ reference: reference?.trim() || null, amount: amount ?? null, documentDate: documentDate ? new Date(documentDate) : null });

const periodDate = (period) => new Date(`${period}-01T00:00:00.000Z`);

/** The organisation's mandate in force with this firm (404 otherwise). */
async function ownMandate(prisma, ctx, mandateId) {
  const mandate = await prisma.finFirmMandate.findFirst({ where: { id: mandateId, businessId: ctx.business.id } });
  if (!mandate) throw new HttpError(404, 'Mandate not found', { reason: 'mandateNotFound' });
  if (!inForce(mandate)) throw new HttpError(409, 'The mandate is not in force', { reason: 'mandateNotInForce' });
  return mandate;
}

/**
 * C4: the same piece received twice. Two ways to be a double: the same file (fingerprint), or the same document — the same
 * reference, amount and date, all three given — whatever its file (a rescanned invoice). A motive of 3 letters keeps it.
 */
export async function duplicateByIdentity(prisma, businessId, { reference, amount, documentDate }, exceptId = null) {
  if (!reference?.trim() || amount === undefined || amount === null || !documentDate) return null;
  const piece = await prisma.finFirmPiece.findFirst({
    where: { mandate: { businessId }, reference: { equals: reference.trim() }, amount, documentDate: new Date(documentDate), ...(exceptId ? { id: { not: exceptId } } : {}) },
    orderBy: { createdAt: 'asc' },
  });
  return piece ? { id: piece.id, titre: piece.label, le: piece.createdAt, par: 'reference' } : null;
}

async function assertNotDuplicate(prisma, businessId, sha256, reason, identity = {}, exceptId = null) {
  const dup = (await duplicateOf(prisma, businessId, sha256)) ?? (await duplicateByIdentity(prisma, businessId, identity, exceptId));
  if (dup && !(reason && reason.trim().length >= 3)) throw new HttpError(409, 'This file was already received', { reason: 'duplicatePiece', document: dup });
  return dup;
}

// ---- the organisation's side ----------------------------------------------------------------

/** C1: the answer to a requested piece, with its file. The piece becomes « provided ». */
export async function answerPieceWithFile(prisma, ctx, pieceId, { answer = null, duplicateReason = null, reference, amount, documentDate }, stored, sha256) {
  const piece = await prisma.finFirmPiece.findFirst({ where: { id: pieceId, mandate: { businessId: ctx.business.id } }, include: { mandate: true } });
  if (!piece) throw new HttpError(404, 'Request not found', { reason: 'pieceNotFound' });
  if (!inForce(piece.mandate) || !piece.mandate.documents) throw new HttpError(409, 'The mandate does not cover the documents any more', { reason: 'mandateNotInForce' });
  if (!['requested', 'anomaly'].includes(piece.status)) throw new HttpError(409, 'This request is already answered', { reason: 'invalidTransition' });
  const dup = await assertNotDuplicate(prisma, ctx.business.id, sha256, duplicateReason, { reference, amount, documentDate }, pieceId);
  return prisma.$transaction(async (tx) => {
    const doc = await newVaultDoc(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, type: VAULT_TYPE_OF_PIECE[piece.kind] ?? 'autre', title: piece.label, date: periodDate(piece.period), stored, sha256 });
    const updated = await tx.finFirmPiece.update({ where: { id: pieceId }, data: { status: 'provided', answer: answer?.trim() || piece.answer, answeredAt: now(), vaultDocId: doc.id, duplicateReason: dup ? duplicateReason.trim() : null, ...identityData({ reference, amount, documentDate }) } });
    await firmEvent(tx, { spaceId: piece.mandate.spaceId, businessId: ctx.business.id, actorId: ctx.member.userId, action: 'piece.provided', objectId: pieceId, details: { file: true, sha256, duplicate: Boolean(dup), by: dup?.par ?? (dup ? 'file' : null) } });
    return updated;
  });
}

/** C2: a piece deposited unprompted — « provided » at once, for the firm to validate or flag. */
export async function depositPiece(prisma, ctx, mandateId, { period, kind, label, duplicateReason = null, reference, amount, documentDate }, stored, sha256) {
  const mandate = await ownMandate(prisma, ctx, mandateId);
  if (!mandate.documents) throw new HttpError(403, 'The mandate does not cover the documents', { reason: 'scopeMissing', scope: 'documents' });
  const dup = await assertNotDuplicate(prisma, ctx.business.id, sha256, duplicateReason, { reference, amount, documentDate });
  return prisma.$transaction(async (tx) => {
    const doc = await newVaultDoc(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, type: VAULT_TYPE_OF_PIECE[kind] ?? 'autre', title: label, date: periodDate(period), stored, sha256 });
    const piece = await tx.finFirmPiece.create({
      data: { mandateId, period, kind, label, status: 'provided', origin: 'client', answeredAt: now(), vaultDocId: doc.id, duplicateReason: dup ? duplicateReason.trim() : null, createdById: ctx.member.userId, ...identityData({ reference, amount, documentDate }) },
    });
    await firmEvent(tx, { spaceId: mandate.spaceId, businessId: ctx.business.id, actorId: ctx.member.userId, action: 'piece.deposited', objectId: piece.id, details: { period, kind, sha256, duplicate: Boolean(dup) } });
    return piece;
  });
}

/** The stored file of one of the organisation's pieces (for the client itself). */
export async function ownPieceFile(prisma, ctx, pieceId) {
  const piece = await prisma.finFirmPiece.findFirst({ where: { id: pieceId, mandate: { businessId: ctx.business.id } }, select: { vaultDocId: true } });
  if (!piece?.vaultDocId) throw new HttpError(404, 'No file');
  const media = await prisma.media.findUnique({ where: { vaultDocId: piece.vaultDocId }, select: { storageKey: true, mimeType: true, originalName: true, kind: true } });
  if (!media) throw new HttpError(404, 'No file');
  return media;
}

/** C13: the engagement letter, a file attached to the mandate (kept in the vault as a contract). */
export async function attachEngagementLetter(prisma, ctx, mandateId, stored, sha256) {
  const mandate = await prisma.finFirmMandate.findFirst({ where: { id: mandateId, businessId: ctx.business.id }, include: { space: { select: { name: true } } } });
  if (!mandate) throw new HttpError(404, 'Mandate not found', { reason: 'mandateNotFound' });
  if (mandate.revokedAt) throw new HttpError(409, 'The mandate is revoked', { reason: 'mandateNotInForce' });
  return prisma.$transaction(async (tx) => {
    const doc = await newVaultDoc(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, type: 'contrat', title: `Lettre de mission — ${mandate.space.name}`, date: now(), stored, sha256 });
    const updated = await tx.finFirmMandate.update({ where: { id: mandateId }, data: { engagementDocId: doc.id } });
    await firmEvent(tx, { spaceId: mandate.spaceId, businessId: ctx.business.id, actorId: ctx.member.userId, action: 'mandate.letter', objectId: mandateId, details: { sha256 } });
    return updated;
  });
}

// ---- C7: the thread of a mandate --------------------------------------------------------------

const messageView = (m) => ({ id: m.id, cote: m.side, auteur: m.authorId, texte: m.body, piece: m.pieceId, le: m.createdAt });

async function postMessage(prisma, { mandate, side, actorId, body, pieceId }) {
  if (pieceId) {
    const piece = await prisma.finFirmPiece.findFirst({ where: { id: pieceId, mandateId: mandate.id } });
    if (!piece) throw new HttpError(404, 'Request not found', { reason: 'pieceNotFound' });
  }
  return prisma.$transaction(async (tx) => {
    const created = await tx.finFirmMessage.create({ data: { mandateId: mandate.id, side, authorId: actorId, body: body.trim(), pieceId: pieceId ?? null } });
    await firmEvent(tx, { spaceId: mandate.spaceId, businessId: mandate.businessId, actorId, action: `message.${side}`, objectId: created.id, details: pieceId ? { pieceId } : null });
    return messageView(created);
  });
}

const threadOf = async (prisma, mandateId) => (await prisma.finFirmMessage.findMany({ where: { mandateId }, orderBy: { createdAt: 'asc' } })).map(messageView);

export async function orgThread(prisma, ctx, mandateId) {
  const mandate = await prisma.finFirmMandate.findFirst({ where: { id: mandateId, businessId: ctx.business.id } });
  if (!mandate) throw new HttpError(404, 'Mandate not found', { reason: 'mandateNotFound' });
  return { messages: await threadOf(prisma, mandateId), ouvert: inForce(mandate) };
}
export async function orgMessage(prisma, ctx, mandateId, { body, pieceId = null }) {
  const mandate = await ownMandate(prisma, ctx, mandateId);
  return postMessage(prisma, { mandate, side: 'client', actorId: ctx.member.userId, body, pieceId });
}

// ---- the firm's side --------------------------------------------------------------------------

/** The firm's mandate for this client, covering the documents (and visible to this member). */
async function firmDocumentsMandate(prisma, user, spaceId, mandateId) {
  const member = await firmMember(prisma, user, spaceId);
  if (!member) throw new HttpError(404, 'Not found');
  return { member, mandate: await mandateFor(prisma, member, mandateId, 'documents') };
}

async function sendable(prisma, vaultDocId) {
  const media = await prisma.media.findUnique({ where: { vaultDocId }, select: { storageKey: true, mimeType: true, originalName: true, kind: true } });
  if (!media) throw new HttpError(404, 'No file');
  return media;
}

/** The file of a piece, for the firm — every opening journaled (the client sees who read what). */
export async function firmPieceFile(prisma, user, spaceId, pieceId) {
  const piece = await prisma.finFirmPiece.findFirst({ where: { id: pieceId, mandate: { spaceId } } });
  if (!piece?.vaultDocId) throw new HttpError(404, 'No file');
  const { mandate } = await firmDocumentsMandate(prisma, user, spaceId, piece.mandateId);
  const media = await sendable(prisma, piece.vaultDocId);
  await prisma.$transaction((tx) => firmEvent(tx, { spaceId, businessId: mandate.businessId, actorId: user.id, action: 'piece.read', objectId: pieceId }));
  return media;
}

/** C3: the client's vault, read only — current, non-confidential documents. */
export async function firmClientVault(prisma, user, spaceId, mandateId) {
  const { mandate } = await firmDocumentsMandate(prisma, user, spaceId, mandateId);
  const docs = await prisma.finBusinessVaultDoc.findMany({
    where: { businessId: mandate.businessId, confidential: false, status: 'actif' },
    include: { file: { select: { originalName: true, sizeBytes: true, mimeType: true } }, versions: { orderBy: { version: 'desc' }, take: 1 } },
    orderBy: [{ docType: 'asc' }, { docDate: 'desc' }, { createdAt: 'desc' }],
  });
  return docs.map((d) => ({ id: d.id, type: d.docType, titre: d.title, date: d.docDate, expireLe: d.expiresAt, version: d.version, fichier: d.file ? { nom: d.file.originalName, taille: d.file.sizeBytes, type: d.file.mimeType } : null, empreinte: d.versions[0]?.sha256 ?? null }));
}

export async function firmVaultFile(prisma, user, spaceId, mandateId, docId) {
  const { mandate } = await firmDocumentsMandate(prisma, user, spaceId, mandateId);
  const doc = await prisma.finBusinessVaultDoc.findFirst({ where: { id: docId, businessId: mandate.businessId, confidential: false, status: 'actif' } });
  if (!doc) throw new HttpError(404, 'Not found');
  const media = await sendable(prisma, doc.id);
  await prisma.$transaction((tx) => firmEvent(tx, { spaceId, businessId: mandate.businessId, actorId: user.id, action: 'vault.read', objectId: doc.id }));
  return media;
}

export async function firmThread(prisma, user, spaceId, mandateId) {
  const member = await firmMember(prisma, user, spaceId);
  if (!member) throw new HttpError(404, 'Not found');
  await mandateFor(prisma, member, mandateId);
  return { messages: await threadOf(prisma, mandateId), ouvert: true };
}
export async function firmMessage(prisma, user, spaceId, mandateId, { body, pieceId = null }) {
  const member = await firmMember(prisma, user, spaceId);
  if (!member) throw new HttpError(404, 'Not found');
  const mandate = await mandateFor(prisma, member, mandateId);
  return postMessage(prisma, { mandate, side: 'firm', actorId: user.id, body, pieceId });
}

// ---- C6: the firm invites a client ------------------------------------------------------------

const invitationView = (i) => ({ id: i.id, email: i.email, entite: i.entityName, contact: i.contactName, mission: i.mission, statut: i.status, le: i.createdAt, decideLe: i.decidedAt, mandat: i.mandateId });
const leadOnly = (member) => {
  if (!member || !['manager', 'controller', 'expert'].includes(member.role)) throw new HttpError(403, 'Reserved to the firm manager or a controller', { reason: 'roleForbidden', role: member?.role ?? null });
};

export async function firmInvitations(prisma, user, spaceId) {
  const member = await firmMember(prisma, user, spaceId);
  if (!member) throw new HttpError(404, 'Not found');
  return (await prisma.finFirmInvitation.findMany({ where: { spaceId }, orderBy: { createdAt: 'desc' } })).map(invitationView);
}

export async function inviteClient(prisma, user, spaceId, { email, entityName, contactName = null, mission }) {
  const member = await firmMember(prisma, user, spaceId);
  leadOnly(member);
  const pending = await prisma.finFirmInvitation.findFirst({ where: { spaceId, email, status: 'pending' } });
  if (pending) throw new HttpError(409, 'An invitation is already waiting for this e-mail', { reason: 'invitationExists' });
  // No organisation yet: the invitation row itself is the trace (who, when, to whom, its answer).
  const inv = await prisma.finFirmInvitation.create({ data: { spaceId, email, entityName, contactName, mission, createdById: user.id } });
  // 27/12 (the user: « l'invitation n'apparaissait pas quand je me suis connecté »): an account that already
  // exists with this e-mail is told at once, with the way to answer. A new address gets nothing here.
  const invited = await prisma.user.findFirst({ where: { email }, select: { id: true } });
  if (invited && invited.id !== user.id) {
    await createNotification(prisma, invited.id, { type: 'firm_invitation', params: { cabinet: member.space?.name ?? '', entity: entityName, mission }, link: '/mes-espaces', referenceId: inv.id });
  }
  return invitationView(inv);
}

export async function cancelInvitation(prisma, user, spaceId, id) {
  const member = await firmMember(prisma, user, spaceId);
  leadOnly(member);
  const inv = await prisma.finFirmInvitation.findFirst({ where: { id, spaceId } });
  if (!inv) throw new HttpError(404, 'Invitation not found', { reason: 'invitationNotFound' });
  if (inv.status !== 'pending') throw new HttpError(409, 'This invitation is already answered', { reason: 'invalidTransition' });
  return invitationView(await prisma.finFirmInvitation.update({ where: { id }, data: { status: 'cancelled', decidedById: user.id, decidedAt: now() } }));
}

/** The invitations waiting for the person (by the e-mail of their account), with the firm's name. */
export async function invitationsFor(prisma, user) {
  const rows = await prisma.finFirmInvitation.findMany({ where: { email: String(user.email ?? '').toLowerCase(), status: 'pending', space: { active: true } }, include: { space: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' } });
  return rows.map((i) => ({ ...invitationView(i), cabinet: i.space }));
}

/**
 * The client answers. Accepting IS giving the mandate (scopes, dates, explicit consent) for the organisation it
 * works in — the firm never chooses the scopes. Declining leaves no access.
 */
export async function answerInvitation(prisma, ctx, user, id, step, body = {}) {
  const inv = await prisma.finFirmInvitation.findFirst({ where: { id, email: String(user.email ?? '').toLowerCase() } });
  if (!inv) throw new HttpError(404, 'Invitation not found', { reason: 'invitationNotFound' });
  if (inv.status !== 'pending') throw new HttpError(409, 'This invitation is already answered', { reason: 'invalidTransition' });
  if (step === 'refuser') {
    return invitationView(await prisma.finFirmInvitation.update({ where: { id }, data: { status: 'declined', decidedById: user.id, decidedAt: now() } }));
  }
  const mandate = await grantMandate(prisma, ctx, { documents: true, finance: false, financing: false, ...body, purpose: body.purpose ?? inv.mission, spaceId: inv.spaceId });
  return invitationView(await prisma.finFirmInvitation.update({ where: { id }, data: { status: 'accepted', businessId: ctx.business.id, mandateId: mandate.id, decidedById: user.id, decidedAt: now() } }));
}
