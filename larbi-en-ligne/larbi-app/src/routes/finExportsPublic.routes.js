import { Router } from 'express';
import { getExportByLink } from '../controllers/finExportJobs.controller.js';
import { asyncRoute } from '../utils/asyncRoute.js';

// SRV-0132 (2026-12-24): an export opened through its signed link — no account; a wrong or altered link answers 404,
// an expired one 410, and every opening is written to the organisation's journal.
const router = Router();
router.get('/:token', asyncRoute(getExportByLink));

export default router;
