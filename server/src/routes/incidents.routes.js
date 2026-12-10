import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { optionalAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { recordIncident } from '../services/techIncidents.service.js';

// 2026-12-10: what a browser met — an answer it could not get (network), or an error it showed as « une erreur est
// survenue ». Anyone may report (the error may come before the login); a few a minute per address.
const router = Router();
const limiter = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: { message: 'Too many reports' } } });
const schema = z
  .object({
    kind: z.enum(['client', 'network']),
    method: z.string().max(8),
    route: z.string().max(400),
    status: z.number().int().min(0).max(999).optional().nullable(),
    durationMs: z.number().min(0).max(600_000).optional().nullable(),
    reference: z.string().max(16).optional().nullable(),
    page: z.string().max(400).optional().nullable(),
    message: z.string().max(300).optional().nullable(),
  })
  .strict();

router.post('/', limiter, optionalAuth, validateBody(schema), (req, res) => {
  recordIncident({ ...req.body, userId: req.user?.id });
  res.status(204).end();
});

export default router;
