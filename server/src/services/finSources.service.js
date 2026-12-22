import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { bankGap, informationAge } from './finFreshnessMeasures.service.js';

/**
 * ECR-0193 (2026-12-07) — « Sources de données et synchronisation ».
 *
 * Where the figures of an organisation come from, and who receives them. The
 * sources are those that exist: what people type, the files they import (one
 * source per type of data), the bank statements. There is no automatic
 * connection to another software or a bank: none is claimed (« pas de
 * connexion automatique revendiquée sans API partenaire et consentement »).
 * A source can be switched off — nothing more is taken from it until it is
 * switched on again; what was already taken stays, traceable.
 */

const DAY = 86_400_000;
export const STALE_AFTER_DAYS = 30;
const IMPORT_SOURCES = { import_tiers: 'tiers', import_articles: 'articles', import_factures: 'factures', import_ecritures: 'ecritures' };
export const SOURCE_KEYS = [...Object.keys(IMPORT_SOURCES), 'releve_banque'];
const canDo = (ctx, action) => (ctx.permissions ?? []).includes(action);
const writeActionOf = (key) => (key === 'releve_banque' ? 'ledger.write' : 'imports.write');
const freshness = (last, now) => (!last ? 'jamais' : now - new Date(last).getTime() > STALE_AFTER_DAYS * DAY ? 'ancienne' : 'aJour');

/** Refuses to take anything from a source that was switched off. */
export async function assertSourceActive(prisma, businessId, key) {
  const row = await prisma.finBusinessDataSource.findUnique({ where: { businessId_key: { businessId, key } } });
  if (row?.disabledAt) throw new HttpError(409, 'This data source is switched off', { reason: 'sourceDisabled' });
}

export async function sourcesView(prisma, ctx, now = Date.now()) {
  const businessId = ctx.business.id;
  const [states, imports, typedDocs, typedContacts, bank, mandates, firms, shares] = await Promise.all([
    prisma.finBusinessDataSource.findMany({ where: { businessId } }),
    prisma.finBusinessImport.findMany({ where: { businessId }, orderBy: { createdAt: 'desc' }, take: 200 }),
    prisma.finBusinessDocument.aggregate({ where: { businessId, source: 'declared', deletedAt: null }, _count: { _all: true }, _max: { createdAt: true } }),
    prisma.finBusinessContact.aggregate({ where: { businessId, source: 'declared', deletedAt: null }, _count: { _all: true }, _max: { createdAt: true } }),
    canDo(ctx, 'ledger.read')
      ? Promise.all([
          prisma.finLedgerBankLine.aggregate({ where: { businessId }, _count: { _all: true }, _max: { createdAt: true } }),
          prisma.finLedgerBankLine.count({ where: { businessId, matchedLineId: null } }),
          prisma.finLedgerBankCheck.findFirst({ where: { businessId }, orderBy: { checkedAt: 'desc' } }),
        ])
      : null,
    prisma.finOrganizationMandate.findMany({ where: { businessId, revokedAt: null, OR: [{ endsAt: null }, { endsAt: { gt: new Date(now) } }] }, include: { member: { select: { email: true, role: true } } }, orderBy: { createdAt: 'desc' } }),
    prisma.finFirmMandate.findMany({ where: { businessId, revokedAt: null, OR: [{ endsAt: null }, { endsAt: { gt: new Date(now) } }] }, include: { space: { select: { name: true } } }, orderBy: { createdAt: 'desc' } }),
    prisma.finBusinessShare.findMany({ where: { businessId, revokedAt: null, expiresAt: { gt: new Date(now) } }, include: { space: { select: { name: true } } }, orderBy: { createdAt: 'desc' } }),
  ]);
  const stateOf = (key) => states.find((s) => s.key === key) ?? null;
  const control = (key) => {
    const state = stateOf(key);
    return { actif: !state?.disabledAt, desactiveLe: state?.disabledAt ?? null, motif: state?.reason ?? null, modifiable: canDo(ctx, writeActionOf(key)) };
  };

  const sources = Object.entries(IMPORT_SOURCES).map(([key, type]) => {
    const mine = imports.filter((r) => r.type === type);
    const last = mine[0] ?? null;
    const recent = mine.filter((r) => now - r.createdAt.getTime() <= 90 * DAY);
    return {
      cle: key,
      origine: 'import',
      type,
      derniere: last ? last.createdAt : null,
      fraicheur: freshness(last?.createdAt, now),
      // R61-4 (MES-0183, MES-0149, CAL-0078): whole days since the last collection.
      age: informationAge(last?.createdAt, new Date(now)),
      statut: last ? last.status : null,
      lots: mine.length,
      incidents: recent.filter((r) => r.status !== 'applique').length,
      lignesEcartees: recent.reduce((sum, r) => sum + (r.rejected ?? 0), 0),
      ...control(key),
    };
  });
  if (bank) {
    const [lines, unmatched, lastCheck] = bank;
    sources.push({
      cle: 'releve_banque',
      origine: 'banque',
      type: null,
      derniere: lines._max.createdAt,
      fraicheur: freshness(lines._max.createdAt, now),
      age: informationAge(lines._max.createdAt, new Date(now)),
      // R61-4 (MES-0062, MES-0147, MES-0180, CAL-0111): the statement balance of the latest check against the platform's.
      rapprochement: bankGap(lastCheck, ctx.business.currency),
      statut: lines._count._all ? 'applique' : null,
      lots: lines._count._all,
      incidents: unmatched,
      lignesEcartees: 0,
      ...control('releve_banque'),
    });
  }

  const acces = [
    ...mandates.map((m) => ({ id: m.id, nature: 'mandat', qui: m.member.email, role: m.member.role, perimetre: [m.scope], objet: m.purpose, depuis: m.startsAt, jusquAu: m.endsAt, retirable: canDo(ctx, 'mandates.manage') })),
    ...firms.map((f) => ({ id: f.id, nature: 'cabinet', qui: f.space.name, role: null, perimetre: ['documents', 'finance', 'financing'].filter((k) => f[k]), objet: f.purpose, depuis: f.startsAt, jusquAu: f.endsAt, retirable: canDo(ctx, 'mandates.manage') })),
    ...shares.map((s) => ({ id: s.id, nature: 'financeur', qui: s.space.name, role: null, perimetre: [s.kind], objet: null, depuis: s.consentAt, jusquAu: s.expiresAt, retirable: canDo(ctx, 'partners.request') })),
  ];

  return {
    saisie: {
      pieces: typedDocs._count._all,
      tiers: typedContacts._count._all,
      derniere: [typedDocs._max.createdAt, typedContacts._max.createdAt].filter(Boolean).sort((a, b) => b - a)[0] ?? null,
      age: informationAge([typedDocs._max.createdAt, typedContacts._max.createdAt].filter(Boolean).sort((a, b) => b - a)[0] ?? null, new Date(now)),
    },
    sources,
    // No partner connection exists: stated, never pretended.
    partenaires: [],
    acces,
    seuilAncienneteJours: STALE_AFTER_DAYS,
  };
}

/** « Désactiver » / reactivate a source. Journaled with its reason. */
export async function setSourceState(prisma, ctx, key, { actif, motif = null }) {
  if (!SOURCE_KEYS.includes(key)) throw new HttpError(404, 'Not found', { reason: 'sourceNotFound' });
  if (!canDo(ctx, writeActionOf(key))) throw new HttpError(403, 'Not allowed', { reason: 'forbidden' });
  const businessId = ctx.business.id;
  return prisma.$transaction(async (tx) => {
    const row = await tx.finBusinessDataSource.upsert({
      where: { businessId_key: { businessId, key } },
      create: { businessId, key, disabledAt: actif ? null : new Date(), disabledById: actif ? null : ctx.member.userId, reason: actif ? null : motif },
      update: { disabledAt: actif ? null : new Date(), disabledById: actif ? null : ctx.member.userId, reason: actif ? null : motif },
    });
    await journal(tx, { businessId, actorId: ctx.member.userId, action: actif ? 'source.enabled' : 'source.disabled', objectType: 'source', objectId: row.id, details: { source: key, ...(motif && !actif ? { motif } : {}) } });
    return { cle: key, actif: !row.disabledAt, desactiveLe: row.disabledAt, motif: row.reason };
  });
}
