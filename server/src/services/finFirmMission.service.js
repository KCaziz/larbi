import { HttpError } from '../utils/httpError.js';
import { journal, ownOrganizationContext } from './finOrganization.service.js';
import { createContact, createDocument } from './finBusiness.service.js';
import { firmMember, mandateFor } from './finAccountingFirm.service.js';

/**
 * Complement 3, « Espaces comptables et experts-comptables » (2026-12-19):
 *  - 01 the professional quality (accountant, chartered accountant, statutory
 *    auditor), declared with a reference, verified by the platform: « aucun
 *    titre attribué par auto-déclaration »;
 *  - 04 the missions of a mandate (scope, planning, tasks), the time spent
 *    (validated by the mission lead, never by its author) and the fees (fixed
 *    or by time). They belong to the firm's own management: nothing is written
 *    in the client's books.
 */

export const QUALITIES = ['comptable', 'expert_comptable', 'cac'];
export const MISSION_KINDS = ['tenue', 'revision', 'comptes', 'fiscalite', 'paie', 'conseil', 'audit'];
export const MISSION_STATUSES = ['planned', 'in_progress', 'review', 'delivered', 'closed'];
export const FEE_MODES = ['forfait', 'temps'];
// complement 3, 04: an audit is a separate mission, for a statutory auditor only.
const AUDIT_QUALITY = 'cac';

const leads = (m) => ['manager', 'controller', 'expert'].includes(m.role);
const event = (tx, { spaceId, businessId, actorId, action, objectId, details }) =>
  Promise.all([
    tx.finFirmEvent.create({ data: { spaceId, businessId, actorId, action, objectId, details: details ?? null } }),
    journal(tx, { businessId, actorId, action: `firm.${action}`, objectType: 'firm', objectId, details: { spaceId, ...(details ?? {}) } }),
  ]);

async function member(prisma, user, spaceId) {
  const m = await firmMember(prisma, user, spaceId);
  if (!m) throw new HttpError(404, 'Not found');
  return m;
}

function noAuditor(m) {
  if (m.role === 'auditor') throw new HttpError(403, 'The auditor reads only', { reason: 'roleForbidden', role: 'auditor' });
}

// ---- 01 the professional quality --------------------------------------------------------------

/** A member declares their quality and reference; it stays unverified until the platform checks it. */
/** complement 3: the manager requires two-factor sign-in of every member — having turned it on first themself. */
export async function setFirmMfa(prisma, user, spaceId, { requireMfa }) {
  const m = await member(prisma, user, spaceId);
  if (m.role !== 'manager') throw new HttpError(403, 'Reserved to the firm manager', { reason: 'roleForbidden' });
  if (requireMfa && !user.mfaEnabledAt) throw new HttpError(409, 'Turn two-factor sign-in on for yourself first', { reason: 'mfaOwnFirst' });
  const space = await prisma.finPartnerSpace.update({ where: { id: spaceId }, data: { requireMfa } });
  return { exigeMfa: space.requireMfa };
}

export async function declareQuality(prisma, user, spaceId, { quality, ref }) {
  const m = await member(prisma, user, spaceId);
  return prisma.finPartnerSpaceMember.update({ where: { id: m.id }, data: { quality, qualityRef: ref, qualityVerifiedAt: null, qualityVerifiedById: null } });
}

/** The platform's check of a declared quality (admin). */
export async function verifyQuality(prisma, adminId, memberId, { approve }) {
  const m = await prisma.finPartnerSpaceMember.findUnique({ where: { id: memberId } });
  if (!m || !m.quality) throw new HttpError(404, 'No declared quality', { reason: 'qualityNotDeclared' });
  return prisma.finPartnerSpaceMember.update({ where: { id: memberId }, data: approve ? { qualityVerifiedAt: new Date(), qualityVerifiedById: adminId } : { quality: null, qualityRef: null, qualityVerifiedAt: null, qualityVerifiedById: null } });
}

export const pendingQualities = (prisma) =>
  prisma.finPartnerSpaceMember.findMany({ where: { quality: { not: null }, qualityVerifiedAt: null }, include: { user: { select: { name: true, email: true } }, space: { select: { name: true } } }, orderBy: { createdAt: 'asc' } });

// ---- 04 missions, time and fees ---------------------------------------------------------------

function tasksOf(tasks) {
  return (tasks ?? []).map((t, i) => ({ id: t.id ?? `t${i + 1}`, title: t.title, dueAt: t.dueAt ?? null, assigneeId: t.assigneeId ?? null, plannedHours: t.plannedHours ?? null, done: Boolean(t.done) }));
}

function missionView(mission, now = new Date()) {
  const entries = mission.timeEntries ?? [];
  const validated = entries.filter((e) => e.status === 'validated');
  const hours = validated.reduce((s, e) => s + e.hours, 0);
  const planned = mission.tasks.reduce((s, t) => s + (t.plannedHours ?? 0), 0);
  const today = now.toISOString().slice(0, 10);
  // Fees: the fixed amount, or validated time × rate; null when the rate is missing (never 0).
  const fees = mission.feeMode === 'forfait' ? mission.feeAmount ?? null : mission.hourlyRate != null ? Math.round(hours * mission.hourlyRate) : null;
  return {
    ...mission,
    timeEntries: entries,
    heures: { validees: hours, enAttente: entries.filter((e) => e.status === 'submitted').reduce((s, e) => s + e.hours, 0), prevues: planned || null },
    honoraires: fees,
    tachesEnRetard: mission.tasks.filter((t) => !t.done && t.dueAt && t.dueAt < today).length,
  };
}

async function missionFor(prisma, m, id) {
  const mission = await prisma.finFirmMission.findFirst({ where: { id, mandate: { spaceId: m.spaceId } }, include: { timeEntries: { orderBy: { day: 'desc' } }, mandate: true } });
  if (!mission) throw new HttpError(404, 'Mission not found', { reason: 'missionNotFound' });
  await mandateFor(prisma, m, mission.mandateId);
  return mission;
}

export async function listMissions(prisma, user, spaceId, { mandateId } = {}) {
  const m = await member(prisma, user, spaceId);
  if (mandateId) await mandateFor(prisma, m, mandateId);
  const missions = await prisma.finFirmMission.findMany({ where: { mandate: { spaceId }, ...(mandateId ? { mandateId } : {}) }, include: { timeEntries: { orderBy: { day: 'desc' } }, mandate: { include: { business: { select: { name: true } } } } }, orderBy: { createdAt: 'desc' } });
  const invoiced = await invoicedByMission(prisma, m.space, missions.map((x) => x.id));
  const visible = [];
  for (const mission of missions) {
    try {
      await mandateFor(prisma, m, mission.mandateId);
      const view = missionView(mission);
      const done = invoiced.get(mission.id) ?? 0;
      visible.push({ ...view, client: mission.mandate.business.name, mandate: undefined, facture: done, aFacturer: view.honoraires === null ? null : Math.max(0, view.honoraires - done) });
    } catch {
      // not visible to this member
    }
  }
  return { missions: visible, moi: { id: m.id, role: m.role } };
}

export async function createMission(prisma, user, spaceId, body) {
  const m = await member(prisma, user, spaceId);
  if (!leads(m)) throw new HttpError(403, 'Reserved to the firm manager or a controller', { reason: 'roleForbidden', role: m.role });
  const mandate = await mandateFor(prisma, m, body.mandateId, body.kind === 'paie' ? 'payroll' : null);
  if (body.kind === 'audit') {
    // « Vérifier habilitation légale et indépendance »: a verified statutory auditor leads an audit.
    const lead = body.leadMemberId ? await prisma.finPartnerSpaceMember.findFirst({ where: { id: body.leadMemberId, spaceId } }) : null;
    if (!lead || lead.quality !== AUDIT_QUALITY || !lead.qualityVerifiedAt) throw new HttpError(422, 'An audit is led by a verified statutory auditor', { reason: 'auditorRequired' });
  } else if (body.leadMemberId && !(await prisma.finPartnerSpaceMember.findFirst({ where: { id: body.leadMemberId, spaceId } }))) {
    throw new HttpError(422, 'Not a member of this firm', { reason: 'memberNotFound' });
  }
  if (body.feeMode === 'forfait' && body.feeAmount == null) throw new HttpError(422, 'A fixed fee needs an amount', { reason: 'feeRequired' });
  return prisma.$transaction(async (tx) => {
    const mission = await tx.finFirmMission.create({
      data: {
        mandateId: mandate.id,
        kind: body.kind,
        title: body.title,
        startsAt: body.startsAt ? new Date(body.startsAt) : null,
        endsAt: body.endsAt ? new Date(body.endsAt) : null,
        leadMemberId: body.leadMemberId ?? null,
        feeMode: body.feeMode,
        feeAmount: body.feeAmount ?? null,
        hourlyRate: body.hourlyRate ?? null,
        tasks: tasksOf(body.tasks),
        createdById: user.id,
      },
    });
    await event(tx, { spaceId, businessId: mandate.businessId, actorId: user.id, action: 'mission.created', objectId: mission.id, details: { kind: body.kind } });
    return mission;
  });
}

export async function updateMission(prisma, user, spaceId, id, body) {
  const m = await member(prisma, user, spaceId);
  noAuditor(m);
  const mission = await missionFor(prisma, m, id);
  if (mission.status === 'closed') throw new HttpError(409, 'The mission is closed', { reason: 'missionClosed' });
  if (body.version !== undefined && body.version !== mission.version) throw new HttpError(409, 'Changed since you read it', { reason: 'versionConflict' });
  const lead = leads(m) || mission.leadMemberId === m.id;
  // A collaborator ticks the tasks; the rest belongs to the lead.
  const onlyTasks = Object.keys(body).every((k) => ['tasks', 'version'].includes(k));
  if (!lead && !onlyTasks) throw new HttpError(403, 'Reserved to the mission lead', { reason: 'roleForbidden', role: m.role });
  const data = {};
  for (const k of ['title', 'leadMemberId', 'feeMode', 'feeAmount', 'hourlyRate', 'status']) if (body[k] !== undefined) data[k] = body[k];
  for (const k of ['startsAt', 'endsAt']) if (body[k] !== undefined) data[k] = body[k] ? new Date(body[k]) : null;
  if (body.tasks !== undefined) data.tasks = tasksOf(body.tasks);
  if (body.status === 'closed') {
    // « Fin de mission »: a report of the work, the fees settled, the rights withdrawn by the client.
    if (!body.closingNote) throw new HttpError(422, 'A closing report is needed', { reason: 'closingNoteRequired' });
    if ((mission.timeEntries ?? []).some((e) => e.status === 'submitted')) throw new HttpError(409, 'Time entries are waiting for validation', { reason: 'timePending' });
    data.closingNote = body.closingNote;
    data.closedAt = new Date();
  }
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finFirmMission.update({ where: { id }, data: { ...data, version: { increment: 1 } } });
    await event(tx, { spaceId, businessId: mission.mandate.businessId, actorId: user.id, action: body.status === 'closed' ? 'mission.closed' : 'mission.updated', objectId: id, details: { fields: Object.keys(data) } });
    return updated;
  });
}

export async function recordTime(prisma, user, spaceId, missionId, { day, hours, activity }) {
  const m = await member(prisma, user, spaceId);
  noAuditor(m);
  const mission = await missionFor(prisma, m, missionId);
  if (mission.status === 'closed') throw new HttpError(409, 'The mission is closed', { reason: 'missionClosed' });
  return prisma.$transaction(async (tx) => {
    const entry = await tx.finFirmTimeEntry.create({ data: { missionId, memberId: m.id, day: new Date(`${String(day).slice(0, 10)}T00:00:00.000Z`), hours, activity } });
    await event(tx, { spaceId, businessId: mission.mandate.businessId, actorId: user.id, action: 'time.recorded', objectId: missionId, details: { hours } });
    return entry;
  });
}

/** « Validation chef de mission »: the lead (or the manager), never the author. */
export async function decideTime(prisma, user, spaceId, missionId, entryId, step) {
  const m = await member(prisma, user, spaceId);
  noAuditor(m);
  const mission = await missionFor(prisma, m, missionId);
  if (!(mission.leadMemberId === m.id || m.role === 'manager')) throw new HttpError(403, 'Reserved to the mission lead', { reason: 'roleForbidden', role: m.role });
  const entry = await prisma.finFirmTimeEntry.findFirst({ where: { id: entryId, missionId } });
  if (!entry) throw new HttpError(404, 'Time entry not found', { reason: 'timeNotFound' });
  if (entry.memberId === m.id) throw new HttpError(409, 'Another person validates', { reason: 'secondPersonRequired' });
  if (entry.status !== 'submitted') throw new HttpError(409, 'Already decided', { reason: 'timeDecided' });
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finFirmTimeEntry.update({ where: { id: entryId }, data: { status: step === 'valider' ? 'validated' : 'rejected', validatedById: m.id, validatedAt: new Date() } });
    await event(tx, { spaceId, businessId: mission.mandate.businessId, actorId: user.id, action: `time.${updated.status}`, objectId: missionId });
    return updated;
  });
}

/** The team load of the month (validated and waiting hours by member), for the firm's home. */
export async function teamLoad(prisma, spaceId, now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const entries = await prisma.finFirmTimeEntry.findMany({ where: { mission: { mandate: { spaceId } }, day: { gte: start } } });
  const by = new Map();
  for (const e of entries) {
    const row = by.get(e.memberId) ?? { memberId: e.memberId, validees: 0, enAttente: 0 };
    if (e.status === 'validated') row.validees += e.hours;
    if (e.status === 'submitted') row.enAttente += e.hours;
    by.set(e.memberId, row);
  }
  return [...by.values()];
}

// ---- complement 3: the fees in the firm's own books ------------------------------------------------

const MISSION_REF = (id) => `mission:${id}`;

/** What was already invoiced for each mission, in the firm's own organisation (drafts and issued, not deleted). */
async function invoicedByMission(prisma, space, ids) {
  const out = new Map();
  if (!space?.ownBusinessId || ids.length === 0) return out;
  const docs = await prisma.finBusinessDocument.findMany({ where: { businessId: space.ownBusinessId, kind: 'sale', docType: 'invoice', deletedAt: null, sourceRef: { in: ids.map(MISSION_REF) } }, select: { sourceRef: true, amountExcl: true } });
  for (const d of docs) {
    const id = d.sourceRef.slice('mission:'.length);
    out.set(id, (out.get(id) ?? 0) + d.amountExcl);
  }
  return out;
}

/** The manager names the organisation whose books are the firm's own: one they hold. */
export async function setFirmBooks(prisma, user, spaceId, { businessId }) {
  const m = await member(prisma, user, spaceId);
  if (m.role !== 'manager') throw new HttpError(403, 'Reserved to the firm manager', { reason: 'roleForbidden' });
  if (businessId) await ownOrganizationContext(prisma, user.id, businessId, 'documents.write');
  const space = await prisma.finPartnerSpace.update({ where: { id: spaceId }, data: { ownBusinessId: businessId ?? null } });
  return { livres: space.ownBusinessId };
}

/** The organisations the person may name as the firm's books. */
export async function firmBooksChoices(prisma, user, spaceId) {
  const m = await member(prisma, user, spaceId);
  const rows = await prisma.finOrganizationMember.findMany({ where: { userId: user.id, status: 'active', role: { in: ['owner', 'finance_manager'] }, business: { archivedAt: null, deletedAt: null } }, include: { business: { select: { id: true, name: true } } } });
  return { livres: m.space.ownBusinessId, choix: rows.map((r) => ({ id: r.business.id, nom: r.business.name })) };
}

/**
 * The fees of a mission not yet invoiced become a DRAFT sale invoice in the firm's own books: excluding tax, its
 * client the mandating organisation. The tax is the firm's to set before issuing — no rate is invented here; the
 * firm then issues it from its own sales, with its own numbering. Nothing is written in the client's books.
 */
export async function invoiceMission(prisma, user, spaceId, missionId, now = new Date()) {
  const m = await member(prisma, user, spaceId);
  noAuditor(m);
  const mission = await missionFor(prisma, m, missionId);
  if (!(leads(m) || mission.leadMemberId === m.id)) throw new HttpError(403, 'Reserved to the mission lead', { reason: 'roleForbidden' });
  if (!m.space.ownBusinessId) throw new HttpError(409, 'Name the firm’s own books first', { reason: 'noFirmBooks' });
  const view = missionView(mission, now);
  if (view.honoraires === null) throw new HttpError(422, 'The fees are not known', { reason: 'feesUnknown' });
  const done = (await invoicedByMission(prisma, m.space, [mission.id])).get(mission.id) ?? 0;
  const left = view.honoraires - done;
  if (left <= 0) throw new HttpError(409, 'Nothing left to invoice', { reason: 'nothingToInvoice' });
  const ctx = await ownOrganizationContext(prisma, user.id, m.space.ownBusinessId, 'documents.write');
  const client = await prisma.finBusiness.findUnique({ where: { id: mission.mandate.businessId }, select: { name: true, taxId: true } });
  const existing = await prisma.finBusinessContact.findFirst({ where: { businessId: ctx.business.id, kind: 'client', name: client.name, archivedAt: null } });
  const contact = existing ?? (await createContact(prisma, ctx, { kind: 'client', name: client.name, ...(client.taxId ? { taxId: client.taxId } : {}) }));
  const document = await createDocument(prisma, ctx, {
    kind: 'sale',
    docType: 'invoice',
    draft: true,
    label: `Honoraires — ${mission.title}`.slice(0, 200),
    contactId: contact.id,
    issuedAt: now,
    amountExcl: left,
    taxAmount: 0,
    currency: ctx.business.currency,
    sourceRef: MISSION_REF(mission.id),
    note: 'Brouillon créé depuis la mission du cabinet : vérifier la TVA avant émission.',
  });
  return { facture: { id: document.id, montantHT: left, organisation: ctx.business.name } };
}
