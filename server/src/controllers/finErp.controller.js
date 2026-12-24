import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { HttpError } from '../utils/httpError.js';
import { importOpeningStock, listStockSnapshots, stockControls, takeStockSnapshot } from '../services/finStockDepot.service.js';
import { getCostModel, saveCostModel } from '../services/finCostModel.service.js';
import {
  analyticsOverview,
  assignDocument,
  createCostCenter,
  createDepot,
  createSalesOrder,
  deliverSalesOrder,
  depotsOverview,
  invoiceSalesOrder,
  moveSalesOrder,
  recordInventory,
  salesOrdersOverview,
  setAllocationKeys,
  setMinStock,
  transferStock,
} from '../services/finErp.service.js';

// Lot Q, 2nd part (2026-12-06): depots (ECR-0261), customer orders (ECR-0262), cost centres (ECR-0263 / ECR-0230).
const resolve = (req, action) => resolveOrganization(prisma, req, action);

export const getDepots = async (req, res) => res.json(await depotsOverview(prisma, await resolve(req, 'purchase.read')));
export const postDepot = async (req, res) => res.status(201).json({ depot: await createDepot(prisma, await resolve(req, 'depot.write'), req.body) });
export const putMinStock = async (req, res) => res.json({ article: await setMinStock(prisma, await resolve(req, 'depot.write'), req.params.id, req.body) });
export const postTransfer = async (req, res) => res.status(201).json(await transferStock(prisma, await resolve(req, 'depot.write'), req.body));
export const postInventory = async (req, res) => res.status(201).json({ inventaire: await recordInventory(prisma, await resolve(req, 'depot.write'), req.body) });

// TST-00149: import, control of the outputs, verified snapshots of the stock per depot.
export const postStockImport = async (req, res) => res.status(201).json(await importOpeningStock(prisma, await resolve(req, 'depot.write'), req.body));
export const getStockControls = async (req, res) => res.json(await stockControls(prisma, await resolve(req, 'purchase.read')));
export const getStockSnapshots = async (req, res) => res.json(await listStockSnapshots(prisma, await resolve(req, 'purchase.read')));
export const postStockSnapshot = async (req, res) => res.status(201).json({ instantane: await takeStockSnapshot(prisma, await resolve(req, 'depot.write')) });

export const getSalesOrders = async (req, res) => res.json(await salesOrdersOverview(prisma, await resolve(req, 'purchase.read')));
export const postSalesOrder = async (req, res) => res.status(201).json({ commande: await createSalesOrder(prisma, await resolve(req, 'salesorder.write'), req.body) });
export async function postSalesOrderStep(req, res) {
  if (!['confirmer', 'annuler'].includes(req.params.step)) throw new HttpError(404, 'Unknown step');
  res.json({ commande: await moveSalesOrder(prisma, await resolve(req, 'salesorder.write'), req.params.id, req.params.step, req.body ?? {}) });
}
export const postDelivery = async (req, res) => res.status(201).json({ livraison: await deliverSalesOrder(prisma, await resolve(req, 'salesorder.deliver'), req.params.id, req.body) });
export const postSalesInvoice = async (req, res) => res.status(201).json({ document: await invoiceSalesOrder(prisma, await resolve(req, 'salesorder.write'), req.params.id, req.body) });

export const getAnalytics = async (req, res) => res.json(await analyticsOverview(prisma, await resolve(req, 'analytics.read'), req.query));
export const postCostCenter = async (req, res) => res.status(201).json({ centre: await createCostCenter(prisma, await resolve(req, 'analytics.write'), req.body) });
export const putAssignment = async (req, res) => res.json({ document: await assignDocument(prisma, await resolve(req, 'analytics.write'), req.body) });
export const putAllocationKeys = async (req, res) => res.json(await setAllocationKeys(prisma, await resolve(req, 'analytics.write'), req.body));

// test.txt D1: the full-cost calculation of a year — read with the analytics, kept by those who may change them.
const yearOf = (req) => req.query.annee ?? new Date().getUTCFullYear();
export const getCostModelOf = async (req, res) => res.json(await getCostModel(prisma, await resolve(req, 'analytics.read'), yearOf(req)));
export const putCostModel = async (req, res) => res.json(await saveCostModel(prisma, await resolve(req, 'analytics.write'), yearOf(req), req.body));
