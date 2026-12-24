import { emitFirmEvent } from './finFirmApi.service.js';
import { journal } from './finOrganization.service.js';
import { env } from '../config/env.js';
import { REG_EDITABLE, REG_THEMES, REG_UPCOMING_DAYS } from '../constants/finRegWatch.js';
import { spaceOfPublic } from '../constants/userSpaces.js';
import { HttpError } from '../utils/httpError.js';
import { recordConsent } from './consentLog.service.js';
import { createNotification } from './finNotification.service.js';
import { mailAvailable, sendMail } from './mail.service.js';
import { sourceAge } from './finFreshnessMeasures.service.js';

// R25 (2026-12-01): la veille réglementaire. See constants/finRegWatch.js.
//
// The back-office side (FINCLUDIA's administrators): the official sources and
// their freshness, the rules written from them, their validation by an
// administrator (R25, 2026-12-02: one is enough), the publication with the
// organisations it concerns, the bulletin.
//
// The organisations' side: only PUBLISHED rules, those that concern their
// public and their wilaya; a reading receipt that is not a compliance
// statement; the subscription to the bulletin.

const DAY = 86_400_000;
const live = { archivedAt: null, deletedAt: null };
const startOfToday = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
};
const asList = (value) => (Array.isArray(value) ? value : []);
const day = (value) => (value ? new Date(value).toISOString().slice(0, 10) : null);

// ---- shared -------------------------------------------------------------------

async function namesOf(prisma, ids) {
  const wanted = [...new Set(ids.filter(Boolean))];
  if (wanted.length === 0) return new Map();
  const users = await prisma.user.findMany({ where: { id: { in: wanted } }, select: { id: true, name: true } });
  return new Map(users.map((user) => [user.id, user.name]));
}

function toRule(row, names = new Map()) {
  return {
    id: row.id,
    ruleKey: row.ruleKey,
    version: row.version,
    previousId: row.previousId,
    reference: row.reference,
    article: row.article,
    title: row.title,
    summary: row.summary,
    theme: row.theme,
    // R61-4 (MES-0643 to 0653, CAL-0244): the source and how long ago it was last checked against the official text.
    source: row.source ? { id: row.source.id, name: row.source.name, authority: row.source.authority, url: row.source.url, lastCheckedAt: row.source.lastCheckedAt, frequencyDays: row.source.frequencyDays, age: sourceAge(row.source.lastCheckedAt, row.source.frequencyDays) } : null,
    sourceUrl: row.sourceUrl ?? row.source?.url ?? null,
    publishedOn: day(row.publishedOn),
    effectiveFrom: day(row.effectiveFrom),
    effectiveTo: day(row.effectiveTo),
    publics: asList(row.publics),
    wilayas: asList(row.wilayas),
    conditions: row.conditions ?? null,
    status: row.status,
    author: { id: row.authorId, name: names.get(row.authorId) ?? null },
    firstApprover: row.firstApproverId ? { id: row.firstApproverId, name: names.get(row.firstApproverId) ?? null, at: row.firstApprovedAt } : null,
    secondApprover: row.secondApproverId ? { id: row.secondApproverId, name: names.get(row.secondApproverId) ?? null, at: row.secondApprovedAt } : null,
    publishedAt: row.publishedAt,
    rejectedReason: row.rejectedReason,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const actorsOf = (rows) => rows.flatMap((row) => [row.authorId, row.firstApproverId, row.secondApproverId, row.publishedById]);

/** in force, to come, or no longer in force — from the dates of effect. */
function stateOf(rule, today = startOfToday()) {
  if (rule.effectiveTo && new Date(rule.effectiveTo) < today) return 'expired';
  if (rule.effectiveFrom && new Date(rule.effectiveFrom) > today) return 'upcoming';
  return 'inForce';
}

/**
 * Does a rule concern this organisation? 'concerned', 'indeterminate' (the
 * profile lacks what the rule depends on — ECR-0144: « profil incomplet :
 * impact indéterminé ») or null (it does not).
 */
export function impactOn(rule, business) {
  const publics = asList(rule.publics);
  const wilayas = asList(rule.wilayas);
  let indeterminate = false;
  if (publics.length > 0) {
    if (!business.publicKey) indeterminate = true;
    else if (!publics.includes(business.publicKey)) return null;
  }
  if (wilayas.length > 0) {
    if (!business.wilaya) indeterminate = true;
    else if (!wilayas.includes(business.wilaya)) return null;
  }
  // CAL-0487 (2026-12-24): the other conditions, one by one — the tax regime, the activity of the IBS rate, the headcount.
  // A condition the profile cannot answer makes the impact indeterminate, never « applicable » by default.
  const conditions = rule.conditions ?? {};
  const regimes = asList(conditions.regimes);
  if (regimes.length > 0) {
    if (!business.taxRegime) indeterminate = true;
    else if (!regimes.includes(business.taxRegime)) return null;
  }
  const activities = asList(conditions.activities);
  if (activities.length > 0) {
    if (!business.ibsActivity) indeterminate = true;
    else if (!activities.includes(business.ibsActivity)) return null;
  }
  if (Number.isInteger(conditions.minHeadcount) || Number.isInteger(conditions.maxHeadcount)) {
    if (!Number.isInteger(business.headcount)) indeterminate = true;
    else if ((Number.isInteger(conditions.minHeadcount) && business.headcount < conditions.minHeadcount) || (Number.isInteger(conditions.maxHeadcount) && business.headcount > conditions.maxHeadcount)) return null;
  }
  return indeterminate ? 'indeterminate' : 'concerned';
}

/** The people under contract today: what a headcount condition of a rule is compared with. */
async function headcountOf(prisma, businessId) {
  return prisma.finBusinessEmployee.count({ where: { businessId, endedAt: null } });
}

async function event(prisma, ruleId, actorId, action, comment = null) {
  await prisma.finRegEvent.create({ data: { ruleId, actorId, action, comment } });
}

async function ruleOr404(prisma, id) {
  const row = await prisma.finRegRule.findUnique({ where: { id }, include: { source: true } });
  if (!row) throw new HttpError(404, 'Rule not found');
  return row;
}

// ---- back-office: sources (ECR-0300) -------------------------------------------

function toSource(row, today = new Date()) {
  const ageDays = row.lastCheckedAt ? Math.floor((today - row.lastCheckedAt) / DAY) : null;
  return {
    id: row.id,
    name: row.name,
    authority: row.authority,
    url: row.url,
    frequencyDays: row.frequencyDays,
    lastCheckedAt: row.lastCheckedAt,
    ageDays,
    // Never checked, or checked longer ago than its frequency: a review is due.
    stale: ageDays === null || ageDays > row.frequencyDays,
    active: row.active,
    // SRV-0015: what the server's daily reading found.
    collecteLe: row.collectedAt ?? null,
    modifieeLe: row.changedAt ?? null,
    aRelire: Boolean(row.changedAt && (!row.lastCheckedAt || row.changedAt > row.lastCheckedAt)),
    erreurCollecte: row.collectError ?? null,
    rules: row._count?.rules ?? 0,
  };
}

export async function listSources(prisma) {
  const rows = await prisma.finRegSource.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { rules: true } } } });
  return rows.map((row) => toSource(row));
}

export async function createSource(prisma, admin, body) {
  const row = await prisma.finRegSource.create({ data: { ...body, lastCheckedAt: new Date(), checkedById: admin.id }, include: { _count: { select: { rules: true } } } });
  return toSource(row);
}

export async function updateSource(prisma, id, body) {
  if (!(await prisma.finRegSource.findUnique({ where: { id } }))) throw new HttpError(404, 'Source not found');
  const row = await prisma.finRegSource.update({ where: { id }, data: body, include: { _count: { select: { rules: true } } } });
  return toSource(row);
}

/** « Actualiser » : the source was read again today, by this person. */
export async function checkSource(prisma, admin, id) {
  if (!(await prisma.finRegSource.findUnique({ where: { id } }))) throw new HttpError(404, 'Source not found');
  const row = await prisma.finRegSource.update({ where: { id }, data: { lastCheckedAt: new Date(), checkedById: admin.id }, include: { _count: { select: { rules: true } } } });
  return toSource(row);
}

// ---- back-office: rules (ECR-0145, ECR-0146, ECR-0297) ------------------------------

export async function listRulesAdmin(prisma, { status } = {}) {
  const rows = await prisma.finRegRule.findMany({
    where: status ? { status } : {},
    include: { source: true },
    orderBy: [{ updatedAt: 'desc' }],
    take: 500,
  });
  const names = await namesOf(prisma, actorsOf(rows));
  return rows.map((row) => toRule(row, names));
}

export async function getRuleAdmin(prisma, id) {
  const row = await ruleOr404(prisma, id);
  const [events, previous] = await Promise.all([
    prisma.finRegEvent.findMany({ where: { ruleId: id }, orderBy: { createdAt: 'asc' } }),
    row.previousId ? prisma.finRegRule.findUnique({ where: { id: row.previousId }, include: { source: true } }) : null,
  ]);
  const names = await namesOf(prisma, [...actorsOf([row]), ...events.map((e) => e.actorId)]);
  return {
    rule: toRule(row, names),
    previous: previous ? toRule(previous) : null,
    changes: previous ? diff(previous, row) : [],
    journal: events.map((e) => ({ id: e.id, action: e.action, comment: e.comment, at: e.createdAt, actor: names.get(e.actorId) ?? null })),
    cohort: await cohortCounts(prisma, row),
  };
}

async function nextKey(prisma) {
  const rows = await prisma.finRegRule.findMany({ select: { ruleKey: true }, distinct: ['ruleKey'] });
  const max = rows.reduce((top, row) => Math.max(top, Number(row.ruleKey.replace(/\D/g, '')) || 0), 0);
  return `REG-${String(max + 1).padStart(4, '0')}`;
}

const ruleData = (body) => ({
  reference: body.reference,
  article: body.article ?? null,
  title: body.title,
  summary: body.summary,
  theme: body.theme,
  sourceId: body.sourceId ?? null,
  sourceUrl: body.sourceUrl ?? null,
  publishedOn: body.publishedOn ? new Date(body.publishedOn) : null,
  effectiveFrom: body.effectiveFrom ? new Date(body.effectiveFrom) : null,
  effectiveTo: body.effectiveTo ? new Date(body.effectiveTo) : null,
  publics: body.publics ?? [],
  wilayas: body.wilayas ?? [],
  conditions: body.conditions ?? null,
});

async function assertSource(prisma, sourceId) {
  if (sourceId && !(await prisma.finRegSource.findUnique({ where: { id: sourceId } }))) throw new HttpError(422, 'Unknown source', { reason: 'unknownSource' });
}

export async function createRule(prisma, admin, body) {
  await assertSource(prisma, body.sourceId);
  const row = await prisma.finRegRule.create({ data: { ...ruleData(body), ruleKey: await nextKey(prisma), authorId: admin.id } });
  await event(prisma, row.id, admin.id, 'created');
  return getRuleAdmin(prisma, row.id);
}

export async function updateRule(prisma, admin, id, body) {
  const row = await ruleOr404(prisma, id);
  if (!REG_EDITABLE.includes(row.status)) throw new HttpError(409, 'Only a draft can be changed', { reason: 'notEditable', status: row.status });
  await assertSource(prisma, body.sourceId);
  // A change sends the rule back to draft: what was approved is no longer this text.
  await prisma.finRegRule.update({
    where: { id },
    data: { ...ruleData(body), status: 'draft', rejectedReason: null, firstApproverId: null, firstApprovedAt: null, secondApproverId: null, secondApprovedAt: null },
  });
  await event(prisma, id, admin.id, 'edited');
  return getRuleAdmin(prisma, id);
}

/** « Soumettre » : the source, its date of effect and the human summary are required. */
export async function submitRule(prisma, admin, id) {
  const row = await ruleOr404(prisma, id);
  if (!REG_EDITABLE.includes(row.status)) throw new HttpError(409, 'Only a draft can be submitted', { reason: 'notEditable', status: row.status });
  const url = row.sourceUrl ?? row.source?.url ?? null;
  const missing = [!url && 'sourceUrl', !row.effectiveFrom && 'effectiveFrom', !row.summary?.trim() && 'summary'].filter(Boolean);
  // ECR-0145: « source non officielle : publication interdite ».
  if (missing.length > 0) throw new HttpError(422, 'Incomplete rule', { reason: 'incomplete', missing });
  if (!/^https:\/\//i.test(url)) throw new HttpError(422, 'The source must be an official https address', { reason: 'sourceNotOfficial' });
  await prisma.finRegRule.update({ where: { id }, data: { status: 'submitted', rejectedReason: null } });
  await event(prisma, id, admin.id, 'submitted');
  return getRuleAdmin(prisma, id);
}

/**
 * ECR-0146: the human validation before publication. R25 (2026-12-02, the
 * client): ONE administrator is enough — the author may validate their own
 * rule. Publishing stays a separate step, after the organisations concerned
 * are counted.
 */
export async function approveRule(prisma, admin, id, comment = null) {
  const row = await ruleOr404(prisma, id);
  if (row.status !== 'submitted') throw new HttpError(409, 'Only a submitted rule can be approved', { reason: 'notSubmitted', status: row.status });
  await prisma.finRegRule.update({ where: { id }, data: { firstApproverId: admin.id, firstApprovedAt: new Date(), status: 'approved' } });
  await event(prisma, id, admin.id, 'approved', comment);
  return getRuleAdmin(prisma, id);
}

export async function rejectRule(prisma, admin, id, reason) {
  const row = await ruleOr404(prisma, id);
  if (!['submitted', 'approved'].includes(row.status)) throw new HttpError(409, 'Only a rule under review can be rejected', { reason: 'notSubmitted', status: row.status });
  await prisma.finRegRule.update({
    where: { id },
    data: { status: 'rejected', rejectedReason: reason, firstApproverId: null, firstApprovedAt: null, secondApproverId: null, secondApprovedAt: null },
  });
  await event(prisma, id, admin.id, 'rejected', reason);
  return getRuleAdmin(prisma, id);
}

/**
 * ECR-0147: the organisations a rule concerns, and their people — counted,
 * never listed (« liste pseudonymisée »). Those whose profile lacks the public
 * or the wilaya are counted apart: their impact is undetermined.
 */
async function cohort(prisma, rule) {
  const rows = await prisma.finBusiness.findMany({ where: live, select: { id: true, publicKey: true, wilaya: true, taxRegime: true, ibsActivity: true, _count: { select: { employees: { where: { endedAt: null } } } } } });
  const businesses = rows.map(({ _count, ...b }) => ({ ...b, headcount: _count.employees }));
  const concerned = [];
  let indeterminate = 0;
  for (const business of businesses) {
    const impact = impactOn(rule, business);
    if (impact === 'concerned') concerned.push(business.id);
    if (impact === 'indeterminate') {
      indeterminate += 1;
      concerned.push(business.id);
    }
  }
  const members = concerned.length
    ? await prisma.finOrganizationMember.findMany({ where: { businessId: { in: concerned }, status: 'active', userId: { not: null } }, select: { userId: true, business: { select: { publicKey: true } } } })
    : [];
  return { organisations: concerned.length, indeterminate, people: new Set(members.map((m) => m.userId)).size, members };
}

async function cohortCounts(prisma, rule) {
  const { members, ...counts } = await cohort(prisma, rule);
  return counts;
}

/** « Publier » : only an approved rule; the version it replaces is closed. */
export async function publishRule(prisma, admin, id) {
  const row = await ruleOr404(prisma, id);
  if (row.status !== 'approved') throw new HttpError(409, 'Only a validated rule can be published', { reason: 'notApproved', status: row.status });
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    if (row.previousId) await tx.finRegRule.updateMany({ where: { id: row.previousId, status: 'published' }, data: { status: 'replaced' } });
    await tx.finRegRule.update({ where: { id }, data: { status: 'published', publishedAt: now, publishedById: admin.id } });
    await tx.finRegEvent.create({ data: { ruleId: id, actorId: admin.id, action: 'published' } });
  });
  const published = await ruleOr404(prisma, id);
  const reached = await announce(prisma, published);
  await event(prisma, id, admin.id, 'notified', String(reached));
  emitFirmEvent(prisma, 'regulation.updated', { data: { ruleId: id, ruleKey: published.ruleKey, version: published.version ?? null } });
  return getRuleAdmin(prisma, id);
}

/** A published rule taken back (an error, a cancelled text): no longer shown. */
export async function withdrawRule(prisma, admin, id, reason) {
  const row = await ruleOr404(prisma, id);
  if (row.status !== 'published') throw new HttpError(409, 'Only a published rule can be withdrawn', { reason: 'notPublished', status: row.status });
  await prisma.finRegRule.update({ where: { id }, data: { status: 'withdrawn' } });
  await event(prisma, id, admin.id, 'withdrawn', reason);
  return getRuleAdmin(prisma, id);
}

/** A new version of a published rule: a draft, reviewed again from the start. */
export async function newVersion(prisma, admin, id) {
  const row = await ruleOr404(prisma, id);
  if (row.status !== 'published') throw new HttpError(409, 'A new version starts from the published one', { reason: 'notPublished', status: row.status });
  if (await prisma.finRegRule.findFirst({ where: { ruleKey: row.ruleKey, status: { in: ['draft', 'submitted', 'approved', 'rejected'] } } })) {
    throw new HttpError(409, 'A new version is already being prepared', { reason: 'versionInProgress' });
  }
  const top = await prisma.finRegRule.findFirst({ where: { ruleKey: row.ruleKey }, orderBy: { version: 'desc' } });
  const copy = await prisma.finRegRule.create({
    data: {
      ...ruleData({ ...row, publishedOn: row.publishedOn, effectiveFrom: row.effectiveFrom, effectiveTo: row.effectiveTo }),
      ruleKey: row.ruleKey,
      version: top.version + 1,
      previousId: row.id,
      authorId: admin.id,
    },
  });
  await event(prisma, copy.id, admin.id, 'versioned', `v${row.version}`);
  return getRuleAdmin(prisma, copy.id);
}

// What changed between two versions (ECR-0296: « diff champ/version »).
const DIFF_FIELDS = ['reference', 'article', 'title', 'summary', 'theme', 'sourceUrl', 'effectiveFrom', 'effectiveTo', 'publics', 'wilayas', 'conditions'];
function diff(before, after) {
  const value = (row, field) => {
    if (field === 'effectiveFrom' || field === 'effectiveTo') return day(row[field]);
    if (field === 'publics' || field === 'wilayas') return asList(row[field]).join(', ');
    if (field === 'conditions') return row.conditions ? JSON.stringify(row.conditions) : '';
    return row[field] ?? null;
  };
  return DIFF_FIELDS.filter((field) => value(before, field) !== value(after, field)).map((field) => ({ field, before: value(before, field), after: value(after, field) }));
}

// ---- notification and email at publication -----------------------------------------

const spaceHome = (publicKey) => (spaceOfPublic(publicKey) === 'international' ? '/international' : '/pro');

async function announce(prisma, rule) {
  const { members } = await cohort(prisma, rule);
  const seen = new Set();
  let reached = 0;
  for (const member of members) {
    if (seen.has(member.userId)) continue;
    seen.add(member.userId);
    const created = await createNotification(prisma, member.userId, {
      type: 'reg_rule',
      params: { title: rule.title, theme: rule.theme, version: rule.version, date: day(rule.effectiveFrom) },
      link: `${spaceHome(member.business.publicKey)}/veille`,
      referenceId: rule.id,
    });
    if (created) reached += 1;
  }
  // The subscribers who chose « à chaque publication » by email.
  if (mailAvailable() && seen.size > 0) {
    const subscribers = await prisma.finRegSubscription.findMany({ where: { userId: { in: [...seen] }, email: true, consentAt: { not: null } } });
    const wanted = subscribers.filter((s) => asList(s.themes).length === 0 || asList(s.themes).includes(rule.theme));
    if (wanted.length > 0) {
      const users = await prisma.user.findMany({ where: { id: { in: wanted.map((s) => s.userId) } }, select: { email: true } });
      for (const user of users) {
        await sendMail({ to: user.email, subject: `FINCLUDIA · Veille réglementaire : ${rule.title}`, text: mailText([rule]) }).catch(() => null);
      }
    }
  }
  return reached;
}

// R60-54 (MES-0649, ECR-0298): the bulletin sent says how old the check of each official source is (CAL-0244), and when
// it is out of date by the source's own frequency; a source never checked says so.
function sourceLine(rule, now) {
  if (rule.source === undefined) return null;
  const age = sourceAge(rule.source?.lastCheckedAt ?? null, rule.source?.frequencyDays ?? null, now);
  if (age.resultat === null) return '  Source : jamais vérifiée contre le texte officiel.';
  const when = age.resultat === 0 ? 'aujourd’hui' : `il y a ${age.resultat} jour${age.resultat > 1 ? 's' : ''}`;
  return `  Source vérifiée ${when} (le ${day(rule.source.lastCheckedAt)})${age.perimee ? ', à revérifier : fréquence de contrôle dépassée' : ''}.`;
}

export function mailText(rules, intro = null, now = new Date()) {
  const lines = rules.map((rule) =>
    [
      `• ${rule.title} (${rule.reference}${rule.article ? `, ${rule.article}` : ''})`,
      `  En vigueur le ${day(rule.effectiveFrom) ?? '—'}${rule.effectiveTo ? `, jusqu’au ${day(rule.effectiveTo)}` : ''}.`,
      `  ${rule.summary}`,
      `  Source officielle : ${rule.sourceUrl ?? rule.source?.url ?? '—'}`,
      sourceLine(rule, now),
    ]
      .filter(Boolean)
      .join('\n'),
  );
  return [
    intro,
    lines.join('\n\n'),
    'Information de veille, à vérifier dans le texte officiel avant toute décision. Elle ne vaut pas déclaration ni conformité.',
    `Votre espace : ${env.publicUrl}/mes-espaces`,
    'Vous recevez ce message parce que vous êtes abonné(e) au bulletin réglementaire de FINCLUDIA. Pour vous désabonner : Veille réglementaire > Mon abonnement.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

// ---- back-office: the bulletin (ECR-0299) -------------------------------------------

export async function bulletinDraft(prisma) {
  const last = await prisma.finRegBulletin.findFirst({ orderBy: { sentAt: 'desc' } });
  const rows = await prisma.finRegRule.findMany({
    where: { status: 'published', ...(last ? { publishedAt: { gt: last.sentAt } } : {}) },
    include: { source: true },
    orderBy: { publishedAt: 'asc' },
  });
  const subscribers = await prisma.finRegSubscription.count({ where: { email: true, consentAt: { not: null } } });
  const history = await prisma.finRegBulletin.findMany({ orderBy: { sentAt: 'desc' }, take: 20 });
  return {
    since: last?.sentAt ?? null,
    rules: rows.map((row) => toRule(row)),
    subscribers,
    mail: mailAvailable(),
    history: history.map((b) => ({ id: b.id, title: b.title, rules: asList(b.ruleIds).length, recipients: b.recipients, sentAt: b.sentAt })),
  };
}

export async function sendBulletin(prisma, admin, { title, intro, ruleIds }) {
  const rules = await prisma.finRegRule.findMany({ where: { id: { in: ruleIds }, status: 'published' }, include: { source: true } });
  // ECR-0299: « blocage sans source/date/validation humaine » — only published rules go out.
  if (rules.length !== ruleIds.length) throw new HttpError(422, 'Only published rules can be sent', { reason: 'notPublished' });
  if (!mailAvailable()) throw new HttpError(503, 'Email is not configured', { reason: 'mailUnavailable' });
  const subscribers = await prisma.finRegSubscription.findMany({ where: { email: true, consentAt: { not: null } } });
  const users = new Map((await prisma.user.findMany({ where: { id: { in: subscribers.map((s) => s.userId) } }, select: { id: true, email: true } })).map((u) => [u.id, u.email]));
  let recipients = 0;
  for (const subscriber of subscribers) {
    const themes = asList(subscriber.themes);
    const mine = rules.filter((rule) => themes.length === 0 || themes.includes(rule.theme));
    const to = users.get(subscriber.userId);
    if (mine.length === 0 || !to) continue;
    await sendMail({ to, subject: `FINCLUDIA · ${title}`, text: mailText(mine, intro) }).catch(() => null);
    recipients += 1;
  }
  const bulletin = await prisma.finRegBulletin.create({ data: { title, intro: intro ?? null, ruleIds, sentById: admin.id, recipients } });
  return { id: bulletin.id, recipients };
}

// ---- the organisations' side (ECR-0144, ECR-0148, ECR-0295, ECR-0296, ECR-0298) ---------

/**
 * Every PUBLISHED rule that concerns the organisation (its public, its
 * wilaya), in force, to come or past, with what this person has read.
 */
export async function watchOf(prisma, ctx, user, search = null) {
  const today = startOfToday();
  const rows = await prisma.finRegRule.findMany({ where: { status: 'published' }, include: { source: true }, orderBy: [{ effectiveFrom: 'desc' }, { publishedAt: 'desc' }] });
  const receipts = new Map((await prisma.finRegReceipt.findMany({ where: { userId: user.id, ruleId: { in: rows.map((r) => r.id) } } })).map((r) => [r.ruleId, r.readAt]));
  const horizon = new Date(today.getTime() + REG_UPCOMING_DAYS * DAY);
  const previousIds = rows.map((row) => row.previousId).filter(Boolean);
  const previous = new Map((await prisma.finRegRule.findMany({ where: { id: { in: previousIds } }, include: { source: true } })).map((r) => [r.id, r]));
  const rules = [];
  const profile = { ...ctx.business, headcount: await headcountOf(prisma, ctx.business.id) };
  for (const row of rows) {
    const impact = impactOn(row, profile);
    if (!impact) continue;
    const state = stateOf(row, today);
    const before = row.previousId ? previous.get(row.previousId) : null;
    rules.push({
      ...toRule(row),
      author: undefined,
      firstApprover: undefined,
      secondApprover: undefined,
      rejectedReason: undefined,
      state,
      soon: state === 'upcoming' && row.effectiveFrom <= horizon,
      impact,
      readAt: receipts.get(row.id) ?? null,
      changes: before ? diff(before, row) : [],
      previousVersion: before ? before.version : null,
    });
  }
  const unread = rules.filter((rule) => !rule.readAt && rule.state !== 'expired').length;
  const profileView = { publicKey: ctx.business.publicKey ?? null, wilaya: ctx.business.wilaya ?? null, complete: Boolean(ctx.business.publicKey && ctx.business.wilaya) };
  if (!search || Object.keys(search).length === 0) return { profile: profileView, themes: REG_THEMES, rules, unread };
  // SRV-0058 (2026-12-24): the search is the server's — text, theme, state, unread, period — with the facets counted on
  // the rules that concern the organisation (each facet as if its own filter were off), and journalled.
  const words = normalise(search.q ?? '').split(/\s+/).filter((w) => w.length > 1);
  const textOf = (r) => normalise([r.title, r.summary, r.reference, r.article, r.source?.name, r.source?.authority].filter(Boolean).join(' '));
  const keep = (r, skip = null) =>
    (skip === 'theme' || !search.theme || r.theme === search.theme) &&
    (skip === 'state' || !search.state || r.state === search.state) &&
    (!search.nonLues || (!r.readAt && r.state !== 'expired')) &&
    (!search.du || (r.effectiveFrom && r.effectiveFrom >= search.du)) &&
    (!search.au || (r.effectiveFrom && r.effectiveFrom <= search.au)) &&
    words.every((w) => textOf(r).includes(w));
  const count = (key, skip) => rules.filter((r) => keep(r, skip)).reduce((acc, r) => ({ ...acc, [r[key]]: (acc[r[key]] ?? 0) + 1 }), {});
  const found = rules.filter((r) => keep(r));
  await journal(prisma, { businessId: ctx.business.id, actorId: user.id, action: 'regwatch.search', objectType: 'regwatch', objectId: null, details: { mots: words.length, theme: search.theme ?? null, etat: search.state ?? null, nonLues: Boolean(search.nonLues), du: search.du ?? null, au: search.au ?? null, resultats: found.length } });
  return { profile: profileView, themes: REG_THEMES, rules: found, unread, total: rules.length, facettes: { themes: count('theme', 'theme'), etats: count('state', 'state') } };
}

const normalise = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * test.txt MES / CAL-0148, CAL-0317 (2026-12-23): the rules a search may present — published, concerning the organisation
 * (or not decidable yet: the profile is incomplete) and never expired. An expired rule is never shown as applicable.
 */
export async function applicableRules(prisma, business) {
  const today = startOfToday();
  const rows = await prisma.finRegRule.findMany({ where: { status: 'published', OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }] }, orderBy: [{ effectiveFrom: 'desc' }, { publishedAt: 'desc' }], take: 500, include: { source: { select: { lastCheckedAt: true, frequencyDays: true } } } });
  const profile = { ...business, headcount: await headcountOf(prisma, business.id) };
  return rows.filter((row) => impactOn(row, profile)).map((row) => ({ row, state: stateOf(row, today), impact: impactOn(row, profile) }));
}

/**
 * R25 (2026-12-02): the public page of the watch — the published rules in
 * force or coming, with their text, dates and official source. Who they
 * concern exactly is said inside each organisation's space.
 */
export async function publicWatch(prisma) {
  const today = startOfToday();
  const rows = await prisma.finRegRule.findMany({
    where: { status: 'published', OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }] },
    include: { source: true },
    orderBy: [{ publishedAt: 'desc' }],
    take: 60,
  });
  return {
    themes: REG_THEMES,
    rules: rows.map((row) => ({
      id: row.id,
      title: row.title,
      summary: row.summary,
      theme: row.theme,
      reference: row.reference,
      article: row.article,
      sourceUrl: row.sourceUrl ?? row.source?.url ?? null,
      authority: row.source?.authority ?? null,
      effectiveFrom: day(row.effectiveFrom),
      effectiveTo: day(row.effectiveTo),
      state: stateOf(row, today),
      publics: asList(row.publics),
      version: row.version,
    })),
  };
}

/** « Accuser lecture » — a receipt, never a statement of compliance. */
export async function acknowledge(prisma, ctx, user, ruleId) {
  const row = await prisma.finRegRule.findUnique({ where: { id: ruleId } });
  if (!row || row.status !== 'published' || !impactOn(row, { ...ctx.business, headcount: await headcountOf(prisma, ctx.business.id) })) throw new HttpError(404, 'Rule not found');
  const receipt = await prisma.finRegReceipt.upsert({ where: { ruleId_userId: { ruleId, userId: user.id } }, update: {}, create: { ruleId, userId: user.id } });
  return { ruleId, readAt: receipt.readAt };
}

export async function subscriptionOf(prisma, user) {
  const row = await prisma.finRegSubscription.findUnique({ where: { userId: user.id } });
  return { themes: asList(row?.themes), email: row?.email ?? false, consentAt: row?.consentAt ?? null, mail: mailAvailable() };
}

export async function setSubscription(prisma, user, { themes, email, consent }) {
  // ECR-0298: no email without the consent, given here and dated.
  if (email && consent !== true) throw new HttpError(422, 'Consent is required to receive emails', { reason: 'consentRequired' });
  const data = { themes, email, consentAt: email ? new Date() : null };
  const before = await prisma.finRegSubscription.findUnique({ where: { userId: user.id }, select: { email: true } });
  await prisma.finRegSubscription.upsert({ where: { userId: user.id }, update: data, create: { userId: user.id, ...data } });
  // SRV-0150: the history keeps every consent given or withdrawn, whatever the current state.
  if (email && !before?.email) await recordConsent(prisma, 'regwatch', user.id, 'given');
  else if (!email && before?.email) await recordConsent(prisma, 'regwatch', user.id, 'withdrawn');
  return subscriptionOf(prisma, user);
}

// ---- R25 (2026-12-02): the regulatory validator of a partner accounting firm ----------
// DRT-013 (« validateur réglementaire »): besides FINCLUDIA's administrators, the
// manager or the controller of an accounting firm validates — or rejects — the
// rules submitted. Its members (« member ») only read. Publishing stays with
// FINCLUDIA.
const VALIDATOR_ROLES = ['manager', 'controller'];

async function firmValidator(prisma, user, spaceId) {
  const member = await prisma.finPartnerSpaceMember.findFirst({ where: { spaceId, userId: user.id, space: { active: true, kind: 'accounting' } } });
  if (!member) throw new HttpError(404, 'Space not found', { reason: 'spaceNotFound' });
  return member;
}

export async function firmRulesToValidate(prisma, user, spaceId) {
  const member = await firmValidator(prisma, user, spaceId);
  const rows = await prisma.finRegRule.findMany({ where: { status: 'submitted' }, include: { source: true }, orderBy: { updatedAt: 'asc' } });
  return { canValidate: VALIDATOR_ROLES.includes(member.role), rules: rows.map((row) => ({ ...toRule(row), author: undefined })) };
}

export async function firmDecide(prisma, user, spaceId, ruleId, decision, text) {
  const member = await firmValidator(prisma, user, spaceId);
  if (!VALIDATOR_ROLES.includes(member.role)) throw new HttpError(403, 'Your role does not allow this', { reason: 'roleForbidden', role: member.role });
  const result = decision === 'approuver' ? await approveRule(prisma, user, ruleId, text ?? null) : await rejectRule(prisma, user, ruleId, text);
  return { rule: { ...result.rule, author: undefined } };
}

