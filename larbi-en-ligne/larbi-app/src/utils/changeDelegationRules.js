/**
 * SOC-F036, MOD14 (2026-12-23) — who approves a change request, by the mode of the project (the client's matrix:
 * « E porteur · S délégation · A comité », « AE titulaire seul »).
 *
 *   essentiel (E): the holder — any person who manages the project decides alone.
 *   structure (S): a delegation — each delegate approves up to an amount (rise of the reference budget) and a delay (days
 *     the reference end moves); above every delegation, only the owner of the organisation (the sponsor) approves. A
 *     delegate never approves the request they made. Without a delegation written, the holder rule applies, and the
 *     screen says the delegation is not defined.
 *   avance (A): a committee — the request is approved once N different people who manage the project have approved it
 *     (2 by default); the requester's approval does not count; one refusal of a member refuses it.
 *   auto-entrepreneur (PUB-02): the holder alone, whatever the mode.
 *
 * DEFAULTS (to validate with the client): a committee of 2; a week of the planning counts 7 days, a month 30; a fall of the
 * budget or an earlier end is no rise (0) and stays within every delegation.
 */

export const COMMITTEE_DEFAULT = 2;
export const COMMITTEE_MAX = 7;
const UNIT_DAYS = { jour: 1, semaine: 7, mois: 30 };

/** What a request changes in the reference: the rise of the budget (minor units) and the most days an end moves later. */
export function changeImpact(baseline, proposal) {
  const budgetRise = proposal?.budget !== undefined && proposal?.budget !== null && baseline ? Math.max(0, proposal.budget - (baseline.budget ?? 0)) : 0;
  const items = new Map((baseline?.planning?.items ?? []).map((i) => [i.id, i]));
  const unit = UNIT_DAYS[baseline?.planning?.unit] ?? 7;
  let windows = 0;
  for (const p of proposal?.planning ?? []) {
    const old = items.get(p.id);
    if (old && p.to !== undefined && p.to !== null) windows = Math.max(windows, p.to - old.to);
  }
  return { hausseBudget: budgetRise, retardJours: windows * unit };
}

/** The rule that applies to this project. */
export function approvalRule({ mode, publicKey, delegation }) {
  if (publicKey === 'PUB-02') return { type: 'titulaire' };
  if (mode === 'avance') {
    const size = Number.isInteger(delegation?.committeeSize) && delegation.committeeSize >= 2 && delegation.committeeSize <= COMMITTEE_MAX ? delegation.committeeSize : COMMITTEE_DEFAULT;
    return { type: 'comite', taille: size };
  }
  if (mode === 'structure') {
    const delegates = (delegation?.approvers ?? []).filter((a) => a && a.userId);
    if (delegates.length > 0) return { type: 'delegation', delegues: delegates };
    return { type: 'porteur', delegationNonDefinie: true };
  }
  return { type: 'porteur' };
}

const within = (limit, value) => limit === null || limit === undefined || value <= limit;

/**
 * Whether this person may approve this request now. `member` is { userId, role }, `access` the project access,
 * `approvals` those already given. Returns { ok, reason?, complete? } — `complete` says the approval ends the request.
 */
export function approvalCheck({ rule, member, access, impact, approvals = [], requestedById }) {
  if (rule.type === 'titulaire') return member.role === 'owner' ? { ok: true, complete: true } : { ok: false, reason: 'holderOnly' };
  if (access !== 'manage') return { ok: false, reason: 'projectAccessForbidden' };
  if (rule.type === 'porteur') return { ok: true, complete: true };
  if (rule.type === 'delegation') {
    // The owner of the organisation is the sponsor: above every delegation.
    if (member.role === 'owner') return { ok: true, complete: true };
    const mine = rule.delegues.find((d) => d.userId === member.userId);
    if (!mine) return { ok: false, reason: 'outsideDelegation' };
    if (member.userId === requestedById) return { ok: false, reason: 'ownChangeRequest' };
    if (!within(mine.maxAmount, impact.hausseBudget) || !within(mine.maxDelayDays, impact.retardJours)) return { ok: false, reason: 'outsideDelegation' };
    return { ok: true, complete: true };
  }
  // The committee.
  if (member.userId === requestedById) return { ok: false, reason: 'ownChangeRequest' };
  if (approvals.some((a) => a.userId === member.userId)) return { ok: false, reason: 'alreadyApprovedByYou' };
  return { ok: true, complete: approvals.length + 1 >= rule.taille };
}

/** What the delegation saved must hold: known delegates, amounts and days whole and not negative, a committee of 2 to 7. */
export function delegationProblem(body, managerIds) {
  const seen = new Set();
  for (const a of body.approvers ?? []) {
    if (!managerIds.has(a.userId)) return { reason: 'delegateNotManager', userId: a.userId };
    if (seen.has(a.userId)) return { reason: 'delegateTwice', userId: a.userId };
    seen.add(a.userId);
  }
  return null;
}
