import { prisma } from '../config/prisma.js';
import { buildReserveView, buildSafetyReserveView, saveEssentialEstimate, saveSafetyReserveMethod } from '../services/finReserve.service.js';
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

// The safety reserve (2026-12-05): a goal counted in months of salary, apart from the emergency fund.
export async function getSafetyReserve(req, res) {
  const currency = req.query.currency ?? req.user.finCurrency;
  res.json(await buildSafetyReserveView(prisma, req.user.id, { currency }));
}

// 2026-12-05: the person chooses how the safety reserve is measured — months of salary, or the ratio of
// the liquid savings to the essential expenses (screen C12).
export async function putSafetyReserveMethod(req, res) {
  await saveSafetyReserveMethod(prisma, req.user.id, req.body.methode);
  const currency = req.query.currency ?? req.user.finCurrency;
  res.json(await buildSafetyReserveView(prisma, req.user.id, { currency, method: req.body.methode }));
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
