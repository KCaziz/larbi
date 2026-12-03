import '../helpers/setup-env.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// Audit intransigeant des formations (2026-12-03). Une formation de trois
// leçons (la troisième en bonus) et un quiz obligatoire sur la deuxième ; à
// chaque étape du parcours d'une apprenante, on relit tout :
//   E1  la formation et « Mes formations » donnent la même progression ;
//   E2  100 % ⇔ terminée ⇔ certificat délivré ;
//   E3  le passeport : « terminée » ⇔ terminée ; ses étapes = les leçons obligatoires restantes ;
//   E4  le certificat : listé une fois, vérifiable publiquement, sans adresse e-mail ;
//   E5  un quiz pas encore réussi ne livre jamais ses bonnes réponses ;
//   E6  le résultat relu = le résultat donné à la soumission ;
//   E7  un certificat demandé trop tôt est refusé ; un certificat délivré ne se perd pas.

let t;
let admin;
let learner;
let x;
const SECRET_KEYS = ['isCorrect', 'correctTrue', 'acceptedAnswers', 'correct', 'answerKey'];

before(async () => {
  t = await boot();
  await t.reset();
  admin = await t.admin();
  learner = await t.adult({ name: 'Leila Apprenante', email: 'leila.apprenante@example.com' });
  const f = await t.formation({ title: 'Mon budget', courses: [{ title: 'L1' }, { title: 'L2' }, { title: 'L3 bonus', isRequired: false }] });
  const api = (method, url, json) => t.request(method, url, { user: admin, json });
  const quiz = (await api('POST', `/admin/formations/${f.id}/quizzes`, { title: 'Contrôle', scope: 'course', courseId: f.courses[1].id })).body.quiz;
  await api('PATCH', `/admin/quizzes/${quiz.id}`, { isRequired: true, passingScore: 60 });
  const q1 = (await api('POST', `/admin/quizzes/${quiz.id}/questions`, { type: 'single' })).body.question;
  const one = (await api('PATCH', `/admin/questions/${q1.id}`, { prompt: '2 + 2 ?', points: 1, choices: [{ text: '3', isCorrect: false }, { text: '4', isCorrect: true }] })).body.question;
  const q2 = (await api('POST', `/admin/quizzes/${quiz.id}/questions`, { type: 'text' })).body.question;
  const two = (await api('PATCH', `/admin/questions/${q2.id}`, { prompt: 'Capitale ?', points: 1, acceptedAnswers: ['Alger'] })).body.question;
  x = { f, quiz, one, two, slug: f.slug };
});
after(() => t.close());

const as = (method, url, json) => t.request(method, url, { user: learner, json });
const lessonUrl = (lesson) => `/learn/formations/${x.slug}/courses/${lesson.id}`;
const quizUrl = (rest = '') => `/learn/formations/${x.slug}/quizzes/${x.quiz.id}${rest}`;
const findKeys = (value, keys, path = '') => {
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, field]) => [...(keys.includes(key) ? [`${path}${key}`] : []), ...findKeys(field, keys, `${path}${key}.`)]);
};

async function auditLearning(label) {
  const problems = [];
  const check = (ok, message) => ok || problems.push(`[${label}] ${message}`);
  const detail = (await as('GET', `/learn/formations/${x.slug}`)).body.formation;
  const listed = (await as('GET', '/learn/enrollments')).body.formations.find((row) => row.slug === x.slug);
  const enrollment = detail.enrollment;
  // E1
  check(JSON.stringify(listed?.enrollment?.progress) === JSON.stringify(enrollment.progress), `E1 « Mes formations » ${JSON.stringify(listed?.enrollment?.progress)} ≠ formation ${JSON.stringify(enrollment.progress)}`);
  // E2
  const p = enrollment.progress;
  const finished = enrollment.status === 'completed';
  check((p.percent === 100) === finished, `E2 ${p.percent} % et statut « ${enrollment.status} »`);
  check(Boolean(enrollment.certification) === finished, `E2 statut « ${enrollment.status} » et certificat ${enrollment.certification ? 'délivré' : 'absent'}`);
  check(p.percent === Math.round(((p.requiredDone + p.requiredQuizzes - p.requiredQuizzesRemaining) / (p.requiredTotal + p.requiredQuizzes)) * 100), `E2 ${p.percent} % ne correspond pas à ${p.requiredDone}/${p.requiredTotal} leçons et ${p.requiredQuizzes - p.requiredQuizzesRemaining}/${p.requiredQuizzes} quiz`);
  // E3
  const passport = (await as('GET', '/fin/passeport')).body;
  const done = (passport.formationsTerminees ?? []).some((row) => row.formation?.slug === x.slug);
  check(done === finished, `E3 passeport « terminée » ${done} ≠ statut ${enrollment.status}`);
  const next = (passport.etapesSuivantes ?? []).find((row) => row.formation?.slug === x.slug);
  const needDone = p.requiredDone + p.requiredQuizzes - p.requiredQuizzesRemaining;
  const needTotal = p.requiredTotal + p.requiredQuizzes;
  if (!finished) check(next && next.done === needDone && next.total === needTotal, `E3 passeport ${next?.done}/${next?.total} ≠ formation ${needDone}/${needTotal} étapes obligatoires`);
  check(passport.dimensions?.formationsCompletion === (finished ? 1 : 0), `E3 passeport : achèvement ${passport.dimensions?.formationsCompletion} pour une formation ${finished ? 'terminée' : 'en cours'}`);
  // E4
  const certificates = (await as('GET', '/learn/certificates')).body.certificates.filter((row) => row.formationSlug === x.slug);
  check(certificates.length === (finished ? 1 : 0), `E4 ${certificates.length} certificat(s) listé(s) pour une formation ${finished ? 'terminée' : 'en cours'}`);
  if (certificates[0]) {
    const pub = await t.request('GET', `/certificates/${certificates[0].certificateNumber}`);
    check(pub.status === 200, `E4 vérification publique → ${pub.status}`);
    const text = JSON.stringify(pub.body);
    check(!text.includes('leila.apprenante@example.com'), 'E4 la vérification publique montre l’adresse e-mail');
    check(text.includes(certificates[0].certificateNumber), 'E4 la vérification publique ne redonne pas le numéro');
  }
  // E5
  const quiz = (await as('GET', quizUrl())).body.quiz;
  if (quiz && !quiz.passed) {
    const leaks = findKeys(quiz, SECRET_KEYS);
    check(leaks.length === 0, `E5 le quiz livre ses réponses : ${leaks.join(', ')}`);
  }
  return problems;
}

describe('Formations — le parcours d’une apprenante, relu à chaque étape', () => {
  test('inscription, leçons, bonus, quiz raté puis réussi, certificat', async () => {
    const problems = [];
    const step = async (label, action) => {
      try {
        await action();
      } catch (err) {
        problems.push(`[${label}] ${err.message}`);
      }
      problems.push(...(await auditLearning(label)));
    };
    const ok = async (method, url, json) => {
      const res = await as(method, url, json);
      if (res.status >= 400) throw new Error(`${method} ${url} → ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      return res.body;
    };
    const refused = async (what, method, url, json) => {
      const res = await as(method, url, json);
      if (res.status < 400) throw new Error(`E7 ${what} : accepté (${res.status})`);
    };
    const [l1, l2, l3] = x.f.courses;
    const complete = async (lesson) => {
      await ok('GET', lessonUrl(lesson));
      await ok('PUT', `${lessonUrl(lesson)}/completion`);
    };
    await step('inscription', () => ok('POST', `/learn/formations/${x.slug}/enroll`, {}));
    await step('leçon 1', () => complete(l1));
    await step('certificat demandé trop tôt', () => refused('certificat avant la fin', 'POST', `/learn/formations/${x.slug}/certificate`, {}));
    await step('leçon 2', () => complete(l2));
    let submitted = null;
    await step('quiz raté', async () => {
      const attempt = (await ok('POST', quizUrl('/attempts'))).attempt;
      submitted = (await ok('POST', quizUrl(`/attempts/${attempt.id}/submit`), { answers: [{ questionId: x.one.id, choiceIds: [x.one.choices.find((c) => c.text === '3').id] }] })).result;
      const reread = (await ok('GET', quizUrl('/result'))).result ?? (await ok('GET', quizUrl('/result')));
      if (reread?.score !== undefined && reread.score !== submitted.score) throw new Error(`E6 résultat relu ${reread.score} ≠ soumis ${submitted.score}`);
      if (submitted.passed) throw new Error('E6 un quiz raté est donné réussi');
    });
    await step('quiz réussi', async () => {
      const attempt = (await ok('POST', quizUrl('/attempts'))).attempt;
      const result = (await ok('POST', quizUrl(`/attempts/${attempt.id}/submit`), { answers: [{ questionId: x.one.id, choiceIds: [x.one.choices.find((c) => c.text === '4').id] }, { questionId: x.two.id, text: '  alger ' }] })).result;
      if (!result.passed || result.score !== 100) throw new Error(`E6 réponses justes notées ${result.score} (réussi : ${result.passed})`);
    });
    await step('leçon bonus après le certificat', () => complete(l3));
    await step('certificat demandé une seconde fois', () => ok('POST', `/learn/formations/${x.slug}/certificate`, {}));
    await step('leçon rouverte après le certificat', async () => {
      const res = await as('DELETE', `${lessonUrl(l1)}/completion`);
      if (res.status < 400) throw new Error('E7 une leçon rouverte après le certificat a été acceptée');
    });
    assert.deepEqual(problems, [], `\n${problems.join('\n')}`);
  });
});
