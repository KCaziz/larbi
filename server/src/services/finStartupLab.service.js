import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { createNotification } from './finNotification.service.js';

/**
 * R56-11 (test.txt, section ECR) — the four startup screens of the learning loop:
 *   ECR-0054 « Segments et profils clients », ECR-0056 « Entretiens et expériences », ECR-0065 « Acquisition et rétention »,
 *   ECR-0071 « Décisions et expériences » (PUB-03, PUB-04).
 *
 * What the workbook says, and what this does with it:
 *   - segments: « taille de marché non inférée sans source » — a size with no source is shown as declared, never as a
 *     market figure; the concentration is the share of the largest declared size, indicative only; a segment with no
 *     interview or experiment raises a reminder;
 *   - experiments: « validation selon critère préenregistré » — the criterion is required when the test is recorded (and
 *     cannot be changed once a result is in), the result is compared with the target only when both numbers exist; no
 *     verbatim is read automatically; participants cannot be negative; a decision needs a result or an observation;
 *   - acquisition: CAC = marketing spent / new paying clients (null when there is none — never 0), attrition = lost / clients
 *     at the start (null when there are none); a cohort that loses more clients than it had is rejected (422); a CAC above the
 *     estimated margin per client raises a prudent alert;
 *   - decisions: tied to the evidence (the experiment) and to the next milestone; a decision with no trace of a test is
 *     flagged; an open decision past its target date, or tied to a milestone that is late, is flagged.
 * Nothing here invents a threshold of the law; the figures are the organisation's own.
 */

export const METHODS = ['entretien', 'enquete', 'prototype', 'test_prix', 'autre'];
export const DECISIONS = ['poursuivre', 'modifier', 'arreter'];
export const MAX_ROWS = 500;
const CONCENTRATION_HIGH = 0.7;
const CONCENTRATION_MEDIUM = 0.5;

const day = (value) => (value ? new Date(`${value}T00:00:00.000Z`) : null);
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const round = (n, digits = 2) => (n === null || n === undefined ? null : Math.round(n * 10 ** digits) / 10 ** digits);

const own = async (model, id, businessId, reason) => {
  const row = await model.findFirst({ where: { id, businessId } });
  if (!row) throw new HttpError(404, 'Not found', { reason });
  return row;
};

const experimentOutcome = (e) => {
  if (e.target === null || e.target === undefined) return e.measured === null || e.measured === undefined ? null : 'noTarget';
  if (e.measured === null || e.measured === undefined) return null;
  return e.measured >= e.target ? 'reached' : 'notReached';
};

function segmentStatus(experiments) {
  if (!experiments.length) return 'toValidate';
  const decided = experiments.filter((e) => e.decision);
  const last = decided.sort((a, b) => iso(b.heldAt).localeCompare(iso(a.heldAt)))[0];
  if (!last) return 'inProgress';
  return last.decision === 'arreter' ? 'dropped' : last.decision === 'poursuivre' && experimentOutcome(last) === 'reached' ? 'validated' : 'inProgress';
}

function concentration(segments) {
  const sized = segments.filter((s) => s.size > 0);
  if (!sized.length) return null;
  const total = sized.reduce((sum, s) => sum + s.size, 0);
  const share = Math.max(...sized.map((s) => s.size)) / total;
  const level = sized.length === 1 ? 'single' : share > CONCENTRATION_HIGH ? 'high' : share > CONCENTRATION_MEDIUM ? 'medium' : 'low';
  return { niveau: level, partMax: round(share, 4), segments: sized.length };
}

export function acquisitionRow(a) {
  const cac = a.newPayers > 0 ? a.marketingBudget / a.newPayers : null;
  const churn = a.clientsStart > 0 ? a.clientsLost / a.clientsStart : null;
  return {
    id: a.id,
    periode: a.period,
    canal: a.channel,
    budget: a.marketingBudget,
    nouveauxPayants: a.newPayers,
    clientsDebut: a.clientsStart,
    clientsPerdus: a.clientsLost,
    margeClient: a.clientMargin,
    cac: round(cac),
    attrition: round(churn, 4),
    retention: churn === null ? null : round(1 - churn, 4),
    alerteCac: cac !== null && a.clientMargin !== null && a.clientMargin !== undefined && cac > a.clientMargin,
  };
}

/** Totals of a group of acquisition rows: the CAC and the attrition of the whole, never the mean of the means. */
function acquisitionTotals(rows) {
  const budget = rows.reduce((s, r) => s + r.marketingBudget, 0);
  const payers = rows.reduce((s, r) => s + r.newPayers, 0);
  const start = rows.reduce((s, r) => s + r.clientsStart, 0);
  const lost = rows.reduce((s, r) => s + r.clientsLost, 0);
  return { budget, nouveauxPayants: payers, clientsDebut: start, clientsPerdus: lost, cac: payers > 0 ? round(budget / payers) : null, attrition: start > 0 ? round(lost / start, 4) : null, retention: start > 0 ? round(1 - lost / start, 4) : null };
}

// TST-00103 (24/12): the main indicator follows the model. A SaaS measures its retention; another model picks
// another one. Default rules, to be confirmed: the list and the default of each model are ours.
export const STARTUP_MODELS = ['saas', 'marketplace', 'vente', 'service', 'hardware'];
export const MAIN_INDICATORS = { saas: ['retention'], marketplace: ['cacMarge', 'validation'], vente: ['cacMarge', 'validation'], service: ['validation', 'cacMarge'], hardware: ['validation', 'cacMarge'] };
export function mainIndicator(model, chosen, lab) {
  if (!STARTUP_MODELS.includes(model)) return null;
  const allowed = MAIN_INDICATORS[model];
  const cle = allowed.includes(chosen) ? chosen : allowed[0];
  const total = lab.acquisition.total;
  const tested = lab.experiences.atteintes + lab.experiences.nonAtteintes;
  const margins = lab.acquisition.lignes.filter((r) => r.margeClient !== null && r.margeClient !== undefined);
  const avgMargin = margins.length ? margins.reduce((a, r) => a + r.margeClient, 0) / margins.length : null;
  const valeur =
    cle === 'retention' ? (total?.retention ?? null)
    : cle === 'validation' ? (tested > 0 ? round(lab.experiences.atteintes / tested, 4) : null)
    : total?.cac && avgMargin !== null ? round(avgMargin / total.cac, 2) : null;
  return { modele: model, cle, valeur, possibles: allowed, regle: 'default' };
}

export async function startupLab(prisma, { business }, query = {}) {
  const businessId = business.id;
  const today = iso(new Date());
  const [segments, experiments, acquisitions, decisions, milestones] = await Promise.all([
    prisma.finStartupSegment.findMany({ where: { businessId }, orderBy: { createdAt: 'asc' }, take: MAX_ROWS }),
    prisma.finStartupExperiment.findMany({ where: { businessId }, orderBy: [{ heldAt: 'desc' }, { createdAt: 'desc' }], take: MAX_ROWS }),
    prisma.finStartupAcquisition.findMany({ where: { businessId }, orderBy: [{ period: 'asc' }, { channel: 'asc' }], take: MAX_ROWS }),
    prisma.finStartupDecision.findMany({ where: { businessId }, orderBy: [{ status: 'desc' }, { createdAt: 'desc' }], take: MAX_ROWS }),
    prisma.finBusinessMilestone.findMany({ where: { businessId } }),
  ]);
  const byId = new Map(experiments.map((e) => [e.id, e]));
  const milestoneById = new Map(milestones.map((m) => [m.id, m]));
  const segmentName = new Map(segments.map((s) => [s.id, s.name]));

  const segmentRows = segments.map((s) => {
    const tests = experiments.filter((e) => e.segmentId === s.id);
    return {
      id: s.id,
      nom: s.name,
      taille: s.size,
      sourceTaille: s.sizeSource,
      // « marqué déclaratif »: a size with no source is the founder's word, nothing more.
      declaratif: s.size !== null && !s.sizeSource,
      besoins: s.needs,
      canal: s.channel,
      tests: tests.length,
      statut: segmentStatus(tests),
      sansEntretien: tests.length === 0,
    };
  });

  const experimentRows = experiments.map((e) => ({
    id: e.id,
    segmentId: e.segmentId,
    segment: e.segmentId ? (segmentName.get(e.segmentId) ?? null) : null,
    hypothesisId: e.hypothesisId,
    methode: e.method,
    participants: e.participants,
    critere: e.criterion,
    cible: e.target,
    mesure: e.measured,
    resultat: experimentOutcome(e),
    observations: e.observations,
    preuveId: e.proofDocumentId,
    cout: e.cost,
    date: iso(e.heldAt),
    decision: e.decision,
  }));

  const decisionRows = decisions.map((d) => {
    const test = d.experimentId ? byId.get(d.experimentId) : null;
    const milestone = d.milestoneId ? milestoneById.get(d.milestoneId) : null;
    return {
      id: d.id,
      decision: d.decision,
      responsable: d.owner,
      echeance: iso(d.targetDate),
      statut: d.status,
      cloture: d.closedAt,
      noteCloture: d.closeNote,
      experimentId: d.experimentId,
      experience: test ? { critere: test.criterion, resultat: experimentOutcome(test), date: iso(test.heldAt) } : null,
      milestoneId: d.milestoneId,
      jalon: milestone ? { libelle: milestone.label, echeance: iso(milestone.dueDate), atteint: Boolean(milestone.doneAt) } : null,
      sansTrace: !d.experimentId,
      enRetard: d.status === 'open' && d.targetDate ? iso(d.targetDate) < today : false,
      jalonNonAtteint: Boolean(milestone && !milestone.doneAt && milestone.dueDate && iso(milestone.dueDate) < today),
    };
  });

  const channels = [...new Set(acquisitions.map((a) => a.channel))].sort();
  const periods = [...new Set(acquisitions.map((a) => a.period))].sort();
  const rows = acquisitions.map(acquisitionRow);

  const lab = {
    segments: { lignes: segmentRows, concentration: concentration(segments), sansEntretien: segmentRows.filter((s) => s.sansEntretien).length },
    experiences: {
      lignes: experimentRows,
      atteintes: experimentRows.filter((e) => e.resultat === 'reached').length,
      nonAtteintes: experimentRows.filter((e) => e.resultat === 'notReached').length,
      cout: round(experiments.reduce((s, e) => s + (e.cost ?? 0), 0)),
    },
    acquisition: {
      lignes: rows,
      parCanal: channels.map((canal) => ({ canal, ...acquisitionTotals(acquisitions.filter((a) => a.channel === canal)) })),
      cohortes: periods.map((periode) => ({ periode, ...acquisitionTotals(acquisitions.filter((a) => a.period === periode)) })),
      total: acquisitions.length ? acquisitionTotals(acquisitions) : null,
      alertes: rows.filter((r) => r.alerteCac).length,
    },
    decisions: {
      lignes: decisionRows,
      ouvertes: decisionRows.filter((d) => d.statut === 'open').length,
      sansTrace: decisionRows.filter((d) => d.sansTrace).length,
      coutTeste: round(experiments.reduce((s, e) => s + (e.cost ?? 0), 0)),
    },
    options: { experiences: experimentRows.map((e) => ({ id: e.id, libelle: `${e.date} · ${e.critere}` })), jalons: milestones.map((m) => ({ id: m.id, libelle: m.label })) },
  };
  return { ...lab, indicateurPrincipal: mainIndicator(query.modele, query.indicateur, lab), modeles: STARTUP_MODELS };
}

// ---- segments (ECR-0054) ----
export async function createSegment(prisma, ctx, body) {
  if ((await prisma.finStartupSegment.count({ where: { businessId: ctx.business.id } })) >= MAX_ROWS) throw new HttpError(409, 'Too many segments', { reason: 'limitReached' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finStartupSegment.create({ data: { businessId: ctx.business.id, name: body.name, size: body.size ?? null, sizeSource: body.sizeSource ?? null, needs: body.needs ?? null, channel: body.channel ?? null } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'startupLab.segmentAdded', objectType: 'startupSegment', objectId: row.id });
    return row.id;
  });
}

export async function updateSegment(prisma, ctx, id, body) {
  await own(prisma.finStartupSegment, id, ctx.business.id, 'segmentNotFound');
  await prisma.$transaction(async (tx) => {
    await tx.finStartupSegment.update({ where: { id }, data: body });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'startupLab.segmentUpdated', objectType: 'startupSegment', objectId: id, details: { fields: Object.keys(body) } });
  });
}

export async function deleteSegment(prisma, ctx, id) {
  await own(prisma.finStartupSegment, id, ctx.business.id, 'segmentNotFound');
  await prisma.$transaction(async (tx) => {
    // The tests of this segment stay as evidence; they simply lose the link.
    await tx.finStartupExperiment.updateMany({ where: { businessId: ctx.business.id, segmentId: id }, data: { segmentId: null } });
    await tx.finStartupSegment.delete({ where: { id } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'startupLab.segmentDeleted', objectType: 'startupSegment', objectId: id });
  });
}

// ---- experiments (ECR-0056) ----
async function checkExperimentLinks(prisma, businessId, body) {
  if (body.segmentId) await own(prisma.finStartupSegment, body.segmentId, businessId, 'segmentNotFound');
  if (body.hypothesisId) await own(prisma.finBusinessHypothesis, body.hypothesisId, businessId, 'hypothesisNotFound');
  if (body.proofDocumentId) {
    const doc = await prisma.finBusinessVaultDoc.findFirst({ where: { id: body.proofDocumentId, businessId, status: 'actif' }, select: { id: true } });
    if (!doc) throw new HttpError(404, 'Proof document not found', { reason: 'proofNotFound' });
  }
}

const needsEvidence = (merged) => merged.decision && (merged.measured === null || merged.measured === undefined) && !merged.observations;

// ECR-0056 « critère atteint ou non : notification aux fondateurs »: sent once, when the first result of a test is recorded,
// to the owner and the finance managers other than the person who recorded it.
async function notifyResult(prisma, ctx, row) {
  const outcome = experimentOutcome(row);
  if (outcome === null || outcome === 'noTarget') return;
  const people = await prisma.finOrganizationMember.findMany({ where: { businessId: ctx.business.id, status: 'active', role: { in: ['owner', 'finance_manager'] }, userId: { not: null } }, select: { userId: true } });
  for (const { userId } of people) {
    if (userId === ctx.member.userId) continue;
    await createNotification(prisma, userId, { type: 'experiment_result', params: { organisation: ctx.business.name, criterion: String(row.criterion).slice(0, 120), reached: outcome === 'reached' }, link: '/entreprise', referenceId: row.id });
  }
}

export async function createExperiment(prisma, ctx, body) {
  await checkExperimentLinks(prisma, ctx.business.id, body);
  if (needsEvidence({ ...body, measured: body.measured ?? null })) throw new HttpError(422, 'A decision needs a result or an observation', { reason: 'evidenceRequired' });
  if ((await prisma.finStartupExperiment.count({ where: { businessId: ctx.business.id } })) >= MAX_ROWS) throw new HttpError(409, 'Too many experiments', { reason: 'limitReached' });
  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.finStartupExperiment.create({
      data: {
        businessId: ctx.business.id,
        segmentId: body.segmentId ?? null,
        hypothesisId: body.hypothesisId ?? null,
        method: body.method,
        participants: body.participants,
        criterion: body.criterion,
        target: body.target ?? null,
        measured: body.measured ?? null,
        observations: body.observations ?? null,
        proofDocumentId: body.proofDocumentId ?? null,
        cost: body.cost ?? null,
        heldAt: day(body.heldAt),
        decision: body.decision ?? null,
      },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'startupLab.experimentAdded', objectType: 'startupExperiment', objectId: row.id, details: { method: row.method } });
    return row;
  });
  await notifyResult(prisma, ctx, created);
  return created.id;
}

export async function updateExperiment(prisma, ctx, id, body) {
  const row = await own(prisma.finStartupExperiment, id, ctx.business.id, 'experimentNotFound');
  await checkExperimentLinks(prisma, ctx.business.id, body);
  // The criterion is pre-registered: once a result is in, it cannot be moved to fit the result.
  const resultIn = row.measured !== null || row.decision !== null;
  if (resultIn && ((body.criterion !== undefined && body.criterion !== row.criterion) || (body.target !== undefined && body.target !== row.target))) {
    throw new HttpError(409, 'The criterion is fixed once a result is recorded', { reason: 'criterionLocked' });
  }
  const merged = { ...row, ...body };
  if (needsEvidence(merged)) throw new HttpError(422, 'A decision needs a result or an observation', { reason: 'evidenceRequired' });
  const data = { ...body, ...(body.heldAt ? { heldAt: day(body.heldAt) } : {}) };
  await prisma.$transaction(async (tx) => {
    await tx.finStartupExperiment.update({ where: { id }, data });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'startupLab.experimentUpdated', objectType: 'startupExperiment', objectId: id, details: { fields: Object.keys(body) } });
  });
  if (row.measured === null && body.measured !== undefined && body.measured !== null) await notifyResult(prisma, ctx, { ...row, ...data });
}

export async function deleteExperiment(prisma, ctx, id) {
  await own(prisma.finStartupExperiment, id, ctx.business.id, 'experimentNotFound');
  await prisma.$transaction(async (tx) => {
    await tx.finStartupDecision.updateMany({ where: { businessId: ctx.business.id, experimentId: id }, data: { experimentId: null } });
    await tx.finStartupExperiment.delete({ where: { id } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'startupLab.experimentDeleted', objectType: 'startupExperiment', objectId: id });
  });
}

// ---- acquisition (ECR-0065) ----
export async function saveAcquisition(prisma, ctx, body) {
  // « Cohorte incohérente : rejet »: nobody loses more clients than the cohort had.
  if (body.clientsLost > body.clientsStart) throw new HttpError(422, 'More clients lost than at the start', { reason: 'cohortInconsistent' });
  const key = { businessId_period_channel: { businessId: ctx.business.id, period: body.period, channel: body.channel } };
  const data = { marketingBudget: body.marketingBudget, newPayers: body.newPayers, clientsStart: body.clientsStart, clientsLost: body.clientsLost, clientMargin: body.clientMargin ?? null };
  return prisma.$transaction(async (tx) => {
    const row = await tx.finStartupAcquisition.upsert({ where: key, create: { businessId: ctx.business.id, period: body.period, channel: body.channel, ...data }, update: data });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'startupLab.acquisitionSaved', objectType: 'startupAcquisition', objectId: row.id, details: { period: body.period, channel: body.channel } });
    return acquisitionRow(row);
  });
}

export async function deleteAcquisition(prisma, ctx, id) {
  await own(prisma.finStartupAcquisition, id, ctx.business.id, 'acquisitionNotFound');
  await prisma.$transaction(async (tx) => {
    await tx.finStartupAcquisition.delete({ where: { id } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'startupLab.acquisitionDeleted', objectType: 'startupAcquisition', objectId: id });
  });
}

// ---- decisions (ECR-0071) ----
// ECR-0071 « jalon non atteint : notification »: a decision tied to a milestone that is past its date and not reached tells the owner
// and the finance managers (other than the person who recorded it), once per decision.
async function notifyMissedMilestone(prisma, ctx, decisionId, milestoneId) {
  if (!milestoneId) return;
  const milestone = await prisma.finBusinessMilestone.findFirst({ where: { id: milestoneId, businessId: ctx.business.id } });
  if (!milestone || milestone.doneAt || !milestone.dueDate || new Date(milestone.dueDate) >= new Date()) return;
  const people = await prisma.finOrganizationMember.findMany({ where: { businessId: ctx.business.id, status: 'active', role: { in: ['owner', 'finance_manager'] }, userId: { not: null } }, select: { userId: true } });
  for (const { userId } of people) {
    if (userId === ctx.member.userId) continue;
    await createNotification(prisma, userId, { type: 'milestone_missed', params: { organisation: ctx.business.name, milestone: String(milestone.label).slice(0, 120), date: new Date(milestone.dueDate).toISOString().slice(0, 10) }, link: '/entreprise', referenceId: decisionId });
  }
}

export async function createDecision(prisma, ctx, body) {
  if (body.experimentId) await own(prisma.finStartupExperiment, body.experimentId, ctx.business.id, 'experimentNotFound');
  if (body.milestoneId) await own(prisma.finBusinessMilestone, body.milestoneId, ctx.business.id, 'milestoneNotFound');
  if ((await prisma.finStartupDecision.count({ where: { businessId: ctx.business.id } })) >= MAX_ROWS) throw new HttpError(409, 'Too many decisions', { reason: 'limitReached' });
  const id = await prisma.$transaction(async (tx) => {
    const row = await tx.finStartupDecision.create({ data: { businessId: ctx.business.id, experimentId: body.experimentId ?? null, milestoneId: body.milestoneId ?? null, decision: body.decision, owner: body.owner, targetDate: day(body.targetDate) } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'startupLab.decisionAdded', objectType: 'startupDecision', objectId: row.id, details: { traced: Boolean(body.experimentId) } });
    return row.id;
  });
  await notifyMissedMilestone(prisma, ctx, id, body.milestoneId);
  return id;
}

export async function updateDecision(prisma, ctx, id, body) {
  const row = await own(prisma.finStartupDecision, id, ctx.business.id, 'decisionNotFound');
  if (body.experimentId) await own(prisma.finStartupExperiment, body.experimentId, ctx.business.id, 'experimentNotFound');
  if (body.milestoneId) await own(prisma.finBusinessMilestone, body.milestoneId, ctx.business.id, 'milestoneNotFound');
  if (row.status === 'closed' && body.status !== 'open') throw new HttpError(409, 'This decision is closed', { reason: 'decisionClosed' });
  const { status, closeNote, targetDate, ...rest } = body;
  const data = { ...rest, ...(targetDate !== undefined ? { targetDate: day(targetDate) } : {}) };
  if (status === 'closed') {
    if (!closeNote) throw new HttpError(422, 'Say how the decision ended', { reason: 'closeNoteRequired' });
    Object.assign(data, { status: 'closed', closedAt: new Date(), closeNote });
  } else if (status === 'open') Object.assign(data, { status: 'open', closedAt: null, closeNote: null });
  await prisma.$transaction(async (tx) => {
    await tx.finStartupDecision.update({ where: { id }, data });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: status === 'closed' ? 'startupLab.decisionClosed' : 'startupLab.decisionUpdated', objectType: 'startupDecision', objectId: id });
  });
  if (body.milestoneId) await notifyMissedMilestone(prisma, ctx, id, body.milestoneId);
}

export async function deleteDecision(prisma, ctx, id) {
  await own(prisma.finStartupDecision, id, ctx.business.id, 'decisionNotFound');
  await prisma.$transaction(async (tx) => {
    await tx.finStartupDecision.delete({ where: { id } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'startupLab.decisionDeleted', objectType: 'startupDecision', objectId: id });
  });
}
