import { HttpError } from '../utils/httpError.js';

// R24 (2026-11-30, test.txt « coté formations »): « ne pas laisser libre cours
// à l'apprenti de naviguer librement […] chaque partie doit être séparée et pour
// progresser on doit cliquer pour avancer ; mettre des balises entre les
// différentes parties là où il y a exercice et là où il y a continuité du
// cours ; bloquer la navigation vers les parties et les cours supérieurs (on
// pourra revenir en arrière mais pas aller plus loin sauf validation) ».
//
// - A lesson is cut into PARTS by its « part » blocks (the markers). What comes
//   before the first marker is the first part. A lesson without a marker is one
//   part: nothing changes for it.
// - The learner receives only the parts already validated and the current one:
//   the next parts never leave the server.
// - An exercise part with a question is validated by the right answer, checked
//   here (the answer never leaves the server); any other part by « Continuer ».
// - The lessons open in order: a lesson opens when the one before is completed
//   and its required quiz passed, and a chapter when the required quiz of the
//   chapter before is passed. Going back is always possible.

/** The parts of a lesson, from its ordered blocks. */
export function splitParts(blocks) {
  const parts = [];
  let current = null;
  for (const block of blocks) {
    if (block.type === 'part') {
      current = { index: parts.length, marker: block, blocks: [] };
      parts.push(current);
    } else {
      if (!current) {
        current = { index: 0, marker: null, blocks: [] };
        parts.push(current);
      }
      current.blocks.push(block);
    }
  }
  if (parts.length === 0) parts.push({ index: 0, marker: null, blocks: [] });
  return parts;
}

const markerData = (part) => part.marker?.data ?? {};
export const isExercise = (part) => markerData(part).kind === 'exercise';
/** An exercise with a question is validated by its answer; any other part by a click. */
export const hasQuestion = (part) => isExercise(part) && (markerData(part).choices ?? []).length >= 2 && Number.isInteger(markerData(part).answer);

/** How many parts must be validated before the lesson can be marked as done. */
export function partsNeeded(parts) {
  const last = parts[parts.length - 1];
  return isExercise(last) ? parts.length : parts.length - 1;
}

/** A part as the learner sees it: never the answer, the explanation only once validated. */
export function toLearnerPart(part, validated, toBlock) {
  const d = markerData(part);
  return {
    index: part.index,
    kind: d.kind === 'exercise' ? 'exercise' : 'lesson',
    title: d.title || null,
    question: isExercise(part) ? d.question || null : null,
    choices: hasQuestion(part) ? d.choices : [],
    explanation: validated && hasQuestion(part) ? d.explanation || null : null,
    validated,
    blocks: part.blocks.map(toBlock),
  };
}

const passedQuizIds = (enrollment) => new Set((enrollment?.quizAttempts ?? []).filter((a) => a.passed).map((a) => a.quizId));

/**
 * The lessons this learner cannot open yet, in the formation's order. Without
 * an enrolment nothing is opened anyway (the other rules answer first).
 */
export function lockedCourses(formation, enrollment) {
  const locked = new Set();
  if (!enrollment) return locked;
  const done = new Set((enrollment.courseProgress ?? []).filter((p) => p.status === 'completed').map((p) => p.courseId));
  const passed = passedQuizIds(enrollment);
  const required = (formation.quizzes ?? []).filter((q) => q.isRequired && q.isComplete && !passed.has(q.id));
  const courses = formation.courses ?? [];
  let blocked = false;
  courses.forEach((course, i) => {
    if (blocked) locked.add(course.id);
    if (!done.has(course.id)) blocked = true;
    if (required.some((q) => q.scope === 'course' && q.courseId === course.id)) blocked = true;
    const next = courses[i + 1];
    if (next && (next.sectionId ?? null) !== (course.sectionId ?? null) && required.some((q) => q.scope === 'section' && q.sectionId === course.sectionId)) blocked = true;
  });
  return locked;
}

/** The first lesson still to do (where « Reprendre » leads). */
export function nextOpenCourse(formation, enrollment) {
  const locked = lockedCourses(formation, enrollment);
  const done = new Set((enrollment?.courseProgress ?? []).filter((p) => p.status === 'completed').map((p) => p.courseId));
  const open = (formation.courses ?? []).filter((c) => !locked.has(c.id));
  return (open.find((c) => !done.has(c.id)) ?? open[open.length - 1] ?? null)?.id ?? null;
}

/** 403 when the lesson is not open yet for this learner. */
export function assertCourseOpen(formation, enrollment, courseId) {
  if (lockedCourses(formation, enrollment).has(courseId)) {
    throw new HttpError(403, 'Finish the previous lessons first', { reason: 'locked', courseId: nextOpenCourse(formation, enrollment) });
  }
}

/** A quiz opens with the lesson it closes: its lesson, the last lesson of its chapter, or the last of the formation. */
export function assertQuizOpen(formation, enrollment, quiz) {
  const courses = formation.courses ?? [];
  let anchor = null;
  if (quiz.scope === 'course') anchor = quiz.courseId;
  else if (quiz.scope === 'section') anchor = [...courses].reverse().find((c) => c.sectionId === quiz.sectionId)?.id ?? null;
  else anchor = courses[courses.length - 1]?.id ?? null;
  if (anchor) assertCourseOpen(formation, enrollment, anchor);
}
