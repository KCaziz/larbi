import { accessTo } from './finDiaspora.service.js';
import { ganttOf } from '../utils/ganttRules.js';

/** test.txt V2-R (2026-12-23): the computed Gantt of a project; it reads the chronogram and the frozen reference, it writes nothing. */
export async function ganttView(prisma, ctx, projectId) {
  const { project } = await accessTo(prisma, ctx, projectId);
  const chrono = project.dossier?.chrono;
  if (!chrono) return { applicable: false };
  return { applicable: true, ...ganttOf(chrono, project.baseline?.planning ?? null) };
}
