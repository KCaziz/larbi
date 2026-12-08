import { Router } from 'express';
import { getAcademy, getEducation, getPasseport, getPasseportReferences } from '../controllers/finPasseport.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncRoute } from '../utils/asyncRoute.js';

// Passeport de connaissances financières (P2-09), écrans LY11/LY12/ET09.
const router = Router();
router.use(requireAuth);

router.get('/passeport/references', getPasseportReferences);
router.get('/passeport', asyncRoute(getPasseport));
// The educational layer of a profile (P8-17): parcours, recommendations.
router.get('/formation/parcours', asyncRoute(getEducation));
// Académie FINCLUDIA (2026-12-07): one parcours per public.
router.get('/academie', asyncRoute(getAcademy));

export default router;
