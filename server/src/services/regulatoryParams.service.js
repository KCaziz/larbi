import { prisma } from '../config/prisma.js';
import { REGULATORY_PARAMS, REGULATORY_SETTING_KEY } from '../constants/regulatoryParams.js';
import { HttpError } from '../utils/httpError.js';

// P13-05: the client's confirmation of each regulatory value, with the date it
// applies from. Kept as one JSON row of `platform_settings` — a handful of
// values, written by an administrator, read by the future regulatory screens:
// `confirmedValue(key)` returns null until the client has confirmed it, and a
// screen then says « règle non publiée » instead of computing (DEC-001).

async function readDecisions(client = prisma) {
  const row = await client.platformSetting.findUnique({ where: { key: REGULATORY_SETTING_KEY } });
  if (!row) return {};
  try {
    const parsed = JSON.parse(row.value);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function listRegulatoryParams() {
  const decisions = await readDecisions();
  const params = REGULATORY_PARAMS.map((param) => {
    const decision = decisions[param.key] ?? null;
    return {
      key: param.key,
      group: param.group,
      kind: param.kind,
      candidate: param.candidate,
      source: param.source,
      status: decision ? 'confirmed' : 'pending',
      value: decision?.value ?? null,
      effectiveFrom: decision?.effectiveFrom ?? null,
      confirmedAt: decision?.confirmedAt ?? null,
    };
  });
  return { params, pending: params.filter((param) => param.status === 'pending').length };
}

// One confirmation. The read and the write are in one transaction, so two
// administrators confirming two values at the same moment both keep theirs.
export async function confirmRegulatoryParam(key, { value, effectiveFrom }, userId) {
  return prisma.$transaction(async (tx) => {
    const decisions = await readDecisions(tx);
    decisions[key] = { value, effectiveFrom, confirmedAt: new Date().toISOString(), confirmedBy: userId };
    const text = JSON.stringify(decisions);
    await tx.platformSetting.upsert({ where: { key: REGULATORY_SETTING_KEY }, update: { value: text }, create: { key: REGULATORY_SETTING_KEY, value: text } });
    return decisions[key];
  });
}

// For the screens that will apply a value: the value in force on `at`, or null (never the candidate of the workbook).
// R60-5: a published version (four steps, below) and the former direct confirmation both count; the one whose date of effect
// is the latest on or before `at` applies, a published version winning a tie. A rolled-back version no longer counts, so the
// previous one applies again.
export async function confirmedValue(key, at = new Date()) {
  return (await confirmedValues([key], at))[key];
}

// The same, for several keys in ONE read (a simulator needs a dozen rules per request): `{ key: value | null }`.
export async function confirmedValues(keys, at = new Date()) {
  const [decisions, published] = await Promise.all([
    readDecisions(),
    prisma.finRegParamVersion.findMany({
      where: { key: { in: keys }, status: 'published', effectiveFrom: { lte: at } },
      orderBy: [{ effectiveFrom: 'desc' }, { version: 'desc' }],
    }),
  ]);
  return Object.fromEntries(
    keys.map((key) => {
      const decision = decisions[key];
      const legacy = decision && new Date(decision.effectiveFrom) <= at ? decision : null;
      const version = published.find((v) => v.key === key) ?? null;
      if (version && (!legacy || new Date(version.effectiveFrom) >= new Date(legacy.effectiveFrom))) return [key, version.value];
      return [key, legacy ? legacy.value : null];
    }),
  );
}

// ---- R60-5: versioned values, four steps, rollback ------------------------------------------------------------------
// « Quatre étapes : projet, révision juridique, approbation, publication versionnée ; rollback traçable » (SRV-0034) and
// « moteur règles daté à double validation humaine » (SRV-0192). Who may do what:
//   - anyone of the administration writes a project (draft) and sends it to legal review;
//   - the legal review is made by someone other than its author;
//   - the approval by a third person: neither the author nor the reviewer;
//   - the publication by anyone of the administration, once approved; it applies from its date of effect;
//   - a version under review or approved can be rejected with a reason; a published one can be rolled back with a reason.
// Each step is an event, kept for ever with its actor and comment. Two people acting on the same version at once: only the
// first one moves it (the second gets 409).
export const VERSION_STEPS = {
  submit: { from: ['draft'], to: 'review' },
  review: { from: ['review'], to: 'reviewed' },
  approve: { from: ['reviewed'], to: 'approved' },
  publish: { from: ['approved'], to: 'published' },
  reject: { from: ['review', 'reviewed', 'approved'], to: 'rejected' },
  rollback: { from: ['published'], to: 'rolled_back' },
};

const versionView = (v) => ({
  id: v.id,
  key: v.key,
  version: v.version,
  value: v.value,
  effectiveFrom: v.effectiveFrom.toISOString().slice(0, 10),
  source: v.source,
  sourceRef: v.sourceRef,
  note: v.note,
  status: v.status,
  authorId: v.authorId,
  reviewerId: v.reviewerId,
  reviewedAt: v.reviewedAt,
  approverId: v.approverId,
  approvedAt: v.approvedAt,
  publisherId: v.publisherId,
  publishedAt: v.publishedAt,
  rejectedReason: v.rejectedReason,
  rolledBackAt: v.rolledBackAt,
  rollbackReason: v.rollbackReason,
  createdAt: v.createdAt,
  events: (v.events ?? []).map((e) => ({ action: e.action, actorId: e.actorId, comment: e.comment, at: e.createdAt })),
  // The four steps were not taken by distinct people (a platform with a single administrator, R26-01).
  validationUnique: Boolean(v.approverId && (v.approverId === v.authorId || v.approverId === v.reviewerId || v.reviewerId === v.authorId)),
});

export async function listVersions(key) {
  const rows = await prisma.finRegParamVersion.findMany({ where: { key }, include: { events: { orderBy: { createdAt: 'asc' } } }, orderBy: { version: 'desc' } });
  const inForce = await confirmedValue(key);
  const ids = [...new Set(rows.flatMap((v) => [v.authorId, v.reviewerId, v.approverId, v.publisherId, v.rolledBackById, ...v.events.map((e) => e.actorId)]).filter(Boolean))];
  const people = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  return { key, valeurEnVigueur: inForce, versions: rows.map(versionView), noms: Object.fromEntries(people.map((p) => [p.id, p.name])) };
}

export async function createVersion(key, { value, effectiveFrom, source, sourceRef, note }, userId) {
  return prisma.$transaction(async (tx) => {
    const last = await tx.finRegParamVersion.findFirst({ where: { key }, orderBy: { version: 'desc' }, select: { version: true } });
    const row = await tx.finRegParamVersion.create({
      data: { key, version: (last?.version ?? 0) + 1, value, effectiveFrom: new Date(`${effectiveFrom}T00:00:00Z`), source: source ?? null, sourceRef: sourceRef ?? null, note: note ?? null, authorId: userId },
    });
    await tx.finRegParamEvent.create({ data: { versionId: row.id, actorId: userId, action: 'drafted', comment: null } });
    return versionView({ ...row, events: [] });
  });
}

export async function moveVersion(key, id, step, userId, comment = null) {
  const rule = VERSION_STEPS[step];
  if (!rule) throw new HttpError(404, 'Unknown step');
  const row = await prisma.finRegParamVersion.findFirst({ where: { id, key } });
  if (!row) throw new HttpError(404, 'Version not found', { reason: 'versionNotFound' });
  if (!rule.from.includes(row.status)) throw new HttpError(409, 'This step is not open for this version', { reason: 'wrongStatus', status: row.status });
  if (['reject', 'rollback'].includes(step) && !(comment && comment.trim().length >= 5)) throw new HttpError(422, 'Give the reason', { reason: 'reasonRequired' });
  // R26-01 (the client, 2026-12-02: « un seul administrateur suffit » for the regulatory watch): with ONE active administrator
  // on the platform, that person may take every step; the version then says it was validated by a single person.
  const solo = (step === 'review' || step === 'approve') && (await prisma.user.count({ where: { role: 'admin', status: 'active' } })) <= 1;
  if (!solo && step === 'review' && row.authorId === userId) throw new HttpError(422, 'The legal review is made by someone other than the author', { reason: 'sameAsAuthor' });
  if (!solo && step === 'approve' && [row.authorId, row.reviewerId].includes(userId)) throw new HttpError(422, 'The approval is given by a third person', { reason: 'sameAsReviewer' });
  const now = new Date();
  const data = { status: rule.to };
  if (step === 'review') Object.assign(data, { reviewerId: userId, reviewedAt: now });
  if (step === 'approve') Object.assign(data, { approverId: userId, approvedAt: now });
  if (step === 'publish') Object.assign(data, { publisherId: userId, publishedAt: now });
  if (step === 'reject') data.rejectedReason = comment.trim();
  if (step === 'rollback') Object.assign(data, { rolledBackById: userId, rolledBackAt: now, rollbackReason: comment.trim() });
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finRegParamVersion.updateMany({ where: { id, status: row.status }, data });
    if (count === 0) throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict' });
    await tx.finRegParamEvent.create({ data: { versionId: id, actorId: userId, action: rule.to, comment: comment?.trim() || null } });
    return versionView(await tx.finRegParamVersion.findUnique({ where: { id }, include: { events: { orderBy: { createdAt: 'asc' } } } }));
  });
}
