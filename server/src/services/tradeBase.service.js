import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { confirmedValues } from './regulatoryParams.service.js';
import { REGULATORY_PARAMS } from '../constants/regulatoryParams.js';
import { IMPORT_CIRCUITS, SERVICE_CIRCUITS, VERIFY_ROLES } from '../constants/tradePro.js';
import { domiciliationTax, netAssetsGap, outstandingAfter, overCeiling, ownFundsUsage, residualCapacity, taxGap, toDa } from '../utils/tradeCalc.js';
import { openIncident } from './tradeClose.service.js';
import { alertTier, applyMove, checkProof, qualifiedOperation, progressOf } from './tradeFile.service.js';

/**
 * plan.txt lot L1 (2026-12-24): the common base of the international-trade file (cahier « Paiements, Garanties et Commerce
 * International »), the part the company completes before its bank domiciliates the contract.
 *   - SOC-F001 the signatories, the document of their powers and its end; an expired or revoked one signs nothing;
 *   - SOC-F003 the bank details of a counterparty, never updated (a change is a new row, the former one is replaced and the
 *     check starts over), checked by ANOTHER person through an independent channel, with the proof;
 *   - SOC-F005 the contract in versions: a validated version is frozen, an amendment is the next version and supersedes it;
 *   - SOC-F007 the screenings on a dated list; a country listed by the FATF or the EU gives a review, never a conclusion;
 *     a hit or a review is decided by another person, with its reason;
 *   - TDB the domiciliation tax of an import: its base in DA at a dated fiscal rate and the rule applied — a SIMULATION
 *     while the administrator has not confirmed it (plan D3) —, the C25 declaration, the receipt, the gap; after an
 *     amendment only the difference is shown, never a refund;
 *   - RIS a dated check of the financial standing: « review » or « within », never an approval;
 *   - the domiciliation is asked for only once all this is in place (prerequisitesOf).
 * Amounts are in minor units, like the rest of the application.
 */
const userOf = (ctx) => ctx.member?.userId ?? null;
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const dayOf = (text) => (text ? new Date(`${text}T00:00:00.000Z`) : null);
const today = () => dayOf(new Date().toISOString().slice(0, 10));
const manages = (ctx) => VERIFY_ROLES.includes(ctx.role ?? ctx.member?.role);
const isImport = (operation) => IMPORT_CIRCUITS.includes(operation.circuit);
export const TAX_RULES = { resale: ['TRD-REG-04', 'TRD-REG-04M'], ckd: ['TRD-REG-05', 'TRD-REG-05M'], services: ['TRD-REG-06', null], royalty: ['TRD-REG-07', null], exempt: [null, null] };
const SETTLED_TAX = ['paid', 'controlled', 'visaed', 'exempt'];

const signatoryValid = (s, at = today()) => Boolean(s) && !s.revokedAt && (!s.validTo || s.validTo >= at);

// ---- the common base, checked before the domiciliation ---------------------------------------------------------------

/** What the file still lacks before its domiciliation is asked for (codes shown on screen). */
export async function prerequisitesOf(tx, operation, states) {
  const missing = [];
  const signatory = operation.signatoryId ? await tx.finTradeSignatory.findUnique({ where: { id: operation.signatoryId } }) : null;
  if (!signatoryValid(signatory)) missing.push('signatory');
  if (!(await tx.finTradeContract.count({ where: { operationId: operation.id, status: 'validated' } }))) missing.push('contract');
  if (isImport(operation)) {
    if (!operation.counterpartyId) missing.push('counterparty');
    else if (!(await tx.finContactBankAccount.count({ where: { contactId: operation.counterpartyId, status: 'verified' } }))) missing.push('bankDetails');
  }
  const screenings = await tx.finTradeScreening.findMany({ where: { operationId: operation.id }, select: { result: true, decision: true } });
  if (!screenings.some((s) => s.result === 'clear' || s.decision === 'cleared')) missing.push('screening');
  if (screenings.some((s) => s.result !== 'clear' && s.decision !== 'cleared')) missing.push('screeningOpen');
  if (isImport(operation) && !SETTLED_TAX.includes(states.tax)) missing.push('tax');
  if (isImport(operation) && !SERVICE_CIRCUITS.includes(operation.circuit) && operation.resale && !(await tx.finTradeCapacityCheck.count({ where: { operationId: operation.id } }))) missing.push('capacity');
  return missing;
}

const contractView = (c) => ({
  id: c.id, version: c.version, statut: c.status, reference: c.reference, montant: c.amount, devise: c.currency, incoterm: c.incoterm, versionIncoterm: c.incotermVersion,
  lieu: c.namedPlace, conditions: c.paymentTerms, tolerance: c.tolerancePct, lignes: c.lines ?? [], document: c.docId, note: c.note, creePar: c.createdById, validePar: c.validatedById, valideLe: c.validatedAt,
});
const accountView = (a) => ({ id: a.id, compte: a.accountNumber, swift: a.swift, banque: a.bankName, pays: a.country, devise: a.currency, statut: a.status, methode: a.method, preuve: a.proofDocId, creePar: a.createdById, verifiePar: a.verifiedById, verifieLe: a.verifiedAt, remplaceLe: a.replacedAt, creeLe: a.createdAt });
const screeningView = (s) => ({ id: s.id, partie: s.party, objet: s.subject, liste: s.listVersion, resultat: s.result, fondement: s.basis, decision: s.decision, motif: s.reason, creePar: s.createdById, decidePar: s.deciderId, decideLe: s.decidedAt, creeLe: s.createdAt, ouvert: s.result !== 'clear' && !s.decision });
const taxView = (t) =>
  t && {
    categorie: t.category, versionContrat: t.contractVersion, deviseBase: t.baseCurrency, montantBase: t.baseAmount, coursFiscal: t.fiscalRate, dateCours: iso(t.fiscalRateDate), sourceCours: t.fiscalRateSource,
    baseDa: t.baseDa, regle: t.ruleKey, taux: t.ratePct, minimumDa: t.floorDa, simulation: t.simulation, taxeDa: t.computedDa, motifExemption: t.exemptionReason,
    c25: t.c25Ref, declareLe: t.declaredAt, payeDa: t.paidDa, quittance: t.receiptRef, preuveQuittance: t.receiptDocId, payeLe: t.paidAt, ecartDa: t.paidDa == null ? null : taxGap(t.computedDa, t.paidDa),
  };
const capacityView = (c) => ({ id: c.id, le: iso(c.checkedAt), actifNet: c.netAssets, capital: c.capital, fondsPropres: c.ownFunds, encours: c.outstanding, demandeDa: c.requestDa, nouvelle: c.newCompany, resultat: c.result, constats: c.findings, decisionBanque: c.bankDecisionRef, preuve: c.proofDocId });

/** The part of the file this lot adds (services/tradeFile.service.js getFile). */
export async function baseView(prisma, ctx, operation) {
  if (!operation.circuit) return {};
  const [signatory, contracts, accounts, screenings, tax, checks, states] = await Promise.all([
    operation.signatoryId ? prisma.finTradeSignatory.findUnique({ where: { id: operation.signatoryId } }) : null,
    prisma.finTradeContract.findMany({ where: { operationId: operation.id }, orderBy: { version: 'desc' } }),
    operation.counterpartyId ? prisma.finContactBankAccount.findMany({ where: { contactId: operation.counterpartyId }, orderBy: { createdAt: 'desc' } }) : [],
    prisma.finTradeScreening.findMany({ where: { operationId: operation.id }, orderBy: { createdAt: 'desc' } }),
    prisma.finTradeTax.findUnique({ where: { operationId: operation.id } }),
    prisma.finTradeCapacityCheck.findMany({ where: { operationId: operation.id }, orderBy: { createdAt: 'desc' } }),
    prisma.finTradeAxisState.findMany({ where: { operationId: operation.id } }),
  ]);
  const counterparty = operation.counterpartyId ? await prisma.finBusinessContact.findUnique({ where: { id: operation.counterpartyId }, select: { id: true, name: true, country: true } }) : null;
  return {
    signataire: signatory ? { id: signatory.id, nom: signatory.name, fonction: signatory.position, finLe: iso(signatory.validTo), valide: signatoryValid(signatory) } : null,
    domiciliation: { numero: operation.domiciliationRef, le: operation.domiciliatedAt },
    contrats: contracts.map(contractView),
    contrepartie: counterparty ? { id: counterparty.id, nom: counterparty.name, pays: counterparty.country, comptes: accounts.map(accountView) } : null,
    filtrages: screenings.map(screeningView),
    taxe: isImport(operation) ? taxView(tax) ?? null : undefined,
    capacites: checks.map(capacityView),
    prerequis: await prerequisitesOf(prisma, operation, Object.fromEntries(states.map((s) => [s.axis, s.state]))),
  };
}

// ---- SOC-F001 the signatories ----------------------------------------------------------------------------------------

const signatoryView = (s) => ({ id: s.id, nom: s.name, fonction: s.position, pouvoirs: s.powerDocId, finLe: iso(s.validTo), revoqueLe: s.revokedAt, valide: signatoryValid(s) });

export async function listSignatories(prisma, ctx) {
  const rows = await prisma.finTradeSignatory.findMany({ where: { businessId: ctx.business.id }, orderBy: { createdAt: 'asc' } });
  return { signataires: rows.map(signatoryView) };
}

export async function addSignatory(prisma, ctx, body) {
  if (!manages(ctx)) throw new HttpError(403, 'Only the owner or the finance manager records a signatory', { reason: 'notFileManager' });
  await checkProof(prisma, ctx, body.powerDocId);
  return prisma.$transaction(async (tx) => {
    const row = await tx.finTradeSignatory.create({ data: { businessId: ctx.business.id, name: body.name, position: body.position ?? null, powerDocId: body.powerDocId ?? null, validTo: dayOf(body.validTo), createdById: userOf(ctx) } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'tradeSignatory.added', objectType: 'signatory', objectId: row.id, details: { validTo: body.validTo ?? null } });
    return signatoryView(row);
  });
}

export async function revokeSignatory(prisma, ctx, id) {
  if (!manages(ctx)) throw new HttpError(403, 'Only the owner or the finance manager records a signatory', { reason: 'notFileManager' });
  const row = await prisma.finTradeSignatory.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!row) throw new HttpError(404, 'Unknown signatory', { reason: 'signatoryNotFound' });
  if (row.revokedAt) throw new HttpError(409, 'Already revoked', { reason: 'signatoryRevoked' });
  return prisma.$transaction(async (tx) => {
    const saved = await tx.finTradeSignatory.update({ where: { id }, data: { revokedAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'tradeSignatory.revoked', objectType: 'signatory', objectId: id });
    return signatoryView(saved);
  });
}

export async function setSignatory(prisma, ctx, operationId, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  const signatory = await prisma.finTradeSignatory.findFirst({ where: { id: body.signatoryId, businessId: ctx.business.id } });
  if (!signatory) throw new HttpError(404, 'Unknown signatory', { reason: 'signatoryNotFound' });
  if (!signatoryValid(signatory)) throw new HttpError(409, 'This signatory’s powers have ended', { reason: 'signatoryExpired' });
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessOperation.update({ where: { id: operation.id }, data: { signatoryId: signatory.id } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'tradeFile.signatory', objectType: 'operation', objectId: operation.id, details: { signatoryId: signatory.id } });
  });
  return signatoryView(signatory);
}

// ---- SOC-F003 the bank details of a counterparty ---------------------------------------------------------------------

async function contactOf(prisma, ctx, id) {
  const contact = await prisma.finBusinessContact.findFirst({ where: { id, businessId: ctx.business.id, deletedAt: null } });
  if (!contact) throw new HttpError(404, 'Contact not found', { reason: 'contactNotFound' });
  return contact;
}

export async function listBankAccounts(prisma, ctx, contactId) {
  await contactOf(prisma, ctx, contactId);
  const rows = await prisma.finContactBankAccount.findMany({ where: { contactId }, orderBy: { createdAt: 'desc' } });
  return { comptes: rows.map(accountView) };
}

export async function addBankAccount(prisma, ctx, contactId, body) {
  await contactOf(prisma, ctx, contactId);
  return prisma.$transaction(async (tx) => {
    // A change of bank details replaces the former ones: their check no longer holds (T-003).
    const former = await tx.finContactBankAccount.updateMany({ where: { contactId, status: { in: ['pending', 'verified'] } }, data: { status: 'replaced', replacedAt: new Date() } });
    const row = await tx.finContactBankAccount.create({
      data: { businessId: ctx.business.id, contactId, accountNumber: body.accountNumber.replace(/\s+/g, '').toUpperCase(), swift: body.swift?.toUpperCase() ?? null, bankName: body.bankName, country: body.country ?? null, currency: body.currency ?? null, createdById: userOf(ctx) },
    });
    // Lot L3, INC-F004: changed details open an incident on each file of this counterparty; its orders wait for the confirmation.
    if (former.count > 0) {
      const files = await tx.finBusinessOperation.findMany({ where: { businessId: ctx.business.id, counterpartyId: contactId, circuit: { not: null } }, select: { id: true } });
      for (const f of files) await openIncident(tx, f.id, 'bank_details_changed', `account:${row.id}`, { actorId: userOf(ctx), businessId: ctx.business.id });
    }
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: former.count > 0 ? 'bankDetails.changed' : 'bankDetails.added', objectType: 'contact', objectId: contactId, details: { replaced: former.count } });
    return accountView(row);
  });
}

export async function verifyBankAccount(prisma, ctx, contactId, id, body) {
  await contactOf(prisma, ctx, contactId);
  const row = await prisma.finContactBankAccount.findFirst({ where: { id, contactId } });
  if (!row) throw new HttpError(404, 'Unknown bank details', { reason: 'bankAccountNotFound' });
  if (row.status !== 'pending') throw new HttpError(409, 'Only new bank details are checked', { reason: 'bankAccountNotPending' });
  if (row.createdById === userOf(ctx)) throw new HttpError(409, 'The person who entered bank details does not check them', { reason: 'fourEyes' });
  if (!manages(ctx)) throw new HttpError(403, 'Only the owner or the finance manager checks bank details', { reason: 'notAllowedToVerify' });
  if (!body.proofDocId) throw new HttpError(422, 'A check comes with its proof', { reason: 'proofRequired' });
  await checkProof(prisma, ctx, body.proofDocId);
  return prisma.$transaction(async (tx) => {
    const saved = await tx.finContactBankAccount.update({ where: { id }, data: { status: 'verified', method: body.method, proofDocId: body.proofDocId, verifiedById: userOf(ctx), verifiedAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'bankDetails.verified', objectType: 'contact', objectId: contactId, details: { method: body.method } });
    return accountView(saved);
  });
}

// ---- SOC-F005 the contract in versions -------------------------------------------------------------------------------

function checkLines(body) {
  if (!body.lines?.length) return;
  const total = body.lines.reduce((acc, l) => acc + Math.round(l.quantity * l.unitPrice), 0);
  if (Math.abs(total - body.amount) > body.lines.length) throw new HttpError(422, 'The lines do not add up to the amount', { reason: 'linesMismatch', total });
}

export async function addContract(prisma, ctx, operationId, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  if (await prisma.finTradeContract.count({ where: { operationId, status: 'draft' } })) throw new HttpError(409, 'A draft version is already open', { reason: 'draftExists' });
  checkLines(body);
  await checkProof(prisma, ctx, body.docId);
  const last = await prisma.finTradeContract.findFirst({ where: { operationId }, orderBy: { version: 'desc' } });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finTradeContract.create({
      data: {
        operationId, version: (last?.version ?? 0) + 1, reference: body.reference, amount: body.amount, currency: body.currency, incoterm: body.incoterm ?? null, incotermVersion: body.incotermVersion ?? null,
        namedPlace: body.namedPlace ?? null, paymentTerms: body.paymentTerms ?? null, tolerancePct: body.tolerancePct ?? null, lines: body.lines ?? [], docId: body.docId ?? null, note: body.note ?? null, createdById: userOf(ctx),
      },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: last ? 'tradeContract.amended' : 'tradeContract.created', objectType: 'operation', objectId: operation.id, details: { version: row.version } });
    return contractView(row);
  });
}

export async function updateContract(prisma, ctx, operationId, id, body) {
  await qualifiedOperation(prisma, ctx, operationId);
  const row = await prisma.finTradeContract.findFirst({ where: { id, operationId } });
  if (!row) throw new HttpError(404, 'Unknown contract version', { reason: 'contractNotFound' });
  if (row.status !== 'draft') throw new HttpError(409, 'A validated version is frozen: amend it with a new version', { reason: 'contractFrozen' });
  const next = { ...row, ...body };
  checkLines({ amount: next.amount, lines: body.lines ?? row.lines });
  await checkProof(prisma, ctx, body.docId);
  const saved = await prisma.finTradeContract.update({ where: { id }, data: body });
  return contractView(saved);
}

/** The amount of the tax again on the validated contract, at the fiscal rate already used (TDB-F006: only the difference). */
async function retax(tx, ctx, operation, contract) {
  const tax = await tx.finTradeTax.findUnique({ where: { operationId: operation.id } });
  if (!tax || tax.category === 'exempt') return;
  const baseDa = Math.round(toDa(contract.amount, tax.fiscalRate));
  const computedDa = Math.round(domiciliationTax(baseDa, tax.ratePct, { floorDa: tax.floorDa ?? 0 }));
  await tx.finTradeTax.update({ where: { id: tax.id }, data: { contractVersion: contract.version, baseAmount: contract.amount, baseCurrency: contract.currency, baseDa, computedDa } });
  const state = (await tx.finTradeAxisState.findUnique({ where: { operationId_axis: { operationId: operation.id, axis: 'tax' } } }))?.state;
  if (tax.paidDa != null && computedDa !== tax.paidDa && ['paid', 'controlled', 'visaed'].includes(state)) {
    await applyMove(tx, ctx, operation, { axis: 'tax', to: 'gap', reason: `amendment v${contract.version}` });
  }
}

export async function validateContract(prisma, ctx, operationId, id) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  if (!manages(ctx)) throw new HttpError(403, 'Only the owner or the finance manager validates a contract', { reason: 'notFileManager' });
  const row = await prisma.finTradeContract.findFirst({ where: { id, operationId } });
  if (!row) throw new HttpError(404, 'Unknown contract version', { reason: 'contractNotFound' });
  if (row.status !== 'draft') throw new HttpError(409, 'A validated version is frozen: amend it with a new version', { reason: 'contractFrozen' });
  return prisma.$transaction(async (tx) => {
    await tx.finTradeContract.updateMany({ where: { operationId, status: 'validated' }, data: { status: 'superseded' } });
    const saved = await tx.finTradeContract.update({ where: { id }, data: { status: 'validated', validatedById: userOf(ctx), validatedAt: new Date() } });
    // The operation follows its validated contract (Incoterm, its version and its place).
    await tx.finBusinessOperation.update({ where: { id: operationId }, data: { incoterm: saved.incoterm ?? operation.incoterm, incotermVersion: saved.incotermVersion ?? operation.incotermVersion, namedPlace: saved.namedPlace ?? operation.namedPlace } });
    await retax(tx, ctx, operation, saved);
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'tradeContract.validated', objectType: 'operation', objectId: operationId, details: { version: saved.version } });
    return contractView(saved);
  });
}

// ---- SOC-F007 the screenings -----------------------------------------------------------------------------------------

export async function addScreening(prisma, ctx, operationId, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  return prisma.$transaction(async (tx) => {
    const row = await tx.finTradeScreening.create({ data: { operationId: operation.id, party: body.party, subject: body.subject, listVersion: body.listVersion, result: body.result, basis: body.basis ?? null, createdById: userOf(ctx) } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'tradeScreening.added', objectType: 'operation', objectId: operation.id, details: { party: body.party, result: body.result } });
    return screeningView(row);
  });
}

/** The countries of the operation (provenance, origin) against the FATF and EU lists as recorded: a listed one is to review. */
export async function screenCountries(prisma, ctx, operationId) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  const codes = [...new Set([operation.country, operation.originCountry].filter(Boolean))];
  const rows = await prisma.tradeCountry.findMany({ where: { iso: { in: codes } } });
  const made = [];
  await prisma.$transaction(async (tx) => {
    for (const iso2 of codes) {
      const c = rows.find((r) => r.iso === iso2);
      const flags = c ? [c.fatf !== 'none' ? `fatf:${c.fatf}` : null, c.euListed ? `eu:${c.euSection ?? 'listed'}` : null].filter(Boolean) : ['unknown'];
      const dated = c?.verifiedAt ?? c?.updatedAt ?? null;
      const row = await tx.finTradeScreening.create({
        data: { operationId, party: 'country', subject: iso2, listVersion: `FATF/EU ${iso(dated) ?? 'n.a.'}`, result: flags.length ? 'review' : 'clear', basis: flags.join(' ') || null, createdById: userOf(ctx) },
      });
      made.push(screeningView(row));
    }
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'tradeScreening.countries', objectType: 'operation', objectId: operationId, details: { countries: codes } });
  });
  return made;
}

export async function decideScreening(prisma, ctx, operationId, id, body) {
  await qualifiedOperation(prisma, ctx, operationId);
  const row = await prisma.finTradeScreening.findFirst({ where: { id, operationId } });
  if (!row) throw new HttpError(404, 'Unknown screening', { reason: 'screeningNotFound' });
  if (row.result === 'clear' || row.decision) throw new HttpError(409, 'Nothing to decide on this screening', { reason: 'screeningNotOpen' });
  if (row.createdById === userOf(ctx)) throw new HttpError(409, 'The person who recorded a screening does not decide it', { reason: 'fourEyes' });
  if (!manages(ctx)) {
    const own = await prisma.finTradeMember.count({ where: { operationId, userId: userOf(ctx), function: 'compliance' } });
    if (!own) throw new HttpError(403, 'Only the compliance function decides a screening', { reason: 'notAllowedToVerify' });
  }
  return prisma.$transaction(async (tx) => {
    const saved = await tx.finTradeScreening.update({ where: { id }, data: { decision: body.decision, reason: body.reason, deciderId: userOf(ctx), decidedAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'tradeScreening.decided', objectType: 'operation', objectId: operationId, details: { decision: body.decision } });
    return screeningView(saved);
  });
}

// ---- TDB the domiciliation tax ---------------------------------------------------------------------------------------

/** The rule in force for a key, or the value the cahier proposes, as a SIMULATION (plan D3). */
async function ruleValue(keys) {
  const wanted = keys.filter(Boolean);
  const confirmed = wanted.length ? await confirmedValues(wanted) : {};
  const out = { simulation: false };
  for (const key of wanted) {
    let value = confirmed[key];
    if (value == null) {
      value = REGULATORY_PARAMS.find((p) => p.key === key)?.candidate ?? null;
      out.simulation = true;
    }
    out[key] = value == null ? null : Number(String(value).replace(',', '.'));
  }
  return out;
}

async function taxContext(prisma, ctx, operationId) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  if (!isImport(operation)) throw new HttpError(409, 'No domiciliation tax on an export', { reason: 'taxNotApplicable' });
  return operation;
}

export async function computeTax(prisma, ctx, operationId, body) {
  const operation = await taxContext(prisma, ctx, operationId);
  const contract = await prisma.finTradeContract.findFirst({ where: { operationId, status: 'validated' } });
  if (!contract) throw new HttpError(409, 'The tax is computed on the validated contract', { reason: 'contractRequired' });
  const existing = await prisma.finTradeTax.findUnique({ where: { operationId } });
  if (existing?.paidDa != null) throw new HttpError(409, 'The tax is paid: a new amount comes from an amendment', { reason: 'taxPaid' });
  if (contract.currency === 'DZD' && body.fiscalRate !== 1) throw new HttpError(422, 'A contract in dinars has a rate of 1', { reason: 'rateNotOne' });
  const [rateKey, floorKey] = TAX_RULES[body.category];
  let rate = 0;
  let floorDa = null;
  let simulation = false;
  if (body.category === 'exempt') {
    // REG-08: an exemption only on a decision and its proof.
    if (!body.exemptionReason) throw new HttpError(422, 'An exemption states its reason', { reason: 'reasonRequired' });
    if (!body.exemptionDocId || !body.exemptionRef) throw new HttpError(422, 'An exemption comes with its decision and its proof', { reason: 'proofRequired' });
    await checkProof(prisma, ctx, body.exemptionDocId);
  } else {
    const rule = await ruleValue([rateKey, floorKey]);
    rate = rule[rateKey];
    floorDa = floorKey && rule[floorKey] != null ? Math.round(rule[floorKey] * 100) : null;
    simulation = rule.simulation;
  }
  const baseDa = Math.round(toDa(contract.amount, body.fiscalRate));
  const computedDa = Math.round(domiciliationTax(baseDa, rate, { floorDa: floorDa ?? 0, exempt: body.category === 'exempt' }));
  const data = {
    category: body.category, contractVersion: contract.version, baseCurrency: contract.currency, baseAmount: contract.amount, fiscalRate: body.fiscalRate, fiscalRateDate: dayOf(body.fiscalRateDate), fiscalRateSource: body.fiscalRateSource,
    baseDa, ruleKey: rateKey, ratePct: rate, floorDa, simulation, computedDa, exemptionReason: body.exemptionReason ?? null, exemptionDocId: body.exemptionDocId ?? null,
  };
  return prisma.$transaction(async (tx) => {
    const saved = existing ? await tx.finTradeTax.update({ where: { id: existing.id }, data }) : await tx.finTradeTax.create({ data: { operationId, ...data, createdById: userOf(ctx) } });
    if (body.category === 'exempt') await applyMove(tx, ctx, operation, { axis: 'tax', to: 'exempt', reason: body.exemptionReason, externalRef: body.exemptionRef, proofDocId: body.exemptionDocId });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'tradeTax.computed', objectType: 'operation', objectId: operationId, details: { category: body.category, computedDa, simulation } });
    return taxView(saved);
  });
}

export async function declareTax(prisma, ctx, operationId, body) {
  const operation = await taxContext(prisma, ctx, operationId);
  const tax = await prisma.finTradeTax.findUnique({ where: { operationId } });
  if (!tax || tax.category === 'exempt') throw new HttpError(409, 'Compute the tax first', { reason: 'taxNotComputed' });
  return prisma.$transaction(async (tx) => {
    await applyMove(tx, ctx, operation, { axis: 'tax', to: 'declared', reason: `C25 ${body.c25Ref}` });
    const saved = await tx.finTradeTax.update({ where: { id: tax.id }, data: { c25Ref: body.c25Ref, declaredAt: new Date() } });
    return taxView(saved);
  });
}

/** The receipt of the tax office (TDB-F003); a gap between what is due and what was paid is to handle (CAL-008, CAL-009). */
export async function payTax(prisma, ctx, operationId, body) {
  const operation = await taxContext(prisma, ctx, operationId);
  const tax = await prisma.finTradeTax.findUnique({ where: { operationId } });
  if (!tax || !tax.declaredAt) throw new HttpError(409, 'The tax is declared before it is paid', { reason: 'taxNotDeclared' });
  const state = (await prisma.finTradeAxisState.findUnique({ where: { operationId_axis: { operationId, axis: 'tax' } } }))?.state;
  return prisma.$transaction(async (tx) => {
    const paidDa = state === 'gap' ? (tax.paidDa ?? 0) + body.paidDa : body.paidDa;
    const saved = await tx.finTradeTax.update({ where: { id: tax.id }, data: { paidDa, receiptRef: body.receiptRef, receiptDocId: body.receiptDocId, paidAt: new Date() } });
    if (state === 'declared' || state === 'gap') await applyMove(tx, ctx, operation, { axis: 'tax', to: 'paid', externalRef: body.receiptRef, proofDocId: body.receiptDocId });
    else throw new HttpError(409, 'The tax is not awaiting a payment', { reason: 'transitionNotAllowed', from: state });
    if (taxGap(saved.computedDa, paidDa) !== 0) await applyMove(tx, ctx, operation, { axis: 'tax', to: 'gap', reason: 'receiptGap' });
    return taxView(saved);
  });
}

// ---- RIS the financial standing ---------------------------------------------------------------------------------------

export async function checkCapacity(prisma, ctx, operationId, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  await checkProof(prisma, ctx, body.proofDocId);
  // RIS-F004 (T-135): one line per external commitment — the same bank, amount and date twice is a duplicate.
  const lineKey = (o) => `${String(o.bank).trim().toLowerCase().replace(/\s+/g, ' ')}|${o.amountDa}|${o.at}`;
  if (new Set(body.outstanding.map(lineKey)).size !== body.outstanding.length) throw new HttpError(422, 'The same external commitment is listed twice', { reason: 'outstandingDuplicate' });
  const outstanding = body.outstanding.reduce((acc, o) => acc + o.amountDa, 0);
  const after = outstandingAfter(outstanding, body.requestDa);
  const findings = {
    actifNetMoinsCapital: netAssetsGap(body.netAssets, body.capital),
    capaciteResiduelle: residualCapacity(body.ownFunds, outstanding),
    encoursApres: after,
    depassement: overCeiling(body.ownFunds, outstanding, body.requestDa),
    utilisation: ownFundsUsage(after, body.ownFunds),
    datesDifferentes: body.outstanding.some((o) => o.at !== body.checkedAt),
  };
  const review = findings.actifNetMoinsCapital < 0 || findings.depassement > 0 || findings.utilisation === null || findings.datesDifferentes || body.newCompany;
  return prisma.$transaction(async (tx) => {
    const row = await tx.finTradeCapacityCheck.create({
      data: {
        operationId: operation.id, checkedAt: dayOf(body.checkedAt), netAssets: body.netAssets, capital: body.capital, ownFunds: body.ownFunds, outstanding: body.outstanding, requestDa: body.requestDa,
        newCompany: Boolean(body.newCompany), result: review ? 'review' : 'within', findings, bankDecisionRef: body.bankDecisionRef ?? null, proofDocId: body.proofDocId ?? null, createdById: userOf(ctx),
      },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'tradeCapacity.checked', objectType: 'operation', objectId: operation.id, details: { result: row.result } });
    return capacityView(row);
  });
}

// ---- SOC-F016 the board of the files ---------------------------------------------------------------------------------

/** The files of the organisation, and their committed amounts per currency and direction — never added across currencies. */
export async function tradeBoard(prisma, ctx, now = new Date()) {
  const operations = await prisma.finBusinessOperation.findMany({
    where: { businessId: ctx.business.id, circuit: { not: null } },
    include: { tradeAxisStates: true, tradeChecklist: { select: { status: true } }, tradeContracts: { where: { status: 'validated' } }, tradeClocks: { where: { closedAt: null }, orderBy: { dueAt: 'asc' } } },
    orderBy: { createdAt: 'desc' },
  });
  const totals = {};
  const files = operations.map((o) => {
    const contract = o.tradeContracts[0] ?? null;
    if (contract) {
      const key = `${o.kind}|${contract.currency}`;
      totals[key] = (totals[key] ?? 0) + contract.amount;
    }
    const states = Object.fromEntries(o.tradeAxisStates.map((a) => [a.axis, a.state]));
    const clock = o.tradeClocks[0];
    return {
      id: o.id, reference: o.reference, libelle: o.label, sens: o.kind, circuit: o.circuit, etats: states, domiciliation: o.domiciliationRef,
      contrat: contract ? { montant: contract.amount, devise: contract.currency, version: contract.version } : null,
      avancement: progressOf(o.tradeChecklist.map((t) => ({ statut: t.status }))),
      prochaineEcheance: clock ? { nature: clock.kind, echeance: iso(clock.dueAt), ...alertTier(clock.dueAt, now) } : null,
    };
  });
  return {
    dossiers: files,
    engagements: Object.entries(totals).map(([key, montant]) => ({ sens: key.split('|')[0], devise: key.split('|')[1], montant })),
    domicilies: files.filter((f) => f.etats.domiciliation === 'visaed').length,
    dispenses: files.filter((f) => f.etats.domiciliation === 'dispensed').length,
    enRetard: files.filter((f) => f.prochaineEcheance?.tier === 'late').length,
  };
}

