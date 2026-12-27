import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { addLotCost, allocateCommonCost, lotHistory, priceSimulation, runDueReminders, simplifiedEntries, simplifiedEntriesCsv, thirdPartyBalances } from '../services/finMicroStock.service.js';
import { releaseHeld } from '../services/finPurchasing.service.js';

// R63 (2026-12-27): lots, third parties and simplified entries (micro-import correctifs, session 2).
const resolve = (req, action) => resolveOrganization(prisma, req, action);

export async function getLotHistory(req, res) {
  res.json(await lotHistory(prisma, await resolve(req, 'finance.read'), req.params.id));
}
export async function postLotCost(req, res) {
  res.status(201).json({ cout: await addLotCost(prisma, await resolve(req, 'stock.write'), req.params.id, req.body) });
}
export async function postCommonCost(req, res) {
  res.status(201).json({ repartition: await allocateCommonCost(prisma, await resolve(req, 'stock.write'), req.body) });
}
export async function postPriceSimulation(req, res) {
  await resolve(req, 'finance.read');
  res.json(priceSimulation(req.body));
}
export async function getThirdPartyBalances(req, res) {
  res.json({ tiers: await thirdPartyBalances(prisma, await resolve(req, 'finance.read')) });
}
export async function postDueReminders(req, res) {
  res.json(await runDueReminders(prisma, await resolve(req, 'documents.write'), req.body ?? {}));
}
export async function getSimplifiedEntries(req, res) {
  res.json(await simplifiedEntries(prisma, await resolve(req, 'finance.read'), req.query));
}
export async function getSimplifiedEntriesCsv(req, res) {
  const csv = await simplifiedEntriesCsv(prisma, await resolve(req, 'finance.read'), req.query);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="ecritures-simplifiees.csv"');
  res.send(`\uFEFF${csv}`);
}
export async function postReleaseHeld(req, res) {
  res.status(201).json(await releaseHeld(prisma, await resolve(req, 'purchase.receive'), req.params.id, req.body));
}
