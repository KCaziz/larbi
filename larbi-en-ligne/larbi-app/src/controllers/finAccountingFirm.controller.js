import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import {
  answerPiece,
  assignAnomaly,
  clientPassports,
  closeAnomaly,
  createReview,
  decidePiece,
  firmDirectory,
  firmJournal,
  grantMandate,
  listAnomalies,
  listPieces,
  organisationMandates,
  portfolio,
  preparePassportFor,
  requestPiece,
  reviewOf,
  revokeMandate,
  runControls,
  setMemberRole,
  addFirmMember,
  removeFirmMember,
  updateDossier,
  validateReview,
} from '../services/finAccountingFirm.service.js';

// R23 (2026-11-30): accounting firms (services/finAccountingFirm.service.js).

// ---- the organisation ----
export async function getOrgFirms(req, res) {
  const ctx = await resolveOrganization(prisma, req, 'org.read');
  res.json({ annuaire: await firmDirectory(prisma), mandats: await organisationMandates(prisma, ctx) });
}
export async function postOrgFirmMandate(req, res) {
  res.status(201).json({ mandat: await grantMandate(prisma, await resolveOrganization(prisma, req, 'mandates.manage'), req.body) });
}
export async function deleteOrgFirmMandate(req, res) {
  res.json({ mandat: await revokeMandate(prisma, await resolveOrganization(prisma, req, 'mandates.manage'), req.params.id) });
}
export async function postOrgPieceAnswer(req, res) {
  res.json({ piece: await answerPiece(prisma, await resolveOrganization(prisma, req, 'documents.write'), req.params.id, req.body) });
}

// ---- the firm ----
const space = (req) => req.params.id;
export const getPortfolio = async (req, res) => res.json(await portfolio(prisma, req.user, space(req), { status: req.query.status, memberId: req.query.memberId }));
export const putDossier = async (req, res) => res.json({ mandat: await updateDossier(prisma, req.user, space(req), req.params.sub, req.body) });
export const postFirmMember = async (req, res) => res.status(201).json({ membre: await addFirmMember(prisma, req.user, space(req), req.body) });
export const deleteFirmMember = async (req, res) => res.json(await removeFirmMember(prisma, req.user, space(req), req.params.sub));
export const putFirmMember = async (req, res) => res.json({ membre: await setMemberRole(prisma, req.user, space(req), req.params.sub, req.body) });
export const getPieces = async (req, res) => res.json({ pieces: await listPieces(prisma, req.user, space(req), req.query) });
export const postPiece = async (req, res) => res.status(201).json({ piece: await requestPiece(prisma, req.user, space(req), req.body) });
export const putPiece = async (req, res) => res.json({ piece: await decidePiece(prisma, req.user, space(req), req.params.sub, req.body) });
export const getAnomalies = async (req, res) => res.json({ anomalies: await listAnomalies(prisma, req.user, space(req), req.query) });
export const postControls = async (req, res) => res.json(await runControls(prisma, req.user, space(req), req.params.sub));
export const putAnomalyAssign = async (req, res) => res.json({ anomalie: await assignAnomaly(prisma, req.user, space(req), req.params.sub, req.body) });
export const putAnomalyClose = async (req, res) => res.json({ anomalie: await closeAnomaly(prisma, req.user, space(req), req.params.sub, req.body) });
export const getReview = async (req, res) => res.json(await reviewOf(prisma, req.user, space(req), req.params.sub));
export const postReview = async (req, res) => res.status(201).json({ revue: await createReview(prisma, req.user, space(req), req.params.sub, req.body) });
export const postReviewValidation = async (req, res) => res.json({ revue: await validateReview(prisma, req.user, space(req), req.params.sub) });
export const getClientPassports = async (req, res) => res.json({ passeports: await clientPassports(prisma, req.user, space(req), req.params.sub) });
export const postClientPassport = async (req, res) => res.status(201).json({ passeport: await preparePassportFor(prisma, req.user, space(req), req.params.sub, req.body) });
export const getFirmJournal = async (req, res) => res.json({ journal: await firmJournal(prisma, req.user, space(req), { mandateId: req.query.mandateId }) });
