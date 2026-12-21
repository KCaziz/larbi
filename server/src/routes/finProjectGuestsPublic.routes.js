import { Router } from 'express';
import { getGuest, postGuestIndependence, postGuestDecision, postGuestReport, postGuestStatus } from '../controllers/finProjectGuests.controller.js';
import { publicReadLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { guestDecisionSchema, guestIndependenceSchema, guestReportSchema, guestStatusSchema } from '../validation/finBusiness.schemas.js';
import { asyncRoute } from '../utils/asyncRoute.js';

// test.txt D9 (2026-12-22): a guest of one project — the independent controller or the financer — opens it through a
// link: no account, the link's secret only. An expired or revoked link answers 410; every action is kept.
const router = Router();
router.use(publicReadLimiter);
router.get('/:secret', asyncRoute(getGuest));
router.post('/:secret/independance', validateBody(guestIndependenceSchema), asyncRoute(postGuestIndependence));
router.post('/:secret/decisions', validateBody(guestDecisionSchema), asyncRoute(postGuestDecision));
router.post('/:secret/rapport', validateBody(guestReportSchema), asyncRoute(postGuestReport));
router.post('/:secret/statut', validateBody(guestStatusSchema), asyncRoute(postGuestStatus));

export default router;
