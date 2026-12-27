import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import {
  controlDefinition,
  deleteTemplate,
  dataState,
  exportCenter,
  generateReport,
  openSharedReport,
  previewReport,
  reportAudit,
  reportCsv,
  reportDetail,
  reportJson,
  reportPrinted,
  reportXlsx,
  reportHistory,
  reportsHome,
  revokeReportShare,
  saveTemplate,
  shareReport,
  sharedReportCsv,
} from '../services/finReports.service.js';

// ECR-0149 / ECR-0150 / ECR-0151 (2026-12-07): management reports.
const read = (req) => resolveOrganization(prisma, req, 'reports.read');
const write = (req) => resolveOrganization(prisma, req, 'reports.write');
const sendCsv = (res, { name, body }) => {
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${name}"`);
  res.send(body);
};

export const getReportsHome = async (req, res) => res.json(await reportsHome(prisma, await read(req)));
export const postReportPreview = async (req, res) => res.json({ resultat: await previewReport(prisma, await read(req), req.body) });
export const postReportControl = async (req, res) => {
  await read(req);
  res.json(controlDefinition(req.body.definition));
};
export const postTemplate = async (req, res) => res.status(201).json({ modele: await saveTemplate(prisma, await write(req), req.body) });
export const putTemplate = async (req, res) => res.json({ modele: await saveTemplate(prisma, await write(req), req.body, req.params.id) });
export const removeTemplate = async (req, res) => res.json(await deleteTemplate(prisma, await write(req), req.params.id));
export const postReport = async (req, res) => res.status(201).json({ rapport: await generateReport(prisma, await write(req), req.body) });
export const getReportHistory = async (req, res) => res.json({ rapports: await reportHistory(prisma, await read(req)) });
export const getReport = async (req, res) => res.json({ rapport: await reportDetail(prisma, await read(req), req.params.id) });
export const getReportCsv = async (req, res) => sendCsv(res, await reportCsv(prisma, await read(req), req.params.id));
export const getReportXlsx = async (req, res) => {
  const { name, body } = await reportXlsx(prisma, await read(req), req.params.id);
  res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.set('Content-Disposition', `attachment; filename="${name}"`);
  res.send(body);
};
export const getReportJson = async (req, res) => {
  const { name, body } = await reportJson(prisma, await read(req), req.params.id);
  res.set('Content-Type', 'application/json; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${name}"`);
  res.send(body);
};
export const postReportPrinted = async (req, res) => res.json(await reportPrinted(prisma, await read(req), req.params.id));
// R56-13 (ECR-0016, 0189, 0322, 0349): the exports and archives centre.
// R60-53: the state of the books, for those who read the ledger.
export const getDataState = async (req, res) => res.json(await dataState(prisma, await resolveOrganization(prisma, req, 'ledger.read')));
export const getExportCenter = async (req, res) => res.json(await exportCenter(prisma, await read(req)));
export const postReportShare = async (req, res) => res.status(201).json(await shareReport(prisma, await write(req), req.params.id, req.body));
export const postReportUnshare = async (req, res) => res.json({ rapport: await revokeReportShare(prisma, await write(req), req.params.id, req.params.shareId) });
export const getReportAudit = async (req, res) => res.json(await reportAudit(prisma, await read(req), req.params.id));

export const getSharedReport = async (req, res) => res.json(await openSharedReport(prisma, req.params.secret));
export const getSharedReportCsv = async (req, res) => sendCsv(res, await sharedReportCsv(prisma, req.params.secret));
