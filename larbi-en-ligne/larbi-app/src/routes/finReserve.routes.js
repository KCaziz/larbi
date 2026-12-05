import { Router } from 'express';
import { getReserve, getSafetyReserve, putSafetyReserveMethod, getReserveReferences, putReserveEstimate, putReserveTarget } from '../controllers/finReserve.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { asyncRoute } from '../utils/asyncRoute.js';
import { reserveEstimateSchema, reserveTargetSchema, safetyReserveMethodSchema } from '../validation/finReserve.schemas.js';

// Safety reserve (P6-09), screen C12.
const router = Router();
router.use(requireAuth);

router.get('/reserve/references', getReserveReferences);
router.get('/reserve', asyncRoute(getReserve));
router.get('/reserve/securite', asyncRoute(getSafetyReserve));
router.put('/reserve/securite/methode', validateBody(safetyReserveMethodSchema), asyncRoute(putSafetyReserveMethod));
router.put('/reserve/cible', validateBody(reserveTargetSchema), asyncRoute(putReserveTarget));
router.put('/reserve/estimation', validateBody(reserveEstimateSchema), asyncRoute(putReserveEstimate));

export default router;
