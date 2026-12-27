import { postImportCash, getImportCashStart, getMicroImportStatus, putFinancerRank, postFinancerAnnotation } from '../controllers/finBusiness.controller.js';
import { getProfitability, getPurchaseLines, postMinimumRates, putPurchaseLine, putServiceProfile, removeServiceProfile, getServiceProfileHistory } from '../controllers/finProfitability.controller.js';
import { receiveFile } from '../middleware/upload.js';
import {
  deleteFirmInvitation,
  getFirmClientVault,
  getFirmInvitations,
  getFirmPieceFile,
  getFirmThread,
  getFirmVaultFile,
  getMyFirmInvitations,
  getOrgPieceFile,
  getOrgThread,
  postFirmInvitation,
  postFirmMessage,
  postFirmInvitationAnswer,
  postOrgDeposit,
  postOrgEngagementLetter,
  postOrgMessage,
  postOrgPieceFile,
  postEndEngagement,
  getEntryDiagnostic,
  postProofLink,
  postOrgClosingProof,
  getOrgClosingProof,
  postFirmClosingProof,
  getFirmClosingProof,
  getFirmHandovers,
  getOrgHandovers,
  getOrgHandover,
} from '../controllers/finFirmDossier.controller.js';
import * as audit from '../controllers/finAudit.controller.js';
import * as partners from '../controllers/finTradePartners.controller.js';
import * as tradeFile from '../controllers/tradeFile.controller.js';
import * as micro from '../controllers/finMicroImport.controller.js';
import {
  microImportAccountMoveSchema,
  microImportAuthorizationSchema,
  microImportBoardSchema,
  microImportCasnosPaymentSchema,
  microImportCasnosSchema,
  microImportConfirmSchema,
  microImportCustomsSchema,
  microImportDecisionSchema,
  microImportProfileSchema,
  microImportTripSchema,
} from '../validation/finMicroImport.schemas.js';
import { tradeTimelineSchema } from '../validation/tradeTimeline.schemas.js';
import { tradeBankAccountSchema, tradeCapacitySchema, tradeClockSchema, tradeContractSchema, tradeContractUpdateSchema, tradeMemberSchema, tradeMoveSchema, tradeQualifySchema, tradeScreeningDecisionSchema, tradeScreeningSchema, tradeSetSignatorySchema, tradeSignatorySchema, tradeTaskSchema, tradeTaxDeclareSchema, tradeTaxPaySchema, tradeTaxSchema, tradeVerifyAccountSchema, tradeOrderSchema, tradeOrderSignSchema, tradeReasonSchema, tradeFlowSchema, tradeAllocationSchema, tradeMessageSchema, tradeInstrumentSchema, tradeDecidedSchema, tradeAmendmentSchema, tradeAmendmentDecisionSchema, tradePresentationSchema, tradePresentationDecisionSchema, tradeReserveDecisionSchema, tradeBillSchema, tradeBillFateSchema, tradeInstrumentCloseSchema, tradeSecuritySchema, tradeReleaseSchema, tradeGuaranteeSchema, tradeGuaranteeActSchema, tradeCallSchema, tradeCallDecisionSchema, tradeIncidentSchema, tradeIncidentRegulariseSchema, tradeAuditSchema, tradeRepatriationSchema, tradeWithholdingSchema, tradeWithholdingJustifySchema } from '../validation/tradeFile.schemas.js';
import { firmInvitationAnswerSchema, firmInvitationSchema, firmMessageSchema, firmSearchQuerySchema } from '../validation/finBusiness.schemas.js';
import { getCustomer, getCustomers, getCustomersCsv, patchCustomer, postCustomerReminder } from '../controllers/finCustomers.controller.js';
import { deleteBusinessWebhook, getBusinessWebhooks, getEventFeed, postBusinessDeliveryReplay, postBusinessWebhook } from '../controllers/finOutbox.controller.js';
import { deleteExportSchedule, getExportJob, getExportJobFile, getExportJobs, getExportSchedules, postExportJob, postExportJobLink, postExportSchedule } from '../controllers/finExportJobs.controller.js';
import { getDataState, getExportCenter, getReportJson, getReportXlsx, postReportPrinted } from '../controllers/finReports.controller.js';
import { getReport, getReportAudit, getReportCsv, getReportHistory, getReportsHome, postReport, postReportControl, postReportPreview, postReportShare, postReportUnshare, postTemplate, putTemplate, removeTemplate } from '../controllers/finReports.controller.js';
import { controlSchema, reportRunSchema, reportShareSchema, templateSchema } from '../validation/finReports.schemas.js';
import { getLegalRetention, getVaultRetention, putVaultRetention, postVaultHold, deleteVaultDoc, getSources, putSource, getImports, getImportTemplate, getVault, getVaultCsv, getVaultFile, patchVaultDoc, postImport, postImportCheck, postImportRead, postVaultDoc, postVaultFile, postVaultRevoke, getStamps, postStamp, deleteStamp, getStampImage } from '../controllers/finVaultImports.controller.js';
import { importApplySchema, importCheckSchema, importReadQuerySchema, sourceStateSchema, vaultDocSchema, vaultQuerySchema, vaultRevokeSchema, vaultRetentionSchema, vaultHoldSchema, vaultUpdateSchema } from '../validation/finVaultImports.schemas.js';
import {
  deleteOrgFirmMandate,
  getAnomalies,
  getClientFinancingNeed,
  getClientPassports,
  getClientPilotProgress,
  getFirmJournal,
  getOrgFirms,
  getPieces,
  getPortfolio,
  getFirmSearch,
  getReview,
  postClientPassport,
  postControls,
  postOrgFirmMandate,
  postOrgPieceAnswer,
  postPiece,
  postReview,
  postReviewValidation,
  putAnomalyAssign,
  putAnomalyClose,
  putDossier,
  putFirmMember,
  postFirmMember,
  deleteFirmMember,
  putPiece,
  putFirmMfa,
  putFirmQuality,
  getFirmMissions,
  postFirmMission,
  putFirmMission,
  postFirmTime,
  getFirmBooks,
  putFirmBooks,
  postFirmInvoice,
  getFirmApiTokens,
  postFirmApiToken,
  deleteFirmApiToken,
  getFirmWebhooks,
  postFirmWebhook,
  putFirmWebhook,
  deleteFirmWebhook,
  postFirmWebhookRetry,
  postFirmTimeStep,
  getFirmClosing,
  postFirmClosingStep,
  getOrgClosing,
  postOrgClosingStep,
} from '../controllers/finAccountingFirm.controller.js';
import {
  firmAssignSchema,
  firmCloseSchema,
  firmDossierSchema,
  firmEndSchema,
  firmProofLinkSchema,
  firmMandateSchema,
  firmMemberRoleSchema,
  firmMemberAddSchema,
  firmPieceAnswerSchema,
  firmPieceDecisionSchema,
  firmPieceSchema,
  firmReviewSchema,
  firmBooksSchema,
  firmApiTokenSchema,
  firmWebhookSchema,
  firmWebhookUpdateSchema,
  firmMfaSchema,
  firmQualitySchema,
  firmMissionSchema,
  firmMissionUpdateSchema,
  firmTimeSchema,
  closingStepSchema,
  auditAppointSchema,
  auditQualitySchema,
  auditRespondSchema,
  auditRevokeSchema,
  carrierInviteSchema,
  insuranceCompareSchema,
  disputeOpenSchema,
  bankItemSchema,
  bankItemUpdateSchema,
  disputeUpdateSchema,
  insuranceQuoteSchema,
  insuranceUpdateSchema,
  insuranceBodySchema,
  auditItemBodySchema,
  auditAnswerBodySchema,
} from '../validation/finBusiness.schemas.js';
import { Router } from 'express';
import { emptyBodySchema } from '../validation/finNotification.schemas.js';
import { getAnalytics, getCostModelOf, putCostModel, getDepots, getSalesOrders, postCostCenter, postDelivery, postDepot, postInventory, postSalesInvoice, postSalesOrder, postSalesOrderStep, postTransfer, putAllocationKeys, putAssignment, putMinStock } from '../controllers/finErp.controller.js';
import { allocationKeysSchema, analyticsQuerySchema, assignmentSchema, costModelQuerySchema, costModelSchema, costCenterSchema, createSalesOrderSchema, deliverySchema, depotSchema, inventorySchema, minStockSchema, salesInvoiceSchema, salesOrderStepSchema, transferSchema } from '../validation/finPurchasing.schemas.js';
import { getPurchasing, postPurchaseInvoice, postPurchaseOrder, postPurchaseOrderStep, postReception, putSupplierRisk, putSupplierTerms } from '../controllers/finPurchasing.controller.js';
import { getStockControls, getStockSnapshots, postStockImport, postStockSnapshot } from '../controllers/finErp.controller.js';
import { stockImportSchema } from '../validation/finPurchasing.schemas.js';
// R63 (2026-12-27): micro-import, session 2 — lots, common costs, price, third parties, reminders, simplified entries.
import { releaseSchema } from '../validation/finPurchasing.schemas.js';
import { commonCostSchema, dueRemindersSchema, entriesQuerySchema, lotCostSchema, priceSimulationSchema } from '../validation/finBusiness.schemas.js';
import * as microStock from '../controllers/finMicroStock.controller.js';
import { getPortfolioSnapshots, postPortfolioSnapshot } from '../controllers/finAccountingFirm.controller.js';
import { createPurchaseOrderSchema, purchaseInvoiceSchema, purchaseOrderStepSchema, purchasingQuerySchema, receptionSchema, supplierRiskSchema, supplierTermsSchema } from '../validation/finPurchasing.schemas.js';
import { getCapacityCsv, getProduction, getSimulation, getSteering, postBom, postBomValidation, postConsumption, postDowntime, postCapexProject, postQualityCheck, postSite, postWorkOrder, postWorkOrderStep, putCapacityPlan, putEnergyReading, putCapexProject, putQualityCost, putSite } from '../controllers/finProduction.controller.js';
import { capacityPlanSchema, consumptionSchema, createBomSchema, createCapexSchema, createSiteSchema, createWorkOrderSchema, downtimeSchema, energyReadingSchema, qualityCheckSchema, qualityCostSchema, steeringQuerySchema, updateCapexSchema, updateSiteSchema } from '../validation/finProduction.schemas.js';
import {
  deleteMandate,
  getDocumentFile,
  getIssuanceProof,
  postDocumentFile,
  removeDocumentFile,
  deleteMember,
  getBusiness,
  getContacts,
  getDashboard,
  getCockpit,
  postPurchaseSimulation,
  getPracticeProfile,
  getPublicDashboards,
  getManagementIndicators,
  getMargins,
  getIndicatorEntries,
  putIndicatorEntry,
  getDocuments,
  getJournal,
  getMembers,
  getOrganizations,
  getReferences,
  postBusiness,
  deleteDocument,
  deleteProjectShare,
  deletePartnerRequest,
  getCampaigns,
  getEmployees,
  getEmployerFileOf,
  putEmployerFile,
  getHrDashboard,
  getForumThread,
  getForumThreads,
  getPartnerOffers,
  getPartnerRequests,
  postAbsence,
  postAbsenceStep,
  postCampaign,
  postCommitment,
  postCommitmentStep,
  postEmployee,
  postForumReply,
  postForumReport,
  postForumThread,
  postPartnerRequest,
  putCampaign,
  putCampaignJourneyStep,
  putEmployee,
  getSearch,
  getSimulators,
  postCopilot,
  postSimulation,
  postFundingChoice,
  postTransferChoice,
  postProjectModes,
  getFormulaCatalogue,
  postFormula,
  postOffersCompare,
  postStockMethods,
  postStockLayouts,
  postNeedOrientation,
  postIslamicCompare,
  postProjectGuest,
  getProjectGuests,
  deleteProjectGuest,
  postPublicSchemes,
  getPatrimony,
  getProjects,
  putProjectDossier,
  getProjectLifecycle,
  getProjectLots,
  postProjectLot,
  putProjectLot,
  deleteProjectLot,
  getProjectTasks,
  postProjectTask,
  putProjectTask,
  postProjectTaskMove,
  getProjectPieces,
  postProjectPiece,
  postProjectPieceMove,
  postProjectPieceFile,
  putProjectTaskOrder,
  getProjectPieceFile,
  getProjectObligations,
  postProjectObligation,
  postProjectObligationMove,
  postProjectObligationOfficial,
  getProjectObligationProposals,
  postProjectCompositionPreview,
  getProjectQualification,
  putProjectQualification,
  getProjectCharter,
  putProjectCharter,
  postProjectPhase,
  getProjectSwotVersions,
  getProjectObjectives,
  getProjectSmartVersions,
  getProjectPlanning,
  getProjectGp01,
  putProjectGp01Missions,
  getProjectTrade,
  putProjectTradeFile,
  linkProjectOperation,
  unlinkProjectOperation,
  getProjectModelSheet,
  putProjectModelSheet,
  getProjectHypotheses,
  getProjectBudget,
  getProjectAlerts,
  getProjectReviews,
  getProjectGantt,
  getProjectModules,
  getProjectChanges,
  postProjectChange,
  postProjectChangeDecision,
  putProjectDelegation,
  getProjectCanvasSources,
  postProjectCanvasReuse,
  getProjectsSteering,
  getCrossProjectTasks,
  postProjectMeasuresSnapshot,
  getProjectAllocations,
  postProjectAllocationImport,
  postProjectAllocationReverse,
  postProjectReview,
  putProjectReviewAction,
  putProjectAlerts,
  getProjectCapacity,
  putProjectCapacity,
  postPortfolio,
  getPortfolioSwot,
  getTradeMatrix,
  postProjectModelMigration,
  getEmployerExtension,
  getProjectReport,
  getStartupIndicators,
  getProjectCash,
  getProjectIndicators,
  getProjectKpis,
  getProjectFollowOn,
  getProjectPurchases,
  postProjectFollowOn,
  getProjectHse,
  postProjectHse,
  putProjectHseClose,
  getProjectMandates,
  postProjectMandate,
  deleteProjectMandate,
  getLabel,
  postLabelRequest,
  putLabelRequest,
  getFirmProjects,
  getFirmProject,
  putFirmProjectAssignees,
  putStartupStage,
  putContactProspect,
  putProjectBudget,
  getProjectMeasures,
  getProjectExport,
  postExpense,
  postProjectFunding,
  putProjectFunding,
  deleteProjectFunding,
  getFundingFollowup,
  getMission,
  postMissionInvoice,
  deleteMissionInvoice,
  postFundingFollowup,
  putFundingFollowup,
  postFundingSnapshot,
  postExpenseStep,
  postHolding,
  postHoldingValue,
  postMilestone,
  postMilestoneStep,
  postProject,
  postProjectShare,
  putProject,
  postProjectBudgetApproval,
  getOperations,
  getOperationScenario,
  getTradeReferences,
  postOperation,
  postOperationCost,
  postOperationReception,
  putOperation,
  putOperationPiece,
  getBudgets,
  getCashPlan,
  getCashPlanCsv,
  getCashPositions,
  getStock,
  postCashPosition,
  postItem,
  postStockMove,
  putBudget,
  postBudgetRevision,
  getExport,
  getReminders,
  postContact,
  postCreditNote,
  postDeposit,
  postDocument,
  postDocumentStep,
  postReminder,
  putDocument,
  postInvitationAnswer,
  postMandate,
  postMember,
  postPayment,
  postGroupedPayment,
  postAeClosing,
  putBusiness,
  putMember,
  getPayroll,
  postPayslipSimulation,
  putPayrollConditions,
  getPlatforms,
  getOfficialRate,
  putCampaignPlatform,
  getCampaignReports,
  postCampaignReport,
  postCampaignReportValidation,
  getCampaignReportCsv,
  getRequestMessages,
  postRequestMessage,
  getMySpaces,
  getFinancerFiles,
  getFinancerFile,
  putFinancerFile,
  postFinancerMessage,
  postFinancerMessageClose,
  getFinancerCompare,
  getFinancerMessageFile,
  getFinancerScenariosCsv,
  getInstitution,
  getInstitutionCsv,
  postProgram,
  putProgram,
  postCohort,
  postCohortFormation,
  deleteCohortFormation,
  postCohortInvites,
  deleteCohortMember,
  getCohortsSynthesis,
  getCohortEmployers,
  postCohortEmployer,
  deleteCohortEmployer,
  getEmployerCohorts,
  getCipReports,
  getCipReportCsv,
  getMyCohorts,
  getInvestLab,
  getInvestLabBacktest,
  getInvestLabStock,
  postMyCohortAnswer,
  putPayrollAccess,
  getAnnualStatement,
  getMyPayslips,
  getMyPayslipRectifications,
  postMyPayslipRectify,
  getPayrollRectifications,
  postPayrollRectificationAnswer,
  getStaff,
  postTimesheet,
  postTimesheetStep,
  postSkill,
  postRequirement,
  deleteRequirement,
  deleteSkill,
  postTraining,
  putTraining,
  postVacancy,
  putVacancy,
  postCandidate,
  putCandidate,
  deleteCandidate,
  getAssets,
  postAsset,
  putAsset,
  postDepreciation,
  postYearClose,
  getBank,
  postBankStatement,
  postBankAutoMatch,
  putBankLine,
  getBankPayments,
  getHrSearch,
  putBankPayment,
  postPayrollRun,
  getPayrollRun,
  postPayrollSealCheck,
  postPayslipPrint,
  deletePayrollRun,
  putPayslip,
  postPayslipCorrection,
  postPayrollStep,
  getLedger,
  getLedgerEntries,
  getLedgerExport,
  getOfficialStatements,
  getEbeAdjustments,
  postEbeAdjustment,
  postEbeDecision,
  getSmallEntityStatements,
  putSmallEntityClosing,
  getLedgerAccount,
  postLedgerEntry,
  putLedgerEntry,
  deleteLedgerEntry,
  postLedgerEntryStep,
  postLedgerProposals,
  postLedgerImport,
  postLedgerAccount,
  postLedgerChart,
  putLedgerMapping,
  postLedgerPeriod,
  postLedgerBankCheck,
} from '../controllers/finBusiness.controller.js';
import { getRisks, postProjectFxScenario, postProjectFxSimulation, postRisk, postRiskAction, postRiskActionDone, putRisk } from '../controllers/finRisk.controller.js';
import { createRiskSchema, projectFxScenarioSchema, projectFxSimulationSchema, reassessRiskSchema, riskActionSchema } from '../validation/finBusiness.schemas.js';
import { deletePassport, deleteShare, getBatchCsv, getBatches, getFinancingCandidates, getPassports, getSpaceShare, getSpaceShares, postBatch, postBatchStep, postDispute, postPassport, postPassportStep, postShare } from '../controllers/finPassport.controller.js';
import { batchSchema, consentSchema, crossTasksQuerySchema, disputeSchema, financingQuerySchema, passportSchema, shareSchema } from '../validation/finBusiness.schemas.js';
import { deleteOwnLesson, getOwnFormations, getSessionFollowUp, getSessions, postOwnFormation, postOwnLesson, postSession, putAttendance, putOwnPublish, putOwnQuiz, putSession } from '../controllers/finInstitution.controller.js';
import { attendanceSchema, ownFormationSchema, ownLessonSchema, ownPublishSchema, ownQuizSchema, sessionSchema, sessionStatusSchema } from '../validation/finBusiness.schemas.js';
import { idempotent } from '../middleware/idempotency.js';
import { requireAdult, requireAuth } from '../middleware/auth.js';
import { isAdultAgeRange } from '../constants/finPublics.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { asyncRoute, uuidParam, yearParam } from '../utils/asyncRoute.js';
import {
  contactQuerySchema,
  createBusinessSchema,
  absenceSchema,
  campaignSchema,
  commitmentSchema,
  employeeSchema,
  forumReplySchema,
  forumReportSchema,
  forumThreadSchema,
  forumQuerySchema,
  hrQuerySchema,
  employerFileSchema,
  hrDashboardQuerySchema,
  offerQuerySchema,
  partnerRequestSchema,
  updateCampaignSchema,
  campaignJourneyStepSchema,
  updateEmployeeSchema,
  copilotSchema,
  eventFeedQuerySchema,
  businessWebhookSchema,
  searchQuerySchema,
  simulationSchema,
  fundingChoiceSchema,
  transferChoiceSchema,
  projectModesSchema,
  formulaSchema,
  offersCompareSchema,
  stockMethodsSchema,
  stockLayoutSchema,
  needOrientationSchema,
  islamicCompareSchema,
  projectGuestSchema,
  publicSchemesSchema,
  createExpenseSchema,
  projectFundingSchema,
  updateProjectFundingSchema,
  fundingFollowupSchema,
  missionInvoiceSchema,
  fundingFollowupUpdateSchema,
  createHoldingSchema,
  createMilestoneSchema,
  createProjectSchema,
  holdingValueSchema,
  projectShareSchema,
  stepBodySchema,
  updateProjectSchema,
  projectDossierSchema,
  projectPhaseSchema,
  projectGp01MissionsSchema,
  projectTradeFileSchema,
  projectModelFileSchema,
  projectBudgetPlanSchema,
  projectAlertConfigSchema,
  projectCapacitySchema,
  portfolioSchema,
  projectModelMigrationSchema,
  startupIndicatorsQuerySchema,
  startupStageSchema,
  projectFollowOnSchema,
  contactProspectSchema,
  projectHseItemSchema,
  projectHseCloseSchema,
  labelRequestSchema,
  labelDecisionSchema,
  projectMandateSchema,
  firmProjectAssigneesSchema,
  projectReviewSchema,
  projectReviewActionSchema,
  projectChangeSchema,
  projectChangeDecisionSchema,
  projectDelegationSchema,
  projectCanvasReuseSchema,
  projectAllocationImportSchema,
  projectAllocationReverseSchema,
  projectLotSchema,
  projectLotUpdateSchema,
  projectTaskSchema,
  projectTaskUpdateSchema,
  projectTaskMoveSchema,
  projectTaskOrderSchema,
  projectPieceSchema,
  projectPieceMoveSchema,
  projectObligationSchema,
  projectObligationMoveSchema,
  projectObligationOfficialSchema,
  projectCompositionPreviewSchema,
  projectQualificationSchema,
  projectCharterSchema,
  createOperationSchema,
  operationCostSchema,
  operationPieceSchema,
  operationReceptionSchema,
  operationScenarioSchema,
  updateOperationSchema,
  budgetQuerySchema,
  cashPlanQuerySchema,
  createCashPositionSchema,
  createItemSchema,
  createStockMoveSchema,
  setBudgetSchema,
  budgetRevisionSchema,
  createContactSchema,
  customerReminderSchema,
  customerUpdateSchema,
  createCreditNoteSchema,
  depositSchema,
  createDocumentSchema,
  createReminderSchema,
  issueDocumentSchema,
  updateDocumentSchema,
  createPaymentSchema,
  groupedPaymentSchema,
  aeClosingSchema,
  dashboardQuerySchema,
  profitabilityQuerySchema,
  purchaseSimulationSchema,
  serviceProfileSchema,
  purchaseLineServiceSchema,
  minimumRatesSchema,
  importCashSchema,
  partnerRankSchema,
  partnerAnnotationSchema,
  indicatorEntrySchema,
  documentQuerySchema,
  grantMandateSchema,
  inviteMemberSchema,
  updateBusinessSchema,
  updateMemberSchema,
  payslipSchema,
  payrollConditionsSchema,
  platformLinkSchema,
  campaignReportSchema,
  partnerAnswerSchema,
  financerCompareQuerySchema,
  partnerFileStatusSchema,
  partnerMessageSchema,
  programSchema,
  programUpdateSchema,
  cohortSchema,
  cohortFormationSchema,
  cohortInviteSchema,
  cohortEmployerAccessSchema,
  regWatchQuerySchema,
  payrollAccessSchema,
  yearQuerySchema,
  ebeAdjustmentSchema,
  ebeDecisionSchema,
  smallEntityClosingSchema,
  signatureQuerySchema,
  signatureSchema,
  staffQuerySchema,
  timesheetSchema,
  skillSchema,
  requirementSchema,
  trainingSchema,
  trainingStatusSchema,
  vacancySchema,
  vacancyStatusSchema,
  candidateSchema,
  candidateStageSchema,
  assetSchema,
  assetDisposalSchema,
  bankQuerySchema,
  bankStatementSchema,
  bankMatchSchema,
  bankPaymentMatchSchema,
  hrSearchQuerySchema,
  exportJobSchema,
  exportLinkSchema,
  exportScheduleSchema,
  payslipUpdateSchema,
  payslipCorrectionSchema,
  payslipRectifySchema,
  payslipRectifyAnswerSchema,
  payslipRectifyQuerySchema,
  payrollRunSchema,
  payrollSealSchema,
  payrollStepSchema,
  ledgerQuerySchema,
  ledgerEntrySchema,
  ledgerEntryUpdateSchema,
  ledgerImportSchema,
  ledgerAccountSchema,
  ledgerChartSchema,
  ledgerMappingSchema,
  ledgerPeriodSchema,
  ledgerBankCheckSchema,
  taxQuerySchema,
  taxRegimeSchema,
  startupLabelSchema,
  activityStartSchema,
  taxFilingSchema,
  ownerMoveSchema,
  registerQuerySchema,
  ownerMoveQuerySchema,
  proAccountSchema,
} from '../validation/finBusiness.schemas.js';
import { getSignatures, postSignature } from '../controllers/finSignature.controller.js';
import { deleteOwnerMoveRoute, getOwnerMoves, postOwnerMove, putProAccountRoute, deleteTaxFiling, getAnnualReturn, getRegister, getTaxCalendar, postTaxFiling, putActivityStart, putStartupLabel, putTaxRegime } from '../controllers/finTax.controller.js';
import { getFirmRules, getWatch, getWatchSubscription, postFirmDecision, postWatchRead, putWatchSubscription } from '../controllers/finRegWatch.controller.js';
import { regDecisionSchema, regSubscriptionSchema } from '../validation/finRegWatch.schemas.js';
import { getCreation, getValidation, postCreationDone, postHypothesis, putCreationStep, postMilestone as postStartupMilestone, putHypothesis, putMilestone as putStartupMilestone, removeHypothesis, removeMilestone as removeStartupMilestone } from '../controllers/finStartupValidation.controller.js';
import { getBusinessJourney, putBusinessJourneyStep } from '../controllers/finBusinessJourney.controller.js';
import { getAeFormalities, putAeFormalities, putAeStep } from '../controllers/finAeFormalities.controller.js';
import { aeFormalitiesSchema, aeStepSchema } from '../validation/finBusiness.schemas.js';
import { deleteOrgTaskOf, getChecklist, getInvest, postInvestChecklist, putInvest, putInvestPiece, getOrgTasks, postOrgTask, putChecklistAction, putChecklistForm, putChecklistPublics, putOrgTask } from '../controllers/finReferentiel.controller.js';
import { checklistActionSchema, checklistFormSchema, checklistPublicsSchema, investEntriesSchema, investPieceSchema, orgTaskSchema, orgTaskUpdateSchema } from '../validation/finBusiness.schemas.js';
import { acquisitionSchema, decisionSchema, decisionUpdateSchema, experimentSchema, experimentUpdateSchema, segmentSchema, segmentUpdateSchema } from '../validation/finStartupLab.schemas.js';
import { getStartupLab, postDecision, postExperiment, postSegment, putAcquisition, putDecision, putExperiment, putSegment, removeAcquisition, removeDecision, removeExperiment, removeSegment } from '../controllers/finStartupLab.controller.js';
import { creationStepSchema, hypothesisSchema, hypothesisUpdateSchema, milestoneSchema, milestoneUpdateSchema } from '../validation/finStartupValidation.schemas.js';
import { getCapTable, getCapTableCsv, getModelCsv, getModels, getProposition, postCancelIssue, postModel, postModelValidation, postProposition, postShareholder, postShareIssue, postSimulateIssue, postTestPrice, putCapital, putModel, removeModel } from '../controllers/finStartupModel.controller.js';
import { getSupplyPlan, postProposal, postSupplyOffer, putItemSettings, removeSupplyOffer } from '../controllers/finSupply.controller.js';
import { itemSettingsSchema, proposeSchema, supplyOfferSchema } from '../validation/finSupply.schemas.js';
import { getCash, getCashDay, postCashClose, postCashDay, postCashEntry } from '../controllers/finCash.controller.js';
import { getWorkingCapital, postWcSnapshot } from '../controllers/finWorkingCapital.controller.js';
import {
  getDataRoom,
  getDataRoomFile,
  getPacks,
  getRoundCsv,
  getRounds,
  patchDataRoomDoc,
  postDataRoomCheck,
  postDataRoomDoc,
  postDataRoomFile,
  postPack,
  postPackPreview,
  postPackRevoke,
  postRound,
  postRoundSimulation,
  putRound,
  removeDataRoomDoc,
  removeRound,
} from '../controllers/finInvestors.controller.js';
import { dataRoomDocSchema, dataRoomUpdateSchema, packPreviewSchema, packSchema, roundSchema, roundSimulationSchema, roundUpdateSchema } from '../validation/finInvestors.schemas.js';
import { workingCapitalQuerySchema, wcSnapshotSchema } from '../validation/finWorkingCapital.schemas.js';
import { cashEntrySchema, closeCashSchema, openCashSchema } from '../validation/finCash.schemas.js';
import { getDebts, postLoan, postLoanPayment, putLoan, removeLoanPaymentRoute } from '../controllers/finBusinessDebt.controller.js';
import { getIndicatorAlerts, postIndicatorAlert, postIndicatorAlertRead, putIndicatorAlert, removeIndicatorAlert } from '../controllers/finIndicatorAlerts.controller.js';
import { createIndicatorAlertSchema, updateIndicatorAlertSchema } from '../validation/finIndicatorAlerts.schemas.js';
import { createLoanSchema, loanPaymentSchema, updateLoanSchema } from '../validation/finBusinessDebt.schemas.js';
import { deleteRiskMap, getRiskMap, postRiskMap, putRiskMap, putRiskThreshold } from '../controllers/finRiskMap.controller.js';
import { createRiskMapSchema, riskThresholdSchema, updateRiskMapSchema } from '../validation/finRiskMap.schemas.js';
import { getRatios, putRatioLimit } from '../controllers/finRatios.controller.js';
import { getDataCorrections } from '../controllers/finDataCorrections.controller.js';
import { ratioLimitSchema } from '../validation/finRatios.schemas.js';
import { getActionPlan, postAction, putAction } from '../controllers/finActionPlan.controller.js';
import { getFinancingNeed } from '../controllers/finFinancingNeed.controller.js';
import { createActionSchema, updateActionSchema } from '../validation/finActionPlan.schemas.js';
import { getProjectRisks, postProjectRisk, postProjectRiskAction, postProjectRiskActionDone, postProjectRiskClose, postProjectRiskDecision, postProjectRiskEscalation, putProjectRisk } from '../controllers/finProjectRisk.controller.js';
import { createProjectRiskSchema, projectRiskActionSchema, projectRiskDecisionSchema, projectRiskNoteSchema, updateProjectRiskSchema } from '../validation/finProjectRisk.schemas.js';
import { getSeats, postSeatAllocation, postSeatPurchase } from '../controllers/finInstitutionSeats.controller.js';
import { seatAllocationSchema, seatPurchaseSchema } from '../validation/finInstitutionSeats.schemas.js';
import { getTransition, postStatusEvolution, postTransitionItem, postTransitionSimulation, postTransitionSteps, putTransition, putTransitionItem } from '../controllers/finTransition.controller.js';
import { statusEvolutionSchema, transitionItemSchema, transitionItemUpdateSchema, transitionProfileSchema, transitionSimulationSchema, transitionTargetSchema } from '../validation/finTransition.schemas.js';
import { getRecurring, postGenerate, postRecurring, putRecurring } from '../controllers/finRecurring.controller.js';
import { generateSchema, recurringSchema, recurringUpdateSchema } from '../validation/finRecurring.schemas.js';
import { cancelIssueSchema, capitalSchema, scenarioSchema, scenarioUpdateSchema, shareholderSchema, shareIssueSchema, simulateIssueSchema, testPriceSchema, valuePropositionSchema } from '../validation/finStartupModel.schemas.js';
import { actionBodySchema } from '../validation/finNotification.schemas.js';

// Espace entreprise (P7-02).
//
// Réservé aux majeurs, et la garde est LIÉE À SON CHEMIN. Un
// `router.use(requireAdult)` sans chemin s'appliquerait à toutes les routes
// `/fin/*` déclarées après celle-ci, puisqu'elles partagent le même préfixe :
// c'est le défaut qui avait enfermé les mineurs hors de leur propre argent en
// P6-17, et il ne sera pas réintroduit ici.
//
// Pourquoi 18+ : exercer une activité commerciale, émettre des factures et
// porter des dettes fournisseurs ne sont pas des gestes de mineur. La règle
// est du même ordre que celle qui réserve les dettes personnelles.
const router = Router();
router.use(requireAuth);
router.param('id', uuidParam);
router.param('year', yearParam);
router.param('sub', uuidParam);
router.param('lesson', uuidParam);
router.param('doc', uuidParam);
// R25 (2026-12-01): « Mes espaces » reads the person's organisations for every
// account. Reading them is not a business gesture: an account not known to be
// adult gets two empty lists (and why), not a refusal; everything else under
// /entreprise stays reserved to adults just below.
router.get('/entreprise/organisations', (req, res, next) => {
  const adult = isAdultAgeRange(req.user?.finAgeRange);
  if (adult === true) return next();
  res.json({ organisations: [], invitations: [], reason: adult === null ? 'ageUnknown' : 'adultsOnly' });
});
// 27/12: « Mes espaces » also reads the accounting firms' invitations for every account — same rule.
router.get('/entreprise/cabinets/invitations', (req, res, next) => {
  const adult = isAdultAgeRange(req.user?.finAgeRange);
  if (adult === true) return next();
  res.json({ invitations: [], reason: adult === null ? 'ageUnknown' : 'adultsOnly' });
});
router.use('/entreprise', requireAdult);
// P13-05, lot G: the forum of the professionals, adults only like the business space.
router.use('/forum', requireAdult);

// P13-05 (DEC-005): every creation accepts an Idempotency-Key.
const once = asyncRoute(idempotent());

router.get('/entreprise/references', getReferences);
router.get('/entreprise', asyncRoute(getBusiness));
router.post('/entreprise', validateBody(createBusinessSchema), once, asyncRoute(postBusiness));
router.put('/entreprise', validateBody(updateBusinessSchema), asyncRoute(putBusiness));

// P13-05, lot A: the organisations of the person, and their invitations.
router.get('/entreprise/organisations', asyncRoute(getOrganizations));
router.post('/entreprise/invitations/:id/:answer(accepter|refuser)', validateBody(actionBodySchema), asyncRoute(postInvitationAnswer));

// Members and roles, mandates, journal — of the organisation of the request.
router.get('/entreprise/membres', asyncRoute(getMembers));
router.post('/entreprise/membres', validateBody(inviteMemberSchema), once, asyncRoute(postMember));
router.put('/entreprise/membres/:id', validateBody(updateMemberSchema), asyncRoute(putMember));
router.delete('/entreprise/membres/:id', asyncRoute(deleteMember));
router.post('/entreprise/mandats', validateBody(grantMandateSchema), once, asyncRoute(postMandate));
router.delete('/entreprise/mandats/:id', asyncRoute(deleteMandate));
router.get('/entreprise/journal', asyncRoute(getJournal));
// SRV-0005 / SRV-0145 / SRV-0166 (24/12): the durable events (cursor) and the signed webhooks of the organisation.
router.get('/entreprise/evenements', validateQuery(eventFeedQuerySchema), asyncRoute(getEventFeed));
router.get('/entreprise/webhooks', asyncRoute(getBusinessWebhooks));
router.post('/entreprise/webhooks', validateBody(businessWebhookSchema), once, asyncRoute(postBusinessWebhook));
router.delete('/entreprise/webhooks/:id', asyncRoute(deleteBusinessWebhook));
router.post('/entreprise/webhooks/:id/envois/:sub/rejouer', validateBody(actionBodySchema), asyncRoute(postBusinessDeliveryReplay));

router.get('/entreprise/tiers', validateQuery(contactQuerySchema), asyncRoute(getContacts));
router.post('/entreprise/tiers', validateBody(createContactSchema), once, asyncRoute(postContact));
// ECR-0075 (2026-12-07): what clients owe, their credit limit, the reminders sent to them.
router.get('/entreprise/clients', asyncRoute(getCustomers));
router.get('/entreprise/clients/export', asyncRoute(getCustomersCsv));
router.get('/entreprise/clients/:id', asyncRoute(getCustomer));
router.patch('/entreprise/clients/:id', validateBody(customerUpdateSchema), asyncRoute(patchCustomer));
router.post('/entreprise/clients/:id/rappels', validateBody(customerReminderSchema), once, asyncRoute(postCustomerReminder));

router.get('/entreprise/documents', validateQuery(documentQuerySchema), asyncRoute(getDocuments));
router.post('/entreprise/documents', validateBody(createDocumentSchema), once, asyncRoute(postDocument));
router.post('/entreprise/documents/:id/reglements', validateBody(createPaymentSchema), once, asyncRoute(postPayment));
router.post('/entreprise/reglements-groupes', validateBody(groupedPaymentSchema), once, asyncRoute(postGroupedPayment));

// P13-05, lot B (19_CYCLE_FACTURE): quote → invoice → payment / credit note.
router.get('/entreprise/documents/export', validateQuery(dashboardQuerySchema), asyncRoute(getExport));
router.put('/entreprise/documents/:id', validateBody(updateDocumentSchema), asyncRoute(putDocument));
router.delete('/entreprise/documents/:id', asyncRoute(deleteDocument));
router.post('/entreprise/documents/:id/justificatif', validateBody(actionBodySchema), receiveFile, asyncRoute(postDocumentFile));
router.get('/entreprise/documents/:id/justificatif', asyncRoute(getDocumentFile));
// RGL-0023 (24/12): the issuance seal of an invoice (fingerprint at issue vs now).
router.get('/entreprise/documents/:id/preuve-emission', asyncRoute(getIssuanceProof));
router.delete('/entreprise/documents/:id/justificatif', asyncRoute(removeDocumentFile));
router.post('/entreprise/documents/:id/avoirs', validateBody(createCreditNoteSchema), once, asyncRoute(postCreditNote));
// R25-04: une facture d'acompte sur un devis ou une pro forma accepté.
router.post('/entreprise/documents/:id/acompte', validateBody(depositSchema), once, asyncRoute(postDeposit));
router.get('/entreprise/documents/:id/relances', asyncRoute(getReminders));
router.post('/entreprise/documents/:id/relances', validateBody(createReminderSchema), once, asyncRoute(postReminder));
router.post('/entreprise/documents/:id/:step(envoyer|accepter|refuser|facturer|emettre)', validateBody(issueDocumentSchema), once, asyncRoute(postDocumentStep));

// P13-05, lot C: stock by lot (CNV-16), budgets, the 13-week cash plan.
router.get('/entreprise/stock', asyncRoute(getStock));
router.post('/entreprise/stock/articles', validateBody(createItemSchema), once, asyncRoute(postItem));
router.post('/entreprise/stock/mouvements', validateBody(createStockMoveSchema), once, asyncRoute(postStockMove));
router.get('/entreprise/stock/lots/:id/historique', asyncRoute(microStock.getLotHistory));
router.post('/entreprise/stock/lots/:id/couts', validateBody(lotCostSchema), once, asyncRoute(microStock.postLotCost));
router.post('/entreprise/stock/frais-communs', validateBody(commonCostSchema), once, asyncRoute(microStock.postCommonCost));
router.post('/entreprise/stock/prix-conseille', validateBody(priceSimulationSchema), asyncRoute(microStock.postPriceSimulation));
router.get('/entreprise/tiers/soldes', asyncRoute(microStock.getThirdPartyBalances));
router.post('/entreprise/relances/echeances', validateBody(dueRemindersSchema), once, asyncRoute(microStock.postDueReminders));
router.get('/entreprise/ecritures-simplifiees', validateQuery(entriesQuerySchema), asyncRoute(microStock.getSimplifiedEntries));
router.get('/entreprise/ecritures-simplifiees.csv', validateQuery(entriesQuerySchema), asyncRoute(microStock.getSimplifiedEntriesCsv));
router.post('/entreprise/achats/receptions/lignes/:id/liberer', validateBody(releaseSchema), once, asyncRoute(microStock.postReleaseHeld));

// Lot P (2026-12-06, public_cible 07_PMI): sites, bills of materials, manufacturing orders, consumptions, quality.
router.get('/entreprise/production', asyncRoute(getProduction));
router.post('/entreprise/production/sites', validateBody(createSiteSchema), once, asyncRoute(postSite));
router.put('/entreprise/production/sites/:id', validateBody(updateSiteSchema), asyncRoute(putSite));
router.post('/entreprise/production/nomenclatures', validateBody(createBomSchema), once, asyncRoute(postBom));
router.post('/entreprise/production/nomenclatures/:id/valider', validateBody(actionBodySchema), once, asyncRoute(postBomValidation));
router.post('/entreprise/production/ordres', validateBody(createWorkOrderSchema), once, asyncRoute(postWorkOrder));
router.post('/entreprise/production/ordres/:id/:step(lancer|clore|annuler)', once, asyncRoute(postWorkOrderStep));
router.post('/entreprise/production/ordres/:id/consommations', validateBody(consumptionSchema), once, asyncRoute(postConsumption));
router.post('/entreprise/production/ordres/:id/controles', validateBody(qualityCheckSchema), once, asyncRoute(postQualityCheck));
// Lot P, 2nd part: capacity, stops and maintenance, non-quality, variances, margin, energy, investments, consolidated.
router.get('/entreprise/production/pilotage', validateQuery(steeringQuerySchema), asyncRoute(getSteering));
router.get('/entreprise/production/simulations/:kind(capacite|non-qualite|prix|energie)', asyncRoute(getSimulation));
router.get('/entreprise/production/capacite.csv', validateQuery(steeringQuerySchema), asyncRoute(getCapacityCsv));
router.post('/entreprise/production/arrets', validateBody(downtimeSchema), once, asyncRoute(postDowntime));
router.put('/entreprise/production/capacite', validateBody(capacityPlanSchema), asyncRoute(putCapacityPlan));
router.put('/entreprise/production/non-qualite', validateBody(qualityCostSchema), asyncRoute(putQualityCost));
router.put('/entreprise/production/energie', validateBody(energyReadingSchema), asyncRoute(putEnergyReading));
router.post('/entreprise/production/projets', validateBody(createCapexSchema), once, asyncRoute(postCapexProject));
router.put('/entreprise/production/projets/:id', validateBody(updateCapexSchema), asyncRoute(putCapexProject));
// Lot Q (2026-12-06): the purchasing chain (ECR-0258 to ECR-0260).
router.get('/entreprise/achats', validateQuery(purchasingQuerySchema), asyncRoute(getPurchasing));
router.put('/entreprise/achats/fournisseurs/:id', validateBody(supplierTermsSchema), asyncRoute(putSupplierTerms));
router.put('/entreprise/achats/fournisseurs/:id/risque', validateBody(supplierRiskSchema), asyncRoute(putSupplierRisk));
router.post('/entreprise/achats/commandes', validateBody(createPurchaseOrderSchema), once, asyncRoute(postPurchaseOrder));
router.post('/entreprise/achats/commandes/:id/:step(approuver|annuler|solder)', validateBody(purchaseOrderStepSchema), once, asyncRoute(postPurchaseOrderStep));
router.post('/entreprise/achats/commandes/:id/receptions', validateBody(receptionSchema), once, asyncRoute(postReception));
router.post('/entreprise/achats/commandes/:id/facture', validateBody(purchaseInvoiceSchema), once, asyncRoute(postPurchaseInvoice));
// Lot Q, 2nd part (2026-12-06): depots (ECR-0261), customer orders (ECR-0262), cost centres (ECR-0263 / ECR-0230).
router.get('/entreprise/depots', asyncRoute(getDepots));
router.post('/entreprise/depots', validateBody(depotSchema), once, asyncRoute(postDepot));
router.put('/entreprise/depots/articles/:id/minimum', validateBody(minStockSchema), asyncRoute(putMinStock));
router.post('/entreprise/depots/transferts', validateBody(transferSchema), once, asyncRoute(postTransfer));
router.post('/entreprise/depots/inventaires', validateBody(inventorySchema), once, asyncRoute(postInventory));
router.post('/entreprise/depots/import', validateBody(stockImportSchema), once, asyncRoute(postStockImport));
router.get('/entreprise/depots/controle', asyncRoute(getStockControls));
router.get('/entreprise/depots/instantanes', asyncRoute(getStockSnapshots));
router.post('/entreprise/depots/instantanes', validateBody(actionBodySchema), once, asyncRoute(postStockSnapshot));
router.get('/entreprise/commandes-clients', asyncRoute(getSalesOrders));
router.post('/entreprise/commandes-clients', validateBody(createSalesOrderSchema), once, asyncRoute(postSalesOrder));
router.post('/entreprise/commandes-clients/:id/:step(confirmer|annuler)', validateBody(salesOrderStepSchema), once, asyncRoute(postSalesOrderStep));
router.post('/entreprise/commandes-clients/:id/livraisons', validateBody(deliverySchema), once, asyncRoute(postDelivery));
router.post('/entreprise/commandes-clients/:id/facture', validateBody(salesInvoiceSchema), once, asyncRoute(postSalesInvoice));
router.get('/entreprise/analytique', validateQuery(analyticsQuerySchema), asyncRoute(getAnalytics));
router.post('/entreprise/analytique/centres', validateBody(costCenterSchema), once, asyncRoute(postCostCenter));
router.put('/entreprise/analytique/affectations', validateBody(assignmentSchema), asyncRoute(putAssignment));
router.put('/entreprise/analytique/cles', validateBody(allocationKeysSchema), asyncRoute(putAllocationKeys));
router.get('/entreprise/analytique/couts-complets', validateQuery(costModelQuerySchema), asyncRoute(getCostModelOf));
router.put('/entreprise/analytique/couts-complets', validateQuery(costModelQuerySchema), validateBody(costModelSchema), asyncRoute(putCostModel));
router.get('/entreprise/budgets', validateQuery(budgetQuerySchema), asyncRoute(getBudgets));
router.put('/entreprise/budgets', validateBody(setBudgetSchema), asyncRoute(putBudget));
router.post('/entreprise/budgets/:id/revision', validateBody(budgetRevisionSchema), asyncRoute(postBudgetRevision));
router.get('/entreprise/tresorerie', validateQuery(cashPlanQuerySchema), asyncRoute(getCashPlan));
router.get('/entreprise/tresorerie/export', validateQuery(cashPlanQuerySchema), asyncRoute(getCashPlanCsv));
router.get('/entreprise/tresorerie/soldes', asyncRoute(getCashPositions));
router.post('/entreprise/tresorerie/soldes', validateBody(createCashPositionSchema), once, asyncRoute(postCashPosition));

// P13-05, lot D: micro-import and international trade (ECR-0350 to ECR-0371).
router.get('/entreprise/commerce/references', asyncRoute(getTradeReferences));
router.get('/entreprise/operations', asyncRoute(getOperations));
router.get('/entreprise/commerce/matrice', asyncRoute(getTradeMatrix));
router.post('/entreprise/operations/simulation-tresorerie', validateBody(importCashSchema), asyncRoute(postImportCash));
// RGL-0132 (24/12): the micro-importer's status — preparatory file and verdict.
router.get('/entreprise/commerce/statut-micro-importateur', asyncRoute(getMicroImportStatus));
router.post('/entreprise/operations', validateBody(createOperationSchema), once, asyncRoute(postOperation));
router.put('/entreprise/operations/:id', validateBody(updateOperationSchema), asyncRoute(putOperation));
router.post('/entreprise/operations/:id/couts', validateBody(operationCostSchema), once, asyncRoute(postOperationCost));
router.put('/entreprise/operations/:id/pieces', validateBody(operationPieceSchema), asyncRoute(putOperationPiece));
router.post('/entreprise/operations/:id/reception', validateBody(operationReceptionSchema), once, asyncRoute(postOperationReception));
router.get('/entreprise/operations/:id/simulation-tresorerie/depart', asyncRoute(getImportCashStart));
router.get('/entreprise/operations/:id/scenario', validateQuery(operationScenarioSchema), asyncRoute(getOperationScenario));
// MI-02 to MI-29 (le client, 26/12): the micro-importer's file, authorisations, trips, customs, BEA account, CASNOS, board.
router.get('/entreprise/micro-importation/titulaire', asyncRoute(micro.getProfile));
router.put('/entreprise/micro-importation/titulaire', validateBody(microImportProfileSchema), asyncRoute(micro.putProfile));
router.get('/entreprise/micro-importation/autorisations', asyncRoute(micro.getAuthorizations));
router.post('/entreprise/micro-importation/autorisations', validateBody(microImportAuthorizationSchema), once, asyncRoute(micro.postAuthorization));
router.post('/entreprise/micro-importation/autorisations/:id/decision', validateBody(microImportDecisionSchema), asyncRoute(micro.postDecision));
router.get('/entreprise/micro-importation/compte', asyncRoute(micro.getAccount));
router.post('/entreprise/micro-importation/compte', validateBody(microImportAccountMoveSchema), once, asyncRoute(micro.postAccountMove));
router.get('/entreprise/micro-importation/casnos', asyncRoute(micro.getCasnos));
router.put('/entreprise/micro-importation/casnos/:year', validateBody(microImportCasnosSchema), asyncRoute(micro.putCasnos));
router.post('/entreprise/micro-importation/casnos/:year/paiements', validateBody(microImportCasnosPaymentSchema), once, asyncRoute(micro.postCasnosPayment));
router.get('/entreprise/micro-importation/tableau', validateQuery(microImportBoardSchema), asyncRoute(micro.getBoard));
router.get('/entreprise/micro-importation/rapport/:year', asyncRoute(micro.getYear));
router.get('/entreprise/operations/:id/voyage', asyncRoute(micro.getTrip));
router.put('/entreprise/operations/:id/voyage', validateBody(microImportTripSchema), asyncRoute(micro.putTrip));
router.post('/entreprise/operations/:id/voyage/confirmer', validateBody(microImportConfirmSchema), asyncRoute(micro.postConfirm));
router.put('/entreprise/operations/:id/douane', validateBody(microImportCustomsSchema), asyncRoute(micro.putCustoms));

// P13-05, lot E: the diaspora — projects followed from abroad, the patrimony.
// Lot D bis: the trade risk register (ECR-0370).
router.get('/entreprise/risques', asyncRoute(getRisks));
router.post('/entreprise/risques', validateBody(createRiskSchema), once, asyncRoute(postRisk));
router.put('/entreprise/risques/:id', validateBody(reassessRiskSchema), asyncRoute(putRisk));
router.post('/entreprise/risques/:id/actions', validateBody(riskActionSchema), once, asyncRoute(postRiskAction));
router.post('/entreprise/risques/:id/actions/:sub/faite', validateBody(actionBodySchema), once, asyncRoute(postRiskActionDone));
// Lot D bis: the exchange effect on a project (ECR-0378), simulated or kept.
router.post('/entreprise/projets/:id/change/simulation', validateBody(projectFxSimulationSchema), asyncRoute(postProjectFxSimulation));
router.post('/entreprise/projets/:id/change/scenarios', validateBody(projectFxScenarioSchema), once, asyncRoute(postProjectFxScenario));
router.get('/entreprise/projets', asyncRoute(getProjects));
router.get('/entreprise/projets/pilotage', asyncRoute(getProjectsSteering));
router.get('/entreprise/projets/taches', validateQuery(crossTasksQuerySchema), asyncRoute(getCrossProjectTasks));
router.post('/entreprise/projets', validateBody(createProjectSchema), once, asyncRoute(postProject));
router.put('/entreprise/projets/:id', validateBody(updateProjectSchema), asyncRoute(putProject));
router.put('/entreprise/projets/:id/dossier', validateBody(projectDossierSchema), asyncRoute(putProjectDossier));
router.get('/entreprise/projets/:id/cycle', asyncRoute(getProjectLifecycle));
router.post('/entreprise/projets/:id/cycle', validateBody(projectPhaseSchema), once, asyncRoute(postProjectPhase));
router.get('/entreprise/projets/:id/qualification', asyncRoute(getProjectQualification));
router.put('/entreprise/projets/:id/qualification', validateBody(projectQualificationSchema), asyncRoute(putProjectQualification));
router.get('/entreprise/projets/:id/fiche', asyncRoute(getProjectCharter));
router.put('/entreprise/projets/:id/fiche', validateBody(projectCharterSchema), asyncRoute(putProjectCharter));
router.get('/entreprise/projets/:id/lots', asyncRoute(getProjectLots));
router.post('/entreprise/projets/:id/lots', validateBody(projectLotSchema), once, asyncRoute(postProjectLot));
router.put('/entreprise/projets/:id/lots/:sub', validateBody(projectLotUpdateSchema), asyncRoute(putProjectLot));
router.delete('/entreprise/projets/:id/lots/:sub', asyncRoute(deleteProjectLot));
router.get('/entreprise/projets/:id/taches', asyncRoute(getProjectTasks));
router.post('/entreprise/projets/:id/taches', validateBody(projectTaskSchema), once, asyncRoute(postProjectTask));
router.put('/entreprise/projets/:id/taches/ordre', validateBody(projectTaskOrderSchema), asyncRoute(putProjectTaskOrder));
router.put('/entreprise/projets/:id/taches/:sub', validateBody(projectTaskUpdateSchema), asyncRoute(putProjectTask));
router.post('/entreprise/projets/:id/taches/:sub/etat', validateBody(projectTaskMoveSchema), once, asyncRoute(postProjectTaskMove));
router.get('/entreprise/projets/:id/pieces', asyncRoute(getProjectPieces));
router.post('/entreprise/projets/:id/pieces', validateBody(projectPieceSchema), once, asyncRoute(postProjectPiece));
router.post('/entreprise/projets/:id/pieces/:sub/etat', validateBody(projectPieceMoveSchema), once, asyncRoute(postProjectPieceMove));
router.post('/entreprise/projets/:id/pieces/:sub/fichier', validateBody(actionBodySchema), receiveFile, asyncRoute(postProjectPieceFile));
router.get('/entreprise/projets/:id/pieces/:sub/fichier', asyncRoute(getProjectPieceFile));
router.get('/entreprise/projets/:id/obligations', asyncRoute(getProjectObligations));
router.get('/entreprise/projets/:id/obligations/propositions', asyncRoute(getProjectObligationProposals));
router.post('/entreprise/projets/:id/dossier/apercu', validateBody(projectCompositionPreviewSchema), asyncRoute(postProjectCompositionPreview));
router.post('/entreprise/projets/:id/obligations', validateBody(projectObligationSchema), once, asyncRoute(postProjectObligation));
router.post('/entreprise/projets/:id/obligations/:sub/etat', validateBody(projectObligationMoveSchema), once, asyncRoute(postProjectObligationMove));
router.post('/entreprise/projets/:id/obligations/:sub/officiel', validateBody(projectObligationOfficialSchema), once, asyncRoute(postProjectObligationOfficial));
router.get('/entreprise/projets/:id/dossier/swot-versions', asyncRoute(getProjectSwotVersions));
router.get('/entreprise/projets/:id/objectifs', asyncRoute(getProjectObjectives));
router.get('/entreprise/projets/:id/objectifs/versions', asyncRoute(getProjectSmartVersions));
router.get('/entreprise/projets/:id/planning', asyncRoute(getProjectPlanning));
router.get('/entreprise/projets/:id/gp01', asyncRoute(getProjectGp01));
router.put('/entreprise/projets/:id/gp01/missions', validateBody(projectGp01MissionsSchema), asyncRoute(putProjectGp01Missions));
router.get('/entreprise/projets/:id/echanges', asyncRoute(getProjectTrade));
router.put('/entreprise/projets/:id/echanges/dossier', validateBody(projectTradeFileSchema), asyncRoute(putProjectTradeFile));
router.put('/entreprise/projets/:id/echanges/operations/:operationId', validateBody(actionBodySchema), asyncRoute(linkProjectOperation));
router.delete('/entreprise/projets/:id/echanges/operations/:operationId', asyncRoute(unlinkProjectOperation));
router.get('/entreprise/projets/:id/modele', asyncRoute(getProjectModelSheet));
router.put('/entreprise/projets/:id/modele', validateBody(projectModelFileSchema), asyncRoute(putProjectModelSheet));
router.get('/entreprise/projets/:id/hypotheses', asyncRoute(getProjectHypotheses));
router.get('/entreprise/projets/:id/canvas-sources', asyncRoute(getProjectCanvasSources));
router.post('/entreprise/projets/:id/canvas-reprise', validateBody(projectCanvasReuseSchema), once, asyncRoute(postProjectCanvasReuse));
router.get('/entreprise/projets/:id/budget-suivi', asyncRoute(getProjectBudget));
router.put('/entreprise/projets/:id/budget-suivi', validateBody(projectBudgetPlanSchema), asyncRoute(putProjectBudget));
router.get('/entreprise/projets/:id/mesures', asyncRoute(getProjectMeasures));
router.post('/entreprise/projets/:id/mesures/releve', validateBody(actionBodySchema), once, asyncRoute(postProjectMeasuresSnapshot));
router.get('/entreprise/projets/:id/alertes', asyncRoute(getProjectAlerts));
router.get('/entreprise/projets/:id/tresorerie', asyncRoute(getProjectCash));
router.get('/entreprise/projets/:id/indicateurs', asyncRoute(getProjectIndicators));
router.get('/entreprise/projets/:id/suite', asyncRoute(getProjectFollowOn));
router.get('/entreprise/projets/:id/achats', asyncRoute(getProjectPurchases));
router.post('/entreprise/projets/:id/suite', validateBody(projectFollowOnSchema), once, asyncRoute(postProjectFollowOn));
router.get('/entreprise/projets/:id/kpi', validateQuery(startupIndicatorsQuerySchema), asyncRoute(getProjectKpis));
router.get('/entreprise/projets/:id/hse', asyncRoute(getProjectHse));
router.post('/entreprise/projets/:id/hse', validateBody(projectHseItemSchema), once, asyncRoute(postProjectHse));
router.put('/entreprise/projets/:id/hse/:item/cloture', validateBody(projectHseCloseSchema), asyncRoute(putProjectHseClose));
router.get('/entreprise/projets/:id/mandats-cabinet', asyncRoute(getProjectMandates));
router.post('/entreprise/projets/:id/mandats-cabinet', validateBody(projectMandateSchema), once, asyncRoute(postProjectMandate));
router.delete('/entreprise/projets/:id/mandats-cabinet/:mandate', asyncRoute(deleteProjectMandate));
router.get('/entreprise/label', asyncRoute(getLabel));
router.post('/entreprise/label/demandes', validateBody(labelRequestSchema), once, asyncRoute(postLabelRequest));
router.put('/entreprise/label/demandes/:id', validateBody(labelDecisionSchema), asyncRoute(putLabelRequest));
router.get('/entreprise/projets/:id/gantt', asyncRoute(getProjectGantt));
router.get('/entreprise/projets/:id/modules', asyncRoute(getProjectModules));
router.get('/entreprise/projets/:id/changements', asyncRoute(getProjectChanges));
router.post('/entreprise/projets/:id/changements', validateBody(projectChangeSchema), once, asyncRoute(postProjectChange));
router.post('/entreprise/projets/:id/changements/:changeId/decider', validateBody(projectChangeDecisionSchema), once, asyncRoute(postProjectChangeDecision));
router.put('/entreprise/projets/:id/delegation', validateBody(projectDelegationSchema), asyncRoute(putProjectDelegation));
router.get('/entreprise/projets/:id/analytique', asyncRoute(getProjectAllocations));
router.post('/entreprise/projets/:id/analytique/import', validateBody(projectAllocationImportSchema), once, asyncRoute(postProjectAllocationImport));
router.post('/entreprise/projets/:id/analytique/:allocationId/corriger', validateBody(projectAllocationReverseSchema), once, asyncRoute(postProjectAllocationReverse));
router.get('/entreprise/projets/:id/revues', asyncRoute(getProjectReviews));
router.post('/entreprise/projets/:id/revues', validateBody(projectReviewSchema), once, asyncRoute(postProjectReview));
router.put('/entreprise/projets/:id/revues/:sub/actions/:index', validateBody(projectReviewActionSchema), asyncRoute(putProjectReviewAction));
router.put('/entreprise/projets/:id/alertes', validateBody(projectAlertConfigSchema), asyncRoute(putProjectAlerts));
router.get('/entreprise/projets/:id/capacite', asyncRoute(getProjectCapacity));
router.put('/entreprise/projets/:id/capacite', validateBody(projectCapacitySchema), asyncRoute(putProjectCapacity));
router.get('/entreprise/portefeuille/swot', asyncRoute(getPortfolioSwot));
router.post('/entreprise/portefeuille', validateBody(portfolioSchema), asyncRoute(postPortfolio));
router.post('/entreprise/projets/:id/migration-modele', validateBody(projectModelMigrationSchema), once, asyncRoute(postProjectModelMigration));
router.get('/entreprise/extension-employeur', asyncRoute(getEmployerExtension));
router.get('/entreprise/projets/:id/export', asyncRoute(getProjectExport));
router.get('/entreprise/projets/:id/rapport', asyncRoute(getProjectReport));
router.get('/entreprise/indicateurs-pilotage', validateQuery(startupIndicatorsQuerySchema), asyncRoute(getStartupIndicators));
router.put('/entreprise/stade', validateBody(startupStageSchema), asyncRoute(putStartupStage));
router.put('/entreprise/tiers/:id/prospect', validateBody(contactProspectSchema), asyncRoute(putContactProspect));
// R42 (2026-12-09), ECR-0178: the reference budget, approved by a manager.
router.post('/entreprise/projets/:id/budget/approuver', validateBody(actionBodySchema), once, asyncRoute(postProjectBudgetApproval));
router.post('/entreprise/projets/:id/jalons', validateBody(createMilestoneSchema), once, asyncRoute(postMilestone));
router.post('/entreprise/projets/:id/jalons/:sub/:step(declarer|accepter|refuser)', validateBody(stepBodySchema), once, asyncRoute(postMilestoneStep));
router.post('/entreprise/projets/:id/depenses', validateBody(createExpenseSchema), once, asyncRoute(postExpense));
// test.txt D2 (2026-12-20): the financing plan of a project.
router.post('/entreprise/projets/:id/financements', validateBody(projectFundingSchema), once, asyncRoute(postProjectFunding));
router.put('/entreprise/projets/:id/financements/:sub', validateBody(updateProjectFundingSchema), asyncRoute(putProjectFunding));
router.delete('/entreprise/projets/:id/financements/:sub', asyncRoute(deleteProjectFunding));
router.get('/entreprise/projets/:id/financements/:sub/suivi', asyncRoute(getFundingFollowup));
router.get('/entreprise/projets/:id/mission', asyncRoute(getMission));
router.post('/entreprise/projets/:id/mission/factures', validateBody(missionInvoiceSchema), once, asyncRoute(postMissionInvoice));
router.delete('/entreprise/projets/:id/mission/factures/:sub', asyncRoute(deleteMissionInvoice));
router.post('/entreprise/projets/:id/financements/:sub/suivi', validateBody(fundingFollowupSchema), once, asyncRoute(postFundingFollowup));
router.put('/entreprise/projets/:id/financements/:sub/suivi/:item', validateBody(fundingFollowupUpdateSchema), asyncRoute(putFundingFollowup));
router.post('/entreprise/projets/:id/financements/:sub/instantanes', validateBody(actionBodySchema), once, asyncRoute(postFundingSnapshot));
router.post('/entreprise/projets/:id/depenses/:sub/:step(justifier|valider|refuser|payer|facturer)', validateBody(stepBodySchema), once, asyncRoute(postExpenseStep));
router.post('/entreprise/projets/:id/partages', validateBody(projectShareSchema), once, asyncRoute(postProjectShare));
router.get('/entreprise/projets/:id/invites', asyncRoute(getProjectGuests));
router.post('/entreprise/projets/:id/invites', validateBody(projectGuestSchema), once, asyncRoute(postProjectGuest));
router.delete('/entreprise/projets/:id/invites/:sub', asyncRoute(deleteProjectGuest));
router.delete('/entreprise/projets/:id/partages/:sub', asyncRoute(deleteProjectShare));
router.get('/entreprise/patrimoine', asyncRoute(getPatrimony));
router.post('/entreprise/patrimoine', validateBody(createHoldingSchema), once, asyncRoute(postHolding));
router.post('/entreprise/patrimoine/:id/valeurs', validateBody(holdingValueSchema), once, asyncRoute(postHoldingValue));

// P13-05, lot F: simulators and comparators, universal search, copilot.
router.get('/entreprise/simulateurs', asyncRoute(getSimulators));
router.post('/entreprise/simulateurs/:code', validateBody(simulationSchema), asyncRoute(postSimulation));
// test.txt D3 (CMP-062): own funds, loan or grant, side by side — stores nothing.
router.post('/entreprise/comparateurs/financement', validateBody(fundingChoiceSchema), asyncRoute(postFundingChoice));
// test.txt D4 (CMP-089 / RGL-0153): transfer channels side by side — FINCLUDIA moves no funds and stores nothing.
router.post('/entreprise/comparateurs/transferts', validateBody(transferChoiceSchema), asyncRoute(postTransferChoice));
// test.txt D5 (CMP-088): ways of carrying out a project in Algeria, side by side — no advice, nothing stored.
router.post('/entreprise/comparateurs/modes-realisation', validateBody(projectModesSchema), asyncRoute(postProjectModes));
router.get('/entreprise/formules', asyncRoute(getFormulaCatalogue));
router.post('/entreprise/formules/:code(\\d{2,4})', validateBody(formulaSchema), asyncRoute(postFormula));
router.post('/entreprise/comparateurs/offres', validateBody(offersCompareSchema), asyncRoute(postOffersCompare));
router.post('/entreprise/comparateurs/methodes-stock', validateBody(stockMethodsSchema), asyncRoute(postStockMethods));
router.post('/entreprise/comparateurs/stocks-centralises', validateBody(stockLayoutSchema), asyncRoute(postStockLayouts));
router.post('/entreprise/comparateurs/conventionnel-islamique', validateBody(islamicCompareSchema), asyncRoute(postIslamicCompare));
router.post('/entreprise/comparateurs/orientation', validateBody(needOrientationSchema), asyncRoute(postNeedOrientation));
router.post('/entreprise/comparateurs/dispositifs', validateBody(publicSchemesSchema), asyncRoute(postPublicSchemes));
router.get('/entreprise/recherche', validateQuery(searchQuerySchema), asyncRoute(getSearch));
router.post('/entreprise/copilote', validateBody(copilotSchema), asyncRoute(postCopilot));

// P13-05, lot G: partners, human resources (no payroll), crowdfunding preparation.
router.get('/entreprise/partenaires', validateQuery(offerQuerySchema), asyncRoute(getPartnerOffers));
router.get('/entreprise/partenaires/demandes', asyncRoute(getPartnerRequests));
router.post('/entreprise/partenaires/demandes', validateBody(partnerRequestSchema), once, asyncRoute(postPartnerRequest));
router.delete('/entreprise/partenaires/demandes/:id', asyncRoute(deletePartnerRequest));
router.get('/entreprise/personnel', validateQuery(hrQuerySchema), asyncRoute(getEmployees));
router.post('/entreprise/personnel', validateBody(employeeSchema), once, asyncRoute(postEmployee));
router.put('/entreprise/personnel/:id', validateBody(updateEmployeeSchema), asyncRoute(putEmployee));
router.post('/entreprise/personnel/:id/absences', validateBody(absenceSchema), once, asyncRoute(postAbsence));
router.post('/entreprise/personnel/:id/absences/:sub/:step(approuver|refuser|annuler)', validateBody(actionBodySchema), asyncRoute(postAbsenceStep));
router.get('/entreprise/campagnes', asyncRoute(getCampaigns));
router.post('/entreprise/campagnes', validateBody(campaignSchema), once, asyncRoute(postCampaign));
router.put('/entreprise/campagnes/:id', validateBody(updateCampaignSchema), asyncRoute(putCampaign));
router.put('/entreprise/campagnes/:id/parcours/:step', validateBody(campaignJourneyStepSchema), asyncRoute(putCampaignJourneyStep));
router.post('/entreprise/campagnes/:id/engagements', validateBody(commitmentSchema), once, asyncRoute(postCommitment));
router.post('/entreprise/campagnes/:id/engagements/:sub/:step(confirmer|annuler)', validateBody(actionBodySchema), asyncRoute(postCommitmentStep));
// Lot I: the crowdfunding regulatory report (ECR-0307) and the platform that reads it.
router.get('/entreprise/plateformes', asyncRoute(getPlatforms));
router.get('/entreprise/cours-officiel', asyncRoute(getOfficialRate));
router.put('/entreprise/campagnes/:id/plateforme', validateBody(platformLinkSchema), asyncRoute(putCampaignPlatform));
router.get('/entreprise/campagnes/:id/rapports', asyncRoute(getCampaignReports));
router.post('/entreprise/campagnes/:id/rapports', validateBody(campaignReportSchema), asyncRoute(postCampaignReport));
router.post('/entreprise/campagnes/:id/rapports/:sub/valider', validateBody(actionBodySchema), asyncRoute(postCampaignReportValidation));
router.get('/entreprise/campagnes/:id/rapports/:sub/export', asyncRoute(getCampaignReportCsv));
// Lot I: the messages of a request to a partner, on the organisation's side (ECR-0288).
router.get('/entreprise/partenaires/demandes/:id/messages', asyncRoute(getRequestMessages));
router.post('/entreprise/partenaires/demandes/:id/messages', validateBody(partnerAnswerSchema), asyncRoute(postRequestMessage));
// Lot I: the partners' own space (ECR-0287 to 0294) and the learner's invitations.
// Lot F bis: the financial passport (FAC-010) and the receivables to finance (FAC-011).
router.get('/entreprise/passeports', asyncRoute(getPassports));
router.post('/entreprise/passeports', validateBody(passportSchema), once, asyncRoute(postPassport));
router.post('/entreprise/passeports/:id/:step(publier)', validateBody(consentSchema), once, asyncRoute(postPassportStep));
router.post('/entreprise/passeports/:id/:step(revoquer)', validateBody(actionBodySchema), once, asyncRoute(postPassportStep));
router.delete('/entreprise/passeports/:id', asyncRoute(deletePassport));
router.post('/entreprise/documents/:id/litige', validateBody(disputeSchema), asyncRoute(postDispute));
router.get('/entreprise/financement-factures', validateQuery(financingQuerySchema), asyncRoute(getFinancingCandidates));
router.get('/entreprise/lots-factures', asyncRoute(getBatches));
router.post('/entreprise/lots-factures', validateBody(batchSchema), once, asyncRoute(postBatch));
router.post('/entreprise/lots-factures/:id/:step(cloturer|annuler)', validateBody(actionBodySchema), once, asyncRoute(postBatchStep));
router.get('/entreprise/lots-factures/:id/export', asyncRoute(getBatchCsv));
router.post('/entreprise/partages-financeur', validateBody(shareSchema), once, asyncRoute(postShare));
router.delete('/entreprise/partages-financeur/:id', asyncRoute(deleteShare));
// Lot I bis: an institution's own courses and sessions (ECR-0294).
// R26: l'atelier de validation du start-uppeur (hypothèses, tests, jalons).
router.get('/entreprise/validation', asyncRoute(getValidation));
router.post('/entreprise/validation/hypotheses', validateBody(hypothesisSchema), asyncRoute(postHypothesis));
router.put('/entreprise/validation/hypotheses/:id', validateBody(hypothesisUpdateSchema), asyncRoute(putHypothesis));
router.delete('/entreprise/validation/hypotheses/:id', asyncRoute(removeHypothesis));
router.post('/entreprise/validation/jalons', validateBody(milestoneSchema), asyncRoute(postStartupMilestone));
router.put('/entreprise/validation/jalons/:id', validateBody(milestoneUpdateSchema), asyncRoute(putStartupMilestone));
router.delete('/entreprise/validation/jalons/:id', asyncRoute(removeStartupMilestone));
// R56-11 (ECR-0054, 0056, 0065, 0071): segments, interviews and experiments, acquisition and retention, decisions.
router.get('/entreprise/startup-lab', asyncRoute(getStartupLab));
router.post('/entreprise/startup-lab/segments', validateBody(segmentSchema), asyncRoute(postSegment));
router.put('/entreprise/startup-lab/segments/:id', validateBody(segmentUpdateSchema), asyncRoute(putSegment));
router.delete('/entreprise/startup-lab/segments/:id', asyncRoute(removeSegment));
router.post('/entreprise/startup-lab/experiments', validateBody(experimentSchema), asyncRoute(postExperiment));
router.put('/entreprise/startup-lab/experiments/:id', validateBody(experimentUpdateSchema), asyncRoute(putExperiment));
router.delete('/entreprise/startup-lab/experiments/:id', asyncRoute(removeExperiment));
router.put('/entreprise/startup-lab/acquisition', validateBody(acquisitionSchema), asyncRoute(putAcquisition));
router.delete('/entreprise/startup-lab/acquisition/:id', asyncRoute(removeAcquisition));
router.post('/entreprise/startup-lab/decisions', validateBody(decisionSchema), asyncRoute(postDecision));
router.put('/entreprise/startup-lab/decisions/:id', validateBody(decisionUpdateSchema), asyncRoute(putDecision));
router.delete('/entreprise/startup-lab/decisions/:id', asyncRoute(removeDecision));
// Lot S (2026-12-07): proposition de valeur (ECR-0057), modèle économique et prix (ECR-0058, ECR-0209),
// registre des associés (ECR-0069).
router.get('/entreprise/proposition-valeur', asyncRoute(getProposition));
router.post('/entreprise/proposition-valeur', validateBody(valuePropositionSchema), once, asyncRoute(postProposition));
router.get('/entreprise/modele-economique', asyncRoute(getModels));
router.post('/entreprise/modele-economique', validateBody(scenarioSchema), once, asyncRoute(postModel));
router.put('/entreprise/modele-economique/:id', validateBody(scenarioUpdateSchema), asyncRoute(putModel));
router.post('/entreprise/modele-economique/:id/valider', validateBody(actionBodySchema), asyncRoute(postModelValidation));
router.delete('/entreprise/modele-economique/:id', asyncRoute(removeModel));
router.post('/entreprise/modele-economique/:id/tester-prix', validateBody(testPriceSchema), asyncRoute(postTestPrice));
router.get('/entreprise/modele-economique/:id/export', asyncRoute(getModelCsv));
router.get('/entreprise/associes', asyncRoute(getCapTable));
router.get('/entreprise/associes/export', asyncRoute(getCapTableCsv));
router.put('/entreprise/associes/capital', validateBody(capitalSchema), asyncRoute(putCapital));
router.post('/entreprise/associes', validateBody(shareholderSchema), once, asyncRoute(postShareholder));
router.post('/entreprise/associes/emissions', validateBody(shareIssueSchema), once, asyncRoute(postShareIssue));
router.post('/entreprise/associes/emissions/:id/annuler', validateBody(cancelIssueSchema), asyncRoute(postCancelIssue));
router.post('/entreprise/associes/simuler', validateBody(simulateIssueSchema), asyncRoute(postSimulateIssue));
// ECR-0253 (2026-12-07): facturation récurrente et abonnements.
router.get('/entreprise/facturation-recurrente', asyncRoute(getRecurring));
router.post('/entreprise/facturation-recurrente', validateBody(recurringSchema), once, asyncRoute(postRecurring));
router.put('/entreprise/facturation-recurrente/:id', validateBody(recurringUpdateSchema), asyncRoute(putRecurring));
router.post('/entreprise/facturation-recurrente/generer', validateBody(generateSchema), once, asyncRoute(postGenerate));
// ECR-0073 (2026-12-07): tenir la caisse.
router.get('/entreprise/caisse', asyncRoute(getCash));
router.post('/entreprise/caisse/jours', validateBody(openCashSchema), once, asyncRoute(postCashDay));
router.get('/entreprise/caisse/jours/:id', asyncRoute(getCashDay));
router.post('/entreprise/caisse/jours/:id/operations', validateBody(cashEntrySchema), once, asyncRoute(postCashEntry));
router.post('/entreprise/caisse/jours/:id/cloturer', validateBody(closeCashSchema), asyncRoute(postCashClose));
// ECR-0182 (2026-12-07): risks, incidents and arbitrations of the projects, every public.
// ECR-0103 (2026-12-09): the financial debts and their coverage.
router.get('/entreprise/dettes', asyncRoute(getDebts));
router.post('/entreprise/dettes', validateBody(createLoanSchema), once, asyncRoute(postLoan));
router.put('/entreprise/dettes/:id', validateBody(updateLoanSchema), asyncRoute(putLoan));
router.post('/entreprise/dettes/:id/remboursements', validateBody(loanPaymentSchema), once, asyncRoute(postLoanPayment));
router.delete('/entreprise/dettes/:id/remboursements/:paymentId', asyncRoute(removeLoanPaymentRoute));
router.get('/entreprise/cartographie-risques', asyncRoute(getRiskMap));
router.put('/entreprise/cartographie-risques/seuil', validateBody(riskThresholdSchema), asyncRoute(putRiskThreshold));
router.post('/entreprise/cartographie-risques', validateBody(createRiskMapSchema), once, asyncRoute(postRiskMap));
router.put('/entreprise/cartographie-risques/:id', validateBody(updateRiskMapSchema), asyncRoute(putRiskMap));
router.delete('/entreprise/cartographie-risques/:id', asyncRoute(deleteRiskMap));
// test.txt E4 (2026-12-22): the performance ratios and the limits the organisation sets for them.
router.get('/entreprise/ratios', asyncRoute(getRatios));
// ECR-0005 (2026-12-23): the centre where the data to correct is gathered.
router.get('/entreprise/corrections', asyncRoute(getDataCorrections));
router.put('/entreprise/ratios/:ratio/limites', validateBody(ratioLimitSchema), asyncRoute(putRatioLimit));
// test.txt E5 (2026-12-22): the diagnosis of the financial need (nothing stored).
router.get('/entreprise/besoin-financement', asyncRoute(getFinancingNeed));
// test.txt E6 (2026-12-22): the plan of actions.
router.get('/entreprise/plan-actions', asyncRoute(getActionPlan));
router.post('/entreprise/plan-actions', validateBody(createActionSchema), once, asyncRoute(postAction));
router.put('/entreprise/plan-actions/:id', validateBody(updateActionSchema), asyncRoute(putAction));
router.get('/entreprise/risques-projets', asyncRoute(getProjectRisks));
router.post('/entreprise/risques-projets', validateBody(createProjectRiskSchema), once, asyncRoute(postProjectRisk));
router.put('/entreprise/risques-projets/:id', validateBody(updateProjectRiskSchema), asyncRoute(putProjectRisk));
router.post('/entreprise/risques-projets/:id/actions', validateBody(projectRiskActionSchema), once, asyncRoute(postProjectRiskAction));
router.post('/entreprise/risques-projets/:id/actions/:sub/faite', validateBody(actionBodySchema), once, asyncRoute(postProjectRiskActionDone));
router.post('/entreprise/risques-projets/:id/escalader', validateBody(projectRiskNoteSchema), once, asyncRoute(postProjectRiskEscalation));
router.post('/entreprise/risques-projets/:id/arbitrer', validateBody(projectRiskDecisionSchema), once, asyncRoute(postProjectRiskDecision));
router.post('/entreprise/risques-projets/:id/cloturer', validateBody(projectRiskNoteSchema), once, asyncRoute(postProjectRiskClose));
// ECR-0051 (2026-12-07): passage à une structure supérieure (Auto-entrepreneurs, Micro-importation).
router.get('/entreprise/transition', asyncRoute(getTransition));
router.put('/entreprise/transition', validateBody(transitionProfileSchema), asyncRoute(putTransition));
router.post('/entreprise/transition/demarches', validateBody(transitionTargetSchema), asyncRoute(postTransitionSteps));
router.post('/entreprise/transition/elements', validateBody(transitionItemSchema), once, asyncRoute(postTransitionItem));
router.put('/entreprise/transition/elements/:id', validateBody(transitionItemUpdateSchema), asyncRoute(putTransitionItem));
router.post('/entreprise/transition/simulation', validateBody(transitionSimulationSchema), asyncRoute(postTransitionSimulation));
router.post('/entreprise/transition/evolution', validateBody(statusEvolutionSchema), once, asyncRoute(postStatusEvolution));
// ECR-0086 / ECR-0121 / ECR-0257 (2026-12-07): replenishment plan, supplier offers, item sheet.
// Startups — capital et investisseurs (2026-12-07): ECR-0068 / ECR-0218, ECR-0220, ECR-0070.
router.get('/entreprise/levees', asyncRoute(getRounds));
router.post('/entreprise/levees/simulation', validateBody(roundSimulationSchema), asyncRoute(postRoundSimulation));
router.post('/entreprise/levees', validateBody(roundSchema), once, asyncRoute(postRound));
router.put('/entreprise/levees/:id', validateBody(roundUpdateSchema), asyncRoute(putRound));
router.delete('/entreprise/levees/:id', asyncRoute(removeRound));
router.get('/entreprise/levees/:id/export', asyncRoute(getRoundCsv));
router.get('/entreprise/salle-documentaire', asyncRoute(getDataRoom));
router.post('/entreprise/salle-documentaire', validateBody(dataRoomDocSchema), once, asyncRoute(postDataRoomDoc));
router.patch('/entreprise/salle-documentaire/:id', validateBody(dataRoomUpdateSchema), asyncRoute(patchDataRoomDoc));
router.post('/entreprise/salle-documentaire/:id/controler', validateBody(actionBodySchema), asyncRoute(postDataRoomCheck));
router.delete('/entreprise/salle-documentaire/:id', asyncRoute(removeDataRoomDoc));
router.post('/entreprise/salle-documentaire/:id/fichier', validateBody(actionBodySchema), receiveFile, asyncRoute(postDataRoomFile));
router.get('/entreprise/salle-documentaire/:id/fichier', asyncRoute(getDataRoomFile));
router.get('/entreprise/dossiers-investisseurs', asyncRoute(getPacks));
router.post('/entreprise/dossiers-investisseurs/apercu', validateBody(packPreviewSchema), asyncRoute(postPackPreview));
router.post('/entreprise/dossiers-investisseurs', validateBody(packSchema), once, asyncRoute(postPack));
router.post('/entreprise/dossiers-investisseurs/:id/revoquer', validateBody(actionBodySchema), asyncRoute(postPackRevoke));
// ECR-0149 / ECR-0150 / ECR-0151 (2026-12-07): management reports.
router.get('/entreprise/rapports', asyncRoute(getReportsHome));
router.post('/entreprise/rapports/apercu', validateBody(reportRunSchema), asyncRoute(postReportPreview));
router.post('/entreprise/rapports/controle', validateBody(controlSchema), asyncRoute(postReportControl));
router.post('/entreprise/rapports/modeles', validateBody(templateSchema), once, asyncRoute(postTemplate));
router.put('/entreprise/rapports/modeles/:id', validateBody(templateSchema), asyncRoute(putTemplate));
router.delete('/entreprise/rapports/modeles/:id', asyncRoute(removeTemplate));
router.get('/entreprise/rapports/historique', asyncRoute(getReportHistory));
router.post('/entreprise/rapports/generes', validateBody(reportRunSchema), once, asyncRoute(postReport));
router.get('/entreprise/rapports/generes/:id', asyncRoute(getReport));
router.get('/entreprise/rapports/generes/:id/export', asyncRoute(getReportCsv));
router.get('/entreprise/rapports/generes/:id/export.xlsx', asyncRoute(getReportXlsx));
router.get('/entreprise/rapports/generes/:id/export.json', asyncRoute(getReportJson));
router.post('/entreprise/rapports/generes/:id/impression', validateBody(emptyBodySchema), asyncRoute(postReportPrinted));
// R56-13 (ECR-0016, 0189, 0322, 0349): the exports and archives centre.
router.get('/entreprise/exports-archives', asyncRoute(getExportCenter));
router.get('/entreprise/exports', asyncRoute(getExportJobs));
router.post('/entreprise/exports', validateBody(exportJobSchema), asyncRoute(postExportJob));
// ECR-0016 « Planifier » (24/12): declared before /:id so « planifications » is never read as an export id.
router.get('/entreprise/exports/planifications', asyncRoute(getExportSchedules));
router.post('/entreprise/exports/planifications', validateBody(exportScheduleSchema), asyncRoute(postExportSchedule));
router.delete('/entreprise/exports/planifications/:id', asyncRoute(deleteExportSchedule));
router.get('/entreprise/exports/:id', asyncRoute(getExportJob));
router.get('/entreprise/exports/:id/fichier', asyncRoute(getExportJobFile));
router.post('/entreprise/exports/:id/lien', validateBody(exportLinkSchema), asyncRoute(postExportJobLink));
router.get('/entreprise/etat-donnees', asyncRoute(getDataState));
router.get('/entreprise/rapports/generes/:id/audit', asyncRoute(getReportAudit));
router.post('/entreprise/rapports/generes/:id/partages', validateBody(reportShareSchema), once, asyncRoute(postReportShare));
router.post('/entreprise/rapports/generes/:id/partages/:shareId/annuler', validateBody(actionBodySchema), asyncRoute(postReportUnshare));
// ECR-0006 (2026-12-07): the document vault.
router.get('/entreprise/coffre', validateQuery(vaultQuerySchema), asyncRoute(getVault));
router.get('/entreprise/coffre/export', validateQuery(vaultQuerySchema), asyncRoute(getVaultCsv));
router.post('/entreprise/coffre', validateBody(vaultDocSchema), once, asyncRoute(postVaultDoc));
router.patch('/entreprise/coffre/:id', validateBody(vaultUpdateSchema), asyncRoute(patchVaultDoc));
router.get('/entreprise/coffre/conservation', asyncRoute(getVaultRetention));
router.put('/entreprise/coffre/conservation', validateBody(vaultRetentionSchema), asyncRoute(putVaultRetention));
router.post('/entreprise/coffre/:id/gel', validateBody(vaultHoldSchema), asyncRoute(postVaultHold));
router.delete('/entreprise/coffre/:id', asyncRoute(deleteVaultDoc));
router.post('/entreprise/coffre/:id/revoquer', validateBody(vaultRevokeSchema), asyncRoute(postVaultRevoke));
router.post('/entreprise/coffre/:id/fichier', validateBody(actionBodySchema), receiveFile, asyncRoute(postVaultFile));
router.get('/entreprise/cachet', asyncRoute(getStamps));
router.post('/entreprise/cachet', validateBody(actionBodySchema), receiveFile, asyncRoute(postStamp));
router.delete('/entreprise/cachet', asyncRoute(deleteStamp));
router.get('/entreprise/cachet/:id/image', asyncRoute(getStampImage));
router.get('/entreprise/coffre/:id/fichier', asyncRoute(getVaultFile));
// ECR-0004 / ECR-0313 / ECR-0330 / ECR-0347 (2026-12-07): imports of CSV / Excel files.
// ECR-0193 (2026-12-07): the data sources and the accesses given.
router.get('/entreprise/sources', asyncRoute(getSources));
router.put('/entreprise/sources/:key(import_tiers|import_articles|import_factures|import_ecritures|releve_banque)', validateBody(sourceStateSchema), asyncRoute(putSource));
router.get('/entreprise/imports', asyncRoute(getImports));
router.get('/entreprise/imports/modeles/:type', asyncRoute(getImportTemplate));
router.post('/entreprise/imports/lire', validateBody(actionBodySchema), validateQuery(importReadQuerySchema), receiveFile, asyncRoute(postImportRead));
router.post('/entreprise/imports/verifier', validateBody(importCheckSchema), asyncRoute(postImportCheck));
router.post('/entreprise/imports', validateBody(importApplySchema), once, asyncRoute(postImport));
// ECR-0084 / ECR-0122 (2026-12-07): the working capital.
router.get('/entreprise/bfr', validateQuery(workingCapitalQuerySchema), asyncRoute(getWorkingCapital));
router.post('/entreprise/bfr/releves', validateBody(wcSnapshotSchema), once, asyncRoute(postWcSnapshot));
router.get('/entreprise/reapprovisionnement', asyncRoute(getSupplyPlan));
router.post('/entreprise/reapprovisionnement/offres', validateBody(supplyOfferSchema), once, asyncRoute(postSupplyOffer));
router.delete('/entreprise/reapprovisionnement/offres/:id', asyncRoute(removeSupplyOffer));
router.post('/entreprise/reapprovisionnement/propositions', validateBody(proposeSchema), once, asyncRoute(postProposal));
router.put('/entreprise/stock/articles/:id/fiche', validateBody(itemSettingsSchema), asyncRoute(putItemSettings));
// R27: the creation path of a startup being created, then « ma startup est créée ».
router.get('/entreprise/creation', asyncRoute(getCreation));
router.put('/entreprise/creation/etapes/:key', validateBody(creationStepSchema), asyncRoute(putCreationStep));
router.post('/entreprise/creation/terminer', validateBody(actionBodySchema), once, asyncRoute(postCreationDone));
// R22-03: the start guide of the organisation's public (tab 09_PARCOURS).
router.get('/entreprise/parcours', asyncRoute(getBusinessJourney));
router.put('/entreprise/parcours/etapes/:key', validateBody(creationStepSchema), asyncRoute(putBusinessJourneyStep));
// R42-04: the auto-entrepreneur's formalities.
router.get('/entreprise/demarches', asyncRoute(getAeFormalities));
router.put('/entreprise/demarches', validateBody(aeFormalitiesSchema), asyncRoute(putAeFormalities));
router.put('/entreprise/demarches/etapes/:key', validateBody(aeStepSchema), asyncRoute(putAeStep));
// R44-07: the checklists of the « Référentiel Algérie 2026 ».
router.get('/entreprise/checklist', asyncRoute(getChecklist));
router.put('/entreprise/checklist/publics', validateBody(checklistPublicsSchema), asyncRoute(putChecklistPublics));
router.put('/entreprise/checklist/forme', validateBody(checklistFormSchema), asyncRoute(putChecklistForm));
router.put('/entreprise/checklist/actions/:action', validateBody(checklistActionSchema), asyncRoute(putChecklistAction));
// test.txt D1 (2026-12-20): ECR-0379 « Investir en Algérie ».
router.get('/entreprise/investir', asyncRoute(getInvest));
router.put('/entreprise/investir', validateBody(investEntriesSchema), asyncRoute(putInvest));
router.put('/entreprise/investir/pieces/:piece', validateBody(investPieceSchema), asyncRoute(putInvestPiece));
router.post('/entreprise/investir/checklist', validateBody(actionBodySchema), asyncRoute(postInvestChecklist));
// test.txt « partiel » (2026-12-19): the organisation's tasks.
router.get('/entreprise/taches', asyncRoute(getOrgTasks));
router.post('/entreprise/taches', validateBody(orgTaskSchema), asyncRoute(postOrgTask));
router.put('/entreprise/taches/:task', validateBody(orgTaskUpdateSchema), asyncRoute(putOrgTask));
router.delete('/entreprise/taches/:task', asyncRoute(deleteOrgTaskOf));
// R25: an accounting firm validates the regulatory rules submitted (DRT-013).
router.get('/partenaire/espaces/:id/veille', asyncRoute(getFirmRules));
router.post('/partenaire/espaces/:id/veille/:sub/:decision(approuver|rejeter)', validateBody(regDecisionSchema), asyncRoute(postFirmDecision));
router.get('/partenaire/espaces/:id/formations', asyncRoute(getOwnFormations));
router.post('/partenaire/espaces/:id/formations', validateBody(ownFormationSchema), asyncRoute(postOwnFormation));
router.post('/partenaire/espaces/:id/formations/:sub/lecons', validateBody(ownLessonSchema), asyncRoute(postOwnLesson));
router.delete('/partenaire/espaces/:id/formations/:sub/lecons/:lesson', asyncRoute(deleteOwnLesson));
router.put('/partenaire/espaces/:id/formations/:sub/quiz', validateBody(ownQuizSchema), asyncRoute(putOwnQuiz));
router.put('/partenaire/espaces/:id/formations/:sub/publication', validateBody(ownPublishSchema), asyncRoute(putOwnPublish));
router.get('/partenaire/espaces/:id/sessions', asyncRoute(getSessions));
router.post('/partenaire/espaces/:id/sessions', validateBody(sessionSchema), asyncRoute(postSession));
router.put('/partenaire/espaces/:id/sessions/:sub', validateBody(sessionStatusSchema), asyncRoute(putSession));
router.get('/partenaire/espaces/:id/sessions/:sub/suivi.csv', asyncRoute(getSessionFollowUp));
router.put('/partenaire/espaces/:id/sessions/:sub/presence', validateBody(attendanceSchema), asyncRoute(putAttendance));
router.get('/partenaire/espaces/:id/projets', asyncRoute(getFirmProjects));
router.get('/partenaire/espaces/:id/projets/:sub', asyncRoute(getFirmProject));
router.put('/partenaire/espaces/:id/projets/:sub/collaborateurs', validateBody(firmProjectAssigneesSchema), asyncRoute(putFirmProjectAssignees));
router.get('/partenaire/espaces/:id/partages', asyncRoute(getSpaceShares));
router.get('/partenaire/espaces/:id/partages/:sub', asyncRoute(getSpaceShare));
router.get('/partenaire/espaces', asyncRoute(getMySpaces));
router.get('/partenaire/espaces/:id/dossiers', asyncRoute(getFinancerFiles));
router.get('/partenaire/espaces/:id/dossiers/:sub', asyncRoute(getFinancerFile));
router.put('/partenaire/espaces/:id/dossiers/:sub', validateBody(partnerFileStatusSchema), asyncRoute(putFinancerFile));
router.put('/partenaire/espaces/:id/dossiers/:sub/classement', validateBody(partnerRankSchema), asyncRoute(putFinancerRank));
router.post('/partenaire/espaces/:id/dossiers/:sub/annotations', validateBody(partnerAnnotationSchema), asyncRoute(postFinancerAnnotation));
router.post('/partenaire/espaces/:id/dossiers/:sub/messages', validateBody(partnerMessageSchema), asyncRoute(postFinancerMessage));
router.post('/partenaire/espaces/:id/dossiers/:sub/messages/:msg/clore', validateBody(actionBodySchema), asyncRoute(postFinancerMessageClose));
router.get('/partenaire/espaces/:id/dossiers/:sub/messages/:msg/fichier', asyncRoute(getFinancerMessageFile));
router.get('/partenaire/espaces/:id/dossiers/:sub/comparaison', validateQuery(financerCompareQuerySchema), asyncRoute(getFinancerCompare));
router.get('/partenaire/espaces/:id/dossiers/:sub/scenarios/export', asyncRoute(getFinancerScenariosCsv));
router.get('/partenaire/espaces/:id/institution', asyncRoute(getInstitution));
router.get('/partenaire/espaces/:id/institution/export', asyncRoute(getInstitutionCsv));
// ECR-0143 (2026-12-07): offers and places bought by the institution, their invoices.
router.get('/partenaire/espaces/:id/places', asyncRoute(getSeats));
router.post('/partenaire/espaces/:id/places/achats', validateBody(seatPurchaseSchema), once, asyncRoute(postSeatPurchase));
router.post('/partenaire/espaces/:id/places/achats/:sub/attributions', validateBody(seatAllocationSchema), asyncRoute(postSeatAllocation));
router.post('/partenaire/espaces/:id/programmes', validateBody(programSchema), asyncRoute(postProgram));
router.put('/partenaire/espaces/:id/programmes/:sub', validateBody(programUpdateSchema), asyncRoute(putProgram));
router.post('/partenaire/espaces/:id/programmes/:sub/cohortes', validateBody(cohortSchema), asyncRoute(postCohort));
router.post('/partenaire/espaces/:id/cohortes/:sub/formations', validateBody(cohortFormationSchema), asyncRoute(postCohortFormation));
router.delete('/partenaire/espaces/:id/cohortes/:sub/formations/:formation', asyncRoute(deleteCohortFormation));
router.post('/partenaire/espaces/:id/cohortes/:sub/invitations', validateBody(cohortInviteSchema), asyncRoute(postCohortInvites));
router.delete('/partenaire/espaces/:id/cohortes/:sub/membres/:member', asyncRoute(deleteCohortMember));
router.get('/partenaire/espaces/:id/cohortes/synthese', asyncRoute(getCohortsSynthesis));
router.get('/partenaire/espaces/:id/cohortes/:sub/employeurs', asyncRoute(getCohortEmployers));
router.post('/partenaire/espaces/:id/cohortes/:sub/employeurs', validateBody(cohortEmployerAccessSchema), asyncRoute(postCohortEmployer));
router.delete('/partenaire/espaces/:id/cohortes/:sub/employeurs/:access', asyncRoute(deleteCohortEmployer));
router.get('/entreprise/cohortes', asyncRoute(getEmployerCohorts));
router.get('/partenaire/espaces/:id/rapports', asyncRoute(getCipReports));
router.get('/partenaire/espaces/:id/rapports/:sub/export', asyncRoute(getCipReportCsv));
router.get('/mes-cohortes', asyncRoute(getMyCohorts));
// P13-01: InvestLab, the client's market data 2020–2026 (read only).
router.get('/investlab', asyncRoute(getInvestLab));
router.get('/investlab/backtest', asyncRoute(getInvestLabBacktest));
router.get('/investlab/actions/:ticker', asyncRoute(getInvestLabStock));
router.post('/mes-cohortes/:id/:step(accepter|refuser)', validateBody(actionBodySchema), asyncRoute(postMyCohortAnswer));
// Lot G, second part: payroll (ECR-0265 to 0271) and accounting (ECR-0108, 0243 to 0250, 0330).
router.get('/entreprise/paie', asyncRoute(getPayroll));
router.put('/entreprise/paie/salaries/:id', validateBody(payrollConditionsSchema), asyncRoute(putPayrollConditions));
// Lot H: the employee's access to their payslips, the annual statement of salaries.
router.put('/entreprise/paie/salaries/:id/acces', validateBody(payrollAccessSchema), asyncRoute(putPayrollAccess));
router.get('/entreprise/paie/declaration-annuelle', validateQuery(yearQuerySchema), asyncRoute(getAnnualStatement));
router.get('/mes-bulletins', asyncRoute(getMyPayslips));
// SRV-0039: the employee's rectification requests, and payroll's answers.
router.get('/mes-bulletins/rectifications', asyncRoute(getMyPayslipRectifications));
router.post('/mes-bulletins/:id/rectification', validateBody(payslipRectifySchema), asyncRoute(postMyPayslipRectify));
router.get('/entreprise/paie/rectifications', validateQuery(payslipRectifyQuerySchema), asyncRoute(getPayrollRectifications));
router.post('/entreprise/paie/rectifications/:id/:decision(traiter|refuser)', validateBody(payslipRectifyAnswerSchema), asyncRoute(postPayrollRectificationAnswer));
router.get('/entreprise/conservation-legale', asyncRoute(getLegalRetention));
// Lot H: timesheets, skills, training plan, recruitment (ECR-0274 to 0277).
router.get('/entreprise/rh', validateQuery(staffQuerySchema), asyncRoute(getStaff));
router.get('/entreprise/rh/recherche', validateQuery(hrSearchQuerySchema), asyncRoute(getHrSearch));
// complement 3, Paie et RH: the employer file and the HR dashboard.
router.get('/entreprise/rh/employeur', asyncRoute(getEmployerFileOf));
router.put('/entreprise/rh/employeur', validateBody(employerFileSchema), asyncRoute(putEmployerFile));
router.get('/entreprise/rh/tableau-de-bord', validateQuery(hrDashboardQuerySchema), asyncRoute(getHrDashboard));
router.post('/entreprise/rh/salaries/:id/temps', validateBody(timesheetSchema), asyncRoute(postTimesheet));
router.post('/entreprise/rh/salaries/:id/temps/:sub/:step(approuver|refuser)', validateBody(actionBodySchema), asyncRoute(postTimesheetStep));
router.post('/entreprise/rh/salaries/:id/competences', validateBody(skillSchema), asyncRoute(postSkill));
router.delete('/entreprise/rh/salaries/:id/competences/:sub', asyncRoute(deleteSkill));
// R61-3: what a position requires (skill, level, weight).
router.post('/entreprise/rh/exigences', validateBody(requirementSchema), asyncRoute(postRequirement));
router.delete('/entreprise/rh/exigences/:id', asyncRoute(deleteRequirement));
router.post('/entreprise/rh/formations', validateBody(trainingSchema), once, asyncRoute(postTraining));
router.put('/entreprise/rh/formations/:id', validateBody(trainingStatusSchema), asyncRoute(putTraining));
router.post('/entreprise/rh/postes', validateBody(vacancySchema), once, asyncRoute(postVacancy));
router.put('/entreprise/rh/postes/:id', validateBody(vacancyStatusSchema), asyncRoute(putVacancy));
router.post('/entreprise/rh/postes/:id/candidats', validateBody(candidateSchema), once, asyncRoute(postCandidate));
router.put('/entreprise/rh/postes/:id/candidats/:sub', validateBody(candidateStageSchema), asyncRoute(putCandidate));
router.delete('/entreprise/rh/postes/:id/candidats/:sub', asyncRoute(deleteCandidate));
router.post('/entreprise/paie/simulation', validateBody(payslipSchema), asyncRoute(postPayslipSimulation));
router.post('/entreprise/paie/lots', validateBody(payrollRunSchema), once, asyncRoute(postPayrollRun));
router.get('/entreprise/paie/lots/:id', asyncRoute(getPayrollRun));
// complement 3: checks the integrity seal printed on a bulletin.
router.post('/entreprise/paie/verifier', validateBody(payrollSealSchema), asyncRoute(postPayrollSealCheck));
router.delete('/entreprise/paie/lots/:id', asyncRoute(deletePayrollRun));
router.put('/entreprise/paie/lots/:id/bulletins/:sub', validateBody(payslipUpdateSchema), asyncRoute(putPayslip));
// SRV-0035: printing a bulletin goes through the export policy and the journal; the answer is the sheet's watermark.
router.post('/entreprise/paie/lots/:id/bulletins/:sub/impression', validateBody(actionBodySchema), asyncRoute(postPayslipPrint));
router.post('/entreprise/paie/lots/:id/bulletins/:sub/rectificatif', validateBody(payslipCorrectionSchema), once, asyncRoute(postPayslipCorrection));
router.post('/entreprise/paie/lots/:id/:step(recalculer|controler|valider|rouvrir|cloturer)', validateBody(payrollStepSchema), asyncRoute(postPayrollStep));
router.get('/entreprise/compta', validateQuery(ledgerQuerySchema), asyncRoute(getLedger));
router.get('/entreprise/compta/retraitements-ebe', validateQuery(yearQuerySchema), asyncRoute(getEbeAdjustments));
router.post('/entreprise/compta/retraitements-ebe', validateBody(ebeAdjustmentSchema), once, asyncRoute(postEbeAdjustment));
router.post('/entreprise/compta/retraitements-ebe/:sub/decision', validateBody(ebeDecisionSchema), asyncRoute(postEbeDecision));
router.get('/entreprise/compta/etats-officiels', validateQuery(yearQuerySchema), asyncRoute(getOfficialStatements));
// test.txt C1 / C2 (2026-12-16): the small entities' cash accounting — PE01 to PE04 and the closing inventory.
router.get('/entreprise/etats-petites-entites', validateQuery(yearQuerySchema), asyncRoute(getSmallEntityStatements));
router.put('/entreprise/etats-petites-entites', validateBody(smallEntityClosingSchema), asyncRoute(putSmallEntityClosing));
router.get('/entreprise/compta/ecritures', validateQuery(ledgerQuerySchema), asyncRoute(getLedgerEntries));
router.get('/entreprise/compta/export', validateQuery(ledgerQuerySchema), asyncRoute(getLedgerExport));
router.get('/entreprise/compta/grand-livre', validateQuery(ledgerQuerySchema), asyncRoute(getLedgerAccount));
router.post('/entreprise/compta/ecritures', validateBody(ledgerEntrySchema), once, asyncRoute(postLedgerEntry));
router.put('/entreprise/compta/ecritures/:id', validateBody(ledgerEntryUpdateSchema), asyncRoute(putLedgerEntry));
router.delete('/entreprise/compta/ecritures/:id', asyncRoute(deleteLedgerEntry));
router.post('/entreprise/compta/ecritures/:id/:step(valider|contrepasser)', validateBody(actionBodySchema), asyncRoute(postLedgerEntryStep));
router.post('/entreprise/compta/propositions', validateBody(actionBodySchema), asyncRoute(postLedgerProposals));
router.post('/entreprise/compta/import', validateBody(ledgerImportSchema), asyncRoute(postLedgerImport));
router.post('/entreprise/compta/comptes', validateBody(ledgerAccountSchema), asyncRoute(postLedgerAccount));
router.post('/entreprise/compta/correspondances', validateBody(ledgerChartSchema), asyncRoute(postLedgerChart));
router.put('/entreprise/compta/correspondances/:id', validateBody(ledgerMappingSchema), asyncRoute(putLedgerMapping));
router.post('/entreprise/compta/periodes/:period/:step(cloturer|rouvrir)', validateBody(ledgerPeriodSchema), asyncRoute(postLedgerPeriod));
router.post('/entreprise/compta/rapprochements', validateBody(ledgerBankCheckSchema), asyncRoute(postLedgerBankCheck));
// Lot H: fixed assets, fiscal year closing, bank statements and matching.
router.get('/entreprise/compta/immobilisations', validateQuery(yearQuerySchema), asyncRoute(getAssets));
router.post('/entreprise/compta/immobilisations', validateBody(assetSchema), once, asyncRoute(postAsset));
router.put('/entreprise/compta/immobilisations/:id', validateBody(assetDisposalSchema), asyncRoute(putAsset));
router.post('/entreprise/compta/dotations/:year', validateBody(actionBodySchema), asyncRoute(postDepreciation));
router.post('/entreprise/compta/exercices/:year/cloturer', validateBody(actionBodySchema), asyncRoute(postYearClose));
// R24: the tax calendar, the regime and the annual return (also for the firm, under mandate).
router.get('/entreprise/fiscalite', validateQuery(taxQuerySchema), asyncRoute(getTaxCalendar));
router.put('/entreprise/fiscalite/regime', validateBody(taxRegimeSchema), asyncRoute(putTaxRegime));
router.put('/entreprise/fiscalite/label', validateBody(startupLabelSchema), asyncRoute(putStartupLabel));
router.put('/entreprise/fiscalite/debut-activite', validateBody(activityStartSchema), asyncRoute(putActivityStart));
router.post('/entreprise/fiscalite/declarations', validateBody(taxFilingSchema), asyncRoute(postTaxFiling));
router.delete('/entreprise/fiscalite/declarations/:id', asyncRoute(deleteTaxFiling));
router.get('/entreprise/fiscalite/liasse', validateQuery(taxQuerySchema), asyncRoute(getAnnualReturn));
router.get('/entreprise/registre', validateQuery(registerQuerySchema), asyncRoute(getRegister));
router.post('/entreprise/registre/:year/:step(cloturer|rouvrir)', validateBody(aeClosingSchema), once, asyncRoute(postAeClosing));
// 2026-12-20: the owner's own money (opening cash, money in, money out) — it moves the cash, never the turnover.
router.get('/entreprise/mouvements-titulaire', validateQuery(ownerMoveQuerySchema), asyncRoute(getOwnerMoves));
router.post('/entreprise/mouvements-titulaire', validateBody(ownerMoveSchema), once, asyncRoute(postOwnerMove));
router.delete('/entreprise/mouvements-titulaire/:id', asyncRoute(deleteOwnerMoveRoute));
router.put('/entreprise/compte-pro', validateBody(proAccountSchema), asyncRoute(putProAccountRoute));
// 2026-12-19: simple electronic signatures of documents and payslips.
router.get('/entreprise/signatures', validateQuery(signatureQuerySchema), asyncRoute(getSignatures));
router.post('/entreprise/signatures', validateBody(signatureSchema), once, asyncRoute(postSignature));

// R25 (2026-12-01): la veille réglementaire — the published rules that concern
// the organisation, the reading receipt, the subscription to the bulletin.
router.get('/entreprise/veille', validateQuery(regWatchQuerySchema), asyncRoute(getWatch));
router.post('/entreprise/veille/:id/lu', validateBody(actionBodySchema), asyncRoute(postWatchRead));
router.get('/entreprise/veille/abonnement', asyncRoute(getWatchSubscription));
router.put('/entreprise/veille/abonnement', validateBody(regSubscriptionSchema), asyncRoute(putWatchSubscription));
router.get('/entreprise/compta/banque', validateQuery(bankQuerySchema), asyncRoute(getBank));
router.post('/entreprise/compta/banque/releve', validateBody(bankStatementSchema), asyncRoute(postBankStatement));
router.post('/entreprise/compta/banque/pointer', validateBody(bankQuerySchema), asyncRoute(postBankAutoMatch));
router.put('/entreprise/compta/banque/lignes/:id', validateBody(bankMatchSchema), asyncRoute(putBankLine));
router.get('/entreprise/compta/banque/encaissements', validateQuery(bankQuerySchema), asyncRoute(getBankPayments));
router.put('/entreprise/compta/banque/lignes/:id/encaissement', validateBody(bankPaymentMatchSchema), asyncRoute(putBankPayment));

router.get('/forum', validateQuery(forumQuerySchema), asyncRoute(getForumThreads));
router.post('/forum', validateBody(forumThreadSchema), once, asyncRoute(postForumThread));
router.get('/forum/:id', asyncRoute(getForumThread));
router.post('/forum/:id/reponses', validateBody(forumReplySchema), once, asyncRoute(postForumReply));
router.post('/forum/signalements', validateBody(forumReportSchema), asyncRoute(postForumReport));

router.get('/entreprise/tableau-de-bord', validateQuery(dashboardQuerySchema), asyncRoute(getDashboard));
router.get('/entreprise/rentabilite', validateQuery(profitabilityQuerySchema), asyncRoute(getProfitability));
router.put('/entreprise/rentabilite/prestations', validateBody(serviceProfileSchema), asyncRoute(putServiceProfile));
router.post('/entreprise/rentabilite/tarif-minimum', validateBody(minimumRatesSchema), asyncRoute(postMinimumRates));
router.get('/entreprise/rentabilite/prestations/:id/historique', asyncRoute(getServiceProfileHistory));
router.delete('/entreprise/rentabilite/prestations/:id', asyncRoute(removeServiceProfile));
router.get('/entreprise/rentabilite/achats', validateQuery(profitabilityQuerySchema), asyncRoute(getPurchaseLines));
router.put('/entreprise/rentabilite/achats/:id', validateBody(purchaseLineServiceSchema), asyncRoute(putPurchaseLine));
router.get('/entreprise/pratique', asyncRoute(getPracticeProfile));
router.get('/entreprise/cockpit', validateQuery(dashboardQuerySchema), asyncRoute(getCockpit));
router.post('/entreprise/cockpit/simulation-achat', validateBody(purchaseSimulationSchema), asyncRoute(postPurchaseSimulation));
// R30: each public's own dashboards.
router.get('/entreprise/tableaux', validateQuery(dashboardQuerySchema), asyncRoute(getPublicDashboards));
router.get('/entreprise/indicateurs-gestion', asyncRoute(getManagementIndicators));
// TST-00109 / TST-00118: the margin by product and by client.
router.get('/entreprise/marges', validateQuery(dashboardQuerySchema), asyncRoute(getMargins));
// test.txt I.8: the values entered for the indicators the platform does not compute.
router.get('/entreprise/tableaux/saisies', asyncRoute(getIndicatorEntries));
router.put('/entreprise/tableaux/saisies', validateBody(indicatorEntrySchema), asyncRoute(putIndicatorEntry));
// MES-0026, 0125, 0177 (R60-52): alerts on any indicator, with the person's own threshold.
router.get('/entreprise/tableaux/alertes', asyncRoute(getIndicatorAlerts));
router.post('/entreprise/tableaux/alertes', validateBody(createIndicatorAlertSchema), once, asyncRoute(postIndicatorAlert));
router.put('/entreprise/tableaux/alertes/:id', validateBody(updateIndicatorAlertSchema), asyncRoute(putIndicatorAlert));
router.delete('/entreprise/tableaux/alertes/:id', asyncRoute(removeIndicatorAlert));
router.post('/entreprise/tableaux/alertes/:id/evenements/:eventId/lu', validateBody(actionBodySchema), asyncRoute(postIndicatorAlertRead));

// R23 (2026-11-30): accounting firms. The organisation chooses a firm and gives
// it a mandate; the firm works only through mandates in force (ECR-0129 to 0133).
router.get('/entreprise/cabinets', asyncRoute(getOrgFirms));
router.post('/entreprise/cabinets/mandats', validateBody(firmMandateSchema), once, asyncRoute(postOrgFirmMandate));
router.delete('/entreprise/cabinets/mandats/:id', asyncRoute(deleteOrgFirmMandate));
router.post('/entreprise/cabinets/pieces/:id/reponse', validateBody(firmPieceAnswerSchema), asyncRoute(postOrgPieceAnswer));
// 2026-12-20 (complement 3, 02 and 03): the firm RECEIVES its clients' files — a file in answer to a request, a
// piece deposited unprompted, the engagement letter, one thread per mandate, the firm's invitations.
router.post('/entreprise/cabinets/pieces/:id/fichier', validateBody(actionBodySchema), receiveFile, asyncRoute(postOrgPieceFile));
router.get('/entreprise/cabinets/pieces/:id/fichier', asyncRoute(getOrgPieceFile));
router.post('/entreprise/cabinets/mandats/:id/pieces', validateBody(actionBodySchema), receiveFile, asyncRoute(postOrgDeposit));
router.post('/entreprise/cabinets/mandats/:id/lettre-de-mission', validateBody(actionBodySchema), receiveFile, asyncRoute(postOrgEngagementLetter));
router.get('/entreprise/cabinets/remises', asyncRoute(getOrgHandovers));
router.post('/entreprise/cloture/:year/preuves', receiveFile, asyncRoute(postOrgClosingProof));
router.get('/entreprise/cloture/:year/preuves/:proof', asyncRoute(getOrgClosingProof));
router.post('/partenaire/espaces/:id/cabinet/clients/:sub/cloture/:year/preuves', receiveFile, asyncRoute(postFirmClosingProof));
router.get('/partenaire/espaces/:id/cabinet/clients/:sub/cloture/:year/preuves/:proof', asyncRoute(getFirmClosingProof));

// test.txt F2 (2026-12-22): the statutory auditors' space. The organisation appoints (three financial years, date of the general meeting,
// revocable); the auditor reads and exports, never writes; its own file holds the programme, the points, the requests, the conclusions, the report.
router.get('/entreprise/commissaires', asyncRoute(audit.getOrgAuditors));
router.post('/entreprise/commissaires', validateBody(auditAppointSchema), once, asyncRoute(audit.postOrgAppoint));
router.post('/entreprise/commissaires/:id/retrait', validateBody(auditRevokeSchema), once, asyncRoute(audit.postOrgRevoke));
router.get('/entreprise/commissaires/:id/dossier', asyncRoute(audit.getOrgAuditItems));
router.post('/entreprise/commissaires/:id/dossier/:item/reponse', validateBody(auditAnswerBodySchema), receiveFile, asyncRoute(audit.postOrgAuditAnswer));
router.get('/entreprise/commissaires/:id/dossier/:item/fichier', asyncRoute(audit.getOrgAuditFile));
// test.txt F3 (2026-12-22): the carriers' and the insurers' light functions — a carrier invited on one operation, the policy of an
// operation, the catalogue of covers with its comparator and its requests for a quote.
router.get('/entreprise/operations/:id/litiges', asyncRoute(partners.getDisputes));
router.post('/entreprise/operations/:id/litiges', validateBody(disputeOpenSchema), asyncRoute(partners.postDispute));
router.put('/entreprise/operations/:id/litiges/:sub', validateBody(disputeUpdateSchema), asyncRoute(partners.putDispute));
router.get('/entreprise/operations/:id/banque', asyncRoute(partners.getBankItems));
router.post('/entreprise/operations/:id/banque', validateBody(bankItemSchema), asyncRoute(partners.postBankItem));
router.put('/entreprise/operations/:id/banque/:sub', validateBody(bankItemUpdateSchema), asyncRoute(partners.putBankItem));
// plan.txt lot L0 (2026-12-24): the international-trade file — qualification, axes, tasks, people, limits.
router.get('/entreprise/operations/:id/dossier', asyncRoute(tradeFile.getTradeFile));
router.post('/entreprise/operations/:id/dossier/qualification', validateBody(tradeQualifySchema), asyncRoute(tradeFile.postQualify));
router.post('/entreprise/operations/:id/dossier/axes', validateBody(tradeMoveSchema), asyncRoute(tradeFile.postMove));
router.put('/entreprise/operations/:id/dossier/taches/:code', validateBody(tradeTaskSchema), asyncRoute(tradeFile.putTask));
router.post('/entreprise/operations/:id/dossier/membres', validateBody(tradeMemberSchema), asyncRoute(tradeFile.postMember));
router.delete('/entreprise/operations/:id/dossier/membres/:sub', asyncRoute(tradeFile.deleteMember));
router.post('/entreprise/operations/:id/dossier/echeances', validateBody(tradeClockSchema), asyncRoute(tradeFile.postClock));
router.post('/entreprise/operations/:id/dossier/echeances/:sub/cloture', validateBody(actionBodySchema), asyncRoute(tradeFile.postCloseClock));
router.put('/entreprise/operations/:id/dossier/chronogramme/:activity', validateBody(tradeTimelineSchema), asyncRoute(tradeFile.putTimelineStep));
// plan.txt lot L1 (2026-12-24): the common base of the file — signatories, bank details, contract, screenings, tax, standing, board.
router.get('/entreprise/dossiers-commerce', asyncRoute(tradeFile.getTradeBoard));
router.get('/entreprise/signataires', asyncRoute(tradeFile.getSignatories));
router.post('/entreprise/signataires', validateBody(tradeSignatorySchema), asyncRoute(tradeFile.postSignatory));
router.post('/entreprise/signataires/:id/revocation', validateBody(actionBodySchema), asyncRoute(tradeFile.postRevokeSignatory));
router.get('/entreprise/tiers/:id/comptes-bancaires', asyncRoute(tradeFile.getBankAccounts));
router.post('/entreprise/tiers/:id/comptes-bancaires', validateBody(tradeBankAccountSchema), asyncRoute(tradeFile.postBankAccount));
router.post('/entreprise/tiers/:id/comptes-bancaires/:sub/verification', validateBody(tradeVerifyAccountSchema), asyncRoute(tradeFile.postVerifyAccount));
router.post('/entreprise/operations/:id/dossier/signataire', validateBody(tradeSetSignatorySchema), asyncRoute(tradeFile.postFileSignatory));
router.post('/entreprise/operations/:id/dossier/contrats', validateBody(tradeContractSchema), asyncRoute(tradeFile.postContract));
router.put('/entreprise/operations/:id/dossier/contrats/:sub', validateBody(tradeContractUpdateSchema), asyncRoute(tradeFile.putContract));
router.post('/entreprise/operations/:id/dossier/contrats/:sub/validation', validateBody(actionBodySchema), asyncRoute(tradeFile.postValidateContract));
router.post('/entreprise/operations/:id/dossier/filtrages', validateBody(tradeScreeningSchema), asyncRoute(tradeFile.postScreening));
router.post('/entreprise/operations/:id/dossier/filtrages/pays', validateBody(actionBodySchema), asyncRoute(tradeFile.postScreenCountries));
router.post('/entreprise/operations/:id/dossier/filtrages/:sub/decision', validateBody(tradeScreeningDecisionSchema), asyncRoute(tradeFile.postDecideScreening));
router.post('/entreprise/operations/:id/dossier/taxe', validateBody(tradeTaxSchema), asyncRoute(tradeFile.postTax));
router.post('/entreprise/operations/:id/dossier/taxe/declaration', validateBody(tradeTaxDeclareSchema), asyncRoute(tradeFile.postTaxDeclare));
router.post('/entreprise/operations/:id/dossier/taxe/paiement', validateBody(tradeTaxPaySchema), asyncRoute(tradeFile.postTaxPay));
router.post('/entreprise/operations/:id/dossier/capacite', validateBody(tradeCapacitySchema), asyncRoute(tradeFile.postCapacity));
// plan.txt lot L2 (2026-12-24): orders, flows, bank messages, credits and collections, covers, guarantees.
router.post('/entreprise/operations/:id/dossier/ordres', validateBody(tradeOrderSchema), asyncRoute(tradeFile.postOrder));
router.post('/entreprise/operations/:id/dossier/ordres/:sub/signature', validateBody(tradeOrderSignSchema), asyncRoute(tradeFile.postOrderSign));
router.post('/entreprise/operations/:id/dossier/ordres/:sub/envoi', validateBody(actionBodySchema), asyncRoute(tradeFile.postOrderSend));
router.post('/entreprise/operations/:id/dossier/ordres/:sub/annulation', validateBody(tradeReasonSchema), asyncRoute(tradeFile.postOrderCancel));
router.post('/entreprise/operations/:id/dossier/flux', validateBody(tradeFlowSchema), asyncRoute(tradeFile.postFlow));
router.post('/entreprise/operations/:id/dossier/flux/:sub/allocations', validateBody(tradeAllocationSchema), asyncRoute(tradeFile.postAllocation));
router.post('/entreprise/operations/:id/dossier/messages', validateBody(tradeMessageSchema), asyncRoute(tradeFile.postMessage));
router.post('/entreprise/operations/:id/dossier/instruments', validateBody(tradeInstrumentSchema), asyncRoute(tradeFile.postInstrument));
router.post('/entreprise/operations/:id/dossier/instruments/:sub/demande', validateBody(actionBodySchema), asyncRoute(tradeFile.postInstrumentRequest));
router.post('/entreprise/operations/:id/dossier/instruments/:sub/emission', validateBody(tradeDecidedSchema), asyncRoute(tradeFile.postInstrumentIssue));
router.post('/entreprise/operations/:id/dossier/instruments/:sub/confirmation', validateBody(tradeDecidedSchema), asyncRoute(tradeFile.postInstrumentConfirm));
router.post('/entreprise/operations/:id/dossier/instruments/:sub/avenants', validateBody(tradeAmendmentSchema), asyncRoute(tradeFile.postAmendment));
router.post('/entreprise/operations/:id/dossier/avenants/:sub/decision', validateBody(tradeAmendmentDecisionSchema), asyncRoute(tradeFile.postAmendmentDecision));
router.post('/entreprise/operations/:id/dossier/instruments/:sub/presentations', validateBody(tradePresentationSchema), asyncRoute(tradeFile.postPresentation));
router.post('/entreprise/operations/:id/dossier/presentations/:sub/decision', validateBody(tradePresentationDecisionSchema), asyncRoute(tradeFile.postPresentationDecision));
router.post('/entreprise/operations/:id/dossier/reserves/:sub/decision', validateBody(tradeReserveDecisionSchema), asyncRoute(tradeFile.postReserveDecision));
router.post('/entreprise/operations/:id/dossier/instruments/:sub/effets', validateBody(tradeBillSchema), asyncRoute(tradeFile.postBill));
router.post('/entreprise/operations/:id/dossier/effets/:sub/sort', validateBody(tradeBillFateSchema), asyncRoute(tradeFile.postBillFate));
router.post('/entreprise/operations/:id/dossier/instruments/:sub/cloture', validateBody(tradeInstrumentCloseSchema), asyncRoute(tradeFile.postInstrumentClose));
router.post('/entreprise/operations/:id/dossier/couvertures', validateBody(tradeSecuritySchema), asyncRoute(tradeFile.postSecurity));
router.post('/entreprise/operations/:id/dossier/couvertures/:sub/mainlevee', validateBody(tradeReleaseSchema), asyncRoute(tradeFile.postSecurityRelease));
router.post('/entreprise/operations/:id/dossier/garanties', validateBody(tradeGuaranteeSchema), asyncRoute(tradeFile.postGuarantee));
router.post('/entreprise/operations/:id/dossier/garanties/:sub/demande', validateBody(actionBodySchema), asyncRoute(tradeFile.postGuaranteeRequest));
router.post('/entreprise/operations/:id/dossier/garanties/:sub/actes', validateBody(tradeGuaranteeActSchema), asyncRoute(tradeFile.postGuaranteeAct));
router.post('/entreprise/operations/:id/dossier/garanties/:sub/appels', validateBody(tradeCallSchema), asyncRoute(tradeFile.postCall));
router.post('/entreprise/operations/:id/dossier/appels/:sub/decision', validateBody(tradeCallDecisionSchema), asyncRoute(tradeFile.postCallDecision));
// plan.txt lot L3 (2026-12-24): incidents, the audit of the clearance, the repatriation limits, the 17 indicators.
router.post('/entreprise/operations/:id/dossier/incidents', validateBody(tradeIncidentSchema), asyncRoute(tradeFile.postIncident));
router.post('/entreprise/operations/:id/dossier/incidents/:sub/regularisation', validateBody(tradeIncidentRegulariseSchema), asyncRoute(tradeFile.postIncidentRegularise));
router.post('/entreprise/operations/:id/dossier/incidents/:sub/cloture', validateBody(actionBodySchema), asyncRoute(tradeFile.postIncidentClose));
router.post('/entreprise/operations/:id/dossier/cloture/audit', validateBody(tradeAuditSchema), asyncRoute(tradeFile.postClearanceAudit));
router.post('/entreprise/operations/:id/dossier/rapatriement', validateBody(tradeRepatriationSchema), asyncRoute(tradeFile.postRepatriation));
router.post('/entreprise/operations/:id/dossier/retenues', validateBody(tradeWithholdingSchema), asyncRoute(tradeFile.postWithholding));
router.post('/entreprise/operations/:id/dossier/retenues/:sub/justification', validateBody(tradeWithholdingJustifySchema), asyncRoute(tradeFile.postWithholdingJustify));
router.delete('/entreprise/operations/:id/dossier/retenues/:sub', asyncRoute(tradeFile.deleteWithholding));
router.get('/entreprise/dossiers-commerce/indicateurs', asyncRoute(tradeFile.getTradeKpis));
router.get('/entreprise/operations/:id/assurances', asyncRoute(partners.getInsurances));
router.post('/entreprise/operations/:id/assurances', validateBody(insuranceBodySchema), receiveFile, asyncRoute(partners.postInsurance));
router.put('/entreprise/operations/:id/assurances/:sub', validateBody(insuranceUpdateSchema), asyncRoute(partners.putInsurance));
router.delete('/entreprise/operations/:id/assurances/:sub', asyncRoute(partners.removeInsurance));
router.get('/entreprise/operations/:id/assurances/:sub/fichier', asyncRoute(partners.getInsuranceFile));
router.get('/entreprise/operations/:id/transporteurs', asyncRoute(partners.getCarriers));
router.post('/entreprise/operations/:id/transporteurs', validateBody(carrierInviteSchema), once, asyncRoute(partners.postCarrier));
router.delete('/entreprise/operations/:id/transporteurs/:sub', asyncRoute(partners.deleteCarrier));
router.get('/entreprise/operations/:id/transporteurs/:sub/preuves/:event/fichier', asyncRoute(partners.getCarrierProof));
router.get('/entreprise/assurances/catalogue', asyncRoute(partners.getCovers));
router.post('/entreprise/assurances/comparer', validateBody(insuranceCompareSchema), asyncRoute(partners.postCoverCompare));
router.get('/entreprise/assurances/devis', asyncRoute(partners.getQuotes));
router.post('/entreprise/assurances/devis', validateBody(insuranceQuoteSchema), once, asyncRoute(partners.postQuote));
router.get('/partenaire/espaces/:id/audit', asyncRoute(audit.getAuditHome));
router.post('/partenaire/espaces/:id/audit/qualite', validateBody(auditQualitySchema), asyncRoute(audit.postAuditQuality));
router.post('/partenaire/espaces/:id/audit/clients/:sub/reponse', validateBody(auditRespondSchema), once, asyncRoute(audit.postAuditRespond));
router.get('/partenaire/espaces/:id/audit/clients/:sub/lecture/documents/:doc/fichier', asyncRoute(audit.getAuditDocumentFile));
router.get('/partenaire/espaces/:id/audit/clients/:sub/lecture/:what', asyncRoute(audit.getAuditReading));
router.all('/partenaire/espaces/:id/audit/clients/:sub/lecture/*', asyncRoute(audit.refuseWrite));
router.get('/partenaire/espaces/:id/audit/clients/:sub/export', asyncRoute(audit.getAuditExport));
router.get('/partenaire/espaces/:id/audit/clients/:sub/dossier', asyncRoute(audit.getAuditItems));
router.post('/partenaire/espaces/:id/audit/clients/:sub/dossier', validateBody(auditItemBodySchema), receiveFile, asyncRoute(audit.postAuditItem));
router.post('/partenaire/espaces/:id/audit/clients/:sub/dossier/:item/cloture', validateBody(actionBodySchema), once, asyncRoute(audit.postAuditClose));
router.get('/partenaire/espaces/:id/audit/clients/:sub/dossier/:item/fichier', asyncRoute(audit.getAuditItemFile));
router.get('/entreprise/cabinets/remises/:id', asyncRoute(getOrgHandover));
router.post('/partenaire/espaces/:id/cabinet/clients/:sub/fin-de-mission', validateBody(firmEndSchema), once, asyncRoute(postEndEngagement));
router.get('/partenaire/espaces/:id/cabinet/remises', asyncRoute(getFirmHandovers));
router.get('/partenaire/espaces/:id/cabinet/clients/:sub/diagnostic', asyncRoute(getEntryDiagnostic));
router.post('/partenaire/espaces/:id/cabinet/clients/:sub/justificatifs', validateBody(firmProofLinkSchema), asyncRoute(postProofLink));
router.get('/entreprise/cabinets/mandats/:id/messages', asyncRoute(getOrgThread));
router.post('/entreprise/cabinets/mandats/:id/messages', validateBody(firmMessageSchema), once, asyncRoute(postOrgMessage));
router.get('/entreprise/cabinets/invitations', asyncRoute(getMyFirmInvitations));
router.post('/entreprise/cabinets/invitations/:id/:step(accepter|refuser)', validateBody(firmInvitationAnswerSchema), asyncRoute(postFirmInvitationAnswer));
router.get('/partenaire/espaces/:id/cabinet/pieces/:sub/fichier', asyncRoute(getFirmPieceFile));
router.get('/partenaire/espaces/:id/cabinet/clients/:sub/coffre', asyncRoute(getFirmClientVault));
router.get('/partenaire/espaces/:id/cabinet/clients/:sub/coffre/:doc/fichier', asyncRoute(getFirmVaultFile));
router.get('/partenaire/espaces/:id/cabinet/clients/:sub/messages', asyncRoute(getFirmThread));
router.post('/partenaire/espaces/:id/cabinet/clients/:sub/messages', validateBody(firmMessageSchema), once, asyncRoute(postFirmMessage));
router.get('/partenaire/espaces/:id/cabinet/invitations', asyncRoute(getFirmInvitations));
router.post('/partenaire/espaces/:id/cabinet/invitations', validateBody(firmInvitationSchema), once, asyncRoute(postFirmInvitation));
router.delete('/partenaire/espaces/:id/cabinet/invitations/:sub', asyncRoute(deleteFirmInvitation));
router.get('/partenaire/espaces/:id/cabinet', asyncRoute(getPortfolio));
router.get('/partenaire/espaces/:id/cabinet/instantanes', asyncRoute(getPortfolioSnapshots));
router.post('/partenaire/espaces/:id/cabinet/instantanes', validateBody(actionBodySchema), once, asyncRoute(postPortfolioSnapshot));
router.get('/partenaire/espaces/:id/cabinet/recherche', validateQuery(firmSearchQuerySchema), asyncRoute(getFirmSearch));
router.put('/partenaire/espaces/:id/cabinet/clients/:sub', validateBody(firmDossierSchema), asyncRoute(putDossier));
router.put('/partenaire/espaces/:id/cabinet/membres/:sub', validateBody(firmMemberRoleSchema), asyncRoute(putFirmMember));
// 2026-12-12: a firm made at registration manages its own team.
router.post('/partenaire/espaces/:id/cabinet/membres', validateBody(firmMemberAddSchema), asyncRoute(postFirmMember));
router.delete('/partenaire/espaces/:id/cabinet/membres/:sub', asyncRoute(deleteFirmMember));
router.get('/partenaire/espaces/:id/cabinet/pieces', asyncRoute(getPieces));
router.post('/partenaire/espaces/:id/cabinet/pieces', validateBody(firmPieceSchema), once, asyncRoute(postPiece));
router.put('/partenaire/espaces/:id/cabinet/pieces/:sub', validateBody(firmPieceDecisionSchema), asyncRoute(putPiece));
router.get('/partenaire/espaces/:id/cabinet/anomalies', asyncRoute(getAnomalies));
router.post('/partenaire/espaces/:id/cabinet/clients/:sub/controles', validateBody(actionBodySchema), asyncRoute(postControls));
router.put('/partenaire/espaces/:id/cabinet/anomalies/:sub/affectation', validateBody(firmAssignSchema), asyncRoute(putAnomalyAssign));
router.put('/partenaire/espaces/:id/cabinet/anomalies/:sub/cloture', validateBody(firmCloseSchema), asyncRoute(putAnomalyClose));
router.get('/partenaire/espaces/:id/cabinet/clients/:sub/revue', asyncRoute(getReview));
router.post('/partenaire/espaces/:id/cabinet/clients/:sub/revues', validateBody(firmReviewSchema), asyncRoute(postReview));
router.post('/partenaire/espaces/:id/cabinet/revues/:sub/validation', validateBody(actionBodySchema), asyncRoute(postReviewValidation));
router.get('/partenaire/espaces/:id/cabinet/clients/:sub/passeports', asyncRoute(getClientPassports));
router.get('/partenaire/espaces/:id/cabinet/clients/:sub/progression-pilotage', asyncRoute(getClientPilotProgress));
router.get('/partenaire/espaces/:id/cabinet/clients/:sub/besoin-financement', asyncRoute(getClientFinancingNeed));
router.post('/partenaire/espaces/:id/cabinet/clients/:sub/passeports', validateBody(passportSchema), once, asyncRoute(postClientPassport));
router.get('/partenaire/espaces/:id/cabinet/journal', asyncRoute(getFirmJournal));
// complement 3 (2026-12-19): quality, missions and time, the closing circuit (organisation and firm).
router.put('/partenaire/espaces/:id/cabinet/qualite', validateBody(firmQualitySchema), asyncRoute(putFirmQuality));
// complement 3: the firm requires two-factor sign-in of its members.
router.put('/partenaire/espaces/:id/cabinet/securite', validateBody(firmMfaSchema), asyncRoute(putFirmMfa));
router.get('/partenaire/espaces/:id/cabinet/missions', asyncRoute(getFirmMissions));
router.post('/partenaire/espaces/:id/cabinet/missions', validateBody(firmMissionSchema), once, asyncRoute(postFirmMission));
router.put('/partenaire/espaces/:id/cabinet/missions/:sub', validateBody(firmMissionUpdateSchema), asyncRoute(putFirmMission));
router.post('/partenaire/espaces/:id/cabinet/missions/:sub/temps', validateBody(firmTimeSchema), once, asyncRoute(postFirmTime));
// complement 3: the fees in the firm's own books.
router.get('/partenaire/espaces/:id/cabinet/livres', asyncRoute(getFirmBooks));
router.put('/partenaire/espaces/:id/cabinet/livres', validateBody(firmBooksSchema), asyncRoute(putFirmBooks));
// complement 3, part 06: API tokens (each member, acting with their own rights) and webhooks (the manager).
router.get('/partenaire/espaces/:id/cabinet/api/jetons', asyncRoute(getFirmApiTokens));
router.post('/partenaire/espaces/:id/cabinet/api/jetons', validateBody(firmApiTokenSchema), once, asyncRoute(postFirmApiToken));
router.delete('/partenaire/espaces/:id/cabinet/api/jetons/:sub', asyncRoute(deleteFirmApiToken));
router.get('/partenaire/espaces/:id/cabinet/api/webhooks', asyncRoute(getFirmWebhooks));
router.post('/partenaire/espaces/:id/cabinet/api/webhooks', validateBody(firmWebhookSchema), once, asyncRoute(postFirmWebhook));
router.put('/partenaire/espaces/:id/cabinet/api/webhooks/:sub', validateBody(firmWebhookUpdateSchema), asyncRoute(putFirmWebhook));
router.delete('/partenaire/espaces/:id/cabinet/api/webhooks/:sub', asyncRoute(deleteFirmWebhook));
router.post('/partenaire/espaces/:id/cabinet/api/envois/:sub/renvoyer', validateBody(emptyBodySchema), asyncRoute(postFirmWebhookRetry));
router.post('/partenaire/espaces/:id/cabinet/missions/:sub/facturer', validateBody(emptyBodySchema), once, asyncRoute(postFirmInvoice));
router.post('/partenaire/espaces/:id/cabinet/missions/:sub/temps/:entry/:step(valider|rejeter)', validateBody(actionBodySchema), asyncRoute(postFirmTimeStep));
router.get('/partenaire/espaces/:id/cabinet/clients/:sub/cloture/:year', asyncRoute(getFirmClosing));
router.post('/partenaire/espaces/:id/cabinet/clients/:sub/cloture/:year/:step(cycle|soumettre|visa1|visa2|retour|deposer)', validateBody(closingStepSchema), asyncRoute(postFirmClosingStep));
router.get('/entreprise/cloture/:year', asyncRoute(getOrgClosing));
router.post('/entreprise/cloture/:year/:step(cycle|preparer|soumettre|approuver|deposer|rejeter|reprendre|retour|payer|archiver)', validateBody(closingStepSchema), asyncRoute(postOrgClosingStep));

export default router;
