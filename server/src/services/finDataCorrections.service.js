import { ledgerOverview } from './finLedger.service.js';

/**
 * test.txt ECR-0005 « Centre de correction des données » (2026-12-23): the data the organisation should correct, from one
 * screen — computed on the spot, never stored, never hidden. Each group says where to correct it (the tab of the space). A group is
 * only read by the members whose role reaches that part; a group with nothing to correct is absent, and `ok` says so.
 */
const OLD_DRAFT_DAYS = 30;
const DAY = 86_400_000;
const LIMIT = 50;

export async function dataCorrections(prisma, ctx, now = new Date()) {
  const can = (action) => ctx.permissions.includes(action);
  const businessId = ctx.business.id;
  const groups = [];
  const add = (area, tab, items) => {
    if (items.length) groups.push({ area, tab, count: items.length, items: items.slice(0, LIMIT) });
  };

  if (can('ledger.read')) {
    const overview = await ledgerOverview(prisma, ctx, {});
    add('ledger', 'accounting', (overview.anomalies ?? []).map((a) => ({ kind: a.kind, ref: a.number ?? null, id: a.entryId ?? null, amount: a.ecart ?? null })));
  }

  if (can('finance.read')) {
    const invoices = await prisma.finBusinessDocument.findMany({
      where: { businessId, deletedAt: null, archivedAt: null, docType: { in: ['invoice', 'credit_note'] } },
      select: { id: true, number: true, state: true, contactId: true, createdAt: true, kind: true },
      take: 5000,
    });
    const issued = (d) => d.state !== 'draft' && d.state !== 'cancelled';
    add('documents', 'sales', [
      ...invoices.filter((d) => issued(d) && !d.contactId).map((d) => ({ kind: 'withoutThirdParty', ref: d.number, id: d.id })),
      ...invoices.filter((d) => d.state === 'draft' && now.getTime() - d.createdAt.getTime() > OLD_DRAFT_DAYS * DAY).map((d) => ({ kind: 'oldDraft', ref: d.number, id: d.id })),
    ]);
  }

  if (can('project.manage')) {
    const expenses = await prisma.finBusinessProjectExpense.findMany({ where: { project: { businessId }, status: 'to_justify' }, include: { project: { select: { name: true } } }, take: LIMIT });
    add('projects', 'projects', expenses.map((e) => ({ kind: 'expenseToJustify', ref: e.label, id: e.id, project: e.project.name })));
  }

  return { total: groups.reduce((sum, g) => sum + g.count, 0), ok: groups.length === 0, groups };
}
