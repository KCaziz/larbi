import { emitFirmEvent } from './finFirmApi.service.js';
import { createHash } from 'node:crypto';
import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { entryTotals, isValidAccount, ledgerAnomalies } from './finLedgerView.js';
import { regimeOf } from './finTax.service.js';
import { firmMember, mandateFor } from './finAccountingFirm.service.js';

/**
 * Complement 3, « Circuit de validation des dossiers comptables » (2026-12-19).
 * One closing file per organisation and year:
 *   saisie → revue → visa1 → visa2 → autorise → depose → archive
 *                    (rejete → revue after a refusal of the filing)
 * - the pre-control reads the books (balance, drafts, accounts, bank checks,
 *   closed months) and blocks on what the text marks « bloquant »;
 * - the 7 cycles each carry a person in charge, a conclusion and a visa;
 * - a visa signs a fingerprint of the year's validated entries: any change of
 *   those entries voids the visas and sends the file back to review;
 * - visa 1 by a reviewer of the firm, not the preparer; visa 2 by an expert
 *   whose title the platform verified, distinct from visa 1 and the preparer;
 * - without a firm, the holder approves after the review: no professional
 *   visa is simulated;
 * - the declaration follows the confirmed regime (never a G4 on the IFU);
 * - filed only with a reference and a proof; filed ≠ paid (payments apart).
 * FINCLUDIA prepares and follows: it does not file with the administration.
 */

export const CLOSING_STATUSES = ['saisie', 'revue', 'visa1', 'visa2', 'autorise', 'depose', 'rejete', 'archive'];
export const CLOSING_CYCLES = ['achats', 'ventes', 'stocks', 'immobilisations', 'tresorerie', 'paie', 'capitaux'];
export const CYCLE_STATES = ['a_faire', 'fait', 'sans_objet'];
// The annual return of each regime (complement 3, 04). The IFU never gets a G4.
export const DECLARATION_OF_REGIME = { reel: 'G4', irg: 'G11', bnc: 'G13', ifu: 'G12bis' };
const VISA_ROLES = ['manager', 'controller', 'expert'];

const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const yearRange = (year) => ({ gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) });
const blankCycles = () => CLOSING_CYCLES.map((key) => ({ key, state: 'a_faire', responsable: null, conclusion: null, visaById: null, visaAt: null }));
const cleared = { visa1ById: null, visa1At: null, visa1Fingerprint: null, visa1Comment: null, visa2ById: null, visa2At: null, visa2Fingerprint: null, visa2Comment: null, approvedById: null, approvedAt: null, approvedFingerprint: null };

/** The fingerprint of the year's validated entries (ids, dates, lines): what a visa signs. */
export function fingerprintOf(entries) {
  const rows = entries
    .filter((e) => e.status === 'validated')
    .map((e) => [e.id, day(e.date), ...[...e.lines].sort((a, b) => a.position - b.position).map((l) => `${l.account}:${Math.round(l.debit ?? 0)}:${Math.round(l.credit ?? 0)}`)].join('|'))
    .sort();
  return createHash('sha256').update(rows.join('\n')).digest('hex');
}

async function yearEntries(prisma, businessId, year) {
  return prisma.finLedgerEntry.findMany({ where: { businessId, date: yearRange(year) }, include: { lines: { orderBy: { position: 'asc' } } } });
}

/** The pre-control (complement 3, 02): blocking findings and warnings, computed from the books. */
export async function precontrol(prisma, business, year) {
  const [entries, periods, bankChecks] = await Promise.all([
    yearEntries(prisma, business.id, year),
    prisma.finLedgerPeriod.findMany({ where: { businessId: business.id, period: { startsWith: `${year}-` } } }),
    prisma.finLedgerBankCheck.findMany({ where: { businessId: business.id, checkedAt: yearRange(year) } }),
  ]);
  const closed = periods.filter((p) => p.status === 'closed').map((p) => p.period);
  const anomalies = ledgerAnomalies(entries, { closedPeriods: closed });
  const blocking = [];
  const warnings = [];
  const validated = entries.filter((e) => e.status === 'validated');
  const drafts = entries.filter((e) => e.status === 'draft');
  if (validated.length === 0) blocking.push({ kind: 'noEntries' });
  const unbalanced = validated.filter((e) => !entryTotals(e.lines).balanced);
  if (unbalanced.length) blocking.push({ kind: 'unbalanced', n: unbalanced.length });
  const invalid = entries.filter((e) => e.lines.some((l) => !isValidAccount(l.account)));
  if (invalid.length) blocking.push({ kind: 'invalidAccount', n: invalid.length });
  if (drafts.length) blocking.push({ kind: 'drafts', n: drafts.length });
  if (anomalies.some((a) => a.kind === 'draftInClosedPeriod')) blocking.push({ kind: 'draftInClosedPeriod' });
  const regime = regimeOf(business);
  if (!regime) blocking.push({ kind: 'regimeUnknown' });
  // The balance of the year, overall.
  const totals = validated.reduce((t, e) => {
    const x = entryTotals(e.lines);
    return { debit: t.debit + x.debit, credit: t.credit + x.credit };
  }, { debit: 0, credit: 0 });
  if (Math.round(totals.debit) !== Math.round(totals.credit)) blocking.push({ kind: 'trialBalance', ecart: totals.debit - totals.credit });
  // Warnings: doubtful duplicates, suspense account, bank accounts never reconciled, months not closed.
  const seen = new Map();
  let duplicates = 0;
  for (const e of validated) {
    const x = entryTotals(e.lines);
    const key = `${e.journal}|${day(e.date)}|${Math.round(x.debit)}|${e.label ?? ''}`;
    if (seen.has(key)) duplicates += 1;
    else seen.set(key, e.id);
  }
  if (duplicates) warnings.push({ kind: 'duplicates', n: duplicates });
  const suspense = anomalies.find((a) => a.kind === 'suspense');
  if (suspense) warnings.push({ kind: 'suspense', ecart: suspense.ecart });
  const bankAccounts = [...new Set(validated.flatMap((e) => e.lines).map((l) => l.account).filter((a) => /^5[0-9]/.test(a)).map((a) => a.slice(0, 3)))];
  const unchecked = bankAccounts.filter((a) => !bankChecks.some((c) => c.account.startsWith(a)));
  if (unchecked.length) warnings.push({ kind: 'bankNotReconciled', accounts: unchecked });
  const open = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`).filter((p) => !closed.includes(p));
  if (open.length) warnings.push({ kind: 'monthsOpen', n: open.length });
  return { checkedAt: new Date().toISOString(), blocking, warnings, fingerprint: fingerprintOf(entries), entries: validated.length, regime };
}

async function fileOf(prisma, business, year, { create = false } = {}) {
  let file = await prisma.finClosingFile.findUnique({ where: { businessId_year: { businessId: business.id, year } }, include: { events: { orderBy: { createdAt: 'asc' } } } });
  if (!file && create) {
    file = await prisma.finClosingFile.create({ data: { businessId: business.id, year, cycles: blankCycles(), payments: [], declaration: DECLARATION_OF_REGIME[regimeOf(business)] ?? null }, include: { events: true } });
  }
  return file;
}

const preparerOf = (file) => [...(file?.events ?? [])].reverse().find((e) => e.action === 'soumettre')?.actorId ?? null;

async function firmInForce(prisma, businessId) {
  const now = new Date();
  const mandates = await prisma.finFirmMandate.findMany({ where: { businessId, revokedAt: null, finance: true, startsAt: { lte: now } } });
  return mandates.find((m) => !m.endsAt || m.endsAt > now) ?? null;
}

function view(file, { business, year, control, firm, actor }) {
  const cycles = file?.cycles ?? blankCycles();
  const regime = regimeOf(business);
  const status = file?.status ?? 'saisie';
  const fingerprintNow = control?.fingerprint ?? null;
  const signed = file?.visa1Fingerprint ?? file?.approvedFingerprint ?? null;
  const paid = file?.paidAmount ?? 0;
  return {
    annee: year,
    statut: status,
    version: file?.version ?? 0,
    mode: firm ? 'cabinet' : 'autonome',
    regime,
    declaration: DECLARATION_OF_REGIME[regime] ?? null,
    cycles,
    cyclesFaits: cycles.filter((c) => c.state !== 'a_faire').length,
    controle: control,
    // A visa signs a version of the books; a change since then voids it.
    empreinteModifiee: Boolean(signed && fingerprintNow && signed !== fingerprintNow),
    visa1: file?.visa1ById ? { par: file.visa1ById, le: file.visa1At, commentaire: file.visa1Comment } : null,
    visa2: file?.visa2ById ? { par: file.visa2ById, le: file.visa2At, commentaire: file.visa2Comment } : null,
    approbation: file?.approvedById ? { par: file.approvedById, le: file.approvedAt } : null,
    depot: file?.filedAt ? { le: file.filedAt, reference: file.filingRef, preuve: file.filingProof } : null,
    rejet: file?.rejectReason ?? null,
    paiement: { du: file?.dueAmount ?? null, paye: paid, reste: file?.dueAmount != null ? Math.max(0, file.dueAmount - paid) : null, operations: file?.payments ?? [] },
    // complement 3, 07: filed ≠ paid; the dashboard keeps them apart.
    depose: Boolean(file?.filedAt),
    solde: file?.dueAmount != null ? paid >= file.dueAmount : null,
    archive: Boolean(file?.archivedAt),
    preparateur: preparerOf(file),
    historique: (file?.events ?? []).map((e) => ({ action: e.action, de: e.fromStatus, vers: e.toStatus, par: e.actorId, cote: e.actorKind, le: e.createdAt, commentaire: e.comment, preuve: e.proof })),
    actor,
  };
}

async function move(prisma, file, { actorId, actorKind, action, to, data = {}, comment = null, proof = null, fingerprint = null, businessId }) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finClosingFile.updateMany({ where: { id: file.id, version: file.version }, data: { ...data, ...(to ? { status: to } : {}), version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'stateChanged' });
    await tx.finClosingEvent.create({ data: { fileId: file.id, actorId, actorKind, action, fromStatus: file.status, toStatus: to ?? file.status, fingerprint, comment: comment?.slice(0, 500) ?? null, proof: proof?.slice(0, 300) ?? null } });
    await journal(tx, { businessId, actorId, action: `closing.${action}`, objectType: 'closingFile', objectId: file.id, details: { year: file.year, from: file.status, to: to ?? file.status, side: actorKind } });
  });
}

/** If the books changed after a visa or an approval, the file goes back to review (visas voided). */
async function voidIfChanged(prisma, file, control, actor, businessId) {
  const signed = file.visa1Fingerprint ?? file.approvedFingerprint;
  if (!signed || signed === control.fingerprint || ['saisie', 'revue', 'depose', 'rejete', 'archive'].includes(file.status)) return false;
  await move(prisma, file, { ...actor, action: 'visas_annules', to: 'revue', data: cleared, comment: 'books changed after the visa', fingerprint: control.fingerprint, businessId });
  return true;
}

function checkCyclesDone(file) {
  if ((file.cycles ?? []).some((c) => c.state === 'a_faire' || !c.conclusion)) throw new HttpError(409, 'Every cycle needs a conclusion first', { reason: 'cyclesOpen' });
}

function checkNoBlocking(control) {
  if (control.blocking.length) throw new HttpError(409, 'Blocking findings remain', { reason: 'precontrolBlocking', blocking: control.blocking });
}

// ---- the organisation's side ------------------------------------------------------------------

export async function closingOf(prisma, ctx, year) {
  const [file, control, firm] = await Promise.all([fileOf(prisma, ctx.business, year), precontrol(prisma, ctx.business, year), firmInForce(prisma, ctx.business.id)]);
  if (file && (await voidIfChanged(prisma, file, control, { actorId: ctx.member.userId, actorKind: 'org' }, ctx.business.id))) return closingOf(prisma, ctx, year);
  return view(file, { business: ctx.business, year, control, firm, actor: { cote: 'org', peutApprouver: ctx.role === 'owner', peutEcrire: ctx.permissions.includes('ledger.write') } });
}

/** One cycle of the review: state, person in charge, conclusion (complement 3, 03). */
export async function setCycle(prisma, actor, business, year, key, body) {
  const file = await fileOf(prisma, business, year, { create: true });
  if (!['saisie', 'revue'].includes(file.status)) throw new HttpError(409, 'The cycles are frozen at this stage', { reason: 'invalidTransition' });
  if (body.state && body.state !== 'a_faire' && !(body.conclusion ?? file.cycles.find((c) => c.key === key)?.conclusion)) throw new HttpError(422, 'A conclusion is needed', { reason: 'conclusionRequired' });
  const cycles = file.cycles.map((c) =>
    c.key === key
      ? { ...c, ...(body.state !== undefined ? { state: body.state } : {}), ...(body.responsable !== undefined ? { responsable: body.responsable } : {}), ...(body.conclusion !== undefined ? { conclusion: body.conclusion } : {}), ...(body.state && body.state !== 'a_faire' ? { visaById: actor.actorId, visaAt: new Date().toISOString() } : {}), ...(body.state === 'a_faire' ? { visaById: null, visaAt: null } : {}) }
      : c,
  );
  await move(prisma, file, { ...actor, action: 'cycle', data: { cycles }, comment: key, businessId: business.id });
}

export async function orgStep(prisma, ctx, year, step, body = {}) {
  const business = ctx.business;
  const actor = { actorId: ctx.member.userId, actorKind: 'org' };
  if (step === 'cycle') {
    if (!ctx.permissions.includes('ledger.write')) throw new HttpError(403, 'Your role does not allow this', { reason: 'roleForbidden' });
    await setCycle(prisma, actor, business, year, body.key, body);
    return closingOf(prisma, ctx, year);
  }
  const file = await fileOf(prisma, business, year, { create: step === 'soumettre' || step === 'preparer' });
  if (!file) throw new HttpError(404, 'No closing file for this year', { reason: 'closingNotFound' });
  if (file.status === 'archive') throw new HttpError(409, 'The file is archived', { reason: 'archived' });
  // Version 0 is the file not created yet, as the screen read it.
  if (body.version !== undefined && !(body.version === 0 && file.events.length === 0) && body.version !== file.version) throw new HttpError(409, 'Changed since you read it', { reason: 'versionConflict' });
  const control = await precontrol(prisma, business, year);
  if (await voidIfChanged(prisma, file, control, actor, business.id)) throw new HttpError(409, 'The books changed after the visa: the file is back in review', { reason: 'visasVoided' });
  const firm = await firmInForce(prisma, business.id);
  const write = () => {
    if (!ctx.permissions.includes('ledger.write')) throw new HttpError(403, 'Your role does not allow this', { reason: 'roleForbidden' });
  };
  switch (step) {
    case 'preparer': // the amount due and the declaration, while preparing
      write();
      if (!['saisie', 'revue'].includes(file.status)) throw new HttpError(409, 'Frozen at this stage', { reason: 'invalidTransition' });
      await move(prisma, file, { ...actor, action: 'preparer', data: { dueAmount: body.dueAmount ?? null, declaration: DECLARATION_OF_REGIME[regimeOf(business)] ?? null }, businessId: business.id });
      break;
    case 'soumettre': // saisie → revue, nothing blocking left
      write();
      if (file.status !== 'saisie') throw new HttpError(409, 'Already submitted', { reason: 'invalidTransition' });
      checkNoBlocking(control);
      await move(prisma, file, { ...actor, action: 'soumettre', to: 'revue', data: { controls: control, controlledAt: new Date() }, fingerprint: control.fingerprint, businessId: business.id });
      break;
    case 'approuver': {
      // The holder's approval: after visa 2 with a firm, after the review without one. Never a fake visa.
      if (ctx.role !== 'owner') throw new HttpError(403, 'Reserved to the holder', { reason: 'roleForbidden' });
      const from = firm ? 'visa2' : 'revue';
      if (file.status !== from) throw new HttpError(409, firm ? 'The two visas come first' : 'The review comes first', { reason: firm ? 'visasRequired' : 'invalidTransition' });
      checkNoBlocking(control);
      checkCyclesDone(file);
      await move(prisma, file, { ...actor, action: 'approuver', to: 'autorise', data: { approvedById: ctx.member.userId, approvedAt: new Date(), approvedFingerprint: control.fingerprint }, comment: body.comment ?? null, fingerprint: control.fingerprint, businessId: business.id });
      break;
    }
    case 'deposer':
      write();
      await fileStep(prisma, file, actor, business, body);
      break;
    case 'rejeter':
      write();
      if (file.status !== 'depose') throw new HttpError(409, 'Only a filed return is rejected', { reason: 'invalidTransition' });
      if (!body.reason) throw new HttpError(422, 'A reason is needed', { reason: 'reasonRequired' });
      await move(prisma, file, { ...actor, action: 'rejeter', to: 'rejete', data: { rejectReason: body.reason }, comment: body.reason, businessId: business.id });
      break;
    case 'reprendre': // after a refusal: new version, new visas
      write();
      if (file.status !== 'rejete') throw new HttpError(409, 'Nothing to take back', { reason: 'invalidTransition' });
      await move(prisma, file, { ...actor, action: 'reprendre', to: 'revue', data: { ...cleared, filedAt: null, filingRef: null, filingProof: null }, businessId: business.id });
      break;
    case 'retour': // an anomaly found after a visa: back to review, visas voided
      write();
      if (!['visa1', 'visa2', 'autorise'].includes(file.status)) throw new HttpError(409, 'Nothing to send back', { reason: 'invalidTransition' });
      if (!body.reason) throw new HttpError(422, 'A reason is needed', { reason: 'reasonRequired' });
      await move(prisma, file, { ...actor, action: 'retour', to: 'revue', data: cleared, comment: body.reason, businessId: business.id });
      break;
    case 'payer': {
      write();
      if (!['depose', 'archive'].includes(file.status)) throw new HttpError(409, 'Paid after filing', { reason: 'invalidTransition' });
      const payments = [...(file.payments ?? []), { le: day(body.paidAt ?? new Date()), montant: body.amount, reference: body.reference ?? null }];
      await move(prisma, file, { ...actor, action: 'payer', data: { payments, paidAmount: (file.paidAmount ?? 0) + body.amount }, proof: body.reference ?? null, businessId: business.id });
      break;
    }
    case 'archiver':
      if (ctx.role !== 'owner') throw new HttpError(403, 'Reserved to the holder', { reason: 'roleForbidden' });
      if (file.status !== 'depose') throw new HttpError(409, 'Archived once filed', { reason: 'invalidTransition' });
      await move(prisma, file, { ...actor, action: 'archiver', to: 'archive', data: { archivedAt: new Date() }, businessId: business.id });
      break;
    default:
      throw new HttpError(404, 'Unknown step');
  }
  return closingOf(prisma, ctx, year);
}

async function fileStep(prisma, file, actor, business, body) {
  if (file.status !== 'autorise') throw new HttpError(409, 'The holder authorises the filing first', { reason: 'approvalRequired' });
  // « Ne pas marquer déposé sur simple tentative »: a reference and a proof.
  if (!body.reference || !body.proof) throw new HttpError(422, 'The filing reference and acknowledgement are needed', { reason: 'filingProofRequired' });
  await move(prisma, file, { ...actor, action: 'deposer', to: 'depose', data: { filedAt: body.filedAt ? new Date(body.filedAt) : new Date(), filingRef: body.reference, filingProof: body.proof, rejectReason: null }, proof: body.proof, businessId: business.id });
}

// ---- the firm's side --------------------------------------------------------------------------

async function firmSide(prisma, user, spaceId, mandateId) {
  const member = await firmMember(prisma, user, spaceId);
  if (!member) throw new HttpError(404, 'Not found');
  const mandate = await mandateFor(prisma, member, mandateId, 'finance');
  return { member, mandate };
}

export async function firmClosingOf(prisma, user, spaceId, mandateId, year) {
  const { member, mandate } = await firmSide(prisma, user, spaceId, mandateId);
  const [file, control] = await Promise.all([fileOf(prisma, mandate.business, year), precontrol(prisma, mandate.business, year)]);
  if (file && (await voidIfChanged(prisma, file, control, { actorId: user.id, actorKind: 'firm' }, mandate.businessId))) return firmClosingOf(prisma, user, spaceId, mandateId, year);
  const expert = member.role === 'expert' && member.quality === 'expert_comptable' && Boolean(member.qualityVerifiedAt);
  return view(file, {
    business: mandate.business,
    year,
    control,
    firm: mandate,
    actor: {
      cote: 'firm',
      role: member.role,
      peutVisa1: VISA_ROLES.includes(member.role) && file?.status === 'revue' && preparerOf(file) !== user.id,
      peutVisa2: expert && file?.status === 'visa1' && file.visa1ById !== user.id && preparerOf(file) !== user.id,
      expertVerifie: expert,
      peutDeposer: member.role !== 'auditor' && mandate.filing && file?.status === 'autorise',
      lectureSeule: member.role === 'auditor',
    },
  });
}

export async function firmStep(prisma, user, spaceId, mandateId, year, step, body = {}) {
  const { member, mandate } = await firmSide(prisma, user, spaceId, mandateId);
  if (member.role === 'auditor') throw new HttpError(403, 'The auditor reads only', { reason: 'roleForbidden', role: 'auditor' });
  const business = mandate.business;
  const actor = { actorId: user.id, actorKind: 'firm' };
  const track = (action) => prisma.finFirmEvent.create({ data: { spaceId, businessId: business.id, actorId: user.id, action: `closing.${action}`, objectId: mandate.id, details: { year } } });
  if (step === 'cycle') {
    await setCycle(prisma, actor, business, year, body.key, body);
    await track('cycle');
    return firmClosingOf(prisma, user, spaceId, mandateId, year);
  }
  const file = await fileOf(prisma, business, year, { create: step === 'soumettre' });
  if (!file) throw new HttpError(404, 'No closing file for this year', { reason: 'closingNotFound' });
  if (file.status === 'archive') throw new HttpError(409, 'The file is archived', { reason: 'archived' });
  if (body.version !== undefined && !(body.version === 0 && file.events.length === 0) && body.version !== file.version) throw new HttpError(409, 'Changed since you read it', { reason: 'versionConflict' });
  const control = await precontrol(prisma, business, year);
  if (await voidIfChanged(prisma, file, control, actor, business.id)) throw new HttpError(409, 'The books changed after the visa: the file is back in review', { reason: 'visasVoided' });
  const preparer = preparerOf(file);
  switch (step) {
    case 'soumettre':
      if (file.status !== 'saisie') throw new HttpError(409, 'Already submitted', { reason: 'invalidTransition' });
      checkNoBlocking(control);
      await move(prisma, file, { ...actor, action: 'soumettre', to: 'revue', data: { controls: control, controlledAt: new Date() }, fingerprint: control.fingerprint, businessId: business.id });
      break;
    case 'visa1':
      if (!VISA_ROLES.includes(member.role)) throw new HttpError(403, 'Reserved to a reviewer of the firm', { reason: 'roleForbidden', role: member.role });
      if (file.status !== 'revue') throw new HttpError(409, 'The file is not in review', { reason: 'invalidTransition' });
      if (preparer === user.id) throw new HttpError(409, 'The preparer does not sign the first visa', { reason: 'secondPersonRequired' });
      checkNoBlocking(control);
      checkCyclesDone(file);
      await move(prisma, file, { ...actor, action: 'visa1', to: 'visa1', data: { visa1ById: user.id, visa1At: new Date(), visa1Fingerprint: control.fingerprint, visa1Comment: body.comment ?? null }, comment: body.comment ?? null, fingerprint: control.fingerprint, businessId: business.id });
      break;
    case 'visa2':
      // « Pas d'auto-visa ; titre vérifié »: an expert verified by the platform, neither visa 1 nor the preparer.
      if (member.role !== 'expert' || member.quality !== 'expert_comptable' || !member.qualityVerifiedAt) throw new HttpError(403, 'Reserved to a verified chartered accountant', { reason: 'expertRequired' });
      if (file.status !== 'visa1') throw new HttpError(409, 'Visa 1 comes first', { reason: 'invalidTransition' });
      if (file.visa1ById === user.id || preparer === user.id) throw new HttpError(409, 'Visa 2 is signed by another person', { reason: 'secondPersonRequired' });
      if (file.visa1Fingerprint !== control.fingerprint) throw new HttpError(409, 'The books changed after visa 1', { reason: 'visasVoided' });
      await move(prisma, file, { ...actor, action: 'visa2', to: 'visa2', data: { visa2ById: user.id, visa2At: new Date(), visa2Fingerprint: control.fingerprint, visa2Comment: body.comment ?? null }, comment: body.comment ?? null, fingerprint: control.fingerprint, businessId: business.id });
      emitFirmEvent(prisma, 'declaration.visa_2', { businessId: business.id, data: { year: file.year ?? null, fingerprint: control.fingerprint } });
      break;
    case 'retour':
      if (!['visa1', 'visa2', 'autorise'].includes(file.status)) throw new HttpError(409, 'Nothing to send back', { reason: 'invalidTransition' });
      if (!body.reason) throw new HttpError(422, 'A reason is needed', { reason: 'reasonRequired' });
      await move(prisma, file, { ...actor, action: 'retour', to: 'revue', data: cleared, comment: body.reason, businessId: business.id });
      break;
    case 'deposer':
      if (!mandate.filing) throw new HttpError(403, 'The mandate does not cover the filing', { reason: 'scopeMissing', scope: 'filing' });
      await fileStep(prisma, file, actor, business, body);
      break;
    default:
      throw new HttpError(404, 'Unknown step');
  }
  await track(step);
  return firmClosingOf(prisma, user, spaceId, mandateId, year);
}

/** For the firm's home: the files waiting for a visa, by mandate. */
export async function pendingVisas(prisma, mandates) {
  const files = await prisma.finClosingFile.findMany({ where: { businessId: { in: mandates.map((m) => m.businessId) }, status: { in: ['revue', 'visa1', 'autorise'] } }, select: { businessId: true, year: true, status: true } });
  return files;
}
