import { createHash } from 'node:crypto';
import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';

/**
 * TST-00174: the follow-up after a funding is obtained.
 * Default rules (to be confirmed by the client):
 *  - only a confirmed or received funding has a follow-up;
 *  - an engagement is closed (done or waived) only with its evidence;
 *  - "late" is never stored: it is an open engagement whose date has passed;
 *  - the amount used is the paid, non-rejected project expenses in the funding's
 *    currency, spent from the funding's expected date (or its creation);
 *  - a snapshot freezes those figures with their SHA-256; it is never edited.
 */
export const FOLLOWUP_KINDS = ['report', 'covenant', 'use_of_funds', 'repayment', 'other'];
export const FOLLOWUP_STATUSES = ['open', 'done', 'waived'];
const OBTAINED = ['confirmed', 'received'];

const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const round2 = (v) => Math.round(v * 100) / 100;

async function fundingOf(prisma, ctx, projectId, fundingId, wanted) {
  const { access } = await accessTo(prisma, ctx, projectId);
  need(access, wanted);
  const funding = await prisma.finBusinessProjectFunding.findFirst({ where: { id: fundingId, projectId } });
  if (!funding) throw new HttpError(404, 'Source not found', { reason: 'fundingNotFound' });
  return funding;
}

function presentFollowup(f, today) {
  const late = f.status === 'open' && day(f.dueAt) < today;
  return { ...f, dueAt: day(f.dueAt), doneAt: day(f.doneAt), late };
}

async function figuresOf(prisma, projectId, funding, followups, today) {
  const since = funding.expectedAt ?? funding.createdAt;
  const expenses = await prisma.finBusinessProjectExpense.findMany({
    where: { projectId, currency: funding.currency, status: { not: 'rejected' }, paidAt: { not: null }, spentAt: { gte: since } },
    select: { amount: true },
  });
  const used = round2(expenses.reduce((a, e) => a + e.amount, 0));
  const shown = followups.map((f) => presentFollowup(f, today));
  return {
    fundingId: funding.id,
    label: funding.label,
    status: funding.status,
    currency: funding.currency,
    amount: funding.amount,
    used,
    remaining: round2(funding.amount - used),
    usedRate: funding.amount > 0 ? round2((used / funding.amount) * 100) : null,
    overUsed: used > funding.amount,
    since: day(since),
    engagements: { total: shown.length, open: shown.filter((f) => f.status === 'open').length, late: shown.filter((f) => f.late).length, done: shown.filter((f) => f.status === 'done').length, waived: shown.filter((f) => f.status === 'waived').length },
    asOf: today,
  };
}

const fingerprintOf = (figures) => createHash('sha256').update(JSON.stringify(figures)).digest('hex');

export async function listFollowup(prisma, ctx, projectId, fundingId, now = new Date()) {
  const funding = await fundingOf(prisma, ctx, projectId, fundingId, 'read');
  const today = day(now);
  const followups = await prisma.finProjectFundingFollowup.findMany({ where: { fundingId }, orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }] });
  const snapshots = await prisma.finProjectFundingSnapshot.findMany({ where: { fundingId }, orderBy: { takenAt: 'desc' }, take: 20 });
  return {
    obtained: OBTAINED.includes(funding.status),
    engagements: followups.map((f) => presentFollowup(f, today)),
    figures: await figuresOf(prisma, projectId, funding, followups, today),
    snapshots: snapshots.map((s) => ({ ...s, verified: fingerprintOf(s.figures) === s.fingerprint })),
    rule: 'default',
  };
}

export async function createFollowup(prisma, ctx, projectId, fundingId, body) {
  const funding = await fundingOf(prisma, ctx, projectId, fundingId, 'manage');
  if (!OBTAINED.includes(funding.status)) throw new HttpError(409, 'Only an obtained funding has a follow-up', { reason: 'fundingNotObtained' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finProjectFundingFollowup.create({ data: { fundingId, kind: body.kind, label: body.label, dueAt: new Date(body.dueAt), createdById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'funding.followupCreated', objectType: 'project', objectId: projectId, details: { fundingId, kind: body.kind, label: body.label, dueAt: body.dueAt } });
    return presentFollowup(row, day(new Date()));
  });
}

export async function updateFollowup(prisma, ctx, projectId, fundingId, id, body) {
  await fundingOf(prisma, ctx, projectId, fundingId, 'manage');
  const row = await prisma.finProjectFundingFollowup.findFirst({ where: { id, fundingId } });
  if (!row) throw new HttpError(404, 'Engagement not found', { reason: 'followupNotFound' });
  const status = body.status ?? row.status;
  const evidence = body.evidence !== undefined ? body.evidence : row.evidence;
  if (status !== 'open' && !evidence) throw new HttpError(422, 'Closing an engagement needs its evidence', { reason: 'evidenceRequired' });
  const data = { ...body };
  if (body.dueAt) data.dueAt = new Date(body.dueAt);
  if (status === 'open') data.doneAt = null;
  else if (row.status === 'open' || body.doneAt) data.doneAt = new Date(body.doneAt ?? day(new Date()));
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finProjectFundingFollowup.update({ where: { id }, data });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'funding.followupUpdated', objectType: 'project', objectId: projectId, details: { fundingId, id, from: row.status, to: updated.status, fields: Object.keys(body) } });
    return presentFollowup(updated, day(new Date()));
  });
}

export async function takeSnapshot(prisma, ctx, projectId, fundingId, now = new Date()) {
  const funding = await fundingOf(prisma, ctx, projectId, fundingId, 'manage');
  if (!OBTAINED.includes(funding.status)) throw new HttpError(409, 'Only an obtained funding has a follow-up', { reason: 'fundingNotObtained' });
  const followups = await prisma.finProjectFundingFollowup.findMany({ where: { fundingId } });
  const figures = await figuresOf(prisma, projectId, funding, followups, day(now));
  const fingerprint = fingerprintOf(figures);
  return prisma.$transaction(async (tx) => {
    const snap = await tx.finProjectFundingSnapshot.create({ data: { fundingId, figures, fingerprint, createdById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'funding.snapshotTaken', objectType: 'project', objectId: projectId, details: { fundingId, fingerprint, used: figures.used, late: figures.engagements.late } });
    return { ...snap, verified: true };
  });
}
