import { HttpError } from '../utils/httpError.js';
import { createDocument } from './finBusiness.service.js';
import { journal } from './finOrganization.service.js';

// ECR-0253 (2026-12-07): facturation récurrente et abonnements (Professions libérales, Auto-entrepreneurs,
// Micro-importation, Startups, PME, Commerce international).
//   Champs : client ; contrat ; périodicité ; prix ; date prochaine émission.
//   Sorties : échéances récurrentes ; factures brouillon ; prévision.
//   Actions : créer modèle ; suspendre ; générer brouillons.
//   MES-0486 : MRR contrat = somme des revenus mensuels contractuels éligibles (contracts in force).
// A generated invoice is a DRAFT of the ordinary cycle: it is checked, then issued (numbered) there.

export const PERIODICITIES = ['mensuel', 'trimestriel', 'semestriel', 'annuel'];
export const MONTHS_OF = { mensuel: 1, trimestriel: 3, semestriel: 6, annuel: 12 };
export const RECURRING_STATUSES = ['actif', 'suspendu', 'termine'];
// At most this many periods are caught up in one generation (a contract left aside for years).
const CATCH_UP = 24;

const dayOf = (value) => new Date(`${String(value instanceof Date ? value.toISOString() : value).slice(0, 10)}T00:00:00.000Z`);
const iso = (date) => date.toISOString().slice(0, 10);

/** The same day N months later; the 31st becomes the last day of a shorter month (31 Jan → 28/29 Feb). */
export function addMonths(date, months) {
  const d = dayOf(date);
  const day = d.getUTCDate();
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return target;
}

const monthly = (c) => c.amountExcl / MONTHS_OF[c.periodicity];
const inForce = (c, on) => c.status === 'actif' && (!c.endsOn || dayOf(c.endsOn) >= on);

function view(c) {
  return {
    id: c.id,
    client: c.contact ? { id: c.contact.id, nom: c.contact.name } : { id: c.contactId, nom: null },
    contrat: c.contract,
    periodicite: c.periodicity,
    montantHt: c.amountExcl,
    taxe: c.taxAmount,
    prochaineEmission: iso(dayOf(c.nextIssueOn)),
    fin: c.endsOn ? iso(dayOf(c.endsOn)) : null,
    statut: c.status,
    version: c.version,
    revenuMensuel: Math.round(monthly(c)),
    brouillons: (c.runs ?? []).filter((r) => r.documentId).length,
  };
}

/** The dates a contract invoices from `from` to `until` included (its end date respected). */
function dueDates(c, until, limit = CATCH_UP) {
  const dates = [];
  let next = dayOf(c.nextIssueOn);
  while (next <= until && dates.length < limit && (!c.endsOn || next <= dayOf(c.endsOn))) {
    dates.push(next);
    next = addMonths(next, MONTHS_OF[c.periodicity]);
  }
  return { dates, next };
}

export async function recurringBoard(prisma, { business }, now = new Date()) {
  const today = dayOf(now);
  const rows = await prisma.finBusinessRecurringContract.findMany({
    where: { businessId: business.id },
    include: { contact: { select: { id: true, name: true } }, runs: { select: { documentId: true } } },
    orderBy: [{ status: 'asc' }, { nextIssueOn: 'asc' }],
  });
  const active = rows.filter((c) => inForce(c, today));
  // « Prévision » : what the contracts in force will invoice, month by month, over the next 12 months.
  const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const prevision = Array.from({ length: 12 }, (_, i) => {
    const from = addMonths(start, i);
    return { mois: iso(from).slice(0, 7), montantHt: 0, factures: 0 };
  });
  const horizonEnd = new Date(addMonths(start, 12).getTime() - 86_400_000);
  for (const c of active) {
    for (const date of dueDates(c, horizonEnd, 12 * 31).dates) {
      const slot = prevision.find((p) => p.mois === iso(date).slice(0, 7));
      if (slot) {
        slot.montantHt += c.amountExcl;
        slot.factures += 1;
      }
    }
  }
  const drafts = await prisma.finBusinessDocument.findMany({
    where: { businessId: business.id, id: { in: rows.flatMap((c) => c.runs.map((r) => r.documentId)).filter(Boolean) }, state: 'draft' },
    select: { id: true, label: true, issuedAt: true, amountExcl: true, taxAmount: true, contactId: true },
    orderBy: { issuedAt: 'asc' },
  });
  return {
    contrats: rows.map(view),
    // « Échéances récurrentes » : the contracts in force, by next issue date; « à générer » when it is due.
    echeances: active.map((c) => ({ id: c.id, contrat: c.contract, client: c.contact?.name ?? null, date: iso(dayOf(c.nextIssueOn)), montantHt: c.amountExcl, due: dayOf(c.nextIssueOn) <= today })),
    brouillons: drafts.map((d) => ({ id: d.id, libelle: d.label, date: d.issuedAt, montantHt: d.amountExcl, taxe: d.taxAmount })),
    indicateurs: {
      // MES-0486; null (« non calculable »), not 0, without any contract in force.
      mrr: active.length ? Math.round(active.reduce((total, c) => total + monthly(c), 0)) : null,
      contratsActifs: active.length,
      contratsSuspendus: rows.filter((c) => c.status === 'suspendu').length,
      aGenerer: active.filter((c) => dayOf(c.nextIssueOn) <= today).length,
    },
    prevision,
    devise: business.currency,
  };
}

async function ownContract(prisma, businessId, id) {
  const row = await prisma.finBusinessRecurringContract.findFirst({ where: { id, businessId } });
  if (!row) throw new HttpError(404, 'Not found');
  return row;
}

async function assertClient(prisma, businessId, contactId) {
  const contact = await prisma.finBusinessContact.findFirst({ where: { id: contactId, businessId, archivedAt: null, deletedAt: null } });
  if (!contact) throw new HttpError(404, 'Contact not found', { reason: 'contactNotFound' });
  if (contact.kind !== 'client') throw new HttpError(422, 'A recurring invoice goes to a client', { reason: 'contactKindMismatch', expected: 'client' });
}

export async function createContract(prisma, ctx, body) {
  await assertClient(prisma, ctx.business.id, body.clientId);
  if (body.fin && body.fin < body.prochaineEmission) throw new HttpError(422, 'The end is before the first issue', { reason: 'endBeforeStart' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finBusinessRecurringContract.create({
      data: {
        businessId: ctx.business.id,
        contactId: body.clientId,
        contract: body.contrat,
        periodicity: body.periodicite,
        amountExcl: body.montantHt,
        taxAmount: body.taxe ?? 0,
        nextIssueOn: dayOf(body.prochaineEmission),
        endsOn: body.fin ? dayOf(body.fin) : null,
      },
      include: { contact: { select: { id: true, name: true } } },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'recurring.created', objectType: 'recurringContract', objectId: row.id, details: { periodicity: row.periodicity, amountExcl: row.amountExcl } });
    return view(row);
  });
}

/** Change the terms, suspend, resume or end a contract — always from the version read (never overwrite). */
export async function updateContract(prisma, ctx, id, body) {
  const current = await ownContract(prisma, ctx.business.id, id);
  if (current.status === 'termine') throw new HttpError(409, 'An ended contract is not changed', { reason: 'contractEnded' });
  if (body.version !== current.version) throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict' });
  const data = {
    ...(body.contrat !== undefined ? { contract: body.contrat } : {}),
    ...(body.periodicite !== undefined ? { periodicity: body.periodicite } : {}),
    ...(body.montantHt !== undefined ? { amountExcl: body.montantHt } : {}),
    ...(body.taxe !== undefined ? { taxAmount: body.taxe } : {}),
    ...(body.prochaineEmission !== undefined ? { nextIssueOn: dayOf(body.prochaineEmission) } : {}),
    ...(body.fin !== undefined ? { endsOn: body.fin ? dayOf(body.fin) : null } : {}),
    ...(body.statut !== undefined ? { status: body.statut } : {}),
  };
  const next = data.nextIssueOn ?? current.nextIssueOn;
  const end = data.endsOn === undefined ? current.endsOn : data.endsOn;
  if (end && dayOf(end) < dayOf(next) && (data.status ?? current.status) !== 'termine') throw new HttpError(422, 'The end is before the next issue', { reason: 'endBeforeStart' });
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessRecurringContract.updateMany({ where: { id, version: current.version }, data: { ...data, version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict' });
    const action = body.statut === 'suspendu' ? 'recurring.suspended' : body.statut === 'actif' && current.status === 'suspendu' ? 'recurring.resumed' : body.statut === 'termine' ? 'recurring.ended' : 'recurring.updated';
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action, objectType: 'recurringContract', objectId: id, details: { fields: Object.keys(data) } });
    return view(await tx.finBusinessRecurringContract.findUnique({ where: { id }, include: { contact: { select: { id: true, name: true } } } }));
  });
}

/**
 * « Générer brouillons » : every period due up to `until` (today by default) of every contract in force becomes
 * a draft invoice. Replayed, it creates nothing twice: each period is claimed once (unique contract + date).
 */
export async function generateDrafts(prisma, ctx, { jusquau, contratId } = {}, now = new Date()) {
  const until = dayOf(jusquau ?? now);
  const rows = await prisma.finBusinessRecurringContract.findMany({
    where: { businessId: ctx.business.id, status: 'actif', nextIssueOn: { lte: until }, ...(contratId ? { id: contratId } : {}) },
    include: { contact: { select: { id: true, name: true, archivedAt: true, deletedAt: true } } },
  });
  const created = [];
  const skipped = [];
  for (const c of rows) {
    if (!c.contact || c.contact.archivedAt || c.contact.deletedAt) {
      skipped.push({ id: c.id, contrat: c.contract, raison: 'clientArchived' });
      continue;
    }
    const { dates, next } = dueDates(c, until);
    for (const date of dates) {
      let run;
      try {
        run = await prisma.finBusinessRecurringRun.create({ data: { contractId: c.id, periodOn: date } });
      } catch (err) {
        if (err.code === 'P2002') continue; // already generated (another click, another person)
        throw err;
      }
      try {
        const doc = await createDocument(prisma, ctx, {
          kind: 'sale',
          draft: true,
          contactId: c.contactId,
          label: `${c.contract} — ${iso(date)}`.slice(0, 200),
          issuedAt: date,
          currency: ctx.business.currency,
          taxAmount: c.taxAmount,
          lines: [{ label: c.contract.slice(0, 200), quantity: 1, unitPrice: c.amountExcl }],
        });
        await prisma.finBusinessRecurringRun.update({ where: { id: run.id }, data: { documentId: doc.id } });
        created.push({ id: doc.id, contratId: c.id, date: iso(date), montantHt: c.amountExcl });
      } catch (err) {
        await prisma.finBusinessRecurringRun.delete({ where: { id: run.id } });
        throw err;
      }
    }
    // The next issue date moves past what was generated; the end date reached, the contract ends.
    const ended = c.endsOn && next > dayOf(c.endsOn);
    await prisma.finBusinessRecurringContract.updateMany({ where: { id: c.id, nextIssueOn: { lt: next } }, data: { nextIssueOn: next, ...(ended ? { status: 'termine' } : {}), version: { increment: 1 } } });
  }
  if (created.length) {
    await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'recurring.generated', objectType: 'organisation', objectId: ctx.business.id, details: { drafts: created.length } });
  }
  return { generes: created, ignores: skipped };
}
