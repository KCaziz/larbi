import { prisma } from '../config/prisma.js';
import { listPortfolioSnapshots, takePortfolioSnapshot } from '../services/finFirmSnapshot.service.js';
import { closingOf, firmClosingOf, firmStep, orgStep } from '../services/finClosing.service.js';
import { createMission, decideTime, declareQuality, firmBooksChoices, invoiceMission, listMissions, recordTime, setFirmBooks, setFirmMfa, updateMission } from '../services/finFirmMission.service.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { createToken, createWebhook, deleteWebhook, listTokens, listWebhooks, retryDelivery, revokeToken, updateWebhook } from '../services/finFirmApi.service.js';
import {
  answerPiece,
  assignAnomaly,
  clientFinancingNeed,
  clientPassports,
  clientPilotProgress,
  closeAnomaly,
  createReview,
  decidePiece,
  firmDirectory,
  firmJournal,
  firmSearch,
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
// TST-00130: verified snapshots of the firm's portfolio.
export const getPortfolioSnapshots = async (req, res) => res.json(await listPortfolioSnapshots(prisma, req.user, space(req)));
export const postPortfolioSnapshot = async (req, res) => res.status(201).json({ instantane: await takePortfolioSnapshot(prisma, req.user, space(req)) });
export const getFirmSearch = async (req, res) => res.json(await firmSearch(prisma, req.user, space(req), req.query));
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
export const getClientFinancingNeed = async (req, res) => {
  const pick = (key) => (typeof req.query[key] === 'string' ? req.query[key].slice(0, 20) : undefined);
  res.json(await clientFinancingNeed(prisma, req.user, space(req), req.params.sub, { mois: pick('mois'), marge: pick('marge'), croissance: pick('croissance'), apport: pick('apport'), subvention: pick('subvention'), subventionObtenue: pick('subventionObtenue') }));
};
export const getClientPilotProgress = async (req, res) => res.json(await clientPilotProgress(prisma, req.user, space(req), req.params.sub));
export const getClientPassports = async (req, res) => res.json({ passeports: await clientPassports(prisma, req.user, space(req), req.params.sub) });
export const postClientPassport = async (req, res) => res.status(201).json({ passeport: await preparePassportFor(prisma, req.user, space(req), req.params.sub, req.body) });
export const getFirmJournal = async (req, res) => res.json({ journal: await firmJournal(prisma, req.user, space(req), { mandateId: req.query.mandateId }) });

// complement 3 (2026-12-19): the professional quality, the missions and time, the closing circuit.
export const putFirmMfa = async (req, res) => res.json(await setFirmMfa(prisma, req.user, space(req), req.body));
export const putFirmQuality = async (req, res) => res.json({ membre: await declareQuality(prisma, req.user, space(req), req.body) });
export const getFirmMissions = async (req, res) => res.json(await listMissions(prisma, req.user, space(req), { mandateId: req.query.mandateId }));
export const postFirmMission = async (req, res) => res.status(201).json({ mission: await createMission(prisma, req.user, space(req), req.body) });
export const putFirmMission = async (req, res) => res.json({ mission: await updateMission(prisma, req.user, space(req), req.params.sub, req.body) });
// complement 3: the fees in the firm's own books.
export const getFirmBooks = async (req, res) => res.json(await firmBooksChoices(prisma, req.user, space(req)));
export const putFirmBooks = async (req, res) => res.json(await setFirmBooks(prisma, req.user, space(req), req.body));
// complement 3, part 06: the firm's API tokens and webhooks.
export const getFirmApiTokens = async (req, res) => res.json(await listTokens(prisma, req.user, space(req)));
export const postFirmApiToken = async (req, res) => res.status(201).json(await createToken(prisma, req.user, space(req), req.body));
export const deleteFirmApiToken = async (req, res) => res.json(await revokeToken(prisma, req.user, space(req), req.params.sub));
export const getFirmWebhooks = async (req, res) => res.json(await listWebhooks(prisma, req.user, space(req)));
export const postFirmWebhook = async (req, res) => res.status(201).json(await createWebhook(prisma, req.user, space(req), req.body));
export const putFirmWebhook = async (req, res) => res.json(await updateWebhook(prisma, req.user, space(req), req.params.sub, req.body));
export const deleteFirmWebhook = async (req, res) => res.json(await deleteWebhook(prisma, req.user, space(req), req.params.sub));
export const postFirmWebhookRetry = async (req, res) => res.json(await retryDelivery(prisma, req.user, space(req), req.params.sub));
export const postFirmInvoice = async (req, res) => res.status(201).json(await invoiceMission(prisma, req.user, space(req), req.params.sub));
export const postFirmTime = async (req, res) => res.status(201).json({ temps: await recordTime(prisma, req.user, space(req), req.params.sub, req.body) });
export const postFirmTimeStep = async (req, res) => res.json({ temps: await decideTime(prisma, req.user, space(req), req.params.sub, req.params.entry, req.params.step) });
export const getFirmClosing = async (req, res) => res.json({ cloture: await firmClosingOf(prisma, req.user, space(req), req.params.sub, Number(req.params.year)) });
export const postFirmClosingStep = async (req, res) => res.json({ cloture: await firmStep(prisma, req.user, space(req), req.params.sub, Number(req.params.year), req.params.step, req.body ?? {}) });
export const getOrgClosing = async (req, res) => res.json({ cloture: await closingOf(prisma, await resolveOrganization(prisma, req, 'ledger.read'), Number(req.params.year)) });
export const postOrgClosingStep = async (req, res) => res.json({ cloture: await orgStep(prisma, await resolveOrganization(prisma, req, 'ledger.read'), Number(req.params.year), req.params.step, req.body ?? {}) });
