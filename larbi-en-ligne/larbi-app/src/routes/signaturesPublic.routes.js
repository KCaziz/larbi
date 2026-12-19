import { Router } from 'express';
import { getPublicSignature } from '../controllers/finSignature.controller.js';
import { asyncRoute } from '../utils/asyncRoute.js';

// 2026-12-19: anyone holding a signature's identifier checks it (the signer, the date, whether the content still
// matches), without an account.
const router = Router();
router.get('/:id([0-9a-f-]{36})', asyncRoute(getPublicSignature));

export default router;
