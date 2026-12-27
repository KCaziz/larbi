import { HttpError } from '../utils/httpError.js';
import { FIRM_ACTIONS, permissionsOf } from '../constants/finOrganization.js';
import { journal } from './finOrganization.service.js';
import { spaceOf } from './finPartnerPortal.service.js';
import { ledgerOverview, listEntries } from './finLedger.service.js';
import { vault } from './finVault.service.js';

/**
 * test.txt F2 (2026-12-22) — the statutory auditors' space (CAC, loi 10-01), a space of its own, apart from the accounting firms.
 *  - F2a the space opens only for a member whose quality « cac » was verified by the administration (never self-declared);
 *  - F2b the organisation appoints for three financial years, with the date of the general meeting; nothing is readable before the
 *    auditor accepts, and the appointment is revocable;
 *  - F2c a statutory auditor cannot be the firm that keeps the accounts or files the returns of the same client — refused at the
 *    appointment, and the other way round when a firm is given a mandate (grantMandate);
 *  - F2d read-only access and export: trial balance, ledger, statements, supporting documents, closings and visas, the log. Every
 *    consultation and every export is written to the organisation's log;
 *  - F2e the engagement file: work programme, points raised, requests for information (answered by the client, with a file),
 *    conclusions, the report filed as a file with its fingerprint;
 *  - F2f nothing here writes the client's books, gives a visa, files a return or validates anything: the only routes are reads and
 *    the auditor's own file.
 */

export const ITEM_KINDS = ['program', 'finding', 'request', 'conclusion', 'report'];
// What the client sees of the auditor's file: its requests and what the auditor concluded — never the working papers.
export const CLIENT_KINDS = ['request', 'conclusion', 'report'];
export const READS = ['balance', 'ledger', 'statements', 'documents', 'closings', 'journal'];
const MAX_ROWS = 1000;

const today = () => new Date().toISOString().slice(0, 10);
const day = (value) => new Date(`${value}T00:00:00.000Z`);
const inForce = (a, at = today()) => a.status === 'accepted' && !a.revokedAt && (!a.startsAt || a.startsAt.toISOString().slice(0, 10) <= at) && (!a.endsAt || a.endsAt.toISOString().slice(0, 10) >= at);
const addYears = (value, years) => {
  const d = day(value);
  d.setUTCFullYear(d.getUTCFullYear() + years);
  d.setUTCDate(d.getUTCDate() - 1);
  return d;
};

// ---- F2a the space and the verified quality -------------------------------------------------------------------------------

/** A member of an audit space whose quality « cac » is verified; anything else is refused (404 for a stranger, 403 for an unverified quality). */
export async function auditMember(prisma, user, spaceId) {
  await spaceOf(prisma, user, spaceId, 'audit');
  const member = await prisma.finPartnerSpaceMember.findFirst({ where: { spaceId, userId: user.id }, include: { space: true } });
  if (!member) throw new HttpError(404, 'Not found');
  return member;
}
const verified = (m) => m.quality === 'cac' && Boolean(m.qualityVerifiedAt);
async function openMember(prisma, user, spaceId) {
  const member = await auditMember(prisma, user, spaceId);
  if (!verified(member)) throw new HttpError(403, 'The statutory auditor quality is not verified', { reason: 'qualityNotVerified' });
  return member;
}

/** The member declares the quality « commissaire aux comptes » and its reference; the administration verifies it. */
export async function declareAuditQuality(prisma, user, spaceId, { ref }) {
  const member = await auditMember(prisma, user, spaceId);
  await prisma.finPartnerSpaceMember.update({ where: { id: member.id }, data: { quality: 'cac', qualityRef: ref, qualityVerifiedAt: null, qualityVerifiedById: null } });
  return auditHome(prisma, user, spaceId);
}

export async function auditHome(prisma, user, spaceId) {
  const member = await auditMember(prisma, user, spaceId);
  const open = verified(member);
  const appointments = open ? await auditAppointments(prisma, member) : [];
  return {
    espace: { id: member.space.id, nom: member.space.name },
    moi: { id: member.id, role: member.role, qualite: member.quality, reference: member.qualityRef, verifiee: open },
    ouvert: open,
    nominations: appointments,
  };
}

// ---- the appointments (both sides) ------------------------------------------------------------------------------------------

const brief = (b) => ({ id: b.id, nom: b.name, nomCommercial: b.tradeName ?? null, nif: b.taxId ?? null, devise: b.currency });
const view = (a, extra = {}) => ({
  id: a.id,
  statut: a.status,
  enVigueur: inForce(a),
  exercices: a.years,
  assemblee: a.assemblyAt,
  debut: a.startsAt,
  fin: a.endsAt,
  repondu: a.respondedAt,
  retire: a.revokedAt,
  motifRetrait: a.revokedReason,
  ...extra,
});

async function auditAppointments(prisma, member) {
  const rows = await prisma.finAuditAppointment.findMany({ where: { spaceId: member.spaceId }, include: { business: true, items: { select: { kind: true, status: true } } }, orderBy: { createdAt: 'desc' } });
  return rows
    .filter((a) => !a.business.deletedAt)
    .map((a) =>
      view(a, {
        entreprise: brief(a.business),
        dossier: { points: a.items.length, demandesOuvertes: a.items.filter((i) => i.kind === 'request' && i.status === 'open').length },
      }),
    );
}

/** The audit spaces an organisation may appoint: active, with at least one member whose quality is verified. */
export async function auditDirectory(prisma) {
  const spaces = await prisma.finPartnerSpace.findMany({
    where: { kind: 'audit', active: true, members: { some: { quality: 'cac', qualityVerifiedAt: { not: null } } } },
    orderBy: { name: 'asc' },
    select: { id: true, name: true },
  });
  return spaces;
}

export async function organisationAppointments(prisma, ctx) {
  const rows = await prisma.finAuditAppointment.findMany({ where: { businessId: ctx.business.id }, include: { space: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' } });
  return { nominations: rows.map((a) => view(a, { commissaire: a.space })), annuaire: await auditDirectory(prisma) };
}

/** F2b + F2c: the organisation appoints a statutory auditor for three financial years. */
export async function appoint(prisma, ctx, { spaceId, assemblyAt }) {
  const space = await prisma.finPartnerSpace.findFirst({ where: { id: spaceId, kind: 'audit', active: true }, include: { members: true } });
  if (!space) throw new HttpError(404, 'Statutory auditor not found', { reason: 'auditorNotFound' });
  if (!space.members.some((m) => m.quality === 'cac' && m.qualityVerifiedAt)) throw new HttpError(409, 'This auditor has no verified quality', { reason: 'qualityNotVerified' });
  const open = await prisma.finAuditAppointment.findFirst({ where: { businessId: ctx.business.id, status: { in: ['proposed', 'accepted'] }, revokedAt: null } });
  if (open && (open.status === 'proposed' || inForce(open))) throw new HttpError(409, 'A statutory auditor is already appointed', { reason: 'alreadyAppointed' });
  // F2c: the auditor cannot be the firm that keeps the accounts or files the returns of this client.
  const people = space.members.map((m) => m.userId);
  const at = new Date();
  const clash = await prisma.finFirmMandate.findFirst({
    where: {
      businessId: ctx.business.id,
      revokedAt: null,
      OR: [{ endsAt: null }, { endsAt: { gt: at } }],
      AND: [{ OR: [{ finance: true }, { filing: true }] }, { space: { members: { some: { userId: { in: people } } } } }],
    },
  });
  if (clash) throw new HttpError(409, 'A statutory auditor cannot keep the accounts or file the returns of the same client', { reason: 'incompatibleAuditor' });
  return prisma.$transaction(async (tx) => {
    const a = await tx.finAuditAppointment.create({ data: { spaceId, businessId: ctx.business.id, years: 3, assemblyAt: day(assemblyAt), proposedById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'audit.appointed', objectType: 'audit', objectId: a.id, details: { spaceId, assemblyAt } });
    return view(a, { commissaire: { id: space.id, name: space.name } });
  });
}

export async function revokeAppointment(prisma, ctx, id, { reason }) {
  const a = await prisma.finAuditAppointment.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!a) throw new HttpError(404, 'Appointment not found', { reason: 'appointmentNotFound' });
  if (a.revokedAt || a.status === 'declined') throw new HttpError(409, 'This appointment is over', { reason: 'invalidTransition' });
  return prisma.$transaction(async (tx) => {
    const r = await tx.finAuditAppointment.update({ where: { id }, data: { status: 'revoked', revokedAt: new Date(), revokedReason: reason } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'audit.revoked', objectType: 'audit', objectId: id, details: { reason } });
    return view(r);
  });
}

/** The auditor accepts or declines; only a manager of the audit space answers. */
export async function respond(prisma, user, spaceId, id, { accept }) {
  const member = await openMember(prisma, user, spaceId);
  if (member.role !== 'manager') throw new HttpError(403, 'Reserved to the manager of the space', { reason: 'roleForbidden', role: member.role });
  const a = await prisma.finAuditAppointment.findFirst({ where: { id, spaceId } });
  if (!a) throw new HttpError(404, 'Appointment not found', { reason: 'appointmentNotFound' });
  if (a.status !== 'proposed' || a.revokedAt) throw new HttpError(409, 'This appointment is already answered', { reason: 'invalidTransition' });
  const assembly = a.assemblyAt.toISOString().slice(0, 10);
  return prisma.$transaction(async (tx) => {
    const r = await tx.finAuditAppointment.update({
      where: { id },
      data: accept ? { status: 'accepted', respondedAt: new Date(), respondedById: user.id, startsAt: a.assemblyAt, endsAt: addYears(assembly, a.years) } : { status: 'declined', respondedAt: new Date(), respondedById: user.id },
    });
    await journal(tx, { businessId: a.businessId, actorId: user.id, action: accept ? 'audit.accepted' : 'audit.declined', objectType: 'audit', objectId: id, details: { spaceId } });
    return view(r);
  });
}

// ---- F2d read-only access and export -----------------------------------------------------------------------------------------

/** The appointment, checked now: of this space, accepted, in force, not revoked — else 404 (« no access to another client »). */
async function readable(prisma, user, spaceId, id) {
  const member = await openMember(prisma, user, spaceId);
  const a = await prisma.finAuditAppointment.findFirst({ where: { id, spaceId }, include: { business: true } });
  if (!a || a.business.deletedAt || !inForce(a)) throw new HttpError(404, 'Appointment not found', { reason: 'appointmentNotFound' });
  const permissions = permissionsOf('accountant_external').filter((p) => FIRM_ACTIONS.includes(p) && p.endsWith('.read'));
  const ctx = { business: a.business, member: { userId: user.id, role: 'auditor' }, role: 'auditor', permissions, audit: { spaceId, appointmentId: a.id } };
  return { member, appointment: a, ctx };
}

const record = (prisma, { business, user, appointment, what, action = 'audit.read' }) =>
  journal(prisma, { businessId: business.id, actorId: user.id, action, objectType: 'audit', objectId: appointment.id, details: { what } });

async function gather(prisma, ctx, what, query = {}) {
  const businessId = ctx.business.id;
  if (what === 'balance') {
    const o = await ledgerOverview(prisma, ctx, { from: query.from, to: query.to });
    return { provisoire: o.provisoire, balance: o.balance };
  }
  if (what === 'statements') {
    const o = await ledgerOverview(prisma, ctx, { to: query.to });
    return { provisoire: o.provisoire, certifie: false, etats: o.etats };
  }
  if (what === 'ledger') return { ecritures: (await listEntries(prisma, ctx, { from: query.from, to: query.to, status: query.status, journal: query.journal })).slice(0, MAX_ROWS) };
  if (what === 'documents') return { documents: (await vault(prisma, ctx, {})).documents };
  if (what === 'closings') {
    const files = await prisma.finClosingFile.findMany({ where: { businessId }, orderBy: { year: 'desc' }, include: { events: { orderBy: { createdAt: 'asc' }, select: { action: true, actorKind: true, fromStatus: true, toStatus: true, fingerprint: true, comment: true, createdAt: true } } } });
    return { clotures: files.map((f) => ({ annee: f.year, statut: f.status, visas: f.events })) };
  }
  if (what === 'journal') return { journal: await prisma.finOrganizationJournal.findMany({ where: { businessId }, orderBy: { createdAt: 'desc' }, take: MAX_ROWS, select: { action: true, objectType: true, objectId: true, details: true, createdAt: true } }) };
  throw new HttpError(404, 'Unknown reading', { reason: 'readingUnknown' });
}

export async function readFor(prisma, user, spaceId, id, what, query = {}) {
  const { appointment, ctx } = await readable(prisma, user, spaceId, id);
  const data = await gather(prisma, ctx, what, query);
  await record(prisma, { business: ctx.business, user, appointment, what });
  return { entreprise: brief(ctx.business), lectureSeule: true, ...data };
}

/** The whole reading in one export; the export itself is logged. */
export async function exportFor(prisma, user, spaceId, id, query = {}) {
  const { appointment, ctx } = await readable(prisma, user, spaceId, id);
  const out = { entreprise: brief(ctx.business), lectureSeule: true, exporteLe: new Date().toISOString(), nomination: view(appointment) };
  for (const what of READS) Object.assign(out, await gather(prisma, ctx, what, query));
  await record(prisma, { business: ctx.business, user, appointment, what: 'export', action: 'audit.export' });
  return out;
}

/** The stored file of a vault document of this client, for the auditor (logged). */
export async function documentFileFor(prisma, user, spaceId, id, docId) {
  const { appointment, ctx } = await readable(prisma, user, spaceId, id);
  const doc = await prisma.finBusinessVaultDoc.findFirst({ where: { id: docId, businessId: ctx.business.id }, select: { id: true } });
  const media = doc ? await prisma.media.findUnique({ where: { vaultDocId: doc.id }, select: { storageKey: true, mimeType: true, originalName: true, kind: true } }) : null;
  if (!media) throw new HttpError(404, 'Not found');
  await record(prisma, { business: ctx.business, user, appointment, what: `document:${doc.id}` });
  return media;
}

// ---- F2e the engagement file -------------------------------------------------------------------------------------------------

const itemView = (i, side) => ({
  id: i.id,
  type: i.kind,
  titre: i.title,
  texte: i.body,
  statut: i.status,
  reponse: i.response,
  repondu: i.respondedAt,
  fichier: Boolean(i.vaultDocId),
  empreinte: i.sha256,
  fichierReponse: Boolean(i.responseDocId),
  empreinteReponse: i.responseSha256,
  date: i.createdAt,
  ...(side === 'auditor' ? {} : {}),
});

/** A file put in the client's vault (like a closing proof): the auditor's report, or the client's answer to a request. */
async function putInVault(tx, { businessId, title, stored, sha256, actorId }) {
  const doc = await tx.finBusinessVaultDoc.create({ data: { businessId, docType: 'juridique', title: title.slice(0, 160), docDate: new Date(), confidential: false, version: 1, createdById: actorId } });
  await tx.media.create({ data: { ...stored, uploadedById: actorId, vaultDocId: doc.id } });
  await tx.finBusinessVaultVersion.create({ data: { docId: doc.id, version: 1, originalName: stored.originalName, sizeBytes: stored.sizeBytes, sha256, uploadedById: actorId } });
  return doc;
}

export async function listItems(prisma, user, spaceId, id) {
  const { member, appointment } = await ownAppointment(prisma, user, spaceId, id);
  const items = await prisma.finAuditItem.findMany({ where: { appointmentId: appointment.id }, orderBy: { createdAt: 'asc' } });
  return { points: items.map((i) => itemView(i, 'auditor')), moi: { id: member.id, role: member.role } };
}

// The auditor's own file exists once the appointment is accepted (and stays readable after it ends).
async function ownAppointment(prisma, user, spaceId, id) {
  const member = await openMember(prisma, user, spaceId);
  const appointment = await prisma.finAuditAppointment.findFirst({ where: { id, spaceId }, include: { business: true } });
  if (!appointment || !['accepted', 'revoked'].includes(appointment.status) || !appointment.respondedAt) throw new HttpError(404, 'Appointment not found', { reason: 'appointmentNotFound' });
  return { member, appointment };
}

export async function addItem(prisma, user, spaceId, id, { kind, title, body }, stored = null, sha256 = null) {
  const { appointment } = await ownAppointment(prisma, user, spaceId, id);
  if (appointment.status !== 'accepted' || !inForce(appointment)) throw new HttpError(409, 'The appointment is over', { reason: 'appointmentOver' });
  if (kind === 'report' && !stored) throw new HttpError(422, 'The report is filed as a file', { reason: 'fileRequired' });
  return prisma.$transaction(async (tx) => {
    const doc = stored ? await putInVault(tx, { businessId: appointment.businessId, title: `${kind === 'report' ? 'Rapport du commissaire aux comptes' : title}`, stored, sha256, actorId: user.id }) : null;
    const item = await tx.finAuditItem.create({ data: { appointmentId: appointment.id, kind, title, body: body ?? null, vaultDocId: doc?.id ?? null, sha256: stored ? sha256 : null, createdById: user.id } });
    await journal(tx, { businessId: appointment.businessId, actorId: user.id, action: `audit.${kind}`, objectType: 'audit', objectId: item.id, details: { appointmentId: appointment.id, sha256: stored ? sha256 : null } });
    return itemView(item, 'auditor');
  });
}

export async function closeItem(prisma, user, spaceId, id, itemId) {
  const { appointment } = await ownAppointment(prisma, user, spaceId, id);
  const item = await prisma.finAuditItem.findFirst({ where: { id: itemId, appointmentId: appointment.id } });
  if (!item) throw new HttpError(404, 'Item not found', { reason: 'itemNotFound' });
  if (item.status === 'closed') throw new HttpError(409, 'This item is already closed', { reason: 'invalidTransition' });
  const r = await prisma.finAuditItem.update({ where: { id: itemId }, data: { status: 'closed' } });
  await journal(prisma, { businessId: appointment.businessId, actorId: user.id, action: 'audit.closed', objectType: 'audit', objectId: itemId, details: {} });
  return itemView(r, 'auditor');
}

export async function auditorItemFile(prisma, user, spaceId, id, itemId, which) {
  const { appointment } = await ownAppointment(prisma, user, spaceId, id);
  return itemFile(prisma, appointment.id, itemId, which);
}

async function itemFile(prisma, appointmentId, itemId, which) {
  const item = await prisma.finAuditItem.findFirst({ where: { id: itemId, appointmentId } });
  const docId = which === 'response' ? item?.responseDocId : item?.vaultDocId;
  const media = docId ? await prisma.media.findUnique({ where: { vaultDocId: docId }, select: { storageKey: true, mimeType: true, originalName: true, kind: true } }) : null;
  if (!media) throw new HttpError(404, 'Not found');
  return media;
}

// ---- the organisation's side of the file ---------------------------------------------------------------------------------------

async function ownedBy(prisma, ctx, id) {
  const a = await prisma.finAuditAppointment.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!a) throw new HttpError(404, 'Appointment not found', { reason: 'appointmentNotFound' });
  return a;
}

/** What the organisation sees of the auditor's file: its requests, its conclusions and its report — never the working papers. */
export async function organisationItems(prisma, ctx, id) {
  const a = await ownedBy(prisma, ctx, id);
  const items = await prisma.finAuditItem.findMany({ where: { appointmentId: a.id, kind: { in: CLIENT_KINDS } }, orderBy: { createdAt: 'asc' } });
  return { nomination: view(a), points: items.map((i) => itemView(i, 'client')) };
}

export async function answerRequest(prisma, ctx, id, itemId, { response }, stored = null, sha256 = null) {
  const a = await ownedBy(prisma, ctx, id);
  const item = await prisma.finAuditItem.findFirst({ where: { id: itemId, appointmentId: a.id, kind: 'request' } });
  if (!item) throw new HttpError(404, 'Request not found', { reason: 'itemNotFound' });
  if (item.status !== 'open') throw new HttpError(409, 'This request is already answered', { reason: 'invalidTransition' });
  return prisma.$transaction(async (tx) => {
    const doc = stored ? await putInVault(tx, { businessId: a.businessId, title: `Réponse : ${item.title}`, stored, sha256, actorId: ctx.member.userId }) : null;
    const r = await tx.finAuditItem.update({ where: { id: itemId }, data: { status: 'answered', response, respondedAt: new Date(), respondedById: ctx.member.userId, responseDocId: doc?.id ?? null, responseSha256: stored ? sha256 : null } });
    await journal(tx, { businessId: a.businessId, actorId: ctx.member.userId, action: 'audit.answered', objectType: 'audit', objectId: itemId, details: { sha256: stored ? sha256 : null } });
    return itemView(r, 'client');
  });
}

export async function organisationItemFile(prisma, ctx, id, itemId, which) {
  const a = await ownedBy(prisma, ctx, id);
  const item = await prisma.finAuditItem.findFirst({ where: { id: itemId, appointmentId: a.id, kind: { in: CLIENT_KINDS } } });
  if (!item) throw new HttpError(404, 'Not found');
  return itemFile(prisma, a.id, itemId, which);
}

/** F2c the other way round: a firm cannot be given the accounts or the returns of a client whose statutory auditor shares a member with it. */
export async function assertNoAuditorClash(prisma, businessId, firmSpaceId) {
  const people = (await prisma.finPartnerSpaceMember.findMany({ where: { spaceId: firmSpaceId }, select: { userId: true } })).map((m) => m.userId);
  if (people.length === 0) return;
  const clash = await prisma.finAuditAppointment.findFirst({
    where: { businessId, status: { in: ['proposed', 'accepted'] }, revokedAt: null, space: { members: { some: { userId: { in: people } } } } },
  });
  if (clash && (clash.status === 'proposed' || inForce(clash))) throw new HttpError(409, 'A statutory auditor cannot keep the accounts or file the returns of the same client', { reason: 'incompatibleAuditor' });
}
