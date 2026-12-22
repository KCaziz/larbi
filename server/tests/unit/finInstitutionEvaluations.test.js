import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluationsOf } from '../../src/services/finInstitutionTraining.service.js';

// R60-18 (ECR-0337): success rate and gain of competences, aggregates above the anonymity threshold only.

const fake = ({ attempts, pretests }) => ({
  quizAttempt: { findMany: async () => attempts },
  finPretest: { findMany: async () => pretests },
});
const session = { formationId: 'f1' };
const learners = (n) => Array.from({ length: n }, (_, i) => ({ id: `e${i}`, userId: `u${i}` }));
const members = (n) => Array.from({ length: n }, (_, i) => ({ userId: `u${i}` }));

describe('evaluations of a session', () => {
  test('success rate = learners who passed / learners who sat a quiz; gain = best quiz score − entry test, on the learners who have both', async () => {
    const enrollments = learners(4);
    const attempts = [
      { enrollmentId: 'e0', passed: false, score: 50 },
      { enrollmentId: 'e0', passed: true, score: 80 },
      { enrollmentId: 'e1', passed: true, score: 90 },
      { enrollmentId: 'e2', passed: false, score: 40 },
      // e3 never sat a quiz
    ];
    const pretests = [
      { userId: 'u0', score: 50 },
      { userId: 'u1', score: 60 },
      { userId: 'u3', score: 30 },
    ];
    const out = await evaluationsOf(fake({ attempts, pretests }), session, enrollments, members(4), 2);
    assert.equal(out.apprenantsEvalues, 3);
    assert.equal(out.tauxReussite.resultat, 2 / 3);
    // u0: 80 − 50 = 30, u1: 90 − 60 = 30 → mean of bests 85 − mean of entries 55 = 30; u2 has no entry test, u3 never sat a quiz.
    assert.equal(out.apprenantsAvecGain, 2);
    assert.equal(out.gain.resultat, 30);
  });

  test('below the threshold nothing is computed — null with its reason, never a figure from two or three people', async () => {
    const out = await evaluationsOf(fake({ attempts: [{ enrollmentId: 'e0', passed: true, score: 90 }], pretests: [{ userId: 'u0', score: 50 }] }), session, learners(1), members(1), 5);
    assert.deepEqual([out.tauxReussite.resultat, out.tauxReussite.raison, out.tauxReussite.seuil], [null, 'sousSeuil', 5]);
    assert.equal(out.gain.resultat, null);
  });

  test('nobody sat a quiz: no rate, no zero', async () => {
    const out = await evaluationsOf(fake({ attempts: [], pretests: [] }), session, learners(3), members(3), 2);
    assert.equal(out.apprenantsEvalues, 0);
    assert.equal(out.tauxReussite.resultat, null);
    assert.equal(out.gain.resultat, null);
  });
});
