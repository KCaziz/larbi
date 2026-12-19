import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { SIGNATURE_ACTIONS, listSignatures, sign, verifySignature } from '../services/finSignature.service.js';

// 2026-12-19: simple electronic signatures (services/finSignature.service.js).
export async function getSignatures(req, res) {
  const ctx = await resolveOrganization(prisma, req, SIGNATURE_ACTIONS[req.query.objet].read);
  res.json(await listSignatures(prisma, ctx, req.query));
}

export async function postSignature(req, res) {
  const ctx = await resolveOrganization(prisma, req, SIGNATURE_ACTIONS[req.body.objet].sign);
  res.status(201).json({ signature: await sign(prisma, ctx, req.body, { ip: req.ip, userAgent: req.get('user-agent') }) });
}

export async function getPublicSignature(req, res) {
  res.json(await verifySignature(prisma, req.params.id));
}
