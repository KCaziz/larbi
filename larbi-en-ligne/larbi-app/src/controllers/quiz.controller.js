import { prisma } from '../config/prisma.js';
import { toEnrollmentSummary, toQuizSummary } from '../serializers/learner.js';
import { reevaluateEnrollment, reissueAfterCompetence, withEnrollmentLock } from '../services/progress.service.js';
import { choiceOrderFor, drawQuestions, gradeAttempt, shuffled, toCorrection, toLearnerQuestion, withChoiceOrder } from '../services/quiz.service.js';
import { assertCanRetry, refreshSkillRecord, retryBlock } from '../services/finSkills.service.js';
import { HttpError } from '../utils/httpError.js';
import { assertCanRead, findEnrollment, loadForUser } from './learn.controller.js';
import { assertQuizOpen } from '../services/lessonParts.service.js';

// Quizzes, learner side (P3-13). Every route needs a session, an enrolment and the access level
// of the formation (same rules as reading a lesson). The right answers, the explanations and
// the accepted answers of a question leave the server ONLY in the response to a submitted
// attempt, and only when the quiz shows its correction. Grading is done here, once.

const FULL = { questions: { orderBy: { position: 'asc' }, include: { choices: { orderBy: { position: 'asc' } } } } };

async function loadQuiz(req) {
  const { formation, enrollment } = await loadForUser(req.params.slug, req.user);
  assertCanRead(req.user, formation, enrollment);
  const quiz = await prisma.quiz.findFirst({ where: { id: req.params.quizId, formationId: formation.id }, include: FULL });
  if (!quiz) throw new HttpError(404, 'Not found');
  // A quiz that is not finished is not served (its author is still working on it).
  if (!quiz.isComplete) throw new HttpError(409, 'This quiz is not available yet', { reason: 'quiz_unavailable' });
  // R24: a quiz opens with the lesson it closes.
  assertQuizOpen(formation, enrollment, quiz);
  return { formation, enrollment, quiz };
}

const attemptsOf = (enrollmentId, quizId) => prisma.quizAttempt.findMany({ where: { enrollmentId, quizId }, orderBy: { startedAt: 'asc' } });

function summaryFor(quiz, attempts) {
  return toQuizSummary({ ...quiz, _count: { questions: quiz.questions.length } }, { quizAttempts: attempts });
}

const questionsInOrder = (quiz, order, choiceOrder = null) => {
  const byId = new Map(quiz.questions.map((q) => [q.id, q]));
  // Questions added after the attempt started go last; deleted ones disappear. An attempt
  // DRAWN from a bank (P13-02) keeps exactly the questions it was served.
  const listed = order.map((id) => byId.get(id)).filter(Boolean);
  const rest = quiz.drawCount ? [] : quiz.questions.filter((q) => !order.includes(q.id));
  return [...listed, ...rest].map((q) => withChoiceOrder(q, choiceOrder));
};

export async function getQuiz(req, res) {
  const { enrollment, quiz } = await loadQuiz(req);
  const attempts = await attemptsOf(enrollment.id, quiz.id);
  res.json({
    quiz: { ...summaryFor(quiz, attempts), instructions: quiz.instructions, retryBlock: await retryBlock(prisma, req.user.id, quiz.id) },
    openAttempt: attempts.some((a) => !a.submittedAt),
  });
}

// Starts an attempt (or resumes the one that is open: leaving the page never burns a try).
export async function startAttempt(req, res) {
  const { enrollment, quiz } = await loadQuiz(req);
  const attempt = await withEnrollmentLock(enrollment.id, async (tx) => {
    const open = await tx.quizAttempt.findFirst({ where: { enrollmentId: enrollment.id, quizId: quiz.id, submittedAt: null } });
    if (open) return open;
    const used = await tx.quizAttempt.count({ where: { enrollmentId: enrollment.id, quizId: quiz.id, submittedAt: { not: null } } });
    if (quiz.maxAttempts !== null && used >= quiz.maxAttempts) {
      throw new HttpError(403, 'No attempt left for this quiz', { reason: 'no_attempts_left' });
    }
    // P13-02: under 60 % at an Academy module, the exercise is written again first.
    await assertCanRetry(tx, req.user.id, quiz.id);
    const previous = await tx.quizAttempt.findFirst({ where: { enrollmentId: enrollment.id, quizId: quiz.id, submittedAt: { not: null } }, orderBy: { submittedAt: 'desc' } });
    const ids = drawQuestions(quiz.questions, quiz.drawCount, previous?.questionOrder ?? []);
    const order = quiz.shuffleQuestions ? shuffled(ids) : ids;
    return tx.quizAttempt.create({
      data: {
        quizId: quiz.id,
        formationId: quiz.formationId,
        enrollmentId: enrollment.id,
        questionOrder: order,
        gradingVersion: quiz.gradingVersion,
        choiceOrder: quiz.shuffleQuestions ? choiceOrderFor(quiz.questions, order) : undefined,
      },
    });
  });
  const attempts = await attemptsOf(enrollment.id, quiz.id);
  res.status(201).json({
    attempt: { id: attempt.id, startedAt: attempt.startedAt },
    quiz: { ...summaryFor(quiz, attempts), instructions: quiz.instructions },
    questions: questionsInOrder(quiz, attempt.questionOrder, attempt.choiceOrder).map(toLearnerQuestion),
  });
}

// Keeps only what belongs to the question: a choice id of ANOTHER question, a text sent for a
// choice question, etc. count for nothing.
function cleanAnswer(question, raw) {
  if (question.type === 'text') return { questionId: question.id, choiceIds: [], text: String(raw?.text ?? '').slice(0, 500) };
  const own = new Set(question.choices.map((c) => c.id));
  return { questionId: question.id, choiceIds: [...new Set(raw?.choiceIds ?? [])].filter((id) => own.has(id)), text: '' };
}

export async function submitAttempt(req, res) {
  const { formation, enrollment, quiz } = await loadQuiz(req);

  const outcome = await withEnrollmentLock(enrollment.id, async (tx) => {
    const attempt = await tx.quizAttempt.findFirst({ where: { id: req.params.attemptId, quizId: quiz.id, enrollmentId: enrollment.id } });
    if (!attempt) throw new HttpError(404, 'Not found');
    // An attempt is graded ONCE: replaying a submission cannot change a result.
    if (attempt.submittedAt) throw new HttpError(409, 'This attempt was already submitted', { reason: 'already_submitted' });

    const given = new Map(req.body.answers.map((a) => [a.questionId, a]));
    // Only the questions this attempt served are graded (a bank draws some of them).
    const served = questionsInOrder(quiz, attempt.questionOrder);
    const answers = served.map((q) => cleanAnswer(q, given.get(q.id)));
    const graded = gradeAttempt(served, answers, quiz.passingScore);

    await tx.quizAttemptAnswer.createMany({
      data: graded.results.map((r) => ({
        attemptId: attempt.id,
        questionId: r.question.id,
        choiceIds: r.answer?.choiceIds ?? [],
        text: r.answer?.text ?? '',
        correct: r.correct,
        points: r.points,
      })),
    });
    const saved = await tx.quizAttempt.update({
      where: { id: attempt.id },
      data: { submittedAt: new Date(), score: graded.score, earnedPoints: graded.earnedPoints, totalPoints: graded.totalPoints, passed: graded.passed, criticalErrors: graded.criticalErrors },
    });
    // A passed quiz can be the last thing missing: the formation is finished and the
    // certificate issued in this same locked transaction (same rule as the last lesson).
    if (graded.passed) await reevaluateEnrollment(tx, { user: req.user, formation, enrollmentId: enrollment.id });
    // An Academy module: its Skills Passport line follows the QCM (P13-02).
    const skill = await refreshSkillRecord(tx, req.user.id, { quizId: quiz.id });
    if (skill) await reissueAfterCompetence(tx, req.user.id, formation.id);
    return { saved, graded };
  });

  const fresh = await findEnrollment(req.user.id, formation.id);
  const attempts = await attemptsOf(enrollment.id, quiz.id);
  const { graded, saved } = outcome;
  res.json({
    result: {
      attemptId: saved.id,
      score: graded.score,
      passed: graded.passed,
      criticalErrors: graded.criticalErrors,
      earnedPoints: graded.earnedPoints,
      totalPoints: graded.totalPoints,
      passingScore: quiz.passingScore,
      // ECR-0154: the grading grid this attempt was graded under (the number of the quiz when it was served).
      gradingVersion: saved.gradingVersion,
      // Without a correction the learner only learns the score, never which answers were right.
      corrections: quiz.showCorrection ? graded.results.map((r) => toCorrection(r, quiz)) : [],
    },
    quiz: { ...summaryFor(quiz, attempts), instructions: quiz.instructions, retryBlock: await retryBlock(prisma, req.user.id, quiz.id) },
    enrollment: toEnrollmentSummary(fresh, formation.courses, formation.quizzes),
  });
}

// The result of the last submitted attempt (to look at it again).
export async function getLastResult(req, res) {
  const { enrollment, quiz } = await loadQuiz(req);
  const attempt = await prisma.quizAttempt.findFirst({
    where: { enrollmentId: enrollment.id, quizId: quiz.id, submittedAt: { not: null } },
    orderBy: { submittedAt: 'desc' },
    include: { answers: true },
  });
  if (!attempt) throw new HttpError(404, 'Not found');
  const byQuestion = new Map(attempt.answers.map((a) => [a.questionId, a]));
  const results = questionsInOrder(quiz, attempt.questionOrder, attempt.choiceOrder)
    .filter((q) => byQuestion.has(q.id))
    .map((question) => {
      const a = byQuestion.get(question.id);
      return { question, answer: { choiceIds: a.choiceIds, text: a.text }, correct: a.correct, points: a.points };
    });
  res.json({
    result: {
      attemptId: attempt.id,
      score: attempt.score,
      passed: attempt.passed,
      criticalErrors: attempt.criticalErrors ?? 0,
      earnedPoints: attempt.earnedPoints,
      totalPoints: attempt.totalPoints,
      passingScore: quiz.passingScore,
      gradingVersion: attempt.gradingVersion,
      corrections: quiz.showCorrection ? results.map((r) => toCorrection(r, quiz)) : [],
    },
    // What the learner needs to read the correction again (they saw these questions already).
    questions: quiz.showCorrection ? results.map((r) => toLearnerQuestion(r.question)) : [],
  });
}
