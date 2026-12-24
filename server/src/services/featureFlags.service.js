import { HttpError } from '../utils/httpError.js';
import { BUSINESS_MODULES, PUBLIC_MODULES } from '../constants/finPublicModules.js';

/**
 * SRV-0165 (2026-12-24): the platform's feature flags. A module can be switched off for one public (« PUB-02 ») or for all
 * (« * »), then switched on again; each change raises the version and is kept with who, when and why. A module switched off
 * leaves the menu and the server refuses it (403 moduleSwitchedOff) — the same place as the modules of a public. Read
 * from a cache of 15 seconds (a few rows), emptied at each change.
 */
const TTL_MS = 15_000;
let cache = { at: 0, off: new Map() };

export function clearFlagCache() {
  cache = { at: 0, off: new Map() };
}

async function offMap(prisma) {
  if (Date.now() - cache.at < TTL_MS) return cache.off;
  const rows = await prisma.finFeatureFlag.findMany({ where: { enabled: false }, select: { module: true, publicKey: true } });
  const off = new Map();
  for (const r of rows) off.set(`${r.module}|${r.publicKey}`, true);
  cache = { at: Date.now(), off };
  return off;
}

/** The modules switched off for this public (for all, or for it alone). */
export async function switchedOff(prisma, publicKey) {
  const off = await offMap(prisma);
  return BUSINESS_MODULES.filter((m) => off.has(`${m}|*`) || (publicKey && off.has(`${m}|${publicKey}`)));
}

const view = (row) => ({ id: row.id, module: row.module, public: row.publicKey, actif: row.enabled, version: row.version, note: row.note, modifiePar: row.updatedById, modifieLe: row.updatedAt });

export async function listFlags(prisma) {
  const rows = await prisma.finFeatureFlag.findMany({ orderBy: [{ module: 'asc' }, { publicKey: 'asc' }], include: { changes: { orderBy: { version: 'desc' }, take: 10 } } });
  return {
    modules: BUSINESS_MODULES,
    publics: ['*', ...Object.keys(PUBLIC_MODULES)],
    drapeaux: rows.map((r) => ({ ...view(r), historique: r.changes.map((c) => ({ version: c.version, actif: c.enabled, note: c.note, par: c.changedById, le: c.changedAt })) })),
  };
}

export async function setFlag(prisma, admin, { module, publicKey = '*', enabled, note }) {
  if (!BUSINESS_MODULES.includes(module)) throw new HttpError(422, 'Unknown module', { reason: 'unknownModule' });
  if (publicKey !== '*' && !PUBLIC_MODULES[publicKey]) throw new HttpError(422, 'Unknown public', { reason: 'unknownPublic' });
  const saved = await prisma.$transaction(async (tx) => {
    const existing = await tx.finFeatureFlag.findUnique({ where: { module_publicKey: { module, publicKey } } });
    if (existing && existing.enabled === enabled) throw new HttpError(409, 'Nothing changes', { reason: 'flagUnchanged' });
    const row = existing
      ? await tx.finFeatureFlag.update({ where: { id: existing.id }, data: { enabled, note, version: { increment: 1 }, updatedById: admin.id } })
      : await tx.finFeatureFlag.create({ data: { module, publicKey, enabled, note, updatedById: admin.id } });
    await tx.finFeatureFlagChange.create({ data: { flagId: row.id, version: row.version, enabled, note, changedById: admin.id } });
    return row;
  });
  clearFlagCache();
  return view(saved);
}
