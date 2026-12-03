import { Router } from 'express';
import { getMyDataRequests, postDataRequest } from '../controllers/dataRequests.controller.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { contactLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { asyncRoute } from '../utils/asyncRoute.js';
import { dataRequestSchema } from '../validation/dataRequests.schemas.js';

// R25-06 (2026-12-02): « Mes données » — anyone sends a request (loi 18-07);
// a signed-in person also reads the ones they sent.
const router = Router();
router.post('/demandes', contactLimiter, optionalAuth, validateBody(dataRequestSchema), asyncRoute(postDataRequest));
router.get('/demandes', requireAuth, asyncRoute(getMyDataRequests));

export default router;
