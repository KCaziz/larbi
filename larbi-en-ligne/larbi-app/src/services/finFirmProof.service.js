import { HttpError } from '../utils/httpError.js';
import { event, firmMember, leads, mandateFor, noAuditor } from './finAccountingFirm.service.js';

// C5 (2026-12-21) — « pièce ↔ écriture » (doc 03 §02 « Pièces »). A VALIDATED piece is linked to the ledger entry it justifies; an
// entry the firm flags « justificatif requis » blocks the closing of its year until a validated piece is linked to it
// (services/finClosing.service.js, pre-control). The firm names the entry by its number; nothing is linked across clients.

export async function linkProof(prisma, user, spaceId, mandateId, body) {
  const member = await firmMember(prisma, user, spaceId);
  if (!member) throw new HttpError(404, 'Not found');
  noAuditor(member);
  const mandate = await mandateFor(prisma, member, mandateId, 'finance');
  const answer = {};
  let entry = null;
  if (typeof body.number === 'string') {
    entry = await prisma.finLedgerEntry.findFirst({ where: { businessId: mandate.businessId, number: body.number } });
    if (!entry) throw new HttpError(404, 'No entry with this number', { reason: 'entryNotFound' });
  }
  if (body.pieceId) {
    if (!mandate.documents) throw new HttpError(403, 'The mandate does not cover the documents', { reason: 'scopeMissing', scope: 'documents' });
    const piece = await prisma.finFirmPiece.findFirst({ where: { id: body.pieceId, mandateId: mandate.id } });
    if (!piece) throw new HttpError(404, 'Piece not found', { reason: 'pieceNotFound' });
    if (entry && piece.status !== 'validated') throw new HttpError(409, 'Only a validated piece justifies an entry', { reason: 'pieceNotValidated' });
    await prisma.$transaction(async (tx) => {
      await tx.finFirmPiece.update({ where: { id: piece.id }, data: { entryId: entry?.id ?? null } });
      await event(tx, { spaceId, businessId: mandate.businessId, actorId: user.id, action: entry ? 'piece.linked' : 'piece.unlinked', objectId: piece.id, details: { entry: entry?.number ?? null } });
    });
    answer.piece = piece.id;
  }
  if (body.requis !== undefined) {
    if (!leads(member)) throw new HttpError(403, 'Only a manager, a controller or an expert flags an entry', { reason: 'roleForbidden', role: member.role });
    await prisma.$transaction(async (tx) => {
      await tx.finLedgerEntry.update({ where: { id: entry.id }, data: { proofRequired: body.requis } });
      await event(tx, { spaceId, businessId: mandate.businessId, actorId: user.id, action: 'entry.proofRequired', objectId: entry.id, details: { number: entry.number, requis: body.requis } });
    });
  }
  if (entry) {
    const fresh = await prisma.finLedgerEntry.findUnique({ where: { id: entry.id }, include: { pieces: { select: { id: true, status: true } } } });
    answer.ecriture = { numero: fresh.number, justificatifRequis: fresh.proofRequired, pieces: fresh.pieces.length, piecesValidees: fresh.pieces.filter((p) => p.status === 'validated').length };
  }
  return answer;
}
