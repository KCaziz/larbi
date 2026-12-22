import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';

/**
 * test.txt V2-D and V2-E (2026-12-23) — the work of a project: its work packages (WBS), its tasks on a Kanban, its
 * versioned pieces and its obligations, from the client's « gestion de projet » V2 (SOC-F011 à F013, F020 à F022).
 *
 *   Work package: a deliverable, an owner, an acceptance criterion, a target cost; a parent, never a cycle.
 *   Task: a work package, an owner and a validator, a priority, a weight ≥ 0, a duration, an effort, a proof; one task may
 *         serve several objectives, BMC blocks or risks (`links`). Kanban: todo / doing / blocked / review / accepted; a
 *         reason is required to block and to refuse a task in review; accepting needs the proof. A recurring task is
 *         created once for an operation and a period (`recurrenceKey`): the second call returns the first.
 *   Piece: one row per version, with its author, date, confidentiality and proof; draft → submitted → validated or
 *          rejected → acknowledged. The author never validates his own piece.
 *   Obligation: one per project, rule, period and trigger. A rule that is not known is « to check » with NO invented
 *               due date; « not applicable » needs a reason.
 *
 * Progress is the weight of the accepted tasks over the weight of all of them; with no weight at all it is « non
 * calculé », never 0.
 */

export const TASK_STATUSES = ['todo', 'doing', 'blocked', 'review', 'accepted'];
export const TASK_PRIORITIES = ['low', 'normal', 'high', 'critical'];
export const LINK_KINDS = ['objective', 'bmc', 'risk', 'milestone'];
export const PIECE_STATES = ['draft', 'submitted', 'validated', 'rejected', 'acknowledged'];
export const CONFIDENTIALITY = ['internal', 'restricted', 'shared'];
export const OBLIGATION_STATES = ['to_check', 'open', 'done', 'not_applicable'];

async function writable(prisma, ctx, projectId, wanted = 'contribute') {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, wanted);
  if (project.phase === 'closed' || project.phase === 'abandoned') throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  return project;
}
const log = (prisma, ctx, projectId, action, details = {}) =>
  journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action, objectType: 'project', objectId: projectId, details });

// ---- work packages ---------------------------------------------------------------------------

const lotView = (l, taskCount = 0) => ({
  id: l.id, parentId: l.parentId, titre: l.title, livrable: l.deliverable, responsable: l.ownerName, critereReception: l.acceptance, coutCible: l.targetCost, rang: l.position, taches: taskCount,
});

/** A parent may not be the package itself or one of its own descendants. */
async function assertNoCycle(prisma, projectId, id, parentId) {
  let cursor = parentId;
  const seen = new Set();
  while (cursor) {
    if (cursor === id || seen.has(cursor)) throw new HttpError(422, 'A package cannot be its own ancestor', { reason: 'lotCycle' });
    seen.add(cursor);
    const parent = await prisma.finProjectWorkPackage.findFirst({ where: { id: cursor, projectId }, select: { parentId: true } });
    if (!parent) throw new HttpError(422, 'Unknown parent package', { reason: 'lotParentUnknown' });
    cursor = parent.parentId;
  }
}

export async function listLots(prisma, ctx, projectId) {
  await accessTo(prisma, ctx, projectId);
  const [lots, counts] = await Promise.all([
    prisma.finProjectWorkPackage.findMany({ where: { projectId }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] }),
    prisma.finProjectTask.groupBy({ by: ['workPackageId'], where: { projectId }, _count: { _all: true } }),
  ]);
  const count = new Map(counts.map((c) => [c.workPackageId, c._count._all]));
  return lots.map((l) => lotView(l, count.get(l.id) ?? 0));
}

export async function createLot(prisma, ctx, projectId, body) {
  await writable(prisma, ctx, projectId);
  if (body.parentId) await assertNoCycle(prisma, projectId, null, body.parentId);
  const lot = await prisma.finProjectWorkPackage.create({
    data: { projectId, parentId: body.parentId ?? null, title: body.title, deliverable: body.deliverable ?? null, ownerName: body.ownerName ?? null, acceptance: body.acceptance ?? null, targetCost: body.targetCost ?? null, position: body.position ?? 0 },
  });
  await log(prisma, ctx, projectId, 'project.lot', { lot: lot.id, title: lot.title });
  return lotView(lot);
}

export async function updateLot(prisma, ctx, projectId, id, body) {
  await writable(prisma, ctx, projectId);
  const lot = await prisma.finProjectWorkPackage.findFirst({ where: { id, projectId } });
  if (!lot) throw new HttpError(404, 'Package not found', { reason: 'lotNotFound' });
  if (body.parentId !== undefined && body.parentId !== lot.parentId) await assertNoCycle(prisma, projectId, id, body.parentId);
  const data = {};
  for (const [from, to] of [['title', 'title'], ['deliverable', 'deliverable'], ['ownerName', 'ownerName'], ['acceptance', 'acceptance'], ['targetCost', 'targetCost'], ['position', 'position'], ['parentId', 'parentId']]) if (body[from] !== undefined) data[to] = body[from];
  const next = await prisma.finProjectWorkPackage.update({ where: { id }, data });
  await log(prisma, ctx, projectId, 'project.lot', { lot: id, changed: Object.keys(body) });
  return lotView(next);
}

export async function deleteLot(prisma, ctx, projectId, id) {
  await writable(prisma, ctx, projectId, 'manage');
  const { count } = await prisma.finProjectWorkPackage.deleteMany({ where: { id, projectId } });
  if (count === 0) throw new HttpError(404, 'Package not found', { reason: 'lotNotFound' });
  await log(prisma, ctx, projectId, 'project.lot.deleted', { lot: id });
  return { deleted: true };
}

// ---- tasks and Kanban ------------------------------------------------------------------------

const taskView = (t) => ({
  id: t.id, lotId: t.workPackageId, titre: t.title, responsable: t.ownerName, valideur: t.validatorName, priorite: t.priority, poids: t.weight,
  dureeJours: t.durationDays, chargeHeures: t.effortHours, preuve: t.proofRef, etat: t.status, motif: t.statusNote, liens: t.links ?? [], cleRecurrence: t.recurrenceKey, version: t.version,
});

export async function listTasks(prisma, ctx, projectId) {
  await accessTo(prisma, ctx, projectId);
  const tasks = await prisma.finProjectTask.findMany({ where: { projectId }, orderBy: { createdAt: 'asc' } });
  const columns = Object.fromEntries(TASK_STATUSES.map((s) => [s, tasks.filter((t) => t.status === s).map(taskView)]));
  const total = tasks.reduce((sum, t) => sum + t.weight, 0);
  const done = tasks.filter((t) => t.status === 'accepted').reduce((sum, t) => sum + t.weight, 0);
  // Weight of what is accepted over all the weight: with no weight at all it is unknown, not 0 %.
  return { colonnes: columns, avancement: total > 0 ? Math.round((done / total) * 10000) / 100 : null, nombre: tasks.length };
}

async function assertLot(prisma, projectId, lotId) {
  if (lotId && !(await prisma.finProjectWorkPackage.findFirst({ where: { id: lotId, projectId }, select: { id: true } }))) throw new HttpError(422, 'Unknown package', { reason: 'lotUnknown' });
}

export async function createTask(prisma, ctx, projectId, body) {
  await writable(prisma, ctx, projectId);
  await assertLot(prisma, projectId, body.workPackageId);
  if (body.recurrenceKey) {
    // A recurring task is made once for an operation and a period: the second call returns the first.
    const existing = await prisma.finProjectTask.findFirst({ where: { projectId, recurrenceKey: body.recurrenceKey } });
    if (existing) return { ...taskView(existing), dejaCreee: true };
  }
  const task = await prisma.finProjectTask.create({
    data: {
      projectId, workPackageId: body.workPackageId ?? null, title: body.title, ownerName: body.ownerName ?? null, validatorName: body.validatorName ?? null, priority: body.priority ?? 'normal', weight: body.weight ?? 1,
      durationDays: body.durationDays ?? null, effortHours: body.effortHours ?? null, proofRef: body.proofRef ?? null, links: body.links ?? [], recurrenceKey: body.recurrenceKey ?? null,
    },
  });
  await log(prisma, ctx, projectId, 'project.task', { task: task.id, title: task.title });
  return taskView(task);
}

export async function updateTask(prisma, ctx, projectId, id, body) {
  await writable(prisma, ctx, projectId);
  const task = await prisma.finProjectTask.findFirst({ where: { id, projectId } });
  if (!task) throw new HttpError(404, 'Task not found', { reason: 'taskNotFound' });
  if (body.version !== undefined && body.version !== task.version) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
  if (body.workPackageId !== undefined) await assertLot(prisma, projectId, body.workPackageId);
  const map = { title: 'title', ownerName: 'ownerName', validatorName: 'validatorName', priority: 'priority', weight: 'weight', durationDays: 'durationDays', effortHours: 'effortHours', proofRef: 'proofRef', links: 'links', workPackageId: 'workPackageId' };
  const data = {};
  for (const [from, to] of Object.entries(map)) if (body[from] !== undefined) data[to] = body[from];
  const { count } = await prisma.finProjectTask.updateMany({ where: { id, version: task.version }, data: { ...data, version: { increment: 1 } } });
  if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
  await log(prisma, ctx, projectId, 'project.task', { task: id, changed: Object.keys(data) });
  return taskView(await prisma.finProjectTask.findUnique({ where: { id } }));
}

/**
 * One move on the board. `rejected` is not a column: a task in review that is refused goes back to « doing » with the
 * reason. A reason is required to block and to refuse; accepting needs the proof and a task in review.
 */
export async function moveTask(prisma, ctx, projectId, id, body) {
  await writable(prisma, ctx, projectId);
  const task = await prisma.finProjectTask.findFirst({ where: { id, projectId } });
  if (!task) throw new HttpError(404, 'Task not found', { reason: 'taskNotFound' });
  const note = body.note?.trim() || null;
  let to = body.to;
  if (to === 'rejected') {
    if (task.status !== 'review') throw new HttpError(422, 'Only a task in review is refused', { reason: 'notInReview' });
    to = 'doing';
  }
  if ((body.to === 'blocked' || body.to === 'rejected') && (!note || note.length < 3)) throw new HttpError(422, 'A reason is required', { reason: 'reasonRequired' });
  if (to === 'accepted') {
    if (task.status !== 'review') throw new HttpError(422, 'A task is accepted from review', { reason: 'notInReview' });
    if (!task.proofRef) throw new HttpError(422, 'A task is accepted with its proof', { reason: 'noProof' });
  }
  if (to === 'review' && task.status === 'todo') throw new HttpError(422, 'A task is worked before it is reviewed', { reason: 'notStarted' });
  const { count } = await prisma.finProjectTask.updateMany({ where: { id, version: task.version }, data: { status: to, statusNote: note, version: { increment: 1 } } });
  if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
  await log(prisma, ctx, projectId, 'project.task.moved', { task: id, from: task.status, to: body.to, note });
  return taskView(await prisma.finProjectTask.findUnique({ where: { id } }));
}

// ---- pieces ----------------------------------------------------------------------------------

const pieceView = (p) => ({
  id: p.id, cle: p.pieceKey, version: p.version, libelle: p.label, auteur: p.authorId, confidentialite: p.confidentiality, etat: p.state, preuve: p.proofRef, note: p.note, le: p.createdAt,
});

export async function listPieces(prisma, ctx, projectId) {
  await accessTo(prisma, ctx, projectId);
  const rows = await prisma.finProjectPiece.findMany({ where: { projectId }, orderBy: [{ pieceKey: 'asc' }, { version: 'desc' }] });
  return rows.map(pieceView);
}

/** A new piece, or a new version of a piece already there (same key): the earlier versions stay. */
export async function addPiece(prisma, ctx, projectId, body) {
  await writable(prisma, ctx, projectId);
  const last = await prisma.finProjectPiece.findFirst({ where: { projectId, pieceKey: body.pieceKey }, orderBy: { version: 'desc' } });
  const piece = await prisma.finProjectPiece.create({
    data: { projectId, pieceKey: body.pieceKey, version: (last?.version ?? 0) + 1, label: body.label, authorId: ctx.member.userId, confidentiality: body.confidentiality ?? 'internal', proofRef: body.proofRef ?? null, note: body.note ?? null },
  });
  await log(prisma, ctx, projectId, 'project.piece', { piece: piece.pieceKey, version: piece.version });
  return pieceView(piece);
}

const PIECE_MOVES = { draft: ['submitted'], submitted: ['validated', 'rejected'], validated: ['acknowledged'], rejected: ['draft'], acknowledged: [] };

export async function movePiece(prisma, ctx, projectId, id, body) {
  const project = await writable(prisma, ctx, projectId);
  const piece = await prisma.finProjectPiece.findFirst({ where: { id, projectId } });
  if (!piece) throw new HttpError(404, 'Piece not found', { reason: 'pieceNotFound' });
  if (!PIECE_MOVES[piece.state].includes(body.to)) throw new HttpError(422, 'This move is not allowed from this state', { reason: 'pieceMove', from: piece.state });
  const note = body.note?.trim() || null;
  if (body.to === 'rejected' && (!note || note.length < 3)) throw new HttpError(422, 'A reason is required', { reason: 'reasonRequired' });
  if (body.to === 'validated') {
    if (!piece.proofRef) throw new HttpError(422, 'A piece is validated with its proof', { reason: 'noProof' });
    // The author never validates his own piece.
    if (piece.authorId === ctx.member.userId) throw new HttpError(403, 'The author does not validate his own piece', { reason: 'sameAuthor' });
    need((await accessTo(prisma, ctx, project.id)).access, 'manage');
  }
  const next = await prisma.finProjectPiece.update({ where: { id }, data: { state: body.to, note } });
  await log(prisma, ctx, projectId, 'project.piece.moved', { piece: piece.pieceKey, version: piece.version, from: piece.state, to: body.to });
  return pieceView(next);
}

// ---- obligations -----------------------------------------------------------------------------

const obligationView = (o, now = new Date()) => ({
  id: o.id, regle: o.ruleKey, periode: o.period, faitGenerateur: o.trigger, libelle: o.label, echeance: o.dueAt, etat: o.state, motifSansObjet: o.notApplicableReason, piece: o.pieceKey,
  // A rule that is not known says « à vérifier »: never a due date made up.
  aVerifier: o.state === 'to_check', enRetard: o.state === 'open' && Boolean(o.dueAt) && new Date(o.dueAt) < now,
});

export async function listObligations(prisma, ctx, projectId) {
  await accessTo(prisma, ctx, projectId);
  const rows = await prisma.finProjectObligation.findMany({ where: { projectId }, orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }] });
  return rows.map((o) => obligationView(o));
}

/** One obligation per rule, period and trigger: asking again returns the same one. */
export async function addObligation(prisma, ctx, projectId, body) {
  await writable(prisma, ctx, projectId);
  const where = { projectId_ruleKey_period_trigger: { projectId, ruleKey: body.ruleKey, period: body.period, trigger: body.trigger } };
  const existing = await prisma.finProjectObligation.findUnique({ where });
  if (existing) return { ...obligationView(existing), dejaCreee: true };
  const created = await prisma.finProjectObligation.create({
    data: { projectId, ruleKey: body.ruleKey, period: body.period, trigger: body.trigger, label: body.label, dueAt: body.dueAt ?? null, state: body.dueAt ? 'open' : 'to_check' },
  });
  await log(prisma, ctx, projectId, 'project.obligation', { rule: body.ruleKey, period: body.period });
  return obligationView(created);
}

export async function moveObligation(prisma, ctx, projectId, id, body) {
  // SOC-F039 / R10: an obligation outlives the project — once it is closed or abandoned, it is still followed to its end.
  const { access } = await accessTo(prisma, ctx, projectId);
  need(access, 'contribute');
  const row = await prisma.finProjectObligation.findFirst({ where: { id, projectId } });
  if (!row) throw new HttpError(404, 'Obligation not found', { reason: 'obligationNotFound' });
  const note = body.note?.trim() || null;
  const data = { state: body.to };
  if (body.to === 'not_applicable') {
    if (!note || note.length < 3) throw new HttpError(422, 'A reason is required', { reason: 'reasonRequired' });
    data.notApplicableReason = note;
  }
  if (body.to === 'open') {
    // An obligation opens with a known due date, from the rule: none is invented here.
    if (!body.dueAt && !row.dueAt) throw new HttpError(422, 'An open obligation has a due date', { reason: 'dueDateRequired' });
    if (body.dueAt) data.dueAt = body.dueAt;
  }
  if (body.to === 'done') {
    if (!body.pieceKey && !row.pieceKey) throw new HttpError(422, 'An obligation is done with its piece', { reason: 'noPiece' });
    if (body.pieceKey) data.pieceKey = body.pieceKey;
  }
  const next = await prisma.finProjectObligation.update({ where: { id }, data });
  await log(prisma, ctx, projectId, 'project.obligation.moved', { rule: row.ruleKey, from: row.state, to: body.to });
  return obligationView(next);
}
