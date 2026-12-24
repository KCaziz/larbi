import '../helpers/setup-env.js';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluationsOf } from '../../src/services/finInstitutionTraining.service.js';

// IND-0846 to 0852 « Gain moyen pédagogique »: the average gain between the entry test and the best quiz score, only for the
// learners who have both, and only above the anonymity threshold. Default rule, point 29 of QUESTIONS_AU_CLIENT.md.

const users = ['u1', 'u2', 'u3', 'u4', 'u5'];
const enrollments = users.map((userId, i) => ({ id: `e${i + 1}`, userId }));
const participants = users.map((userId) => ({ userId }));
const session = { formationId: 'f1' };

function fakePrisma({ attempts, pretests }) {
  return {
    quizAttempt: { findMany: async () => attempts },
    finPretest: { findMany: async () => pretests },
  };
}

describe('the pedagogical gain of a session', () => {
  const attempts = [
    { enrollmentId: 'e1', passed: true, score: 70 },
    { enrollmentId: 'e1', passed: true, score: 80 }, // the best of e1 counts: 80
    { enrollmentId: 'e2', passed: true, score: 70 },
    { enrollmentId: 'e3', passed: true, score: 90 },
    { enrollmentId: 'e4', passed: false, score: 60 },
    { enrollmentId: 'e5', passed: true, score: 100 },
  ];
  const pretests = [
    { userId: 'u1', score: 40 },
    { userId: 'u2', score: 50 },
    { userId: 'u3', score: 60 },
    { userId: 'u4', score: 30 },
    { userId: 'u5', score: 50 },
  ];

  test('the gain is the mean of the best scores minus the mean of the entry scores, over the learners who have both', async () => {
    const out = await evaluationsOf(fakePrisma({ attempts, pretests }), session, enrollments, participants, 5);
    assert.equal(out.apprenantsEvalues, 5);
    assert.equal(out.tauxReussite.resultat, 0.8, '4 of 5 passed');
    assert.equal(out.apprenantsAvecGain, 5);
    assert.equal(out.gain.resultat, 34, 'mean(80, 70, 90, 60, 100) = 80; mean(40, 50, 60, 30, 50) = 46');
  });

  test('a learner without an entry test is left out of the gain, not counted as 0', async () => {
    const out = await evaluationsOf(fakePrisma({ attempts, pretests: pretests.slice(0, 4) }), session, enrollments, participants, 4);
    assert.equal(out.apprenantsAvecGain, 4);
    assert.equal(out.gain.resultat, (80 + 70 + 90 + 60) / 4 - (40 + 50 + 60 + 30) / 4);
  });

  test('below the anonymity threshold nothing is computed, and with nobody evaluated it says so', async () => {
    const small = await evaluationsOf(fakePrisma({ attempts, pretests }), session, enrollments, participants, 6);
    assert.equal(small.gain.resultat, null);
    assert.equal(small.gain.raison, 'sousSeuil');
    assert.equal(small.gain.seuil, 6);
    const none = await evaluationsOf(fakePrisma({ attempts: [], pretests: [] }), session, enrollments, participants, 5);
    assert.equal(none.gain.resultat, null);
    assert.equal(none.gain.raison, 'aucune');
  });
});
