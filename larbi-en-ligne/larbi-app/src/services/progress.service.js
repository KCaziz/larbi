import { prisma } from '../config/prisma.js';
import { ENROLLMENT_STATUS, PROGRESS_STATUS } from '../constants/elearning.js';
import { HttpError } from '../utils/httpError.js';
import { createCertificate } from './certificate.service.js';

// Progress tracking (P2-04).
//
// percent           = what FINISHING needs, done: required courses + required quizzes passed,
//                     over required courses + required quizzes (audit 2026-12-03: a formation
//                     « terminée, certifiée » showed 67 % because its bonus lesson counted, and
//                     the passport counted the required ones only). 100 % ⇔ finished. A
//                     formation made of bonus lessons only: completed / all courses.
// bonusDone / bonusTotal = the optional lessons, said apart
// requiredRemaining = required courses not completed yet
// An enrolment becomes "completed" when every REQUIRED course is completed
// (bonus lessons never block the certificate) AND every REQUIRED quiz is passed (P3-13).

// Read-side summary. `courses`: the formation's courses; `progressRows`: the
// CourseProgress rows of ONE enrolment.
// `quizzes` = { required: [quiz ids], passedIds: Set of quiz ids the learner passed }: only the
// quizzes that are required AND complete are listed by the callers.
export function summarizeProgress(courses, progressRows, quizzes = { required: [], passedIds: new Set() }) {
  const completedIds = new Set(
    progressRows.filter((row) => row.status === PROGRESS_STATUS.COMPLETED).map((row) => row.courseId),
  );
  // Only courses that still exist and belong to the formation count.
  const completedCourseIds = courses.filter((c) => completedIds.has(c.id)).map((c) => c.id);
  const total = courses.length;
  const completed = completedCourseIds.length;
  const required = courses.filter((c) => c.isRequired);
  const requiredDone = required.filter((c) => completedIds.has(c.id)).length;
  const quizzesPassed = quizzes.required.filter((id) => quizzes.passedIds.has(id)).length;
  const needed = required.length + quizzes.required.length;
  const percent = required.length > 0 ? Math.round(((requiredDone + quizzesPassed) / needed) * 100) : total === 0 ? 0 : Math.round((completed / total) * 100);
  return {
    completed,
    total,
    percent,
    requiredTotal: required.length,
    requiredDone,
    bonusTotal: total - required.length,
    bonusDone: completed - requiredDone,
    requiredRemaining: courses.filter((c) => c.isRequired && !completedIds.has(c.id)).length,
    completedCourseIds,
    requiredQuizzes: quizzes.required.length,
    requiredQuizzesRemaining: quizzes.required.filter((id) => !quizzes.passedIds.has(id)).length,
  };
}

// Records that the learner opened a course. Idempotent: the first opening
// creates the row, later ones change nothing (never downgrades "completed").
export async function recordCourseOpened(enrollment, course) {
  await prisma.courseProgress.createMany({
    data: [{ enrollmentId: enrollment.id, courseId: course.id, formationId: enrollment.formationId }],
    skipDuplicates: true,
  });
}

// Runs `work` in a transaction that holds a row lock on the enrolment, so two
// simultaneous validations of the last two courses cannot both miss the
// completion (each would otherwise only see its own change).
export async function withEnrollmentLock(enrollmentId, work) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM enrollments WHERE id = ${enrollmentId} FOR UPDATE`;
    return work(tx);
  });
}

// A formation is finished when every REQUIRED course is completed. A formation
// with no required course at all can only be finished by doing every course
// (otherwise "no required course left" would be true before starting).
export function isFormationFinished(courses, { completed, total, requiredRemaining, requiredQuizzesRemaining = 0 }) {
  if (total === 0) return false;
  const lessonsDone = courses.some((c) => c.isRequired) ? requiredRemaining === 0 : completed === total;
  return lessonsDone && requiredQuizzesRemaining === 0;
}

// The required quizzes of the formation (only the complete ones can be passed) and the ones this
// learner has passed. Read inside the locked transaction, so the answer cannot be stale.
export async function loadQuizState(tx, enrollmentId, formationId) {
  const required = await tx.quiz.findMany({ where: { formationId, isRequired: true, isComplete: true }, select: { id: true } });
  const passed = await tx.quizAttempt.findMany({ where: { enrollmentId, passed: true }, select: { quizId: true }, distinct: ['quizId'] });
  return { required: required.map((q) => q.id), passedIds: new Set(passed.map((p) => p.quizId)) };
}

// After anything that can finish the formation (a lesson, a quiz): recompute the status of the
// enrolment and issue the certificate if, and only if, its conditions are met. Locked caller only.
export async function reevaluateEnrollment(tx, { user, formation, enrollmentId }) {
  const current = await tx.enrollment.findUnique({ where: { id: enrollmentId } });
  if (current.status !== ENROLLMENT_STATUS.COMPLETED) await syncEnrollmentStatus(tx, enrollmentId, formation.courses);
  return issueCertificateIfEligible(tx, { user, formation, enrollmentId });
}

// Recomputes the enrolment status from the stored progress. The original
// completion date is kept while the enrolment stays completed.
async function syncEnrollmentStatus(tx, enrollmentId, courses) {
  const rows = await tx.courseProgress.findMany({ where: { enrollmentId } });
  const current = await tx.enrollment.findUnique({ where: { id: enrollmentId } });
  const quizzes = await loadQuizState(tx, enrollmentId, current.formationId);
  const finished = isFormationFinished(courses, summarizeProgress(courses, rows, quizzes));
  await tx.enrollment.update({
    where: { id: enrollmentId },
    data: finished
      ? { status: ENROLLMENT_STATUS.COMPLETED, completedAt: current.completedAt ?? new Date() }
      : { status: ENROLLMENT_STATUS.ACTIVE, completedAt: null },
  });
}

// Issues the certificate when, and only when, its conditions are met: the
// formation delivers one, the enrolment is completed and every required course
// is (still) completed. Idempotent: an existing certificate is returned as is.
// Must run inside the enrolment lock so two requests cannot both create one.
async function issueCertificateIfEligible(tx, { user, formation, enrollmentId }) {
  const existing = await tx.certification.findUnique({ where: { enrollmentId } });
  if (existing) return { certification: existing, created: false };
  if (!formation.certificationEnabled) return { certification: null, reason: 'certification_disabled' };

  const enrollment = await tx.enrollment.findUnique({ where: { id: enrollmentId } });
  const rows = await tx.courseProgress.findMany({ where: { enrollmentId } });
  const quizzes = await loadQuizState(tx, enrollmentId, enrollment.formationId);
  const finished = isFormationFinished(formation.courses, summarizeProgress(formation.courses, rows, quizzes));
  if (enrollment.status !== ENROLLMENT_STATUS.COMPLETED || !finished) {
    return { certification: null, reason: 'not_completed' };
  }
  // P13-02 (pedagogical referential, section 22, step 7): a FINCLUDIA Academy
  // certificate is delivered when every competence of the path is valid and the
  // regulatory ones are up to date — not on lessons read alone.
  const gate = await academyCertificateGate(tx, user.id, formation.id);
  if (!gate.ok) return { certification: null, reason: 'competences_pending', gate };
  return { certification: await createCertificate(tx, { user, formation, enrollmentId }), created: true };
}

/**
 * The competences an Academy certificate needs: every module acquired (or
 * exempted by the entry test), none of them « to refresh » (a regulatory
 * competence past its review date), and the path's integrative case passed.
 * A formation that is not an Academy path has no such condition.
 */
export async function academyCertificateGate(tx, userId, formationId, now = new Date()) {
  const modules = await tx.finAcademyModule.findMany({ where: { formationId }, select: { id: true } });
  if (!modules.length) return { ok: true, academy: false };
  const records = await tx.finSkillRecord.findMany({ where: { userId, moduleId: { in: modules.map((m) => m.id) } } });
  const byModule = new Map(records.map((r) => [r.moduleId, r]));
  let pending = 0;
  let toRefresh = 0;
  for (const m of modules) {
    const r = byModule.get(m.id);
    if (r?.validatedAt) {
      if (r.refreshDue && r.refreshDue < now) toRefresh += 1;
    } else if (!r?.exempt) pending += 1;
  }
  const academyCase = await tx.finAcademyCase.findUnique({ where: { formationId }, include: { records: { where: { userId } } } });
  const caseOk = !academyCase || Boolean(academyCase.records[0]?.validatedAt);
  return { ok: pending === 0 && toRefresh === 0 && caseOk, academy: true, pending, toRefresh, caseOk };
}

/**
 * After a competence changed (exercise, mission, case, QCM): the certificate of
 * the path may now be due. Runs in the caller's transaction, which holds the
 * enrolment lock.
 */
export async function reissueAfterCompetence(tx, userId, formationId) {
  const enrollment = await tx.enrollment.findUnique({ where: { userId_formationId: { userId, formationId } } });
  if (!enrollment) return null;
  const [user, formation] = await Promise.all([
    tx.user.findUnique({ where: { id: userId } }),
    tx.formation.findUnique({ where: { id: formationId }, include: { courses: { orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] } } }),
  ]);
  return reevaluateEnrollment(tx, { user, formation, enrollmentId: enrollment.id });
}

// Marks a course completed and, if that finishes the formation, issues the
// certificate in the same transaction. Refuses an inconsistent validation:
//   - the course must have been opened first (409 not_opened);
//   - the enrolment must be the learner's, the course part of that formation
//     (checked by the caller, and again by the composite foreign keys).
export async function completeCourse(enrollment, course, { user, formation }) {
  const courses = formation.courses;
  return withEnrollmentLock(enrollment.id, async (tx) => {
    const row = await tx.courseProgress.findUnique({
      where: { enrollmentId_courseId: { enrollmentId: enrollment.id, courseId: course.id } },
    });
    if (!row) throw new HttpError(409, 'Open the course before completing it', { reason: 'not_opened' });
    if (row.status !== PROGRESS_STATUS.COMPLETED) {
      await tx.courseProgress.update({
        where: { id: row.id },
        data: { status: PROGRESS_STATUS.COMPLETED, completedAt: new Date() },
      });
    }
    // An already completed enrolment stays completed (e.g. an admin added a required course later).
    const before = await tx.enrollment.findUnique({ where: { id: enrollment.id } });
    if (before.status !== ENROLLMENT_STATUS.COMPLETED) await syncEnrollmentStatus(tx, enrollment.id, courses);
    await issueCertificateIfEligible(tx, { user, formation, enrollmentId: enrollment.id });
  });
}

// "Get my certificate": for a learner who completed the formation but has no
// certificate yet (e.g. the admin switched certification on afterwards).
// Same rules as automatic issuing: 409 with a reason when they are not met.
export async function claimCertificate(enrollment, { user, formation }) {
  return withEnrollmentLock(enrollment.id, async (tx) => {
    const result = await issueCertificateIfEligible(tx, { user, formation, enrollmentId: enrollment.id });
    if (!result.certification) {
      throw new HttpError(409, 'The conditions to get a certificate are not met', { reason: result.reason });
    }
    return result;
  });
}

// Undoes a validation ("I clicked by mistake"). Once a certificate exists the
// learner cannot un-complete anything: the certificate stays valid and consistent.
export async function reopenCourse(enrollment, course, { formation }) {
  const courses = formation.courses;
  return withEnrollmentLock(enrollment.id, async (tx) => {
    const certification = await tx.certification.findUnique({ where: { enrollmentId: enrollment.id } });
    if (certification) {
      throw new HttpError(409, 'A certificate was already issued', { reason: 'certified' });
    }
    await tx.courseProgress.updateMany({
      where: { enrollmentId: enrollment.id, courseId: course.id, status: PROGRESS_STATUS.COMPLETED },
      data: { status: PROGRESS_STATUS.IN_PROGRESS, completedAt: null },
    });
    await syncEnrollmentStatus(tx, enrollment.id, courses);
  });
}
