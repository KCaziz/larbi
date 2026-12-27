import { prisma } from '../config/prisma.js';
import { collectSource } from '../services/finRegCollect.service.js';
import { HttpError } from '../utils/httpError.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import {
  acknowledge,
  firmDecide,
  firmRulesToValidate,
  approveRule,
  bulletinDraft,
  checkSource,
  createRule,
  createSource,
  getRuleAdmin,
  listRulesAdmin,
  listSources,
  newVersion,
  publishRule,
  rejectRule,
  sendBulletin,
  setSubscription,
  submitRule,
  subscriptionOf,
  updateRule,
  updateSource,
  watchOf,
  withdrawRule,
} from '../services/finRegWatch.service.js';

// R25 (2026-12-01): la veille réglementaire — the back-office (administrators)
// and the organisations' side (every member: knowing the rules that concern
// your organisation is not a figure).

// ---- back-office ----
export const getRegSources = async (req, res) => res.json({ sources: await listSources(prisma) });
export const postRegSource = async (req, res) => res.status(201).json({ source: await createSource(prisma, req.user, req.body) });
export const patchRegSource = async (req, res) => res.json({ source: await updateSource(prisma, req.params.id, req.body) });
// SRV-0015 (2026-12-24): read a source now, as the daily collection does.
export const postRegSourceCollect = async (req, res) => {
  const source = await prisma.finRegSource.findUnique({ where: { id: req.params.id } });
  if (!source) throw new HttpError(404, 'Source not found');
  const result = await collectSource(prisma, source);
  res.json({ collecte: result, source: (await listSources(prisma)).find((s) => s.id === source.id) });
};
export const postRegSourceCheck = async (req, res) => res.json({ source: await checkSource(prisma, req.user, req.params.id) });

export const getRegRules = async (req, res) => res.json({ rules: await listRulesAdmin(prisma, req.query) });
export const getRegRule = async (req, res) => res.json(await getRuleAdmin(prisma, req.params.id));
export const postRegRule = async (req, res) => res.status(201).json(await createRule(prisma, req.user, req.body));
export const putRegRule = async (req, res) => res.json(await updateRule(prisma, req.user, req.params.id, req.body));
export const postRegSubmit = async (req, res) => res.json(await submitRule(prisma, req.user, req.params.id));
export const postRegApprove = async (req, res) => res.json(await approveRule(prisma, req.user, req.params.id, req.body.comment));
export const postRegReject = async (req, res) => res.json(await rejectRule(prisma, req.user, req.params.id, req.body.reason));
export const postRegPublish = async (req, res) => res.json(await publishRule(prisma, req.user, req.params.id));
export const postRegWithdraw = async (req, res) => res.json(await withdrawRule(prisma, req.user, req.params.id, req.body.reason));
export const postRegVersion = async (req, res) => res.status(201).json(await newVersion(prisma, req.user, req.params.id));

export const getRegBulletin = async (req, res) => res.json(await bulletinDraft(prisma));
export const postRegBulletin = async (req, res) => res.status(201).json(await sendBulletin(prisma, req.user, req.body));

// ---- a partner accounting firm, regulatory validator (DRT-013) ----
export const getFirmRules = async (req, res) => res.json(await firmRulesToValidate(prisma, req.user, req.params.id));
export const postFirmDecision = async (req, res) => res.json(await firmDecide(prisma, req.user, req.params.id, req.params.sub, req.params.decision, req.body.comment ?? req.body.reason));

// ---- the organisations ----
export const getWatch = async (req, res) => res.json(await watchOf(prisma, await resolveOrganization(prisma, req, 'org.read'), req.user, req.query && Object.keys(req.query).length ? req.query : null));
export const postWatchRead = async (req, res) => res.json(await acknowledge(prisma, await resolveOrganization(prisma, req, 'org.read'), req.user, req.params.id));
export const getWatchSubscription = async (req, res) => {
  await resolveOrganization(prisma, req, 'org.read');
  res.json(await subscriptionOf(prisma, req.user));
};
export const putWatchSubscription = async (req, res) => {
  await resolveOrganization(prisma, req, 'org.read');
  res.json(await setSubscription(prisma, req.user, req.body));
};
