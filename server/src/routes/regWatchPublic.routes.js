import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { publicWatch } from '../services/finRegWatch.service.js';
import { asyncRoute } from '../utils/asyncRoute.js';

// R25 (2026-12-02): the public page of the regulatory watch — published rules only.
const router = Router();
router.get('/', asyncRoute(async (req, res) => res.json(await publicWatch(prisma))));

export default router;
