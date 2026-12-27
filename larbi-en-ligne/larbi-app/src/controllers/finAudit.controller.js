import { prisma } from '../config/prisma.js';
import { HttpError } from '../utils/httpError.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { sendStoredMedia } from '../services/mediaResponse.js';
import { auditAnswerFieldsSchema, auditItemFieldsSchema } from '../validation/finBusiness.schemas.js';
import { fields, withOptionalFile } from '../utils/optionalUpload.js';
import {
  addItem,
  answerRequest,
  appoint,
  auditHome,
  auditorItemFile,
  closeItem,
  declareAuditQuality,
  documentFileFor,
  exportFor,
  listItems,
  organisationAppointments,
  organisationItemFile,
  organisationItems,
  READS,
  readFor,
  respond,
  revokeAppointment,
} from '../services/finAudit.service.js';

// test.txt F2: the statutory auditors' space and the organisation's side of the appointment.
const org = (req, action) => resolveOrganization(prisma, req, action);

const which = (req) => (req.query.which === 'response' ? 'response' : 'item');

// ---- the organisation ----
export const getOrgAuditors = async (req, res) => res.json(await organisationAppointments(prisma, await org(req, 'org.read')));
export const postOrgAppoint = async (req, res) => res.status(201).json({ nomination: await appoint(prisma, await org(req, 'mandates.manage'), req.body) });
export const postOrgRevoke = async (req, res) => res.json({ nomination: await revokeAppointment(prisma, await org(req, 'mandates.manage'), req.params.id, req.body) });
export const getOrgAuditItems = async (req, res) => res.json(await organisationItems(prisma, await org(req, 'org.read'), req.params.id));
export const postOrgAuditAnswer = async (req, res) =>
  res.status(201).json({
    point: await withOptionalFile(
      req,
      async () => ({ ctx: await org(req, 'documents.write'), body: fields(auditAnswerFieldsSchema, req.body) }),
      ({ ctx, body }, stored, sha256) => answerRequest(prisma, ctx, req.params.id, req.params.item, body, stored, sha256),
    ),
  });
export async function getOrgAuditFile(req, res) {
  sendStoredMedia(res, await organisationItemFile(prisma, await org(req, 'org.read'), req.params.id, req.params.item, which(req)));
}

// ---- the auditors' space ----
export const getAuditHome = async (req, res) => res.json(await auditHome(prisma, req.user, req.params.id));
export const postAuditQuality = async (req, res) => res.json(await declareAuditQuality(prisma, req.user, req.params.id, req.body));
export const postAuditRespond = async (req, res) => res.json({ nomination: await respond(prisma, req.user, req.params.id, req.params.sub, req.body) });
export async function getAuditReading(req, res) {
  if (!READS.includes(req.params.what)) throw new HttpError(404, 'Unknown reading', { reason: 'readingUnknown' });
  res.json(await readFor(prisma, req.user, req.params.id, req.params.sub, req.params.what, req.query));
}
export const getAuditExport = async (req, res) => {
  const data = await exportFor(prisma, req.user, req.params.id, req.params.sub, req.query);
  res.setHeader('Content-Disposition', 'attachment; filename="commissariat-export.json"');
  res.json(data);
};
export async function getAuditDocumentFile(req, res) {
  sendStoredMedia(res, await documentFileFor(prisma, req.user, req.params.id, req.params.sub, req.params.doc));
}
// F2f: the reading is read-only — any other verb on it is refused, whoever asks.
export const refuseWrite = () => {
  throw new HttpError(403, 'A statutory auditor reads only', { reason: 'auditReadOnly' });
};
export const getAuditItems = async (req, res) => res.json(await listItems(prisma, req.user, req.params.id, req.params.sub));
export const postAuditItem = async (req, res) =>
  res.status(201).json({
    point: await withOptionalFile(
      req,
      async () => fields(auditItemFieldsSchema, req.body),
      (body, stored, sha256) => addItem(prisma, req.user, req.params.id, req.params.sub, body, stored, sha256),
    ),
  });
export const postAuditClose = async (req, res) => res.json({ point: await closeItem(prisma, req.user, req.params.id, req.params.sub, req.params.item) });
export async function getAuditItemFile(req, res) {
  sendStoredMedia(res, await auditorItemFile(prisma, req.user, req.params.id, req.params.sub, req.params.item, which(req)));
}
