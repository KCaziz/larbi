import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { spaceOf } from './finPartnerPortal.service.js';

/**
 * SRV-0026, SRV-0100, SRV-0142 (2026-12-24): what leaves an institution about its cohorts.
 *
 * - The figures of a cohort are aggregates only — participants, attendance, completion, score — and a cohort smaller
 *   than the institution's anonymity threshold is a masked cell: no figure at all, only « below the threshold ».
 * - Across cohorts: the synthesis adds the cohorts that are shown, never the masked ones, so a masked cohort cannot be
 *   found back by subtracting the others from the total.
 * - An employer sees a cohort only when the institution opened it to that organisation, and only its aggregates.
 *   The institution names the employer by the address of one of its representatives (its owner or an HR manager).
 */

const REPRESENTATIVES = ['owner', 'hr_manager'];
const ratio = (num, den) => (den > 0 ? Math.round((num / den) * 10000) / 10000 : null);

async function figuresOf(prisma, cohort, threshold) {
  const active = cohort.members.filter((m) => m.status === 'active');
  if (active.length < threshold) return { participants: null, masque: true, seuil: threshold, raison: 'sousSeuil' };
  const ids = new Set(active.map((m) => m.id));
  const marks = cohort.sessions.flatMap((s) => s.attendance.filter((a) => ids.has(a.memberId)));
  const users = active.map((m) => m.userId).filter(Boolean);
  const formations = cohort.formations.map((f) => f.formationId);
  const enrollments = users.length && formations.length
    ? await prisma.enrollment.findMany({ where: { userId: { in: users }, formationId: { in: formations } }, include: { quizAttempts: { where: { submittedAt: { not: null }, passed: true }, select: { earnedPoints: true, totalPoints: true } } } })
    : [];
  const attempts = enrollments.flatMap((e) => e.quizAttempts);
  return {
    participants: active.length,
    masque: false,
    seuil: threshold,
    seances: cohort.sessions.length,
    presence: { marques: marks.length, presents: marks.filter((a) => a.present).length },
    formation: { commencees: enrollments.length, terminees: enrollments.filter((e) => e.completedAt).length },
    score: { obtenus: attempts.reduce((s, a) => s + (a.earnedPoints ?? 0), 0), possibles: attempts.reduce((s, a) => s + (a.totalPoints ?? 0), 0) },
  };
}

const rates = (f) =>
  f.masque ? f : { ...f, tauxPresence: ratio(f.presence.presents, f.presence.marques), tauxAchevement: ratio(f.formation.terminees, f.formation.commencees), scoreMoyen: ratio(f.score.obtenus, f.score.possibles) };

const cohortInclude = {
  members: { select: { id: true, userId: true, status: true } },
  sessions: { select: { id: true, attendance: { select: { memberId: true, present: true } } } },
  formations: { select: { formationId: true } },
  program: { select: { id: true, name: true, spaceId: true } },
};

/** SRV-0100: the institution's synthesis, cohort by cohort and across cohorts. */
export async function cohortsSynthesis(prisma, user, spaceId) {
  const space = await spaceOf(prisma, user, spaceId, 'institution');
  const cohorts = await prisma.finPartnerCohort.findMany({ where: { program: { spaceId } }, include: cohortInclude, orderBy: { createdAt: 'asc' } });
  const rows = [];
  for (const c of cohorts) rows.push({ id: c.id, nom: c.name, programme: c.program.name, ...(await figuresOf(prisma, c, space.anonymityThreshold)) });
  const shown = rows.filter((r) => !r.masque);
  const sum = (pick) => shown.reduce((s, r) => s + pick(r), 0);
  const total = shown.length
    ? rates({ participants: sum((r) => r.participants), masque: false, seuil: space.anonymityThreshold, seances: sum((r) => r.seances), presence: { marques: sum((r) => r.presence.marques), presents: sum((r) => r.presence.presents) }, formation: { commencees: sum((r) => r.formation.commencees), terminees: sum((r) => r.formation.terminees) }, score: { obtenus: sum((r) => r.score.obtenus), possibles: sum((r) => r.score.possibles) } })
    : null;
  return { seuil: space.anonymityThreshold, cohortes: rows.map(rates), ensemble: total, cohortesMasquees: rows.length - shown.length };
}

async function institutionCohort(prisma, user, spaceId, cohortId) {
  await spaceOf(prisma, user, spaceId, 'institution');
  const cohort = await prisma.finPartnerCohort.findFirst({ where: { id: cohortId, program: { spaceId } } });
  if (!cohort) throw new HttpError(404, 'Cohort not found', { reason: 'cohortNotFound' });
  return cohort;
}

const accessView = (a) => ({ id: a.id, organisation: { id: a.business.id, nom: a.business.tradeName ?? a.business.name }, ouvertLe: a.grantedAt, retireLe: a.revokedAt });

export async function listEmployerAccess(prisma, user, spaceId, cohortId) {
  await institutionCohort(prisma, user, spaceId, cohortId);
  const rows = await prisma.finCohortEmployerAccess.findMany({ where: { cohortId }, include: { business: { select: { id: true, name: true, tradeName: true } } }, orderBy: { grantedAt: 'asc' } });
  return rows.map(accessView);
}

/** SRV-0142: the cohort opened to the organisation one of whose representatives has this address. */
export async function grantEmployerAccess(prisma, user, spaceId, cohortId, { email, organisationId = null }) {
  await institutionCohort(prisma, user, spaceId, cohortId);
  const address = String(email).trim().toLowerCase();
  const members = await prisma.finOrganizationMember.findMany({ where: { email: address, status: 'active', role: { in: REPRESENTATIVES }, ...(organisationId ? { businessId: organisationId } : {}) }, select: { businessId: true } });
  const businesses = [...new Set(members.map((m) => m.businessId))];
  if (businesses.length === 0) throw new HttpError(422, 'No organisation is represented by this address', { reason: 'employerNotFound' });
  if (businesses.length > 1) throw new HttpError(422, 'This address represents several organisations: choose one', { reason: 'employerAmbiguous', count: businesses.length });
  const businessId = businesses[0];
  const row = await prisma.finCohortEmployerAccess.upsert({
    where: { cohortId_businessId: { cohortId, businessId } },
    create: { cohortId, businessId, grantedById: user.id },
    update: { revokedAt: null, grantedById: user.id, grantedAt: new Date() },
    include: { business: { select: { id: true, name: true, tradeName: true } } },
  });
  await journal(prisma, { businessId, actorId: user.id, action: 'cohort.access.granted', objectType: 'cohort', objectId: cohortId, details: { space: spaceId } });
  return accessView(row);
}

export async function revokeEmployerAccess(prisma, user, spaceId, cohortId, accessId) {
  await institutionCohort(prisma, user, spaceId, cohortId);
  const row = await prisma.finCohortEmployerAccess.findFirst({ where: { id: accessId, cohortId } });
  if (!row) throw new HttpError(404, 'Access not found', { reason: 'accessNotFound' });
  await prisma.finCohortEmployerAccess.update({ where: { id: row.id }, data: { revokedAt: row.revokedAt ?? new Date() } });
  await journal(prisma, { businessId: row.businessId, actorId: user.id, action: 'cohort.access.revoked', objectType: 'cohort', objectId: cohortId, details: { space: spaceId } });
  return { retire: true };
}

/** SRV-0026, SRV-0142: an employer's view — the cohorts opened to it, their aggregates, a small cohort masked. */
export async function employerCohorts(prisma, ctx) {
  if (!ctx.permissions.includes('hr.read')) throw new HttpError(403, 'Not allowed', { reason: 'roleForbidden', need: 'hr.read' });
  const grants = await prisma.finCohortEmployerAccess.findMany({ where: { businessId: ctx.business.id, revokedAt: null }, include: { cohort: { include: { ...cohortInclude, program: { select: { id: true, name: true, spaceId: true, space: { select: { name: true, anonymityThreshold: true, active: true } } } } } } } });
  const out = [];
  for (const g of grants) {
    const space = g.cohort.program.space;
    if (!space.active) continue;
    out.push({ id: g.cohort.id, nom: g.cohort.name, programme: g.cohort.program.name, institution: space.name, ouvertLe: g.grantedAt, ...rates(await figuresOf(prisma, g.cohort, space.anonymityThreshold)) });
  }
  return out;
}
