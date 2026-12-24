import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';
import { cashPlanQuerySchema, dashboardQuerySchema } from '../validation/finBusiness.schemas.js';
import { vaultQuerySchema } from '../validation/finVaultImports.schemas.js';
import { businessCashPlanCsv, exportDocuments } from './finBusiness.service.js';
import { customersCsv } from './finCustomers.service.js';
import { vaultCsv } from './finVault.service.js';
import { journal } from './finOrganization.service.js';
import { createNotification } from './finNotification.service.js';
import { readStored, removeStored, storeBytes } from './storage.service.js';
import { csvToLines, textPdf } from '../utils/simplePdf.js';
import { permissionsOf } from '../constants/finOrganization.js';
import { actionOpenToRole } from '../constants/finPublicModules.js';
import { formulaVersions } from '../constants/finBusiness.js';
import { readFileSync } from 'node:fs';

/**
 * SRV-0209 (2026-12-24): « source et version » — every exported file says what it was made from: the version of the
 * application, the version of the formulas (a short print of the registry, which changes whenever one formula does),
 * and the last event of the organisation it includes, so two files can be told apart and dated.
 */
const APP_VERSION = (() => {
  try {
    return JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
  } catch {
    return '0.0.0';
  }
})();
export async function sourceOf(prisma, ctx, now = new Date()) {
  const formulas = createHash('sha256').update(JSON.stringify(formulaVersions())).digest('hex').slice(0, 10);
  const last = await prisma.finOutboxEvent.findFirst({ where: { businessId: ctx.business.id }, orderBy: { seq: 'desc' }, select: { seq: true } });
  return { application: APP_VERSION, formules: formulas, sequence: last?.seq ?? 0, le: now.toISOString() };
}
export const sourceLine = (s) => `# Source : FINCLUDIA ${s.application} · formules ${s.formules} · événement ${s.sequence} · ${s.le}`;

/**
 * SRV-0020 / SRV-0155 / SRV-0132 / ECR-0016 (2026-12-24) — exports taken in the background.
 *
 * A person asks for an export; the answer comes at once (« en préparation »), the server builds the file after the
 * answer, keeps it encrypted, writes « export prêt » to the person's notifications and offers it for download — by the
 * person, with the rights of the module, or through a signed link that expires (7 days at most). The host puts the
 * application to sleep, so there is no queue: a job still pending after two minutes is shown as « interrompu » and can
 * simply be asked again. Nothing here changes the books.
 */
export const LINK_DAYS_MAX = 7;
export const KEEP_DAYS = 7;
const INTERRUPTED_AFTER_MS = 2 * 60 * 1000;
const MAX_BYTES = 50 * 1024 * 1024;

const parseWith = (schema, query) => {
  const parsed = schema.safeParse(query ?? {});
  if (!parsed.success) throw new HttpError(400, 'Invalid export parameters', { reason: 'invalidQuery' });
  return parsed.data;
};

export const EXPORT_KINDS = {
  documents: { droit: 'finance.read', name: 'fincludia-pieces.csv', build: async (prisma, ctx, q) => ({ body: await exportDocuments(prisma, ctx, parseWith(dashboardQuerySchema, q)) }) },
  clients: { droit: 'customers.read', name: 'clients.csv', build: async (prisma, ctx) => customersCsv(prisma, ctx) },
  tresorerie: { droit: 'finance.read', name: 'tresorerie-13-semaines.csv', build: async (prisma, ctx, q) => ({ body: await businessCashPlanCsv(prisma, ctx, parseWith(cashPlanQuerySchema, q)) }) },
  coffre: {
    droit: 'vault.read',
    name: 'coffre-documents.csv',
    build: async (prisma, ctx, q) => {
      const v = parseWith(vaultQuerySchema, q);
      return { body: await vaultCsv(prisma, ctx, { type: v.type ?? null, q: v.q ?? null, revoques: v.revoques === 'true' }) };
    },
  },
};

const log = (tx, ctx, action, objectId, details = {}) =>
  journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action, objectType: 'export', objectId, details });

const view = (job, now = new Date()) => ({
  id: job.id,
  module: job.kind,
  format: job.format,
  etat: job.status === 'pending' && now - new Date(job.createdAt) > INTERRUPTED_AFTER_MS ? 'interrompu' : job.status === 'ready' && new Date(job.expiresAt) < now ? 'expire' : job.status === 'ready' ? 'pret' : job.status === 'failed' ? 'echec' : 'en_preparation',
  raison: job.failure ?? null,
  nomFichier: job.fileName,
  octets: job.bytes,
  lignes: job.rowCount,
  empreinte: job.fingerprint,
  demandeLe: job.createdAt,
  pretLe: job.readyAt,
  expireLe: job.expiresAt,
});

async function build(prisma, ctx, jobId) {
  const job = await prisma.finExportJob.findUnique({ where: { id: jobId } });
  if (!job || job.status !== 'pending') return;
  const kind = EXPORT_KINDS[job.kind];
  try {
    const made = await kind.build(prisma, ctx, job.params);
    const source = await sourceOf(prisma, ctx);
    const rowsText = String(made.body ?? '');
    const csvText = `${rowsText.replace(/\s+$/, '')}\r\n${sourceLine(source)}\r\n`;
    // ECR-0016 (24/12): a PDF produced by the server from the same rows as the CSV.
    const pdf = job.format === 'pdf';
    const body = pdf ? textPdf(`${ctx.business.name} — ${job.kind}`, csvToLines(csvText), { footer: `${new Date().toISOString().slice(0, 10)} - ref. ${job.id.slice(0, 8)}`, watermark: `${(ctx.member.email ?? '').slice(0, 40)} ${new Date().toISOString().slice(0, 10)} ${job.id.slice(0, 8)}` }) : Buffer.from(csvText, 'utf8');
    if (body.length > MAX_BYTES) {
      await prisma.finExportJob.update({ where: { id: jobId }, data: { status: 'failed', failure: 'tooLarge' } });
      return;
    }
    const storageKey = await storeBytes(body, pdf ? 'pdf' : 'csv');
    const rowCount = Math.max(0, rowsText.split('\n').filter((l) => l.trim() !== '').length - 1);
    await prisma.finExportJob.update({
      where: { id: jobId },
      data: { status: 'ready', storageKey, fileName: (pdf ? (made.name ?? kind.name).replace(/\.csv$/, '.pdf') : made.name ?? kind.name).slice(0, 120), bytes: body.length, rowCount, fingerprint: createHash('sha256').update(body).digest('hex'), readyAt: new Date() },
    });
    await createNotification(prisma, job.requestedById, { type: 'export_ready', params: { organisation: ctx.business.name, module: job.kind, format: job.format }, link: '/entreprise', referenceId: jobId });
  } catch (error) {
    await prisma.finExportJob.update({ where: { id: jobId }, data: { status: 'failed', failure: 'buildFailed' } }).catch(() => {});
    if (env.nodeEnv !== 'test') console.error('export job failed', jobId, error?.message);
  }
}

/** Asks for an export: answers at once, builds after the answer. */
export async function startExport(prisma, ctx, { kind, query = {}, format = 'csv' }) {
  const def = EXPORT_KINDS[kind];
  if (!def) throw new HttpError(400, 'Unknown export', { reason: 'unknownExport' });
  if (!(ctx.permissions ?? []).includes(def.droit)) throw new HttpError(403, 'Not allowed to take this export', { reason: 'forbidden' });
  // The parameters are checked now, so a wrong request is refused here and not discovered in the background.
  if (kind === 'documents') parseWith(dashboardQuerySchema, query);
  if (kind === 'tresorerie') parseWith(cashPlanQuerySchema, query);
  if (kind === 'coffre') parseWith(vaultQuerySchema, query);
  const pending = await prisma.finExportJob.count({ where: { businessId: ctx.business.id, requestedById: ctx.member.userId, status: 'pending', createdAt: { gte: new Date(Date.now() - INTERRUPTED_AFTER_MS) } } });
  if (pending >= 3) throw new HttpError(429, 'Too many exports in preparation', { reason: 'tooManyPending' });
  const job = await prisma.$transaction(async (tx) => {
    const created = await tx.finExportJob.create({ data: { businessId: ctx.business.id, kind, format: format === 'pdf' ? 'pdf' : 'csv', params: query, requestedById: ctx.member.userId, expiresAt: new Date(Date.now() + KEEP_DAYS * 86400000) } });
    await log(tx, ctx, 'export.requested', created.id, { module: kind, format: format === 'pdf' ? 'pdf' : 'csv' });
    return created;
  });
  setImmediate(() => {
    build(prisma, ctx, job.id).catch(() => {});
  });
  return view(job);
}

/** Purges the files whose time has passed (best effort, on each listing). */
async function purgeExpired(prisma, businessId) {
  const old = await prisma.finExportJob.findMany({ where: { businessId, storageKey: { not: null }, expiresAt: { lt: new Date() } }, select: { id: true, storageKey: true } });
  if (old.length === 0) return;
  await removeStored(old.map((j) => j.storageKey));
  await prisma.finExportJob.updateMany({ where: { id: { in: old.map((j) => j.id) } }, data: { storageKey: null } });
}

export async function listExportJobs(prisma, ctx) {
  await purgeExpired(prisma, ctx.business.id);
  await runDueSchedules(prisma, ctx);
  const jobs = await prisma.finExportJob.findMany({ where: { businessId: ctx.business.id }, orderBy: { createdAt: 'desc' }, take: 50 });
  const mine = jobs.filter((j) => j.requestedById === ctx.member.userId || (ctx.permissions ?? []).includes('members.manage'));
  return { exports: mine.filter((j) => (ctx.permissions ?? []).includes(EXPORT_KINDS[j.kind]?.droit)).map((j) => view(j)), joursConservation: KEEP_DAYS, joursLienMax: LINK_DAYS_MAX };
}

async function jobOf(prisma, ctx, id) {
  const job = await prisma.finExportJob.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!job) throw new HttpError(404, 'Export not found', { reason: 'exportNotFound' });
  if (job.requestedById !== ctx.member.userId && !(ctx.permissions ?? []).includes('members.manage')) throw new HttpError(404, 'Export not found', { reason: 'exportNotFound' });
  if (!(ctx.permissions ?? []).includes(EXPORT_KINDS[job.kind]?.droit)) throw new HttpError(403, 'Not allowed to take this export', { reason: 'forbidden' });
  return job;
}

export const exportJobStatus = async (prisma, ctx, id) => view(await jobOf(prisma, ctx, id));

async function readyFile(job) {
  if (job.status !== 'ready' || !job.storageKey) throw new HttpError(409, 'The export is not ready', { reason: 'notReady' });
  if (new Date(job.expiresAt) < new Date()) throw new HttpError(410, 'The export has expired: ask for it again', { reason: 'expired' });
  return { name: job.fileName ?? 'export.csv', body: await readStored(job.storageKey), pdf: job.format === 'pdf' };
}

/** The file, for the person who asked (with the rights of the module). */
export async function downloadExport(prisma, ctx, id) {
  const job = await jobOf(prisma, ctx, id);
  const file = await readyFile(job);
  await log(prisma, ctx, 'export.downloaded', job.id, { module: job.kind, via: 'account' });
  return file;
}

// ---- the signed link ------------------------------------------------------------------------------------------------

const keyOf = () => createHmac('sha256', env.secretsKey ?? env.jwtSecret).update('export-link-v1').digest();
const sign = (payload) => createHmac('sha256', keyOf()).update(payload).digest('base64url');

/** A link that opens the file without an account, until a date (7 days at most, never beyond the file's own). */
export async function exportLink(prisma, ctx, id, { jours = LINK_DAYS_MAX } = {}) {
  const job = await jobOf(prisma, ctx, id);
  await readyFile(job);
  const days = Math.min(Math.max(1, Number(jours) || LINK_DAYS_MAX), LINK_DAYS_MAX);
  const until = Math.min(Date.now() + days * 86400000, new Date(job.expiresAt).getTime());
  const payload = Buffer.from(JSON.stringify({ j: job.id, e: Math.floor(until / 1000), n: randomBytes(6).toString('hex') })).toString('base64url');
  await log(prisma, ctx, 'export.linkCreated', job.id, { module: job.kind, until: new Date(until).toISOString() });
  return { jeton: `${payload}.${sign(payload)}`, expireLe: new Date(until).toISOString() };
}

/** Opens the file through a link: the signature, the date and the file are all checked; nothing else is revealed. */
export async function openExportLink(prisma, token) {
  const [payload, signature] = String(token ?? '').split('.');
  const wanted = payload ? sign(payload) : '';
  const same = signature && wanted.length === signature.length && timingSafeEqual(Buffer.from(signature), Buffer.from(wanted));
  if (!same) throw new HttpError(404, 'Link not found', { reason: 'linkNotFound' });
  let data;
  try {
    data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    throw new HttpError(404, 'Link not found', { reason: 'linkNotFound' });
  }
  if (!data?.j || !(data.e * 1000 > Date.now())) throw new HttpError(410, 'Link expired: ask for a new one', { reason: 'linkExpired' });
  const job = await prisma.finExportJob.findUnique({ where: { id: data.j } });
  if (!job) throw new HttpError(410, 'Link expired: ask for a new one', { reason: 'linkExpired' });
  const file = await readyFile(job);
  await journal(prisma, { businessId: job.businessId, actorId: job.requestedById, action: 'export.downloaded', objectType: 'export', objectId: job.id, details: { module: job.kind, via: 'link' } });
  return file;
}

// ---- scheduled exports (ECR-0016 « Planifier », 24/12) ---------------------------------------------------------------
//
// The host puts the application to sleep, so a schedule cannot fire at a fixed hour: an export due is taken at the first
// visit of the export centre after its date (by anyone of the organisation who reads the reports), on behalf of the person
// who planned it and with that person's rights at that moment — a right lost since stops the schedule. One export per
// due date, never a catch-up of the missed ones.
export const SCHEDULE_FREQUENCIES = { hebdomadaire: 7, mensuel: 30 };

const nextAfter = (date, frequency) => {
  const next = new Date(date);
  if (frequency === 'mensuel') next.setUTCMonth(next.getUTCMonth() + 1);
  else next.setUTCDate(next.getUTCDate() + SCHEDULE_FREQUENCIES[frequency]);
  return next;
};

const scheduleView = (s) => ({ id: s.id, module: s.kind, format: s.format, frequence: s.frequency, prochaineLe: s.nextRunAt, derniereLe: s.lastRunAt, actif: s.active, arret: s.stopReason ?? null });

export async function createSchedule(prisma, ctx, { kind, query = {}, format = 'csv', frequency, firstRunAt = null }) {
  const def = EXPORT_KINDS[kind];
  if (!def) throw new HttpError(400, 'Unknown export', { reason: 'unknownExport' });
  if (!(ctx.permissions ?? []).includes(def.droit)) throw new HttpError(403, 'Not allowed to take this export', { reason: 'forbidden' });
  if (kind === 'documents') parseWith(dashboardQuerySchema, query);
  if (kind === 'tresorerie') parseWith(cashPlanQuerySchema, query);
  if (kind === 'coffre') parseWith(vaultQuerySchema, query);
  const count = await prisma.finExportSchedule.count({ where: { businessId: ctx.business.id, active: true } });
  if (count >= 20) throw new HttpError(429, 'Too many scheduled exports', { reason: 'tooManySchedules' });
  return prisma.$transaction(async (tx) => {
    const created = await tx.finExportSchedule.create({
      data: { businessId: ctx.business.id, kind, format: format === 'pdf' ? 'pdf' : 'csv', params: query, frequency, requestedById: ctx.member.userId, nextRunAt: firstRunAt ? new Date(firstRunAt) : nextAfter(new Date(), frequency) },
    });
    await log(tx, ctx, 'export.scheduled', created.id, { module: kind, frequency });
    return scheduleView(created);
  });
}

export async function listSchedules(prisma, ctx) {
  const rows = await prisma.finExportSchedule.findMany({ where: { businessId: ctx.business.id }, orderBy: { createdAt: 'desc' }, take: 50 });
  return { planifications: rows.filter((s) => (ctx.permissions ?? []).includes(EXPORT_KINDS[s.kind]?.droit)).map(scheduleView), frequences: Object.keys(SCHEDULE_FREQUENCIES) };
}

export async function stopSchedule(prisma, ctx, id) {
  const row = await prisma.finExportSchedule.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!row || (row.requestedById !== ctx.member.userId && !(ctx.permissions ?? []).includes('members.manage'))) throw new HttpError(404, 'Schedule not found', { reason: 'scheduleNotFound' });
  await prisma.$transaction(async (tx) => {
    await tx.finExportSchedule.update({ where: { id }, data: { active: false, stopReason: 'stopped' } });
    await log(tx, ctx, 'export.scheduleStopped', id, { module: row.kind });
  });
}

/** Takes the exports due (at most five per visit), each in the name and with the rights of the person who planned it. */
export async function runDueSchedules(prisma, ctx, now = new Date()) {
  const due = await prisma.finExportSchedule.findMany({ where: { businessId: ctx.business.id, active: true, nextRunAt: { lte: now } }, orderBy: { nextRunAt: 'asc' }, take: 5 });
  for (const s of due) {
    // Claimed first (the next date moves on), so two visits at the same moment never take the same export twice.
    let next = nextAfter(s.nextRunAt, s.frequency);
    while (next <= now) next = nextAfter(next, s.frequency);
    const claimed = await prisma.finExportSchedule.updateMany({ where: { id: s.id, nextRunAt: s.nextRunAt }, data: { nextRunAt: next, lastRunAt: now } });
    if (claimed.count === 0) continue;
    const member = await prisma.finOrganizationMember.findFirst({ where: { businessId: ctx.business.id, userId: s.requestedById, status: 'active', revokedAt: null } });
    const inForce = member && (!member.expiresAt || member.expiresAt > now);
    const rights = inForce ? permissionsOf(member.role).filter((name) => actionOpenToRole(name, ctx.business.publicKey ?? null, member.role)) : [];
    if (!rights.includes(EXPORT_KINDS[s.kind]?.droit)) {
      await prisma.finExportSchedule.update({ where: { id: s.id }, data: { active: false, stopReason: 'rightLost' } });
      continue;
    }
    await startExport(prisma, { ...ctx, member: { ...ctx.member, userId: s.requestedById }, permissions: rights }, { kind: s.kind, query: s.params ?? {}, format: s.format }).catch(() => {});
  }
}
