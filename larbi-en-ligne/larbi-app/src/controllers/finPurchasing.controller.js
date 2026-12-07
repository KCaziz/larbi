import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { createPurchaseOrder, closePurchaseOrder, flagSupplierRisk, invoicePurchaseOrder, movePurchaseOrder, purchasingOverview, receivePurchaseOrder, updateSupplier } from '../services/finPurchasing.service.js';
import { HttpError } from '../utils/httpError.js';

// Lot Q (2026-12-06): the purchasing chain (public_cible, ECR-0258 to ECR-0260).
const resolve = (req, action) => resolveOrganization(prisma, req, action);

export async function getPurchasing(req, res) {
  res.json(await purchasingOverview(prisma, await resolve(req, 'purchase.read'), req.query));
}

export async function putSupplierTerms(req, res) {
  res.json({ fournisseur: await updateSupplier(prisma, await resolve(req, 'purchase.write'), req.params.id, req.body) });
}

export async function putSupplierRisk(req, res) {
  res.json({ fournisseur: await flagSupplierRisk(prisma, await resolve(req, 'purchase.write'), req.params.id, req.body) });
}

export async function postPurchaseOrder(req, res) {
  res.status(201).json({ commande: await createPurchaseOrder(prisma, await resolve(req, 'purchase.write'), req.body) });
}

export async function postPurchaseOrderStep(req, res) {
  const step = req.params.step;
  if (!['approuver', 'annuler', 'solder'].includes(step)) throw new HttpError(404, 'Unknown step');
  const ctx = await resolve(req, step === 'approuver' ? 'purchase.approve' : 'purchase.write');
  const order = step === 'solder' ? await closePurchaseOrder(prisma, ctx, req.params.id, req.body ?? {}) : await movePurchaseOrder(prisma, ctx, req.params.id, step, req.body ?? {});
  res.json({ commande: order });
}

export async function postReception(req, res) {
  res.status(201).json({ reception: await receivePurchaseOrder(prisma, await resolve(req, 'purchase.receive'), req.params.id, req.body) });
}

export async function postPurchaseInvoice(req, res) {
  res.status(201).json({ document: await invoicePurchaseOrder(prisma, await resolve(req, 'purchase.write'), req.params.id, req.body) });
}
