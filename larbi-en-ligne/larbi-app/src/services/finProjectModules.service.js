import { accessTo } from './finDiaspora.service.js';
import { modulesOf } from '../utils/projectModuleRules.js';

/** MOD01 to MOD22 (2026-12-23): the modules of a project shown or hidden by its mode and its file; nothing is deleted. */
export async function modulesView(prisma, ctx, projectId) {
  const { project } = await accessTo(prisma, ctx, projectId);
  const [tasks, allocations, projects, mandates] = await Promise.all([
    prisma.finProjectTask.findMany({ where: { projectId }, select: { ownerName: true } }),
    prisma.finProjectAllocation.count({ where: { projectId } }),
    prisma.finBusinessProject.count({ where: { businessId: ctx.business.id } }),
    prisma.finProjectFirmMandate.count({ where: { projectId } }),
  ]);
  const owners = new Set(tasks.map((t) => t.ownerName?.trim()).filter(Boolean)).size;
  const d = project.dossier ?? {};
  const people = project.capacity?.people ?? [];
  const modules = modulesOf({
    mode: d.mode, model: d.model, models: d.models, extensions: d.extensions, publicKey: ctx.business.publicKey,
    owners, capacityPeople: people.length, allocations, projects, employees: project.qualification?.employees ?? 0,
    hasData: { capacite: people.length > 0, analytique: allocations > 0, mandats: mandates > 0 },
  });
  return { mode: d.mode ?? 'essentiel', modules, masques: modules.filter((m) => m.etat !== 'actif').map((m) => m.cle) };
}
