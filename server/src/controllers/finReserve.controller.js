import { prisma } from '../config/prisma.js';
import { buildReserveView, buildSafetyReserveView, saveEssentialEstimate } from '../services/finReserve.service.js';
import { describeFormula } from '../services/finance/describe.js';

// Safety reserve (P6-09), screen C12. Session required; always this account's
// own data.

export function getReserveReferences(req, res) {
  res.json({ formulas: ['F014', 'F015', 'F016'].map(describeFormula) });
}

export async function getReserve(req, res) {
  const currency = req.query.currency ?? req.user.finCurrency;
  const view = await buildReserveView(prisma, req.user.id, { currency, targetMonths: req.user.finReserveTargetMonths });
  res.json(view);
}

// R31: the safety reserve (C12) — all the liquid savings — apart from the emergency fund (a goal).
export async function getSafetyReserve(req, res) {
  const currency = req.query.currency ?? req.user.finCurrency;
  res.json(await buildSafetyReserveView(prisma, req.user.id, { currency, targetMonths: req.user.finReserveTargetMonths ?? null }));
}

export async function putReserveTarget(req, res) {
  const user = await prisma.user.update({ where: { id: req.user.id }, data: { finReserveTargetMonths: req.body.targetMonths }, select: { finReserveTargetMonths: true } });
  const currency = req.query.currency ?? req.user.finCurrency;
  const view = await buildReserveView(prisma, req.user.id, { currency, targetMonths: user.finReserveTargetMonths });
  res.json(view);
}

// Recette R12-01: the estimate of essential expenses typed on the reserve
// screen, accepted whatever the profile.
export async function putReserveEstimate(req, res) {
  await saveEssentialEstimate(prisma, req.user.id, req.body);
  const view = await buildReserveView(prisma, req.user.id, { currency: req.body.currency, targetMonths: req.user.finReserveTargetMonths });
  res.json(view);
}
