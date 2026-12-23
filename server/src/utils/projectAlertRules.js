/**
 * test.txt V2-O and V2-P (2026-12-23) — the risks of a project and its centre of alerts.
 *
 * Pure rules, no database. Every threshold is an internal, adjustable setting: no alert is ever presented as a legal
 * notice. A mandatory control (« blocker ») blocks whatever the score says; a score never lowers it.
 */

export const RISK_THRESHOLD_DEFAULT = 15;
export const THRESHOLD_DEFAULTS = { budgetPct: 80, riskThreshold: RISK_THRESHOLD_DEFAULT, milestoneDays: [7, 1], cashMin: null, reviewDays: null };
export const ALERT_STATUSES = ['open', 'acknowledged', 'resolved'];

const r2 = (v) => Math.round(v * 100) / 100;

/** The settings with their defaults; a missing or out-of-range value falls back to the default, never to 0. */
export function thresholdsOf(config) {
  const t = config?.thresholds ?? {};
  const num = (v, lo, hi, d) => (Number.isFinite(v) && v >= lo && v <= hi ? v : d);
  return {
    budgetPct: num(t.budgetPct, 1, 1000, THRESHOLD_DEFAULTS.budgetPct),
    riskThreshold: num(t.riskThreshold, 1, 25, THRESHOLD_DEFAULTS.riskThreshold),
    milestoneDays: Array.isArray(t.milestoneDays) && t.milestoneDays.length > 0 && t.milestoneDays.every((d) => Number.isInteger(d) && d >= 0 && d <= 365) ? [...new Set(t.milestoneDays)].sort((a, b) => b - a) : THRESHOLD_DEFAULTS.milestoneDays,
    cashMin: Number.isFinite(t.cashMin) ? t.cashMin : null,
    reviewDays: Number.isInteger(t.reviewDays) && t.reviewDays >= 1 && t.reviewDays <= 365 ? t.reviewDays : null,
  };
}

/** The score of a risk and its residual one; the residual counts only with its evidence. */
export function riskScores(r) {
  const inherent = r.probability * r.impact;
  const hasResidual = Number.isInteger(r.residualProbability) && Number.isInteger(r.residualImpact);
  const residual = hasResidual ? r.residualProbability * r.residualImpact : null;
  const evidenced = hasResidual && typeof r.evidence === 'string' && r.evidence.trim().length > 0;
  return { inherent, residual, residualConfirmed: evidenced, effective: evidenced ? residual : inherent };
}

/** What the residual rating needs: both values, the evidence, and not above the inherent rating. */
export function residualProblem(r) {
  const p = r.residualProbability;
  const i = r.residualImpact;
  if ((p === undefined || p === null) !== (i === undefined || i === null)) return { reason: 'residualNeedsBoth' };
  if (p === undefined || p === null) return null;
  if (!(typeof r.evidence === 'string' && r.evidence.trim().length > 0)) return { reason: 'residualNeedsEvidence' };
  if (!(typeof r.mitigation === 'string' && r.mitigation.trim().length > 0)) return { reason: 'residualNeedsResponse' };
  if (p * i > r.probability * r.impact) return { reason: 'residualAboveInherent' };
  return null;
}

/** Open risks that block, whatever their score. */
export const blockingRisks = (risks) => risks.filter((r) => r.status === 'open' && r.blocker === true);

/** Counts for the register, with the threshold of the project. */
export function riskSummary(risks, threshold = RISK_THRESHOLD_DEFAULT) {
  const open = risks.filter((r) => r.status === 'open');
  const scored = open.map((r) => ({ id: r.id, title: r.title, owner: r.ownerName, ...riskScores(r), blocker: r.blocker === true, mitigation: r.mitigation ?? null }));
  return {
    seuil: threshold,
    ouverts: open.length,
    eleves: scored.filter((r) => r.effective >= threshold).map((r) => r.id),
    bloquants: scored.filter((r) => r.blocker).map((r) => r.id),
    sansReponse: scored.filter((r) => r.effective >= threshold && !(r.mitigation && r.mitigation.trim())).map((r) => r.id),
    residuelsNonProuves: open.filter((r) => Number.isInteger(r.residualProbability) && !riskScores(r).residualConfirmed).map((r) => r.id),
    lignes: scored,
  };
}

const dayMs = 86_400_000;
const startOfDay = (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/**
 * The alerts of a project, from figures the server already computed. Each carries its owner, its reason, an action and
 * its status; a state saved by someone (`states[key]`) overrides the default « open ». `legal` is always false.
 */
export function projectAlerts({ budget, realised, finalCost, milestones = [], risks = [], minCash = null, thresholds, states = {}, managerName = null, repatriation = null, overloaded = [], now = new Date() }) {
  const t = thresholds;
  const today = startOfDay(now);
  const out = [];
  const push = (key, code, severity, params, owner, reason, action) => {
    const saved = states[key] ?? null;
    out.push({ key, code, severity, params, owner: owner ?? managerName ?? null, reason, action, status: saved?.status ?? 'open', note: saved?.note ?? null, legal: false, source: 'seuil interne' });
  };

  if (budget > 0 && realised !== null && realised !== undefined) {
    const pct = r2((realised / budget) * 100);
    if (pct >= t.budgetPct) push(`budget:${t.budgetPct}`, 'budgetThreshold', pct >= 100 ? 'high' : 'medium', { pct, threshold: t.budgetPct }, managerName, `Réalisé à ${pct} % du budget de référence (seuil interne ${t.budgetPct} %).`, 'Revoir le reste à faire et demander un arbitrage.');
  }
  if (finalCost !== null && finalCost !== undefined && budget > 0 && finalCost > budget) {
    push('finalCost', 'finalCostOver', 'high', { over: r2(finalCost - budget) }, managerName, 'Le coût final prévu dépasse le budget de référence.', 'Réviser le plan ou demander un changement de référence.');
  }
  for (const m of milestones) {
    if (!m.dueAt || m.status === 'accepted') continue;
    const days = Math.round((startOfDay(new Date(m.dueAt)) - today) / dayMs);
    if (days < 0) {
      push(`milestone:${m.id}:late`, 'milestoneLate', 'high', { label: m.label, days: -days }, managerName, `Le jalon « ${m.label} » est en retard de ${-days} jour(s).`, 'Replanifier ou documenter le retard.');
    } else {
      // The closest threshold the milestone has reached (J-7, then J-1): one alert per milestone.
      const reached = [...t.milestoneDays].sort((a, b) => a - b).find((d) => days <= d);
      if (reached !== undefined) push(`milestone:${m.id}:J-${reached}`, 'milestoneNear', reached <= 1 ? 'high' : 'medium', { label: m.label, days, threshold: reached }, managerName, `Le jalon « ${m.label} » arrive dans ${days} jour(s).`, 'Vérifier les preuves de réception.');
    }
  }
  for (const r of risks.filter((x) => x.status === 'open')) {
    const s = riskScores(r);
    if (r.blocker === true) push(`risk:${r.id}:blocker`, 'riskBlocker', 'high', { title: r.title }, r.ownerName, `Contrôle impératif non levé : « ${r.title} ». Aucun score ne le lève.`, 'Lever le contrôle ou clore le risque avec son motif.');
    if (s.effective >= t.riskThreshold) push(`risk:${r.id}:score`, 'riskHigh', 'high', { title: r.title, score: s.effective, threshold: t.riskThreshold }, r.ownerName, `Risque « ${r.title} » à ${s.effective}/25 (seuil interne ${t.riskThreshold}).`, 'Définir ou renforcer la réponse.');
    // DATA-40 (2026-12-23): the review date of a risk, once passed, is an alert of its own.
    if (r.reviewAt && startOfDay(new Date(r.reviewAt)) < today) push(`risk:${r.id}:review`, 'riskReviewLate', 'medium', { title: r.title, date: new Date(r.reviewAt).toISOString().slice(0, 10) }, r.ownerName, `Revue du risque « ${r.title} » attendue le ${new Date(r.reviewAt).toISOString().slice(0, 10)}.`, 'Revoir le risque : probabilité, impact, réponse.');
  }
  // GP12-F006 (2026-12-23): the repatriation of an export, only on a due date with its source (never invented): late, then
  // J-30 and J-7 before it. Repatriated, or without a sourced date: no reminder.
  if (repatriation?.echeance && (repatriation.statut === 'attendu' || repatriation.statut === 'en_retard')) {
    const days = Math.round((startOfDay(new Date(repatriation.echeance)) - today) / dayMs);
    if (days < 0) push('repatriation:late', 'repatriationLate', 'high', { days: -days, due: repatriation.echeance }, managerName, `Le rapatriement est en retard de ${-days} jour(s) sur l’échéance sourcée.`, 'Rapatrier ou documenter le retard auprès de la banque.');
    else {
      const reached = [7, 30].find((d) => days <= d);
      if (reached !== undefined) push(`repatriation:J-${reached}`, 'repatriationNear', reached <= 7 ? 'high' : 'medium', { days, threshold: reached, due: repatriation.echeance }, managerName, `Le rapatriement est attendu dans ${days} jour(s).`, 'Préparer la preuve de rapatriement.');
    }
  }
  // SOC-F026, GP-F16 (2026-12-23): a person loaded beyond the capacity a manager declared (hours against hours only).
  for (const p of overloaded) {
    push(`capacity:${p.name}`, 'capacityOverload', 'medium', { name: p.name, hours: Math.abs(p.remaining) }, managerName, `${p.name} est chargé(e) de ${Math.abs(p.remaining)} h au-delà de la capacité déclarée.`, 'Réaffecter une tâche, décaler une échéance ou revoir la capacité.');
  }
  if (t.cashMin === null) {
    // Nothing to compare with: said, never guessed.
  } else if (minCash === null || minCash === undefined) {
    push('cash:unknown', 'cashUnknown', 'low', {}, managerName, 'Le minimum de trésorerie est défini mais la trésorerie du projet n’est pas calculable.', 'Rattacher les factures du projet à sa clé analytique.');
  } else if (minCash < t.cashMin) {
    push('cash:min', 'cashBelowMin', 'high', { min: minCash, threshold: t.cashMin }, managerName, 'La trésorerie prévue passe sous le minimum fixé.', 'Décaler une dépense ou chercher un financement.');
  }
  return out;
}

/** Counts by status and severity for the header of the centre. */
export function alertSummary(alerts) {
  const active = alerts.filter((a) => a.status !== 'resolved');
  return { total: alerts.length, actives: active.length, hautes: active.filter((a) => a.severity === 'high').length, ouvertes: alerts.filter((a) => a.status === 'open').length };
}

/** The alert keys of a saved state map that no longer exist are dropped when saving (nothing stale piles up). */
export const keepStates = (states, alerts) => Object.fromEntries(Object.entries(states ?? {}).filter(([k]) => alerts.some((a) => a.key === k)));
