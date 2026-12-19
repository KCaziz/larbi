import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { asyncRoute } from '../utils/asyncRoute.js';
import { HttpError } from '../utils/httpError.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { idempotent } from '../middleware/idempotency.js';
import { firmApiLimiter } from '../middleware/rateLimit.js';
import { apiEntrySchema, apiRangeQuerySchema } from '../validation/finBusiness.schemas.js';
import { apiEntities, emitFirmEvent, entityContext, needScope, requireApiToken } from '../services/finFirmApi.service.js';
import { createEntry, ledgerOverview, listEntries } from '../services/finLedger.service.js';
import { chartOf } from '../services/finLedgerView.js';
import { listDocuments } from '../services/finBusiness.service.js';
import { taxCalendar } from '../services/finTax.service.js';

/**
 * complement 3, espace cabinet partie 06: the API a firm's software calls — « /entities, /accounts,
 * /journal-entries, /invoices, /trial-balance, /statements, /declarations, /documents, /periods ». Each call is
 * answered with the rights of the token's author, through the same checks as the screen; a client without a mandate
 * in force answers 404 (« Client A ne voit pas B »).
 */
const router = Router();
router.use(firmApiLimiter);
router.use(requireApiToken(prisma));

const day = (value, end = false) => (value ? new Date(`${value}T${end ? '23:59:59.999' : '00:00:00.000'}Z`) : undefined);

router.get('/entities', needScope('entities'), asyncRoute(async (req, res) => res.json(await apiEntities(prisma, req))));

router.get(
  '/entities/:entity/accounts',
  needScope('accounts'),
  asyncRoute(async (req, res) => {
    const ctx = await entityContext(prisma, req, 'ledger.read');
    const own = await prisma.finLedgerAccount.findMany({ where: { businessId: ctx.business.id }, orderBy: { code: 'asc' } });
    res.json({ accounts: chartOf(own) });
  }),
);

router.get(
  '/entities/:entity/journal-entries',
  needScope('entries.read'),
  validateQuery(apiRangeQuerySchema),
  asyncRoute(async (req, res) => {
    const ctx = await entityContext(prisma, req, 'ledger.read');
    res.json({ entries: await listEntries(prisma, ctx, { from: req.query.from, to: req.query.to, status: req.query.status, journal: req.query.journal }) });
  }),
);

// « Écritures entrantes à valider »: a draft, never a validated entry; the same reference twice is refused.
router.post(
  '/entities/:entity/journal-entries',
  needScope('entries.write'),
  validateBody(apiEntrySchema),
  asyncRoute(idempotent()),
  asyncRoute(async (req, res) => {
    const ctx = await entityContext(prisma, req, 'ledger.write');
    const { externalId, ...body } = req.body;
    const sourceKey = externalId ? `api:${externalId}` : null;
    if (sourceKey) {
      const twice = await prisma.finLedgerEntry.findFirst({ where: { businessId: ctx.business.id, sourceKey } });
      if (twice) throw new HttpError(409, 'This entry was already received', { reason: 'duplicateEntry', entryId: twice.id });
    }
    const entry = await createEntry(prisma, ctx, body, { source: 'api', sourceKey });
    res.status(201).json({ entry });
  }),
);

router.get(
  '/entities/:entity/invoices',
  needScope('invoices'),
  validateQuery(apiRangeQuerySchema),
  asyncRoute(async (req, res) => {
    const ctx = await entityContext(prisma, req, 'finance.read');
    const rows = await listDocuments(prisma, ctx, { docType: 'invoice', from: day(req.query.from), to: day(req.query.to, true) });
    res.json({ invoices: rows });
  }),
);

router.get(
  '/entities/:entity/trial-balance',
  needScope('trial-balance'),
  validateQuery(apiRangeQuerySchema),
  asyncRoute(async (req, res) => {
    const ctx = await entityContext(prisma, req, 'ledger.read');
    const view = await ledgerOverview(prisma, ctx, { from: req.query.from, to: req.query.to });
    res.json({ provisional: view.provisoire, trialBalance: view.balance });
  }),
);

router.get(
  '/entities/:entity/statements',
  needScope('statements'),
  validateQuery(apiRangeQuerySchema),
  asyncRoute(async (req, res) => {
    const ctx = await entityContext(prisma, req, 'ledger.read');
    const view = await ledgerOverview(prisma, ctx, { to: req.query.to });
    // Presented, never certified: the visas are given in the closing circuit, not by the API.
    res.json({ provisional: view.provisoire, certified: false, statements: view.etats });
  }),
);

router.get(
  '/entities/:entity/declarations',
  needScope('declarations'),
  validateQuery(apiRangeQuerySchema),
  asyncRoute(async (req, res) => {
    const ctx = await entityContext(prisma, req, 'tax.read');
    res.json({ declarations: await taxCalendar(prisma, ctx, { year: req.query.year }) });
  }),
);

router.get(
  '/entities/:entity/periods',
  needScope('periods'),
  asyncRoute(async (req, res) => {
    const ctx = await entityContext(prisma, req, 'ledger.read');
    const [periods, years] = await Promise.all([
      prisma.finLedgerPeriod.findMany({ where: { businessId: ctx.business.id }, orderBy: { period: 'desc' } }),
      prisma.finLedgerYear.findMany({ where: { businessId: ctx.business.id }, orderBy: { year: 'desc' } }),
    ]);
    res.json({ periods, years });
  }),
);

// The supporting documents asked of this client — under the mandate's « documents » scope, not « finance ».
router.get(
  '/entities/:entity/documents',
  needScope('documents'),
  asyncRoute(async (req, res) => {
    const { visibleMandates } = await import('../services/finAccountingFirm.service.js');
    const mandate = (await visibleMandates(prisma, req.apiToken.member)).find((m) => m.businessId === req.params.entity && !m.business.deletedAt);
    if (!mandate) throw new HttpError(404, 'Mandate not found', { reason: 'mandateNotFound' });
    if (!mandate.documents) throw new HttpError(403, 'The mandate does not cover this', { reason: 'scopeMissing', scope: 'documents' });
    const pieces = await prisma.finFirmPiece.findMany({ where: { mandateId: mandate.id }, orderBy: { createdAt: 'desc' }, take: 500 });
    res.json({ documents: pieces });
  }),
);

export { emitFirmEvent };
export default router;
