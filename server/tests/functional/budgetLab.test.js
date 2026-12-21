import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scaleBudget, SCENARIOS } from '../../../client/src/lib/budgetLab.js';

const lab = JSON.parse(readFileSync(new URL('../../../client/src/data/budgetlab/fr.json', import.meta.url), 'utf8'));

test('Budget Lab data: 11 profiles, 5 methods, 8 mini-courses, each budget adds up to its resources', () => {
  assert.equal(lab.profils.length, 11);
  assert.equal(lab.methodes.length, 5);
  assert.equal(lab.cours.length, 8);
  for (const c of lab.cours) {
    assert.equal(c.postes.reduce((s, p) => s + p.montant, 0), c.ressources, c.titre);
    assert.equal(c.questions.length, 3, c.titre);
    assert.ok(c.notions.length >= 4 && c.corrige && c.exercice, c.titre);
    // the printed share is the amount over the resources, to one decimal
    for (const p of c.postes) assert.ok(Math.abs(p.pct - (p.montant / c.ressources) * 100) < 0.06, `${c.titre} ${p.categorie}`);
  }
});

test('Budget Lab: scaling by -15 % / +15 % keeps the lines adding up to the new resources', () => {
  const lycee = lab.cours.find((c) => c.public === 'Lycéen');
  assert.deepEqual(SCENARIOS, [-15, 0, 15]);
  assert.equal(scaleBudget(lycee.postes, lycee.ressources, -15).total, 10200); // the document's key
  assert.equal(scaleBudget(lycee.postes, lycee.ressources, 15).total, 13800);
  for (const c of lab.cours) {
    for (const v of SCENARIOS) {
      const r = scaleBudget(c.postes, c.ressources, v);
      assert.equal(r.lignes.reduce((s, p) => s + p.montant, 0), r.total, `${c.titre} ${v}`);
      assert.equal(r.ecart, 0);
    }
  }
  assert.deepEqual(scaleBudget(lycee.postes, lycee.ressources, 0).lignes.map((p) => p.montant), lycee.postes.map((p) => p.montant));
});
