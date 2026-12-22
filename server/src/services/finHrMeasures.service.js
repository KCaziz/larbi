import { runFormula } from './finFormulas.js';

/**
 * R61-3 (2026-12-22) — the HR measures of the client's tab « Calculs d'écran » (MES): seniority (CAL-0277), skills
 * coverage of a position (CAL-0287), competence index (CAL-0235) and completion of the training plan (CAL-0288).
 *
 * PURE functions; every figure goes through `runFormula`. A missing input gives `resultat: null` and a `raison`.
 * What a position requires (skill, level, weight) is the organisation's own entry: nothing is assumed when it is not
 * given — no requirement, no coverage.
 */

const dayOf = (date) => new Date(date).toISOString().slice(0, 10);
export const positionKey = (position) => String(position ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

function measure(code, entrees, raison, shown = {}) {
  const run = runFormula(code, entrees);
  const value = typeof run.resultat === 'number' ? run.resultat : null;
  return {
    formule_id: run.formule_id,
    nom: run.nom,
    // The engine's « % » becomes a ratio, as every rate the screens read.
    unite: run.unite === '%' ? 'ratio' : run.unite,
    resultat: value === null ? null : run.unite === '%' ? Math.round(value * 10) / 1000 : run.unite === 'ratio' ? Math.round(value * 1000) / 1000 : value,
    raison: value === null ? raison : null,
    entrees: shown,
  };
}

/** CAL-0277 — days from the entry date to today, or to the leaving date once left; with full years and months. */
export function seniority(employee, now = new Date()) {
  const end = employee.endedAt && new Date(employee.endedAt) < now ? new Date(employee.endedAt) : now;
  const m = measure('CAL-0277', { dateArrete: dayOf(end), dateEntree: employee.startedAt ? dayOf(employee.startedAt) : null }, 'noStartDate', { arrete: dayOf(end) });
  if (m.resultat === null || m.resultat < 0) return { ...m, resultat: m.resultat < 0 ? null : m.resultat, raison: m.resultat < 0 ? 'notStarted' : m.raison, annees: null, mois: null };
  const start = new Date(employee.startedAt);
  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + (end.getUTCMonth() - start.getUTCMonth());
  if (end.getUTCDate() < start.getUTCDate()) months -= 1;
  return { ...m, annees: Math.floor(months / 12), mois: months % 12 };
}

/**
 * CAL-0287 and CAL-0235 for one employee: the requirements of its position against its assessed skills. A skill is
 * « compliant » when the held level reaches the required one; its mastery is held ÷ required, capped at 1 (an
 * unheld skill counts 0). Weights are the organisation's.
 */
export function skillCoverage(skills = [], requirements = []) {
  if (requirements.length === 0) {
    const none = { competencesRequises: 0 };
    return { couverture: measure('CAL-0287', { competencesConformes: null, competencesRequises: null }, 'noRequirement', none), indice: measure('CAL-0235', { competences: [] }, 'noRequirement', none), manquantes: [] };
  }
  const held = new Map(skills.map((s) => [positionKey(s.skill), s.level]));
  const rows = requirements.map((r) => {
    const level = held.get(positionKey(r.skill)) ?? 0;
    return { skill: r.skill, requis: r.level, detenu: level || null, conforme: level >= r.level, poids: r.weight, maitrise: Math.min(1, level / r.level) };
  });
  const compliant = rows.filter((r) => r.conforme).length;
  return {
    couverture: measure('CAL-0287', { competencesConformes: compliant, competencesRequises: rows.length }, 'noRequirement', { competencesRequises: rows.length, competencesConformes: compliant }),
    indice: measure('CAL-0235', { competences: rows.map((r) => ({ poids: r.poids, maitrise: r.maitrise })) }, 'noRequirement', { competencesRequises: rows.length }),
    manquantes: rows.filter((r) => !r.conforme).map((r) => ({ skill: r.skill, requis: r.requis, detenu: r.detenu })),
  };
}

/** CAL-0288 — trainings done ÷ trainings planned or done (a cancelled one is no enrolment). */
export function trainingCompletion(trainings = []) {
  const enrolled = trainings.filter((t) => t.status !== 'cancelled');
  const done = enrolled.filter((t) => t.status === 'done').length;
  return measure('CAL-0288', { formationsTerminees: enrolled.length ? done : null, inscriptions: enrolled.length || null }, 'noTraining', { inscriptions: enrolled.length, terminees: done });
}
