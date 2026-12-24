import { createHash } from 'node:crypto';
import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { depotsOverview, lotsWithDepot, ownDepot } from './finErp.service.js';
import { MAIN_DEPOT } from '../constants/finPurchasing.js';

/**
 * TST-00149 (24/12): « Stock et mouvements multi-dépôts — renseigner ou importer les données, contrôler les
 * sorties, enregistrer un instantané vérifié ». Depots, transfers and counts already exist (lot Q); this adds:
 *  - the import of an opening stock into one depot, all or nothing (an unknown item refuses the whole file);
 *  - the control of the outputs: an output with no document, delivery, manufacturing order or count behind it,
 *    an output dated before its lot, and a lot drawn below zero;
 *  - a snapshot of the stock per depot, frozen with its SHA-256 and never changed.
 * Default rules, to be confirmed by the client.
 */
const DAY = 86_400_000;
const CONTROL_WINDOW_DAYS = 90;
const round3 = (n) => Math.round(n * 1000) / 1000;
const norm = (s) => String(s ?? '').trim().toLowerCase();
const fingerprintOf = (figures) => createHash('sha256').update(JSON.stringify(figures)).digest('hex');

export async function importOpeningStock(prisma, ctx, body) {
  const businessId = ctx.business.id;
  const depotId = body.depotId ?? null;
  await ownDepot(prisma, businessId, depotId);
  const items = await prisma.finBusinessItem.findMany({ where: { businessId, archivedAt: null }, select: { id: true, name: true } });
  const byId = new Map(items.map((i) => [i.id, i]));
  const byName = new Map(items.map((i) => [norm(i.name), i]));
  const resolved = body.lines.map((line, index) => ({ line: index + 1, row: line, item: line.itemId ? byId.get(line.itemId) : byName.get(norm(line.name)) }));
  const unknown = resolved.filter((r) => !r.item).map((r) => ({ line: r.line, name: r.row.name ?? r.row.itemId }));
  if (unknown.length > 0) throw new HttpError(422, 'Some items are unknown; nothing was imported', { reason: 'unknownItems', lines: unknown });
  return prisma.$transaction(async (tx) => {
    for (const { row, item } of resolved) {
      await tx.finBusinessStockMove.create({
        data: { businessId, itemId: item.id, kind: 'in', quantity: row.quantity, totalCost: row.totalCost ?? null, movedAt: body.movedAt, lotRef: row.lotRef ?? 'Stock initial', depotId, note: body.note ?? 'Import du stock' },
      });
    }
    await journal(tx, { businessId, actorId: ctx.member.userId, action: 'stock.imported', objectType: 'depot', objectId: depotId ?? 'main', details: { lines: resolved.length, movedAt: body.movedAt } });
    return { importe: resolved.length, depotId };
  });
}

export async function stockControls(prisma, ctx, now = new Date()) {
  const businessId = ctx.business.id;
  const since = new Date(now.getTime() - CONTROL_WINDOW_DAYS * DAY);
  const [moves, items] = await Promise.all([
    prisma.finBusinessStockMove.findMany({ where: { businessId }, orderBy: { movedAt: 'asc' } }),
    prisma.finBusinessItem.findMany({ where: { businessId }, select: { id: true, name: true } }),
  ]);
  const nameOf = new Map(items.map((i) => [i.id, i.name]));
  const lotOf = new Map(moves.filter((m) => m.kind === 'in').map((m) => [m.id, m]));
  const outputs = moves.filter((m) => (m.kind === 'out' || m.kind === 'loss') && new Date(m.movedAt) >= since);
  const justified = (m) => Boolean(m.documentId || m.deliveryId || m.workOrderId || (m.kind === 'loss' && /^Inventaire /.test(m.note ?? '')));
  const view = (m) => ({ id: m.id, itemId: m.itemId, article: nameOf.get(m.itemId) ?? '—', kind: m.kind, quantity: m.quantity, movedAt: m.movedAt, note: m.note ?? null });
  const unjustified = outputs.filter((m) => !justified(m)).map(view);
  const beforeLot = moves.filter((m) => m.lotId && m.kind !== 'in' && lotOf.get(m.lotId) && new Date(m.movedAt) < new Date(lotOf.get(m.lotId).movedAt)).map(view);
  const overdrawn = lotsWithDepot(moves)
    .filter((l) => l.remaining < -1e-9)
    .map((l) => ({ lotId: l.id, itemId: l.itemId, article: nameOf.get(l.itemId) ?? '—', depotId: l.depotId, reste: round3(l.remaining) }));
  return {
    periodeJours: CONTROL_WINDOW_DAYS,
    sortiesControlees: outputs.length,
    sortiesNonJustifiees: unjustified,
    sortiesAvantEntree: beforeLot,
    lotsEnDecouvert: overdrawn,
    conforme: unjustified.length === 0 && beforeLot.length === 0 && overdrawn.length === 0,
    rule: 'default',
  };
}

function figuresFrom(overview, controls, now) {
  return {
    asOf: now.toISOString().slice(0, 10),
    depots: overview.depots.map((d) => ({
      depotId: d.id,
      nom: d.id ? d.nom : MAIN_DEPOT,
      articles: overview.articles
        .map((a) => ({ itemId: a.id, nom: a.nom, quantite: a.parDepot.find((p) => p.depotId === d.id)?.quantite ?? 0 }))
        .filter((a) => a.quantite > 0),
      ...(d.valeur !== undefined ? { valeur: d.valeur } : {}),
    })),
    ...(overview.valeurTotale !== undefined ? { valeurTotale: overview.valeurTotale } : {}),
    controle: { conforme: controls.conforme, sortiesNonJustifiees: controls.sortiesNonJustifiees.length, sortiesAvantEntree: controls.sortiesAvantEntree.length, lotsEnDecouvert: controls.lotsEnDecouvert.length },
  };
}

export async function takeStockSnapshot(prisma, ctx, now = new Date()) {
  const [overview, controls] = await Promise.all([depotsOverview(prisma, ctx), stockControls(prisma, ctx, now)]);
  const figures = figuresFrom(overview, controls, now);
  const fingerprint = fingerprintOf(figures);
  return prisma.$transaction(async (tx) => {
    const snap = await tx.finBusinessStockSnapshot.create({ data: { businessId: ctx.business.id, figures, fingerprint, createdById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'stock.snapshotTaken', objectType: 'stock', objectId: snap.id, details: { fingerprint, conforme: controls.conforme } });
    return { ...snap, verified: true };
  });
}

export async function listStockSnapshots(prisma, ctx) {
  const rows = await prisma.finBusinessStockSnapshot.findMany({ where: { businessId: ctx.business.id }, orderBy: { takenAt: 'desc' }, take: 20 });
  return { instantanes: rows.map((s) => ({ ...s, verified: fingerprintOf(s.figures) === s.fingerprint })) };
}
