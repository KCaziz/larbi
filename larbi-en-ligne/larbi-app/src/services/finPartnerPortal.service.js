import { HttpError } from '../utils/httpError.js';
import { createHash } from 'node:crypto';
import { formulaVersions } from '../constants/finBusiness.js';
import { computed } from './finance/contract.js';
import { assertCohortPlace, cohortPlaces } from './finInstitutionSeats.service.js';
import { journal } from './finOrganization.service.js';
import { businessCashPlan, businessDashboard } from './finBusiness.service.js';
import { coverageByMonth } from './finBusinessDebt.service.js';
import { agrementState, assertOfferAuthorized, campaignView } from './finLotG.service.js';
import { FUNDING_FAMILY, fundingPlan } from './finDiasporaView.service.js';

/**
 * P13-05, lot I (2026-11-25) — the partners' and institutions' own space
 * (ECR-0287 to 0294, PRT-006/007/019/020, DRT-010 to 012, DRT-024) and the
 * crowdfunding regulatory report (ECR-0307).
 *
 * A space is created by the administration, which names its members. Nothing
 * is visible from it without a consent given elsewhere: a financer reads only
 * the requests sent to its offers and what each one chose to share; an
 * institution reads aggregates of the learners who accepted its invitation,
 * and none below its anonymity threshold; a platform reads only the validated
 * reports of the campaigns linked to it.
 */

// R23: 'accounting' — an accounting firm (services/finAccountingFirm.service.js).
// F2: 'audit' — the statutory auditors' space (services/finAudit.service.js).
export const SPACE_KINDS = ['financer', 'institution', 'cip', 'accounting', 'audit'];
export const MEMBER_ROLES = ['manager', 'controller', 'member', 'expert', 'auditor'];
// QUESTIONS_AU_CLIENT point 2 (2026-12-23): a « trainer » belongs to an institution only. He runs his own sessions, marks the
// attendance and reads his cohorts' anonymised results; everything else of the institution is closed to him.
export const TRAINER_ROLE = 'trainer';
const FINANCER_STATUSES = ['received', 'in_review', 'answered', 'closed'];
const DAY = 86400000;

// ---- administration -----------------------------------------------------------------------

export const adminListSpaces = (prisma) =>
  prisma.finPartnerSpace.findMany({ orderBy: { createdAt: 'desc' }, include: { members: { include: { user: { select: { email: true, name: true } } } }, _count: { select: { offers: true, programs: true, campaigns: true } } } });

export const adminCreateSpace = (prisma, body) => prisma.finPartnerSpace.create({ data: body });

export async function adminUpdateSpace(prisma, id, body) {
  if (!(await prisma.finPartnerSpace.findUnique({ where: { id } }))) throw new HttpError(404, 'Space not found', { reason: 'spaceNotFound' });
  return prisma.finPartnerSpace.update({ where: { id }, data: body });
}

export async function adminAddMember(prisma, id, { email, role }) {
  const space = await prisma.finPartnerSpace.findUnique({ where: { id } });
  if (!space) throw new HttpError(404, 'Space not found', { reason: 'spaceNotFound' });
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) throw new HttpError(404, 'No account with this e-mail', { reason: 'accountNotFound' });
  // R23: a role only means something in an accounting firm (manager,
  // controller, member); adding the same person again changes it.
  const chosen = ['accounting', 'audit'].includes(space.kind) && MEMBER_ROLES.includes(role) ? role : space.kind === 'institution' && role === TRAINER_ROLE ? TRAINER_ROLE : 'member';
  const member = await prisma.finPartnerSpaceMember.upsert({ where: { spaceId_userId: { spaceId: id, userId: user.id } }, update: role ? { role: chosen } : {}, create: { spaceId: id, userId: user.id, role: chosen } });
  // F2: a statutory auditor works from the « cabinet » space, beside the accounting firms. 2026-12-26: a member of an
  // accounting firm added here too — as when its manager adds him (finAccountingFirm.service.js, addFirmMember): the
  // firm space was missing from his spaces, the firm reached only by its address.
  if (['accounting', 'audit'].includes(space.kind)) {
    const spaces = Array.isArray(user.spaces) ? user.spaces : [];
    if (!spaces.includes('cabinet')) await prisma.user.update({ where: { id: user.id }, data: { spaces: [...(spaces.length > 0 ? spaces : ['particulier']), 'cabinet'] } });
  }
  return member;
}

export async function adminRemoveMember(prisma, id, memberId) {
  const member = await prisma.finPartnerSpaceMember.findFirst({ where: { id: memberId, spaceId: id } });
  if (!member) throw new HttpError(404, 'Member not found', { reason: 'memberNotFound' });
  await prisma.finPartnerSpaceMember.delete({ where: { id: memberId } });
  return { id: memberId };
}

// ---- access ----------------------------------------------------------------------------------

export async function mySpaces(prisma, user) {
  const rows = await prisma.finPartnerSpaceMember.findMany({ where: { userId: user.id, space: { active: true } }, include: { space: true } });
  return rows.map((r) => ({ id: r.space.id, name: r.space.name, kind: r.space.kind, role: r.role }));
}

/** `trainer: true`: the few actions a trainer may do (his sessions and their attendance). Anywhere else he is refused. */
export async function spaceOf(prisma, user, spaceId, kind, { trainer = false } = {}) {
  const member = await prisma.finPartnerSpaceMember.findFirst({ where: { spaceId, userId: user.id, space: { active: true } }, include: { space: true } });
  // 404, not 403: a space one is not a member of does not exist for them.
  if (!member || (kind && member.space.kind !== kind)) throw new HttpError(404, 'Space not found', { reason: 'spaceNotFound' });
  if (member.role === TRAINER_ROLE && !trainer) throw new HttpError(403, 'A trainer has no access to this part of the institution', { reason: 'trainerNotAllowed' });
  // complement 3: a firm that requires two-factor sign-in stays closed to a member who has not turned it on.
  if (member.space.requireMfa && !user.mfaEnabledAt) throw new HttpError(403, 'This firm requires two-factor sign-in', { reason: 'mfaRequiredByFirm' });
  return member.space;
}

// ---- financer: consented files (ECR-0287) and requests for documents (ECR-0288) ---------------

const responseDays = (messages) => {
  const asked = messages.filter((m) => m.side === 'partner' && m.kind === 'piece');
  const times = asked.map((m) => messages.find((r) => r.replyToId === m.id)).map((r, i) => (r ? (new Date(r.createdAt) - new Date(asked[i].createdAt)) / DAY : null)).filter((d) => d !== null);
  return times.length ? times.reduce((a, b) => a + b, 0) / times.length : null;
};

export async function financerFiles(prisma, user, spaceId, { status } = {}) {
  await spaceOf(prisma, user, spaceId, 'financer');
  const requests = await prisma.finPartnerRequest.findMany({
    where: { offer: { spaceId }, status: status ? status : { not: 'withdrawn' } },
    orderBy: { createdAt: 'desc' },
    include: { offer: { select: { title: true, partnerType: true, authorization: true, verifiedAt: true } }, business: { select: { name: true, tradeName: true, wilaya: true, publicKey: true } }, messages: true },
  });
  const all = requests.flatMap((r) => r.messages);
  const avg = responseDays(all);
  return {
    dossiers: requests.map(({ messages, ...r }) => ({ ...r, agrement: agrementState(r.offer), demandesOuvertes: messages.filter((m) => m.kind === 'piece' && !m.closedAt && !messages.some((x) => x.replyToId === m.id)).length, echeance: messages.filter((m) => m.dueAt && !m.closedAt).map((m) => m.dueAt).sort()[0] ?? null })),
    delaiReponse: computed('E053', avg === null ? null : Math.round(avg * 10) / 10, { inputs: { demandes: all.filter((m) => m.kind === 'piece').length } }),
    // R57-3 (ECR-0285): « taux de dossiers complets, SLA de suivi ». A file is complete when it has no request for a document
    // still open; a request is late when its date has passed. With no file there is no rate (never 0 %).
    synthese: pipeline(requests),
  };
}

const RANKINGS = ['prioritaire', 'a_etudier', 'en_attente', 'ecarte'];
const SCENARIO_STALE_DAYS = 90;

/** The pipeline of the consented files: how many, how many complete, how many with a document request past its date. */
export function pipeline(requests, now = new Date()) {
  const open = (messages) => messages.filter((m) => m.kind === 'piece' && !m.closedAt && !messages.some((x) => x.replyToId === m.id));
  const complete = requests.filter((r) => open(r.messages).length === 0).length;
  const late = requests.reduce((n, r) => n + open(r.messages).filter((m) => m.dueAt && new Date(m.dueAt) < now).length, 0);
  return {
    dossiers: requests.length,
    complets: complete,
    tauxComplets: requests.length ? Math.round((complete / requests.length) * 10000) / 10000 : null,
    demandesEnRetard: late,
    parClassement: Object.fromEntries(RANKINGS.map((k) => [k, requests.filter((r) => r.ranking === k).length])),
    nonClasses: requests.filter((r) => !r.ranking).length,
  };
}

/** ECR-0137: the scenarios the organisation gives — the funding plan of each project it shares — side by side. */
async function scenariosOf(prisma, businessId, now = new Date()) {
  const projects = await prisma.finBusinessProject.findMany({ where: { businessId, status: { not: 'archived' } }, include: { fundings: true }, orderBy: { name: 'asc' } });
  return projects
    .filter((p) => p.fundings.length > 0)
    .map((p) => {
      const plan = fundingPlan({ project: p, fundings: p.fundings, now });
      const debts = p.fundings.filter((f) => (FUNDING_FAMILY[f.kind] ?? 'other') === 'debt');
      const latest = p.fundings.reduce((d, f) => (new Date(f.updatedAt) > d ? new Date(f.updatedAt) : d), new Date(p.updatedAt));
      return {
        projet: p.name,
        devise: p.currency,
        besoin: plan.besoin,
        securise: plan.securise,
        manque: plan.manque?.resultat ?? null,
        manqueSiTout: plan.manqueSiTout,
        apport: plan.mix?.own?.montant ?? null,
        dette: plan.mix?.debt?.montant ?? null,
        aides: plan.mix?.grant?.montant ?? null,
        dureeMois: debts.length ? Math.max(...debts.map((f) => f.durationMonths ?? 0)) || null : null,
        mensualite: plan.mensualitesDette ?? null,
        flux: (plan.calendrier ?? []).length,
        misAJour: latest.toISOString().slice(0, 10),
        obsolete: (now - latest) / DAY > SCENARIO_STALE_DAYS,
      };
    });
}

async function fileOf(prisma, spaceId, requestId) {
  const request = await prisma.finPartnerRequest.findFirst({ where: { id: requestId, offer: { spaceId }, status: { not: 'withdrawn' } }, include: { offer: { select: { title: true, partnerName: true, partnerType: true, authorization: true, verifiedAt: true } }, business: true, messages: { orderBy: { createdAt: 'asc' } } } });
  if (!request) throw new HttpError(404, 'File not found', { reason: 'requestNotFound' });
  // SRV-0161: a regulated partner whose agrément is missing or stale neither reads nor answers a file.
  assertOfferAuthorized(request.offer);
  return request;
}

/** One file, with ONLY what the organisation chose to share, read now (DRT-011). */
export async function financerFile(prisma, user, spaceId, requestId) {
  await spaceOf(prisma, user, spaceId, 'financer');
  const request = await fileOf(prisma, spaceId, requestId);
  const b = request.business;
  const ctx = { business: b };
  const shared = {};
  const items = request.sharedItems ?? [];
  if (items.includes('profile')) shared.profile = { name: b.name, tradeName: b.tradeName, legalForm: b.legalForm, sector: b.sector, wilaya: b.wilaya, publicKey: b.publicKey, currency: b.currency };
  if (items.includes('dashboard') || items.includes('receivables')) shared.dashboard = await businessDashboard(prisma, ctx);
  if (items.includes('cashPlan')) shared.cashPlan = await businessCashPlan(prisma, ctx);
  // Point 3 of the client: the loans and their instalments, and — with them — the coverage of each month by the cash plan.
  if (items.includes('loans')) {
    const loans = await prisma.finBusinessLoan.findMany({ where: { businessId: b.id, status: 'active' }, orderBy: { endAt: 'asc' } });
    shared.loans = loans.map((l) => ({ kind: l.kind, lender: l.lender, label: l.label, outstanding: l.outstanding, installment: l.installment, frequency: l.frequency, endAt: l.endAt }));
    shared.couverture = coverageByMonth({ plan: shared.cashPlan ?? null, loans });
  }
  if (items.includes('documents')) {
    shared.documents = await prisma.finBusinessDocument.findMany({ where: { businessId: b.id, deletedAt: null, archivedAt: null, state: 'issued' }, select: { docType: true, kind: true, number: true, issuedAt: true, dueAt: true, amountExcl: true, taxAmount: true, currency: true }, orderBy: { issuedAt: 'desc' }, take: 100 });
  }
  if (items.includes('projects')) shared.projects = await prisma.finBusinessProject.findMany({ where: { businessId: b.id }, select: { name: true, nature: true, budget: true, currency: true, status: true } });
  // ECR-0137: the scenarios come with the projects the organisation chose to share, nothing more.
  if (items.includes('projects')) shared.scenarios = await scenariosOf(prisma, b.id);
  const annotations = await prisma.finPartnerAnnotation.findMany({ where: { requestId, authorId: user.id }, orderBy: { createdAt: 'desc' } });
  const { business, ...rest } = request;
  return { ...rest, organisation: { name: b.tradeName || b.name, wilaya: b.wilaya }, partage: shared, annotations: annotations.map((a) => ({ id: a.id, cible: a.target, texte: a.body, le: a.createdAt })) };
}

export async function financerSetStatus(prisma, user, spaceId, requestId, { status, note }) {
  await spaceOf(prisma, user, spaceId, 'financer');
  if (!FINANCER_STATUSES.includes(status)) throw new HttpError(422, 'Unknown status', { reason: 'invalidTransition' });
  const request = await fileOf(prisma, spaceId, requestId);
  if (request.status === 'closed') throw new HttpError(409, 'This request is closed', { reason: 'requestClosed' });
  const history = [...request.history, { at: new Date().toISOString(), status, by: 'partenaire', note: note ?? null }];
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finPartnerRequest.update({ where: { id: requestId }, data: { status, history } });
    await journal(tx, { businessId: request.businessId, actorId: user.id, action: 'partner.status', objectType: 'partnerRequest', objectId: requestId, details: { status } });
    return updated;
  });
}

/** ECR-0134 « Classer »: the financer ranks the file in its own portfolio; the organisation does not see it. */
export async function financerRank(prisma, user, spaceId, requestId, { ranking }) {
  await spaceOf(prisma, user, spaceId, 'financer');
  if (ranking !== null && !RANKINGS.includes(ranking)) throw new HttpError(422, 'Unknown ranking', { reason: 'invalidRanking' });
  await fileOf(prisma, spaceId, requestId);
  await prisma.finPartnerRequest.update({ where: { id: requestId }, data: { ranking } });
  return { ranking };
}

/** ECR-0135 « Annoter »: a private note on a figure or a proof of the consented file. */
export async function financerAnnotate(prisma, user, spaceId, requestId, { target, body }) {
  await spaceOf(prisma, user, spaceId, 'financer');
  const request = await fileOf(prisma, spaceId, requestId);
  if (request.status === 'closed') throw new HttpError(409, 'This request is closed', { reason: 'requestClosed' });
  const note = await prisma.finPartnerAnnotation.create({ data: { requestId, target, body, authorId: user.id } });
  return { id: note.id };
}

export async function financerMessage(prisma, user, spaceId, requestId, body) {
  await spaceOf(prisma, user, spaceId, 'financer');
  const request = await fileOf(prisma, spaceId, requestId);
  if (request.status === 'closed') throw new HttpError(409, 'This request is closed', { reason: 'requestClosed' });
  return prisma.$transaction(async (tx) => {
    const message = await tx.finPartnerMessage.create({ data: { requestId, side: 'partner', kind: body.kind, body: body.body, dueAt: body.dueAt ? new Date(body.dueAt) : null, authorId: user.id } });
    await journal(tx, { businessId: request.businessId, actorId: user.id, action: body.kind === 'piece' ? 'partner.pieceRequested' : 'partner.commented', objectType: 'partnerRequest', objectId: requestId, details: {} });
    return message;
  });
}

export async function financerCloseMessage(prisma, user, spaceId, requestId, messageId) {
  await spaceOf(prisma, user, spaceId, 'financer');
  await fileOf(prisma, spaceId, requestId);
  const message = await prisma.finPartnerMessage.findFirst({ where: { id: messageId, requestId, side: 'partner' } });
  if (!message) throw new HttpError(404, 'Message not found', { reason: 'messageNotFound' });
  return prisma.finPartnerMessage.update({ where: { id: messageId }, data: { closedAt: new Date() } });
}

// Organisation side: the messages of its request, and its answers.
async function ownRequest(prisma, ctx, requestId) {
  const request = await prisma.finPartnerRequest.findFirst({ where: { id: requestId, businessId: ctx.business.id } });
  if (!request) throw new HttpError(404, 'Request not found', { reason: 'requestNotFound' });
  return request;
}

export async function requestMessages(prisma, ctx, requestId) {
  await ownRequest(prisma, ctx, requestId);
  return prisma.finPartnerMessage.findMany({ where: { requestId }, orderBy: { createdAt: 'asc' } });
}

export async function answerMessage(prisma, ctx, requestId, { body, replyToId, vaultDocId }) {
  const request = await ownRequest(prisma, ctx, requestId);
  if (['closed', 'withdrawn'].includes(request.status)) throw new HttpError(409, 'This request is closed', { reason: 'requestClosed' });
  if (replyToId && !(await prisma.finPartnerMessage.findFirst({ where: { id: replyToId, requestId, side: 'partner' } }))) throw new HttpError(404, 'Message not found', { reason: 'messageNotFound' });
  // ECR-0136 « pièce ajoutée visible uniquement après consentement »: joining a document is the consent. Only an active,
  // non-confidential document of this organisation's vault, with a file, can be joined.
  if (vaultDocId) {
    const doc = await prisma.finBusinessVaultDoc.findFirst({ where: { id: vaultDocId, businessId: ctx.business.id, status: 'actif', confidential: false } });
    if (!doc) throw new HttpError(404, 'Document not found', { reason: 'vaultDocNotFound' });
    if (!(await prisma.media.findUnique({ where: { vaultDocId }, select: { id: true } }))) throw new HttpError(422, 'This document has no file', { reason: 'vaultDocNoFile' });
  }
  return prisma.$transaction(async (tx) => {
    const message = await tx.finPartnerMessage.create({ data: { requestId, side: 'organisation', kind: 'answer', body, replyToId: replyToId ?? null, authorId: ctx.member.userId, vaultDocId: vaultDocId ?? null } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: vaultDocId ? 'partner.answeredWithDocument' : 'partner.answered', objectType: 'partnerRequest', objectId: requestId, details: vaultDocId ? { vaultDocId } : {} });
    return message;
  });
}

/** ECR-0136: the document joined to an answer, for the financer — while the organisation keeps it active and shareable. */
export async function financerMessageFile(prisma, user, spaceId, requestId, messageId) {
  await spaceOf(prisma, user, spaceId, 'financer');
  const request = await fileOf(prisma, spaceId, requestId);
  const message = await prisma.finPartnerMessage.findFirst({ where: { id: messageId, requestId, side: 'organisation', vaultDocId: { not: null } } });
  if (!message) throw new HttpError(404, 'Not found');
  const doc = await prisma.finBusinessVaultDoc.findFirst({ where: { id: message.vaultDocId, businessId: request.businessId, status: 'actif', confidential: false } });
  if (!doc) throw new HttpError(404, 'This document is no longer shared', { reason: 'documentWithdrawn' });
  const media = await prisma.media.findUnique({ where: { vaultDocId: doc.id }, select: { storageKey: true, mimeType: true, originalName: true, kind: true } });
  if (!media) throw new HttpError(404, 'No file');
  await prisma.$transaction((tx) => journal(tx, { businessId: request.businessId, actorId: user.id, action: 'partner.documentRead', objectType: 'vaultDoc', objectId: doc.id, details: { requestId } }));
  return media;
}

const DASHBOARD_KEYS = ['tresorerie', 'encaissements', 'creances', 'dettes', 'echu'];
const monthBounds = (month) => {
  const [y, m] = month.split('-').map(Number);
  return { from: new Date(Date.UTC(y, m - 1, 1)), to: new Date(Date.UTC(y, m, 0, 23, 59, 59, 999)) };
};

/**
 * ECR-0135 « Comparer périodes »: the shared dashboard figures of two months side by side, read now from the organisation's
 * records. Only when the organisation shared its dashboard; a figure missing in either month gives no gap (never 0).
 * FINCLUDIA gives no score and no verdict.
 */
export async function financerCompare(prisma, user, spaceId, requestId, { a, b }) {
  await spaceOf(prisma, user, spaceId, 'financer');
  const request = await fileOf(prisma, spaceId, requestId);
  const items = request.sharedItems ?? [];
  if (!items.includes('dashboard') && !items.includes('receivables')) throw new HttpError(403, 'The dashboard is not shared', { reason: 'notShared' });
  const ctx = { business: request.business };
  const [da, db] = await Promise.all([businessDashboard(prisma, ctx, monthBounds(a)), businessDashboard(prisma, ctx, monthBounds(b))]);
  const value = (d, k) => (d[k] && typeof d[k] === 'object' && 'resultat' in d[k] ? d[k].resultat : null);
  const lignes = DASHBOARD_KEYS.map((k) => {
    const va = value(da, k);
    const vb = value(db, k);
    return { cle: k, a: va, b: vb, ecart: typeof va === 'number' && typeof vb === 'number' ? vb - va : null };
  });
  // ECR-0135 (24/12): the reading is versioned — the version of each formula used, the date of the reading and the
  // fingerprint of the figures. Two readings with the same fingerprint show the same figures; a later correction of the
  // organisation's records gives another fingerprint, so the financer sees that the figures moved since.
  const luLe = new Date().toISOString();
  const versions = formulaVersions();
  const empreinte = createHash('sha256').update(JSON.stringify({ periodes: { a, b }, lignes, devise: request.business.currency, versions })).digest('hex');
  return { periodes: { a, b }, lignes, devise: request.business.currency, luLe, versionFormules: versions, empreinte };
}

/** ECR-0137: the comparison of the scenarios as a CSV file (amounts in the currency's units). */
export async function financerScenariosCsv(prisma, user, spaceId, requestId) {
  await spaceOf(prisma, user, spaceId, 'financer');
  const request = await fileOf(prisma, spaceId, requestId);
  if (!(request.sharedItems ?? []).includes('projects')) throw new HttpError(403, 'The projects are not shared', { reason: 'notShared' });
  const rows = await scenariosOf(prisma, request.businessId);
  const money = (v) => (v === null || v === undefined ? '' : (v / 100).toFixed(2));
  const cell = (v) => (/[;"\n\r]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const head = ['projet', 'devise', 'besoin', 'securise', 'manque', 'apport', 'dette', 'aides', 'duree_mois', 'mensualite', 'entrees_datees', 'mis_a_jour', 'a_actualiser'];
  const lines = rows.map((r) => [r.projet, r.devise, money(r.besoin), money(r.securise), money(r.manque), money(r.apport), money(r.dette), money(r.aides), r.dureeMois ?? '', money(r.mensualite), r.flux, r.misAJour, r.obsolete ? 'oui' : 'non'].map(cell).join(';'));
  return `\ufeff${[head.join(';'), ...lines].join('\r\n')}\r\n`;
}

// ---- institution: programmes, cohorts, assignments, aggregates (ECR-0289 to 0294) ---------------

/** Aggregates of a cohort: counts always; anything about the learners' activity only above the threshold. */
async function cohortStats(prisma, cohort, threshold) {
  const members = cohort.members.filter((m) => m.status !== 'removed');
  const active = members.filter((m) => m.status === 'active' && m.userId);
  const invited = members.length;
  const formationIds = cohort.formations.map((f) => f.formationId);
  const base = { invites: invited, actifs: active.length, activation: computed('E048', invited ? active.length / invited : null, { inputs: { invites: invited, actifs: active.length } }) };
  if (active.length < threshold || formationIds.length === 0) {
    return { ...base, masque: active.length < threshold, seuil: threshold, completion: computed('E049', null, { inputs: { actifs: active.length } }), impact: computed('E052', null, { inputs: { actifs: active.length } }) };
  }
  const enrollments = await prisma.enrollment.findMany({
    where: { userId: { in: active.map((m) => m.userId) }, formationId: { in: formationIds } },
    include: { certification: { select: { revokedAt: true } }, quizAttempts: { where: { submittedAt: { not: null }, score: { not: null } }, orderBy: { submittedAt: 'asc' }, select: { score: true } } },
  });
  const started = enrollments.length;
  const completed = enrollments.filter((e) => e.completedAt).length;
  const attestations = enrollments.filter((e) => e.certification && !e.certification.revokedAt).length;
  const pairs = enrollments.filter((e) => e.quizAttempts.length >= 2).map((e) => e.quizAttempts[e.quizAttempts.length - 1].score - e.quizAttempts[0].score);
  return {
    ...base,
    masque: false,
    seuil: threshold,
    demarres: started,
    termines: completed,
    attestations,
    completion: computed('E049', started ? completed / started : null, { inputs: { demarres: started, termines: completed } }),
    impact: computed('E052', pairs.length >= threshold ? pairs.reduce((a, b) => a + b, 0) / pairs.length : null, { inputs: { mesures: pairs.length, seuil: threshold } }),
  };
}

export async function institutionView(prisma, user, spaceId) {
  const space = await spaceOf(prisma, user, spaceId, 'institution');
  const programs = await prisma.finPartnerProgram.findMany({
    where: { spaceId },
    orderBy: { startsAt: 'desc' },
    include: { cohorts: { orderBy: { createdAt: 'asc' }, include: { members: { orderBy: { invitedAt: 'asc' } }, formations: { include: { formation: { select: { id: true, title: true, slug: true } } } } } } },
  });
  const used = new Set(programs.flatMap((p) => p.cohorts.flatMap((c) => c.members.filter((m) => m.status === 'active' && m.userId).map((m) => m.userId)))).size;
  const out = [];
  for (const p of programs) {
    const milestones = p.milestones ?? [];
    const done = milestones.filter((m) => m.done).length;
    const cohorts = [];
    for (const c of p.cohorts) {
      cohorts.push({
        id: c.id,
        name: c.name,
        formations: c.formations.map((f) => ({ id: f.formation.id, title: f.formation.title, dueAt: f.dueAt })),
        // The individual list is the institution's own invitations (e-mail and status), never the learner's activity.
        membres: c.members.filter((m) => m.status !== 'removed').map((m) => ({ id: m.id, email: m.email, status: m.status })),
        stats: await cohortStats(prisma, c, space.anonymityThreshold),
      });
    }
    out.push({ ...p, cohorts, avancement: computed('E051', milestones.length ? done / milestones.length : null, { inputs: { jalons: milestones.length, valides: done } }) });
  }
  return {
    espace: { id: space.id, name: space.name, licences: space.licences, seuil: space.anonymityThreshold },
    licences: { disponibles: space.licences, activees: used, utilisation: computed('E050', space.licences ? used / space.licences : null, { inputs: { disponibles: space.licences, activees: used } }) },
    programmes: out,
    // The trainers of the institution: the manager names one on each session.
    formateurs: (await prisma.finPartnerSpaceMember.findMany({ where: { spaceId, role: TRAINER_ROLE }, include: { user: { select: { email: true, name: true } } }, orderBy: { createdAt: 'asc' } })).map((m) => ({ userId: m.userId, email: m.user.email, name: m.user.name })),
    // The platform's courses, and the institution's own (lot I bis).
    formations: await prisma.formation.findMany({ where: { status: 'published', OR: [{ ownerSpaceId: null }, { ownerSpaceId: spaceId }] }, select: { id: true, title: true, ownerSpaceId: true }, orderBy: { title: 'asc' } }),
  };
}

async function programOf(prisma, user, spaceId, programId) {
  await spaceOf(prisma, user, spaceId, 'institution');
  const program = await prisma.finPartnerProgram.findFirst({ where: { id: programId, spaceId } });
  if (!program) throw new HttpError(404, 'Programme not found', { reason: 'programNotFound' });
  return program;
}

async function cohortOf(prisma, user, spaceId, cohortId) {
  await spaceOf(prisma, user, spaceId, 'institution');
  const cohort = await prisma.finPartnerCohort.findFirst({ where: { id: cohortId, program: { spaceId } } });
  if (!cohort) throw new HttpError(404, 'Cohort not found', { reason: 'cohortNotFound' });
  return cohort;
}

export async function createProgram(prisma, user, spaceId, body) {
  await spaceOf(prisma, user, spaceId, 'institution');
  return prisma.finPartnerProgram.create({
    data: { spaceId, name: body.name, audience: body.audience ?? null, objective: body.objective ?? null, startsAt: new Date(body.startsAt), endsAt: body.endsAt ? new Date(body.endsAt) : null, budget: body.budget ?? null, currency: body.budget ? (body.currency ?? 'DZD') : null, milestones: (body.milestones ?? []).map((label) => ({ label, done: false })) },
  });
}

export async function updateProgram(prisma, user, spaceId, programId, body) {
  const program = await programOf(prisma, user, spaceId, programId);
  const data = {};
  if (body.addMilestone) data.milestones = [...(program.milestones ?? []), { label: body.addMilestone, done: false }];
  if (body.milestone) data.milestones = (data.milestones ?? program.milestones ?? []).map((m, i) => (i === body.milestone.index ? { ...m, done: body.milestone.done } : m));
  return prisma.finPartnerProgram.update({ where: { id: programId }, data });
}

export async function createCohort(prisma, user, spaceId, programId, { name }) {
  await programOf(prisma, user, spaceId, programId);
  return prisma.finPartnerCohort.create({ data: { programId, name } });
}

export async function assignFormation(prisma, user, spaceId, cohortId, { formationId, dueAt }) {
  await cohortOf(prisma, user, spaceId, cohortId);
  const formation = await prisma.formation.findFirst({ where: { id: formationId, status: 'published', OR: [{ ownerSpaceId: null }, { ownerSpaceId: spaceId }] } });
  if (!formation) throw new HttpError(404, 'Course not found', { reason: 'formationNotFound' });
  return prisma.finPartnerCohortFormation.upsert({ where: { cohortId_formationId: { cohortId, formationId } }, update: { dueAt: dueAt ? new Date(dueAt) : null }, create: { cohortId, formationId, dueAt: dueAt ? new Date(dueAt) : null } });
}

export async function unassignFormation(prisma, user, spaceId, cohortId, formationId) {
  await cohortOf(prisma, user, spaceId, cohortId);
  await prisma.finPartnerCohortFormation.deleteMany({ where: { cohortId, formationId } });
  return { formationId };
}

/** Invites learners by e-mail: they are active only once they accept, in their own account. */
export async function inviteLearners(prisma, user, spaceId, cohortId, { emails }) {
  await cohortOf(prisma, user, spaceId, cohortId);
  const list = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  let created = 0;
  for (const email of list) {
    const existing = await prisma.finPartnerCohortMember.findFirst({ where: { cohortId, email } });
    if (existing && existing.status !== 'removed' && existing.status !== 'declined') continue;
    if (existing) await prisma.finPartnerCohortMember.update({ where: { id: existing.id }, data: { status: 'invited', userId: null, consentAt: null, invitedAt: new Date() } });
    else await prisma.finPartnerCohortMember.create({ data: { cohortId, email } });
    created += 1;
  }
  return { invites: created };
}

export async function removeLearner(prisma, user, spaceId, cohortId, memberId) {
  await cohortOf(prisma, user, spaceId, cohortId);
  const member = await prisma.finPartnerCohortMember.findFirst({ where: { id: memberId, cohortId } });
  if (!member) throw new HttpError(404, 'Learner not found', { reason: 'memberNotFound' });
  return prisma.finPartnerCohortMember.update({ where: { id: memberId }, data: { status: 'removed', userId: null } });
}

/** CSV of the aggregates of a space (ECR-0292, 0293): no individual line. */
export async function institutionExport(prisma, user, spaceId) {
  const view = await institutionView(prisma, user, spaceId);
  const ratio = (c) => (c?.resultat === null || c?.resultat === undefined ? '' : (c.resultat * 100).toFixed(1));
  const header = ['programme', 'cohorte', 'invites', 'actifs', 'activation_pct', 'demarres', 'termines', 'completion_pct', 'attestations', 'variation_score'];
  const lines = view.programmes.flatMap((p) =>
    p.cohorts.map((c) => [p.name, c.name, c.stats.invites, c.stats.actifs, ratio(c.stats.activation), c.stats.masque ? '' : (c.stats.demarres ?? ''), c.stats.masque ? '' : (c.stats.termines ?? ''), ratio(c.stats.completion), c.stats.masque ? '' : (c.stats.attestations ?? ''), c.stats.impact?.resultat ?? ''].map((v) => (/[;"\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(';')),
  );
  return `﻿${[header.join(';'), ...lines].join('\r\n')}\r\n`;
}

// ---- learner side --------------------------------------------------------------------------------

export async function myCohorts(prisma, user) {
  const rows = await prisma.finPartnerCohortMember.findMany({
    where: { OR: [{ userId: user.id }, { email: user.email.toLowerCase(), status: 'invited' }], status: { in: ['invited', 'active'] } },
    include: { cohort: { include: { program: { include: { space: { select: { name: true, active: true } } } }, formations: { include: { formation: { select: { title: true, slug: true } } } } } } },
  });
  return rows
    .filter((r) => r.cohort.program.space.active)
    .map((r) => ({ id: r.id, status: r.status, institution: r.cohort.program.space.name, programme: r.cohort.program.name, cohorte: r.cohort.name, formations: r.cohort.formations.map((f) => ({ title: f.formation.title, slug: f.formation.slug, dueAt: f.dueAt })) }));
}

/** Accepting is the learner's consent, and uses a licence of the institution (0 = no limit). */
export async function answerCohort(prisma, user, memberId, accept) {
  const member = await prisma.finPartnerCohortMember.findFirst({ where: { id: memberId, OR: [{ userId: user.id }, { email: user.email.toLowerCase() }] }, include: { cohort: { include: { program: { include: { space: true } } } } } });
  if (!member || !['invited', 'active'].includes(member.status)) throw new HttpError(404, 'Invitation not found', { reason: 'invitationNotFound' });
  // SRV-0163 / SRV-0164 (24/12): leaving a cohort removes what the institution held on the person in it — the attendance
  // marks are deleted, the link to the account is cut. The person's own learning (quizzes, entry tests) stays theirs and no
  // longer counts in the cohort's figures, which read only the active participants.
  if (!accept) {
    return prisma.$transaction(async (tx) => {
      await tx.finInstitutionAttendance.deleteMany({ where: { memberId } });
      return tx.finPartnerCohortMember.update({ where: { id: memberId }, data: { status: 'declined', userId: null, consentAt: null } });
    });
  }
  const space = member.cohort.program.space;
  // ECR-0143: a cohort given places by a purchase takes one of them; the others keep the space's licences.
  const places = member.status !== 'active' ? await cohortPlaces(prisma, member.cohortId) : null;
  if (places) await assertCohortPlace(prisma, member.cohort, space);
  else if (space.licences > 0 && member.status !== 'active') {
    const used = await prisma.finPartnerCohortMember.findMany({ where: { status: 'active', userId: { not: null }, cohort: { program: { spaceId: space.id } } }, select: { userId: true }, distinct: ['userId'] });
    if (!used.some((u) => u.userId === user.id) && used.length >= space.licences) throw new HttpError(409, 'No licence left', { reason: 'noLicenceLeft' });
  }
  return prisma.finPartnerCohortMember.update({ where: { id: memberId }, data: { status: 'active', userId: user.id, consentAt: new Date() } });
}

// ---- crowdfunding platform (DRT-010) and the regulatory report (ECR-0307) ------------------------

export async function cipReports(prisma, user, spaceId) {
  await spaceOf(prisma, user, spaceId, 'cip');
  return prisma.finBusinessCampaignReport.findMany({
    where: { status: 'validated', campaign: { platformSpaceId: spaceId } },
    orderBy: { validatedAt: 'desc' },
    include: { campaign: { select: { name: true, business: { select: { name: true, tradeName: true } } } } },
  });
}

export const listPlatforms = (prisma) => prisma.finPartnerSpace.findMany({ where: { kind: 'cip', active: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } });

async function ownCampaign(prisma, ctx, id) {
  const campaign = await prisma.finBusinessCampaign.findFirst({ where: { id, businessId: ctx.business.id }, include: { commitments: true } });
  if (!campaign) throw new HttpError(404, 'Campaign not found', { reason: 'campaignNotFound' });
  return campaign;
}

export async function linkPlatform(prisma, ctx, id, { spaceId }) {
  await ownCampaign(prisma, ctx, id);
  if (spaceId && !(await prisma.finPartnerSpace.findFirst({ where: { id: spaceId, kind: 'cip', active: true } }))) throw new HttpError(404, 'Platform not found', { reason: 'spaceNotFound' });
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finBusinessCampaign.update({ where: { id }, data: { platformSpaceId: spaceId ?? null } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'campaign.platformLinked', objectType: 'campaign', objectId: id, details: { linked: Boolean(spaceId) } });
    return updated;
  });
}

/** The preparatory report of a period: operations, checks and the campaign's state, in our default form. */
export function reportContent(campaign, from, to) {
  const inPeriod = (d) => d && new Date(d) >= from && new Date(d) <= to;
  const sum = (list) => list.reduce((s, c) => s + c.amount, 0);
  const declared = campaign.commitments.filter((c) => inPeriod(c.declaredAt));
  const confirmed = campaign.commitments.filter((c) => inPeriod(c.confirmedAt));
  const cancelled = campaign.commitments.filter((c) => inPeriod(c.cancelledAt));
  const view = campaignView(campaign);
  return {
    campagne: { nom: campaign.name, instrument: campaign.instrument, objectif: campaign.target, devise: campaign.currency, statut: campaign.status, debut: campaign.startsAt, fin: campaign.endsAt },
    plateforme: { nom: campaign.platformName, agrement: campaign.platformAuthorization, verifieeLe: campaign.platformCheckedAt },
    periode: { du: from.toISOString().slice(0, 10), au: to.toISOString().slice(0, 10) },
    operations: {
      declares: { nombre: declared.length, montant: sum(declared) },
      confirmes: { nombre: confirmed.length, montant: sum(confirmed) },
      annules: { nombre: cancelled.length, montant: sum(cancelled) },
    },
    cumul: { declare: view.declare, confirme: view.confirme, reste: view.reste.resultat, partFinancee: view.finance.resultat, dilution: view.dilution },
    controles: (campaign.checklist ?? []).map((c) => ({ cle: c.key, fait: c.done })),
    risques: campaign.risks ?? null,
  };
}

export async function listReports(prisma, ctx, campaignId) {
  await ownCampaign(prisma, ctx, campaignId);
  const reports = await prisma.finBusinessCampaignReport.findMany({ where: { campaignId }, orderBy: { createdAt: 'desc' } });
  return reports.map((r) => ({ ...r, peutValider: r.status === 'draft' && r.createdById !== ctx.member.userId }));
}

export async function prepareReport(prisma, ctx, campaignId, { from, to }) {
  const campaign = await ownCampaign(prisma, ctx, campaignId);
  const start = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T23:59:59.999Z`);
  if (end < start) throw new HttpError(422, 'The end follows the start', { reason: 'datesOutOfOrder' });
  return prisma.$transaction(async (tx) => {
    const report = await tx.finBusinessCampaignReport.create({ data: { campaignId, periodFrom: start, periodTo: end, content: reportContent(campaign, start, end), createdById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'campaign.reportPrepared', objectType: 'campaign', objectId: campaignId, details: { from, to } });
    return report;
  });
}

export async function validateReport(prisma, ctx, campaignId, reportId) {
  await ownCampaign(prisma, ctx, campaignId);
  const report = await prisma.finBusinessCampaignReport.findFirst({ where: { id: reportId, campaignId } });
  if (!report) throw new HttpError(404, 'Report not found', { reason: 'reportNotFound' });
  if (report.status !== 'draft') throw new HttpError(409, 'Already validated', { reason: 'invalidTransition' });
  if (report.createdById === ctx.member.userId) throw new HttpError(409, 'Another person validates', { reason: 'secondPersonRequired' });
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finBusinessCampaignReport.update({ where: { id: reportId }, data: { status: 'validated', validatedById: ctx.member.userId, validatedAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'campaign.reportValidated', objectType: 'campaign', objectId: campaignId, details: {} });
    return updated;
  });
}

/** CSV of one report: one line per indicator. Read by the organisation, or by its platform once validated. */
export function reportCsv(report) {
  const c = report.content;
  const money = (v) => (v === null || v === undefined ? '' : (v / 100).toFixed(2));
  const rows = [
    ['periode', `${c.periode.du} - ${c.periode.au}`],
    ['campagne', c.campagne.nom],
    ['instrument', c.campagne.instrument],
    ['objectif', money(c.campagne.objectif)],
    ['devise', c.campagne.devise],
    ['statut', c.campagne.statut],
    ['plateforme', c.plateforme.nom ?? ''],
    ['agrement', c.plateforme.agrement ?? ''],
    ['engagements_declares_nombre', c.operations.declares.nombre],
    ['engagements_declares_montant', money(c.operations.declares.montant)],
    ['engagements_confirmes_nombre', c.operations.confirmes.nombre],
    ['engagements_confirmes_montant', money(c.operations.confirmes.montant)],
    ['engagements_annules_nombre', c.operations.annules.nombre],
    ['engagements_annules_montant', money(c.operations.annules.montant)],
    ['cumul_declare', money(c.cumul.declare)],
    ['cumul_confirme', money(c.cumul.confirme)],
    ['reste_a_collecter', money(c.cumul.reste)],
    ['controles_faits', `${c.controles.filter((x) => x.fait).length}/${c.controles.length}`],
    ['statut_rapport', report.status],
  ];
  return `﻿${['indicateur;valeur', ...rows.map(([k, v]) => `${k};${/[;"\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v}`)].join('\r\n')}\r\n`;
}

export async function ownReportCsv(prisma, ctx, campaignId, reportId) {
  await ownCampaign(prisma, ctx, campaignId);
  const report = await prisma.finBusinessCampaignReport.findFirst({ where: { id: reportId, campaignId } });
  if (!report) throw new HttpError(404, 'Report not found', { reason: 'reportNotFound' });
  return reportCsv(report);
}

export async function cipReportCsv(prisma, user, spaceId, reportId) {
  await spaceOf(prisma, user, spaceId, 'cip');
  const report = await prisma.finBusinessCampaignReport.findFirst({ where: { id: reportId, status: 'validated', campaign: { platformSpaceId: spaceId } } });
  if (!report) throw new HttpError(404, 'Report not found', { reason: 'reportNotFound' });
  return reportCsv(report);
}
