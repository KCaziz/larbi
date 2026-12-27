import { HttpError } from '../utils/httpError.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { createNotification } from './finNotification.service.js';
import { documentSettlement, documentTotal, isIssuedInvoice } from './finBusinessView.service.js';
import { CLIENT_CATEGORIES, CREDIT_WARNING_SHARE, FOLLOW_UP_AFTER_DAYS } from '../constants/finBusiness.js';
import { neutralise } from '../utils/csvSafe.js';
import { salesMeasures } from './finSalesMeasures.service.js';

/**
 * ECR-0075 (2026-12-07) — clients and their « carnet de dettes ».
 *
 * What a client owes is never stored: it is the sum of what remains due on its
 * issued sale invoices (payments and credit notes deducted), in the currency of
 * the organisation. A credit limit is optional; when one is set, an invoice
 * issued on credit that would take the client beyond it is refused unless a
 * person allowed to approve says so — and that approval is journaled.
 */

const activeFilter = { archivedAt: null, deletedAt: null };
const DAY = 86_400_000;
const dayOf = (date) => (date ? new Date(date).toISOString().slice(0, 10) : null);
const startOfDay = (now = new Date()) => new Date(now.toISOString().slice(0, 10));
const canDo = (ctx, action) => (ctx.permissions ?? []).includes(action);
const pick = (object, keys) => Object.fromEntries(keys.map((key) => [key, object[key]]));

async function openSales(prisma, businessId, contactId = null) {
  const invoices = await prisma.finBusinessDocument.findMany({
    where: { businessId, kind: 'sale', docType: 'invoice', state: 'issued', ...(contactId ? { contactId } : {}), ...activeFilter },
    orderBy: [{ issuedAt: 'asc' }],
  });
  if (invoices.length === 0) return [];
  const ids = invoices.map((d) => d.id);
  const [payments, credits] = await Promise.all([
    prisma.finBusinessPayment.findMany({ where: { businessId, documentId: { in: ids }, ...activeFilter } }),
    prisma.finBusinessDocument.findMany({ where: { businessId, docType: 'credit_note', relatedId: { in: ids }, ...activeFilter } }),
  ]);
  return invoices
    .filter((d) => isIssuedInvoice(d))
    .map((d) => ({ document: d, settlement: documentSettlement(d, payments, credits), payments: payments.filter((p) => p.documentId === d.id) }));
}

const daysLate = (document, now) => (document.dueAt && new Date(document.dueAt) < startOfDay(now) ? Math.floor((startOfDay(now) - new Date(document.dueAt)) / DAY) : 0);

/** What a client owes now, in the organisation's currency. */
export async function clientExposure(prisma, businessId, contactId) {
  const open = await openSales(prisma, businessId, contactId);
  return open.reduce((sum, o) => sum + Math.max(0, o.settlement.outstanding), 0);
}

/**
 * Before an invoice on credit is issued to a client with a limit. Returns null
 * when nothing is to be said, or the approval to journal with the invoice.
 * « Plafond dépassé : vente crédit requiert approbation. »
 */
export async function checkCreditLimit(prisma, ctx, { contactId, amount, approved = false }) {
  if (!contactId || !(amount > 0)) return null;
  const contact = await prisma.finBusinessContact.findFirst({ where: { id: contactId, businessId: ctx.business.id, kind: 'client' }, select: { id: true, name: true, creditLimit: true } });
  if (!contact || contact.creditLimit === null || contact.creditLimit === undefined) return null;
  const encours = await clientExposure(prisma, ctx.business.id, contactId);
  const apres = encours + amount;
  if (apres <= contact.creditLimit) return null;
  const details = { reason: 'creditLimitExceeded', plafond: contact.creditLimit, encours, apres, devise: ctx.business.currency };
  if (!approved) throw new HttpError(422, 'Credit limit exceeded: this sale on credit needs an approval', details);
  if (!canDo(ctx, 'customers.credit')) throw new HttpError(403, 'Your role cannot approve a sale beyond the credit limit', { reason: 'creditApprovalForbidden' });
  return { contactId: contact.id, name: contact.name, plafond: contact.creditLimit, encours, apres };
}

export async function journalCreditOverride(tx, ctx, override, documentId, number) {
  if (!override) return;
  await journal(tx, {
    businessId: ctx.business.id,
    actorId: ctx.member.userId,
    action: 'customer.creditApproved',
    objectType: 'contact',
    objectId: override.contactId,
    details: { document: documentId, number, plafond: override.plafond, encours: override.encours, apres: override.apres },
  });
}

// ---- the view of what clients owe ------------------------------------------

function creditState(limit, owed) {
  if (limit === null || limit === undefined) return 'sansPlafond';
  if (owed > limit) return 'depasse';
  if (limit > 0 && owed >= limit * CREDIT_WARNING_SHARE) return 'proche';
  return 'ok';
}

async function notifyFollowUps(prisma, ctx, now) {
  const due = await prisma.finBusinessContactReminder.findMany({
    where: { businessId: ctx.business.id, notifiedAt: null, nextActionAt: { lte: now } },
    include: { contact: { select: { id: true, name: true } } },
  });
  if (due.length === 0) return;
  const managers = await prisma.finOrganizationMember.findMany({ where: { businessId: ctx.business.id, status: 'active', role: { in: ['owner', 'finance_manager'] }, userId: { not: null } }, select: { userId: true } });
  for (const r of due) {
    const owed = await clientExposure(prisma, ctx.business.id, r.contactId);
    if (owed > 0) {
      for (const { userId } of managers) {
        await createNotification(prisma, userId, { type: 'client_followup', params: { organisation: ctx.business.name, client: r.contact.name, date: dayOf(r.nextActionAt) }, link: '/pro/ventes', referenceId: `client-reminder:${r.id}` });
      }
    }
    await prisma.finBusinessContactReminder.update({ where: { id: r.id }, data: { notifiedAt: now } });
  }
}

/**
 * « Fiche client, paiements, factures ouvertes, concentration » — the list of
 * clients with what each owes, its limit, its oldest delay, its last reminder.
 */
export async function customersView(prisma, ctx, now = new Date()) {
  const businessId = ctx.business.id;
  await notifyFollowUps(prisma, ctx, now);
  const [clients, open, docReminders, clientReminders] = await Promise.all([
    prisma.finBusinessContact.findMany({ where: { businessId, kind: 'client', ...activeFilter }, orderBy: { name: 'asc' } }),
    openSales(prisma, businessId),
    prisma.finBusinessReminder.findMany({ where: { businessId, document: { kind: 'sale' } }, select: { sentAt: true, nextActionAt: true, document: { select: { contactId: true } } } }),
    prisma.finBusinessContactReminder.findMany({ where: { businessId }, select: { contactId: true, sentAt: true, nextActionAt: true } }),
  ]);
  const owedOf = (contactId) => open.filter((o) => o.document.contactId === contactId && o.settlement.outstanding > 0);
  const remindersOf = (contactId) => [...docReminders.filter((r) => r.document?.contactId === contactId), ...clientReminders.filter((r) => r.contactId === contactId)].sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt));

  const rows = clients.map((c) => {
    const owed = owedOf(c.id);
    const encours = owed.reduce((sum, o) => sum + o.settlement.outstanding, 0);
    const late = owed.filter((o) => daysLate(o.document, now) > 0);
    const retard = late.reduce((sum, o) => sum + o.settlement.outstanding, 0);
    const oldest = late.reduce((max, o) => Math.max(max, daysLate(o.document, now)), 0);
    const reminders = remindersOf(c.id);
    const last = reminders[0] ?? null;
    const nextAction = reminders.map((r) => r.nextActionAt).filter(Boolean).sort((a, b) => new Date(a) - new Date(b)).find((d) => new Date(d) >= startOfDay(now)) ?? null;
    // « Retard selon politique : rappel » — late, and no reminder for FOLLOW_UP_AFTER_DAYS days.
    const aRelancer = retard > 0 && (!last || now - new Date(last.sentAt) > FOLLOW_UP_AFTER_DAYS * DAY);
    return {
      id: c.id,
      nom: c.name,
      categorie: c.category,
      email: c.email,
      telephone: c.phone,
      version: c.version,
      plafond: c.creditLimit,
      encours,
      facturesOuvertes: owed.length,
      retard,
      retardMaxJours: oldest,
      utilisation: c.creditLimit ? Math.round((encours / c.creditLimit) * 1000) / 10 : null,
      etatPlafond: creditState(c.creditLimit, encours),
      dernierRappel: last ? dayOf(last.sentAt) : null,
      prochaineAction: dayOf(nextAction),
      aRelancer,
      // R61-1 (MES-0034, MES-0037): of this client's invoices that fell due, the share still unpaid and the share paid.
      ...pick(salesMeasures({ rows: open.filter((o) => o.document.contactId === c.id), currency: ctx.business.currency, now }), ['tauxImpayeEchu', 'tauxRecouvrement']),
    };
  });

  const total = rows.reduce((sum, r) => sum + r.encours, 0);
  const ranked = rows.filter((r) => r.encours > 0).sort((a, b) => b.encours - a.encours);
  const share = (value) => (total > 0 ? Math.round((value / total) * 1000) / 10 : null);
  const anonymous = open.filter((o) => !o.document.contactId && o.settlement.outstanding > 0);
  return {
    devise: ctx.business.currency,
    clients: rows,
    totaux: {
      encours: total,
      retard: rows.reduce((sum, r) => sum + r.retard, 0),
      clientsDebiteurs: ranked.length,
      depassements: rows.filter((r) => r.etatPlafond === 'depasse').length,
      aRelancer: rows.filter((r) => r.aRelancer).length,
    },
    concentration: {
      premier: ranked[0] ? { id: ranked[0].id, nom: ranked[0].nom, part: share(ranked[0].encours) } : null,
      troisPremiers: ranked.length ? share(ranked.slice(0, 3).reduce((sum, r) => sum + r.encours, 0)) : null,
    },
    sansClient: { encours: anonymous.reduce((sum, o) => sum + o.settlement.outstanding, 0), factures: anonymous.length },
    // R61-1 (MES-0032, 0034, 0037): the portfolio's open receivables and rates, by the client's own definitions.
    mesures: pick(salesMeasures({ rows: open, currency: ctx.business.currency, now }), ['creancesOuvertes', 'tauxImpayeEchu', 'tauxRecouvrement', 'retardMax']),
    categories: CLIENT_CATEGORIES,
  };
}

async function findClient(prisma, businessId, id) {
  const client = await prisma.finBusinessContact.findFirst({ where: { id, businessId, kind: 'client', ...activeFilter } });
  if (!client) throw new HttpError(404, 'Client not found', { reason: 'clientNotFound' });
  return client;
}

/** One client: its open invoices, its payments, its reminders (on invoices and on the whole account). */
export async function customerSheet(prisma, ctx, id, now = new Date()) {
  const businessId = ctx.business.id;
  const client = await findClient(prisma, businessId, id);
  const all = await openSales(prisma, businessId, id);
  const [docReminders, clientReminders] = await Promise.all([
    prisma.finBusinessReminder.findMany({ where: { businessId, document: { contactId: id } }, include: { document: { select: { number: true } } } }),
    prisma.finBusinessContactReminder.findMany({ where: { businessId, contactId: id } }),
  ]);
  const owed = all.filter((o) => o.settlement.outstanding > 0);
  const encours = owed.reduce((sum, o) => sum + o.settlement.outstanding, 0);
  const paiements = all
    .flatMap((o) => o.payments.map((p) => ({ id: p.id, date: dayOf(p.receivedAt), montant: p.value, devise: p.currency, mode: p.method, facture: o.document.number })))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 20);
  const rappels = [
    ...docReminders.map((r) => ({ id: r.id, portee: 'facture', facture: r.document?.number ?? null, canal: r.channel, date: dayOf(r.sentAt), note: r.note, prochaineAction: dayOf(r.nextActionAt), montant: null })),
    ...clientReminders.map((r) => ({ id: r.id, portee: 'client', facture: null, canal: r.channel, date: dayOf(r.sentAt), note: r.note, prochaineAction: dayOf(r.nextActionAt), montant: r.amountDue })),
  ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return {
    devise: ctx.business.currency,
    client: { id: client.id, nom: client.name, categorie: client.category, email: client.email, telephone: client.phone, plafond: client.creditLimit, version: client.version },
    encours,
    etatPlafond: creditState(client.creditLimit, encours),
    disponible: client.creditLimit === null ? null : Math.max(0, client.creditLimit - encours),
    facturesOuvertes: owed.map((o) => ({
      id: o.document.id,
      numero: o.document.number,
      emiseLe: dayOf(o.document.issuedAt),
      echeance: dayOf(o.document.dueAt),
      total: documentTotal(o.document),
      resteDu: o.settlement.outstanding,
      retardJours: daysLate(o.document, now),
    })),
    paiements,
    rappels,
    // R61-1 (MES-0038, MES-0042): this client's open receivables and recovery rate of its invoices that fell due.
    mesures: pick(salesMeasures({ rows: all, currency: ctx.business.currency, now }), ['devise', 'arrete', 'periode', 'creancesOuvertes', 'tauxImpayeEchu', 'tauxRecouvrement', 'retardMax']),
  };
}

/** The limit and the category of a client. Changing the limit is a credit decision. */
export async function updateCustomer(prisma, ctx, id, body) {
  const client = await findClient(prisma, ctx.business.id, id);
  checkVersion(client, String(body.version));
  if (body.creditLimit !== undefined && body.creditLimit !== client.creditLimit && !canDo(ctx, 'customers.credit')) {
    throw new HttpError(403, 'Your role cannot set a credit limit', { reason: 'creditApprovalForbidden' });
  }
  const data = {};
  if (body.creditLimit !== undefined) data.creditLimit = body.creditLimit;
  if (body.category !== undefined) data.category = body.category;
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessContact.updateMany({ where: { id, version: client.version }, data: { ...data, version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'stateChanged' });
    await journal(tx, {
      businessId: ctx.business.id,
      actorId: ctx.member.userId,
      action: 'customer.updated',
      objectType: 'contact',
      objectId: id,
      details: { ...(data.creditLimit !== undefined ? { plafondAvant: client.creditLimit, plafond: data.creditLimit } : {}), ...(data.category !== undefined ? { categorie: data.category } : {}) },
    });
    return tx.finBusinessContact.findUnique({ where: { id } });
  });
}

/** « Enregistrer rappel » for everything the client owes. FINCLUDIA sends nothing. */
export async function recordCustomerReminder(prisma, ctx, id, body) {
  const businessId = ctx.business.id;
  const client = await findClient(prisma, businessId, id);
  const owed = await clientExposure(prisma, businessId, id);
  if (owed <= 0) throw new HttpError(409, 'Nothing is due by this client', { reason: 'nothingDue' });
  const sentAt = body.sentAt ?? new Date();
  if (body.nextActionAt && body.nextActionAt < sentAt) throw new HttpError(422, 'The next action follows the reminder', { reason: 'datesOutOfOrder' });
  return prisma.$transaction(async (tx) => {
    const reminder = await tx.finBusinessContactReminder.create({
      data: { businessId, contactId: id, channel: body.channel, sentAt, note: body.note ?? null, nextActionAt: body.nextActionAt ?? null, amountDue: owed, actorId: ctx.member.userId },
    });
    await journal(tx, { businessId, actorId: ctx.member.userId, action: 'customer.reminded', objectType: 'contact', objectId: id, details: { client: client.name, canal: body.channel, montant: owed } });
    return reminder;
  });
}

const csvCell = (value) => {
  if (value === null || value === undefined) return '';
  const text = neutralise(value);
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const units = (minor) => (minor === null || minor === undefined ? '' : (minor / 100).toFixed(2).replace('.', ','));
const STATE_FR = { sansPlafond: 'Sans plafond', ok: 'Dans le plafond', proche: 'Proche du plafond', depasse: 'Plafond dépassé' };
const CATEGORY_FR = { particulier: 'Particulier', professionnel: 'Professionnel', revendeur: 'Revendeur', administration: 'Administration', autre: 'Autre' };

export async function customersCsv(prisma, ctx) {
  const view = await customersView(prisma, ctx);
  const head = ['Client', 'Catégorie', `Encours (${view.devise})`, `Dont en retard (${view.devise})`, 'Retard le plus ancien (jours)', 'Factures ouvertes', `Plafond (${view.devise})`, 'État du plafond', 'Dernier rappel', 'Prochaine action'];
  const lines = view.clients.map((c) => [c.nom, CATEGORY_FR[c.categorie] ?? '', units(c.encours), units(c.retard), c.retardMaxJours, c.facturesOuvertes, units(c.plafond), STATE_FR[c.etatPlafond], c.dernierRappel ?? '', c.prochaineAction ?? '']);
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'customer.exported', objectType: 'organisation', objectId: ctx.business.id, details: { lignes: lines.length } });
  return { name: `encours-clients-${dayOf(new Date())}.csv`, body: '﻿' + [head, ...lines].map((l) => l.map(csvCell).join(';')).join('\r\n') + '\r\n' };
}
