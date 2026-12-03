import { createRecurrence, deleteRecurrence, setRecurrenceArchived, updateRecurrence } from './finCalendar.service.js';
import { recordOccurrence } from './finOccurrence.service.js';
import { createIncome } from './finMoney.service.js';

// Recette R10-05 — a declared income and the recurrence that brings it in are
// ONE thing for the person. A declared income on its own was counted nowhere
// but « revenus prévus »: it never reached an account, never appeared to be
// confirmed, so the salary looked missing and was typed again (duplicates).
// Now every declared income has its recurrence (« à confirmer » by default, on
// the account chosen, « Espèces » when none), and correcting, archiving or
// deleting the income does the same to it. The money is credited only when the
// person confirms it (or on its own in « auto » mode): never twice.

export function linkedRecurrences(prisma, userId, incomeId) {
  return prisma.finRecurrence.findMany({ where: { userId, incomeId, deletedAt: null }, select: { id: true, archivedAt: true } });
}

// The recurrence of a new (or not yet linked) income.
export async function attachRecurrence(prisma, userId, income, { accountId = null, nextDate = null, received = false, creationMode = 'confirm', fundsNextMonth } = {}) {
  const first = nextDate ?? income.startDate;
  // R29 (2026-12-03): « j'ai déclaré une récurrence, puis un revenu Salaire :
  // deux occurrences de salaire ». The same income already followed in the
  // calendar (same name, same currency, no income of its own) is taken over,
  // not followed a second time.
  const existing = await prisma.finRecurrence.findFirst({
    where: { userId, kind: 'income', incomeId: null, deletedAt: null, archivedAt: null, currency: income.currency, label: income.label },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  if (existing) {
    return updateRecurrence(prisma, userId, existing.id, {
      incomeId: income.id,
      value: income.value,
      frequency: income.frequency,
      endDate: income.endDate ?? null,
      ...(accountId ? { accountId } : {}),
      ...(nextDate ? { nextDate } : {}),
      ...(fundsNextMonth !== undefined ? { fundsNextMonth } : {}),
    });
  }
  const recurrence = await createRecurrence(prisma, userId, {
    ...(fundsNextMonth !== undefined ? { fundsNextMonth } : {}),
    label: income.label,
    categoryId: income.categoryId ?? null,
    kind: 'income',
    value: income.value,
    currency: income.currency,
    frequency: income.frequency,
    nextDate: first,
    endDate: income.endDate ?? null,
    accountId,
    creationMode,
    weekendRule: 'previous',
    incomeId: income.id,
  });
  // « Je l'ai déjà reçu »: the first payment, on or before today, confirmed at
  // once — the same confirmation as « Reçu », so never credited twice.
  // « Déjà dans le solde de départ » (recette R12-03): the same, as « included » —
  // a real income of its month, taken back out of the starting balance.
  if ((received === true || received === 'included') && first <= new Date()) {
    try {
      await recordOccurrence(prisma, userId, { recurrenceId: recurrence.id, dueDate: first, action: received === true ? 'confirm' : 'included' });
    } catch (err) {
      if (err.details?.reason !== 'futureDate') throw err;
    }
  }
  return recurrence;
}

// After an income is corrected: its recurrence follows. An income that had
// none gets one when the person now gives an account or a date.
export async function syncRecurrence(prisma, userId, income, { accountId, nextDate, creationMode, fundsNextMonth } = {}) {
  const linked = await linkedRecurrences(prisma, userId, income.id);
  if (linked.length === 0) {
    if (accountId === undefined && nextDate === undefined) return null;
    return attachRecurrence(prisma, userId, income, { accountId: accountId ?? null, nextDate: nextDate ?? null, fundsNextMonth, ...(creationMode ? { creationMode } : {}) });
  }
  const fields = {
    label: income.label,
    value: income.value,
    frequency: income.frequency,
    endDate: income.endDate ?? null,
    ...(accountId !== undefined ? { accountId } : {}),
    ...(nextDate ? { nextDate } : {}),
    ...(creationMode ? { creationMode } : {}),
    ...(fundsNextMonth !== undefined ? { fundsNextMonth } : {}),
  };
  for (const row of linked) await updateRecurrence(prisma, userId, row.id, fields);
  return linked[0];
}

export async function archiveRecurrences(prisma, userId, incomeId, archived) {
  for (const row of await linkedRecurrences(prisma, userId, incomeId)) {
    if (Boolean(row.archivedAt) !== archived) await setRecurrenceArchived(prisma, userId, row.id, archived);
  }
}

export async function deleteRecurrences(prisma, userId, incomeId) {
  for (const row of await linkedRecurrences(prisma, userId, incomeId)) await deleteRecurrence(prisma, userId, row.id, { reason: 'income deleted' });
}

// R29 (2026-12-03): « il faut unifier les sources de revenus ». An income
// followed from the calendar is a declared income too — the same one: it is
// listed with the incomes, and correcting it from either side corrects both.
// An income declared earlier under the same name, without a recurrence of its
// own, is taken over rather than declared again.
export async function ensureIncomeOf(prisma, userId, recurrence) {
  if (!recurrence || recurrence.kind !== 'income' || recurrence.incomeId) return recurrence;
  const declared = await prisma.finIncome.findMany({
    where: { userId, deletedAt: null, archivedAt: null, currency: recurrence.currency, label: recurrence.label },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
  });
  let incomeId = null;
  for (const row of declared) {
    if ((await linkedRecurrences(prisma, userId, row.id)).length === 0) {
      incomeId = row.id;
      break;
    }
  }
  if (!incomeId) {
    const body = { label: recurrence.label, value: recurrence.value, currency: recurrence.currency, frequency: recurrence.frequency, startDate: recurrence.nextDate, endDate: recurrence.endDate ?? null };
    let income;
    try {
      income = await createIncome(prisma, userId, { ...body, categoryId: recurrence.categoryId ?? null });
    } catch (err) {
      // A category that is not an income's: the income is declared without one.
      if (err.status !== 422 && err.status !== 404) throw err;
      income = await createIncome(prisma, userId, body);
    }
    incomeId = income.id;
  }
  await prisma.finRecurrence.update({ where: { id: recurrence.id }, data: { incomeId } });
  return { ...recurrence, incomeId };
}
