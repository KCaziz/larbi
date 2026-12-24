import { HttpError } from '../utils/httpError.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { FUNDING_FAMILY, fundingPlan, patrimonyView, projectView } from './finDiasporaView.service.js';
import { convert } from './finTradeView.service.js';
import { PROJECT_NATURES } from '../constants/finDiaspora.js';
import { projectSpaceOf } from '../constants/finProjects.js';
import { extensionCompatibility } from '../constants/finProjectDossier.js';
import { frozenViolations, keepHistory } from '../utils/smartRules.js';
import { planningViolations } from '../utils/planningRules.js';
import { bmcViolations, duplicateHypotheses } from '../utils/hypothesisRules.js';

/**
 * The diaspora (P13-05, lot E, 2026-11-24): projects in Algeria followed from
 * abroad, and the patrimony across countries.
 *
 * Who sees a project (CNV-14): those whose role manages every project
 * (`project.manage`), and the members it is SHARED with — for a purpose, until
 * a date, revocable, checked on every request. A share never opens the
 * patrimony. Who validates an expense: a manager who did not declare it
 * (DEC-018). FINCLUDIA moves no money (DEC-016).
 */

export const projectInclude = {
  milestones: { orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }], include: { hypothesis: { select: { id: true, statement: true, status: true, result: true, testedAt: true } } } },
  // test.txt B5: the analytic key and the invoices it carries, with their payments.
  costCenter: { include: { documents: { where: { deletedAt: null, archivedAt: null }, include: { payments: true } } } },
  expenses: { orderBy: { spentAt: 'desc' } },
  // test.txt D2: the sources of the financing plan.
  fundings: { orderBy: [{ expectedAt: 'asc' }, { createdAt: 'asc' }] },
  // test.txt B5: the purchase orders and the validated entries that name the project.
  purchaseOrders: { orderBy: { orderedAt: 'desc' }, include: { lines: { select: { amount: true } } } },
  ledgerEntries: { where: { status: 'validated' }, orderBy: { date: 'desc' }, include: { lines: { select: { account: true, debit: true, credit: true } } } },
};

// test.txt B5: « associer factures, paiements, commandes et écritures validées au projet ; un engagement n'est ni une
// charge ni un paiement ». The orders are shown as commitments and the entries as accounting, side by side: neither
// changes the project's own costs (real, committed, rest to do), so nothing is counted twice.
const ORDER_OPEN = ['approved', 'partial'];
function linksOf(project) {
  const orders = (project.purchaseOrders ?? []).map((o) => ({ id: o.id, numero: o.number, statut: o.status, commandeLe: o.orderedAt, total: Math.round(o.lines.reduce((s, l) => s + l.amount, 0)) }));
  const entries = (project.ledgerEntries ?? []).map((e) => {
    const charges = e.lines.filter((l) => l.account.startsWith('6')).reduce((s, l) => s + l.debit - l.credit, 0);
    const produits = e.lines.filter((l) => l.account.startsWith('7')).reduce((s, l) => s + l.credit - l.debit, 0);
    return { id: e.id, numero: e.number, journal: e.journal, date: e.date, libelle: e.label, charges: Math.round(charges), produits: Math.round(produits) };
  });
  return {
    commandes: orders,
    commandesOuvertes: orders.filter((o) => ORDER_OPEN.includes(o.statut)).reduce((s, o) => s + o.total, 0),
    ecritures: entries,
    chargesComptables: entries.reduce((s, e) => s + e.charges, 0),
    produitsComptables: entries.reduce((s, e) => s + e.produits, 0),
  };
}

// test.txt « partiel » (2026-12-19), B5: the project's 13-week cash from its REAL invoices — those of its analytic
// key, in the project's currency. It starts from what was actually received minus paid, then places what is still
// due on each invoice at its due date (overdue in week 1, flagged); what falls after 13 weeks is counted apart.
// Open purchase orders are commitments without a date: shown, never placed.
export function realRollingCash(project, now = new Date()) {
  const docs = (project.costCenter?.documents ?? []).filter((d) => d.state === 'issued' && ['invoice', 'credit_note'].includes(d.docType) && d.currency === project.currency);
  if (docs.length === 0) return null;
  const day0 = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const sign = (d) => (d.docType === 'credit_note' ? -1 : 1);
  const paidOf = (d) => (d.payments ?? []).filter((p) => !p.deletedAt).reduce((s, p) => s + p.value, 0);
  let start = 0;
  const weeks = Array.from({ length: 13 }, (_, w) => ({ week: w + 1, from: new Date(day0.getTime() + w * 7 * 86_400_000).toISOString().slice(0, 10), receipts: 0, payments: 0, cash: 0 }));
  const overdue = { receipts: 0, payments: 0 };
  const later = { receipts: 0, payments: 0 };
  for (const d of docs) {
    const paid = paidOf(d) * sign(d);
    start += d.kind === 'sale' ? paid : -paid;
    const left = Math.round(((d.amountExcl + d.taxAmount) * sign(d) - paid) * 100) / 100;
    if (Math.abs(left) < 0.5) continue;
    const key = d.kind === 'sale' ? 'receipts' : 'payments';
    const due = new Date(d.dueAt ?? d.issuedAt);
    const index = Math.floor((due.getTime() - day0.getTime()) / (7 * 86_400_000));
    if (index < 0) {
      overdue[key] += left;
      weeks[0][key] += left;
    } else if (index < 13) weeks[index][key] += left;
    else later[key] += left;
  }
  let cash = Math.round(start);
  for (const w of weeks) {
    w.receipts = Math.round(w.receipts);
    w.payments = Math.round(w.payments);
    cash += w.receipts - w.payments;
    w.cash = cash;
  }
  return { depart: Math.round(start), semaines: weeks, enRetard: { receipts: Math.round(overdue.receipts), payments: Math.round(overdue.payments) }, auDela: { receipts: Math.round(later.receipts), payments: Math.round(later.payments) }, factures: docs.length };
}

export const activeShare = (memberId, now = new Date()) => ({
  memberId,
  revokedAt: null,
  OR: [{ endsAt: null }, { endsAt: { gt: now } }],
});

/** What the person may do on this project: 'manage', 'contribute', 'read' — or nothing (404). */
export async function accessTo(prisma, ctx, projectId) {
  const project = await prisma.finBusinessProject.findFirst({ where: { id: projectId, businessId: ctx.business.id }, include: projectInclude });
  if (!project) throw new HttpError(404, 'Project not found', { reason: 'projectNotFound' });
  if (ctx.permissions.includes('project.manage')) return { project, access: 'manage' };
  const share = await prisma.finBusinessProjectShare.findFirst({ where: { projectId, ...activeShare(ctx.member.id) } });
  // Not shared, or no longer: nothing says the project exists.
  if (!share) throw new HttpError(404, 'Project not found', { reason: 'projectNotFound' });
  return { project, access: share.access };
}

export function need(access, wanted) {
  const rank = { read: 1, contribute: 2, manage: 3 };
  if (rank[access] < rank[wanted]) throw new HttpError(403, 'Your access to this project does not allow it', { reason: 'projectAccessForbidden' });
}

function assertRate(body, currency) {
  const foreign = body.currency !== currency;
  if (foreign && (!body.rate || !body.rateDate || !body.rateSource)) {
    throw new HttpError(422, 'An amount in another currency needs its dated and sourced rate', { reason: 'rateRequired', currency: body.currency });
  }
  if (!foreign && body.rate) throw new HttpError(422, 'No rate in the same currency', { reason: 'rateNotNeeded' });
  return foreign ? { rate: body.rate, rateDate: body.rateDate, rateSource: body.rateSource } : { rate: null, rateDate: null, rateSource: null };
}

function present(project, access, ctx) {
  const me = ctx.member.userId;
  const view = projectView({ project, expenses: project.expenses, milestones: project.milestones, documents: project.costCenter?.documents ?? [] });
  const costCenter = project.costCenter ? { id: project.costCenter.id, name: project.costCenter.name, code: project.costCenter.code ?? null, kind: project.costCenter.kind } : null;
  const { purchaseOrders: _orders, ledgerEntries: _entries, ...own } = project;
  return {
    ...own,
    costCenter,
    rattachements: linksOf(project),
    tresorerieReelle: realRollingCash(project),
    acces: access,
    expenses: view.lignes.map((e) => ({
      ...e,
      // The screen offers only what the server would accept.
      peutValider: access === 'manage' && e.status === 'submitted' && e.createdById !== me,
      declareParMoi: e.createdById === me,
    })),
    calcul: { ...view, lignes: undefined },
    planFinancement: fundingPlan({ project, fundings: project.fundings ?? [] }),
  };
}

export async function listProjects(prisma, ctx) {
  const manage = ctx.permissions.includes('project.manage');
  const projects = await prisma.finBusinessProject.findMany({
    where: { businessId: ctx.business.id, ...(manage ? {} : { shares: { some: activeShare(ctx.member.id) } }) },
    orderBy: { createdAt: 'desc' },
    include: {
      ...projectInclude,
      ...(manage ? { shares: { where: { revokedAt: null }, include: { member: { select: { id: true, email: true, role: true } } } } } : {}),
    },
  });
  const shares = manage ? [] : await prisma.finBusinessProjectShare.findMany({ where: { projectId: { in: projects.map((p) => p.id) }, ...activeShare(ctx.member.id) } });
  return projects.map((project) => present(project, manage ? 'manage' : shares.find((s) => s.projectId === project.id)?.access ?? 'read', ctx));
}

// R42 (2026-12-09): the project space of every public — a type of its public, the functions of its public.
function checkFrame(ctx, body, project = null) {
  const own = projectSpaceOf(ctx.business.publicKey ?? null);
  if (body.kind !== undefined && body.kind !== null && !own.types.includes(body.kind)) {
    throw new HttpError(422, 'This type of project is not one of this public', { reason: 'projectKindNotForPublic', kind: body.kind });
  }
  const refuse = (fn, field) => {
    if (body[field] !== undefined && body[field] !== null && !own.functions.includes(fn)) {
      throw new HttpError(422, 'This field is not one of the projects of this public', { reason: 'projectFieldNotForPublic', field });
    }
  };
  refuse('client', 'clientName');
  refuse('client', 'expectedRevenue');
  refuse('gain', 'annualGain');
  // A project in another currency than the organisation's: the publics whose projects cross borders.
  const currency = body.currency ?? project?.currency;
  if (body.currency && currency !== ctx.business.currency && !own.functions.includes('fx')) {
    throw new HttpError(422, 'A project of this public is kept in the organisation’s currency', { reason: 'projectCurrencyNotForPublic' });
  }
  const start = body.startAt !== undefined ? body.startAt : project?.startAt;
  if (body.remainingToDo !== undefined && body.remainingToDo !== null && body.remainingToDo < 0) throw new HttpError(422, 'A rest to do is not negative', { reason: 'negativeRemaining' });
  const target = body.targetAt !== undefined ? body.targetAt : project?.targetAt;
  if (start && target && new Date(target) < new Date(start)) throw new HttpError(422, 'The end comes after the start', { reason: 'endBeforeStart' });
}

/**
 * SRV-0050 (2026-12-24): the reference of a project (its code) names one project of the organisation: a second project
 * with the same code, whatever its case and spaces, is refused. A project without code is allowed.
 */
async function checkCode(prisma, ctx, body, id = null) {
  const code = typeof body.code === 'string' ? body.code.trim() : null;
  if (!code) return;
  const others = await prisma.finBusinessProject.findMany({ where: { businessId: ctx.business.id, code: { not: null }, ...(id ? { id: { not: id } } : {}) }, select: { code: true } });
  if (others.some((p) => p.code.trim().toLowerCase() === code.toLowerCase())) throw new HttpError(409, 'This reference already names a project', { reason: 'projectCodeTaken', code });
}

/** test.txt B5: the analytic key is a cost centre of this organisation, still in use. */
async function checkCostCenter(prisma, ctx, body) {
  if (!body.costCenterId) return;
  const centre = await prisma.finBusinessCostCenter.findFirst({ where: { id: body.costCenterId, businessId: ctx.business.id, archivedAt: null } });
  if (!centre) throw new HttpError(422, 'This cost centre is not one of the organisation', { reason: 'costCenterNotFound' });
}

export async function createProject(prisma, ctx, body) {
  checkFrame(ctx, body);
  await checkCostCenter(prisma, ctx, body);
  await checkCode(prisma, ctx, body);
  const { milestones = [], ...fields } = body;
  if (milestones.length > 0 && milestones.reduce((total, m) => total + m.weight, 0) > 100) {
    throw new HttpError(422, 'The weights of the milestones add up to 100 at most', { reason: 'weightsAbove100' });
  }
  // The diaspora's type is the nature of its project; the others keep « autre » as their nature.
  const nature = fields.nature ?? (PROJECT_NATURES.includes(fields.kind) ? fields.kind : 'autre');
  return prisma.$transaction(async (tx) => {
    const project = await tx.finBusinessProject.create({ data: { businessId: ctx.business.id, ...fields, nature } });
    for (const m of milestones) {
      await tx.finBusinessProjectMilestone.create({ data: { projectId: project.id, label: m.label, weight: m.weight, dueAt: m.dueAt ?? null } });
    }
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.created', objectType: 'project', objectId: project.id, details: { name: project.name, kind: project.kind, budget: project.budget } });
    return project;
  });
}

export async function updateProject(prisma, ctx, id, body, ifMatch) {
  const { project, access } = await accessTo(prisma, ctx, id);
  need(access, 'manage');
  checkVersion(project, ifMatch);
  checkFrame(ctx, body, project);
  await checkCostCenter(prisma, ctx, body);
  await checkCode(prisma, ctx, body, id);
  // test.txt D2: with a financing plan, the confirmed funds come from its sources, never typed beside them.
  if (body.fundsConfirmed !== undefined && project.fundings?.length > 0) throw new HttpError(409, 'The confirmed funds come from the financing plan', { reason: 'fundsFromPlan' });
  // ECR-0178: « révisions versionnées » — a new budget is no longer the approved reference.
  const revised = body.budget !== undefined && body.budget !== project.budget && project.budgetApprovedAt;
  const data = { ...body, ...(revised ? { budgetApprovedAt: null, budgetApprovedById: null } : {}) };
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finBusinessProject.update({ where: { id }, data: { ...data, version: { increment: 1 } } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: revised ? 'project.budgetRevised' : 'project.updated', objectType: 'project', objectId: id, details: { fields: Object.keys(body), ...(body.budget !== undefined ? { from: project.budget, to: body.budget } : {}) } });
    return updated;
  });
}

/**
 * R45-C: the project file, written as a whole (the screen sends the file it shows), on the version read. Whoever
 * contributes to the project works in it; a reader only reads it.
 */
export async function saveDossier(prisma, ctx, id, body, ifMatch) {
  const { project, access } = await accessTo(prisma, ctx, id);
  need(access, 'contribute');
  checkVersion(project, ifMatch);
  // V2-G: the target of an objective is frozen with the baseline at the approval; the measure, the status and the means move.
  const frozenIds = frozenViolations(project.baseline?.objectifs, body.smart);
  if (frozenIds.length > 0) throw new HttpError(422, 'The target is frozen since the approval', { reason: 'smartFrozen', ids: frozenIds });
  // V2-H: T0 and the reference windows are frozen too; a later date goes in the revised window, never over the reference.
  const planIds = planningViolations(project.baseline?.planning, body.chrono);
  if (planIds.length > 0) throw new HttpError(422, 'The reference planning is frozen since the approval', { reason: 'planningFrozen', ids: planIds });
  // V2-L: the nine blocks of the Canvas are frozen with the baseline; the tests of the hypotheses go on.
  const bmcBlocks = bmcViolations(project.baseline?.bmc, body.bmc);
  if (bmcBlocks.length > 0) throw new HttpError(422, 'The Canvas is frozen since the approval', { reason: 'bmcFrozen', blocks: bmcBlocks });
  // TR05, GP-F05, MOD19 (2026-12-23): a secondary model (GP11, GP12 or another) joins the project only on explicit
  // confirmation; the confirmation itself is not stored.
  const addedModels = (body.models ?? []).filter((m) => !(project.dossier?.models ?? []).includes(m));
  if (addedModels.length > 0 && body.confirmModels !== true) throw new HttpError(422, 'A secondary model is added on confirmation', { reason: 'secondaryModelConfirm', models: addedModels });
  // SOC-F004: an extension the organisation's profile cannot carry is refused when it is added (one already there stays).
  const addedExtensions = (body.extensions ?? []).filter((e) => !(project.dossier?.extensions ?? []).includes(e));
  const refusedExt = extensionCompatibility(ctx.business.publicKey ?? null, projectSpaceOf(ctx.business.publicKey ?? null).functions, addedExtensions).filter((e) => !e.compatible);
  if (refusedExt.length > 0) throw new HttpError(422, 'This extension does not fit the organisation’s profile', { reason: 'extensionNotForProfile', extensions: refusedExt });
  if (body.model && (body.models ?? []).includes(body.model)) throw new HttpError(422, 'The main model is not combined with itself', { reason: 'modelTwice' });
  const { confirmModels: _confirm, ...rest } = body;
  body = rest;
  // SOC-F017: the measures of the past are kept by the server, whatever the screen sends back.
  body = { ...body, smart: keepHistory(project.dossier?.smart, body.smart) };
  // GP-F04, SOC-F006 (2026-12-23): the model version the dossier was built from is kept for good; a later version of the
  // library never overwrites it, and a save cannot change it.
  if (project.dossier?.templateVersion) body = { ...body, templateVersion: project.dossier.templateVersion };
  // DATA-31 (2026-12-23): the Canvas has its own version, kept by the server: +1 each time a block changes.
  const sameBmc = JSON.stringify(project.dossier?.bmc ?? null) === JSON.stringify(body.bmc ?? null);
  const bmcVersion = project.dossier?.bmc ? (project.dossier.bmcVersion ?? 1) + (sameBmc ? 0 : 1) : 1;
  body = { ...body, bmcVersion };
  // GP-F14: where the Canvas was taken from is the server's record, never the screen's.
  if (project.dossier?.bmcSource) body = { ...body, bmcSource: project.dossier.bmcSource };
  else delete body.bmcSource;
  // DATA-29 (2026-12-23): an objective's owner chosen among the members is an active member; its name comes with it.
  const ownerIds = [...new Set((body.smart ?? []).map((o) => o.ownerId).filter(Boolean))];
  if (ownerIds.length > 0) {
    const members = await prisma.finOrganizationMember.findMany({ where: { businessId: ctx.business.id, status: 'active', userId: { in: ownerIds } }, select: { userId: true, email: true, user: { select: { name: true } } } });
    const names = new Map(members.map((m) => [m.userId, m.user?.name ?? m.email]));
    if (ownerIds.some((u) => !names.has(u))) throw new HttpError(422, 'This person is not an active member of the organisation', { reason: 'memberUnknown' });
    body = { ...body, smart: body.smart.map((o) => (o.ownerId && !o.owner ? { ...o, owner: names.get(o.ownerId) } : o)) };
  }
  const duplicates = duplicateHypotheses(body.hypotheses);
  if (duplicates.length > 0) throw new HttpError(422, 'Each hypothesis once', { reason: 'duplicateHypothesis', ids: duplicates });
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessProject.updateMany({ where: { id, version: project.version }, data: { dossier: body, version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
    // GP-T11 (test.txt B6): « facteur modifié : version précédente consultable » — the SWOT as it was before this
    // save is kept in the organisation's journal whenever it changes.
    const before = project.dossier ?? null;
    const smartChanged = before && JSON.stringify(before.smart ?? []) !== JSON.stringify(body.smart);
    const hypothesesChanged = before && JSON.stringify(before.hypotheses ?? []) !== JSON.stringify(body.hypotheses ?? []);
    const swotChanged = before && JSON.stringify([before.swot ?? [], before.strategies ?? []]) !== JSON.stringify([body.swot, body.strategies]);
    await journal(tx, {
      businessId: ctx.business.id,
      actorId: ctx.member.userId,
      action: 'project.dossier',
      objectType: 'project',
      objectId: id,
      details: { model: body.model, ...(before?.model && before.model !== body.model ? { previousModel: before.model } : {}), mode: body.mode, ...(before?.mode && before.mode !== body.mode ? { previousMode: before.mode } : {}), tools: body.tools, ...(swotChanged ? { swotAvant: before.swot ?? [], strategiesAvant: before.strategies ?? [] } : {}), ...(smartChanged ? { smartAvant: before.smart ?? [] } : {}), ...(hypothesesChanged ? { hypothesesAvant: before.hypotheses ?? [] } : {}) },
    });
    return tx.finBusinessProject.findUnique({ where: { id } });
  });
}

/**
 * GP-T11 (test.txt B6): the earlier versions of the project's SWOT, newest first — each as it was before a save
 * that changed it, with who changed it and when. Whoever may read the project reads them.
 */
export async function swotVersions(prisma, ctx, id) {
  await accessTo(prisma, ctx, id);
  const rows = await prisma.finOrganizationJournal.findMany({
    where: { businessId: ctx.business.id, objectType: 'project', objectId: id, action: 'project.dossier' },
    orderBy: { createdAt: 'desc' },
    include: { actor: { select: { name: true } } },
    take: 200,
  });
  return rows
    .filter((row) => Array.isArray(row.details?.swotAvant))
    .slice(0, 50)
    .map((row) => ({ remplaceLe: row.createdAt, par: row.actor?.name ?? null, swot: row.details.swotAvant, strategies: row.details.strategiesAvant ?? [] }));
}

// test.txt B6 / B7 — GP-T10 « clôture : obligation ouverte maintenue ; export et audit disponibles » and the annex A
// worksheets (cadrage, SWOT, SMART, planning, KPI): the project file in one CSV, readable after closing too, with its
// journal. A cell that starts like a formula is neutralised; amounts in units of the currency, as on screen.
const csvCell = (value) => {
  const text = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};
const units = (minor) => (minor === null || minor === undefined ? '' : (minor / 100).toFixed(2));
const day = (date) => (date ? new Date(date).toISOString().slice(0, 10) : '');

export async function projectExport(prisma, ctx, id) {
  const { project } = await accessTo(prisma, ctx, id);
  const view = projectView({ project, expenses: project.expenses, milestones: project.milestones, documents: project.costCenter?.documents ?? [] });
  const d = project.dossier ?? null;
  const rows = [];
  const add = (sheet, ...cells) => rows.push([sheet, ...cells]);
  // A1 — fiche de cadrage.
  add('Cadrage', 'Projet', project.name, project.code ?? '');
  add('Cadrage', 'Type', project.kind ?? project.nature);
  add('Cadrage', 'Statut', project.status);
  add('Cadrage', 'Responsable', project.managerName ?? '');
  add('Cadrage', 'Début', day(project.startAt));
  add('Cadrage', 'Échéance', day(project.targetAt));
  add('Cadrage', 'Budget', units(project.budget), project.currency, project.budgetApprovedAt ? `référence approuvée le ${day(project.budgetApprovedAt)}` : 'non approuvé');
  add('Cadrage', 'Coût final estimé', units(view.coutFinal?.resultat ?? null), project.currency);
  if (d) {
    add('Cadrage', 'Modèle', [d.model, ...(d.models ?? [])].join(' + '), d.mode, (d.extensions ?? []).join(', '));
    // A2 — SWOT and its crossed strategies.
    for (const f of d.swot ?? []) add('SWOT', f.category, f.label, `impact ${f.impact} × urgence ${f.urgency} = ${f.impact * f.urgency}`, f.confirmed ? 'confirmé' : 'hypothèse', f.proof ?? '');
    for (const s of d.strategies ?? []) add('Stratégies', s.kind, s.label);
    // A3 — SMART objectives.
    for (const o of d.smart ?? []) add('SMART', o.label, o.indicator ?? '', `${o.base ?? ''} → ${o.operator ?? ''} ${o.target ?? ''} ${o.unit ?? ''}`.trim(), o.measure ?? 'non mesuré', day(o.dueAt), o.owner ?? '', o.status);
    // A4 — planning.
    for (const a of d.chrono?.items ?? []) add('Planning', a.label, `${d.chrono.unit} ${a.from}–${a.to}`, (a.after ?? []).map((x) => d.chrono.items.find((i) => i.id === x)?.label ?? x).join(', '), a.owner ?? '', a.status);
    for (const e of d.etapes ?? []) add('Étapes', e.label, e.status, e.proof ?? '', e.reason ?? '', e.source ?? '');
    for (const c of d.checklist ?? []) add('Checklist', c.label, c.done ? 'fait' : 'à faire');
    // A5 — KPI.
    for (const k of d.indicators ?? []) add('KPI', k.label, k.value ?? 'non mesuré');
  }
  for (const m of project.milestones) add('Jalons', m.label, `poids ${m.weight}`, day(m.dueAt), m.status, m.proofRef ?? '', m.hypothesis ? `hypothèse : ${m.hypothesis.statement} (${m.hypothesis.status})` : '');
  for (const e of project.expenses) add('Coûts', e.label, units(e.amount), e.currency, e.stage ?? e.status, day(e.spentAt), e.proofRef ?? '');
  // Audit: who did what, and when.
  const journalRows = await prisma.finOrganizationJournal.findMany({ where: { businessId: ctx.business.id, objectType: 'project', objectId: id }, orderBy: { createdAt: 'asc' }, include: { actor: { select: { name: true } } }, take: 2000 });
  for (const j of journalRows) add('Journal', j.createdAt.toISOString(), j.action, j.actor?.name ?? '');
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.exported', objectType: 'project', objectId: id, details: { lignes: rows.length } });
  const header = ['Fiche', 'Élément', 'Détail', 'Détail', 'Détail', 'Détail', 'Détail', 'Détail'].map(csvCell).join(';');
  return `\uFEFF${[header, ...rows.map((r) => r.map(csvCell).join(';'))].join('\r\n')}\r\n`;
}

/** ECR-0178: the reference budget, approved by a manager — the earned value is measured against it. */
export async function approveBudget(prisma, ctx, id, ifMatch) {
  const { project, access } = await accessTo(prisma, ctx, id);
  need(access, 'manage');
  checkVersion(project, ifMatch);
  if (project.budgetApprovedAt) throw new HttpError(409, 'This budget is already approved', { reason: 'budgetAlreadyApproved' });
  if (!(project.budget > 0)) throw new HttpError(422, 'A budget of zero is not a reference', { reason: 'budgetRequired' });
  if (project.status === 'cancelled') throw new HttpError(409, 'A cancelled project takes no budget', { reason: 'projectCancelled' });
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessProject.updateMany({ where: { id, version: project.version }, data: { budgetApprovedAt: new Date(), budgetApprovedById: ctx.member.userId, version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.budgetApproved', objectType: 'project', objectId: id, details: { budget: project.budget, currency: project.currency } });
    return tx.finBusinessProject.findUnique({ where: { id } });
  });
}

// ---- milestones (ECR-0375) ----------------------------------------------------

export async function addMilestone(prisma, ctx, id, body) {
  const { access } = await accessTo(prisma, ctx, id);
  need(access, 'manage');
  // GP-T08: the hypothesis is one of the organisation's validation workshop, never another's.
  if (body.hypothesisId && !(await prisma.finBusinessHypothesis.findFirst({ where: { id: body.hypothesisId, businessId: ctx.business.id } }))) {
    throw new HttpError(422, 'This hypothesis is not one of the organisation', { reason: 'hypothesisNotFound' });
  }
  return prisma.$transaction(async (tx) => {
    const milestone = await tx.finBusinessProjectMilestone.create({ data: { projectId: id, label: body.label, weight: body.weight, dueAt: body.dueAt ?? null, hypothesisId: body.hypothesisId ?? null } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'milestone.created', objectType: 'project', objectId: id, details: { label: body.label, ...(body.hypothesisId ? { hypothesisId: body.hypothesisId } : {}) } });
    return milestone;
  });
}

/**
 * declarer: whoever works on the project says it is done, with its proof.
 * accepter / refuser: the one who manages decides. Accepted progress is what
 * counts, never the money spent.
 */
export async function moveMilestone(prisma, ctx, id, milestoneId, step, body = {}) {
  const { project, access } = await accessTo(prisma, ctx, id);
  const milestone = project.milestones.find((m) => m.id === milestoneId);
  if (!milestone) throw new HttpError(404, 'Milestone not found', { reason: 'milestoneNotFound' });
  const rules = {
    declarer: { from: ['planned', 'rejected'], to: 'declared', need: 'contribute' },
    accepter: { from: ['declared'], to: 'accepted', need: 'manage' },
    refuser: { from: ['declared'], to: 'rejected', need: 'manage' },
  };
  const rule = rules[step];
  need(access, rule.need);
  if (!rule.from.includes(milestone.status)) throw new HttpError(409, 'This step does not apply now', { reason: 'invalidTransition', state: milestone.status });
  if (step === 'declarer' && !body.proofRef) throw new HttpError(422, 'A milestone is declared with its proof', { reason: 'proofRequired' });
  // GP-T08 « hypothèse invalidée, jalon bloqué ; décision et preuve enregistrées »: the result of the test is the
  // decision, kept on the hypothesis; the milestone waits for a new hypothesis, never declared over an invalidated one.
  if (step !== 'refuser' && milestone.hypothesis?.status === 'invalidee') {
    throw new HttpError(409, 'The hypothesis this milestone rests on is invalidated', { reason: 'hypothesisInvalidated', hypothesis: milestone.hypothesis.statement });
  }
  const data =
    step === 'declarer'
      ? { status: 'declared', proofRef: body.proofRef, declaredById: ctx.member.userId, decidedById: null, decidedAt: null }
      : { status: rule.to, decidedById: ctx.member.userId, decidedAt: new Date() };
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessProjectMilestone.updateMany({ where: { id: milestoneId, status: milestone.status }, data });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'stateChanged' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: `milestone.${rule.to}`, objectType: 'project', objectId: id, details: { label: milestone.label } });
    return tx.finBusinessProjectMilestone.findUnique({ where: { id: milestoneId } });
  });
}

// ---- test.txt D2: the financing plan (SIM-130, SIM-180, CMP-062) ------------------------------------------------

/**
 * Once a project has sources, its « fonds confirmés » IS what they secure (received + confirmed, in the project's
 * currency): one figure, never typed twice. A source without its rate leaves the figure as it was.
 */
async function syncConfirmed(tx, projectId, currency) {
  const rows = await tx.finBusinessProjectFunding.findMany({ where: { projectId, status: { in: ['confirmed', 'received'] } } });
  const converted = rows.map((f) => convert(f.amount, f.currency, currency, f.rate));
  if (converted.some((v) => v === null)) return;
  await tx.finBusinessProject.update({ where: { id: projectId }, data: { fundsConfirmed: converted.reduce((a, b) => a + b, 0), version: { increment: 1 } } });
}

function checkFunding(body, currency) {
  // A debt's cost and duration go together (the instalment needs both); a grant or own funds have none.
  const debt = FUNDING_FAMILY[body.kind] === 'debt';
  if (!debt && (body.annualCostRate != null || body.durationMonths != null)) throw new HttpError(422, 'Only a debt has a cost and a duration', { reason: 'costOnlyForDebt' });
  return assertRate(body, currency);
}

export async function addFunding(prisma, ctx, id, body) {
  const { project, access } = await accessTo(prisma, ctx, id);
  need(access, 'manage');
  const rate = checkFunding(body, project.currency);
  return prisma.$transaction(async (tx) => {
    const funding = await tx.finBusinessProjectFunding.create({
      data: { projectId: id, kind: body.kind, label: body.label, amount: body.amount, currency: body.currency, ...rate, status: body.status, expectedAt: body.expectedAt ?? null, annualCostRate: body.annualCostRate ?? null, durationMonths: body.durationMonths ?? null, note: body.note ?? null, createdById: ctx.member.userId },
    });
    await syncConfirmed(tx, id, project.currency);
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'funding.created', objectType: 'project', objectId: id, details: { kind: body.kind, label: body.label, status: body.status } });
    return funding;
  });
}

export async function updateFunding(prisma, ctx, id, fundingId, body) {
  const { project, access } = await accessTo(prisma, ctx, id);
  need(access, 'manage');
  const funding = await prisma.finBusinessProjectFunding.findFirst({ where: { id: fundingId, projectId: id } });
  if (!funding) throw new HttpError(404, 'Source not found', { reason: 'fundingNotFound' });
  const merged = { ...funding, ...body };
  const rate = checkFunding(merged, project.currency);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finBusinessProjectFunding.update({ where: { id: fundingId }, data: { ...body, ...rate } });
    await syncConfirmed(tx, id, project.currency);
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'funding.updated', objectType: 'project', objectId: id, details: { label: updated.label, fields: Object.keys(body), ...(body.status && body.status !== funding.status ? { from: funding.status, to: body.status } : {}) } });
    return updated;
  });
}

export async function deleteFunding(prisma, ctx, id, fundingId) {
  const { project, access } = await accessTo(prisma, ctx, id);
  need(access, 'manage');
  const funding = await prisma.finBusinessProjectFunding.findFirst({ where: { id: fundingId, projectId: id } });
  if (!funding) throw new HttpError(404, 'Source not found', { reason: 'fundingNotFound' });
  return prisma.$transaction(async (tx) => {
    await tx.finBusinessProjectFunding.delete({ where: { id: fundingId } });
    await syncConfirmed(tx, id, project.currency);
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'funding.deleted', objectType: 'project', objectId: id, details: { label: funding.label, kind: funding.kind } });
    return { id: fundingId };
  });
}

// ---- expenses (ECR-0376, DEC-018) -------------------------------------------------

export async function addExpense(prisma, ctx, id, body) {
  const { project, access } = await accessTo(prisma, ctx, id);
  need(access, 'contribute');
  if (project.status === 'cancelled') throw new HttpError(409, 'A cancelled project takes no expense', { reason: 'projectCancelled' });
  const rate = assertRate(body, project.currency);
  return prisma.$transaction(async (tx) => {
    const expense = await tx.finBusinessProjectExpense.create({
      data: {
        projectId: id,
        label: body.label,
        supplier: body.supplier ?? null,
        amount: body.amount,
        currency: body.currency,
        ...rate,
        spentAt: body.spentAt,
        // R42, ECR-0181: an order or a contract is committed; an invoice is the cost itself.
        stage: body.stage ?? 'invoiced',
        proofRef: body.proofRef ?? null,
        // Without its proof, an expense is « to justify » (CNV-13).
        status: body.proofRef ? 'submitted' : 'to_justify',
        createdById: ctx.member.userId,
      },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'expense.declared', objectType: 'project', objectId: id, details: { label: body.label } });
    return expense;
  });
}

/**
 * justifier: the proof is given (to_justify or rejected → submitted).
 * valider / refuser: a manager who is NOT the one who declared it.
 * payer: a validated expense is marked paid — declared, validated and paid
 * stay three different facts.
 */
export async function moveExpense(prisma, ctx, id, expenseId, step, body = {}) {
  const { project, access } = await accessTo(prisma, ctx, id);
  const expense = project.expenses.find((e) => e.id === expenseId);
  if (!expense) throw new HttpError(404, 'Expense not found', { reason: 'expenseNotFound' });
  const rules = {
    justifier: { from: ['to_justify', 'rejected'], need: 'contribute' },
    valider: { from: ['submitted'], need: 'manage' },
    refuser: { from: ['submitted'], need: 'manage' },
    payer: { from: ['validated'], need: 'manage' },
    // R42, ECR-0181: the invoice of what was committed arrives (« Affecter facture »).
    facturer: { from: ['to_justify', 'submitted', 'validated'], need: 'contribute' },
  };
  const rule = rules[step];
  need(access, rule.need);
  const stage = expense.stage ?? 'invoiced';
  if (!rule.from.includes(expense.status) || (step === 'payer' && (expense.paidAt || stage !== 'invoiced')) || (step === 'facturer' && stage !== 'committed')) {
    throw new HttpError(409, 'This step does not apply now', { reason: 'invalidTransition', state: expense.status });
  }
  if ((step === 'valider' || step === 'refuser') && expense.createdById === ctx.member.userId) {
    throw new HttpError(409, 'Another person validates what you declared', { reason: 'secondPersonRequired' });
  }
  let data;
  if (step === 'justifier') {
    if (!body.proofRef) throw new HttpError(422, 'Give the proof', { reason: 'proofRequired' });
    data = { status: 'submitted', proofRef: body.proofRef, rejectionNote: null };
  } else if (step === 'valider') data = { status: 'validated', validatedById: ctx.member.userId, validatedAt: new Date() };
  else if (step === 'refuser') data = { status: 'rejected', rejectionNote: body.note ?? null, validatedById: null, validatedAt: null };
  else if (step === 'facturer') {
    // The invoice is a new proof: it is checked again by another person before it counts as a cost.
    if (!body.proofRef) throw new HttpError(422, 'Give the invoice', { reason: 'proofRequired' });
    data = { stage: 'invoiced', status: 'submitted', proofRef: body.proofRef, validatedById: null, validatedAt: null, rejectionNote: null };
  }
  else data = { paidAt: body.paidAt ?? new Date() };

  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessProjectExpense.updateMany({ where: { id: expenseId, status: expense.status, paidAt: expense.paidAt, stage }, data });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'stateChanged' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: `expense.${step}`, objectType: 'project', objectId: id, details: { label: expense.label } });
    return tx.finBusinessProjectExpense.findUnique({ where: { id: expenseId } });
  });
}

// ---- shares (CNV-14) ---------------------------------------------------------------

export async function shareProject(prisma, ctx, id, body) {
  const { access } = await accessTo(prisma, ctx, id);
  need(access, 'manage');
  const member = await prisma.finOrganizationMember.findFirst({ where: { id: body.memberId, businessId: ctx.business.id, status: 'active' } });
  if (!member) throw new HttpError(404, 'Member not found', { reason: 'memberNotFound' });
  return prisma.$transaction(async (tx) => {
    // One share in force per member and project: a new one replaces the old.
    await tx.finBusinessProjectShare.updateMany({ where: { projectId: id, memberId: member.id, revokedAt: null }, data: { revokedAt: new Date() } });
    const share = await tx.finBusinessProjectShare.create({ data: { projectId: id, memberId: member.id, access: body.access, purpose: body.purpose, endsAt: body.endsAt ?? null } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.shared', objectType: 'project', objectId: id, details: { member: member.email, access: body.access } });
    return share;
  });
}

export async function revokeShare(prisma, ctx, id, shareId) {
  const { access } = await accessTo(prisma, ctx, id);
  need(access, 'manage');
  const share = await prisma.finBusinessProjectShare.findFirst({ where: { id: shareId, projectId: id, revokedAt: null } });
  if (!share) throw new HttpError(404, 'Share not found', { reason: 'shareNotFound' });
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessProjectShare.update({ where: { id: shareId }, data: { revokedAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.unshared', objectType: 'project', objectId: id, details: { shareId, memberId: share.memberId, access: share.access, purpose: share.purpose ?? null } });
  });
}

// ---- patrimony (ECR-0372, ECR-0373) ---------------------------------------------------

export async function listPatrimony(prisma, ctx) {
  const holdings = await prisma.finBusinessHolding.findMany({ where: { businessId: ctx.business.id, archivedAt: null }, orderBy: { createdAt: 'asc' }, include: { values: true } });
  return patrimonyView({ holdings, base: ctx.business.currency });
}

const valueData = (body) => ({
  value: body.value,
  valuedAt: body.valuedAt,
  mode: body.mode,
  rate: body.rate ?? null,
  rateDate: body.rate ? body.rateDate : null,
  rateSource: body.rate ? body.rateSource : null,
  proofRef: body.proofRef ?? null,
});

function assertHoldingRate(body) {
  if (body.rate && (!body.rateDate || !body.rateSource)) throw new HttpError(422, 'A rate has its date and source', { reason: 'rateRequired' });
}

export async function createHolding(prisma, ctx, body) {
  assertHoldingRate(body);
  return prisma.$transaction(async (tx) => {
    const holding = await tx.finBusinessHolding.create({
      data: { businessId: ctx.business.id, kind: body.kind, category: body.category, label: body.label, country: body.country, currency: body.currency, values: { create: valueData(body) } },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'holding.created', objectType: 'holding', objectId: holding.id, details: { label: body.label } });
    return holding;
  });
}

/** A new valuation: added, never written over the previous one (ECR-0373). */
export async function addHoldingValue(prisma, ctx, id, body) {
  const holding = await prisma.finBusinessHolding.findFirst({ where: { id, businessId: ctx.business.id, archivedAt: null } });
  if (!holding) throw new HttpError(404, 'Holding not found', { reason: 'holdingNotFound' });
  assertHoldingRate(body);
  return prisma.$transaction(async (tx) => {
    const value = await tx.finBusinessHoldingValue.create({ data: { holdingId: id, ...valueData(body) } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'holding.valued', objectType: 'holding', objectId: id, details: { mode: body.mode } });
    return value;
  });
}
