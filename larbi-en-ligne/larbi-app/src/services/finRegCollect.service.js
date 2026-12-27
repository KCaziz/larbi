import { createHash } from 'node:crypto';
import { createNotification } from './finNotification.service.js';

/**
 * SRV-0015 (2026-12-24): « collecte source » — every official source of the watch is read again by the server once a
 * day: its text (tags, scripts and spaces removed) becomes a fingerprint, and a fingerprint that changes marks the
 * source « modifiée » and tells the administrators, who then read it and write the new version of the rule (the
 * four-step circuit and the comparison between versions do the rest). The server never writes a rule by itself, and a
 * collection is not a check: « vérifiée le » stays the date a person read the source.
 */
export const COLLECT_EVERY_MS = 24 * 3_600_000;
const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 15_000;

export function textPrint(html) {
  const text = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return createHash('sha256').update(text).digest('hex');
}

async function readSource(url, fetchImpl) {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'follow', headers: { 'User-Agent': 'FINCLUDIA-veille/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.text();
  if (body.length > MAX_BYTES) throw new Error('too large');
  return body;
}

/** Reads one source; returns { changed, error }. The first reading only records the fingerprint. */
export async function collectSource(prisma, source, { fetchImpl = fetch, now = new Date() } = {}) {
  try {
    const print = textPrint(await readSource(source.url, fetchImpl));
    const changed = Boolean(source.contentHash) && source.contentHash !== print;
    await prisma.finRegSource.update({ where: { id: source.id }, data: { contentHash: print, collectedAt: now, collectError: null, ...(changed ? { changedAt: now } : {}) } });
    if (changed) {
      const admins = await prisma.user.findMany({ where: { role: 'admin', status: { not: 'suspended' } }, select: { id: true } });
      for (const a of admins) await createNotification(prisma, a.id, { type: 'reg_source_changed', params: { source: source.name }, link: '/admin/veille', referenceId: source.id });
    }
    return { changed, error: null };
  } catch (err) {
    const error = String(err?.name === 'TimeoutError' ? 'timeout' : err?.message ?? 'unreadable').slice(0, 200);
    await prisma.finRegSource.update({ where: { id: source.id }, data: { collectedAt: now, collectError: error } });
    return { changed: false, error };
  }
}

/** The active sources not read in the last day. */
export async function collectDueSources(prisma, { fetchImpl = fetch, now = new Date() } = {}) {
  const due = await prisma.finRegSource.findMany({ where: { active: true, OR: [{ collectedAt: null }, { collectedAt: { lt: new Date(now.getTime() - COLLECT_EVERY_MS) } }] } });
  const out = [];
  for (const s of due) out.push({ id: s.id, ...(await collectSource(prisma, s, { fetchImpl, now })) });
  return out;
}

export function startSourceCollector(prisma, everyMs = 3_600_000) {
  const timer = setInterval(() => {
    collectDueSources(prisma).catch((err) => console.warn('[veille] collection failed:', err?.message));
  }, everyMs);
  timer.unref?.();
  return timer;
}
