import { linkMissionInvoice, missionView, unlinkMissionInvoice } from '../services/finProjectMission.service.js';
import { createFollowup, listFollowup, takeSnapshot, updateFollowup } from '../services/finFundingFollowup.service.js';
import { informationAge } from '../services/finFreshnessMeasures.service.js';
import { createHash } from 'node:crypto';
import { simulateImportCash } from '../services/finImportCash.service.js';
import * as work from '../services/finProjectWork.service.js';
import * as cohortAccess from '../services/finCohortAccess.service.js';
import * as smart from '../services/finProjectSmart.service.js';
import * as gp01 from '../services/finProjectGp01.service.js';
import * as tradeProject from '../services/finProjectTrade.service.js';
import * as modelSheet from '../services/finProjectModel.service.js';
import * as hypotheses from '../services/finProjectHypotheses.service.js';
import * as budget from '../services/finProjectBudget.service.js';
import * as alerts from '../services/finProjectAlerts.service.js';
import * as capacity from '../services/finProjectCapacity.service.js';
import * as portfolio from '../services/finPortfolio.service.js';
import * as modelMigration from '../services/finProjectModelMigration.service.js';
import * as employerExt from '../services/finEmployerExtension.service.js';
import * as projectReportSvc from '../services/finProjectReport.service.js';
import * as startupInd from '../services/finStartupIndicators.service.js';
import { marginsView } from '../services/finMargins.service.js';
import * as projectKpi from '../services/finProjectKpi.service.js';
import * as followOn from '../services/finProjectFollowOn.service.js';
import { steeringView } from '../services/finProjectSteering.service.js';
import { projectPurchases } from '../services/finPurchasing.service.js';
import { portfolioSwot } from '../utils/projectPortfolioSwot.js';
import { tradeMatrix } from '../utils/tradeMatrix.js';
import { accessTo as projectAccess, need as projectNeed } from '../services/finDiaspora.service.js';
import * as projectCash from '../services/finProjectCash.service.js';
import * as projectHse from '../services/finProjectHse.service.js';
import * as labelReq from '../services/finLabelRequest.service.js';
import * as projectMandate from '../services/finProjectMandate.service.js';
import * as reviews from '../services/finProjectReview.service.js';
import * as gantt from '../services/finProjectGantt.service.js';
import { modulesView } from '../services/finProjectModules.service.js';
import * as changes from '../services/finProjectChange.service.js';
import * as allocations from '../services/finProjectAllocation.service.js';
import { projectCharter, projectQualification, saveCharter, saveQualification } from '../services/finProjectCharter.service.js';
import { moveProjectPhase, projectLifecycle } from '../services/finProjectLifecycle.service.js';
import { financerAnnotate, financerRank } from '../services/finPartnerPortal.service.js';
import { practiceProfile } from '../services/finPractice.service.js';
import { cockpit, simulatePurchase } from '../services/finCockpits.service.js';
import { closeAeYear, reopenAeYear } from '../services/finAeClosing.service.js';
import { officialStatements } from '../services/finLedgerOfficial.js';
import { saveSmallEntityClosing, smallEntityStatements } from '../services/finSmallEntity.service.js';
import { prisma } from '../config/prisma.js';
import { assertSourceActive } from '../services/finSources.service.js';
import { publicDashboards } from '../services/finBusinessDashboards.service.js';
import { managementIndicators } from '../services/finManagementIndicators.service.js';
import { listIndicatorEntries, saveIndicatorEntry } from '../services/finIndicatorEntries.service.js';
import { HttpError } from '../utils/httpError.js';
import { sendStoredMedia } from '../services/mediaResponse.js';
import { discardTemp, ingestUpload, readStored, removeStored } from '../services/storage.service.js';
import { INTERNATIONAL_SOLUTIONS, spaceOfPublic } from '../constants/userSpaces.js';
import { needsPremium, solutionsOf } from '../services/userSpaces.service.js';
import { officialRate } from '../services/finExchange.service.js';
import { backtest, investLabOverview, stockSheet } from '../services/investLab.service.js';
import {
  BUSINESS_BLOCKED_STATEMENTS,
  BUSINESS_LEGAL_FORMS,
  BUSINESS_PAYMENT_METHODS,
  COST_NATURES,
  DEFAULT_COST_NATURE,
  EXPENSE_CATEGORIES,
  REMINDER_CHANNELS,
} from '../constants/finBusiness.js';
import { MANDATE_SCOPES, ORGANIZATION_PUBLICS, ORGANIZATION_ROLES } from '../constants/finOrganization.js';
import { projectFrame } from '../constants/finProjects.js';
import { addExpense, addFunding, deleteFunding, updateFunding, addHoldingValue, addMilestone, approveBudget, createHolding, createProject, listPatrimony, listProjects, moveExpense, moveMilestone, projectExport, revokeShare, saveDossier, shareProject, swotVersions, updateProject } from '../services/finDiaspora.service.js';
import {
  addCommitment,
  createAbsence,
  createCampaign,
  createEmployee,
  createRequest,
  decideAbsence,
  listCampaigns,
  listEmployees,
  listRequests,
  moveCommitment,
  searchOffers,
  updateCampaign,
  updateJourneyStep,
  updateEmployee,
  withdrawRequest,
} from '../services/finLotG.service.js';
import { createThread, getThread, listThreads, reply, report } from '../services/forum.service.js';
import {
  answerCohort,
  answerMessage,
  assignFormation,
  cipReportCsv,
  cipReports,
  createCohort,
  createProgram,
  financerCloseMessage,
  financerCompare,
  financerFile,
  financerFiles,
  financerMessage,
  financerMessageFile,
  financerScenariosCsv,
  financerSetStatus,
  institutionExport,
  institutionView,
  inviteLearners,
  linkPlatform,
  listPlatforms,
  listReports,
  myCohorts,
  mySpaces,
  ownReportCsv,
  prepareReport,
  removeLearner,
  requestMessages,
  unassignFormation,
  updateProgram,
  validateReport,
} from '../services/finPartnerPortal.service.js';
import { answerRectification, askRectification, listRectifications, myRectifications } from '../services/finLegalRetention.service.js';
import { annualStatement, correctSlip, createRun, discardRun, getRun, linkEmployeeAccount, moveRun, myPayslips, payrollOverview, payslipPrint, setConditions, simulatePayslip, updateSlip, verifySeal } from '../services/finPayrollRun.service.js';
import { addCandidate, createTraining, createVacancy, decideTimesheet, moveCandidate, recordTimesheet, removeCandidate, removeRequirement, removeSkill, setRequirement, setSkill, staffOverview, updateTraining, updateVacancy } from '../services/finStaff.service.js';
import { searchHr } from '../services/finHrSearch.service.js';
import { matchPayment, paymentMatchView } from '../services/finPaymentBank.service.js';
import { autoMatch, bankView, closeYear, createAsset, disposeAsset, importBankStatement, listAssets, matchBankLine, proposeDepreciation } from '../services/finLedgerClose.service.js';
import {
  closePeriod,
  createAccount,
  createBankCheck,
  createEntry,
  discardEntry,
  importChart,
  importEntries,
  exportEntries,
  ledgerOfAccount,
  ledgerOverview,
  listEntries,
  moveEntry,
  proposeEntries,
  reopenPeriod,
  setMapping,
  updateEntry,
} from '../services/finLedger.service.js';
import { copilot, searchBusiness, simulate, simulatorCatalogue } from '../services/finBusinessTools.service.js';
import { compareFunding } from '../services/finFundingChoice.service.js';
import { compareTransfers } from '../services/finTransferChannels.service.js';
import { compareProjectModes } from '../services/finProjectModes.service.js';
import { formulaCatalogue, runFormula } from '../services/finFormulas.js';
import { compareOffers, compareStockMethods } from '../services/finOffersCompare.service.js';
import { compareStockLayouts } from '../services/finStockLayout.service.js';
import { orientNeed, comparePublicSchemes } from '../services/finFinancingGuide.service.js';
import { compareIslamic } from '../services/finIslamicCompare.service.js';
import { inviteGuest, listGuests, revokeGuest } from '../services/finProjectGuests.service.js';
import { getEmployerFile, hrDashboard, saveEmployerFile } from '../services/finHrFile.service.js';
import { addOperationCost, createOperation, importCashStart, listOperations, operationScenario, receiveOperation, setOperationPiece, tradeReferences, updateOperation } from '../services/finTrade.service.js';
import {
  businessCashPlan,
  businessCashPlanCsv,
  businessDashboard,
  createCashPosition,
  createItem,
  createStockMove,
  listBudgets,
  listCashPositions,
  listStock,
  setBudget,
  decideBudgetRevision,
  createContact,
  createCreditNote,
  createDeposit,
  createDocument,
  createPayment,
  createGroupedPayment,
  createReminder,
  discardDocument,
  exportDocuments,
  listContacts,
  listDocuments,
  listReminders,
  reminderOwners,
  moveDocument,
  issuanceProof,
  updateBusiness,
  updateDocument,
} from '../services/finBusiness.service.js';
import {
  answerInvitation,
  createOrganization,
  grantMandate,
  inviteMember,
  listJournal,
  listMembers,
  listMyOrganizations,
  requestSpace,
  resolveOrganization,
  revokeMandate,
  revokeMember,
  updateMember,
} from '../services/finOrganization.service.js';

// Espace entreprise (P7-02), devenu les ORGANISATIONS du référentiel du
// client (P13-05, lot A, 2026-11-23).
//
// Les adresses n'ont pas changé. L'organisation dont parle une requête vient
// de l'en-tête `X-Organisation` et de l'appartenance de la personne, contrôlée
// à chaque appel (membre actif, rôle, mandat) ; sans en-tête, c'est sa propre
// organisation, comme avant. Aucune adresse ne prend d'identifiant
// d'organisation : on ne lit pas celle d'un autre en changeant l'URL.

export function getReferences(req, res) {
  res.json({
    formesJuridiques: BUSINESS_LEGAL_FORMS,
    moyensReglement: BUSINESS_PAYMENT_METHODS,
    canauxRelance: REMINDER_CHANNELS,
    famillesDepense: EXPENSE_CATEGORIES,
    naturesCharge: COST_NATURES,
    natureParDefaut: DEFAULT_COST_NATURE,
    publics: ORGANIZATION_PUBLICS,
    roles: ORGANIZATION_ROLES,
    porteesMandat: MANDATE_SCOPES,
    // Publié avec les références : l'interface sait dès son premier appel ce
    // qu'elle ne pourra pas proposer, et pourquoi.
    etatsNonProduits: BUSINESS_BLOCKED_STATEMENTS,
  });
}

import { decideEbeAdjustment, listEbeAdjustments, proposeEbeAdjustment } from '../services/finEbeAdjustment.service.js';
const resolve = (req, action, options) => resolveOrganization(prisma, req, action, options);

// The current organisation, with the person's role and what it allows.
export async function getBusiness(req, res) {
  const ctx = await resolve(req, 'org.read', { optional: true });
  // AE correctifs T12: the statuses the organisation evolved through (same organisation, from a date).
  const statuts = ctx?.business ? await prisma.finBusinessStatusChange.findMany({ where: { businessId: ctx.business.id }, orderBy: { effectiveAt: 'asc' }, select: { fromStatus: true, toStatus: true, fromPublic: true, toPublic: true, effectiveAt: true, reason: true, createdAt: true } }) : [];
  // Point 25 (24/12): the date the profile was last saved, as an age (CAL-0078, same engine as the sources screen).
  res.json({ entreprise: ctx?.business ? { ...ctx.business, collecte: informationAge(ctx.business.updatedAt) } : null, role: ctx?.role ?? null, permissions: ctx?.permissions ?? [], modules: ctx?.modules ?? [], statuts });
}

// A new organisation: every adult may create one, and is its owner.
export async function postBusiness(req, res) {
  res.status(201).json({ entreprise: await createOrganization(prisma, req.user, req.body, requestSpace(req)) });
}

export async function putBusiness(req, res) {
  const ctx = await resolve(req, 'org.update');
  // R22: an organisation stays in its space — its public changes only within it.
  if (req.body.publicKey !== undefined && spaceOfPublic(req.body.publicKey) !== spaceOfPublic(ctx.business.publicKey)) {
    throw new HttpError(422, 'This public belongs to another space', { reason: 'publicOtherSpace' });
  }
  // R27: nor to an international solution the account has not opened.
  if (req.body.publicKey && INTERNATIONAL_SOLUTIONS.includes(req.body.publicKey) && !(await solutionsOf(prisma, req.user)).includes(req.body.publicKey)) {
    throw new HttpError(403, 'This solution is not open for this account', { reason: 'solutionClosed', publicKey: req.body.publicKey });
  }
  // R60-69: nor into a solution opened by an invitation, or with a premium that ended.
  if (req.body.publicKey && req.body.publicKey !== ctx.business.publicKey && needsPremium(req.user, req.body.publicKey)) {
    throw new HttpError(403, 'Moving an organisation into this space is reserved to premium accounts', { reason: 'premiumRequired' });
  }
  // R32-09: only the owner links an account, and only one of their own, open, in the organisation's currency.
  if (req.body.linkedAccountId !== undefined) {
    if (ctx.role !== 'owner') throw new HttpError(403, 'Only the owner links a personal account', { reason: 'ownerOnly' });
    if (req.body.linkedAccountId !== null) {
      const account = await prisma.finAccount.findFirst({ where: { id: req.body.linkedAccountId, userId: req.user.id, archivedAt: null, deletedAt: null }, select: { currency: true } });
      if (!account) throw new HttpError(404, 'Account not found');
      if (account.currency !== ctx.business.currency) throw new HttpError(422, 'The account must be in the organisation currency', { reason: 'linkedAccountCurrency', expected: ctx.business.currency });
    }
  }
  res.json({ entreprise: await updateBusiness(prisma, ctx, req.body, req.get('if-match')) });
}

export async function getOrganizations(req, res) {
  res.json(await listMyOrganizations(prisma, req.user, requestSpace(req)));
}

export async function getContacts(req, res) {
  res.json({ tiers: await listContacts(prisma, await resolve(req, 'finance.read'), req.query) });
}

export async function postContact(req, res) {
  res.status(201).json({ tiers: await createContact(prisma, await resolve(req, 'contacts.write'), req.body) });
}

export async function getDocuments(req, res) {
  res.json({ documents: await listDocuments(prisma, await resolve(req, 'finance.read'), req.query) });
}

export async function postDocument(req, res) {
  res.status(201).json({ document: await createDocument(prisma, await resolve(req, 'documents.write'), req.body, { creditCheck: true }) });
}

// ---- lot B : le cycle de facturation (19_CYCLE_FACTURE) ---------------------

export async function putDocument(req, res) {
  res.json({ document: await updateDocument(prisma, await resolve(req, 'documents.write'), req.params.id, req.body, req.get('if-match')) });
}

export async function deleteDocument(req, res) {
  await discardDocument(prisma, await resolve(req, 'documents.write'), req.params.id);
  res.status(204).end();
}

// R32-08 (2026-12-05): the scan of a recorded invoice or purchase — a photo or a PDF, private to the
// organisation, gone with the document. A replacement removes the previous file only once the new one is in place.
const ownDocument = (ctx, id) =>
  prisma.finBusinessDocument.findFirst({ where: { id, businessId: ctx.business.id, deletedAt: null }, select: { id: true } });

export async function postDocumentFile(req, res) {
  let document;
  try {
    document = await ownDocument(await resolve(req, 'documents.write'), req.params.id);
    if (!document) throw new HttpError(404, 'Document not found');
  } catch (err) {
    await discardTemp(req.file);
    throw err;
  }
  const stored = await ingestUpload(req.file, ['image', 'document']);
  const previous = await prisma.media.findUnique({ where: { businessDocumentId: document.id }, select: { id: true, storageKey: true } });
  const media = await prisma.$transaction(async (tx) => {
    if (previous) await tx.media.delete({ where: { id: previous.id } });
    return tx.media.create({ data: { ...stored, uploadedById: req.user.id, businessDocumentId: document.id } });
  });
  if (previous) await removeStored([previous.storageKey]);
  res.status(201).json({ attachment: { id: media.id, originalName: media.originalName, kind: media.kind, sizeBytes: media.sizeBytes } });
}

export async function getDocumentFile(req, res) {
  const document = await ownDocument(await resolve(req, 'finance.read'), req.params.id);
  const media = document && (await prisma.media.findUnique({ where: { businessDocumentId: document.id }, select: { storageKey: true, mimeType: true, originalName: true, kind: true } }));
  if (!media) throw new HttpError(404, 'No attachment');
  sendStoredMedia(res, media);
}

export async function removeDocumentFile(req, res) {
  const document = await ownDocument(await resolve(req, 'documents.write'), req.params.id);
  const media = document && (await prisma.media.findUnique({ where: { businessDocumentId: document.id }, select: { id: true, storageKey: true } }));
  if (!media) throw new HttpError(404, 'No attachment');
  await prisma.media.delete({ where: { id: media.id } });
  await removeStored([media.storageKey]);
  res.json({ id: req.params.id });
}

// envoyer | accepter | refuser | facturer | emettre
export async function postDocumentStep(req, res) {
  const document = await moveDocument(prisma, await resolve(req, 'documents.write'), req.params.id, req.params.step, req.body, req.get('if-match'));
  res.status(req.params.step === 'facturer' ? 201 : 200).json({ document });
}

// R25-04: the invoice of a down payment on an accepted quote.
export async function postDeposit(req, res) {
  res.status(201).json({ document: await createDeposit(prisma, await resolve(req, 'documents.write'), req.params.id, req.body) });
}

export async function postCreditNote(req, res) {
  res.status(201).json({ avoir: await createCreditNote(prisma, await resolve(req, 'documents.write'), req.params.id, req.body) });
}

export async function getReminders(req, res) {
  const ctx = await resolve(req, 'finance.read');
  res.json({ relances: await listReminders(prisma, ctx, req.params.id), membres: [...(await reminderOwners(prisma, ctx.business.id))].map(([id, nom]) => ({ id, nom })) });
}

export async function postReminder(req, res) {
  res.status(201).json({ relance: await createReminder(prisma, await resolve(req, 'documents.write'), req.params.id, req.body) });
}

export async function getExport(req, res) {
  const csv = await exportDocuments(prisma, await resolve(req, 'finance.read'), req.query);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="fincludia-pieces.csv"');
  res.send(csv);
}

// AE correctifs T11: the auto-entrepreneur's year closed (after confirmation) or reopened (with a reason).
export async function postAeClosing(req, res) {
  const ctx = await resolve(req, 'smallbooks.read');
  if (ctx.member?.role !== 'owner') throw new HttpError(403, 'Only the owner closes the year', { reason: 'ownerOnly' });
  const year = Number(req.params.year);
  res.json(req.params.step === 'cloturer' ? await closeAeYear(prisma, ctx, year, req.body) : await reopenAeYear(prisma, ctx, year, req.body));
}

// AE correctifs §3: one payment shared between several invoices.
export async function postGroupedPayment(req, res) {
  res.status(201).json(await createGroupedPayment(prisma, await resolve(req, 'payments.write'), req.body));
}

export async function postPayment(req, res) {
  res.status(201).json({ reglement: await createPayment(prisma, await resolve(req, 'payments.write'), req.params.id, req.body) });
}

export async function postImportCash(req, res) {
  await resolve(req, 'trade.read');
  res.json(simulateImportCash(req.body));
}

export async function getPracticeProfile(req, res) {
  res.json(await practiceProfile(prisma, await resolve(req, 'tax.read')));
}

export async function postPurchaseSimulation(req, res) {
  res.json(await simulatePurchase(prisma, await resolve(req, 'finance.read'), req.body));
}

export async function getCockpit(req, res) {
  res.json(await cockpit(prisma, await resolve(req, 'finance.read'), req.query));
}

export async function getDashboard(req, res) {
  res.json(await businessDashboard(prisma, await resolve(req, 'finance.read'), req.query));
}

// R30: the dashboards of the organisation's public (référentiel, 10_TABLEAUX).
// test.txt I.8: the values entered for the indicators the platform does not compute.
export async function getIndicatorEntries(req, res) {
  res.json(await listIndicatorEntries(prisma, await resolve(req, 'finance.read')));
}
export async function putIndicatorEntry(req, res) {
  res.json(await saveIndicatorEntry(prisma, await resolve(req, 'indicators.write'), req.body));
}

export async function getMargins(req, res) {
  res.json(await marginsView(prisma, await resolve(req, 'finance.read'), req.query));
}

export async function getManagementIndicators(req, res) {
  res.json({ indicateurs: await managementIndicators(prisma, await resolve(req, 'finance.read')) });
}

export async function getPublicDashboards(req, res) {
  res.json(await publicDashboards(prisma, await resolve(req, 'finance.read'), req.query));
}

// ---- members, invitations, mandates, journal (lot A) ------------------------

export async function getMembers(req, res) {
  const ctx = await resolve(req, 'members.manage');
  res.json({ membres: await listMembers(prisma, ctx.business.id) });
}

export async function postMember(req, res) {
  res.status(201).json({ membre: await inviteMember(prisma, await resolve(req, 'members.manage'), req.body) });
}

export async function putMember(req, res) {
  res.json({ membre: await updateMember(prisma, await resolve(req, 'members.manage'), req.params.id, req.body, req.get('if-match')) });
}

export async function deleteMember(req, res) {
  await revokeMember(prisma, await resolve(req, 'members.manage'), req.params.id);
  res.status(204).end();
}

export async function postInvitationAnswer(req, res) {
  res.json({ invitation: await answerInvitation(prisma, req.user, req.params.id, req.params.answer === 'accepter') });
}

export async function postMandate(req, res) {
  res.status(201).json({ mandat: await grantMandate(prisma, await resolve(req, 'mandates.manage'), req.body) });
}

export async function deleteMandate(req, res) {
  await revokeMandate(prisma, await resolve(req, 'mandates.manage'), req.params.id);
  res.status(204).end();
}

export async function getJournal(req, res) {
  const ctx = await resolve(req, 'journal.read');
  res.json({ journal: await listJournal(prisma, ctx.business.id) });
}

// ---- lot C : stock, budgets, trésorerie -------------------------------------------

export async function getStock(req, res) {
  res.json({ articles: await listStock(prisma, await resolve(req, 'stock.read')) });
}

export async function postItem(req, res) {
  res.status(201).json({ article: await createItem(prisma, await resolve(req, 'stock.write'), req.body) });
}

export async function postStockMove(req, res) {
  res.status(201).json({ mouvement: await createStockMove(prisma, await resolve(req, 'stock.write'), req.body) });
}

export async function getBudgets(req, res) {
  res.json({ budgets: await listBudgets(prisma, await resolve(req, 'finance.read'), req.query) });
}

// Point 18: approving or refusing the revision of a budget line.
export async function postBudgetRevision(req, res) {
  res.json({ budget: await decideBudgetRevision(prisma, await resolve(req, 'budget.approve'), req.params.id, req.body) });
}

export async function putBudget(req, res) {
  res.json({ budget: await setBudget(prisma, await resolve(req, 'budget.write'), req.body) });
}

export async function getCashPlan(req, res) {
  res.json(await businessCashPlan(prisma, await resolve(req, 'finance.read'), req.query));
}

// ECR-0124 « Exporter ».
export async function getCashPlanCsv(req, res) {
  const body = await businessCashPlanCsv(prisma, await resolve(req, 'finance.read'), req.query);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="tresorerie-13-semaines.csv"');
  res.send(body);
}

export async function getCashPositions(req, res) {
  res.json({ soldes: await listCashPositions(prisma, await resolve(req, 'finance.read')) });
}

export async function postCashPosition(req, res) {
  res.status(201).json({ solde: await createCashPosition(prisma, await resolve(req, 'cash.write'), req.body) });
}

// ---- lot D : micro-importation et commerce international ---------------------------

export async function getTradeReferences(req, res) {
  const ctx = await resolve(req, 'finance.read');
  res.json(await tradeReferences(ctx.business));
}

export async function getOperations(req, res) {
  res.json({ operations: await listOperations(prisma, await resolve(req, 'trade.read')) });
}

export async function postOperation(req, res) {
  res.status(201).json({ operation: await createOperation(prisma, await resolve(req, 'trade.write'), req.body) });
}

export async function putOperation(req, res) {
  res.json({ operation: await updateOperation(prisma, await resolve(req, 'trade.write'), req.params.id, req.body, req.get('if-match')) });
}

export async function postOperationCost(req, res) {
  res.status(201).json({ cout: await addOperationCost(prisma, await resolve(req, 'trade.write'), req.params.id, req.body) });
}

export async function putOperationPiece(req, res) {
  res.json({ piece: await setOperationPiece(prisma, await resolve(req, 'trade.write'), req.params.id, req.body) });
}

export async function postOperationReception(req, res) {
  res.status(201).json({ reception: await receiveOperation(prisma, await resolve(req, 'trade.write'), req.params.id, req.body) });
}

export async function getImportCashStart(req, res) {
  res.json(await importCashStart(prisma, await resolve(req, 'trade.read'), req.params.id));
}

export async function getOperationScenario(req, res) {
  res.json(await operationScenario(prisma, await resolve(req, 'trade.read'), req.params.id, req.query));
}

// ---- lot E : diaspora --------------------------------------------------------------
// A project is reached by every member (`org.read`), then checked project by
// project: its managers, or a share in force (CNV-14).

// MOD03 (2026-12-24): the SWOT of the portfolio — read only, from the projects this member may read.
// CAL-0620 (2026-12-24): the comparative matrix of the international operations — read only.
export async function getTradeMatrix(req, res) {
  const ctx = await resolve(req, 'trade.read');
  const operations = await listOperations(prisma, ctx);
  const [items, rows] = await Promise.all([
    prisma.finOperationBankItem.findMany({ where: { operationId: { in: operations.map((o) => o.id) } }, select: { operationId: true, kind: true, status: true } }),
    prisma.tradeCountry.findMany({ select: { iso: true, fatf: true, euListed: true } }),
  ]);
  res.json(tradeMatrix({ operations, bankItems: items, countries: Object.fromEntries(rows.map((r) => [r.iso, r])) }));
}

export async function getPortfolioSwot(req, res) {
  const ctx = await resolve(req, 'project.read');
  res.json(portfolioSwot(await listProjects(prisma, ctx)));
}

export async function getProjects(req, res) {
  const ctx = await resolve(req, 'project.read');
  // R42: the frame of the project space of this public — its types, their models, its functions.
  res.json({ projets: await listProjects(prisma, ctx), cadre: projectFrame(ctx.business.publicKey ?? null), organisation: { id: ctx.business.id, name: ctx.business.name, publicKey: ctx.business.publicKey ?? null, currency: ctx.business.currency } });
}

// R45-C: the project file (model, mode, tools in their order of priority, SWOT, SMART, BMC, chronogram).
export async function putProjectDossier(req, res) {
  res.json({ projet: await saveDossier(prisma, await resolve(req, 'project.read'), req.params.id, req.body, req.get('if-match')) });
}

// V2-G: the SMART objectives with their verdict, and the earlier lists.
export async function getProjectObjectives(req, res) {
  res.json(await smart.listObjectives(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function getProjectGp01(req, res) {
  // GP01-F020: the year of the register the project reads (this year by default).
  const year = /^\d{4}$/.test(String(req.query.annee ?? '')) ? Number(req.query.annee) : undefined;
  res.json(await gp01.gp01View(prisma, await resolve(req, 'project.read'), req.params.id, new Date(), year));
}

export async function putProjectGp01Missions(req, res) {
  res.json({ missions: await gp01.saveGp01Missions(prisma, await resolve(req, 'project.read'), req.params.id, req.body, req.get('if-match')) });
}

export async function getProjectPlanning(req, res) {
  res.json({ planning: await smart.projectPlanning(prisma, await resolve(req, 'project.read'), req.params.id) });
}

export async function getProjectSmartVersions(req, res) {
  res.json({ versions: await smart.smartVersions(prisma, await resolve(req, 'project.read'), req.params.id) });
}

// GP-T11: the earlier versions of the project's SWOT.
export async function getProjectSwotVersions(req, res) {
  res.json({ versions: await swotVersions(prisma, await resolve(req, 'project.read'), req.params.id) });
}

export async function getProjectExport(req, res) {
  const csv = await projectExport(prisma, await resolve(req, 'project.read'), req.params.id);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="fincludia-dossier-projet.csv"');
  res.send(csv);
}

export async function postProjectBudgetApproval(req, res) {
  res.json({ projet: await approveBudget(prisma, await resolve(req, 'project.read'), req.params.id, req.get('if-match')) });
}

export async function postProject(req, res) {
  res.status(201).json({ projet: await createProject(prisma, await resolve(req, 'project.manage'), req.body) });
}

export async function putProject(req, res) {
  res.json({ projet: await updateProject(prisma, await resolve(req, 'project.read'), req.params.id, req.body, req.get('if-match')) });
}

export async function postMilestone(req, res) {
  res.status(201).json({ jalon: await addMilestone(prisma, await resolve(req, 'project.read'), req.params.id, req.body) });
}

export async function postMilestoneStep(req, res) {
  res.json({ jalon: await moveMilestone(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub, req.params.step, req.body) });
}

// test.txt D2 (2026-12-20): the sources of a project's financing plan.
export async function postProjectFunding(req, res) {
  res.status(201).json({ source: await addFunding(prisma, await resolve(req, 'project.read'), req.params.id, req.body) });
}
export async function putProjectFunding(req, res) {
  res.json({ source: await updateFunding(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub, req.body) });
}
export async function getMission(req, res) {
  res.json(await missionView(prisma, await resolve(req, 'project.read'), req.params.id));
}
export async function postMissionInvoice(req, res) {
  res.status(201).json({ lien: await linkMissionInvoice(prisma, await resolve(req, 'project.read'), req.params.id, req.body) });
}
export async function deleteMissionInvoice(req, res) {
  res.json(await unlinkMissionInvoice(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub));
}
export async function getFundingFollowup(req, res) {
  res.json(await listFollowup(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub));
}
export async function postFundingFollowup(req, res) {
  res.status(201).json({ engagement: await createFollowup(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub, req.body) });
}
export async function putFundingFollowup(req, res) {
  res.json({ engagement: await updateFollowup(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub, req.params.item, req.body) });
}
export async function postFundingSnapshot(req, res) {
  res.status(201).json({ snapshot: await takeSnapshot(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub) });
}
export async function deleteProjectFunding(req, res) {
  res.json(await deleteFunding(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub));
}

export async function postExpense(req, res) {
  res.status(201).json({ depense: await addExpense(prisma, await resolve(req, 'project.read'), req.params.id, req.body) });
}

export async function postExpenseStep(req, res) {
  res.json({ depense: await moveExpense(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub, req.params.step, req.body) });
}

export async function postProjectShare(req, res) {
  res.status(201).json({ partage: await shareProject(prisma, await resolve(req, 'project.read'), req.params.id, req.body) });
}

export async function deleteProjectShare(req, res) {
  await revokeShare(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub);
  res.status(204).end();
}

export async function getPatrimony(req, res) {
  res.json(await listPatrimony(prisma, await resolve(req, 'patrimony.read')));
}

export async function postHolding(req, res) {
  res.status(201).json({ bien: await createHolding(prisma, await resolve(req, 'patrimony.write'), req.body) });
}

export async function postHoldingValue(req, res) {
  res.status(201).json({ valeur: await addHoldingValue(prisma, await resolve(req, 'patrimony.write'), req.params.id, req.body) });
}

// ---- lot F : simulateurs, recherche, copilote ------------------------------------------

export async function getSimulators(req, res) {
  await resolve(req, 'org.read');
  res.json(simulatorCatalogue());
}

// A simulation stores nothing (CNV-12): it needs only to be a member.
export async function postSimulation(req, res) {
  await resolve(req, 'org.read');
  res.json(await simulate(req.params.code, req.body.inputs));
}

// test.txt D3 (CMP-062): a comparison stores nothing, like a simulation.
export async function postFundingChoice(req, res) {
  await resolve(req, 'org.read');
  res.json(compareFunding(req.body));
}

// test.txt D4 (CMP-089 / RGL-0153): nothing is sent, booked or stored.
export async function postTransferChoice(req, res) {
  await resolve(req, 'org.read');
  res.json(compareTransfers(req.body));
}

// test.txt E10 (CAL-xxxx): the client's calculation formulas, one per code, nothing stored.
export async function getFormulaCatalogue(req, res) {
  await resolve(req, 'org.read');
  res.json({ formules: formulaCatalogue() });
}
export async function postFormula(req, res) {
  await resolve(req, 'org.read');
  const answer = runFormula(`CAL-${req.params.code}`, req.body.entrees);
  if (!answer) throw new HttpError(404, 'Unknown formula', { reason: 'unknownFormula' });
  res.json(answer);
}

// test.txt D5 (CMP-088): a comparison of scenarios — no advice, nothing stored.
export async function postProjectModes(req, res) {
  await resolve(req, 'org.read');
  res.json(compareProjectModes(req.body));
}

// test.txt E2: the offers the person documents herself, and FIFO against CMUP — nothing stored.
export async function postOffersCompare(req, res) {
  await resolve(req, 'org.read');
  res.json(compareOffers(req.body));
}
export async function postStockLayouts(req, res) {
  await resolve(req, 'org.read');
  res.json(compareStockLayouts(req.body));
}
export async function postStockMethods(req, res) {
  await resolve(req, 'org.read');
  res.json(compareStockMethods(req.body));
}

// test.txt D6 / D7: the orientation of a financing need and the comparison of documented schemes — nothing stored.
export async function postNeedOrientation(req, res) {
  await resolve(req, 'org.read');
  res.json(orientNeed(req.body));
}
export async function postPublicSchemes(req, res) {
  await resolve(req, 'org.read');
  res.json(comparePublicSchemes(req.body));
}

// test.txt D8: conventional credit against Murabaha and Ijara — nothing stored.
export async function postIslamicCompare(req, res) {
  await resolve(req, 'org.read');
  res.json(compareIslamic(req.body));
}

// test.txt D9: the guests of a project (an independent controller, a financer), from the owner's side.
export async function postProjectGuest(req, res) {
  res.status(201).json(await inviteGuest(prisma, await resolve(req, 'org.read'), req.params.id, req.body));
}
export async function getProjectGuests(req, res) {
  res.json({ invites: await listGuests(prisma, await resolve(req, 'org.read'), req.params.id) });
}
export async function deleteProjectGuest(req, res) {
  await revokeGuest(prisma, await resolve(req, 'org.read'), req.params.id, req.params.sub);
  res.status(204).end();
}

export async function getSearch(req, res) {
  const { q, type, module, periode, statut, montantMin, montantMax, duree, tri, page, taille } = req.query;
  if (montantMin !== undefined && montantMax !== undefined && montantMin > montantMax) throw new HttpError(422, 'The minimum is above the maximum', { reason: 'amountRangeInverted' });
  res.json(await searchBusiness(prisma, await resolve(req, 'org.read'), q, type, { module, periode, statut, montantMin: montantMin ?? null, montantMax: montantMax ?? null, duree: duree ?? null, tri, page, taille }));
}

export async function postCopilot(req, res) {
  res.json(await copilot(prisma, await resolve(req, 'org.read'), req.body));
}

// ---- lot G : partenaires, personnel, financement participatif, forum ----------------

export async function getPartnerOffers(req, res) {
  const ctx = await resolve(req, 'org.read');
  res.json({ offres: await searchOffers(prisma, { ...req.query, publicKey: ctx.business.publicKey ?? undefined }) });
}

export async function getPartnerRequests(req, res) {
  res.json({ demandes: await listRequests(prisma, await resolve(req, 'partners.request')) });
}

export async function postPartnerRequest(req, res) {
  res.status(201).json({ demande: await createRequest(prisma, await resolve(req, 'partners.request'), req.body) });
}

export async function deletePartnerRequest(req, res) {
  res.json({ demande: await withdrawRequest(prisma, await resolve(req, 'partners.request'), req.params.id) });
}

export async function getEmployees(req, res) {
  res.json(await listEmployees(prisma, await resolve(req, 'hr.read'), req.query));
}

export async function getEmployerFileOf(req, res) {
  res.json(await getEmployerFile(prisma, await resolve(req, 'hr.read')));
}

export async function putEmployerFile(req, res) {
  res.json(await saveEmployerFile(prisma, await resolve(req, 'hr.manage'), req.body));
}

export async function getHrDashboard(req, res) {
  res.json(await hrDashboard(prisma, await resolve(req, 'hr.read'), req.query));
}

export async function postEmployee(req, res) {
  res.status(201).json({ salarie: await createEmployee(prisma, await resolve(req, 'hr.manage'), req.body) });
}

export async function putEmployee(req, res) {
  res.json({ salarie: await updateEmployee(prisma, await resolve(req, 'hr.manage'), req.params.id, req.body, req.get('if-match')) });
}

export async function postAbsence(req, res) {
  res.status(201).json({ absence: await createAbsence(prisma, await resolve(req, 'hr.manage'), req.params.id, req.body) });
}

export async function postAbsenceStep(req, res) {
  res.json({ absence: await decideAbsence(prisma, await resolve(req, 'hr.manage'), req.params.id, req.params.sub, req.params.step) });
}

export async function getCampaigns(req, res) {
  res.json({ campagnes: await listCampaigns(prisma, await resolve(req, 'crowdfunding.read')) });
}

export async function postCampaign(req, res) {
  res.status(201).json({ campagne: await createCampaign(prisma, await resolve(req, 'crowdfunding.manage'), req.body) });
}

export async function putCampaign(req, res) {
  res.json({ campagne: await updateCampaign(prisma, await resolve(req, 'crowdfunding.manage'), req.params.id, req.body, req.get('if-match')) });
}

// Point 4 of the client: one step of the crowdfunding path.
export async function putCampaignJourneyStep(req, res) {
  res.json({ parcours: await updateJourneyStep(prisma, await resolve(req, 'crowdfunding.manage'), req.params.id, req.params.step, req.body) });
}

export async function postCommitment(req, res) {
  res.status(201).json({ engagement: await addCommitment(prisma, await resolve(req, 'crowdfunding.manage'), req.params.id, req.body) });
}

export async function postCommitmentStep(req, res) {
  res.json({ engagement: await moveCommitment(prisma, await resolve(req, 'crowdfunding.manage'), req.params.id, req.params.sub, req.params.step) });
}

// The forum belongs to people, not to an organisation.
export async function getForumThreads(req, res) {
  res.json({ discussions: await listThreads(prisma, req.user, req.query) });
}

export async function getForumThread(req, res) {
  res.json({ discussion: await getThread(prisma, req.user, req.params.id) });
}

export async function postForumThread(req, res) {
  res.status(201).json({ discussion: await createThread(prisma, req.user, req.body) });
}

export async function postForumReply(req, res) {
  res.status(201).json({ message: await reply(prisma, req.user, req.params.id, req.body) });
}

export async function postForumReport(req, res) {
  res.status(201).json({ signalement: await report(prisma, req.user, req.body) });
}

// ---- lot G, second part: payroll (ECR-0265 to 0271) ----------------------------------------------
export async function getPayroll(req, res) {
  res.json(await payrollOverview(prisma, await resolve(req, 'payroll.read')));
}

export async function postPayslipSimulation(req, res) {
  res.json({ simulation: await simulatePayslip(await resolve(req, 'payroll.read'), req.body) });
}

export async function postPayrollRun(req, res) {
  res.status(201).json({ lot: await createRun(prisma, await resolve(req, 'payroll.manage'), req.body) });
}

export async function getPayrollRun(req, res) {
  res.json({ lot: await getRun(prisma, await resolve(req, 'payroll.read'), req.params.id) });
}

export async function postPayslipPrint(req, res) {
  res.json({ impression: await payslipPrint(prisma, await resolve(req, 'payroll.export'), req.params.id, req.params.sub) });
}

export async function postPayrollSealCheck(req, res) {
  res.json(await verifySeal(prisma, await resolve(req, 'payroll.read'), req.body.seal));
}

export async function deletePayrollRun(req, res) {
  res.json(await discardRun(prisma, await resolve(req, 'payroll.manage'), req.params.id));
}

export async function putPayslip(req, res) {
  res.json({ bulletin: await updateSlip(prisma, await resolve(req, 'payroll.manage'), req.params.id, req.params.sub, req.body) });
}

export async function postPayrollStep(req, res) {
  res.json({ lot: await moveRun(prisma, await resolve(req, 'payroll.manage'), req.params.id, req.params.step, req.get('if-match'), req.body ?? {}) });
}

// ---- accounting (ECR-0108, 0243 to 0250, 0330) ------------------------------------------------------
export async function getLedger(req, res) {
  res.json(await ledgerOverview(prisma, await resolve(req, 'ledger.read'), req.query));
}

// R45-D: the financial statements in the State's models (EF01, EF02, EF03), N and N−1.
// test.txt C1 / C2: the statements of a small entity's cash accounting (PE01 to PE04) and its closing inventory.
export async function getSmallEntityStatements(req, res) {
  res.json(await smallEntityStatements(prisma, await resolve(req, 'smallbooks.read'), req.query));
}

export async function putSmallEntityClosing(req, res) {
  const ctx = await resolve(req, 'smallbooks.write');
  await saveSmallEntityClosing(prisma, ctx, req.body);
  res.json(await smallEntityStatements(prisma, ctx, { year: req.body.annee }));
}

export async function getEbeAdjustments(req, res) {
  res.json(await listEbeAdjustments(prisma, await resolve(req, 'ledger.read'), req.query.year ?? new Date().getUTCFullYear()));
}

export async function postEbeAdjustment(req, res) {
  res.status(201).json({ retraitement: await proposeEbeAdjustment(prisma, await resolve(req, 'ledger.write'), req.body) });
}

export async function postEbeDecision(req, res) {
  res.json({ retraitement: await decideEbeAdjustment(prisma, await resolve(req, 'validation.approve'), req.params.sub, req.body) });
}

export async function getOfficialStatements(req, res) {
  res.json(await officialStatements(prisma, await resolve(req, 'ledger.read'), req.query));
}

export async function getLedgerEntries(req, res) {
  res.json({ ecritures: await listEntries(prisma, await resolve(req, 'ledger.read'), req.query) });
}

export async function getLedgerAccount(req, res) {
  if (!req.query.account) throw new HttpError(400, 'An account is required', { reason: 'accountRequired' });
  res.json({ grandLivre: await ledgerOfAccount(prisma, await resolve(req, 'ledger.read'), req.query) });
}

export async function postLedgerEntry(req, res) {
  res.status(201).json({ ecriture: await createEntry(prisma, await resolve(req, 'ledger.write'), req.body) });
}

export async function putLedgerEntry(req, res) {
  res.json({ ecriture: await updateEntry(prisma, await resolve(req, 'ledger.write'), req.params.id, req.body, req.get('if-match')) });
}

export async function deleteLedgerEntry(req, res) {
  res.json(await discardEntry(prisma, await resolve(req, 'ledger.write'), req.params.id));
}

export async function postLedgerEntryStep(req, res) {
  res.json({ ecriture: await moveEntry(prisma, await resolve(req, 'ledger.write'), req.params.id, req.params.step) });
}

export async function postLedgerProposals(req, res) {
  res.json(await proposeEntries(prisma, await resolve(req, 'ledger.write')));
}

export async function postLedgerImport(req, res) {
  res.json({ rapport: await importEntries(prisma, await resolve(req, 'ledger.write'), req.body) });
}

export async function postLedgerAccount(req, res) {
  res.status(201).json({ compte: await createAccount(prisma, await resolve(req, 'ledger.write'), req.body) });
}

export async function postLedgerChart(req, res) {
  res.json(await importChart(prisma, await resolve(req, 'ledger.write'), req.body));
}

export async function putLedgerMapping(req, res) {
  res.json({ correspondance: await setMapping(prisma, await resolve(req, 'ledger.write'), req.params.id, req.body) });
}

export async function postLedgerPeriod(req, res) {
  const { period, step } = req.params;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new HttpError(400, 'A month YYYY-MM', { reason: 'invalidPeriod' });
  const ctx = await resolve(req, 'ledger.write');
  if (step === 'rouvrir' && !req.body.reason) throw new HttpError(422, 'A reason is required', { reason: 'reasonRequired' });
  res.json({ periode: step === 'cloturer' ? await closePeriod(prisma, ctx, period) : await reopenPeriod(prisma, ctx, period, req.body) });
}

export async function postLedgerBankCheck(req, res) {
  res.status(201).json({ rapprochement: await createBankCheck(prisma, await resolve(req, 'ledger.write'), req.body) });
}

export async function putPayrollConditions(req, res) {
  res.json({ salarie: await setConditions(prisma, await resolve(req, 'payroll.manage'), req.params.id, req.body, req.get('if-match')) });
}

// ---- lot H --------------------------------------------------------------------------------------
const yearOf = (value) => {
  const year = Number(value);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new HttpError(400, 'A year', { reason: 'invalidYear' });
  return year;
};

export async function putPayrollAccess(req, res) {
  res.json(await linkEmployeeAccount(prisma, await resolve(req, 'payroll.manage'), req.params.id, req.body));
}

// TST-00144: the books for another accounting software, in the format the import reads.
export async function getLedgerExport(req, res) {
  const csv = await exportEntries(prisma, await resolve(req, 'ledger.read'), req.query);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="fincludia-ecritures.csv"');
  res.send(csv);
}

export async function getAnnualStatement(req, res) {
  const year = req.query.year ?? new Date().getUTCFullYear() - 1;
  const csv = await annualStatement(prisma, await resolve(req, 'payroll.export'), year);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="fincludia-salaires-${year}.csv"`);
  res.send(csv);
}

export async function getMyPayslips(req, res) {
  res.json({ bulletins: await myPayslips(prisma, req.user) });
}

// SRV-0039: the right to rectify a bulletin — asked by the person, answered by payroll.
export async function postMyPayslipRectify(req, res) {
  res.status(201).json({ demande: await askRectification(prisma, req.user, req.params.id, req.body) });
}
export async function getMyPayslipRectifications(req, res) {
  res.json({ demandes: await myRectifications(prisma, req.user) });
}
export async function getPayrollRectifications(req, res) {
  res.json({ demandes: await listRectifications(prisma, await resolve(req, 'payroll.read'), req.query) });
}
export async function postPayrollRectificationAnswer(req, res) {
  res.json({ demande: await answerRectification(prisma, await resolve(req, 'payroll.manage'), req.params.id, req.params.decision, req.body) });
}

export async function getStaff(req, res) {
  res.json(await staffOverview(prisma, await resolve(req, 'hr.read'), req.query));
}

export async function postTimesheet(req, res) {
  res.status(201).json({ temps: await recordTimesheet(prisma, await resolve(req, 'hr.manage'), req.params.id, req.body) });
}

export async function postTimesheetStep(req, res) {
  res.json({ temps: await decideTimesheet(prisma, await resolve(req, 'hr.manage'), req.params.id, req.params.sub, req.params.step) });
}

export async function postSkill(req, res) {
  res.status(201).json({ competence: await setSkill(prisma, await resolve(req, 'hr.manage'), req.params.id, req.body) });
}

export async function deleteSkill(req, res) {
  res.json(await removeSkill(prisma, await resolve(req, 'hr.manage'), req.params.id, req.params.sub));
}

// R61-3: the skills a position requires.
export async function postRequirement(req, res) {
  res.status(201).json({ exigence: await setRequirement(prisma, await resolve(req, 'hr.manage'), req.body) });
}

export async function deleteRequirement(req, res) {
  res.json(await removeRequirement(prisma, await resolve(req, 'hr.manage'), req.params.id));
}

export async function postTraining(req, res) {
  res.status(201).json({ formation: await createTraining(prisma, await resolve(req, 'hr.manage'), req.body) });
}

export async function putTraining(req, res) {
  res.json({ formation: await updateTraining(prisma, await resolve(req, 'hr.manage'), req.params.id, req.body) });
}

export async function postVacancy(req, res) {
  res.status(201).json({ poste: await createVacancy(prisma, await resolve(req, 'hr.manage'), req.body) });
}

export async function putVacancy(req, res) {
  res.json({ poste: await updateVacancy(prisma, await resolve(req, 'hr.manage'), req.params.id, req.body) });
}

export async function postCandidate(req, res) {
  res.status(201).json({ candidat: await addCandidate(prisma, await resolve(req, 'hr.manage'), req.params.id, req.body) });
}

export async function putCandidate(req, res) {
  res.json({ candidat: await moveCandidate(prisma, await resolve(req, 'hr.manage'), req.params.id, req.params.sub, req.body) });
}

export async function deleteCandidate(req, res) {
  res.json(await removeCandidate(prisma, await resolve(req, 'hr.manage'), req.params.id, req.params.sub));
}

export async function getAssets(req, res) {
  res.json(await listAssets(prisma, await resolve(req, 'ledger.read'), req.query));
}

export async function postAsset(req, res) {
  res.status(201).json({ immobilisation: await createAsset(prisma, await resolve(req, 'ledger.write'), req.body) });
}

export async function putAsset(req, res) {
  res.json({ immobilisation: await disposeAsset(prisma, await resolve(req, 'ledger.write'), req.params.id, req.body) });
}

export async function postDepreciation(req, res) {
  res.json(await proposeDepreciation(prisma, await resolve(req, 'ledger.write'), yearOf(req.params.year)));
}

export async function postYearClose(req, res) {
  res.json({ exercice: await closeYear(prisma, await resolve(req, 'ledger.write'), yearOf(req.params.year)) });
}

export async function getBank(req, res) {
  res.json(await bankView(prisma, await resolve(req, 'ledger.read'), req.query));
}

export async function postBankStatement(req, res) {
  const ctx = await resolve(req, 'ledger.write');
  // ECR-0193: bank statements are a data source that can be switched off.
  await assertSourceActive(prisma, ctx.business.id, 'releve_banque');
  res.json(await importBankStatement(prisma, ctx, req.body));
}

export async function postBankAutoMatch(req, res) {
  res.json(await autoMatch(prisma, await resolve(req, 'ledger.write'), req.body.account ?? '512'));
}

export async function getHrSearch(req, res) {
  // The staff and the pay are masked by role: the person needs HR or payroll rights, checked again inside the search.
  const ctx = await resolveOrganization(prisma, req, 'hr.read').catch(async (error) => {
    if (error?.statusCode === 403) return resolveOrganization(prisma, req, 'payroll.read');
    throw error;
  });
  res.json(await searchHr(prisma, ctx, req.query.q, { type: req.query.type ?? null, page: req.query.page ?? 1, taille: req.query.taille ?? 30 }));
}

export async function getBankPayments(req, res) {
  res.json(await paymentMatchView(prisma, await resolve(req, 'ledger.read'), req.query));
}

export async function putBankPayment(req, res) {
  res.json({ ligne: await matchPayment(prisma, await resolve(req, 'ledger.write'), req.params.id, req.body) });
}

export async function putBankLine(req, res) {
  res.json({ ligne: await matchBankLine(prisma, await resolve(req, 'ledger.write'), req.params.id, req.body) });
}

// ---- lot I: partners' space, learner's invitations, crowdfunding report -------------------------------
const sendCsv = (res, name, csv) => {
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${name}"`);
  res.send(csv);
};

export async function getPlatforms(req, res) {
  await resolve(req, 'finance.read');
  res.json({ plateformes: await listPlatforms(prisma) });
}

export async function putCampaignPlatform(req, res) {
  res.json({ campagne: await linkPlatform(prisma, await resolve(req, 'crowdfunding.manage'), req.params.id, req.body) });
}

export async function getCampaignReports(req, res) {
  res.json({ rapports: await listReports(prisma, await resolve(req, 'crowdfunding.read'), req.params.id) });
}

export async function postCampaignReport(req, res) {
  res.status(201).json({ rapport: await prepareReport(prisma, await resolve(req, 'crowdfunding.manage'), req.params.id, req.body) });
}

export async function postCampaignReportValidation(req, res) {
  res.json({ rapport: await validateReport(prisma, await resolve(req, 'crowdfunding.manage'), req.params.id, req.params.sub) });
}

export async function getCampaignReportCsv(req, res) {
  sendCsv(res, 'fincludia-rapport-campagne.csv', await ownReportCsv(prisma, await resolve(req, 'crowdfunding.read'), req.params.id, req.params.sub));
}

export async function getRequestMessages(req, res) {
  res.json({ messages: await requestMessages(prisma, await resolve(req, 'partners.request'), req.params.id) });
}

export async function postRequestMessage(req, res) {
  res.status(201).json({ message: await answerMessage(prisma, await resolve(req, 'partners.request'), req.params.id, req.body) });
}

export async function getMySpaces(req, res) {
  res.json({ espaces: await mySpaces(prisma, req.user) });
}

export async function getFinancerFiles(req, res) {
  res.json(await financerFiles(prisma, req.user, req.params.id, req.query));
}

export async function getFinancerFile(req, res) {
  res.json({ dossier: await financerFile(prisma, req.user, req.params.id, req.params.sub) });
}

export async function putFinancerFile(req, res) {
  res.json({ dossier: await financerSetStatus(prisma, req.user, req.params.id, req.params.sub, req.body) });
}

export async function postFinancerMessage(req, res) {
  res.status(201).json({ message: await financerMessage(prisma, req.user, req.params.id, req.params.sub, req.body) });
}

export async function postFinancerMessageClose(req, res) {
  res.json({ message: await financerCloseMessage(prisma, req.user, req.params.id, req.params.sub, req.params.msg) });
}

// R60-3: ECR-0135 (two months compared), ECR-0136 (the document joined to an answer), ECR-0137 (the scenarios as CSV).
export async function getFinancerCompare(req, res) {
  res.json(await financerCompare(prisma, req.user, req.params.id, req.params.sub, req.query));
}
export async function getFinancerMessageFile(req, res) {
  sendStoredMedia(res, await financerMessageFile(prisma, req.user, req.params.id, req.params.sub, req.params.msg));
}
export async function getFinancerScenariosCsv(req, res) {
  sendCsv(res, 'fincludia-scenarios.csv', await financerScenariosCsv(prisma, req.user, req.params.id, req.params.sub));
}

export async function putFinancerRank(req, res) {
  res.json(await financerRank(prisma, req.user, req.params.id, req.params.sub, req.body));
}

export async function postFinancerAnnotation(req, res) {
  res.status(201).json(await financerAnnotate(prisma, req.user, req.params.id, req.params.sub, req.body));
}

export async function getInstitution(req, res) {
  res.json(await institutionView(prisma, req.user, req.params.id));
}

export async function getInstitutionCsv(req, res) {
  sendCsv(res, 'fincludia-institution.csv', await institutionExport(prisma, req.user, req.params.id));
}

export async function postProgram(req, res) {
  res.status(201).json({ programme: await createProgram(prisma, req.user, req.params.id, req.body) });
}

export async function putProgram(req, res) {
  res.json({ programme: await updateProgram(prisma, req.user, req.params.id, req.params.sub, req.body) });
}

export async function postCohort(req, res) {
  res.status(201).json({ cohorte: await createCohort(prisma, req.user, req.params.id, req.params.sub, req.body) });
}

export async function postCohortFormation(req, res) {
  res.status(201).json({ affectation: await assignFormation(prisma, req.user, req.params.id, req.params.sub, req.body) });
}

export async function deleteCohortFormation(req, res) {
  res.json(await unassignFormation(prisma, req.user, req.params.id, req.params.sub, req.params.formation));
}

// SRV-0100, SRV-0142, SRV-0026 (2026-12-24): the synthesis across cohorts, the cohorts opened to employers, the employer's view.
export async function getCohortsSynthesis(req, res) {
  res.json(await cohortAccess.cohortsSynthesis(prisma, req.user, req.params.id));
}

export async function getCohortEmployers(req, res) {
  res.json({ acces: await cohortAccess.listEmployerAccess(prisma, req.user, req.params.id, req.params.sub) });
}

export async function postCohortEmployer(req, res) {
  res.status(201).json({ acces: await cohortAccess.grantEmployerAccess(prisma, req.user, req.params.id, req.params.sub, req.body) });
}

export async function deleteCohortEmployer(req, res) {
  res.json(await cohortAccess.revokeEmployerAccess(prisma, req.user, req.params.id, req.params.sub, req.params.access));
}

export async function getEmployerCohorts(req, res) {
  res.json({ cohortes: await cohortAccess.employerCohorts(prisma, await resolve(req, 'hr.read')) });
}

export async function postCohortInvites(req, res) {
  res.status(201).json(await inviteLearners(prisma, req.user, req.params.id, req.params.sub, req.body));
}

export async function deleteCohortMember(req, res) {
  res.json({ membre: await removeLearner(prisma, req.user, req.params.id, req.params.sub, req.params.member) });
}

export async function getCipReports(req, res) {
  res.json({ rapports: await cipReports(prisma, req.user, req.params.id) });
}

export async function getCipReportCsv(req, res) {
  sendCsv(res, 'fincludia-rapport-campagne.csv', await cipReportCsv(prisma, req.user, req.params.id, req.params.sub));
}

export async function getMyCohorts(req, res) {
  res.json({ cohortes: await myCohorts(prisma, req.user) });
}

export async function postMyCohortAnswer(req, res) {
  res.json({ membre: await answerCohort(prisma, req.user, req.params.id, req.params.step === 'accepter') });
}

// The official rate proposed by default in the import-export and diaspora screens.
export async function getOfficialRate(req, res) {
  await resolve(req, 'org.read');
  const from = String(req.query.from ?? '').toUpperCase();
  const to = String(req.query.to ?? '').toUpperCase();
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) throw new HttpError(400, 'Two currencies', { reason: 'invalidCurrency' });
  const at = req.query.date && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? new Date(`${req.query.date}T23:59:59.999Z`) : new Date();
  res.json({ cours: await officialRate(prisma, from, to, at) });
}

// P13-01: InvestLab — the client's market data 2020–2026, read only.
export async function getInvestLab(req, res) {
  res.json(investLabOverview());
}

export async function getInvestLabStock(req, res) {
  const sheet = stockSheet(String(req.params.ticker).toUpperCase());
  if (!sheet) throw new HttpError(404, 'Unknown share', { reason: 'stockNotFound' });
  res.json({ action: sheet });
}

export async function getInvestLabBacktest(req, res) {
  const amount = Number(req.query.amount ?? 1000000);
  const from = Number(req.query.from ?? 2020);
  const to = Number(req.query.to ?? 2026);
  if (!Number.isInteger(amount) || amount <= 0 || amount > 1e13 || !Number.isInteger(from) || !Number.isInteger(to) || from < 2020 || to > 2026 || to <= from) {
    throw new HttpError(400, 'Amount and two years between 2020 and 2026', { reason: 'invalidBacktest' });
  }
  res.json(backtest({ amount, from, to }));
}

// V2-B: the life cycle of a project.
export async function getProjectLifecycle(req, res) {
  res.json({ cycle: await projectLifecycle(prisma, await resolve(req, 'project.read'), req.params.id) });
}

export async function postProjectPhase(req, res) {
  res.json({ cycle: await moveProjectPhase(prisma, await resolve(req, 'project.read'), req.params.id, req.body, req.get('if-match')) });
}

// V2-A and V2-C: the qualification and the charter of a project.
export async function getProjectQualification(req, res) {
  res.json({ qualification: await projectQualification(prisma, await resolve(req, 'project.read'), req.params.id) });
}

export async function putProjectQualification(req, res) {
  res.json({ qualification: await saveQualification(prisma, await resolve(req, 'project.read'), req.params.id, req.body, req.get('if-match')) });
}

export async function getProjectCharter(req, res) {
  res.json({ fiche: await projectCharter(prisma, await resolve(req, 'project.read'), req.params.id) });
}

export async function putProjectCharter(req, res) {
  res.json({ fiche: await saveCharter(prisma, await resolve(req, 'project.read'), req.params.id, req.body, req.get('if-match')) });
}

// V2-D and V2-E: work packages, tasks, pieces and obligations of a project.
export async function getProjectLots(req, res) {
  res.status(200).json({ lots: await work.listLots(prisma, await resolve(req, 'project.read'), req.params.id) });
}

export async function postProjectLot(req, res) {
  res.status(201).json({ lot: await work.createLot(prisma, await resolve(req, 'project.read'), req.params.id, req.body) });
}

export async function putProjectLot(req, res) {
  res.status(200).json({ lot: await work.updateLot(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub, req.body) });
}

export async function deleteProjectLot(req, res) {
  res.status(200).json({ resultat: await work.deleteLot(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub) });
}

export async function getProjectTasks(req, res) {
  res.status(200).json({ kanban: await work.listTasks(prisma, await resolve(req, 'project.read'), req.params.id) });
}

export async function postProjectTask(req, res) {
  res.status(201).json({ tache: await work.createTask(prisma, await resolve(req, 'project.read'), req.params.id, req.body) });
}

export async function putProjectTask(req, res) {
  res.status(200).json({ tache: await work.updateTask(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub, req.body) });
}

export async function postProjectTaskMove(req, res) {
  res.status(200).json({ tache: await work.moveTask(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub, req.body) });
}

export async function getProjectPieces(req, res) {
  res.status(200).json({ pieces: await work.listPieces(prisma, await resolve(req, 'project.read'), req.params.id) });
}

export async function postProjectPiece(req, res) {
  res.status(201).json({ piece: await work.addPiece(prisma, await resolve(req, 'project.read'), req.params.id, req.body) });
}

export async function postProjectPieceMove(req, res) {
  res.status(200).json({ piece: await work.movePiece(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub, req.body) });
}

export async function getProjectObligations(req, res) {
  res.status(200).json({ obligations: await work.listObligations(prisma, await resolve(req, 'project.read'), req.params.id) });
}

export async function postProjectObligation(req, res) {
  res.status(201).json({ obligation: await work.addObligation(prisma, await resolve(req, 'project.read'), req.params.id, req.body) });
}

// GP-F03, SOC-F004 (2026-12-23): the composition previewed, nothing written.
export async function postProjectCompositionPreview(req, res) {
  res.json(await work.previewComposition(prisma, await resolve(req, 'project.read'), req.params.id, req.body));
}

// SOC-F011 (2026-12-23): the obligations the reference rules propose for a project.
export async function getProjectObligationProposals(req, res) {
  res.json(await work.obligationProposals(prisma, await resolve(req, 'project.read'), req.params.id));
}

// DATA-47 (2026-12-23): the official status of an obligation.
export async function postProjectObligationOfficial(req, res) {
  res.status(200).json({ obligation: await work.setOfficialStatus(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub, req.body) });
}

export async function postProjectObligationMove(req, res) {
  res.status(200).json({ obligation: await work.moveObligation(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub, req.body) });
}

export async function getProjectTrade(req, res) {
  res.json(await tradeProject.tradeView(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function putProjectTradeFile(req, res) {
  res.json(await tradeProject.saveTradeFile(prisma, await resolve(req, 'project.read'), req.params.id, req.body, req.get('if-match')));
}

export async function linkProjectOperation(req, res) {
  res.json(await tradeProject.setOperationLink(prisma, await resolve(req, 'project.read'), req.params.id, req.params.operationId, true));
}

export async function unlinkProjectOperation(req, res) {
  res.json(await tradeProject.setOperationLink(prisma, await resolve(req, 'project.read'), req.params.id, req.params.operationId, false));
}

export async function getProjectModelSheet(req, res) {
  res.json(await modelSheet.modelView(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function putProjectModelSheet(req, res) {
  res.json(await modelSheet.saveModelFile(prisma, await resolve(req, 'project.read'), req.params.id, req.body, req.get('if-match')));
}

export async function getProjectBudget(req, res) {
  res.json(await budget.budgetView(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function putProjectBudget(req, res) {
  res.json(await budget.saveBudgetPlan(prisma, await resolve(req, 'project.read'), req.params.id, req.body, req.get('if-match')));
}

export async function getProjectMeasures(req, res) {
  res.json(await budget.measuresView(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function getProjectModules(req, res) {
  res.json(await modulesView(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function getProjectGantt(req, res) {
  res.json(await gantt.ganttView(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function getProjectChanges(req, res) {
  res.json(await changes.changesView(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function postProjectChange(req, res) {
  res.status(201).json(await changes.submitChange(prisma, await resolve(req, 'project.read'), req.params.id, req.body));
}

export async function postProjectChangeDecision(req, res) {
  res.json(await changes.decideChange(prisma, await resolve(req, 'project.read'), req.params.id, req.params.changeId, req.body));
}

// SOC-F036 (2026-12-23): the delegation of the approvals of a project's changes.
export async function putProjectDelegation(req, res) {
  res.json(await changes.saveDelegation(prisma, await resolve(req, 'project.read'), req.params.id, req.body, req.get('if-match')));
}

// GP-F14 (2026-12-23): the approved Canvases this project may start from, and the copy of one.
export async function getProjectCanvasSources(req, res) {
  res.json(await hypotheses.canvasSources(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function postProjectCanvasReuse(req, res) {
  res.json(await hypotheses.reuseCanvas(prisma, await resolve(req, 'project.read'), req.params.id, req.body, req.get('if-match')));
}

// MOD06 (2026-12-23): the tasks of every project the person reads, on one board.
export async function getCrossProjectTasks(req, res) {
  res.json(await work.crossProjectTasks(prisma, await resolve(req, 'project.read'), req.query));
}

// GP-F07, SOC-F008 (2026-12-23): the steering view of the projects the person reads.
export async function getProjectsSteering(req, res) {
  res.json(await steeringView(prisma, await resolve(req, 'project.read')));
}

// DATA-50 (2026-12-23): record the register of measures with the version of each formula.
export async function postProjectMeasuresSnapshot(req, res) {
  res.status(201).json(await budget.snapshotMeasures(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function getProjectAllocations(req, res) {
  res.json(await allocations.allocationsView(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function postProjectAllocationImport(req, res) {
  res.status(201).json(await allocations.importAllocations(prisma, await resolve(req, 'project.read'), req.params.id, req.body));
}

export async function postProjectAllocationReverse(req, res) {
  res.json(await allocations.reverseAllocation(prisma, await resolve(req, 'project.read'), req.params.id, req.params.allocationId, req.body));
}

export async function getProjectReviews(req, res) {
  res.json(await reviews.reviewsView(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function postProjectReview(req, res) {
  res.status(201).json(await reviews.addReview(prisma, await resolve(req, 'project.read'), req.params.id, req.body));
}

export async function putProjectReviewAction(req, res) {
  res.json(await reviews.setReviewAction(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub, req.params.index, req.body));
}

export async function getProjectAlerts(req, res) {
  res.json(await alerts.alertsView(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function putProjectAlerts(req, res) {
  res.json(await alerts.saveAlertConfig(prisma, await resolve(req, 'project.read'), req.params.id, req.body, req.get('if-match')));
}

export async function getProjectHypotheses(req, res) {
  res.json(await hypotheses.hypothesesView(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function getProjectCapacity(req, res) {
  res.json(await capacity.capacityView(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function putProjectCapacity(req, res) {
  res.json(await capacity.saveCapacity(prisma, await resolve(req, 'project.read'), req.params.id, req.body, req.get('if-match')));
}

export async function postPortfolio(req, res) {
  res.json(await portfolio.portfolioView(prisma, await resolve(req, 'project.read'), req.body));
}

export async function postProjectModelMigration(req, res) {
  const ctx = await resolve(req, 'project.read');
  if (!req.body.apply) return res.json(await modelMigration.migrationPreview(prisma, ctx, req.params.id, req.body.to));
  return res.json(await modelMigration.applyMigration(prisma, ctx, req.params.id, req.body, req.get('if-match')));
}

export async function getEmployerExtension(req, res) {
  res.json(await employerExt.employerExtensionView(prisma, await resolve(req, 'hr.read')));
}

export async function getProjectReport(req, res) {
  res.json(await projectReportSvc.projectReport(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function getStartupIndicators(req, res) {
  res.json(await startupInd.startupIndicators(prisma, await resolve(req, 'finance.read'), req.query));
}

export async function putStartupStage(req, res) {
  res.json(await startupInd.setStartupStage(prisma, await resolve(req, 'org.update'), req.body));
}

export async function putContactProspect(req, res) {
  res.json(await startupInd.setProspect(prisma, await resolve(req, 'contacts.write'), req.params.id, req.body));
}

export async function getProjectCash(req, res) {
  res.json(await projectCash.projectCashView(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function getProjectHse(req, res) {
  res.json(await projectHse.hseView(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function postProjectHse(req, res) {
  res.status(201).json(await projectHse.addHseItem(prisma, await resolve(req, 'project.read'), req.params.id, req.body));
}

export async function putProjectHseClose(req, res) {
  res.json(await projectHse.closeHseItem(prisma, await resolve(req, 'project.read'), req.params.id, req.params.item, req.body));
}

export async function getLabel(req, res) {
  res.json(await labelReq.labelView(prisma, await resolve(req, 'org.read')));
}

export async function postLabelRequest(req, res) {
  res.status(201).json(await labelReq.fileLabelRequest(prisma, await resolve(req, 'org.update'), req.body));
}

export async function putLabelRequest(req, res) {
  res.json(await labelReq.decideLabelRequest(prisma, await resolve(req, 'org.update'), req.params.id, req.body));
}

export async function getProjectMandates(req, res) {
  res.json(await projectMandate.projectMandates(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function postProjectMandate(req, res) {
  res.status(201).json(await projectMandate.grantProjectMandate(prisma, await resolve(req, 'project.read'), req.params.id, req.body));
}

export async function deleteProjectMandate(req, res) {
  res.json(await projectMandate.revokeProjectMandate(prisma, await resolve(req, 'project.read'), req.params.id, req.params.mandate));
}

export async function putFirmProjectAssignees(req, res) {
  res.json(await projectMandate.assignFirmProject(prisma, req.params.id, req.user.id, req.params.sub, req.body));
}

export async function getFirmProjects(req, res) {
  res.json(await projectMandate.firmProjects(prisma, req.params.id, req.user.id));
}

export async function getFirmProject(req, res) {
  res.json(await projectMandate.firmProject(prisma, req.params.id, req.user.id, req.params.sub));
}

// GP06-F002/F003, GP08-F003, GP09-F003: the real orders, receptions and invoices of the project.
export async function getProjectPurchases(req, res) {
  const ctx = await resolve(req, 'project.read');
  projectNeed((await projectAccess(prisma, ctx, req.params.id)).access, 'read');
  res.json(await projectPurchases(prisma, ctx, req.params.id));
}

export async function getProjectFollowOn(req, res) {
  res.json(await followOn.followOnView(prisma, await resolve(req, 'project.read'), req.params.id));
}

export async function postProjectFollowOn(req, res) {
  res.status(201).json(await followOn.openFollowOn(prisma, await resolve(req, 'project.read'), req.params.id, req.body));
}

// GP02-F019 to GP12-F018: the dashboard of the project's model, on a period.
export async function getProjectKpis(req, res) {
  res.json(await projectKpi.projectKpis(prisma, await resolve(req, 'project.read'), req.params.id, { du: req.query.du ?? null, au: req.query.au ?? null }));
}

export async function getProjectIndicators(req, res) {
  res.json(await startupInd.projectIndicators(prisma, await resolve(req, 'project.read'), req.params.id));
}

// GP-F10 (2026-12-23): the file of a project piece version.
export async function postProjectPieceFile(req, res) {
  let ctx;
  try {
    ctx = await resolve(req, 'project.read');
    if (!req.file) throw new HttpError(400, 'A file is required', { reason: 'fileRequired' });
  } catch (err) {
    await discardTemp(req.file);
    throw err;
  }
  const stored = await ingestUpload(req.file, ['image', 'document']);
  const sha256 = createHash('sha256').update(await readStored(stored.storageKey)).digest('hex');
  try {
    res.status(201).json({ piece: await work.attachPieceFile(prisma, ctx, req.params.id, req.params.sub, stored, sha256) });
  } catch (err) {
    await removeStored([stored.storageKey]);
    throw err;
  }
}

export async function getProjectPieceFile(req, res) {
  sendStoredMedia(res, await work.pieceFile(prisma, await resolve(req, 'project.read'), req.params.id, req.params.sub));
}

// GP-F09 (2026-12-23): the board in a new order.
export async function putProjectTaskOrder(req, res) {
  res.status(200).json(await work.reorderTasks(prisma, await resolve(req, 'project.read'), req.params.id, req.body.ids));
}

export async function getIssuanceProof(req, res) {
  res.json(await issuanceProof(prisma, await resolve(req, 'finance.read'), req.params.id));
}

export async function getMicroImportStatus(req, res) {
  const { microImportStatus } = await import('../services/finTrade.service.js');
  res.json(await microImportStatus(prisma, await resolve(req, 'trade.read')));
}

export async function postPayslipCorrection(req, res) {
  res.status(201).json({ rectificatif: await correctSlip(prisma, await resolve(req, 'payroll.manage'), req.params.id, req.params.sub, req.body) });
}
