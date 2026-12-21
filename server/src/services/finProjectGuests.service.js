/**
 * test.txt D9 (2026-12-22) — PRT-032 « Contrôleur indépendant projet diaspora » and PRT-019 « Banque / financeur ».
 *
 * A guest of one project, with no account: the link's secret only (shown once, stored as a hash), an expiry, a revocation,
 * and the owner's consent at the creation. Two roles:
 *  - controller: declares his independence first; then accepts or refuses a proof, asks for a correction (a note is
 *    required for the last two), and files a report. « Pas de certification juridique automatique »: the report is
 *    his statement, not a certification by FINCLUDIA.
 *  - financer: reads the project (budget, funds, milestones) and returns a status. « Aucun octroi par moteur FINCLUDIA »:
 *    the study and the decision happen outside the platform.
 * Every action is kept (« audit horodaté ») in the guest's actions and in the organisation's journal. A guest sees
 * one project only, never the rest of the organisation; a controller sees the expenses, a financer does not see the
 * suppliers.
 */

import { createHash, randomBytes } from 'node:crypto';
import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';

const DAY = 86_400_000;
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
export const GUEST_ROLES = ['controller', 'financer'];
export const DECISIONS = ['accept', 'reject', 'correction'];
export const REPORT_STATUSES = ['conform', 'reserves', 'nonconform'];
export const FINANCER_STATUSES = ['received', 'in_review', 'more_info', 'decided_outside'];

const statusOf = (g, now = new Date()) => (g.revokedAt ? 'revoque' : g.expiresAt <= now ? 'expire' : 'actif');

/** The latest decision on each expense, from the guest's actions. */
function decisionsOf(actions) {
  const latest = new Map();
  for (const a of [...actions].sort((x, y) => x.createdAt - y.createdAt)) {
    if (a.expenseId && DECISIONS.includes(a.kind)) latest.set(a.expenseId, a);
  }
  return latest;
}

function verificationOf(expenses, actions) {
  const latest = decisionsOf(actions);
  const counts = { accepted: 0, rejected: 0, correction: 0, undecided: 0 };
  for (const e of expenses) {
    const d = latest.get(e.id);
    if (!d) counts.undecided += 1;
    else if (d.kind === 'accept') counts.accepted += 1;
    else if (d.kind === 'reject') counts.rejected += 1;
    else counts.correction += 1;
  }
  return counts;
}

const lastOf = (actions, kind) => [...actions].filter((a) => a.kind === kind).sort((x, y) => y.createdAt - x.createdAt)[0] ?? null;

function guestView(g, expenses = []) {
  const views = g.actions.filter((a) => a.kind === 'view');
  const report = lastOf(g.actions, 'report');
  const status = lastOf(g.actions, 'status');
  return {
    id: g.id,
    role: g.role,
    nom: g.name,
    organisme: g.organisation,
    email: g.email,
    objet: g.purpose,
    statut: statusOf(g),
    expireLe: g.expiresAt,
    revoqueLe: g.revokedAt,
    creeLe: g.createdAt,
    independance: g.independenceAt ? { le: g.independenceAt, declaration: g.independenceText } : null,
    consultations: views.length,
    derniereConsultation: views.reduce((last, a) => (!last || a.createdAt > last ? a.createdAt : last), null),
    verification: g.role === 'controller' ? verificationOf(expenses, g.actions) : null,
    rapport: report ? { statut: report.status, note: report.note, le: report.createdAt } : null,
    statutFinanceur: status ? { statut: status.status, note: status.note, le: status.createdAt } : null,
  };
}

// ---- the owner's side -------------------------------------------------------------------------

/** « Inviter » with the explicit consent: the link's secret is returned ONCE. */
export async function inviteGuest(prisma, ctx, projectId, body) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'manage');
  if (body.consent !== true) throw new HttpError(422, 'The consent of the owner is required', { reason: 'consentRequired' });
  const secret = randomBytes(24).toString('base64url');
  const guest = await prisma.$transaction(async (tx) => {
    const created = await tx.finProjectGuest.create({
      data: {
        projectId,
        role: body.role,
        name: body.name,
        organisation: body.organisation ?? null,
        email: body.email ?? null,
        purpose: body.purpose,
        tokenHash: sha256(secret),
        consentAt: new Date(),
        expiresAt: new Date(Date.now() + body.validityDays * DAY),
        createdById: ctx.member.userId,
      },
      include: { actions: true },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'projectGuest.invited', objectType: 'project', objectId: project.id, details: { role: body.role, guest: body.name, days: body.validityDays } });
    return created;
  });
  return { invite: guestView(guest), secret };
}

export async function listGuests(prisma, ctx, projectId) {
  const { project } = await accessTo(prisma, ctx, projectId);
  const [guests, expenses] = await Promise.all([
    prisma.finProjectGuest.findMany({ where: { projectId }, include: { actions: true }, orderBy: { createdAt: 'desc' } }),
    prisma.finBusinessProjectExpense.findMany({ where: { projectId: project.id }, select: { id: true } }),
  ]);
  return guests.map((g) => guestView(g, expenses));
}

export async function revokeGuest(prisma, ctx, projectId, guestId) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'manage');
  const guest = await prisma.finProjectGuest.findFirst({ where: { id: guestId, projectId } });
  if (!guest) throw new HttpError(404, 'Guest not found', { reason: 'guestNotFound' });
  if (guest.revokedAt) throw new HttpError(409, 'Already revoked', { reason: 'alreadyRevoked' });
  await prisma.$transaction(async (tx) => {
    await tx.finProjectGuest.update({ where: { id: guestId }, data: { revokedAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'projectGuest.revoked', objectType: 'project', objectId: project.id, details: { guest: guest.name } });
  });
}

// ---- the guest's side: a link, no account -----------------------------------------------------

async function liveGuest(prisma, secret) {
  const guest = await prisma.finProjectGuest.findUnique({ where: { tokenHash: sha256(String(secret)) }, include: { actions: true, project: { include: { business: { select: { id: true, name: true } } } } } });
  if (!guest) throw new HttpError(404, 'Not found');
  // The same answer whether the link expired or was revoked.
  if (statusOf(guest) !== 'actif') throw new HttpError(410, 'This link is no longer valid', { reason: 'linkExpired' });
  return guest;
}

async function trail(tx, guest, data) {
  await tx.finProjectGuestAction.create({ data: { guestId: guest.id, ...data } });
  await journal(tx, { businessId: guest.project.business.id, actorId: null, action: `projectGuest.${data.kind}`, objectType: 'project', objectId: guest.projectId, details: { role: guest.role, guest: guest.name, expenseId: data.expenseId ?? null, status: data.status ?? null } });
}

export async function openGuest(prisma, secret) {
  const guest = await liveGuest(prisma, secret);
  const p = guest.project;
  await prisma.finProjectGuestAction.create({ data: { guestId: guest.id, kind: 'view' } });
  const [milestones, fundings, expenses] = await Promise.all([
    prisma.finBusinessProjectMilestone.findMany({ where: { projectId: p.id }, orderBy: { createdAt: 'asc' }, select: { id: true, label: true, status: true, dueAt: true, proofRef: true } }),
    guest.role === 'financer' ? prisma.finBusinessProjectFunding.findMany({ where: { projectId: p.id }, select: { kind: true, label: true, amount: true, currency: true, status: true } }) : [],
    prisma.finBusinessProjectExpense.findMany({ where: { projectId: p.id }, orderBy: { spentAt: 'asc' } }),
  ]);
  const latest = decisionsOf(guest.actions);
  const spent = expenses.reduce((sum, e) => sum + (e.currency === p.currency ? e.amount : (e.rate ? e.amount * e.rate : 0)), 0);
  const report = lastOf(guest.actions, 'report');
  const status = lastOf(guest.actions, 'status');
  return {
    role: guest.role,
    invite: { nom: guest.name, organisme: guest.organisation, objet: guest.purpose, expireLe: guest.expiresAt, independance: guest.independenceAt ? { le: guest.independenceAt } : null },
    entreprise: p.business.name,
    projet: { nom: p.name, nature: p.nature, lieu: p.location, budget: p.budget, devise: p.currency, fondsConfirmes: p.fundsConfirmed, echeance: p.targetAt, depense: spent },
    jalons: milestones,
    financements: fundings,
    depenses: guest.role === 'controller'
      ? expenses.map((e) => {
          const d = latest.get(e.id);
          return { id: e.id, libelle: e.label, fournisseur: e.supplier, montant: e.amount, devise: e.currency, date: e.spentAt, preuve: e.proofRef, statut: e.status, decision: d ? { type: d.kind, note: d.note, le: d.createdAt } : null };
        })
      : null,
    verification: guest.role === 'controller' ? verificationOf(expenses, guest.actions) : null,
    rapport: report ? { statut: report.status, note: report.note, le: report.createdAt } : null,
    statutFinanceur: status ? { statut: status.status, note: status.note, le: status.createdAt } : null,
    certification: false,
    octroi: false,
  };
}

function asRole(guest, role) {
  if (guest.role !== role) throw new HttpError(403, 'This link does not allow it', { reason: 'roleForbidden' });
}
function independent(guest) {
  if (!guest.independenceAt) throw new HttpError(409, 'The declaration of independence comes first', { reason: 'independenceRequired' });
}

export async function declareIndependence(prisma, secret, body) {
  const guest = await liveGuest(prisma, secret);
  asRole(guest, 'controller');
  if (guest.independenceAt) throw new HttpError(409, 'Already declared', { reason: 'alreadyDeclared' });
  await prisma.$transaction(async (tx) => {
    await tx.finProjectGuest.update({ where: { id: guest.id }, data: { independenceAt: new Date(), independenceText: body.declaration } });
    await trail(tx, guest, { kind: 'independence', note: body.declaration.slice(0, 500) });
  });
  return { ok: true };
}

export async function decideProof(prisma, secret, body) {
  const guest = await liveGuest(prisma, secret);
  asRole(guest, 'controller');
  independent(guest);
  const expense = await prisma.finBusinessProjectExpense.findFirst({ where: { id: body.expenseId, projectId: guest.projectId } });
  if (!expense) throw new HttpError(404, 'Expense not found', { reason: 'expenseNotFound' });
  if (body.decision !== 'accept' && !body.note) throw new HttpError(422, 'A note is required to refuse or to ask for a correction', { reason: 'noteRequired' });
  await prisma.$transaction((tx) => trail(tx, guest, { kind: body.decision, expenseId: expense.id, note: body.note ?? null }));
  return { ok: true };
}

export async function fileReport(prisma, secret, body) {
  const guest = await liveGuest(prisma, secret);
  asRole(guest, 'controller');
  independent(guest);
  const expenses = await prisma.finBusinessProjectExpense.findMany({ where: { projectId: guest.projectId }, select: { id: true } });
  const counts = verificationOf(expenses, guest.actions);
  // A « conform » report cannot stand while a proof is undecided, refused or waiting for a correction.
  if (body.status === 'conform' && (counts.undecided || counts.rejected || counts.correction)) {
    throw new HttpError(409, 'A conform report needs every proof accepted', { reason: 'proofsNotAllAccepted', ...counts });
  }
  await prisma.$transaction((tx) => trail(tx, guest, { kind: 'report', status: body.status, note: body.note ?? null }));
  return { ok: true, verification: counts };
}

export async function returnStatus(prisma, secret, body) {
  const guest = await liveGuest(prisma, secret);
  asRole(guest, 'financer');
  await prisma.$transaction((tx) => trail(tx, guest, { kind: 'status', status: body.status, note: body.note ?? null }));
  return { ok: true };
}
