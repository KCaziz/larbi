import { HttpError } from '../utils/httpError.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';
import { bandOf } from './finRisk.service.js';
import { baselineOf, unknownFor } from './finProjectCharter.service.js';
import { holderFile, isGp01 } from './finProjectGp01.service.js';
import { fundingPlan, projectView } from './finDiasporaView.service.js';

/**
 * test.txt V2-B (2026-12-23) — the life cycle of a project, from the client's « gestion de projet » V2
 * (états J0 à J6, LAT1, LAT2, TR01 à TR06; tests SOC-T037, T039, T040).
 *
 *   J0 draft → J1 framed → J2 validating → J3 approved → J4 running → J5 acceptance → J6 closed
 *   suspended / blocked (LAT1): from any active phase, with a reason; resuming returns to where it was.
 *   abandoned (LAT2): from any phase not yet closed, with a reason; the history, the obligations and the
 *   receivables stay — nothing is deleted.
 *
 * A refusal at a gate sends the project back to the previous gate, with the reason. A mandatory control is never
 * skipped: even a short project (mode « essentiel ») that jumps several gates at once must meet the requirements of
 * every gate it crosses.
 *
 * What each gate asks is read from what the project already holds — never a default made up: a missing piece is
 * named, and nothing is moved while it is missing. DEFAULTS (to validate with the client): the requirement of each
 * gate below; the critical risk without a measure as the blocking control; the closing note as the closing balance.
 *
 * J0 to J6, LAT1, LAT2 (2026-12-23), what each line of the client's table asks, as DEFAULTS to validate:
 *   J0 → J1  a provisional objective (the charter, the qualification or one objective of the file);
 *   J1 → J2  an initial diagnostic (one SWOT factor, one block of the Canvas or one hypothesis);
 *   J2 → J3  a planning reference (a chronogram with its T0 and activities, or dated milestones) and, when the project
 *            declares a financing plan, the funds secured (received or confirmed) cover the need;
 *   J5 → J6  the lessons learnt, and who follows the commitments still open when some remain;
 *   LAT1     a pause names its action and the date of its next review (never in the past);
 *   LAT2     an approved project is abandoned with its proof; the costs engaged and the obligations open are recorded.
 */

export const PHASES = ['draft', 'framed', 'validating', 'approved', 'running', 'acceptance', 'closed'];
export const SIDE_PHASES = ['suspended', 'blocked', 'abandoned'];
export const ALL_PHASES = [...PHASES, ...SIDE_PHASES];
export const GATE_OF = { draft: 'J0', framed: 'J1', validating: 'J2', approved: 'J3', running: 'J4', acceptance: 'J5', closed: 'J6' };
// The summary the older screens read.
const STATUS_OF = { draft: 'planned', framed: 'planned', validating: 'planned', approved: 'planned', running: 'active', acceptance: 'active', closed: 'done', abandoned: 'cancelled' };
// Only the sponsor (the people who manage the project) opens a project, closes it or abandons it.
const SPONSOR_ONLY = new Set(['approved', 'closed', 'abandoned']);
// A refusal goes back one gate; only from those.
const REFUSABLE = new Set(['validating', 'approved', 'acceptance']);
const ACTIVE = new Set(['framed', 'validating', 'approved', 'running', 'acceptance']);

const include = {
  milestones: { select: { id: true, status: true, label: true, dueAt: true, weight: true } },
  projectRisks: { select: { status: true, probability: true, impact: true, mitigation: true, blocker: true } },
  // SOC-F037 / R08: a critical hypothesis invalidated needs a recorded decision (a review) before the approval.
  reviews: { select: { id: true } },
  // QUESTIONS_AU_CLIENT point 7: an open major non-conformity of the HSE register blocks the reception.
  hseItems: { where: { kind: 'non_conformite', severity: 'majeur', status: 'open' }, select: { id: true } },
  // SOC-F039 / R10: what stays to follow once the project is closed or abandoned.
  obligations: { where: { state: { in: ['to_check', 'open'] } }, select: { id: true, label: true, state: true, dueAt: true, ruleKey: true, period: true } },
};

/** What the entry to `phase` asks of the project: the keys of what is missing. */
export function missingFor(phase, project, note, extra = {}) {
  const missing = [];
  const hasText = (value) => typeof value === 'string' && value.trim().length > 0;
  if (phase === 'framed' && !hasText(project.dossier?.model)) missing.push('noModel');
  // J0: the need is the project itself; its provisional objective is written somewhere.
  if (phase === 'framed' && !hasText(project.charter?.objective) && !hasText(project.qualification?.objective) && !((project.dossier?.smart ?? []).some((o) => hasText(o.label)))) missing.push('noObjective');
  if (phase === 'validating') {
    // J1: the initial diagnostic, whatever its tool.
    const d = project.dossier ?? {};
    if (!((d.swot ?? []).length > 0 || Object.values(d.bmc ?? {}).some(hasText) || (d.hypotheses ?? []).length > 0)) missing.push('noDiagnostic');
    if (!hasText(project.managerName)) missing.push('noManager');
    if (!(project.budget > 0)) missing.push('noBudget');
    // The qualification may stay unknown in a draft, but not when validation is asked.
    if (unknownFor(project.qualification).length > 0) missing.push('qualificationIncomplete');
  }
  if (phase === 'approved') {
    if (!project.budgetApprovedAt) missing.push('noBaseline');
    // J3: the planning reference frozen with the budget: a chronogram from T0, or milestones that have their dates.
    const chrono = project.dossier?.chrono;
    if (!(chrono?.startAt && (chrono.items ?? []).length > 0) && !project.milestones.some((m) => m.dueAt)) missing.push('noPlanning');
    // J3 « fonds confirmés si prérequis »: a project that declares its financing is approved with its need covered.
    if ((project.fundings ?? []).length > 0) {
      const plan = fundingPlan({ project, fundings: project.fundings });
      if (plan.securise === null || plan.securise < plan.besoin) missing.push('fundsNotSecured');
    }
    if (project.milestones.length === 0) missing.push('noMilestone');
    if (project.projectRisks.length === 0) missing.push('noRisk');
    if (!hasText(project.charter?.objective) || !(project.charter?.deliverables?.length > 0)) missing.push('noCharter');
    // V2-G: objectives that are only drafts are validated before the approval: the target is frozen with the baseline.
    const objectives = project.dossier?.smart ?? [];
    // SOC-F016 (2026-12-23): « validation J3 » — at least one objective validated (complete: target, unit, due date,
    // owner, checked when it leaves the draft); a project without any objective is not approved either.
    if (objectives.length === 0 || objectives.every((o) => o.status === 'brouillon')) missing.push('noSmart');
    // SOC-F037 / R08 (2026-12-22): an imperative prerequisite still open blocks J3, whatever the score — a mandatory
    // control (blocker) not lifted; a critical hypothesis invalidated or without conclusion needs a motivated decision
    // (a review of the project), and a critical hypothesis still untested is tested first.
    if (project.projectRisks.some((r) => r.status === 'open' && r.blocker === true)) missing.push('blockingRisk');
    const hypotheses = project.dossier?.hypotheses ?? [];
    const decision = (h) => h.decision ?? 'a_tester';
    if (hypotheses.some((h) => h.criticality === 'elevee' && ['a_tester', 'en_test'].includes(decision(h)))) missing.push('criticalHypothesisUntested');
    if (hypotheses.some((h) => h.criticality === 'elevee' && ['invalidee', 'inconclusive'].includes(decision(h))) && !(project.reviews?.length > 0)) missing.push('criticalHypothesisNoDecision');
  }
  if (phase === 'running') {
    // The mandatory control no score lowers: an open critical risk with no measure at all.
    const blocking = project.projectRisks.some((r) => r.status === 'open' && bandOf(r.probability * r.impact) === 'critical' && !hasText(r.mitigation));
    // V2-P: a mandatory control (blocker) stops the start whatever the score says, until it is lifted (the risk is closed).
    if (blocking || project.projectRisks.some((r) => r.status === 'open' && r.blocker === true)) missing.push('blockingRisk');
    // GP01-F001: a missing piece of the auto-entrepreneur's file blocks the execution, never the idea.
    if (project.holder?.executionBloquee) missing.push('holderFileIncomplete');
  }
  if (phase === 'acceptance') {
    if (project.milestones.length === 0) missing.push('noMilestone');
    if (project.milestones.some((m) => m.status === 'planned' || m.status === 'rejected')) missing.push('milestoneOpen');
  }
  if ((phase === 'acceptance' || phase === 'closed') && (project.hseItems?.length ?? 0) > 0) missing.push('hseMajorOpen');
  if (phase === 'closed' && !hasText(note)) missing.push('noClosingNote');
  // J6: the lessons, and a named person who follows what stays open (obligations, receivables).
  if (phase === 'closed' && !hasText(extra.lessons)) missing.push('noLessons');
  if (phase === 'closed' && (project.obligations ?? []).length > 0 && !hasText(extra.remainingOwner)) missing.push('remainingNotAssigned');
  // GP10-F008 / GP09-F008 (2026-12-23): the model's own end. A diaspora project closes only on the decision of the exit
  // (cession or transfer); an industrial project hands its production over only without a critical reserve open.
  const sheet = project.modelFile ?? {};
  if (phase === 'closed' && project.dossier?.model === 'GP10' && sheet['GP10-F008']?.decision !== true) missing.push('exitDecisionMissing');
  if ((phase === 'acceptance' || phase === 'closed') && project.dossier?.model === 'GP09' && (sheet['GP09-F008']?.criticalReserves ?? 0) > 0) missing.push('criticalReservesOpen');
  // SOC-F039: an imperative reserve (a mandatory control not lifted) blocks the putting into service.
  if (phase === 'closed' && project.projectRisks.some((r) => r.status === 'open' && r.blocker === true)) missing.push('blockingRisk');
  return missing;
}

/** The gates one forward move crosses: the next one, or several for a short project. */
function crossed(from, to, mode) {
  const a = PHASES.indexOf(from);
  const b = PHASES.indexOf(to);
  if (a < 0 || b <= a) return null;
  if (b === a + 1) return PHASES.slice(a + 1, b + 1);
  return mode === 'essentiel' ? PHASES.slice(a + 1, b + 1) : null;
}

async function load(prisma, ctx, id) {
  const { project, access } = await accessTo(prisma, ctx, id);
  const full = await prisma.finBusinessProject.findUnique({ where: { id }, include });
  // GP01-F001: an auto-entrepreneur's project reads the holder's file of the organisation.
  const business = await prisma.finBusiness.findUnique({ where: { id: ctx.business.id }, select: { publicKey: true, name: true, activity: true, aeFormalities: true, activityStartedAt: true, taxId: true, linkedAccountId: true, proAccountRef: true } });
  return { project: { ...project, milestones: full.milestones, projectRisks: full.projectRisks, reviews: full.reviews, obligations: full.obligations, holder: business && isGp01(project, business) ? holderFile(business) : null }, access };
}

function lifecycleView(project, history = []) {
  const phase = project.phase;
  const terminal = phase === 'closed' || phase === 'abandoned';
  const mode = project.dossier?.mode ?? null;
  const next = PHASES.indexOf(phase) >= 0 && phase !== 'closed' ? PHASES[PHASES.indexOf(phase) + 1] : null;
  return {
    id: project.id,
    phase,
    jalon: GATE_OF[phase] ?? null,
    modele: project.dossier?.model ?? null,
    depuis: project.phaseAt ?? null,
    motif: project.phaseNote ?? null,
    avantPause: project.phaseBefore ?? null,
    terminal,
    // The next gate and what is missing to enter it; nothing is offered once the project is over.
    prochaine: next && !terminal ? { phase: next, jalon: GATE_OF[next], manque: missingFor(next, project, null), reserveAuSponsor: SPONSOR_ONLY.has(next) } : null,
    retourPossible: REFUSABLE.has(phase),
    peutSuspendre: ACTIVE.has(phase),
    peutAbandonner: !terminal,
    modeCourt: mode === 'essentiel',
    etapes: PHASES.map((key) => ({ phase: key, jalon: GATE_OF[key], atteinte: PHASES.indexOf(key) <= PHASES.indexOf(phase === 'suspended' || phase === 'blocked' ? project.phaseBefore ?? 'draft' : phase) && phase !== 'abandoned' })),
    historique: history,
    // LAT1: a pause shows the action decided and the date of its next review.
    pause: (phase === 'suspended' || phase === 'blocked') && history[0]?.vers === phase ? { action: history[0].action, prochaineRevue: history[0].prochaineRevue } : null,
    // SOC-F039 / R10: closing or abandoning never deletes a commitment: the obligations still open stay listed, to follow.
    resteASuivre: terminal ? (project.obligations ?? []).map((o) => ({ id: o.id, libelle: o.label, etat: o.state, echeance: o.dueAt, regle: o.ruleKey, periode: o.period })) : [],
    version: project.version,
  };
}

async function historyOf(prisma, ctx, id) {
  const rows = await prisma.finOrganizationJournal.findMany({
    where: { businessId: ctx.business.id, objectType: 'project', objectId: id, action: 'project.phase' },
    orderBy: { createdAt: 'desc' },
    include: { actor: { select: { name: true } } },
    take: 30,
  });
  return rows.map((row) => {
    const d = row.details ?? {};
    return { le: row.createdAt, par: row.actor?.name ?? null, de: d.from ?? null, vers: d.to ?? null, motif: d.note ?? null, action: d.action ?? null, prochaineRevue: d.nextReviewAt ?? null, preuve: d.proofRef ?? null, lecons: d.lessons ?? null, suiviPar: d.remainingOwner ?? null, coutsEngages: d.engaged ?? null, obligationsOuvertes: d.openObligations ?? null };
  });
}

export async function projectLifecycle(prisma, ctx, id) {
  const { project } = await load(prisma, ctx, id);
  return lifecycleView(project, await historyOf(prisma, ctx, id));
}

const todayIso = () => new Date().toISOString().slice(0, 10);

/**
 * One move of the life cycle. `to` is the next gate, the previous one (a refusal), `suspended`, `blocked`,
 * `abandoned`, or the phase the project was in before a pause (resuming).
 */
export async function moveProjectPhase(prisma, ctx, id, body, ifMatch) {
  const { project, access } = await load(prisma, ctx, id);
  need(access, SPONSOR_ONLY.has(body.to) ? 'manage' : 'contribute');
  checkVersion(project, ifMatch);
  const from = project.phase;
  const to = body.to;
  const note = body.note?.trim() || null;
  const extra = { action: body.action?.trim() || null, nextReviewAt: body.nextReviewAt ?? null, proofRef: body.proofRef?.trim() || null, lessons: body.lessons?.trim() || null, remainingOwner: body.remainingOwner?.trim() || null };
  if (from === 'closed' || from === 'abandoned') throw new HttpError(422, 'The project is over; its history stays', { reason: 'projectOver' });
  if (to === from) throw new HttpError(422, 'Already in that phase', { reason: 'samePhase' });
  const reasonNeeded = () => {
    if (!note || note.length < 3) throw new HttpError(422, 'A reason is required', { reason: 'reasonRequired' });
  };
  const data = { phase: to, phaseAt: new Date(), phaseNote: note, phaseBefore: null };

  if (to === 'abandoned') {
    reasonNeeded();
    // LAT2: once approved, the abandon carries its proof (the decision, the letter, the minutes).
    if (project.baselineAt && !extra.proofRef) throw new HttpError(422, 'An approved project is abandoned with its proof', { reason: 'proofRequired' });
  } else if (to === 'suspended' || to === 'blocked') {
    if (!ACTIVE.has(from)) throw new HttpError(422, 'Only an active project can be paused', { reason: 'notActive' });
    reasonNeeded();
    // LAT1: the action decided and the date of the next review.
    if (!extra.action) throw new HttpError(422, 'A pause names its action', { reason: 'actionRequired' });
    if (!extra.nextReviewAt) throw new HttpError(422, 'A pause names its next review', { reason: 'nextReviewRequired' });
    if (extra.nextReviewAt < todayIso()) throw new HttpError(422, 'The next review is not in the past', { reason: 'nextReviewPast' });
    data.phaseBefore = from;
  } else if (from === 'suspended' || from === 'blocked') {
    // Resuming: back to where it was, and only there.
    if (to !== project.phaseBefore) throw new HttpError(422, 'A paused project resumes where it was', { reason: 'resumeWhereItWas', phase: project.phaseBefore });
  } else if (PHASES.indexOf(to) >= 0 && PHASES.indexOf(to) < PHASES.indexOf(from)) {
    // A refusal goes back to the previous gate, with its reason; never further.
    if (!REFUSABLE.has(from) || PHASES.indexOf(to) !== PHASES.indexOf(from) - 1) throw new HttpError(422, 'A refusal goes back one gate', { reason: 'backOneGate' });
    reasonNeeded();
  } else {
    const gates = crossed(from, to, project.dossier?.mode);
    if (!gates) throw new HttpError(422, 'The gates are crossed in order', { reason: 'inOrder' });
    const missing = [...new Set(gates.flatMap((gate) => missingFor(gate, project, note, extra)))];
    if (missing.length > 0) throw new HttpError(422, 'A requirement of the gate is missing', { reason: 'gateRequirements', missing });
    // The sponsor's gates inside a jump are the sponsor's too.
    if (gates.some((gate) => SPONSOR_ONLY.has(gate))) need(access, 'manage');
    // The approval freezes the charter, the budget and the milestones: the baseline.
    if (gates.includes('approved')) {
      data.baseline = baselineOf(project);
      data.baselineAt = new Date();
    }
  }
  // The auto-entrepreneur is its own sponsor: only the holder opens, closes or abandons.
  if (ctx.business.publicKey === 'PUB-02' && (SPONSOR_ONLY.has(to) || (data.baselineAt && true)) && ctx.member.role !== 'owner') {
    throw new HttpError(403, 'Only the holder decides this for an auto-entrepreneur', { reason: 'holderOnly' });
  }
  if (STATUS_OF[to]) data.status = STATUS_OF[to];
  // V2-F: the SWOT is revised at J2 and at J6 (and at the approval): the revision is stamped in the file.
  if ((to === 'validating' || to === 'closed' || data.baseline) && project.dossier) {
    data.dossier = { ...project.dossier, swotRevision: [...(project.dossier.swotRevision ?? []), { phase: to, at: new Date().toISOString() }].slice(-10) };
  }

  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessProject.updateMany({ where: { id, version: project.version }, data: { ...data, version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
    // LAT2 / J6: what the project had engaged and what stays open, recorded with the move (nothing is deleted).
    const ending = to === 'abandoned' || to === 'closed';
    const view = ending ? projectView({ project, expenses: project.expenses ?? [], milestones: project.milestones, documents: project.costCenter?.documents ?? [] }) : null;
    const kept = Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== null));
    const facts = ending ? { engaged: { realise: view.realise?.resultat ?? null, engage: view.engage ?? null, paye: view.paye ?? null }, openObligations: (project.obligations ?? []).length } : {};
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.phase', objectType: 'project', objectId: id, details: { from, to, note, ...kept, ...facts } });
    const next = await tx.finBusinessProject.findUnique({ where: { id }, include });
    return lifecycleView({ ...project, ...next }, await historyOf(tx, ctx, id));
  });
}
