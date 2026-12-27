import { HttpError } from '../utils/httpError.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';
import { SHEETS, SHEET_MODELS, describe } from '../constants/finProjectModelSheets.js';

/**
 * test.txt V2-J, models GP03 to GP10 (2026-12-23): the project records the sections of its model (the requirements of the
 * client's workbook) and the server computes each check from them. The screen draws what `describe` says and shows what
 * `checks` answers; it never computes. An unknown stays unknown, a rule nobody validated stays « à vérifier ».
 */

export const modelSheetOf = (project) => (SHEET_MODELS.includes(project.dossier?.model) ? project.dossier.model : null);

const MAX_ROWS = 100;
const TEXT_MAX = 500;

/** One value of a field: its type decides what is accepted; a wrong type is refused with the field named. */
function cleanValue(field, value) {
  if (value === null || value === undefined || value === '') return undefined;
  const bad = () => new HttpError(422, `Invalid value for ${field.key}`, { reason: 'invalidField', field: field.key });
  switch (field.type) {
    case 'text':
      if (typeof value !== 'string' || value.length > TEXT_MAX) throw bad();
      return value.trim();
    case 'date':
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) throw bad();
      return value;
    case 'amount':
      if (!Number.isInteger(value) || value < 0 || value > 1e13) throw bad();
      return value;
    case 'int':
      if (!Number.isInteger(value) || value < 0 || value > 1e9) throw bad();
      return value;
    case 'pct':
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1000) throw bad();
      return value;
    case 'bool':
      if (typeof value !== 'boolean') throw bad();
      return value;
    case 'select':
      if (!field.options.includes(value)) throw bad();
      return value;
    default:
      throw bad();
  }
}

function cleanRecord(fields, record, sectionId) {
  if (record === null || typeof record !== 'object' || Array.isArray(record)) throw new HttpError(422, 'A record is expected', { reason: 'invalidSection', section: sectionId });
  const known = new Set(fields.map((f) => f.key));
  for (const key of Object.keys(record)) if (!known.has(key)) throw new HttpError(422, `Unknown field ${key}`, { reason: 'invalidField', field: key, section: sectionId });
  const out = {};
  for (const field of fields) {
    const value = cleanValue(field, record[field.key]);
    if (value !== undefined) out[field.key] = value;
  }
  return out;
}

/** The whole file of a model, cleaned section by section. A section the model does not have is refused. */
export function cleanModelFile(model, data) {
  const sections = SHEETS[model];
  const byId = new Map(sections.map((s) => [s.id, s]));
  const out = {};
  for (const [id, value] of Object.entries(data ?? {})) {
    const section = byId.get(id);
    if (!section) throw new HttpError(422, `Unknown section ${id}`, { reason: 'invalidSection', section: id });
    if (section.list) {
      if (!Array.isArray(value) || value.length > MAX_ROWS) throw new HttpError(422, 'A list is expected', { reason: 'invalidSection', section: id });
      out[id] = value.map((row) => cleanRecord(section.fields, row, id));
    } else {
      out[id] = cleanRecord(section.fields, value, id);
    }
  }
  return out;
}

/** Every check of the model, from what is recorded. A section nobody filled answers « non calculé ». */
export function modelChecks(model, data, now = new Date(), context = null) {
  // `_ctx`: what the application already holds for this project (payroll, lots, fundings, pieces, obligations), never typed again.
  const all = { ...(data ?? {}), ...(context ? { _ctx: context } : {}) };
  return SHEETS[model].map((section) => {
    const value = data?.[section.id];
    const input = section.list ? (Array.isArray(value) ? value : []) : (value ?? {});
    return { id: section.id, ...section.calc(input, now, all) };
  });
}

const lowerOf = (v) => String(v ?? '').trim().toLowerCase();

/**
 * 2026-12-23 (GP05-F006, GP07-F007, GP08-F005, GP10-F003, GP10-F005): the real data a check compares the sheet with —
 * the payroll of the month, the project's lots, its received fundings, its validated pieces, its obligations.
 */
export async function modelContext(prisma, ctx, project, model, data) {
  const c = {};
  if (model === 'GP05') {
    const period = data?.['GP05-F006']?.period;
    if (/^\d{4}-\d{2}$/.test(period ?? '')) {
      const run = await prisma.finPayrollRun.findFirst({ where: { businessId: ctx.business.id, period }, include: { slips: true } });
      c.payroll = run ? { period, status: run.status, total: Math.round(run.slips.reduce((s, x) => s + (x.gross ?? 0) + (x.employerContrib ?? 0), 0)) } : { period, status: null, total: null };
    }
  }
  if (model === 'GP08') c.lots = (await prisma.finProjectWorkPackage.findMany({ where: { projectId: project.id }, select: { title: true } })).map((x) => lowerOf(x.title));
  if (model === 'GP10') {
    const fundings = await prisma.finBusinessProjectFunding.findMany({ where: { projectId: project.id, status: 'received' }, select: { amount: true, currency: true } });
    c.fundings = { count: fundings.length, total: fundings.filter((f) => f.currency === project.currency).reduce((s, f) => s + f.amount, 0), currency: project.currency };
    c.pieces = (await prisma.finProjectPiece.findMany({ where: { projectId: project.id, state: { in: ['validated', 'acknowledged'] } }, select: { label: true } })).map((x) => lowerOf(x.label));
  }
  if (model === 'GP07') c.obligations = await prisma.finProjectObligation.count({ where: { projectId: project.id, state: { not: 'not_applicable' } } });
  return c;
}

export async function modelView(prisma, ctx, projectId) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'read');
  const model = modelSheetOf(project);
  // The screen asks every project: a project of another model has nothing to show here.
  if (!model) return { applicable: false };
  const data = project.modelFile ?? {};
  return { applicable: true, modele: model, version: project.version, sections: describe(model), donnees: data, controles: modelChecks(model, data, new Date(), await modelContext(prisma, ctx, project, model, data)) };
}

export async function saveModelFile(prisma, ctx, projectId, body, ifMatch) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'contribute');
  checkVersion(project, ifMatch);
  const model = modelSheetOf(project);
  if (!model) throw new HttpError(422, 'This project has no model sheet', { reason: 'notModelSheet' });
  if (project.phase === 'closed' || project.phase === 'abandoned') throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  const data = cleanModelFile(model, body.data);
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessProject.updateMany({ where: { id: projectId, version: project.version }, data: { modelFile: data, version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.modelFile', objectType: 'project', objectId: projectId, details: { model, avant: project.modelFile ?? null, apres: data } });
    return { donnees: data, controles: modelChecks(model, data, new Date(), await modelContext(tx, ctx, project, model, data)) };
  });
}
