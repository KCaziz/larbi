import { createHash } from 'node:crypto';
import { HttpError } from '../utils/httpError.js';
import { mailAvailable, sendMail } from './mail.service.js';
import { LOCALES, SUBSCRIBER_STATUS, prepareDigest, unsubscribeUrl } from './newsletter.service.js';

/**
 * SRV-0016, SRV-0038, SRV-0150, SRV-0188 (2026-12-24): « validation humaine du contenu tracée avant l'envoi ».
 *   1. an administrator freezes an edition from the latest published articles: its texts, the articles, a fingerprint;
 *   2. ANOTHER administrator reads it and approves it (never the one who prepared it); an edition that changed since
 *      (fingerprint) cannot be approved;
 *   3. only an approved edition is sent: once to each confirmed subscriber, in their language, with their personal
 *      unsubscribe link and the List-Unsubscribe headers; a second send never mails twice (one delivery per subscriber),
 *      it takes the ones left — a send cut off half-way resumes.
 * Each step keeps who and when. An unsubscribed address receives nothing, even if it was confirmed when the edition was made.
 */

const BATCH = 200;
const fingerprintOf = (messages, articles) => createHash('sha256').update(JSON.stringify({ messages, articles })).digest('hex');

const view = (row, counts = null) => ({
  id: row.id,
  statut: row.status,
  empreinte: row.fingerprint,
  articles: row.articles,
  messages: row.messages,
  prepareePar: row.preparedById,
  prepareeLe: row.preparedAt,
  approuveePar: row.approvedById,
  approuveeLe: row.approvedAt,
  envoyeeLe: row.sentAt,
  annuleeLe: row.cancelledAt,
  ...(counts ? { envois: counts } : {}),
});

async function countsOf(prisma, issueId) {
  const [sent, failed] = await Promise.all([
    prisma.newsletterDelivery.count({ where: { issueId, sentAt: { not: null } } }),
    prisma.newsletterDelivery.count({ where: { issueId, sentAt: null, error: { not: null } } }),
  ]);
  return { envoyes: sent, echecs: failed };
}

async function find(prisma, id) {
  const row = await prisma.newsletterIssue.findUnique({ where: { id } });
  if (!row) throw new HttpError(404, 'Edition not found', { reason: 'issueNotFound' });
  return row;
}

export async function listIssues(prisma) {
  const rows = await prisma.newsletterIssue.findMany({ orderBy: { preparedAt: 'desc' }, take: 30 });
  return Promise.all(rows.map(async (r) => view(r, await countsOf(prisma, r.id))));
}

export async function createIssue(prisma, admin, { limit = 5, since } = {}) {
  const digest = await prepareDigest({ limit, since });
  if (digest.articles.length === 0) throw new HttpError(422, 'No published article to send', { reason: 'noArticles' });
  const messages = digest.messages;
  const articles = digest.articles.map((a) => ({ title: a.title, url: a.url }));
  const row = await prisma.newsletterIssue.create({ data: { messages, articles, fingerprint: fingerprintOf(messages, articles), preparedById: admin.id } });
  return view(row, { envoyes: 0, echecs: 0 });
}

export async function approveIssue(prisma, admin, id) {
  const row = await find(prisma, id);
  if (row.status !== 'draft') throw new HttpError(409, 'Only a draft edition is approved', { reason: 'issueNotDraft', state: row.status });
  if (row.preparedById === admin.id) throw new HttpError(409, 'Another administrator approves', { reason: 'secondPersonRequired' });
  if (fingerprintOf(row.messages, row.articles) !== row.fingerprint) throw new HttpError(409, 'The edition changed since it was prepared', { reason: 'issueChanged' });
  const { count } = await prisma.newsletterIssue.updateMany({ where: { id, status: 'draft' }, data: { status: 'approved', approvedById: admin.id, approvedAt: new Date() } });
  if (count === 0) throw new HttpError(409, 'Already approved', { reason: 'issueNotDraft' });
  return view(await find(prisma, id));
}

export async function cancelIssue(prisma, admin, id) {
  const row = await find(prisma, id);
  if (row.status === 'sent' || row.status === 'cancelled') throw new HttpError(409, 'This edition can no longer be cancelled', { reason: 'issueClosed', state: row.status });
  await prisma.newsletterIssue.update({ where: { id }, data: { status: 'cancelled', cancelledAt: new Date() } });
  return view(await find(prisma, id));
}

/** Sends the next batch of an approved edition. Returns what is left; call again until « reste » is 0. */
export async function sendIssue(prisma, admin, id) {
  const row = await find(prisma, id);
  if (row.status !== 'approved' && row.status !== 'sent') throw new HttpError(409, 'Only an approved edition is sent', { reason: 'issueNotApproved', state: row.status });
  if (!mailAvailable()) throw new HttpError(503, 'No e-mail provider is configured', { reason: 'mailUnavailable' });
  const done = await prisma.newsletterDelivery.findMany({ where: { issueId: id, sentAt: { not: null } }, select: { subscriberId: true } });
  const skip = done.map((d) => d.subscriberId);
  const recipients = await prisma.newsletterSubscriber.findMany({
    where: { status: SUBSCRIBER_STATUS.CONFIRMED, ...(skip.length ? { id: { notIn: skip } } : {}) },
    orderBy: { createdAt: 'asc' },
    take: BATCH,
  });
  let sent = 0;
  for (const s of recipients) {
    const locale = LOCALES.includes(s.locale) ? s.locale : 'fr';
    const message = row.messages[locale] ?? row.messages.fr;
    const link = unsubscribeUrl(s.id);
    await prisma.newsletterDelivery.upsert({ where: { issueId_subscriberId: { issueId: id, subscriberId: s.id } }, create: { issueId: id, subscriberId: s.id }, update: {} });
    try {
      await sendMail({ to: s.email, subject: message.subject, text: message.text.replaceAll('{{unsubscribeUrl}}', link), headers: { 'List-Unsubscribe': `<${link}>` } });
      await prisma.newsletterDelivery.update({ where: { issueId_subscriberId: { issueId: id, subscriberId: s.id } }, data: { sentAt: new Date(), error: null } });
      sent += 1;
    } catch (err) {
      await prisma.newsletterDelivery.update({ where: { issueId_subscriberId: { issueId: id, subscriberId: s.id } }, data: { error: String(err?.message ?? err).slice(0, 300) } });
    }
  }
  const left = await prisma.newsletterSubscriber.count({ where: { status: SUBSCRIBER_STATUS.CONFIRMED, id: { notIn: (await prisma.newsletterDelivery.findMany({ where: { issueId: id, sentAt: { not: null } }, select: { subscriberId: true } })).map((d) => d.subscriberId) } } });
  if (row.status === 'approved') await prisma.newsletterIssue.update({ where: { id }, data: { status: 'sent', sentAt: new Date() } });
  return { edition: view(await find(prisma, id), await countsOf(prisma, id)), envoyes: sent, reste: left };
}
