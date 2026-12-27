import { HttpError } from '../utils/httpError.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';
import { loadOf, teamNeed } from '../utils/capacityRules.js';

/** test.txt V2-U, SOC-F026 (2026-12-23): load against the capacity the manager declared; never an invented number of hours. */

const over = (project) => project.phase === 'closed' || project.phase === 'abandoned';

export async function capacityView(prisma, ctx, projectId) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'read');
  const tasks = await prisma.finProjectTask.findMany({ where: { projectId }, select: { ownerName: true, effortHours: true, status: true } });
  const capacity = project.capacity?.people ?? [];
  const load = loadOf(tasks, capacity);
  return { version: project.version, declared: capacity, ...load, besoinEquipe: teamNeed(load) };
}

export async function saveCapacity(prisma, ctx, projectId, body, ifMatch) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'manage');
  checkVersion(project, ifMatch);
  if (over(project)) throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  const names = body.people.map((p) => p.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) throw new HttpError(422, 'A person is listed twice', { reason: 'duplicatePerson' });
  const people = body.people.map((p) => ({ name: p.name.trim(), hours: p.hours }));
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessProject.updateMany({ where: { id: projectId, version: project.version }, data: { capacity: { people }, version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.capacity', objectType: 'project', objectId: projectId, details: { avant: project.capacity?.people ?? [], apres: people } });
    return { declared: people };
  });
}
