import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { operationKindsFor } from '../constants/finTrade.js';
import {
  AXIS_KEYS,
  EXTERNAL_STATES,
  FILE_FUNCTIONS,
  IMPORT_CIRCUITS,
  MILESTONES,
  SERVICE_CIRCUITS,
  TRADE_AXES,
  VERIFY_ROLES,
  checklistFor,
  circuitsFor,
  functionsFor,
  CHECKLIST_TEMPLATE,
} from '../constants/tradePro.js';
import { ratio } from '../utils/tradeCalc.js';
import { baseView, prerequisitesOf } from './tradeBase.service.js';
import { moneyView } from './tradeMoney.service.js';
import { commitView } from './tradeCommit.service.js';
import { closeView, closingOf, incidentOnMove } from './tradeClose.service.js';
import { timelineView } from './tradeTimeline.service.js';

/**
 * plan.txt lot L0 (2026-12-24): the international-trade file of an operation (cahier « Paiements, Garanties et Commerce
 * International », SOC-F002, F012 to F015, F020, F022, F024).
 *   - the qualification routes an import or an export to its circuit and sets its nine axes and its checklist; a special
 *     regime (hydrocarbons, capital) is out of the circuit, a micro-importation keeps its own module (SOC-F014);
 *   - an axis moves only along the cahier's transitions; a move that records the bank's, the tax office's or the customs'
 *     decision states its external reference and its proof in the vault — nothing is ever made up here (plan D2);
 *   - an import of goods is not shipped before its domiciliation is stamped or dispensed (SOC-F010, REG-01);
 *   - a task is done by one person with its proof and checked by ANOTHER (SOC-F020); a conditional task may be set aside
 *     with its reason, the others stay applicable (CAL-061); progress is checked tasks over applicable ones, and 100 % never
 *     closes a file alone (plan D10);
 *   - every move is kept (fin_trade_transitions) and written in the organisation's journal.
 */
const DAY = 86_400_000;
const ALERT_TIERS = [30, 15, 7, 1, 0];
export const CLOCK_KINDS = ['presentation', 'expiry', 'shipment', 'repatriation', 'bill_due', 'guarantee_expiry', 'claim', 'clearance', 'tax', 'contract'];
const ENDED_OPERATIONS = ['closed', 'cancelled'];
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const dayOf = (text) => (text ? new Date(`${text}T00:00:00.000Z`) : null);
const userOf = (ctx) => ctx.member?.userId ?? null;

export async function operationOf(prisma, ctx, id) {
  const operation = await prisma.finBusinessOperation.findFirst({ where: { id, businessId: ctx.business.id, kind: { in: operationKindsFor(ctx.business.publicKey) } } });
  if (!operation) throw new HttpError(404, 'Operation not found', { reason: 'operationNotFound' });
  return operation;
}

export async function qualifiedOperation(prisma, ctx, id) {
  const operation = await operationOf(prisma, ctx, id);
  if (!operation.circuit) throw new HttpError(409, 'The file is not qualified yet', { reason: 'fileNotQualified' });
  return operation;
}

// A proof is a document of this organisation's vault, still in force.
export async function checkProof(prisma, ctx, proofDocId) {
  if (!proofDocId) return;
  const doc = await prisma.finBusinessVaultDoc.findFirst({ where: { id: proofDocId, businessId: ctx.business.id }, select: { status: true } });
  if (!doc) throw new HttpError(422, 'The proof is not a document of this organisation', { reason: 'proofNotFound' });
  if (doc.status !== 'actif') throw new HttpError(422, 'The proof was revoked', { reason: 'proofRevoked' });
}

const startOf = (axis, circuit) => {
  if (axis === 'tax' && !IMPORT_CIRCUITS.includes(circuit)) return 'not_applicable'; // REG-09: no domiciliation tax on an export.
  if (axis === 'realisation') return 'planned';
  return TRADE_AXES[axis].start;
};

/** The tier of an alert for a limit (J-30, J-15, J-7, J-1, J0), or « late » past it, or null when it is further. */
export function alertTier(dueAt, now = new Date()) {
  const left = Math.round((dayOf(iso(dueAt)) - dayOf(iso(now))) / DAY);
  if (left < 0) return { left, tier: 'late' };
  const tier = [...ALERT_TIERS].reverse().find((t) => left <= t);
  return { left, tier: tier === undefined ? null : `J-${tier}`.replace('J-0', 'J0') };
}

// ---- the qualification -----------------------------------------------------------------------------------------------

export async function qualifyFile(prisma, ctx, operationId, body) {
  const operation = await operationOf(prisma, ctx, operationId);
  if (operation.kind === 'micro_import') throw new HttpError(422, 'A micro-importation keeps its own module', { reason: 'microImportOwnModule' });
  if (ENDED_OPERATIONS.includes(operation.status)) throw new HttpError(409, 'A closed or cancelled operation is not changed', { reason: 'operationClosed' });
  if (body.specialRegime && body.specialRegime !== 'none') throw new HttpError(422, 'This regime is outside the circuits: to handle with the bank', { reason: 'specialRegimeOutOfCircuit' });
  if (!circuitsFor(operation.kind, body.nature).includes(body.circuit)) throw new HttpError(422, 'This circuit does not fit the operation', { reason: 'circuitNotForOperation', allowed: circuitsFor(operation.kind, body.nature) });
  if (operation.circuit) {
    const started = await prisma.finTradeChecklistItem.count({ where: { operationId, status: { not: 'todo' } } });
    const moved = await prisma.finTradeTransition.count({ where: { operationId, axis: { not: 'file' } } });
    if (started > 0 || moved > 0) throw new HttpError(409, 'The file has started: its circuit no longer changes', { reason: 'fileAlreadyStarted' });
  }
  const userId = userOf(ctx);
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessOperation.update({
      where: { id: operationId },
      data: { nature: body.nature, circuit: body.circuit, specialRegime: 'none', resale: body.resale ?? null, bankName: body.bankName ?? null, bankBranch: body.bankBranch ?? null, qualifiedAt: new Date(), version: { increment: 1 } },
    });
    // A new qualification starts the file over: its axes and its (untouched) checklist follow the new circuit.
    await tx.finTradeAxisState.deleteMany({ where: { operationId } });
    await tx.finTradeChecklistItem.deleteMany({ where: { operationId } });
    await tx.finTradeAxisState.createMany({ data: AXIS_KEYS.map((axis) => ({ operationId, axis, state: axis === 'file' ? 'qualified' : startOf(axis, body.circuit) })) });
    await tx.finTradeChecklistItem.createMany({ data: checklistFor(body.circuit).map((task) => ({ operationId, code: task.code, part: task.part, milestone: task.milestone, conditional: task.conditional })) });
    await tx.finTradeTransition.create({ data: { operationId, axis: 'file', fromState: 'draft', toState: 'qualified', actorId: userId, reason: `${operation.kind} · ${body.nature} · ${body.circuit}` } });
    await journal(tx, { businessId: ctx.business.id, actorId: userId, action: 'tradeFile.qualified', objectType: 'operation', objectId: operationId, details: { circuit: body.circuit, nature: body.nature, again: Boolean(operation.circuit) } });
  });
  return getFile(prisma, ctx, operationId);
}

// ---- the file --------------------------------------------------------------------------------------------------------

const taskView = (row) => {
  const model = CHECKLIST_TEMPLATE.find((t) => t.code === row.code);
  return {
    id: row.id, code: row.code, partie: row.part, jalon: row.milestone, conditionnelle: row.conditional, acteurs: model?.actors ?? [], statut: row.status,
    motifSansObjet: row.naReason, prevuLe: iso(row.plannedAt), faitLe: row.doneAt, preparePar: row.preparedById, verifiePar: row.verifiedById, verifieLe: row.verifiedAt,
    preuve: row.proofDocId, referencePreuve: row.proofRef, note: row.note, version: row.version,
  };
};

export function progressOf(tasks) {
  const applicable = tasks.filter((t) => t.statut !== 'na');
  const verified = applicable.filter((t) => t.statut === 'verified').length;
  return { verifiees: verified, applicables: applicable.length, sansObjet: tasks.length - applicable.length, taux: ratio(verified, applicable.length) };
}

// The « Journal des jalons »: planned (the earliest planned task), done when every applicable task of it is checked.
function milestonesOf(tasks) {
  return MILESTONES.map((key) => {
    const own = tasks.filter((t) => t.jalon === key);
    if (own.length === 0) return { jalon: key, statut: 'not_applicable', prevuLe: null, realiseLe: null };
    const applicable = own.filter((t) => t.statut !== 'na');
    const planned = own.map((t) => t.prevuLe).filter(Boolean).sort()[0] ?? null;
    const done = applicable.length > 0 && applicable.every((t) => t.statut === 'verified');
    const started = own.some((t) => t.statut !== 'todo');
    const doneAt = done ? applicable.map((t) => iso(t.verifieLe)).sort().at(-1) : null;
    return { jalon: key, statut: applicable.length === 0 ? 'not_applicable' : done ? 'done' : started ? 'in_progress' : 'todo', prevuLe: planned, realiseLe: doneAt, taches: own.length };
  });
}

export async function getFile(prisma, ctx, operationId, now = new Date()) {
  const operation = await operationOf(prisma, ctx, operationId);
  const [axes, tasks, members, clocks, transitions] = await Promise.all([
    prisma.finTradeAxisState.findMany({ where: { operationId } }),
    prisma.finTradeChecklistItem.findMany({ where: { operationId } }),
    prisma.finTradeMember.findMany({ where: { operationId }, orderBy: { createdAt: 'asc' } }),
    prisma.finTradeClock.findMany({ where: { operationId }, orderBy: { dueAt: 'asc' } }),
    prisma.finTradeTransition.findMany({ where: { operationId }, orderBy: { createdAt: 'desc' }, take: 100 }),
  ]);
  const order = new Map(CHECKLIST_TEMPLATE.map((t, i) => [t.code, i]));
  const taches = tasks.sort((a, b) => order.get(a.code) - order.get(b.code)).map(taskView);
  const people = members.length ? await prisma.user.findMany({ where: { id: { in: [...new Set(members.map((m) => m.userId))] } }, select: { id: true, name: true, email: true } }) : [];
  const nameOf = (id) => {
    const u = people.find((p) => p.id === id);
    return u ? u.name || u.email : null;
  };
  return {
    operation: { id: operation.id, reference: operation.reference, libelle: operation.label, sens: operation.kind, pays: operation.country, devise: operation.currency, incoterm: operation.incoterm, statut: operation.status, version: operation.version },
    qualification: operation.circuit
      ? { nature: operation.nature, circuit: operation.circuit, revente: operation.resale, banque: operation.bankName, agence: operation.bankBranch, qualifieLe: operation.qualifiedAt }
      : null,
    // What the qualification may choose for this operation (sheet Orientation).
    circuitsPossibles: operation.kind === 'micro_import' ? null : { goods: circuitsFor(operation.kind, 'goods'), services: circuitsFor(operation.kind, 'services') },
    axes: AXIS_KEYS.map((axis) => {
      const row = axes.find((a) => a.axis === axis);
      return row ? { axe: axis, etat: row.state, depuis: row.since, version: row.version, suivants: TRADE_AXES[axis].next[row.state] ?? [], externes: EXTERNAL_STATES[axis] ?? [] } : { axe: axis, etat: null, depuis: null, version: null, suivants: [], externes: [] };
    }),
    taches,
    avancement: progressOf(taches),
    jalons: milestonesOf(taches),
    membres: members.map((m) => ({ id: m.id, utilisateur: m.userId, nom: nameOf(m.userId), fonction: m.function })),
    echeances: clocks.map((c) => ({ id: c.id, nature: c.kind, echeance: iso(c.dueAt), source: c.sourceRef, regle: c.ruleKey, close: Boolean(c.closedAt), ...(c.closedAt ? { left: null, tier: null } : alertTier(c.dueAt, now)) })),
    ...(await baseView(prisma, ctx, operation)),
    ...(operation.circuit ? { argent: await moneyView(prisma, ctx, operation), engagements: await commitView(prisma, ctx, operation), ...(await closeView(prisma, ctx, operation)) } : {}),
    // R61-22: the sheet « Chronogrammes », weeks J0 to S8 from the qualification of the file.
    chronogramme: await timelineView(prisma, operation, now),
    historique: transitions.map((h) => ({ axe: h.axis, de: h.fromState, vers: h.toState, par: h.actorId, motif: h.reason, reference: h.externalRef, preuve: h.proofDocId, le: h.createdAt })),
  };
}

// ---- the axes --------------------------------------------------------------------------------------------------------

async function guard(tx, operation, axis, to) {
  const states = Object.fromEntries((await tx.finTradeAxisState.findMany({ where: { operationId: operation.id } })).map((a) => [a.axis, a.state]));
  // Lot L1 (SOC-F001 to F009): a domiciliation is asked for (or its waiver recorded) once the common base is complete.
  if (axis === 'domiciliation' && ['requested', 'dispensed'].includes(to)) {
    const missing = await prerequisitesOf(tx, operation, states);
    if (missing.length > 0) throw new HttpError(409, 'The common base of the file is not complete', { reason: 'prerequisitesMissing', missing });
  }
  // SOC-F010, REG-01: an import of goods leaves only once its domiciliation is stamped or dispensed.
  if (axis === 'realisation' && to === 'shipped' && IMPORT_CIRCUITS.includes(operation.circuit) && !['visaed', 'dispensed'].includes(states.domiciliation)) {
    throw new HttpError(409, 'No shipment before the domiciliation is stamped or dispensed', { reason: 'domiciliationRequired' });
  }
  if (axis === 'realisation' && to === 'shipped' && SERVICE_CIRCUITS.includes(operation.circuit)) throw new HttpError(422, 'A service is done, not shipped', { reason: 'serviceNotShipped' });
  // CDE-F006 (T-068): no shipment while an amendment of the credit still awaits its answer.
  if (axis === 'realisation' && to === 'shipped' && (await tx.finTradeInstrumentVersion.count({ where: { status: 'proposed', instrument: { operationId: operation.id } } })) > 0) {
    throw new HttpError(409, 'An amendment of the credit awaits its answer', { reason: 'amendmentPending' });
  }
  if (axis === 'realisation' && to === 'service_done' && !SERVICE_CIRCUITS.includes(operation.circuit)) throw new HttpError(422, 'Goods are shipped', { reason: 'goodsAreShipped' });
  // APE-F003: the closing of a waiver is not a clearance of a domiciliated file, and the reverse.
  if (axis === 'clearance' && to === 'dispensed' && states.domiciliation !== 'dispensed') throw new HttpError(409, 'Only a waived file closes on its waiver', { reason: 'dispenseNotDomiciliation' });
  if (axis === 'clearance' && to === 'cleared' && states.domiciliation !== 'visaed') throw new HttpError(409, 'A clearance follows a stamped domiciliation', { reason: 'clearanceNotDomiciled' });
  if (axis === 'file' && to === 'closable') {
    if (!['cleared', 'dispensed'].includes(states.clearance)) throw new HttpError(409, 'A file closes on the bank’s clearance', { reason: 'clearanceRequired' });
    const open = await tx.finTradeChecklistItem.count({ where: { operationId: operation.id, status: { in: ['todo', 'done'] } } });
    if (open > 0) throw new HttpError(409, 'Tasks are not checked yet', { reason: 'checklistIncomplete', open });
    // Lot L3, APE-F001 (CAL-057, CAL-058): the five conditions; a full payment alone does not close the file.
    const closing = await closingOf(tx, await tx.finBusinessOperation.findUnique({ where: { id: operation.id } }));
    if (closing.etat !== 'closable') throw new HttpError(409, 'The file does not meet the conditions of its closing', { reason: 'closingIncomplete', missing: closing.manquantes });
  }
}

/**
 * One move of an axis, inside a transaction: the transition table, the reference and the proof of a decision received, the
 * reason of a waiver or a refusal, the locks, then the state, its journal line and the organisation's journal.
 */
export async function applyMove(tx, ctx, operation, { axis, to, reason = null, externalRef = null, proofDocId = null, version = null }) {
  const operationId = operation.id;
  const userId = userOf(ctx);
  const row = await tx.finTradeAxisState.findUnique({ where: { operationId_axis: { operationId, axis } } });
  if (!row) throw new HttpError(404, 'Unknown axis', { reason: 'axisNotFound' });
  if (version != null && version !== row.version) throw new HttpError(409, 'The file changed meanwhile', { reason: 'staleVersion' });
  if (row.state === 'not_applicable') throw new HttpError(409, 'This axis does not apply to the file', { reason: 'axisNotApplicable' });
  if (!(TRADE_AXES[axis].next[row.state] ?? []).includes(to)) throw new HttpError(409, 'This move is not allowed', { reason: 'transitionNotAllowed', from: row.state, allowed: TRADE_AXES[axis].next[row.state] ?? [] });
  // A decision received from outside states its reference and its proof (plan D2); a dispense, a refusal or a cancellation its reason.
  if ((EXTERNAL_STATES[axis] ?? []).includes(to)) {
    if (!externalRef) throw new HttpError(422, 'A decision received states its reference', { reason: 'externalRefRequired' });
    if (!proofDocId) throw new HttpError(422, 'A decision received comes with its proof', { reason: 'proofRequired' });
  }
  if (['dispensed', 'refused', 'cancelled', 'to_regularise', 'gap', 'exempt'].includes(to) && !reason) throw new HttpError(422, 'This move states its reason', { reason: 'reasonRequired' });
  await checkProof(tx, ctx, proofDocId);
  // SOC-F009 (T-009, R61-23): a domiciliation number is unique for its bank — the same number already stamped on another file
  // of this organisation with the same bank is refused (it is never generated here, only received).
  if (axis === 'domiciliation' && to === 'visaed') {
    const taken = await tx.finBusinessOperation.count({ where: { businessId: operation.businessId, id: { not: operationId }, bankName: operation.bankName ?? null, domiciliationRef: externalRef } });
    if (taken > 0) throw new HttpError(409, 'This domiciliation number is already recorded for this bank', { reason: 'domiciliationRefTaken' });
  }
  await guard(tx, operation, axis, to);
  const moved = await tx.finTradeAxisState.updateMany({ where: { id: row.id, version: row.version }, data: { state: to, since: new Date(), version: { increment: 1 } } });
  if (moved.count !== 1) throw new HttpError(409, 'The file changed meanwhile', { reason: 'staleVersion' });
  const transition = await tx.finTradeTransition.create({ data: { operationId, axis, fromState: row.state, toState: to, actorId: userId, reason, externalRef, proofDocId } });
  // Lot L3: the incidents a move reveals (INC-F001 refusal, INC-F003 tax gap, INC-F011 cancellation).
  await incidentOnMove(tx, ctx, operation, axis, to, transition.id);
  // SOC-F009: the domiciliation number is the bank's, kept as received.
  if (axis === 'domiciliation' && to === 'visaed') await tx.finBusinessOperation.update({ where: { id: operationId }, data: { domiciliationRef: externalRef, domiciliatedAt: new Date() } });
  await journal(tx, { businessId: ctx.business.id, actorId: userId, action: 'tradeFile.moved', objectType: 'operation', objectId: operationId, details: { axis, from: row.state, to, externalRef } });
  return { axe: axis, de: row.state, etat: to, version: row.version + 1 };
}

export async function moveAxis(prisma, ctx, operationId, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  return prisma.$transaction((tx) => applyMove(tx, ctx, operation, body));
}

// ---- the people of the file ------------------------------------------------------------------------------------------

const manages = (ctx) => VERIFY_ROLES.includes(ctx.role ?? ctx.member?.role);

export async function addMember(prisma, ctx, operationId, body) {
  await operationOf(prisma, ctx, operationId);
  if (!manages(ctx)) throw new HttpError(403, 'Only the owner or the finance manager assigns the file', { reason: 'notFileManager' });
  if (!FILE_FUNCTIONS.includes(body.function)) throw new HttpError(422, 'Unknown function', { reason: 'unknownFunction' });
  const member = await prisma.finOrganizationMember.findFirst({ where: { businessId: ctx.business.id, userId: body.userId, status: 'active', revokedAt: null } });
  if (!member) throw new HttpError(422, 'Only a member of the organisation joins a file', { reason: 'notAMember' });
  const existing = await prisma.finTradeMember.findUnique({ where: { operationId_userId_function: { operationId, userId: body.userId, function: body.function } } });
  if (existing) throw new HttpError(409, 'Already in the file with this function', { reason: 'alreadyMember' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finTradeMember.create({ data: { operationId, userId: body.userId, function: body.function, addedById: userOf(ctx) } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'tradeFile.memberAdded', objectType: 'operation', objectId: operationId, details: { userId: body.userId, function: body.function } });
    return { id: row.id, utilisateur: row.userId, fonction: row.function };
  });
}

export async function removeMember(prisma, ctx, operationId, id) {
  await operationOf(prisma, ctx, operationId);
  if (!manages(ctx)) throw new HttpError(403, 'Only the owner or the finance manager assigns the file', { reason: 'notFileManager' });
  const row = await prisma.finTradeMember.findFirst({ where: { id, operationId } });
  if (!row) throw new HttpError(404, 'Not in the file', { reason: 'memberNotFound' });
  await prisma.$transaction(async (tx) => {
    await tx.finTradeMember.delete({ where: { id } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'tradeFile.memberRemoved', objectType: 'operation', objectId: operationId, details: { userId: row.userId, function: row.function } });
  });
  return { supprime: true };
}

// ---- the tasks -------------------------------------------------------------------------------------------------------

async function mayVerify(prisma, ctx, operationId, task) {
  if (manages(ctx)) return true;
  const own = await prisma.finTradeMember.findMany({ where: { operationId, userId: userOf(ctx) }, select: { function: true } });
  return own.some((m) => functionsFor(task).includes(m.function));
}

export async function updateTask(prisma, ctx, operationId, code, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  if (ENDED_OPERATIONS.includes(operation.status)) throw new HttpError(409, 'A closed or cancelled operation is not changed', { reason: 'operationClosed' });
  const row = await prisma.finTradeChecklistItem.findUnique({ where: { operationId_code: { operationId, code } } });
  if (!row) throw new HttpError(404, 'This task is not in the file', { reason: 'taskNotFound' });
  if (body.version != null && body.version !== row.version) throw new HttpError(409, 'The task changed meanwhile', { reason: 'staleVersion' });
  const userId = userOf(ctx);
  const model = CHECKLIST_TEMPLATE.find((t) => t.code === code);
  let data;
  switch (body.action) {
    case 'done':
      if (row.status !== 'todo') throw new HttpError(409, 'This task is not to do', { reason: 'taskNotTodo' });
      if (!body.proofDocId && !body.proofRef) throw new HttpError(422, 'A task is done with its proof', { reason: 'proofRequired' });
      await checkProof(prisma, ctx, body.proofDocId);
      data = { status: 'done', doneAt: new Date(), preparedById: userId, proofDocId: body.proofDocId ?? null, proofRef: body.proofRef ?? null, note: body.note ?? row.note };
      break;
    case 'verify':
      if (row.status !== 'done') throw new HttpError(409, 'Only a done task is checked', { reason: 'taskNotDone' });
      if (row.preparedById === userId) throw new HttpError(409, 'The person who did a task does not check it', { reason: 'fourEyes' });
      if (!(await mayVerify(prisma, ctx, operationId, model))) throw new HttpError(403, 'Your function in the file does not check this task', { reason: 'notAllowedToVerify' });
      data = { status: 'verified', verifiedById: userId, verifiedAt: new Date() };
      break;
    case 'na':
      if (!row.conditional) throw new HttpError(422, 'This task always applies', { reason: 'taskNotConditional' });
      if (row.status !== 'todo') throw new HttpError(409, 'This task is not to do', { reason: 'taskNotTodo' });
      if (!body.naReason) throw new HttpError(422, 'A task set aside states its reason', { reason: 'reasonRequired' });
      data = { status: 'na', naReason: body.naReason };
      break;
    case 'reopen':
      if (row.status === 'todo') throw new HttpError(409, 'This task is already to do', { reason: 'taskNotDone' });
      if (!body.note) throw new HttpError(422, 'Reopening a task states its reason', { reason: 'reasonRequired' });
      if (row.status === 'verified' && !(await mayVerify(prisma, ctx, operationId, model))) throw new HttpError(403, 'Your function in the file does not check this task', { reason: 'notAllowedToVerify' });
      data = { status: 'todo', doneAt: null, preparedById: null, verifiedById: null, verifiedAt: null, naReason: null, note: body.note };
      break;
    case 'plan':
      data = { plannedAt: dayOf(body.plannedAt), note: body.note ?? row.note };
      break;
    default:
      throw new HttpError(422, 'Unknown action', { reason: 'unknownAction' });
  }
  return prisma.$transaction(async (tx) => {
    const saved = await tx.finTradeChecklistItem.updateMany({ where: { id: row.id, version: row.version }, data: { ...data, version: { increment: 1 } } });
    if (saved.count !== 1) throw new HttpError(409, 'The task changed meanwhile', { reason: 'staleVersion' });
    // The first task done starts the file.
    if (body.action === 'done') {
      const file = await tx.finTradeAxisState.findUnique({ where: { operationId_axis: { operationId, axis: 'file' } } });
      if (file?.state === 'qualified') {
        await tx.finTradeAxisState.update({ where: { id: file.id }, data: { state: 'in_progress', since: new Date(), version: { increment: 1 } } });
        await tx.finTradeTransition.create({ data: { operationId, axis: 'file', fromState: 'qualified', toState: 'in_progress', actorId: userId, reason: code } });
      }
    }
    await journal(tx, { businessId: ctx.business.id, actorId: userId, action: `tradeTask.${body.action}`, objectType: 'operation', objectId: operationId, details: { code, from: row.status } });
    return taskView(await tx.finTradeChecklistItem.findUnique({ where: { id: row.id } }));
  });
}

// ---- the clocks ------------------------------------------------------------------------------------------------------

export async function addClock(prisma, ctx, operationId, body) {
  await qualifiedOperation(prisma, ctx, operationId);
  if (!CLOCK_KINDS.includes(body.kind)) throw new HttpError(422, 'Unknown limit', { reason: 'unknownClock' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finTradeClock.create({ data: { operationId, kind: body.kind, dueAt: dayOf(body.dueAt), sourceRef: body.sourceRef ?? null, ruleKey: body.ruleKey ?? null, createdById: userOf(ctx) } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'tradeFile.clockAdded', objectType: 'operation', objectId: operationId, details: { kind: body.kind, dueAt: body.dueAt } });
    return { id: row.id, nature: row.kind, echeance: iso(row.dueAt), source: row.sourceRef, regle: row.ruleKey, close: false, ...alertTier(row.dueAt) };
  });
}

export async function closeClock(prisma, ctx, operationId, id) {
  await qualifiedOperation(prisma, ctx, operationId);
  const row = await prisma.finTradeClock.findFirst({ where: { id, operationId } });
  if (!row) throw new HttpError(404, 'Unknown limit', { reason: 'clockNotFound' });
  if (row.closedAt) throw new HttpError(409, 'This limit is already closed', { reason: 'clockClosed' });
  await prisma.$transaction(async (tx) => {
    await tx.finTradeClock.update({ where: { id }, data: { closedAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'tradeFile.clockClosed', objectType: 'operation', objectId: operationId, details: { kind: row.kind } });
  });
  return { id, close: true };
}
