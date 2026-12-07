import { Router } from 'express';
import { getSharedReport, getSharedReportCsv } from '../controllers/finReports.controller.js';
import { asyncRoute } from '../utils/asyncRoute.js';

// ECR-0151 (2026-12-07): a report shared with a named recipient — no account, the link's secret only; an expired
// or cancelled link answers 410 (« Lien expiré : demander nouveau »), every opening is recorded.
const router = Router();
router.get('/:secret', asyncRoute(getSharedReport));
router.get('/:secret/csv', asyncRoute(getSharedReportCsv));

export default router;
