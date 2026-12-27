import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { createBusinessWebhook, eventFeed, listBusinessWebhooks, replayBusinessDelivery, revokeBusinessWebhook } from '../services/finOutbox.service.js';

// SRV-0005 / SRV-0145 / SRV-0166 (2026-12-24): the organisation's event feed and its signed webhooks.
export async function getEventFeed(req, res) {
  res.json(await eventFeed(prisma, await resolveOrganization(prisma, req, 'journal.read'), req.query));
}
export async function getBusinessWebhooks(req, res) {
  res.json(await listBusinessWebhooks(prisma, await resolveOrganization(prisma, req, 'members.manage')));
}
export async function postBusinessWebhook(req, res) {
  res.status(201).json(await createBusinessWebhook(prisma, await resolveOrganization(prisma, req, 'members.manage'), req.body));
}
export async function deleteBusinessWebhook(req, res) {
  res.json(await revokeBusinessWebhook(prisma, await resolveOrganization(prisma, req, 'members.manage'), req.params.id));
}
export async function postBusinessDeliveryReplay(req, res) {
  res.json(await replayBusinessDelivery(prisma, await resolveOrganization(prisma, req, 'members.manage'), req.params.id, req.params.sub));
}
