import '../helpers/setup-env.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R24 (2026-11-30, test.txt « coté formations »): a lesson cut into parts by
// « part » markers, one part at a time; an exercise goes on only with the right
// answer (checked by the server, never sent); the lessons open in order and
// going back stays possible.

let t;
let admin;
let learner;
let f;

const api = (method, url, opts) => t.request(method, url, { user: admin, ...opts });
const as = (method, url, opts) => t.request(method, url, { user: learner, ...opts });
const add = (courseId, type, data) => api('POST', `/admin/courses/${courseId}/blocks`, { json: { type, data } });
const lesson = (id) => as('GET', `/learn/formations/${f.slug}/courses/${id}`);
const validate = (id, index, json) => as('POST', `/learn/formations/${f.slug}/courses/${id}/parties/${index}`, json ? { json } : {});
const complete = (id) => as('PUT', `/learn/formations/${f.slug}/courses/${id}/completion`);

before(async () => {
  t = await boot();
  await t.reset();
  admin = await t.admin();
  learner = await t.user();
  f = await t.formation({ title: 'Parties', courses: [{ title: 'L1', body: null }, { title: 'L2' }, { title: 'L3' }] });
  const [l1] = f.courses;
  await add(l1.id, 'text', { html: '<p>Introduction</p>' });
  await add(l1.id, 'part', { kind: 'lesson', title: 'Suite du cours' });
  await add(l1.id, 'text', { html: '<p>Deuxième partie</p>' });
  const ex = await add(l1.id, 'part', { kind: 'exercise', title: 'Exercice', question: 'Combien font 2 + 2 ?', choices: ['3', '4', '5'], answer: 1, explanation: 'Deux et deux font quatre.' });
  assert.equal(ex.status, 201, JSON.stringify(ex.body).slice(0, 200));
  await add(l1.id, 'text', { html: '<p>Énoncé secret</p>' });
  await t.prisma.enrollment.create({ data: { userId: learner.id, formationId: f.id } });
});
after(() => t.close());

describe('R24 — a lesson in parts', () => {
  test('an answer outside the choices is refused when writing the marker', async () => {
    const res = await add(f.courses[2].id, 'part', { kind: 'exercise', question: 'Q ?', choices: ['a', 'b'], answer: 3 });
    assert.equal(res.status, 400);
  });

  test('only the first part is served; the next parts and the answer never leave the server', async () => {
    const res = await lesson(f.courses[0].id);
    assert.equal(res.status, 200);
    const c = res.body.course;
    assert.equal(c.partCount, 3);
    assert.equal(c.partsDone, 0);
    assert.equal(c.parts.length, 1);
    assert.deepEqual(c.blocks.map((b) => b.type), ['text']);
    for (const secret of ['Deuxième partie', 'Énoncé secret', 'Combien font', 'quatre', '"answer"']) assert.ok(!res.text.includes(secret), `leaked: ${secret}`);
  });

  test('no jumping ahead: a later part, or marking the lesson done, is refused', async () => {
    assert.equal((await validate(f.courses[0].id, 1)).body.error.details.reason, 'partLocked');
    assert.equal((await complete(f.courses[0].id)).body.error.details.reason, 'partsPending');
  });

  test('« Continuer » opens the next part; the exercise needs the right answer', async () => {
    const l1 = f.courses[0].id;
    assert.equal((await validate(l1, 0)).body.partsDone, 1);
    let c = (await lesson(l1)).body.course;
    assert.equal(c.parts.length, 2);
    assert.equal(c.parts[1].title, 'Suite du cours');
    assert.equal((await validate(l1, 1)).body.partsDone, 2);
    c = (await lesson(l1)).body.course;
    const exercise = c.parts[2];
    assert.equal(exercise.kind, 'exercise');
    assert.deepEqual(exercise.choices, ['3', '4', '5']);
    assert.equal(exercise.explanation, null);
    assert.equal((await validate(l1, 2)).status, 400, 'an exercise asks for an answer');
    const wrong = await validate(l1, 2, { answer: 0 });
    assert.deepEqual([wrong.body.correct, wrong.body.partsDone], [false, 2]);
    const right = await validate(l1, 2, { answer: 1 });
    assert.deepEqual([right.body.correct, right.body.partsDone, right.body.explanation], [true, 3, 'Deux et deux font quatre.']);
    c = (await lesson(l1)).body.course;
    assert.ok(c.parts.every((p) => p.validated));
    assert.ok(c.blocks.some((b) => b.data.html === '<p>Énoncé secret</p>'));
  });

  test('the lessons open in order; going back stays possible', async () => {
    const [l1, l2, l3] = f.courses.map((c) => c.id);
    const locked = await lesson(l2);
    assert.equal(locked.status, 403);
    assert.equal(locked.body.error.details.reason, 'locked');
    assert.equal(locked.body.error.details.courseId, l1);
    let detail = (await as('GET', `/learn/formations/${f.slug}`)).body.formation;
    assert.deepEqual(detail.courses.map((c) => c.locked), [false, true, true]);

    assert.equal((await complete(l1)).status, 200);
    assert.equal((await lesson(l2)).status, 200, 'a lesson without marker is one part');
    assert.equal((await lesson(l3)).status, 403);
    assert.equal((await complete(l2)).status, 200);
    assert.equal((await lesson(l3)).status, 200);
    assert.equal((await lesson(l1)).status, 200, 'going back');
    detail = (await as('GET', `/learn/formations/${f.slug}`)).body.formation;
    assert.deepEqual(detail.courses.map((c) => c.locked), [false, false, false]);
  });
});
