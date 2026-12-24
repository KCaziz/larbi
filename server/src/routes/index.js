import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import healthRoutes from './health.routes.js';
import incidentsRoutes from './incidents.routes.js';
import authRoutes from './auth.routes.js';
import learnRoutes from './learn.routes.js';
import adminRoutes from './admin.routes.js';
import contactRoutes from './contact.routes.js';
import certificatesRoutes from './certificates.routes.js';
import blogRoutes from './blog.routes.js';
import newsletterRoutes from './newsletter.routes.js';
import accountTypesRoutes from './accountTypes.routes.js';
import settingsRoutes from './settings.routes.js';
import toolsRoutes from './tools.routes.js';
import chatbotRoutes from './chatbot.routes.js';
import paymentsRoutes from './payments.routes.js';
import finProfileRoutes from './finProfile.routes.js';
import apprendreRoutes from './apprendre.routes.js';
import finAssistantRoutes from './finAssistant.routes.js';
import finDataRoutes from './finData.routes.js';
import finMoneyRoutes from './finMoney.routes.js';
import finFirstStepsRoutes from './finFirstSteps.routes.js';
import finAccountRoutes from './finAccount.routes.js';
import finBudgetRoutes from './finBudget.routes.js';
import finOnboardingRoutes from './finOnboarding.routes.js';
import finGoalRoutes from './finGoal.routes.js';
import finDebtRoutes from './finDebt.routes.js';
import finReserveRoutes from './finReserve.routes.js';
import finCalendarRoutes from './finCalendar.routes.js';
import finDashboardRoutes from './finDashboard.routes.js';
import finWealthRoutes from './finWealth.routes.js';
import finJourneyRoutes from './finJourney.routes.js';
import finSharedRoutes from './finShared.routes.js';
import finSpaceBudgetRoutes from './finSpaceBudget.routes.js';
import finSpaceTaskRoutes from './finSpaceTask.routes.js';
import finSpaceCalendarRoutes from './finSpaceCalendar.routes.js';
import finSpaceResourceRoutes from './finSpaceResource.routes.js';
import finSpaceReportRoutes from './finSpaceReport.routes.js';
import finSnapshotRoutes from './finSnapshot.routes.js';
import finMissionRoutes from './finMission.routes.js';
import finSpaceGoalRoutes from './finSpaceGoal.routes.js';
import finSpaceRoutes from './finSpace.routes.js';
import finPaperRoutes from './finPaper.routes.js';
import finFundingRoutes from './finFunding.routes.js';
import finNotificationRoutes from './finNotification.routes.js';
import finBusinessRoutes from './finBusiness.routes.js';
import finReportsPublicRoutes from './finReportsPublic.routes.js';
import finExportsPublicRoutes from './finExportsPublic.routes.js';
import signaturesPublicRoutes from './signaturesPublic.routes.js';
import finTrustRoutes from './finTrust.routes.js';
import finSearchRoutes from './finSearch.routes.js';
import finPasseportRoutes from './finPasseport.routes.js';
import { spaceGate } from '../middleware/spaces.js';
import firmApiRoutes from './firmApi.routes.js';
import dataRequestsRoutes from './dataRequests.routes.js';
import regWatchPublicRoutes from './regWatchPublic.routes.js';
import finInvestorsPublicRoutes from './finInvestorsPublic.routes.js';
import finProjectGuestsPublicRoutes from './finProjectGuestsPublic.routes.js';
import finOperationGuestsPublicRoutes from './finOperationGuestsPublic.routes.js';

const router = Router();

router.use('/health', healthRoutes);
// SRV-0119 (2026-12-24): the description of the API published to every signed-in account (the developers of an
// organisation, of a firm, of a partner) — without the administration's own addresses, which stay at /admin/openapi.json.
router.get('/openapi.json', requireAuth, async (req, res, next) => {
  try {
    const { buildOpenApi } = await import('../services/openapi.service.js');
    res.json(buildOpenApi(router.stack, { exclude: ['/api/admin', '/api/v1/admin'] }));
  } catch (err) {
    next(err);
  }
});
// complement 3, part 06: the API of a firm's software (Bearer token, not the session cookie).
router.use('/v1/cabinet', firmApiRoutes);
router.use('/incidents', incidentsRoutes);
router.use('/auth', authRoutes);
router.use('/admin', adminRoutes);
router.use('/learn', learnRoutes);
router.use('/contact', contactRoutes);
// R25-06: les demandes sur ses données (loi 18-07).
router.use('/donnees', dataRequestsRoutes);
// R25: the public page of the regulatory watch.
router.use('/veille', regWatchPublicRoutes);
// ECR-0070 (2026-12-07): the investor packs, opened by their recipient through a link.
router.use('/investisseurs', finInvestorsPublicRoutes);
// test.txt D9: the guests of a project (independent controller, financer), through a link.
router.use('/invites-projet', finProjectGuestsPublicRoutes);
router.use('/invites-expedition', finOperationGuestsPublicRoutes);
router.use('/rapports-partages', finReportsPublicRoutes);
router.use('/exports-partages', finExportsPublicRoutes);
// 2026-12-19: a simple electronic signature, checked by its identifier.
router.use('/signatures', signaturesPublicRoutes);
router.use('/certificates', certificatesRoutes);
router.use('/blog', blogRoutes);
router.use('/newsletter', newsletterRoutes);
router.use('/account-types', accountTypesRoutes);
router.use('/settings', settingsRoutes);
router.use('/tools', toolsRoutes);
router.use('/chatbot', chatbotRoutes);
router.use('/payments', paymentsRoutes);
router.use('/profile/fin', finProfileRoutes);
router.use('/apprendre', apprendreRoutes);
router.use('/fin-assistant', finAssistantRoutes);
// R22: the three spaces are closed to one another (middleware/spaces.js).
router.use('/fin', spaceGate);
router.use('/fin', finDataRoutes);
router.use('/fin/onboarding', finOnboardingRoutes);
router.use('/fin', finMoneyRoutes);
router.use('/fin', finFirstStepsRoutes);
router.use('/fin', finAccountRoutes);
router.use('/fin', finBudgetRoutes);
router.use('/fin', finGoalRoutes);
router.use('/fin', finDebtRoutes);
router.use('/fin', finReserveRoutes);
router.use('/fin', finCalendarRoutes);
router.use('/fin', finDashboardRoutes);
router.use('/fin', finWealthRoutes);
router.use('/fin', finJourneyRoutes);
router.use('/fin', finSharedRoutes);
router.use('/fin', finSpaceBudgetRoutes);
router.use('/fin', finSpaceTaskRoutes);
router.use('/fin', finSpaceCalendarRoutes);
router.use('/fin', finSpaceResourceRoutes);
router.use('/fin', finSpaceReportRoutes);
router.use('/fin', finSnapshotRoutes);
router.use('/fin', finMissionRoutes);
router.use('/fin', finSpaceGoalRoutes);
router.use('/fin', finSpaceRoutes);
router.use('/fin', finPaperRoutes);
router.use('/fin', finFundingRoutes);
router.use('/fin', finNotificationRoutes);
// Espace entreprise (P7-02) : socle de l'ERP annoncé par l'annexe 1 du contrat.
router.use('/fin', finBusinessRoutes);
router.use('/fin', finTrustRoutes);
router.use('/fin', finSearchRoutes);
router.use('/fin', finPasseportRoutes);

export default router;
