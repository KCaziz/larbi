// test.txt « partiel » (2026-12-19), D4 « le référentiel devra alimenter et consolider les compartiments »: the
// tasks of an organisation, in one list.
//   - its own tasks, written by the team (a title, a person in charge, a date, a state);
//   - the actions of the référentiel checklist still « à faire »: one click turns an action into a task, and
//     finishing that task ticks the action in the checklist (one fact, one place);
//   - the tax obligations of the next 30 days and those late, READ from the tax calendar and never copied:
//     « une obligation = dossier + règle + période », a task never moves a legal date.
import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { referentielChecklist, setChecklistAction } from './finReferentiel.service.js';
import { taxCalendar } from './finTax.service.js';
import { isChecklistAction } from '../constants/finReferentiel.js';

const DAY = 86_400_000;

function view(task, now) {
  return {
    id: task.id,
    titre: task.title,
    origine: task.origin,
    responsable: task.owner,
    echeance: task.dueAt ? task.dueAt.toISOString().slice(0, 10) : null,
    statut: task.status,
    note: task.note,
    faiteLe: task.doneAt,
    enRetard: task.status !== 'done' && task.dueAt !== null && task.dueAt < now,
    version: task.version,
  };
}

export async function orgTasks(prisma, ctx, now = new Date()) {
  const { business } = ctx;
  const [tasks, checklist, calendar] = await Promise.all([
    prisma.finBusinessTask.findMany({ where: { businessId: business.id }, orderBy: [{ status: 'asc' }, { dueAt: 'asc' }, { createdAt: 'asc' }] }),
    referentielChecklist(prisma, ctx),
    ctx.permissions.includes('tax.read') ? taxCalendar(prisma, ctx) : null,
  ]);
  const taken = new Set(tasks.filter((t) => t.origin).map((t) => t.origin));
  // The checklist actions not done, not N/A and not already a task: ids only, their text is the référentiel's.
  const pending = [];
  const consider = (id) => {
    const state = checklist.actions[id]?.etat;
    if (!state && !taken.has(id)) pending.push(id);
  };
  for (const progress of checklist.suivi) for (let i = 1; i <= progress.total; i += 1) consider(`${progress.public}-${String(i).padStart(2, '0')}`);
  if (checklist.suiviForme) for (let i = 1; i <= checklist.suiviForme.total; i += 1) consider(`${checklist.forme}-${String(i).padStart(2, '0')}`);
  const in30 = new Date(now.getTime() + 30 * DAY);
  const obligations = calendar
    ? calendar.echeances
        .filter((e) => e.status === 'late' || (e.status === 'upcoming' && e.dueAt <= in30))
        .map((e) => ({ obligation: e.obligation, formulaire: e.form, periode: e.period, echeance: e.dueAt.toISOString().slice(0, 10), statut: e.status }))
    : null;
  const rows = tasks.map((t) => view(t, now));
  return {
    taches: rows,
    compteurs: { ouvertes: rows.filter((r) => r.statut !== 'done').length, enRetard: rows.filter((r) => r.enRetard).length, faites: rows.filter((r) => r.statut === 'done').length },
    actionsReferentiel: pending,
    obligations,
  };
}

export async function createOrgTask(prisma, ctx, body, now = new Date()) {
  if (body.origin) {
    // The checklist is kept by those who may change the company file: a task born from it follows the same rule.
    if (!ctx.permissions.includes('org.update')) throw new HttpError(403, 'Forbidden', { reason: 'checklistOwner' });
    if (!isChecklistAction(body.origin)) throw new HttpError(422, 'Unknown checklist action', { reason: 'unknownAction' });
    const exists = await prisma.finBusinessTask.findFirst({ where: { businessId: ctx.business.id, origin: body.origin } });
    if (exists) throw new HttpError(409, 'This action is already a task', { reason: 'alreadyTask' });
  }
  await prisma.$transaction(async (tx) => {
    const task = await tx.finBusinessTask.create({
      data: { businessId: ctx.business.id, title: body.title, origin: body.origin ?? null, owner: body.owner ?? null, dueAt: body.dueAt ?? null, note: body.note ?? null, createdById: ctx.member.userId },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'task.create', objectType: 'task', objectId: task.id, details: { origin: task.origin } });
  });
  return orgTasks(prisma, ctx, now);
}

export async function updateOrgTask(prisma, ctx, id, body, now = new Date()) {
  const task = await prisma.finBusinessTask.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!task) throw new HttpError(404, 'Not found');
  if (task.origin && body.status && body.status !== task.status && !ctx.permissions.includes('org.update')) throw new HttpError(403, 'Forbidden', { reason: 'checklistOwner' });
  if (body.version !== task.version) throw new HttpError(409, 'The task changed meanwhile', { reason: 'versionConflict' });
  const data = { version: { increment: 1 } };
  for (const key of ['title', 'owner', 'dueAt', 'note', 'status']) if (body[key] !== undefined) data[key] = body[key];
  if (body.status === 'done' && task.status !== 'done') data.doneAt = now;
  if (body.status && body.status !== 'done') data.doneAt = null;
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessTask.update({ where: { id }, data });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'task.update', objectType: 'task', objectId: id, details: { status: body.status ?? task.status } });
  });
  // A task born from a checklist action carries its state back: done ticks it, reopened puts it back « à faire ».
  if (task.origin && body.status && (body.status === 'done') !== (task.status === 'done')) {
    await setChecklistAction(prisma, ctx, task.origin, { etat: body.status === 'done' ? 'fait' : 'a_faire' }, now);
  }
  return orgTasks(prisma, ctx, now);
}

export async function deleteOrgTask(prisma, ctx, id, now = new Date()) {
  const task = await prisma.finBusinessTask.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!task) throw new HttpError(404, 'Not found');
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessTask.delete({ where: { id } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'task.delete', objectType: 'task', objectId: id, details: { title: task.title } });
  });
  return orgTasks(prisma, ctx, now);
}
