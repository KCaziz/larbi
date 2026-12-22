import { HttpError } from '../utils/httpError.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';
import { SHEETS, SHEET_MODELS } from '../constants/finProjectModelSheets.js';
import { diffModels, choicesNeeded, migrate } from '../utils/modelMigrationRules.js';
import { modelSheetOf } from './finProjectModel.service.js';

/**
 * test.txt V2-V, SOC-F007 (2026-12-23): a preview of what changes, then a migration the user confirms with explicit choices.
 * What the new model no longer holds is set aside in the project's archive, never deleted.
 */
const archives = (project) => (Array.isArray(project.modelArchive) ? project.modelArchive : []);

async function prepare(prisma, ctx, projectId, to) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'manage');
  const from = modelSheetOf(project);
  if (!from) throw new HttpError(422, 'This project has no model sheet', { reason: 'notModelSheet' });
  if (!SHEET_MODELS.includes(to)) throw new HttpError(422, 'Unknown model', { reason: 'unknownModel' });
  if (to === from) throw new HttpError(422, 'The project already uses this model', { reason: 'sameModel' });
  if (project.phase === 'closed' || project.phase === 'abandoned') throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  const diff = diffModels(SHEETS[from], SHEETS[to]);
  return { project, from, diff, needed: choicesNeeded(project.modelFile ?? {}, diff) };
}

export async function migrationPreview(prisma, ctx, projectId, to) {
  const { project, from, diff, needed } = await prepare(prisma, ctx, projectId, to);
  const projection = migrate(project.modelFile ?? {}, SHEETS[from], SHEETS[to], {});
  return { from, to, diff, choicesNeeded: needed, setAside: projection.report, archives: archives(project).length, version: project.version };
}

export async function applyMigration(prisma, ctx, projectId, body, ifMatch) {
  const { project, from, diff, needed } = await prepare(prisma, ctx, projectId, body.to);
  checkVersion(project, ifMatch);
  const choices = body.choices ?? {};
  const missing = needed.filter((id) => !choices[id]);
  if (missing.length > 0) throw new HttpError(422, 'Choose what to do with these sections', { reason: 'choiceRequired', sections: missing });
  const toIds = new Set(SHEETS[body.to].map((s) => s.id));
  const bad = Object.entries(choices).filter(([id, c]) => c !== 'archiver' && !(typeof c === 'string' && c.startsWith('vers:') && toIds.has(c.slice(5))) || !diff.removed.includes(id));
  if (bad.length > 0) throw new HttpError(422, 'A choice is not valid', { reason: 'invalidChoice', sections: bad.map(([id]) => id) });
  const result = migrate(project.modelFile ?? {}, SHEETS[from], SHEETS[body.to], choices);
  const entry = { at: new Date().toISOString(), by: ctx.member.userId, from, to: body.to, archive: result.archive, report: result.report };
  const stored = Object.keys(result.archive).length > 0 ? [...archives(project), entry] : archives(project);
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessProject.updateMany({
      where: { id: projectId, version: project.version },
      data: { dossier: { ...project.dossier, model: body.to }, modelFile: result.data, modelArchive: stored, version: { increment: 1 } },
    });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.modelMigration', objectType: 'project', objectId: projectId, details: { from, to: body.to, choices, archived: Object.keys(result.archive) } });
    return { from, to: body.to, donnees: result.data, setAside: result.report, archives: stored.length };
  });
}
