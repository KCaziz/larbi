import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { createSchedule, downloadExport, exportJobStatus, exportLink, listExportJobs, listSchedules, openExportLink, startExport, stopSchedule } from '../services/finExportJobs.service.js';

// SRV-0020 / SRV-0155 / SRV-0132 (2026-12-24): exports taken in the background, downloaded by the person or through a signed link.
const read = (req) => resolveOrganization(prisma, req, 'reports.read');
const csv = (res, { name, body, pdf = false }) => {
  res.set('Content-Type', pdf ? 'application/pdf' : 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${String(name).replace(/[^\w.-]/g, '_')}"`);
  res.set('Cache-Control', 'private, no-store');
  res.send(body);
};

export const postExportJob = async (req, res) => res.status(202).json({ export: await startExport(prisma, await read(req), req.body) });
export const getExportJobs = async (req, res) => res.json(await listExportJobs(prisma, await read(req)));
export const getExportJob = async (req, res) => res.json({ export: await exportJobStatus(prisma, await read(req), req.params.id) });
export const getExportJobFile = async (req, res) => csv(res, await downloadExport(prisma, await read(req), req.params.id));
export const postExportJobLink = async (req, res) => res.status(201).json(await exportLink(prisma, await read(req), req.params.id, req.body));
export const getExportByLink = async (req, res) => csv(res, await openExportLink(prisma, req.params.token));

export const postExportSchedule = async (req, res) => res.status(201).json({ planification: await createSchedule(prisma, await read(req), req.body) });
export const getExportSchedules = async (req, res) => res.json(await listSchedules(prisma, await read(req)));
export async function deleteExportSchedule(req, res) {
  await stopSchedule(prisma, await read(req), req.params.id);
  res.status(204).end();
}
