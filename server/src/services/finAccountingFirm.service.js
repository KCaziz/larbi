import { HttpError } from '../utils/httpError.js';
import { assertNoAuditorClash } from './finAudit.service.js';
import { FIRM_ACTIONS, permissionsOf } from '../constants/finOrganization.js';
import { pendingVisas } from './finClosing.service.js';
import { regimeOf } from './finTax.service.js';
import { teamLoad } from './finFirmMission.service.js';
import { journal } from './finOrganization.service.js';
import { spaceOf } from './finPartnerPortal.service.js';
import { businessDashboard } from './finBusiness.service.js';
import { ledgerOverview } from './finLedger.service.js';
import { correctionRate } from './finLedgerMeasures.service.js';
import { preparePassport } from './finPassport.service.js';
import { financingNeed } from './finFinancingNeed.service.js';
import { pilotProgress } from '../utils/startupIndicatorRules.js';

/**
 * R23 (2026-11-30) — accounting firms, the « Partenaire comptable » of the
 * professionals' referential:
 *   - ECR-0129 portfolio of the client companies that gave a mandate;
 *   - ECR-0130 supporting documents asked for, provided, validated;
 *   - ECR-0131 anomalies found by a control, assigned, closed;
 *   - ECR-0132 annotated financial review, validated by another person;
 *   - ECR-0133 financing file (passport) prepared for a client.
 *
 * The client's rules (PRT-001, PRT-030, DRT-008, DRT-020, DRT-021):
 *   - « jamais d'accès sans mandat client »: a firm reaches an organisation
 *     only through a mandate in force — not revoked, started, not ended —
 *     checked on every request, and only within its scope (documents,
 *     figures and accounting, financing file);
 *   - « pas d'accès à un autre mandant »: every read is by mandate, never by
 *     a list of organisations;
 *   - the firm's manager assigns the clients; a collaborator sees only the
 *     clients assigned to them (« accès au contenu client selon délégation »);
 *   - a review is validated by someone else than its author (separation
 *     author / approver), and only by the manager or a controller;
 *   - « ne remplace pas un logiciel de comptabilité statutaire », « avis
 *     humain, non validation automatique »: nothing here validates the
 *     accounts of a company; a control lists gaps, a person decides.
 * Every action of the firm leaves a line in the firm's journal AND in the
 * organisation's own journal: the client sees what its firm did.
 */

export const PIECE_KINDS = ['invoice', 'receipt', 'bank', 'payroll', 'tax', 'other'];
export const DOSSIER_STATUSES = ['to_start', 'in_progress', 'review', 'done'];
const now = () => new Date();

export const inForce = (mandate, at = now()) => !mandate.revokedAt && mandate.startsAt <= at && (!mandate.endsAt || mandate.endsAt > at);
// What the firm's screens show of a client company: its name and profile, nothing else.
const brief = (business) => ({ id: business.id, name: business.name, tradeName: business.tradeName, publicKey: business.publicKey, currency: business.currency, wilaya: business.wilaya });
// complement 3, 05: the expert (visa 2) leads too; the statutory auditor (« auditor ») only reads.
export const leads = (member) => member.role === 'manager' || member.role === 'controller' || member.role === 'expert';
export const noAuditor = (member) => {
  if (member?.role === 'auditor') throw new HttpError(403, 'The auditor reads only', { reason: 'roleForbidden', role: 'auditor' });
};

export async function event(tx, { spaceId, businessId, actorId, action, objectId = null, details = null }) {
  await tx.finFirmEvent.create({ data: { spaceId, businessId, actorId, action, objectId, details } });
  await journal(tx, { businessId, actorId, action: `firm.${action}`, objectType: 'firm', objectId, details: { spaceId, ...(details ?? {}) } });
}

// ---- the organisation's side ----------------------------------------------------------------

/** The accounting firms an organisation may choose (active spaces of that kind). */
export const firmDirectory = (prisma) =>
  prisma.finPartnerSpace.findMany({ where: { kind: 'accounting', active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } });

/** The mandates an organisation gave, with what the firm asked and found. */
export async function organisationMandates(prisma, ctx) {
  const mandates = await prisma.finFirmMandate.findMany({
    where: { businessId: ctx.business.id },
    orderBy: { createdAt: 'desc' },
    include: {
      space: { select: { id: true, name: true } },
      pieces: { orderBy: { createdAt: 'desc' } },
      anomalies: { where: { status: { not: 'closed' } }, orderBy: { createdAt: 'desc' } },
      // Only what the firm validated: a draft review is the firm's own work.
      reviews: { where: { status: 'validated' }, orderBy: { validatedAt: 'desc' } },
    },
  });
  return mandates.map((mandate) => ({ ...mandate, enVigueur: inForce(mandate) }));
}

/**
 * A mandate, given by the holder with an explicit consent: its scope, its
 * purpose, its dates. One mandate in force per firm.
 */
export async function grantMandate(prisma, ctx, body) {
  if (body.consent !== true) throw new HttpError(422, 'A mandate needs explicit consent', { reason: 'consentRequired' });
  // GP01-F010 / GP01-T010 (the client, 2026-12-20: « sans habilitation de comptable ni de cabinet »): an auto-entrepreneur gives no firm a mandate.
  if (ctx.business.publicKey === 'PUB-02') throw new HttpError(422, 'An auto-entrepreneur gives no firm a mandate', { reason: 'noFirmForAutoEntrepreneur' });
  if (!body.documents && !body.finance && !body.financing && !body.payroll && !body.filing) throw new HttpError(422, 'A mandate covers at least one scope', { reason: 'scopeRequired' });
  const space = await prisma.finPartnerSpace.findFirst({ where: { id: body.spaceId, kind: 'accounting', active: true } });
  if (!space) throw new HttpError(404, 'Accounting firm not found', { reason: 'firmNotFound' });
  // F2c: a firm that shares a member with the client's statutory auditor cannot keep its accounts or file its returns.
  if (body.finance || body.filing) await assertNoAuditorClash(prisma, ctx.business.id, space.id);
  const startsAt = body.startsAt ? new Date(body.startsAt) : now();
  const endsAt = body.endsAt ? new Date(body.endsAt) : null;
  if (endsAt && endsAt <= startsAt) throw new HttpError(422, 'The mandate ends before it starts', { reason: 'datesOutOfOrder' });
  const current = await prisma.finFirmMandate.findMany({ where: { businessId: ctx.business.id, spaceId: space.id, revokedAt: null } });
  if (current.some((mandate) => !mandate.endsAt || mandate.endsAt > now())) throw new HttpError(409, 'A mandate is already in force for this firm', { reason: 'mandateExists' });
  return prisma.$transaction(async (tx) => {
    const mandate = await tx.finFirmMandate.create({
      data: {
        spaceId: space.id,
        businessId: ctx.business.id,
        documents: Boolean(body.documents),
        finance: Boolean(body.finance),
        financing: Boolean(body.financing),
        // complement 3, 02: payroll and filing are two scopes apart, each given explicitly.
        payroll: Boolean(body.payroll),
        filing: Boolean(body.filing),
        purpose: body.purpose,
        startsAt,
        endsAt,
        grantedById: ctx.member.userId,
      },
    });
    await event(tx, { spaceId: space.id, businessId: ctx.business.id, actorId: ctx.member.userId, action: 'mandate.granted', objectId: mandate.id, details: { documents: mandate.documents, finance: mandate.finance, financing: mandate.financing, payroll: mandate.payroll, filing: mandate.filing, endsAt } });
    return mandate;
  });
}

export async function revokeMandate(prisma, ctx, id) {
  const mandate = await prisma.finFirmMandate.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!mandate) throw new HttpError(404, 'Mandate not found', { reason: 'mandateNotFound' });
  if (mandate.revokedAt) return mandate;
  return prisma.$transaction(async (tx) => {
    const revoked = await tx.finFirmMandate.update({ where: { id }, data: { revokedAt: now() } });
    await event(tx, { spaceId: mandate.spaceId, businessId: mandate.businessId, actorId: ctx.member.userId, action: 'mandate.revoked', objectId: id });
    return revoked;
  });
}

/** The organisation answers a request for a document: provided, with its note. */
export async function answerPiece(prisma, ctx, id, { answer }) {
  const piece = await prisma.finFirmPiece.findFirst({ where: { id, mandate: { businessId: ctx.business.id } }, include: { mandate: true } });
  if (!piece) throw new HttpError(404, 'Request not found', { reason: 'pieceNotFound' });
  if (!['requested', 'anomaly'].includes(piece.status)) throw new HttpError(409, 'This request is already answered', { reason: 'invalidTransition' });
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finFirmPiece.update({ where: { id }, data: { status: 'provided', answer, answeredAt: now() } });
    await event(tx, { spaceId: piece.mandate.spaceId, businessId: piece.mandate.businessId, actorId: ctx.member.userId, action: 'piece.provided', objectId: id });
    return updated;
  });
}

// ---- the firm's side: access ------------------------------------------------------------------

/** The person's membership of the firm (404 for anyone else). */
export async function firmMember(prisma, user, spaceId) {
  await spaceOf(prisma, user, spaceId, 'accounting');
  return prisma.finPartnerSpaceMember.findFirst({ where: { spaceId, userId: user.id }, include: { space: true } });
}

function requireLead(member) {
  if (!leads(member)) throw new HttpError(403, 'Reserved to the firm manager or a controller', { reason: 'roleForbidden', role: member.role });
}

// C10: every seat of the team on a file (the collaborator, the head, the reviewer, the expert, the stand-in).
export const TEAM_SEATS = ['assignedMemberId', 'leadMemberId', 'reviewerMemberId', 'expertMemberId', 'backupMemberId'];
export const onTeam = (mandate, memberId) => TEAM_SEATS.some((seat) => mandate[seat] === memberId);

/** The mandates this member may work on: in force, and assigned to them unless they lead. */
export async function visibleMandates(prisma, member) {
  const all = await prisma.finFirmMandate.findMany({
    where: { spaceId: member.spaceId, revokedAt: null },
    include: { business: true },
    orderBy: { createdAt: 'asc' },
  });
  return all.filter((mandate) => inForce(mandate) && (leads(member) || onTeam(mandate, member.id)));
}

/**
 * One mandate, checked now: in force, of this firm, visible to this member,
 * and covering `scope` when one is needed. Anything else is 404 (« pas
 * d'accès à un autre mandant ») or 403 with the missing scope.
 */
export async function mandateFor(prisma, member, mandateId, scope = null) {
  const mandate = (await visibleMandates(prisma, member)).find((row) => row.id === mandateId);
  if (!mandate) throw new HttpError(404, 'Mandate not found', { reason: 'mandateNotFound' });
  if (scope && !mandate[scope]) throw new HttpError(403, 'The mandate does not cover this', { reason: 'scopeMissing', scope });
  return mandate;
}

/**
 * R24: the firm keeps a client's books from its own space. The context of the
 * organisation's routes (accounting, taxes) for a member of the firm: the
 * mandate must be in force, visible to this member and cover « finance ». The
 * firm acts as the external accountant; every write leaves a line in the
 * firm's journal and in the organisation's.
 */
export async function firmOrganizationContext(prisma, user, spaceId, businessId, action) {
  if (!businessId) throw new HttpError(404, 'Organisation not found', { reason: 'organisationNotFound' });
  const member = await firmMember(prisma, user, spaceId);
  if (!member) throw new HttpError(404, 'Not found');
  const mandate = (await visibleMandates(prisma, member)).find((row) => row.businessId === businessId);
  if (!mandate || mandate.business.deletedAt) throw new HttpError(404, 'Mandate not found', { reason: 'mandateNotFound' });
  if (action.endsWith('.write')) noAuditor(member);
  if (!FIRM_ACTIONS.includes(action)) throw new HttpError(403, 'Your role does not allow this', { reason: 'roleForbidden', role: 'accountant_external' });
  if (!mandate.finance) throw new HttpError(403, 'The mandate does not cover this', { reason: 'scopeMissing', scope: 'finance' });
  if (action.endsWith('.write')) {
    await prisma.finFirmEvent.create({ data: { spaceId, businessId, actorId: user.id, action: action === 'tax.write' ? 'tax' : 'books', objectId: mandate.id } });
  }
  const permissions = permissionsOf('accountant_external').filter((a) => FIRM_ACTIONS.includes(a));
  return { business: mandate.business, member: { userId: user.id, role: 'accountant_external' }, role: 'accountant_external', permissions, firm: { spaceId, mandateId: mandate.id } };
}

// ---- ECR-0129: the portfolio ------------------------------------------------------------------

export async function portfolio(prisma, user, spaceId, { status, memberId } = {}) {
  const member = await firmMember(prisma, user, spaceId);
  const mandates = await visibleMandates(prisma, member);
  const ids = mandates.map((mandate) => mandate.id);
  const [pieces, allAnomalies, members, lastClient, closings] = await Promise.all([
    prisma.finFirmPiece.findMany({ where: { mandateId: { in: ids } } }),
    // R61-2: all of them, the closed ones too — the correction rate needs both (CAL-0262).
    prisma.finFirmAnomaly.findMany({ where: { mandateId: { in: ids } } }),
    prisma.finPartnerSpaceMember.findMany({ where: { spaceId }, include: { user: { select: { name: true, email: true, mfaEnabledAt: true } } }, orderBy: { createdAt: 'asc' } }),
    // C8: the last word of each client in its thread (« à lire » on the portfolio).
    prisma.finFirmMessage.groupBy({ by: ['mandateId'], where: { mandateId: { in: ids }, side: 'client' }, _max: { createdAt: true } }),
    // C8: the financial year each client is working on — the latest closing file (by year).
    prisma.finClosingFile.findMany({ where: { businessId: { in: mandates.map((m) => m.businessId) } }, select: { businessId: true, year: true, status: true }, orderBy: { year: 'desc' } }),
  ]);
  const anomalies = allAnomalies.filter((anomaly) => anomaly.status !== 'closed');
  const at = now();
  const clients = mandates
    .filter((mandate) => (!status || mandate.dossierStatus === status) && (!memberId || onTeam(mandate, memberId)))
    .map((mandate) => {
      const own = pieces.filter((piece) => piece.mandateId === mandate.id);
      const count = (s) => own.filter((piece) => piece.status === s).length;
      return {
        mandateId: mandate.id,
        entreprise: brief(mandate.business),
        portee: { documents: mandate.documents, finance: mandate.finance, financing: mandate.financing, payroll: mandate.payroll, filing: mandate.filing },
        objet: mandate.purpose,
        debut: mandate.startsAt,
        fin: mandate.endsAt,
        etatDossier: mandate.dossierStatus,
        collaborateur: mandate.assignedMemberId,
        equipe: { chef: mandate.leadMemberId, collaborateur: mandate.assignedMemberId, reviseur: mandate.reviewerMemberId, expert: mandate.expertMemberId, suppleant: mandate.backupMemberId },
        pieces: {
          demandees: count('requested'),
          fournies: count('provided'),
          validees: count('validated'),
          anomalies: count('anomaly'),
          enRetard: own.filter((piece) => piece.status === 'requested' && piece.dueAt && piece.dueAt < at).length,
          // C8: deposited by the client without a request, still to check.
          deposees: own.filter((piece) => piece.origin === 'client' && piece.status === 'provided').length,
        },
        dernierMessageClient: lastClient.find((row) => row.mandateId === mandate.id)?._max.createdAt ?? null,
        // « Complétude pièces »: validated over asked, NULL when nothing was asked (never 0 %).
        completude: own.length ? count('validated') / own.length : null,
        anomaliesOuvertes: anomalies.filter((anomaly) => anomaly.mandateId === mandate.id).length,
        // R61-2 (MES-0473): anomalies closed ÷ anomalies found by the controls of this dossier.
        tauxCorrection: correctionRate(allAnomalies.filter((anomaly) => anomaly.mandateId === mandate.id)),
        // C8: the filters of the portfolio — the regime (declared, then confirmed by the firm) and a priority that rises with
        // late pieces or open anomalies.
        exercice: (() => { const last = closings.find((c) => c.businessId === mandate.businessId); return last ? { annee: last.year, statut: last.status } : null; })(),
        regime: regimeOf(mandate.business),
        regimeConfirme: mandate.confirmedRegime ?? null,
        priorite: own.some((piece) => piece.status === 'requested' && piece.dueAt && piece.dueAt < at) || anomalies.some((anomaly) => anomaly.mandateId === mandate.id) ? 'haute' : 'normale',
      };
    });
  return {
    cabinet: { id: member.space.id, nom: member.space.name, exigeMfa: member.space.requireMfa },
    moi: { id: member.id, role: member.role, qualite: member.quality, qualiteRef: member.qualityRef, qualiteVerifiee: Boolean(member.qualityVerifiedAt) },
    membres: members.map((row) => ({ id: row.id, userId: row.userId, role: row.role, nom: row.user.name, email: row.user.email, qualite: row.quality, qualiteVerifiee: Boolean(row.qualityVerifiedAt), mfa: Boolean(row.user.mfaEnabledAt) })),
    clients,
    // R61-2: the same rate over every dossier the member sees.
    mesures: { tauxCorrection: correctionRate(allAnomalies) },
    accueil: await firmHome(prisma, spaceId, mandates, pieces, at),
  };
}

const foldText = (text) => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/**
 * test.txt REC-164, 165, 166 (R61-7, 2026-12-22): the search of the firm — its clients (name, trade name, tax number),
 * the pieces asked or deposited, the anomalies of the controls and the monthly reviews, only on the mandates the
 * member sees (in force, of this firm, on his team). « periode » (AAAA or AAAA-MM) and « statut » narrow the results.
 */
export async function firmSearch(prisma, user, spaceId, { q, periode = null, statut = null, type = null } = {}) {
  const member = await firmMember(prisma, user, spaceId);
  const query = foldText(q);
  if (query.length < 2) throw new HttpError(400, 'At least two characters', { reason: 'queryTooShort' });
  const mandates = await visibleMandates(prisma, member);
  const ids = mandates.map((m) => m.id);
  const nameOf = new Map(mandates.map((m) => [m.id, m.business.name]));
  // REC-165 / REC-166 (24/12): the client's imports, account mappings and annual closing files, by the client's business.
  const businessIds = [...new Set(mandates.map((m) => m.businessId))];
  const mandateOfBusiness = new Map(mandates.map((m) => [m.businessId, m.id]));
  const [pieces, anomalies, reviews, imports, mappings, closings] = ids.length
    ? await Promise.all([
        prisma.finFirmPiece.findMany({ where: { mandateId: { in: ids } }, take: 3000 }),
        prisma.finFirmAnomaly.findMany({ where: { mandateId: { in: ids } }, take: 3000 }),
        prisma.finFirmReview.findMany({ where: { mandateId: { in: ids } }, take: 1000 }),
        prisma.finBusinessImport.findMany({ where: { businessId: { in: businessIds } }, orderBy: { createdAt: 'desc' }, take: 1000 }),
        prisma.finLedgerMapping.findMany({ where: { businessId: { in: businessIds } }, take: 3000 }),
        prisma.finClosingFile.findMany({ where: { businessId: { in: businessIds } }, take: 500 }),
      ])
    : [[], [], [], [], [], []];
  const hit = (...fields) => fields.some((f) => foldText(f).includes(query));
  const rows = [];
  for (const m of mandates) if (hit(m.business.name, m.business.tradeName, m.business.taxId, m.purpose)) rows.push({ type: 'client', id: m.id, mandateId: m.id, titre: m.business.name, statut: m.dossierStatus ?? null, periode: null });
  for (const p of pieces) if (hit(p.label, p.period, nameOf.get(p.mandateId))) rows.push({ type: 'piece', id: p.id, mandateId: p.mandateId, titre: p.label, client: nameOf.get(p.mandateId), statut: p.status, periode: p.period });
  for (const a of anomalies) if (hit(a.label, a.code, a.period, nameOf.get(a.mandateId))) rows.push({ type: 'anomalie', id: a.id, mandateId: a.mandateId, titre: a.label, client: nameOf.get(a.mandateId), statut: a.status, periode: a.period ?? null });
  for (const r of reviews) if (hit(r.note, r.period, nameOf.get(r.mandateId))) rows.push({ type: 'revue', id: r.id, mandateId: r.mandateId, titre: `${nameOf.get(r.mandateId) ?? ''} · ${r.period}`, client: nameOf.get(r.mandateId), statut: r.status, periode: r.period });
  const clientOf = (businessId) => nameOf.get(mandateOfBusiness.get(businessId));
  for (const i of imports) if (hit(i.fileName, i.type, clientOf(i.businessId))) rows.push({ type: 'import', id: i.id, mandateId: mandateOfBusiness.get(i.businessId), titre: i.fileName, client: clientOf(i.businessId), statut: i.status, periode: i.createdAt.toISOString().slice(0, 7) });
  for (const m of mappings) if (hit(m.sourceCode, m.sourceLabel, m.account, clientOf(m.businessId))) rows.push({ type: 'correspondance', id: m.id, mandateId: mandateOfBusiness.get(m.businessId), titre: `${m.sourceCode} → ${m.account ?? '—'}`, client: clientOf(m.businessId), statut: m.account ? 'rapprochee' : 'a_rapprocher', periode: null });
  for (const c of closings) if (hit(String(c.year), c.status, clientOf(c.businessId))) rows.push({ type: 'cloture', id: c.id, mandateId: mandateOfBusiness.get(c.businessId), titre: `${clientOf(c.businessId) ?? ''} · ${c.year}`, client: clientOf(c.businessId), statut: c.status, periode: String(c.year) });
  const kept = rows.filter((r) => (!type || r.type === type) && (!periode || (r.periode ?? '').startsWith(periode)) && (!statut || r.statut === statut));
  return { resultats: kept.slice(0, 100), total: kept.length };
}

/** Dossier state (any member on the mandate); collaborator in charge (manager only, DRT-021). */
export async function updateDossier(prisma, user, spaceId, mandateId, body) {
  const { dossierStatus, assignedMemberId } = body;
  const member = await firmMember(prisma, user, spaceId);
  noAuditor(member);
  const mandate = await mandateFor(prisma, member, mandateId);
  const data = {};
  if (dossierStatus !== undefined) data.dossierStatus = dossierStatus;
  // C9: the regime declared by the client, confirmed (or corrected) by the firm at the entry.
  if (body.confirmedRegime !== undefined) {
    if (!leads(member)) throw new HttpError(403, 'Only a manager, a controller or an expert confirms the regime', { reason: 'roleForbidden', role: member.role });
    data.confirmedRegime = body.confirmedRegime;
  }
  if (assignedMemberId !== undefined) {
    if (member.role !== 'manager') throw new HttpError(403, 'Only the firm manager assigns the clients', { reason: 'roleForbidden', role: member.role });
    if (assignedMemberId && !(await prisma.finPartnerSpaceMember.findFirst({ where: { id: assignedMemberId, spaceId } }))) {
      throw new HttpError(422, 'Not a member of this firm', { reason: 'memberNotFound' });
    }
    data.assignedMemberId = assignedMemberId;
  }
  // C10: the other seats. Same rule (the manager only), each seat a member of this firm, and the separation of duties
  // checked when the team is set, not only when a visa is signed: the preparer, the reviewer and the expert are three people.
  const seats = Object.fromEntries(TEAM_SEATS.slice(1).filter((seat) => body[seat] !== undefined).map((seat) => [seat, body[seat]]));
  if (Object.keys(seats).length) {
    if (member.role !== 'manager') throw new HttpError(403, 'Only the firm manager assigns the clients', { reason: 'roleForbidden', role: member.role });
    const members = await prisma.finPartnerSpaceMember.findMany({ where: { spaceId }, select: { id: true, role: true } });
    const byId = new Map(members.map((m) => [m.id, m]));
    for (const id of Object.values(seats)) if (id && !byId.has(id)) throw new HttpError(422, 'Not a member of this firm', { reason: 'memberNotFound' });
    if (seats.reviewerMemberId && !['manager', 'controller', 'expert'].includes(byId.get(seats.reviewerMemberId).role)) throw new HttpError(422, 'A reviewer is a manager, a controller or an expert', { reason: 'reviewerRole' });
    if (seats.expertMemberId && byId.get(seats.expertMemberId).role !== 'expert') throw new HttpError(422, 'The expert seat is for an expert of the firm', { reason: 'expertRole' });
    Object.assign(data, seats);
    const next = { ...mandate, ...data };
    const { assignedMemberId: preparer, reviewerMemberId: reviewer, expertMemberId: expert } = next;
    if ((preparer && preparer === reviewer) || (preparer && preparer === expert) || (reviewer && reviewer === expert)) {
      throw new HttpError(422, 'The preparer, the reviewer and the expert are three different people', { reason: 'separationRequired' });
    }
  }
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finFirmMandate.update({ where: { id: mandate.id }, data });
    await event(tx, { spaceId, businessId: mandate.businessId, actorId: user.id, action: 'dossier.updated', objectId: mandate.id, details: data });
    return updated;
  });
}

/** The firm manager sets the role of its members (manager, controller, member). */
export async function setMemberRole(prisma, user, spaceId, memberId, { role }) {
  const member = await firmMember(prisma, user, spaceId);
  if (member.role !== 'manager') throw new HttpError(403, 'Only the firm manager sets the roles', { reason: 'roleForbidden', role: member.role });
  const target = await prisma.finPartnerSpaceMember.findFirst({ where: { id: memberId, spaceId } });
  if (!target) throw new HttpError(404, 'Member not found', { reason: 'memberNotFound' });
  if (target.role === 'manager' && role !== 'manager' && (await prisma.finPartnerSpaceMember.count({ where: { spaceId, role: 'manager' } })) <= 1) {
    throw new HttpError(409, 'The firm keeps at least one manager', { reason: 'lastManager' });
  }
  return prisma.finPartnerSpaceMember.update({ where: { id: memberId }, data: { role } });
}

/**
 * 2026-12-12: a firm made at registration has no administrator behind it, so
 * its manager adds its collaborators: an existing FINCLUDIA account, by its
 * e-mail. The firms' space opens for that account (it was added by its firm,
 * it did not choose a space).
 */
export async function addFirmMember(prisma, user, spaceId, { email, role }) {
  const member = await firmMember(prisma, user, spaceId);
  if (member.role !== 'manager') throw new HttpError(403, 'Only the firm manager adds members', { reason: 'roleForbidden', role: member.role });
  const account = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!account) throw new HttpError(404, 'No account with this e-mail', { reason: 'accountNotFound' });
  if (await prisma.finPartnerSpaceMember.findFirst({ where: { spaceId, userId: account.id } })) throw new HttpError(409, 'Already a member of the firm', { reason: 'alreadyMember' });
  return prisma.$transaction(async (tx) => {
    const created = await tx.finPartnerSpaceMember.create({ data: { spaceId, userId: account.id, role } });
    const spaces = Array.isArray(account.spaces) ? account.spaces : [];
    if (!spaces.includes('cabinet')) await tx.user.update({ where: { id: account.id }, data: { spaces: [...(spaces.length > 0 ? spaces : ['particulier']), 'cabinet'] } });
    return created;
  });
}

/** The manager removes a member; the clients it was given go back to « non affecté ». */
export async function removeFirmMember(prisma, user, spaceId, memberId) {
  const member = await firmMember(prisma, user, spaceId);
  if (member.role !== 'manager') throw new HttpError(403, 'Only the firm manager removes members', { reason: 'roleForbidden', role: member.role });
  const target = await prisma.finPartnerSpaceMember.findFirst({ where: { id: memberId, spaceId } });
  if (!target) throw new HttpError(404, 'Member not found', { reason: 'memberNotFound' });
  if (target.role === 'manager' && (await prisma.finPartnerSpaceMember.count({ where: { spaceId, role: 'manager' } })) <= 1) {
    throw new HttpError(409, 'The firm keeps at least one manager', { reason: 'lastManager' });
  }
  return prisma.$transaction(async (tx) => {
    await tx.finFirmMandate.updateMany({ where: { spaceId, assignedMemberId: memberId }, data: { assignedMemberId: null } });
    for (const seat of TEAM_SEATS.slice(1)) await tx.finFirmMandate.updateMany({ where: { spaceId, [seat]: memberId }, data: { [seat]: null } });
    await tx.finPartnerSpaceMember.delete({ where: { id: memberId } });
    return { id: memberId };
  });
}

// ---- ECR-0130: supporting documents -----------------------------------------------------------

export async function listPieces(prisma, user, spaceId, { mandateId, status, period } = {}) {
  const member = await firmMember(prisma, user, spaceId);
  const ids = (await visibleMandates(prisma, member)).filter((mandate) => mandate.documents).map((mandate) => mandate.id);
  const wanted = mandateId ? ids.filter((id) => id === mandateId) : ids;
  return prisma.finFirmPiece.findMany({
    where: { mandateId: { in: wanted }, ...(status ? { status } : {}), ...(period ? { period } : {}) },
    include: { mandate: { select: { business: { select: { name: true, tradeName: true } } } }, entry: { select: { number: true } } },
    orderBy: [{ status: 'asc' }, { dueAt: 'asc' }, { createdAt: 'desc' }],
  });
}

export async function requestPiece(prisma, user, spaceId, body) {
  const member = await firmMember(prisma, user, spaceId);
  noAuditor(member);
  const mandate = await mandateFor(prisma, member, body.mandateId, 'documents');
  return prisma.$transaction(async (tx) => {
    const piece = await tx.finFirmPiece.create({
      data: { mandateId: mandate.id, period: body.period, kind: body.kind, label: body.label, dueAt: body.dueAt ? new Date(body.dueAt) : null, createdById: user.id },
    });
    await event(tx, { spaceId, businessId: mandate.businessId, actorId: user.id, action: 'piece.requested', objectId: piece.id, details: { period: body.period, kind: body.kind, label: body.label } });
    return piece;
  });
}

/** Validate a provided document, or flag it — a flagged one becomes an anomaly to follow. */
export async function decidePiece(prisma, user, spaceId, id, { decision, note }) {
  const member = await firmMember(prisma, user, spaceId);
  noAuditor(member);
  const piece = await prisma.finFirmPiece.findFirst({ where: { id, mandate: { spaceId } } });
  if (!piece) throw new HttpError(404, 'Request not found', { reason: 'pieceNotFound' });
  const mandate = await mandateFor(prisma, member, piece.mandateId, 'documents');
  if (piece.status !== 'provided') throw new HttpError(409, 'Only a provided document is decided', { reason: 'invalidTransition' });
  if (decision === 'anomaly' && !note) throw new HttpError(422, 'Say what is wrong', { reason: 'noteRequired' });
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finFirmPiece.update({ where: { id }, data: { status: decision === 'validated' ? 'validated' : 'anomaly', note: note ?? null, decidedById: user.id, decidedAt: now() } });
    if (decision === 'anomaly') {
      await tx.finFirmAnomaly.upsert({
        where: { mandateId_fingerprint: { mandateId: mandate.id, fingerprint: `pieces:flagged:${id}` } },
        update: { status: 'open', label: `${piece.label} — ${note}`.slice(0, 240), closedAt: null, closedById: null, closedNote: null },
        create: { mandateId: mandate.id, source: 'pieces', code: 'pieceFlagged', fingerprint: `pieces:flagged:${id}`, label: `${piece.label} — ${note}`.slice(0, 240), period: piece.period },
      });
    }
    await event(tx, { spaceId, businessId: mandate.businessId, actorId: user.id, action: decision === 'validated' ? 'piece.validated' : 'piece.flagged', objectId: id, details: note ? { note } : null });
    return updated;
  });
}

// ---- ECR-0131: anomalies ----------------------------------------------------------------------

const LEDGER_LABELS = {
  unbalanced: 'Écriture déséquilibrée',
  oldDraft: 'Brouillon de plus de 30 jours',
  unknownAccount: 'Compte inconnu du plan',
  draftInClosedPeriod: 'Brouillon dans une période clôturée',
  suspense: 'Compte d’attente non soldé',
};

/**
 * « Lancer contrôle »: the gaps the books already show (ledger checks, bank
 * reconciliations with a gap) and the documents asked for and overdue. A gap
 * found again is the same anomaly; a closed one stays closed.
 */
export async function runControls(prisma, user, spaceId, mandateId) {
  const member = await firmMember(prisma, user, spaceId);
  noAuditor(member);
  const mandate = await mandateFor(prisma, member, mandateId);
  const found = [];
  if (mandate.finance) {
    const overview = await ledgerOverview(prisma, { business: mandate.business });
    for (const gap of overview.anomalies) {
      found.push({
        source: 'ledger',
        code: gap.kind,
        fingerprint: `ledger:${gap.kind}:${gap.entryId ?? 'all'}`,
        label: `${LEDGER_LABELS[gap.kind] ?? gap.kind}${gap.number ? ` (pièce ${gap.number})` : ''}`,
        amount: gap.ecart ?? null,
        period: gap.date ? new Date(gap.date).toISOString().slice(0, 7) : null,
      });
    }
    for (const check of overview.rapprochements) {
      const gap = check.ecart?.resultat;
      if (gap !== null && gap !== undefined && Math.round(gap) !== 0) {
        found.push({ source: 'bank', code: 'bankGap', fingerprint: `bank:${check.id}`, label: `Écart de rapprochement, compte ${check.account}`, amount: gap, period: new Date(check.checkedAt).toISOString().slice(0, 7) });
      }
    }
  }
  if (mandate.documents) {
    const late = await prisma.finFirmPiece.findMany({ where: { mandateId, status: 'requested', dueAt: { lt: now() } } });
    for (const piece of late) found.push({ source: 'pieces', code: 'pieceOverdue', fingerprint: `pieces:overdue:${piece.id}`, label: `Pièce en retard : ${piece.label}`.slice(0, 240), amount: null, period: piece.period });
  }
  await prisma.$transaction(async (tx) => {
    for (const gap of found) {
      await tx.finFirmAnomaly.upsert({
        where: { mandateId_fingerprint: { mandateId, fingerprint: gap.fingerprint } },
        update: { label: gap.label, amount: gap.amount },
        create: { mandateId, ...gap },
      });
    }
    await event(tx, { spaceId, businessId: mandate.businessId, actorId: user.id, action: 'controls.run', objectId: mandateId, details: { found: found.length } });
  });
  return { trouvees: found.length, anomalies: await listAnomalies(prisma, user, spaceId, { mandateId }) };
}

export async function listAnomalies(prisma, user, spaceId, { mandateId, status } = {}) {
  const member = await firmMember(prisma, user, spaceId);
  const ids = (await visibleMandates(prisma, member)).map((mandate) => mandate.id);
  const wanted = mandateId ? ids.filter((id) => id === mandateId) : ids;
  return prisma.finFirmAnomaly.findMany({
    where: { mandateId: { in: wanted }, ...(status ? { status } : {}) },
    include: { mandate: { select: { business: { select: { name: true, tradeName: true } } } } },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  });
}

async function anomalyFor(prisma, member, id) {
  const anomaly = await prisma.finFirmAnomaly.findFirst({ where: { id, mandate: { spaceId: member.spaceId } } });
  if (!anomaly) throw new HttpError(404, 'Anomaly not found', { reason: 'anomalyNotFound' });
  const mandate = await mandateFor(prisma, member, anomaly.mandateId);
  return { anomaly, mandate };
}

export async function assignAnomaly(prisma, user, spaceId, id, { memberId }) {
  const member = await firmMember(prisma, user, spaceId);
  noAuditor(member);
  const { anomaly, mandate } = await anomalyFor(prisma, member, id);
  if (anomaly.status === 'closed') throw new HttpError(409, 'A closed anomaly is not assigned', { reason: 'invalidTransition' });
  // A collaborator takes it for themselves; giving it to someone else is the manager's.
  if (memberId !== member.id && member.role !== 'manager') throw new HttpError(403, 'Only the firm manager assigns to someone else', { reason: 'roleForbidden', role: member.role });
  if (!(await prisma.finPartnerSpaceMember.findFirst({ where: { id: memberId, spaceId } }))) throw new HttpError(422, 'Not a member of this firm', { reason: 'memberNotFound' });
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finFirmAnomaly.update({ where: { id }, data: { status: 'assigned', assignedMemberId: memberId } });
    await event(tx, { spaceId, businessId: mandate.businessId, actorId: user.id, action: 'anomaly.assigned', objectId: id, details: { memberId } });
    return updated;
  });
}

/** Closed by a person, with what was done — never automatically. */
export async function closeAnomaly(prisma, user, spaceId, id, { note }) {
  const member = await firmMember(prisma, user, spaceId);
  noAuditor(member);
  const { anomaly, mandate } = await anomalyFor(prisma, member, id);
  if (anomaly.status === 'closed') return anomaly;
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finFirmAnomaly.update({ where: { id }, data: { status: 'closed', closedNote: note, closedById: user.id, closedAt: now() } });
    await event(tx, { spaceId, businessId: mandate.businessId, actorId: user.id, action: 'anomaly.closed', objectId: id, details: { note } });
    return updated;
  });
}

// ---- ECR-0132: financial review ---------------------------------------------------------------

const valueOf = (answer) => (answer && typeof answer === 'object' && 'resultat' in answer ? answer.resultat : (answer ?? null));

/** What the review reads: cash facts and, with the accounting, the working capital need. */
async function reviewFigures(prisma, mandate) {
  const ctx = { business: mandate.business };
  const dashboard = await businessDashboard(prisma, ctx);
  const ledger = await ledgerOverview(prisma, ctx);
  return {
    devise: mandate.business.currency,
    encaissements: valueOf(dashboard.encaissements),
    decaissements: valueOf(dashboard.decaissements),
    tresorerie: valueOf(dashboard.tresorerie),
    creances: valueOf(dashboard.creances),
    dettes: valueOf(dashboard.dettes),
    echu: valueOf(dashboard.echu),
    bfr: valueOf(ledger.etats.bfr),
    resultatComptable: valueOf(ledger.etats.resultatNet),
    provisoire: Boolean(ledger.provisoire),
    luLe: now(),
  };
}

export async function reviewOf(prisma, user, spaceId, mandateId) {
  const member = await firmMember(prisma, user, spaceId);
  const mandate = await mandateFor(prisma, member, mandateId, 'finance');
  const [figures, reviews] = await Promise.all([reviewFigures(prisma, mandate), prisma.finFirmReview.findMany({ where: { mandateId }, orderBy: { createdAt: 'desc' } })]);
  return { entreprise: brief(mandate.business), chiffres: figures, revues: reviews };
}

export async function createReview(prisma, user, spaceId, mandateId, { period, note }) {
  const member = await firmMember(prisma, user, spaceId);
  noAuditor(member);
  const mandate = await mandateFor(prisma, member, mandateId, 'finance');
  const figures = await reviewFigures(prisma, mandate);
  return prisma.$transaction(async (tx) => {
    const review = await tx.finFirmReview.create({ data: { mandateId, period, figures, note, authorId: user.id } });
    await event(tx, { spaceId, businessId: mandate.businessId, actorId: user.id, action: 'review.prepared', objectId: review.id, details: { period } });
    return review;
  });
}

/** DRT-008: validated by the manager or a controller, and never by its author. */
export async function validateReview(prisma, user, spaceId, id) {
  const member = await firmMember(prisma, user, spaceId);
  noAuditor(member);
  requireLead(member);
  const review = await prisma.finFirmReview.findFirst({ where: { id, mandate: { spaceId } } });
  if (!review) throw new HttpError(404, 'Review not found', { reason: 'reviewNotFound' });
  const mandate = await mandateFor(prisma, member, review.mandateId, 'finance');
  if (review.status !== 'draft') throw new HttpError(409, 'Only a draft is validated', { reason: 'invalidTransition' });
  if (review.authorId === user.id) throw new HttpError(403, 'A review is validated by someone else than its author', { reason: 'fourEyes' });
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finFirmReview.update({ where: { id }, data: { status: 'validated', validatedById: user.id, validatedAt: now() } });
    await event(tx, { spaceId, businessId: mandate.businessId, actorId: user.id, action: 'review.validated', objectId: id });
    return updated;
  });
}

// ---- ECR-0133: financing file -----------------------------------------------------------------

/** The client's passports: the firm prepares a draft; only the client publishes it, with its consent. */
export async function clientPassports(prisma, user, spaceId, mandateId) {
  const member = await firmMember(prisma, user, spaceId);
  const mandate = await mandateFor(prisma, member, mandateId, 'financing');
  return prisma.finBusinessPassport.findMany({ where: { businessId: mandate.businessId }, orderBy: { number: 'desc' }, select: { id: true, number: true, status: true, periodFrom: true, periodTo: true, items: true, provisional: true, preparedById: true, createdAt: true } });
}

export async function preparePassportFor(prisma, user, spaceId, mandateId, body) {
  const member = await firmMember(prisma, user, spaceId);
  noAuditor(member);
  const mandate = await mandateFor(prisma, member, mandateId, 'financing');
  const passport = await preparePassport(prisma, { business: mandate.business, member: { userId: user.id } }, body);
  await prisma.finFirmEvent.create({ data: { spaceId, businessId: mandate.businessId, actorId: user.id, action: 'passport.prepared', objectId: passport.id, details: { number: passport.number } } });
  return passport;
}

// ---- journal (PRT-030) ------------------------------------------------------------------------

export async function firmJournal(prisma, user, spaceId, { mandateId } = {}) {
  const member = await firmMember(prisma, user, spaceId);
  const mandates = await prisma.finFirmMandate.findMany({ where: { spaceId }, select: { id: true, businessId: true, assignedMemberId: true } });
  // A collaborator reads the lines of their own clients only.
  const businesses = mandates.filter((mandate) => leads(member) || onTeam(mandate, member.id)).filter((mandate) => !mandateId || mandate.id === mandateId).map((mandate) => mandate.businessId);
  return prisma.finFirmEvent.findMany({ where: { spaceId, businessId: { in: businesses } }, orderBy: { createdAt: 'desc' }, take: 200 });
}

// complement 3, 03 « Accueil »: deadlines at 7 and 30 days, missing pieces, visas waiting, team load.
async function firmHome(prisma, spaceId, mandates, pieces, at) {
  const ids = mandates.map((m) => m.id);
  const nameOf = new Map(mandates.map((m) => [m.id, m.business.name]));
  const monthStart = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1));
  const [missions, files, load, monthTime] = await Promise.all([
    prisma.finFirmMission.findMany({ where: { mandateId: { in: ids }, status: { not: 'closed' } } }),
    pendingVisas(prisma, mandates),
    teamLoad(prisma, spaceId, at),
    // test.txt D2 « cabinet : temps passé »: the validated hours of the month, client by client.
    prisma.finFirmTimeEntry.findMany({ where: { status: 'validated', day: { gte: monthStart }, mission: { mandateId: { in: ids } } }, select: { hours: true, mission: { select: { mandateId: true } } } }),
  ]);
  const spent = new Map();
  for (const e of monthTime) spent.set(e.mission.mandateId, (spent.get(e.mission.mandateId) ?? 0) + e.hours);
  const in7 = new Date(at.getTime() + 7 * 86400000);
  const in30 = new Date(at.getTime() + 30 * 86400000);
  const deadlines = [];
  for (const piece of pieces) if (piece.status === 'requested' && piece.dueAt && piece.dueAt <= in30) deadlines.push({ kind: 'piece', client: nameOf.get(piece.mandateId), label: piece.label, date: piece.dueAt.toISOString().slice(0, 10) });
  for (const mission of missions) {
    for (const task of mission.tasks ?? []) if (!task.done && task.dueAt && new Date(task.dueAt) <= in30) deadlines.push({ kind: 'task', client: nameOf.get(mission.mandateId), label: `${mission.title} — ${task.title}`, date: task.dueAt });
    if (mission.endsAt && mission.endsAt <= in30) deadlines.push({ kind: 'mission', client: nameOf.get(mission.mandateId), label: mission.title, date: mission.endsAt.toISOString().slice(0, 10) });
  }
  deadlines.sort((a, b) => a.date.localeCompare(b.date));
  const today = at.toISOString().slice(0, 10);
  const businessName = new Map(mandates.map((m) => [m.businessId, m.business.name]));
  return {
    echeances7: deadlines.filter((d) => d.date <= in7.toISOString().slice(0, 10)),
    echeances30: deadlines,
    enRetard: deadlines.filter((d) => d.date < today).length,
    piecesManquantes: pieces.filter((p) => p.status === 'requested').length,
    visasEnAttente: files.map((f) => ({ client: businessName.get(f.businessId), annee: f.year, statut: f.status })),
    charge: load,
    tempsParClient: [...spent.entries()].map(([mandateId, heures]) => ({ client: nameOf.get(mandateId), heures: Math.round(heures * 100) / 100 })).sort((a, b) => b.heures - a.heures),
  };
}

/**
 * R60-22 (MES-0209, MES-0210): the client's own-contribution share and amount left to finance, computed by the firm
 * from the client's cash plan under a mandate that covers « financement ». Nothing is stored; the firm types the contribution,
 * the subsidy and the margin, and a missing figure stays « non calculé ».
 */
export async function clientFinancingNeed(prisma, user, spaceId, mandateId, query) {
  const member = await firmMember(prisma, user, spaceId);
  const mandate = await mandateFor(prisma, member, mandateId, 'financing');
  const need = await financingNeed(prisma, { business: mandate.business, member: { userId: user.id } }, query);
  return { devise: need.devise, incomplet: need.incomplet, totalAMobiliser: need.totalAMobiliser, mesures: need.mesures };
}


/**
 * IND-0822, IND-0844 (2026-12-24): the progress of the client's action plan, read by the firm under a mandate that covers
 * « finance »: the share of the steps done, a cancelled step not counted. Read only; nothing about the steps themselves leaves.
 */
export async function clientPilotProgress(prisma, user, spaceId, mandateId) {
  const member = await firmMember(prisma, user, spaceId);
  const mandate = await mandateFor(prisma, member, mandateId, 'finance');
  const actions = await prisma.finBusinessAction.findMany({ where: { businessId: mandate.businessId }, select: { status: true } });
  return { client: mandate.business.name, progressionPilotage: pilotProgress(actions) };
}
