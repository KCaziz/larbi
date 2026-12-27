import { accessTo } from './finDiaspora.service.js';
import { ganttOf } from '../utils/ganttRules.js';
import { loadOf } from '../utils/capacityRules.js';

/** test.txt V2-R (2026-12-23): the computed Gantt of a project; it reads the chronogram and the frozen reference, it writes nothing. */
export async function ganttView(prisma, ctx, projectId, now = new Date()) {
  const { project } = await accessTo(prisma, ctx, projectId);
  const chrono = project.dossier?.chrono;
  if (!chrono) return { applicable: false };
  // GP-F15: the milestones of the project sit on the same windows.
  const milestones = await prisma.finBusinessProjectMilestone.findMany({ where: { projectId: project.id }, select: { id: true, label: true, weight: true, dueAt: true, status: true }, orderBy: { createdAt: 'asc' } });
  // SOC-F024: the overload of a person, beside the cycle refused and the prerequisites not lifted.
  const tasks = await prisma.finProjectTask.findMany({ where: { projectId: project.id }, select: { ownerName: true, effortHours: true, status: true } });
  const load = loadOf(tasks, project.capacity?.people ?? []);
  return { applicable: true, ...ganttOf(chrono, project.baseline?.planning ?? null, milestones, now), surcharges: load.people.filter((p) => p.status === 'overload').map((p) => ({ nom: p.name, heures: Math.abs(p.remaining) })) };
}
