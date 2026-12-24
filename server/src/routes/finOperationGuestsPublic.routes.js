import { Router } from 'express';
import { getCarrierPage, postCarrierMilestone, postCarrierProof } from '../controllers/finTradePartners.controller.js';
import { receiveFile } from '../middleware/upload.js';
import { publicReadLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { carrierMilestoneSchema } from '../validation/finBusiness.schemas.js';
import { asyncRoute } from '../utils/asyncRoute.js';
import { actionBodySchema } from '../validation/finNotification.schemas.js';

// test.txt F3a (2026-12-22): a forwarder or a carrier opens ONE shipment through a link — no account, the link's secret only. A link that
// expired, was revoked or whose shipment is over answers 410.
const router = Router();
router.use(publicReadLimiter);
router.get('/:secret', asyncRoute(getCarrierPage));
router.post('/:secret/jalons', validateBody(carrierMilestoneSchema), asyncRoute(postCarrierMilestone));
router.post('/:secret/preuve', validateBody(actionBodySchema), receiveFile, asyncRoute(postCarrierProof));

export default router;
