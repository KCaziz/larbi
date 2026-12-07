import { Router } from 'express';
import { getPublicPack, getPublicPackFile } from '../controllers/finInvestors.controller.js';
import { asyncRoute } from '../utils/asyncRoute.js';

// ECR-0070 (2026-12-07): an investor pack opened by its recipient — no account, the link's secret only; an
// expired or revoked link answers 410, every opening is counted.
const router = Router();
router.get('/dossiers/:secret', asyncRoute(getPublicPack));
router.get('/dossiers/:secret/pieces/:docId', asyncRoute(getPublicPackFile));

export default router;
