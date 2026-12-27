import { createHash } from 'node:crypto';
import { HttpError } from '../utils/httpError.js';
import { event, firmMember, mandateFor, noAuditor } from './finAccountingFirm.service.js';

// C11 (2026-12-21) — the end of an engagement (doc 02 « Révocation », §04). In ONE operation: the whole dossier is
// handed back to the client, the mandate is revoked (the firm loses every right at once) and a hand-over record is kept —
// the « procès-verbal de remise »: who, when, what, and the fingerprint of what was handed. The firm keeps that record and its
// journal, nothing else. What is handed is what the firm holds about the client: pieces, anomalies, validated reviews,
// messages, closings and missions. Never the firm's internal times and fees; the files themselves already live in the
// client's vault.

const iso = (d) => (d ? new Date(d).toISOString() : null);

/** The dossier as handed to the client (plain data, no file bytes). */
export async function buildHandoverExport(prisma, mandate, space) {
  const [pieces, anomalies, reviews, messages, missions, closings] = await Promise.all([
    prisma.finFirmPiece.findMany({ where: { mandateId: mandate.id }, orderBy: { createdAt: 'asc' } }),
    prisma.finFirmAnomaly.findMany({ where: { mandateId: mandate.id }, orderBy: { createdAt: 'asc' } }),
    prisma.finFirmReview.findMany({ where: { mandateId: mandate.id, status: 'validated' }, orderBy: { period: 'asc' } }),
    prisma.finFirmMessage.findMany({ where: { mandateId: mandate.id }, orderBy: { createdAt: 'asc' } }),
    prisma.finFirmMission.findMany({ where: { mandateId: mandate.id }, orderBy: { createdAt: 'asc' } }),
    prisma.finClosingFile.findMany({ where: { businessId: mandate.businessId }, orderBy: { year: 'asc' } }),
  ]);
  return {
    cabinet: space.name,
    entreprise: mandate.business.name,
    mandat: { objet: mandate.purpose, debut: iso(mandate.startsAt), fin: iso(mandate.endsAt), portee: { documents: mandate.documents, finance: mandate.finance, financing: mandate.financing, payroll: mandate.payroll, filing: mandate.filing } },
    pieces: pieces.map((p) => ({ periode: p.period, type: p.kind, libelle: p.label, statut: p.status, origine: p.origin, reponse: p.answer, repondueLe: iso(p.answeredAt), note: p.note })),
    anomalies: anomalies.map((a) => ({ code: a.code, libelle: a.label, montant: a.amount, periode: a.period, statut: a.status, note: a.closedNote })),
    revues: reviews.map((r) => ({ periode: r.period, chiffres: r.figures, note: r.note, valideeLe: iso(r.validatedAt) })),
    messages: messages.map((m) => ({ cote: m.side, le: iso(m.createdAt), texte: m.body })),
    missions: missions.map((m) => ({ type: m.kind, titre: m.title, statut: m.status, debut: iso(m.startsAt), fin: iso(m.endsAt), note: m.closingNote })),
    clotures: closings.map((c) => ({ annee: c.year, statut: c.status, visa1Le: iso(c.visa1At), visa2Le: iso(c.visa2At), deposeLe: iso(c.filedAt), reference: c.filingRef })),
  };
}

/** « Fin de mission »: the manager only, on a mandate still in force. */
export async function endEngagement(prisma, user, spaceId, mandateId, { note = null } = {}) {
  const member = await firmMember(prisma, user, spaceId);
  if (!member) throw new HttpError(404, 'Not found');
  noAuditor(member);
  if (member.role !== 'manager') throw new HttpError(403, 'Only the firm manager ends an engagement', { reason: 'roleForbidden', role: member.role });
  const mandate = await mandateFor(prisma, member, mandateId);
  const space = await prisma.finPartnerSpace.findUnique({ where: { id: spaceId }, select: { name: true } });
  const content = await buildHandoverExport(prisma, mandate, space);
  const sha256 = createHash('sha256').update(JSON.stringify(content)).digest('hex');
  const counts = { pieces: content.pieces.length, anomalies: content.anomalies.length, revues: content.revues.length, messages: content.messages.length, missions: content.missions.length, clotures: content.clotures.length };
  const handover = await prisma.$transaction(async (tx) => {
    const created = await tx.finFirmHandover.create({ data: { mandateId: mandate.id, spaceId, businessId: mandate.businessId, createdById: user.id, note, sha256, counts, content } });
    await tx.finFirmMandate.update({ where: { id: mandate.id }, data: { revokedAt: new Date() } });
    await event(tx, { spaceId, businessId: mandate.businessId, actorId: user.id, action: 'engagement.ended', objectId: mandate.id, details: { sha256, counts } });
    return created;
  });
  return { remise: summary(handover, space.name, mandate.business.name), contenu: content };
}

const summary = (h, cabinet, entreprise) => ({ id: h.id, cabinet, entreprise, le: h.createdAt, empreinte: h.sha256, contenu: h.counts, note: h.note });

/** The hand-overs received by an organisation (its side) — the list, then one with its content. */
export async function organisationHandovers(prisma, ctx) {
  const rows = await prisma.finFirmHandover.findMany({ where: { businessId: ctx.business.id }, orderBy: { createdAt: 'desc' } });
  const spaces = await prisma.finPartnerSpace.findMany({ where: { id: { in: rows.map((r) => r.spaceId) } }, select: { id: true, name: true } });
  return rows.map((r) => summary(r, spaces.find((s) => s.id === r.spaceId)?.name ?? null, ctx.business.name));
}
export async function organisationHandover(prisma, ctx, id) {
  const row = await prisma.finFirmHandover.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!row) throw new HttpError(404, 'Not found');
  return { remise: summary(row, row.content.cabinet, ctx.business.name), contenu: row.content };
}

/** The firm's record of the hand-overs it made (the record only: the firm no longer holds the dossier). */
export async function firmHandovers(prisma, user, spaceId) {
  const member = await firmMember(prisma, user, spaceId);
  if (!member) throw new HttpError(404, 'Not found');
  if (member.role !== 'manager') throw new HttpError(403, 'Only the firm manager reads this', { reason: 'roleForbidden', role: member.role });
  const rows = await prisma.finFirmHandover.findMany({ where: { spaceId }, orderBy: { createdAt: 'desc' }, take: 100 });
  const businesses = await prisma.finBusiness.findMany({ where: { id: { in: rows.map((r) => r.businessId) } }, select: { id: true, name: true } });
  return rows.map((r) => summary(r, null, businesses.find((b) => b.id === r.businessId)?.name ?? null));
}
