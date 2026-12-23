import { HttpError } from '../utils/httpError.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';
import { operationView } from './finTradeView.service.js';
import { microEligibility, microView, microViolations } from './finProjectMicro.service.js';
import { closingState, contractState, deliveryState, exportMargin, transportState } from '../utils/exportRules.js';

/**
 * test.txt V2-J, models GP11 (import) and GP12 (export) (2026-12-23).
 * The project follows the operations of the organisation (a file per order or lot) and holds the trade file:
 * the qualification (GP11-F001, GP12-F001), the bank file (F003), the clearance (GP11-F007) and the repatriation
 * (GP12-F006). The project never recomputes a cost: it reads the landed cost, the engaged and the paid of the operations,
 * and compares them with the budget approved as the reference (GP11-F006). An unknown stays unknown, never a zero, and a
 * rule nobody has validated is « à valider » — no due date is invented.
 */

export const TRADE_MODELS = { GP02: { kinds: ['micro_import'], side: 'import' }, GP11: { kinds: ['import', 'micro_import'], side: 'import' }, GP12: { kinds: ['export'], side: 'export' } };
export const TRADE_TYPES = ['resale', 'inputs', 'equipment', 'services'];

// R02 (2026-12-22): a model combined with the main one counts too — « GP09 + GP12 sur le même dossier » follows its
// export operations; the main model first when it is a trade model itself.
export const tradeModelOf = (project) => [project.dossier?.model, ...(project.dossier?.models ?? [])].find((m) => TRADE_MODELS[m]) ?? null;

const known = (v) => v !== null && v !== undefined && String(v).trim() !== '';

/** GP11-F001 / GP12-F001: is the operation eligible? Never forbids, never invents a rule: the missing is named. */
export function eligibility(model, file) {
  const q = file?.qualification ?? {};
  const required = model === 'GP11' ? ['tradeType', 'counterpart', 'destination', 'product'] : ['tradeType', 'counterpart', 'destination', 'product'];
  const manquants = required.filter((k) => !known(q[k]));
  const bloques = [];
  if (q.restrictions === 'yes' && q.authorization !== 'obtained') bloques.push('authorizationPending');
  if (q.authorization === 'required') bloques.push('authorizationPending');
  if (q.restrictions === 'unknown') bloques.push('restrictionsUnknown');
  const statut = manquants.length === 0 && bloques.length === 0 ? 'eligible' : 'a_verifier';
  return { statut, manquants, bloques: [...new Set(bloques)] };
}

/** GP11-F003 / GP12-F003: no payment without its proof — a bank file is complete only with its method and its tax proof or reason. */
export function bankState(file) {
  const b = file?.bank ?? {};
  const manquants = [];
  if (!known(b.method)) manquants.push('method');
  if (!known(b.agencyRef)) manquants.push('agencyRef');
  if (!known(b.taxProof) && !known(b.exemptionReason)) manquants.push('taxProofOrReason');
  return { complet: manquants.length === 0, manquants };
}

/** GP11-F007: the clearance stays open until its proof, whatever the project's state. */
export function clearanceState(file) {
  const c = file?.clearance ?? {};
  if (c.required === false) return { statut: 'sans_objet' };
  if (known(c.proofRef)) return { statut: 'apure', preuve: c.proofRef, le: c.closedAt ?? null };
  return { statut: 'ouvert', requisParDefaut: c.required === undefined };
}

/** GP12-F006: the repatriation. A due date counts only with its source; without it, the rule is « à valider ». */
export function repatriationState(file, now = new Date()) {
  const r = file?.repatriation ?? {};
  if (!known(r.generatingFact) || !known(r.factDate)) return { statut: 'non_ouvert', manquants: ['generatingFact', 'factDate'].filter((k) => !known(r[k])) };
  if (known(r.proofRef)) return { statut: 'rapatrie', preuve: r.proofRef };
  if (!known(r.dueDate) || !known(r.dueSource) || !known(r.ruleVersion)) return { statut: 'a_valider', manquants: ['dueDate', 'dueSource', 'ruleVersion'].filter((k) => !known(r[k])) };
  const late = new Date(r.dueDate) < now;
  return { statut: late ? 'en_retard' : 'attendu', echeance: r.dueDate, source: r.dueSource, versionRegle: r.ruleVersion };
}

/** GP11-F006: the gap against the reference budget. The engaged not yet paid is the remaining engaged, and an invoice already
 * recorded is counted once because the operation's costs are the single source. */
export function gapOf(reference, operations) {
  const incomplete = operations.some((o) => o.calcul.coutRendu.resultat === null) || operations.length === 0;
  if (operations.length === 0) return { reference, engage: null, paye: null, resteEngage: null, nonEngage: null, ecart: null, incomplet: true };
  const engage = operations.every((o) => o.calcul.engage !== null && o.calcul.engage !== undefined) ? operations.reduce((s, o) => s + o.calcul.engage, 0) : null;
  const paye = operations.reduce((s, o) => s + (o.calcul.paye ?? 0), 0);
  const resteEngage = engage === null ? null : engage - paye;
  const nonEngage = reference === null || reference === undefined || engage === null ? null : reference - engage;
  return { reference: reference ?? null, engage, paye, resteEngage, nonEngage, ecart: nonEngage === null ? null : -nonEngage, incomplet: incomplete };
}

async function operationsOf(prisma, business, projectId) {
  const rows = await prisma.finBusinessOperation.findMany({
    where: { businessId: business.id, projectId },
    orderBy: { createdAt: 'asc' },
    include: { costs: true, pieces: true },
  });
  const ids = rows.map((o) => o.id);
  const documents = ids.length === 0 ? [] : await prisma.finBusinessDocument.findMany({ where: { businessId: business.id, archivedAt: null, deletedAt: null, OR: [{ operationId: { in: ids } }, { docType: 'credit_note' }] } });
  const moves = ids.length === 0 ? [] : await prisma.finBusinessStockMove.findMany({ where: { businessId: business.id, operationId: { in: ids } } });
  return rows.map((o) => ({
    id: o.id, reference: o.reference, kind: o.kind, country: o.country ?? null, currency: o.currency ?? null, status: o.status,
    calcul: operationView({ operation: o, costs: o.costs, pieces: o.pieces, moves, documents, base: business.currency }),
    // GP11-F005: the VAT of the purchase invoices of the operation, in the base currency only (never converted here).
    tva: vatOf(documents.filter((d) => d.operationId === o.id), business.currency),
  }));
}

/** GP11-F005: deductible VAT read on the purchase invoices of an operation; null without any purchase invoice. */
export function vatOf(documents, base) {
  const buys = documents.filter((d) => d.kind === 'purchase' && d.docType === 'invoice' && d.currency === base);
  if (buys.length === 0) return null;
  return buys.reduce((s, d) => s + (d.taxAmount ?? 0), 0);
}

/** GP11-F005: the landed cost split by nature (goods, transport, duties…), each line converted once. */
export function costSplit(lines = []) {
  const out = {};
  for (const line of lines) if (line.converted !== null && line.converted !== undefined) out[line.kind] = (out[line.kind] ?? 0) + line.converted;
  return out;
}

/** GP11-F008: the reception of each lot of an operation — received, lost, net, drawn, remaining. */
export const lotReception = (lots = []) => lots.map((l) => ({ lot: l.lotRef ?? l.id, recu: l.received, pertes: l.losses, net: l.net, sorti: l.outs, reste: l.remaining, tauxAvarie: l.lossRate ?? null }));

/** GP12-F005 / F008: what the sale invoices of the followed operations still owe — the single source, never typed again. */
async function receivableOf(prisma, business, operations) {
  const ids = operations.map((o) => o.id);
  if (ids.length === 0) return null;
  const invoices = await prisma.finBusinessDocument.findMany({ where: { businessId: business.id, operationId: { in: ids }, docType: 'invoice', kind: 'sale', state: 'issued', archivedAt: null, deletedAt: null }, include: { payments: true } });
  if (invoices.length === 0) return null;
  const invoiced = invoices.reduce((s, d) => s + d.amountExcl + d.taxAmount, 0);
  const paid = invoices.reduce((s, d) => s + d.payments.filter((p) => !p.deletedAt).reduce((x, p) => x + p.value, 0), 0);
  return { invoiced: Math.round(invoiced), paid: Math.round(paid), open: Math.round(invoiced - paid) };
}

function exportParts(file, receivable) {
  const rapatriement = repatriationState(file);
  const contrat = contractState(file);
  const livraison = deliveryState(file);
  return { rapatriement, contrat, livraison, marge: exportMargin(file), creance: receivable, cloture: closingState({ contract: contrat, delivery: livraison, receivable, repatriation: rapatriement }) };
}

/**
 * GP12-F001 (2026-12-23): « pas de doublon de prospect ». The buyer of the export file is looked for among the organisation's
 * contacts and in its other export projects (name compared without case, accents or spaces); found, it is shown, never merged.
 */
const fold = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export async function prospectDuplicates(prisma, business, project) {
  const name = fold(project.tradeFile?.qualification?.counterpart);
  if (!name) return { contacts: [], projets: [] };
  const [contacts, projects] = await Promise.all([
    prisma.finBusinessContact.findMany({ where: { businessId: business.id }, select: { id: true, name: true } }),
    prisma.finBusinessProject.findMany({ where: { businessId: business.id, id: { not: project.id } }, select: { id: true, name: true, tradeFile: true } }),
  ]);
  return {
    contacts: contacts.filter((c) => fold(c.name) === name).map((c) => ({ id: c.id, nom: c.name })),
    projets: projects.filter((p) => fold(p.tradeFile?.qualification?.counterpart) === name).map((p) => ({ id: p.id, nom: p.name })),
  };
}

export async function tradeView(prisma, ctx, projectId) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'read');
  const model = tradeModelOf(project);
  // The screen asks every project: a project of another model simply has nothing to show here.
  if (!model) return { applicable: false };
  const file = project.tradeFile ?? {};
  const operations = await operationsOf(prisma, ctx.business, projectId);
  const reference = project.baseline?.budget ?? project.budget ?? null;
  return {
    applicable: true,
    modele: model,
    version: project.version,
    dossier: file,
    eligibilite: model === 'GP02' ? microEligibility(file.micro) : eligibility(model, file),
    banque: bankState(file),
    ...(model === 'GP11' ? { apurement: clearanceState(file), acheminement: transportState(file) } : model === 'GP12' ? { ...exportParts(file, await receivableOf(prisma, ctx.business, operations)), doublons: await prospectDuplicates(prisma, ctx.business, project) } : { micro: microView(file.micro) }),
    operations: operations.map((o) => ({
      id: o.id, reference: o.reference, kind: o.kind, pays: o.country, devise: o.currency, statut: o.status,
      coutRendu: o.calcul.coutRendu.resultat, engage: o.calcul.engage, paye: o.calcul.paye,
      marge: o.calcul.marge.resultat, dossierPret: o.calcul.dossier.ready ?? null, piecesManquantes: o.calcul.dossier.missing ?? [],
      ventilation: costSplit(o.calcul.lignes), tva: o.tva, receptions: lotReception(o.calcul.lots),
    })),
    ventilation: operations.reduce((acc, o) => { for (const [k, v] of Object.entries(costSplit(o.calcul.lignes))) acc[k] = (acc[k] ?? 0) + v; return acc; }, {}),
    tvaDeductible: operations.some((o) => o.tva !== null) ? operations.reduce((s, o) => s + (o.tva ?? 0), 0) : null,
    ecart: gapOf(reference, operations),
    devise: ctx.business.currency,
  };
}

export async function saveTradeFile(prisma, ctx, projectId, body, ifMatch) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'contribute');
  checkVersion(project, ifMatch);
  if (!tradeModelOf(project)) throw new HttpError(422, 'Only an import or export project has a trade file', { reason: 'notTrade' });
  if (project.phase === 'closed' || project.phase === 'abandoned') throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  if (tradeModelOf(project) === 'GP02') microViolations(body.micro);
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessProject.updateMany({ where: { id: projectId, version: project.version }, data: { tradeFile: body, version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.tradeFile', objectType: 'project', objectId: projectId, details: { avant: project.tradeFile ?? null, apres: body } });
    return { dossier: body };
  });
}

/** Link (or unlink) an operation of the organisation to the project. An import project follows imports, an export project exports. */
export async function setOperationLink(prisma, ctx, projectId, operationId, link) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'contribute');
  const model = tradeModelOf(project);
  if (!model) throw new HttpError(422, 'Only an import or export project follows trade operations', { reason: 'notTrade' });
  if (project.phase === 'closed' || project.phase === 'abandoned') throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  const operation = await prisma.finBusinessOperation.findFirst({ where: { id: operationId, businessId: ctx.business.id } });
  if (!operation) throw new HttpError(404, 'Operation not found', { reason: 'operationNotFound' });
  if (link && !TRADE_MODELS[model].kinds.includes(operation.kind)) throw new HttpError(422, 'This kind of operation does not belong to this project', { reason: 'wrongKind' });
  if (link && operation.projectId && operation.projectId !== projectId) throw new HttpError(422, 'Already followed by another project', { reason: 'followedElsewhere' });
  if (!link && operation.projectId !== projectId) throw new HttpError(422, 'This operation is not followed by this project', { reason: 'notLinked' });
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessOperation.update({ where: { id: operationId }, data: { projectId: link ? projectId : null } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: link ? 'project.operationLinked' : 'project.operationUnlinked', objectType: 'project', objectId: projectId, details: { operationId, reference: operation.reference } });
  });
  return tradeView(prisma, ctx, projectId);
}
