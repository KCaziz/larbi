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

/**
 * GP10-F002 (2026-12-23): « mandat expiré : l’accès aux pièces est bloqué ». On a diaspora project, a person the project is
 * shared with (the local representative) no longer reaches its pieces once the mandate of the model file has ended; the
 * people who manage the project keep them.
 */
export function mandateExpired(project, access, now = new Date()) {
  const end = project.dossier?.model === 'GP10' ? project.modelFile?.['GP10-F002']?.mandateEnd : null;
  return access !== 'manage' && Boolean(end) && new Date(`${end}T23:59:59.999Z`) < now;
}
const guardMandate = (project, access) => {
  if (mandateExpired(project, access)) throw new HttpError(403, 'The mandate has ended: the pieces are no longer reachable', { reason: 'mandateExpired' });
};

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
  dependDe: Array.isArray(t.dependsOn) ? t.dependsOn : [], position: t.position ?? 0,
});

/**
 * GP-F09 (2026-12-23): a task waits only for tasks of its project, never for itself, never in a loop. Pure: `all` maps each
 * task id to its prerequisites as they would be after the change.
 */
export function taskDependencyError(all, id) {
  const deps = all.get(id) ?? [];
  if (deps.includes(id)) return 'taskSelfDependency';
  if (deps.some((d) => !all.has(d))) return 'taskUnknown';
  const seen = new Set();
  const walk = (cur) => {
    for (const d of all.get(cur) ?? []) {
      if (d === id) return true;
      if (seen.has(d)) continue;
      seen.add(d);
      if (walk(d)) return true;
    }
    return false;
  };
  return walk(id) ? 'taskCycle' : null;
}

/** GP-F09: an order is refused when a task would come before one of its prerequisites. */
export function orderError(order, all) {
  const at = new Map(order.map((id, i) => [id, i]));
  for (const [id, deps] of all) for (const d of deps) if (at.has(id) && at.has(d) && at.get(d) > at.get(id)) return { reason: 'orderBreaksDependency', task: id, before: d };
  return null;
}

async function checkDependencies(prisma, projectId, id, dependsOn) {
  if (!dependsOn) return;
  const rows = await prisma.finProjectTask.findMany({ where: { projectId }, select: { id: true, dependsOn: true } });
  const all = new Map(rows.map((r) => [r.id, Array.isArray(r.dependsOn) ? r.dependsOn : []]));
  all.set(id, [...new Set(dependsOn)]);
  const why = taskDependencyError(all, id);
  if (why) throw new HttpError(422, 'These prerequisites are not allowed', { reason: why });
}

/** GP-F09: the board in a new order; the prerequisites always come first. */
export async function reorderTasks(prisma, ctx, projectId, ids) {
  await writable(prisma, ctx, projectId);
  const rows = await prisma.finProjectTask.findMany({ where: { projectId }, select: { id: true, dependsOn: true } });
  const known = new Set(rows.map((r) => r.id));
  if (ids.some((id) => !known.has(id)) || new Set(ids).size !== ids.length) throw new HttpError(422, 'Unknown or repeated task', { reason: 'taskUnknown' });
  const err = orderError(ids, new Map(rows.map((r) => [r.id, Array.isArray(r.dependsOn) ? r.dependsOn : []])));
  if (err) throw new HttpError(422, 'A task cannot come before its prerequisite', err);
  await prisma.$transaction(ids.map((id, i) => prisma.finProjectTask.update({ where: { id }, data: { position: i + 1 } })));
  await log(prisma, ctx, projectId, 'project.task.order', { order: ids });
  return listTasks(prisma, ctx, projectId);
}

export async function listTasks(prisma, ctx, projectId) {
  await accessTo(prisma, ctx, projectId);
  const tasks = await prisma.finProjectTask.findMany({ where: { projectId }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] });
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
  // A new task has no id yet: its prerequisites only need to exist (a loop needs an existing task pointing back).
  if (body.dependsOn?.length) {
    const found = await prisma.finProjectTask.count({ where: { projectId, id: { in: body.dependsOn } } });
    if (found !== new Set(body.dependsOn).size) throw new HttpError(422, 'These prerequisites are not allowed', { reason: 'taskUnknown' });
  }
  const last = await prisma.finProjectTask.aggregate({ where: { projectId }, _max: { position: true } });
  const task = await prisma.finProjectTask.create({
    data: {
      projectId, workPackageId: body.workPackageId ?? null, title: body.title, ownerName: body.ownerName ?? null, validatorName: body.validatorName ?? null, priority: body.priority ?? 'normal', weight: body.weight ?? 1,
      durationDays: body.durationDays ?? null, effortHours: body.effortHours ?? null, proofRef: body.proofRef ?? null, links: body.links ?? [], recurrenceKey: body.recurrenceKey ?? null,
      dependsOn: body.dependsOn ? [...new Set(body.dependsOn)] : [], position: (last._max.position ?? 0) + 1,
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
  await checkDependencies(prisma, projectId, id, body.dependsOn);
  const map = { title: 'title', ownerName: 'ownerName', validatorName: 'validatorName', priority: 'priority', weight: 'weight', durationDays: 'durationDays', effortHours: 'effortHours', proofRef: 'proofRef', links: 'links', workPackageId: 'workPackageId' };
  const data = {};
  for (const [from, to] of Object.entries(map)) if (body[from] !== undefined) data[to] = body[from];
  if (body.dependsOn !== undefined) data.dependsOn = [...new Set(body.dependsOn)];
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
  // GP-F09: a task starts only once the tasks it waits for are accepted.
  const deps = Array.isArray(task.dependsOn) ? task.dependsOn : [];
  if (['doing', 'review', 'accepted'].includes(to) && task.status === 'todo' && deps.length > 0) {
    const open = await prisma.finProjectTask.findMany({ where: { projectId, id: { in: deps }, status: { not: 'accepted' } }, select: { title: true } });
    if (open.length > 0) throw new HttpError(422, 'A prerequisite is not accepted yet', { reason: 'prerequisiteOpen', tasks: open.map((x) => x.title) });
  }
  const { count } = await prisma.finProjectTask.updateMany({ where: { id, version: task.version }, data: { status: to, statusNote: note, acceptedAt: to === 'accepted' ? new Date() : null, version: { increment: 1 } } });
  if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
  await log(prisma, ctx, projectId, 'project.task.moved', { task: id, from: task.status, to: body.to, note });
  return taskView(await prisma.finProjectTask.findUnique({ where: { id } }));
}

// ---- pieces ----------------------------------------------------------------------------------

const pieceView = (p) => ({
  id: p.id, cle: p.pieceKey, version: p.version, libelle: p.label, auteur: p.authorId, confidentialite: p.confidentiality, etat: p.state, preuve: p.proofRef, note: p.note, le: p.createdAt,
  // GP-F10 / DATA-44-45 (2026-12-23): the file of this version and its official dates.
  fichier: p.fileKey ? { nom: p.fileName, type: p.fileMime, taille: p.fileSize, empreinte: p.fileSha256 } : null,
  soumisLe: p.submittedAt ?? null, accepteLe: p.acceptedAt ?? null,
});

/**
 * GP-F10 (2026-12-23): « dépôt de fichier » — the file goes on a draft version only, once: a version is never changed,
 * a corrected file is a new version. The file becomes the proof of the piece when it had none.
 */
export async function attachPieceFile(prisma, ctx, projectId, id, stored, sha256) {
  const project = await writable(prisma, ctx, projectId);
  const piece = await prisma.finProjectPiece.findFirst({ where: { id, projectId: project.id } });
  if (!piece) throw new HttpError(404, 'Piece not found', { reason: 'pieceNotFound' });
  if (piece.fileKey || piece.state !== 'draft') throw new HttpError(409, 'A version keeps its file: add a new version', { reason: 'pieceFileLocked' });
  const next = await prisma.finProjectPiece.update({
    where: { id },
    data: { fileKey: stored.storageKey, fileName: stored.originalName, fileMime: stored.mimeType, fileKind: stored.kind, fileSize: stored.sizeBytes, fileSha256: sha256, proofRef: piece.proofRef ?? `Fichier ${stored.originalName}`.slice(0, 200) },
  });
  await log(prisma, ctx, projectId, 'project.piece.file', { piece: piece.pieceKey, version: piece.version, sha256 });
  return pieceView(next);
}

/** The stored file of a piece version, for whoever may read the project's pieces. */
export async function pieceFile(prisma, ctx, projectId, id) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  guardMandate(project, access);
  const piece = await prisma.finProjectPiece.findFirst({ where: { id, projectId: project.id } });
  if (!piece?.fileKey) throw new HttpError(404, 'No file', { reason: 'noFile' });
  return { storageKey: piece.fileKey, originalName: piece.fileName, mimeType: piece.fileMime, kind: piece.fileKind };
}

export async function listPieces(prisma, ctx, projectId) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  guardMandate(project, access);
  const rows = await prisma.finProjectPiece.findMany({ where: { projectId }, orderBy: [{ pieceKey: 'asc' }, { version: 'desc' }] });
  return rows.map(pieceView);
}

/** A new piece, or a new version of a piece already there (same key): the earlier versions stay. */
export async function addPiece(prisma, ctx, projectId, body) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  guardMandate(project, access);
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
  // DATA-45: the submission and the official acknowledgement keep their own dates, distinct from the draft.
  const dates = body.to === 'submitted' ? { submittedAt: new Date() } : body.to === 'acknowledged' ? { acceptedAt: new Date() } : {};
  const next = await prisma.finProjectPiece.update({ where: { id }, data: { state: body.to, note, ...dates } });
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
