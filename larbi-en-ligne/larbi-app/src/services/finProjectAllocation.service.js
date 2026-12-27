import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';
import { allocationTotals, importOutcome, remainingOn } from '../utils/allocationRules.js';

/**
 * test.txt V2-T (2026-12-23): the analytic allocation of existing invoices and payments to a project. The allocations of a
 * source never exceed its amount; an import is idempotent by its key; a correction is a reversal that keeps the row and its
 * reason; no accounting entry is ever created from here.
 */

const present = (a, label = null) => ({ id: a.id, lot: a.workPackageId ?? null, source: { type: a.sourceKind, id: a.sourceId, libelle: label }, montant: a.amount, devise: a.currency, cle: a.importKey ?? null, statut: a.status, note: a.note ?? null, auteur: a.authorId, creeLe: a.createdAt, corrigeLe: a.reversedAt ?? null, motifCorrection: a.reverseReason ?? null });

async function sourceOf(tx, ctx, kind, id) {
  if (kind === 'document') {
    const d = await tx.finBusinessDocument.findFirst({ where: { id, businessId: ctx.business.id, deletedAt: null, archivedAt: null, state: { in: ['issued', 'invoiced'] }, docType: { in: ['invoice', 'credit_note'] } }, select: { id: true, number: true, amountExcl: true, currency: true } });
    return d ? { amount: d.amountExcl, currency: d.currency, label: d.number ?? d.id } : null;
  }
  const p = await tx.finBusinessPayment.findFirst({ where: { id, businessId: ctx.business.id, status: 'active' }, select: { id: true, value: true, currency: true, sourceRef: true } });
  return p ? { amount: p.value, currency: p.currency, label: p.sourceRef ?? p.id } : null;
}

export async function allocationsView(prisma, ctx, projectId) {
  const { project } = await accessTo(prisma, ctx, projectId);
  const rows = await prisma.finProjectAllocation.findMany({ where: { projectId }, orderBy: { createdAt: 'asc' } });
  const labels = new Map();
  for (const r of rows) labels.set(`${r.sourceKind}:${r.sourceId}`, (await sourceOf(prisma, ctx, r.sourceKind, r.sourceId))?.label ?? null);
  return { devise: project.currency, allocations: rows.map((r) => present(r, labels.get(`${r.sourceKind}:${r.sourceId}`))), totaux: allocationTotals(rows, project.currency), ecritureAutomatique: false };
}

export async function importAllocations(prisma, ctx, projectId, body) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'contribute');
  if (project.phase === 'closed' || project.phase === 'abandoned') throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  const keys = body.rows.map((r) => r.importKey).filter(Boolean);
  if (new Set(keys).size !== keys.length) throw new HttpError(422, 'A key appears twice in the import', { reason: 'duplicateKey' });
  return prisma.$transaction(async (tx) => {
    const out = [];
    const pending = new Map();
    for (const row of body.rows) {
      if (row.workPackageId && !(await tx.finProjectWorkPackage.findFirst({ where: { id: row.workPackageId, projectId }, select: { id: true } }))) throw new HttpError(422, 'This work package is not in the project', { reason: 'workPackageNotFound', id: row.workPackageId });
      if (row.importKey) {
        const existing = await tx.finProjectAllocation.findFirst({ where: { projectId, importKey: row.importKey } });
        const outcome = importOutcome(existing, row);
        if (outcome === 'conflict') throw new HttpError(422, 'This key was used for another content', { reason: 'keyConflict', key: row.importKey });
        if (outcome === 'same') {
          out.push({ ...present(existing), rejeu: true });
          continue;
        }
      }
      const source = await sourceOf(tx, ctx, row.sourceKind, row.sourceId);
      if (!source) throw new HttpError(422, 'This source does not exist, or cannot be allocated', { reason: 'sourceNotFound', id: row.sourceId });
      const used = await tx.finProjectAllocation.findMany({ where: { sourceKind: row.sourceKind, sourceId: row.sourceId, status: 'active' } });
      const key = `${row.sourceKind}:${row.sourceId}`;
      const free = remainingOn(source.amount, [...used, ...(pending.get(key) ?? [])]);
      if (row.amount > free + 1e-9) throw new HttpError(422, 'The allocations would exceed the amount of the source', { reason: 'exceedsSource', id: row.sourceId, free });
      const created = await tx.finProjectAllocation.create({ data: { projectId, workPackageId: row.workPackageId ?? null, sourceKind: row.sourceKind, sourceId: row.sourceId, amount: row.amount, currency: source.currency, importKey: row.importKey ?? null, note: row.note ?? null, authorId: ctx.member.userId } });
      pending.set(key, [...(pending.get(key) ?? []), { status: 'active', amount: row.amount }]);
      out.push({ ...present(created, source.label), rejeu: false });
    }
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.allocations.imported', objectType: 'project', objectId: projectId, details: { lignes: body.rows.length, creees: out.filter((o) => !o.rejeu).length } });
    return { lignes: out, creees: out.filter((o) => !o.rejeu).length, rejouees: out.filter((o) => o.rejeu).length };
  });
}

export async function reverseAllocation(prisma, ctx, projectId, allocationId, body, now = new Date()) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'manage');
  if (project.phase === 'closed' || project.phase === 'abandoned') throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  const row = await prisma.finProjectAllocation.findFirst({ where: { id: allocationId, projectId } });
  if (!row) throw new HttpError(404, 'Allocation not found', { reason: 'allocationNotFound' });
  if (row.status !== 'active') throw new HttpError(422, 'This allocation is already reversed', { reason: 'alreadyReversed' });
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finProjectAllocation.update({ where: { id: allocationId }, data: { status: 'reversed', reversedAt: now, reversedById: ctx.member.userId, reverseReason: body.reason } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.allocations.reversed', objectType: 'project', objectId: projectId, details: { allocationId, montant: row.amount, motif: body.reason } });
    return present(updated);
  });
}
