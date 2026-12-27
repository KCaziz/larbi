import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { receiveFile } from '../middleware/upload.js';
import { validateBody } from '../middleware/validate.js';
import { CONTENT_LANGUAGES } from '../constants/blog.js';
import { ROLES } from '../constants/roles.js';
import { HttpError } from '../utils/httpError.js';
import { asyncRoute, uuidParam } from '../utils/asyncRoute.js';
import {
  createCategory,
  createFormation,
  deleteFormation,
  getFormation,
  listCategories,
  listFormations,
  publishFormation,
  setFormationStatus,
  unpublishFormation,
  updateFormation,
} from '../controllers/admin/formations.controller.js';
import {
  createBlock,
  createRevision,
  deleteBlock,
  duplicateBlock,
  listRevisions,
  reorderBlocks,
  restoreRevision,
  updateBlock,
  uploadBlockFile,
} from '../controllers/admin/blocks.controller.js';
import { createBlockSchema, createRevisionSchema, reorderBlocksSchema, updateBlockSchema } from '../validation/blocks.schemas.js';
import {
  createQuestion,
  createQuiz,
  deleteQuestion,
  deleteQuiz,
  getQuiz,
  reorderQuestions,
  updateQuestion,
  updateQuiz,
} from '../controllers/admin/quizzes.controller.js';
import {
  createQuestionSchema,
  createQuizSchema,
  reorderQuestionsSchema,
  updateQuestionSchema,
  updateQuizSchema,
} from '../validation/quiz.schemas.js';
import { duplicateFormationRoute, duplicateLessonRoute, duplicateSectionRoute } from '../controllers/admin/duplicate.controller.js';
import { createSection, deleteSection, saveOutline, updateSection } from '../controllers/admin/sections.controller.js';
import { getDashboard } from '../controllers/admin/dashboard.controller.js';
import { createCourse, deleteCourse, reorderCourses, updateCourse } from '../controllers/admin/courses.controller.js';
import {
  createArticle,
  createArticleCategory,
  deleteArticle,
  getArticle,
  listArticleCategories,
  listArticles,
  listTags,
  publishArticle,
  unpublishArticle,
  updateArticle,
  getTranslation,
  saveTranslation,
  deleteTranslation,
  duplicateTranslation,
} from '../controllers/admin/articles.controller.js';
import {
  deleteSubscriber,
  exportSubscribers,
  listSubscribers,
  previewDigest,
  getIssues,
  postIssue,
  postIssueApproval,
  postIssueCancel,
  postIssueSend,
} from '../controllers/admin/newsletter.controller.js';
import { validateQuery } from '../middleware/validate.js';
import { digestQuerySchema, subscribersQuerySchema } from '../validation/newsletter.schemas.js';
import {
  deleteMedia,
  listMedia,
  serveMedia,
  uploadArticleCover,
  uploadArticleMedia,
  uploadCourseMedia,
  uploadCover,
} from '../controllers/admin/media.controller.js';
import { createArticleSchema, translationSchema, updateArticleSchema } from '../validation/blog.schemas.js';
import {
  createCategorySchema,
  createCourseSchema,
  createFormationSchema,
  createSectionSchema,
  outlineSchema,
  statusSchema,
  updateSectionSchema,
  reorderCoursesSchema,
  updateCourseSchema,
  updateFormationSchema,
} from '../validation/cms.schemas.js';
import { mediaQuerySchema } from '../validation/media.schemas.js';
import {
  createAccountType,
  deleteAccountType,
  listAccountTypes,
  updateAccountType,
} from '../controllers/admin/accountTypes.controller.js';
import { createAccountTypeSchema, updateAccountTypeSchema } from '../validation/accountTypes.schemas.js';
import { getUser, listUsers, resetUserMfa, updateUser } from '../controllers/admin/users.controller.js';
import { emptyBodySchema } from '../validation/finNotification.schemas.js';
import { updateUserSchema, usersQuerySchema } from '../validation/users.schemas.js';
import { getFeatureFlags, listSettings, putFeatureFlag, upsertSettingRoute } from '../controllers/admin/settings.controller.js';
import { featureFlagSchema, upsertSettingSchema } from '../validation/settings.schemas.js';
import { confirmRegulatory, getRegulatoryVersions, listRegulatory, postRegulatoryVersion, postRegulatoryVersionStep } from '../controllers/admin/regulatory.controller.js';
import { confirmRegulatorySchema, regulatoryStepSchema, regulatoryVersionSchema } from '../validation/regulatoryParams.schemas.js';
import {
  getRegBulletin,
  getRegRule,
  getRegRules,
  getRegSources,
  patchRegSource,
  postRegApprove,
  postRegBulletin,
  postRegPublish,
  postRegReject,
  postRegRule,
  postRegSource,
  postRegSourceCheck,
  postRegSourceCollect,
  postRegSubmit,
  postRegVersion,
  postRegWithdraw,
  putRegRule,
} from '../controllers/finRegWatch.controller.js';
import { getDataRequests, patchDataRequest } from '../controllers/dataRequests.controller.js';
import { dataRequestAnswerSchema, dataRequestsQuerySchema } from '../validation/dataRequests.schemas.js';
import { regBulletinSchema, regCommentSchema, regReasonSchema, regRuleSchema, regRulesQuerySchema, regSourceSchema, regSourceUpdateSchema } from '../validation/finRegWatch.schemas.js';
import { forumDecisionSchema, forumHeldSchema, partnerOfferSchema, partnerRequestStatusSchema, partnerSpaceMemberSchema, partnerSpaceSchema, partnerSpaceUpdateSchema, updatePartnerOfferSchema } from '../validation/finBusiness.schemas.js';
import { getSeatInvoices, getSeatOffers, patchSeatOffer, postSeatInvoiceSettle, postSeatOffer } from '../controllers/admin/institutionSeats.controller.js';
import { seatOfferSchema, seatOfferUpdateSchema, seatSettleSchema } from '../validation/finInstitutionSeats.schemas.js';
import { deletePartnerSpaceMember, getModeration, getPartnerOffers, getPartnerRequestsAdmin, getPartnerSpaces, patchPartnerOffer, patchPartnerRequest, patchPartnerSpace, postHeldDecision, postPartnerOffer, postPartnerSpace, postPartnerSpaceMember, postReportDecision } from '../controllers/admin/lotG.controller.js';
import {
  listCertificates,
  restoreCertificate,
  revokeCertificate,
} from '../controllers/admin/certificates.controller.js';
import { certificatesQuerySchema, revokeCertificateSchema } from '../validation/certificates.schemas.js';
import {
  createBank,
  createCondition,
  deleteBank,
  deleteCondition,
  listBanks,
  listConditions,
  renameBank,
  updateCondition,
} from '../controllers/admin/comparator.controller.js';
import {
  createChatbotEntry,
  deleteChatbotEntry,
  listChatbotEntries,
  publishChatbotEntry,
  reorderChatbotEntries,
  reorderChatbotGroups,
  unpublishChatbotEntry,
  updateChatbotEntry,
} from '../controllers/admin/chatbot.controller.js';
import { createChatbotEntrySchema, reorderChatbotGroupsSchema, reorderChatbotSchema, updateChatbotEntrySchema } from '../validation/chatbot.schemas.js';
import { createOffer, deleteOffer, getTrialSetting, listOffersAdmin, listOrdersAdmin, putTrialSetting, updateOffer } from '../controllers/admin/payments.controller.js';
import { createOfferSchema, ordersQuerySchema, trialSettingSchema, updateOfferSchema } from '../validation/payments.schemas.js';
import {
  createGuide,
  createTerm,
  deleteGuide,
  deleteTerm,
  getGuide,
  getTerm,
  listGuides,
  listTermRevisions,
  listTerms,
  publishGuide,
  publishTerm,
  reorderGuides,
  unpublishGuide,
  unpublishTerm,
  updateGuide,
  updateTerm,
} from '../controllers/admin/glossary.controller.js';
import { createGuideSchema, createTermSchema, reorderGuidesSchema, updateGuideSchema, updateTermSchema } from '../validation/glossary.schemas.js';
import {
  createFlow,
  createIntent,
  createStep,
  deleteFlow,
  deleteIntent,
  deleteStep,
  getFlow as getFlowAdmin,
  listAuditLog,
  listFlows,
  listIntents,
  publishFlow,
  publishIntent,
  unpublishFlow,
  unpublishIntent,
  updateIntent,
  updateStep,
} from '../controllers/admin/finAssistant.controller.js';
import { createMission, deleteMission, listMissionsAdmin, setMissionStatus, updateMission } from '../services/finMission.service.js';
import { createMissionSchema, updateMissionSchema } from '../validation/finMissions.schemas.js';
import { prisma as missionPrisma } from '../config/prisma.js';
import { createFlowSchema, createIntentSchema, createStepSchema, updateIntentSchema, updateStepSchema } from '../validation/finAssistant.schemas.js';
import { bankSchema, conditionsQuerySchema, createConditionSchema, updateConditionSchema } from '../validation/comparator.schemas.js';
import { getCurrencies, postRate, postRateImport } from '../controllers/finExchange.controller.js';
import * as partners from '../controllers/finTradePartners.controller.js';
import { insuranceCoverSchema } from '../validation/finBusiness.schemas.js';
import { exchangeImportSchema, exchangeRateSchema } from '../validation/finAccount.schemas.js';
import { listIncidents } from '../services/techIncidents.service.js';
import { metricsBoard } from '../services/techMetrics.service.js';
import { resetQueryStats, slowQueries } from '../services/techQueries.service.js';
import { serverState } from '../services/techServerState.service.js';
import { deleteProfile, getProfile, listProfiles, profileFile, startProfile } from '../services/techProfiler.service.js';
import { profileStartSchema } from '../validation/techHealth.schemas.js';
import { getCountries, getCountryHistory, putCountry, putLists, removeCountry } from '../controllers/tradeCountries.controller.js';
import { tradeCountrySchema, tradeListsSchema } from '../validation/tradeCountries.schemas.js';
import { prisma as adminPrisma } from '../config/prisma.js';
import { pendingQualities, verifyQuality } from '../services/finFirmMission.service.js';
import { firmQualityDecisionSchema } from '../validation/finBusiness.schemas.js';
import { actionBodySchema } from '../validation/finNotification.schemas.js';

// CMS administration API. EVERY route below requires an authenticated admin,
// checked here on the server (the React admin area is only a convenience).
// The CMS base is shared: articles (P3-02) add their routes to this router.
const router = Router();
router.use(requireAuth, requireRole(ROLES.ADMIN));
router.param('id', uuidParam);
router.param('revisionId', uuidParam);
router.param('stepId', uuidParam);

// Formations
router.get('/formations', asyncRoute(listFormations));
router.post('/formations', validateBody(createFormationSchema), asyncRoute(createFormation));
router.get('/formations/:id', asyncRoute(getFormation));
router.patch('/formations/:id', validateBody(updateFormationSchema), asyncRoute(updateFormation));
router.delete('/formations/:id', asyncRoute(deleteFormation));
router.post('/formations/:id/publish', validateBody(actionBodySchema), asyncRoute(publishFormation));
router.post('/formations/:id/unpublish', validateBody(actionBodySchema), asyncRoute(unpublishFormation));
router.post('/formations/:id/cover', receiveFile, asyncRoute(uploadCover));

// Courses of a formation
router.get('/dashboard', asyncRoute(getDashboard));
// Duplication (P3-14)
router.post('/formations/:id/duplicate', validateBody(actionBodySchema), asyncRoute(duplicateFormationRoute));
router.post('/sections/:id/duplicate', validateBody(actionBodySchema), asyncRoute(duplicateSectionRoute));
router.post('/courses/:id/duplicate', validateBody(actionBodySchema), asyncRoute(duplicateLessonRoute));
router.put('/formations/:id/status', validateBody(statusSchema), asyncRoute(setFormationStatus));
router.post('/formations/:id/sections', validateBody(createSectionSchema), asyncRoute(createSection));
router.put('/formations/:id/outline', validateBody(outlineSchema), asyncRoute(saveOutline));
router.patch('/sections/:id', validateBody(updateSectionSchema), asyncRoute(updateSection));
router.delete('/sections/:id', asyncRoute(deleteSection));
router.post('/formations/:id/courses', validateBody(createCourseSchema), asyncRoute(createCourse));
router.put('/formations/:id/courses/order', validateBody(reorderCoursesSchema), asyncRoute(reorderCourses));
router.patch('/courses/:id', validateBody(updateCourseSchema), asyncRoute(updateCourse));
router.delete('/courses/:id', asyncRoute(deleteCourse));
// Quizzes (P3-13)
router.post('/formations/:id/quizzes', validateBody(createQuizSchema), asyncRoute(createQuiz));
router.get('/quizzes/:id', asyncRoute(getQuiz));
router.patch('/quizzes/:id', validateBody(updateQuizSchema), asyncRoute(updateQuiz));
router.delete('/quizzes/:id', asyncRoute(deleteQuiz));
router.post('/quizzes/:id/questions', validateBody(createQuestionSchema), asyncRoute(createQuestion));
router.put('/quizzes/:id/questions/order', validateBody(reorderQuestionsSchema), asyncRoute(reorderQuestions));
router.patch('/questions/:id', validateBody(updateQuestionSchema), asyncRoute(updateQuestion));
router.delete('/questions/:id', asyncRoute(deleteQuestion));

// Blocks of a lesson (P3-12)
router.post('/courses/:id/blocks', validateBody(createBlockSchema), asyncRoute(createBlock));
router.post('/courses/:id/blocks/upload', receiveFile, asyncRoute(uploadBlockFile));
router.put('/courses/:id/blocks/order', validateBody(reorderBlocksSchema), asyncRoute(reorderBlocks));
router.patch('/blocks/:id', validateBody(updateBlockSchema), asyncRoute(updateBlock));
router.post('/blocks/:id/duplicate', validateBody(actionBodySchema), asyncRoute(duplicateBlock));
router.delete('/blocks/:id', asyncRoute(deleteBlock));
router.get('/courses/:id/revisions', asyncRoute(listRevisions));
router.post('/courses/:id/revisions', validateBody(createRevisionSchema), asyncRoute(createRevision));
router.post('/courses/:id/revisions/:revisionId/restore', validateBody(actionBodySchema), asyncRoute(restoreRevision));
router.post('/courses/:id/media', receiveFile, asyncRoute(uploadCourseMedia));

// Blog articles (P3-02)
router.get('/articles', asyncRoute(listArticles));
router.post('/articles', validateBody(createArticleSchema), asyncRoute(createArticle));
router.get('/articles/:id', asyncRoute(getArticle));
router.patch('/articles/:id', validateBody(updateArticleSchema), asyncRoute(updateArticle));
router.delete('/articles/:id', asyncRoute(deleteArticle));
// Translations of an article (one per language other than its own).
router.param('lang', (req, res, next, value) => (CONTENT_LANGUAGES.includes(value) ? next() : next(new HttpError(404, 'Not found'))));
router.get('/articles/:id/translations/:lang', asyncRoute(getTranslation));
router.put('/articles/:id/translations/:lang', validateBody(translationSchema), asyncRoute(saveTranslation));
// Starts a translation from a copy of the article's own text, straight from the
// articles list (no need to open the editor first): still one row per language,
// just filled in already instead of blank.
router.post('/articles/:id/translations/:lang/duplicate', validateBody(actionBodySchema), asyncRoute(duplicateTranslation));
router.delete('/articles/:id/translations/:lang', asyncRoute(deleteTranslation));
router.post('/articles/:id/publish', validateBody(actionBodySchema), asyncRoute(publishArticle));
router.post('/articles/:id/unpublish', validateBody(actionBodySchema), asyncRoute(unpublishArticle));
router.post('/articles/:id/cover', receiveFile, asyncRoute(uploadArticleCover));
router.post('/articles/:id/media', receiveFile, asyncRoute(uploadArticleMedia));
router.get('/article-categories', asyncRoute(listArticleCategories));
router.post('/article-categories', validateBody(createCategorySchema), asyncRoute(createArticleCategory));
router.get('/tags', asyncRoute(listTags));

// Media
router.get('/media', validateQuery(mediaQuerySchema), asyncRoute(listMedia));
router.get('/media/:id/file', asyncRoute(serveMedia));
router.delete('/media/:id', asyncRoute(deleteMedia));

// Categories
router.get('/categories', asyncRoute(listCategories));
router.post('/categories', validateBody(createCategorySchema), asyncRoute(createCategory));

// Newsletter (P3-05)
router.get('/newsletter/subscribers', validateQuery(subscribersQuerySchema), asyncRoute(listSubscribers));
router.get('/newsletter/subscribers.csv', validateQuery(subscribersQuerySchema), asyncRoute(exportSubscribers));
router.delete('/newsletter/subscribers/:id', asyncRoute(deleteSubscriber));
router.get('/newsletter/digest', validateQuery(digestQuerySchema), asyncRoute(previewDigest));
// SRV-0016 / SRV-0038 / SRV-0150 (24/12): the editions, approved by a second administrator before sending.
router.get('/newsletter/editions', asyncRoute(getIssues));
router.post('/newsletter/editions', validateBody(digestQuerySchema), asyncRoute(postIssue));
router.post('/newsletter/editions/:id/approuver', validateBody(actionBodySchema), asyncRoute(postIssueApproval));
router.post('/newsletter/editions/:id/annuler', validateBody(actionBodySchema), asyncRoute(postIssueCancel));
router.post('/newsletter/editions/:id/envoyer', validateBody(actionBodySchema), asyncRoute(postIssueSend));

// Account types (P3-15)
router.get('/account-types', asyncRoute(listAccountTypes));
router.post('/account-types', validateBody(createAccountTypeSchema), asyncRoute(createAccountType));
router.patch('/account-types/:id', validateBody(updateAccountTypeSchema), asyncRoute(updateAccountType));
router.delete('/account-types/:id', asyncRoute(deleteAccountType));

// Users, rights and access (P3-16)
router.get('/users', validateQuery(usersQuerySchema), asyncRoute(listUsers));
router.get('/users/:id', asyncRoute(getUser));
router.patch('/users/:id', validateBody(updateUserSchema), asyncRoute(updateUser));
router.post('/users/:id/mfa/reinitialiser', validateBody(emptyBodySchema), asyncRoute(resetUserMfa));

// Platform settings (P3-16)
router.get('/settings', asyncRoute(listSettings));
router.post('/settings', validateBody(upsertSettingSchema), asyncRoute(upsertSettingRoute));
router.get('/fonctionnalites', asyncRoute(getFeatureFlags));
router.put('/fonctionnalites', validateBody(featureFlagSchema), asyncRoute(putFeatureFlag));

// P13-05: the regulatory values the client confirms (référentiel 25_PARAMETRES).
router.get('/regulatory-params', asyncRoute(listRegulatory));

// SRV-0024 (2026-12-23): the description of the API (OpenAPI), built from the routes served.
router.get(
  '/openapi.json',
  asyncRoute(async (req, res) => {
    const [{ default: routes }, { buildOpenApi }] = await Promise.all([import('./index.js'), import('../services/openapi.service.js')]);
    res.json(buildOpenApi(routes.stack));
  }),
);
router.put('/regulatory-params/:key', validateBody(confirmRegulatorySchema), asyncRoute(confirmRegulatory));
// R60-5: versioned values — project, legal review, approval, publication, rejection, rollback.
router.get('/regulatory-params/:key/versions', asyncRoute(getRegulatoryVersions));
router.post('/regulatory-params/:key/versions', validateBody(regulatoryVersionSchema), asyncRoute(postRegulatoryVersion));
router.post('/regulatory-params/:key/versions/:id/:step(submit|review|approve|publish|reject|rollback)', validateBody(regulatoryStepSchema), asyncRoute(postRegulatoryVersionStep));

// R25 (2026-12-01): la veille réglementaire — sources, rules reviewed by two
// administrators who are not the author, publication, bulletin.
// R25-06: les demandes sur ses données (loi 18-07).
// 2026-12-10: the technical incidents of the last days (server errors, slow answers, errors met by browsers).
router.get('/incidents', asyncRoute(async (req, res) => res.json(await listIncidents({ days: Number(req.query.jours) || 7, kind: req.query.type }))));
// R60-7: the answers counted by hour and route — error rate, latency, alert thresholds.
router.get('/metrics', asyncRoute(async (req, res) => res.json(await metricsBoard({ hours: Number(req.query.heures) || 24 }))));
// 2026-12-27: the live state of this copy of the server, the slowest database queries and the processor measures (flame graph).
router.get('/serveur', (req, res) => res.json(serverState()));
router.get('/requetes-lentes', (req, res) => res.json(slowQueries({ sort: String(req.query.tri ?? 'total'), limit: Number(req.query.nombre) || 30 })));
router.post('/requetes-lentes/reinitialiser', validateBody(emptyBodySchema), (req, res) => {
  resetQueryStats();
  res.json(slowQueries());
});
router.get('/profils', asyncRoute(async (req, res) => res.json(await listProfiles())));
router.post(
  '/profils',
  validateBody(profileStartSchema),
  asyncRoute(async (req, res) => {
    const { done, ...started } = await startProfile(req.body.secondes, req.user.id);
    done.catch(() => {});
    res.status(202).json(started);
  }),
);
router.get('/profils/:mesure', asyncRoute(async (req, res) => res.json(await getProfile(req.params.mesure))));
router.get(
  '/profils/:mesure/fichier',
  asyncRoute(async (req, res) => {
    const { file, name } = await profileFile(req.params.mesure);
    res.download(file, name);
  }),
);
router.delete(
  '/profils/:mesure',
  asyncRoute(async (req, res) => {
    await deleteProfile(req.params.mesure);
    res.status(204).end();
  }),
);
router.get('/donnees/demandes', validateQuery(dataRequestsQuerySchema), asyncRoute(getDataRequests));
router.patch('/donnees/demandes/:id', validateBody(dataRequestAnswerSchema), asyncRoute(patchDataRequest));
router.get('/veille/sources', asyncRoute(getRegSources));
router.post('/veille/sources', validateBody(regSourceSchema), asyncRoute(postRegSource));
router.patch('/veille/sources/:id', validateBody(regSourceUpdateSchema), asyncRoute(patchRegSource));
router.post('/veille/sources/:id/verification', validateBody(actionBodySchema), asyncRoute(postRegSourceCheck));
router.post('/veille/sources/:id/collecte', validateBody(actionBodySchema), asyncRoute(postRegSourceCollect));
router.get('/veille/regles', validateQuery(regRulesQuerySchema), asyncRoute(getRegRules));
router.post('/veille/regles', validateBody(regRuleSchema), asyncRoute(postRegRule));
router.get('/veille/regles/:id', asyncRoute(getRegRule));
router.put('/veille/regles/:id', validateBody(regRuleSchema), asyncRoute(putRegRule));
router.post('/veille/regles/:id/soumettre', validateBody(actionBodySchema), asyncRoute(postRegSubmit));
router.post('/veille/regles/:id/approuver', validateBody(regCommentSchema), asyncRoute(postRegApprove));
router.post('/veille/regles/:id/rejeter', validateBody(regReasonSchema), asyncRoute(postRegReject));
router.post('/veille/regles/:id/publier', validateBody(actionBodySchema), asyncRoute(postRegPublish));
router.post('/veille/regles/:id/retirer', validateBody(regReasonSchema), asyncRoute(postRegWithdraw));
router.post('/veille/regles/:id/version', validateBody(actionBodySchema), asyncRoute(postRegVersion));
router.get('/veille/bulletin', asyncRoute(getRegBulletin));
router.post('/veille/bulletin', validateBody(regBulletinSchema), asyncRoute(postRegBulletin));

// Certificates (P3-16)
router.get('/certificates', validateQuery(certificatesQuerySchema), asyncRoute(listCertificates));
router.post('/certificates/:id/revoke', validateBody(revokeCertificateSchema), asyncRoute(revokeCertificate));
router.post('/certificates/:id/restore', validateBody(actionBodySchema), asyncRoute(restoreCertificate));

// Bank comparator (P4-08): banks and their conditions, rubric by rubric.
router.get('/comparator/banks', asyncRoute(listBanks));
router.post('/comparator/banks', validateBody(bankSchema), asyncRoute(createBank));
router.patch('/comparator/banks/:id', validateBody(bankSchema), asyncRoute(renameBank));
router.delete('/comparator/banks/:id', asyncRoute(deleteBank));
router.get('/comparator/conditions', validateQuery(conditionsQuerySchema), asyncRoute(listConditions));
router.post('/comparator/conditions', validateBody(createConditionSchema), asyncRoute(createCondition));
router.patch('/comparator/conditions/:id', validateBody(updateConditionSchema), asyncRoute(updateCondition));
router.delete('/comparator/conditions/:id', asyncRoute(deleteCondition));

// Guided assistant (P3-07): questions and answers shown in the public panel.
router.get('/chatbot', asyncRoute(listChatbotEntries));
router.post('/chatbot', validateBody(createChatbotEntrySchema), asyncRoute(createChatbotEntry));
router.put('/chatbot/order', validateBody(reorderChatbotSchema), asyncRoute(reorderChatbotEntries));
router.put('/chatbot/order-groups', validateBody(reorderChatbotGroupsSchema), asyncRoute(reorderChatbotGroups));
router.patch('/chatbot/:id', validateBody(updateChatbotEntrySchema), asyncRoute(updateChatbotEntry));
router.post('/chatbot/:id/publish', validateBody(actionBodySchema), asyncRoute(publishChatbotEntry));
router.post('/chatbot/:id/unpublish', validateBody(actionBodySchema), asyncRoute(unpublishChatbotEntry));
router.delete('/chatbot/:id', asyncRoute(deleteChatbotEntry));

// Payment (P3-09): offers, and the orders in READ-ONLY (their status only
// changes through authentic provider notifications).
router.get('/payments/offers', asyncRoute(listOffersAdmin));
router.post('/payments/offers', validateBody(createOfferSchema), asyncRoute(createOffer));
router.patch('/payments/offers/:id', validateBody(updateOfferSchema), asyncRoute(updateOffer));
router.delete('/payments/offers/:id', asyncRoute(deleteOffer));
router.get('/payments/orders', validateQuery(ordersQuerySchema), asyncRoute(listOrdersAdmin));
router.get('/payments/essai', asyncRoute(getTrialSetting));
router.put('/payments/essai', validateBody(trialSettingSchema), asyncRoute(putTrialSetting));

// "Apprendre" glossary and mini-guides (P2-08).
router.get('/glossary/terms', asyncRoute(listTerms));
router.post('/glossary/terms', validateBody(createTermSchema), asyncRoute(createTerm));
router.get('/glossary/terms/:id', asyncRoute(getTerm));
router.patch('/glossary/terms/:id', validateBody(updateTermSchema), asyncRoute(updateTerm));
router.delete('/glossary/terms/:id', asyncRoute(deleteTerm));
router.get('/glossary/terms/:id/revisions', asyncRoute(listTermRevisions));
router.post('/glossary/terms/:id/publish', validateBody(actionBodySchema), asyncRoute(publishTerm));
router.post('/glossary/terms/:id/unpublish', validateBody(actionBodySchema), asyncRoute(unpublishTerm));
router.get('/glossary/guides', asyncRoute(listGuides));
router.post('/glossary/guides', validateBody(createGuideSchema), asyncRoute(createGuide));
router.get('/glossary/guides/:id', asyncRoute(getGuide));
router.patch('/glossary/guides/:id', validateBody(updateGuideSchema), asyncRoute(updateGuide));
router.put('/glossary/guides/order', validateBody(reorderGuidesSchema), asyncRoute(reorderGuides));
router.post('/glossary/guides/:id/publish', validateBody(actionBodySchema), asyncRoute(publishGuide));
router.post('/glossary/guides/:id/unpublish', validateBody(actionBodySchema), asyncRoute(unpublishGuide));
router.delete('/glossary/guides/:id', asyncRoute(deleteGuide));

// Pedagogical missions (P8-17): entered by an administrator from the client's contents.
router.get('/fin-missions', asyncRoute(async (req, res) => res.json({ missions: await listMissionsAdmin(missionPrisma) })));
router.post('/fin-missions', validateBody(createMissionSchema), asyncRoute(async (req, res) => res.status(201).json({ mission: await createMission(missionPrisma, req.body) })));
router.patch('/fin-missions/:id', validateBody(updateMissionSchema), asyncRoute(async (req, res) => res.json({ mission: await updateMission(missionPrisma, req.params.id, req.body) })));
router.post('/fin-missions/:id/publish', validateBody(actionBodySchema), asyncRoute(async (req, res) => res.json({ mission: await setMissionStatus(missionPrisma, req.params.id, 'published') })));
router.post('/fin-missions/:id/unpublish', validateBody(actionBodySchema), asyncRoute(async (req, res) => res.json({ mission: await setMissionStatus(missionPrisma, req.params.id, 'draft') })));
router.delete('/fin-missions/:id', asyncRoute(async (req, res) => res.json(await deleteMission(missionPrisma, req.params.id))));

// FINCLUDIA deterministic assistant (P3-19).
router.get('/fin-assistant/intents', asyncRoute(listIntents));
router.post('/fin-assistant/intents', validateBody(createIntentSchema), asyncRoute(createIntent));
router.delete('/fin-assistant/intents/:id', asyncRoute(deleteIntent));
router.patch('/fin-assistant/intents/:id', validateBody(updateIntentSchema), asyncRoute(updateIntent));
router.post('/fin-assistant/intents/:id/publish', validateBody(actionBodySchema), asyncRoute(publishIntent));
router.post('/fin-assistant/intents/:id/unpublish', validateBody(actionBodySchema), asyncRoute(unpublishIntent));
router.get('/fin-assistant/flows', asyncRoute(listFlows));
router.post('/fin-assistant/flows', validateBody(createFlowSchema), asyncRoute(createFlow));
router.get('/fin-assistant/flows/:id', asyncRoute(getFlowAdmin));
router.post('/fin-assistant/flows/:id/publish', validateBody(actionBodySchema), asyncRoute(publishFlow));
router.post('/fin-assistant/flows/:id/unpublish', validateBody(actionBodySchema), asyncRoute(unpublishFlow));
router.delete('/fin-assistant/flows/:id', asyncRoute(deleteFlow));
router.post('/fin-assistant/flows/:id/steps', validateBody(createStepSchema), asyncRoute(createStep));
router.patch('/fin-assistant/flows/:id/steps/:stepId', validateBody(updateStepSchema), asyncRoute(updateStep));
router.delete('/fin-assistant/flows/:id/steps/:stepId', asyncRoute(deleteStep));
router.get('/fin-assistant/audit-log', asyncRoute(listAuditLog));

// P10-05 — the official exchange rates (Banque d'Algérie), by reference date.
router.get('/fin/cours', asyncRoute(getCurrencies));
router.post('/fin/cours', validateBody(exchangeRateSchema), asyncRoute(postRate));
// F3d (PRT-021): the administered import — source and licence named once; a stale rate is flagged wherever it is shown.
router.post('/fin/cours/import', validateBody(exchangeImportSchema), asyncRoute(postRateImport));
// F3c (PRT-008): the catalogue of the insurers' covers, with its source and date; the requests for a quote the organisations made.
router.get('/assurances/couvertures', asyncRoute(partners.getAdminCovers));
router.post('/assurances/couvertures', validateBody(insuranceCoverSchema), asyncRoute(partners.postAdminCover));
router.put('/assurances/couvertures/:id', validateBody(insuranceCoverSchema), asyncRoute(partners.putAdminCover));
router.get('/assurances/devis', asyncRoute(partners.getAdminQuotes));
router.post('/assurances/devis/:id/traite', validateBody(actionBodySchema), asyncRoute(partners.postAdminQuoteHandled));

// R45-A — the register of countries (FATF, EU, agreements of Algeria): every change is kept.
router.get('/pays', asyncRoute(getCountries));
router.put('/pays-listes', validateBody(tradeListsSchema), asyncRoute(putLists));
router.get('/pays/:iso/historique', asyncRoute(getCountryHistory));
router.put('/pays/:iso', validateBody(tradeCountrySchema), asyncRoute(putCountry));
router.delete('/pays/:iso', asyncRoute(removeCountry));

// P13-05, lot G — partners' offers, the requests sent to them, forum moderation.
router.get('/partenaires/offres', asyncRoute(getPartnerOffers));
router.post('/partenaires/offres', validateBody(partnerOfferSchema), asyncRoute(postPartnerOffer));
router.patch('/partenaires/offres/:id', validateBody(updatePartnerOfferSchema), asyncRoute(patchPartnerOffer));
router.get('/partenaires/demandes', asyncRoute(getPartnerRequestsAdmin));
router.patch('/partenaires/demandes/:id', validateBody(partnerRequestStatusSchema), asyncRoute(patchPartnerRequest));
// Lot I: the partners' own spaces and their members.
router.get('/partenaires/espaces', asyncRoute(getPartnerSpaces));
router.post('/partenaires/espaces', validateBody(partnerSpaceSchema), asyncRoute(postPartnerSpace));
router.patch('/partenaires/espaces/:id', validateBody(partnerSpaceUpdateSchema), asyncRoute(patchPartnerSpace));
router.post('/partenaires/espaces/:id/membres', validateBody(partnerSpaceMemberSchema), asyncRoute(postPartnerSpaceMember));
router.delete('/partenaires/espaces/:id/membres/:member', asyncRoute(deletePartnerSpaceMember));
// complement 3, 02: the platform verifies a declared professional quality (never self-declared).
router.get('/partenaires/qualites', asyncRoute(async (req, res) => res.json({ qualites: (await pendingQualities(adminPrisma)).map((m) => ({ id: m.id, cabinet: m.space.name, nom: m.user.name, email: m.user.email, qualite: m.quality, reference: m.qualityRef, role: m.role })) })));
router.post('/partenaires/qualites/:member', validateBody(firmQualityDecisionSchema), asyncRoute(async (req, res) => res.json({ membre: await verifyQuality(adminPrisma, req.user.id, req.params.member, req.body) })));
// ECR-0143 (2026-12-07): the institutional offers and the payments of their invoices.
router.get('/partenaires/places/offres', asyncRoute(getSeatOffers));
router.post('/partenaires/places/offres', validateBody(seatOfferSchema), asyncRoute(postSeatOffer));
router.patch('/partenaires/places/offres/:id', validateBody(seatOfferUpdateSchema), asyncRoute(patchSeatOffer));
router.get('/partenaires/places/factures', asyncRoute(getSeatInvoices));
router.post('/partenaires/places/factures/:id', validateBody(seatSettleSchema), asyncRoute(postSeatInvoiceSettle));
router.get('/forum/moderation', asyncRoute(getModeration));
router.post('/forum/signalements/:id/decision', validateBody(forumDecisionSchema), asyncRoute(postReportDecision));
router.post('/forum/:kind(thread|post)/:id/decision', validateBody(forumHeldSchema), asyncRoute(postHeldDecision));

export default router;
