import { HttpError } from '../utils/httpError.js';
import { IBS_INSTALMENT_SHARE, IBS_RATES, DEFAULT_REGIME_OF_PUBLIC, FISCAL_CODE_OF_REGIME, RETURN_OF_REGIME, STARTUP_LABEL, TAX_OBLIGATIONS, TAX_REGIMES, TAX_RULE_KEYS, OFFICIAL_SOURCES, ORDINAL_OBLIGATIONS, sourceOf } from '../constants/finTaxRules.js';
import { confirmedValue } from './regulatoryParams.service.js';
import { journal } from './finOrganization.service.js';
import { afterCut, cutDate } from './finLedger.service.js';
import { chartOf, statements, trialBalance } from './finLedgerView.js';
import { listAssets } from './finLedgerClose.service.js';
import { registerFigures } from './finRegister.service.js';
import { neutralise } from '../utils/csvSafe.js';
import { IRG_MONTHLY_SCALE } from '../constants/finEmployerRules.js';
import { administrativeProgress } from './finFreshnessMeasures.service.js';

/**
 * The gross IRG of a yearly professional income (centimes), by the annual scale (the monthly scale × 12):
 * 0 % to 240 000, 23 %, 27 %, 30 %, 33 %, 35 %. The référentiel's case (F02): a profit of 1 100 000 DA gives
 * 55 200 + 129 600 + 42 000 = 226 800 DA. No salary abatement (the référentiel: « ne pas appliquer les
 * abattements propres aux salaires »).
 */
export function annualIrgGross(income) {
  let tax = 0;
  let floor = 0;
  for (const band of IRG_MONTHLY_SCALE) {
    const top = band.upTo === null ? Infinity : band.upTo * 12;
    if (income > floor) tax += (Math.min(income, top) - floor) * band.rate;
    floor = top;
  }
  return Math.round(tax);
}

/**
 * R24 (2026-11-30) — the tax side of the books, for the organisation AND its
 * accounting firm (same routes, the firm under a « finance » mandate):
 *   - the regime, declared on the company file (by default from its public);
 *   - the calendar of its declarations for a year, each with its due date and
 *     its state (filed, late, to come), « à vérifier » until the administration
 *     confirms the calendar (FISC-001) and the forms (FISC-002);
 *   - the annual return of its regime, laid out from the validated entries:
 *     the SCF « liasse » for the real regime, the G13 statement of the liberal
 *     professions, the turnover of the G12 / G12 bis for the IFU.
 * No tax is computed (DEC-001): the figures are those of the books, the rates
 * are the administration's to confirm, and every return is a draft to check
 * before it is filed on the DGI's own forms.
 */

export const regimeOf = (business) => business.taxRegime ?? DEFAULT_REGIME_OF_PUBLIC[business.publicKey] ?? null;
const pad = (n) => String(n).padStart(2, '0');
const isoDay = (date) => (date ? new Date(date).toISOString().slice(0, 10) : null);

/**
 * R45-E: the label Startup the organisation declared — obtained on `startupLabelAt`, for 4 years, 6 if renewed —
 * or null. `endsAt` is the last day it runs; `active` whether it runs on `at`.
 */
export function startupLabelOf(business, at = new Date()) {
  if (!business.startupLabelAt) return null;
  const from = new Date(business.startupLabelAt);
  const years = STARTUP_LABEL.years + (business.startupLabelRenewed ? STARTUP_LABEL.renewalYears : 0);
  const end = new Date(Date.UTC(from.getUTCFullYear() + years, from.getUTCMonth(), from.getUTCDate() - 1));
  return { obtenuLe: isoDay(from), renouvele: Boolean(business.startupLabelRenewed), annees: years, finLe: isoDay(end), actif: at >= from && at <= new Date(end.getTime() + 86_400_000 - 1), from, end };
}

/** Whether the label covers the year a declaration is about (its period): the tax on that result is exonerated. */
const labelCovers = (label, period) => {
  if (!label) return false;
  const year = Number(String(period).slice(0, 4));
  return label.from <= new Date(Date.UTC(year, 11, 31)) && label.end >= new Date(Date.UTC(year, 0, 1));
};
const labelView = (label) => (label ? { obtenuLe: label.obtenuLe, renouvele: label.renouvele, annees: label.annees, finLe: label.finLe, actif: label.actif } : null);
const day = (y, m, d) => new Date(Date.UTC(y, m - 1, Math.min(d, new Date(Date.UTC(y, m, 0)).getUTCDate())));

/** The year the activity started (R45: G8, the IFU's first year), or null when it was not given. */
export const startYearOf = (business) => (business?.activityStartedAt ? new Date(business.activityStartedAt).getUTCFullYear() : null);

/**
 * Every occurrence of an obligation for the declared year: { period, dueAt }. `startedAt` is the day the
 * activity started: the G8 is due once, 30 days after it, and the IFU's G12 is not due that first year.
 */
export function occurrences(obligation, year, startedAt = null) {
  const due = obligation.due;
  const start = startedAt ? new Date(startedAt) : null;
  if (obligation.notFirstYear && start && start.getUTCFullYear() === year) return [];
  if (due.kind === 'creation') {
    if (!start || start.getUTCFullYear() !== year) return [];
    return [{ period: String(year), dueAt: new Date(Date.UTC(year, start.getUTCMonth(), start.getUTCDate() + due.days)) }];
  }
  if (due.kind === 'semiannual') return [{ period: `${year}-S1`, dueAt: day(year, 7, due.day) }, { period: `${year}-S2`, dueAt: day(year + 1, 1, due.day) }];
  if (due.kind === 'monthly') return Array.from({ length: 12 }, (_, i) => ({ period: `${year}-${pad(i + 1)}`, dueAt: day(i === 11 ? year + 1 : year, i === 11 ? 1 : i + 2, due.day) }));
  if (due.kind === 'quarterly') return [1, 2, 3, 4].map((q) => ({ period: `${year}-T${q}`, dueAt: day(q === 4 ? year + 1 : year, q === 4 ? 1 : q * 3 + 1, due.day) }));
  return [{ period: String(year), dueAt: day(due.next ? year + 1 : year, due.month, due.day) }];
}

async function hasStaff(prisma, businessId) {
  return (await prisma.finBusinessEmployee.count({ where: { businessId } })) > 0;
}

async function provisional(at) {
  const keys = [];
  for (const key of Object.values(TAX_RULE_KEYS)) if ((await confirmedValue(key, at)) === null) keys.push(key);
  return keys;
}

/**
 * 2026-12-20 (the client: « pour ceux qui sont au réel, ils ont bien une TVA déductible et celle qui est collectée »;
 * référentiel: « TVA nette = TVA exigible collectée − TVA déductible admise », example 38 000 − 19 000 = 19 000): the
 * VAT of each month of the year from the invoices issued (sales: collected; purchases: deductible; credit notes
 * deducted), in the organisation's currency, and what is due on the G50 — a credit carried to the next month.
 * Indicative: the exigibility of services at collection and the exclusions are for the accountant to check.
 */
export async function monthlyVat(prisma, business, year) {
  const docs = await prisma.finBusinessDocument.findMany({
    where: { businessId: business.id, kind: { in: ['sale', 'purchase'] }, currency: business.currency, archivedAt: null, deletedAt: null, issuedAt: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) }, OR: [{ docType: 'invoice', state: 'issued' }, { docType: 'credit_note' }] },
    select: { kind: true, docType: true, issuedAt: true, taxAmount: true },
  });
  const months = Array.from({ length: 12 }, (_, i) => ({ mois: `${year}-${String(i + 1).padStart(2, '0')}`, collectee: 0, deductible: 0 }));
  for (const d of docs) {
    const sign = d.docType === 'credit_note' ? -1 : 1;
    const m = months[new Date(d.issuedAt).getUTCMonth()];
    m[d.kind === 'sale' ? 'collectee' : 'deductible'] += sign * (d.taxAmount ?? 0);
  }
  let carried = 0;
  for (const m of months) {
    m.creditReporte = carried;
    const net = m.collectee - m.deductible - carried;
    m.aPayer = Math.max(0, net);
    carried = Math.max(0, -net);
    m.creditFin = carried;
  }
  return { mois: months, totaux: { collectee: months.reduce((s, m) => s + m.collectee, 0), deductible: months.reduce((s, m) => s + m.deductible, 0), aPayer: months.reduce((s, m) => s + m.aPayer, 0), creditFin: carried } };
}

/** The tax calendar of a year (ECR-0013, ECR-0027): what, which form, by when, done or not. */
export async function taxCalendar(prisma, ctx, { year } = {}) {
  const y = Number(year) || new Date().getUTCFullYear();
  const regime = regimeOf(ctx.business);
  const staff = await hasStaff(prisma, ctx.business.id);
  const filings = await prisma.finTaxFiling.findMany({ where: { businessId: ctx.business.id } });
  const filed = new Map(filings.map((f) => [`${f.obligation}|${f.period}`, f]));
  const today = new Date();
  const joined = new Date(ctx.business.createdAt ?? 0);
  const label = startupLabelOf(ctx.business, today);
  const rows = regime
    ? TAX_OBLIGATIONS.filter((o) => o.regimes.includes(regime) && (!o.employer || staff)).flatMap((o) =>
        occurrences(o, y, ctx.business.activityStartedAt).map(({ period, dueAt }) => {
          const done = filed.get(`${o.key}|${period}`) ?? null;
          return {
            obligation: o.key,
            form: o.form,
            // TST-00073: where it is filed or read.
            source: { organisme: sourceOf(o.key), url: OFFICIAL_SOURCES[sourceOf(o.key)] },
            // R45: an instalment chosen by the person (IFU in three payments), a tax due only if liable (training).
            optionnel: Boolean(o.optional),
            siAssujetti: Boolean(o.conditional),
            period,
            dueAt,
            // Due before the organisation came to FINCLUDIA: maybe filed already, never « late ».
            status: done ? 'filed' : dueAt < joined ? 'past' : dueAt < today ? 'late' : 'upcoming',
            // R45-E: the tax on the result of a year the label covers is not paid; the declaration is still filed.
            exonere: Boolean(o.onResult) && labelCovers(label, period),
            // MI-11: the micro-importer's IFU is paid at customs; its G n°12 rows stay open as a check, never a
            // second tax and never an automatic exemption.
            aVerifier: ctx.business.publicKey === 'PUB-08' && ['G12', 'G12BIS', 'IFU-FR2', 'IFU-FR3'].includes(o.key),
            filing: done ? { id: done.id, filedAt: done.filedAt, reference: done.reference, note: done.note } : null,
          };
        }),
      )
    : [];
  rows.sort((a, b) => a.dueAt - b.dueAt || a.obligation.localeCompare(b.obligation));
  const toVerify = await provisional(today);
  return {
    annee: y,
    regime,
    regimeDeclare: ctx.business.taxRegime ?? null,
    regimes: TAX_REGIMES,
    // R45-E: the code of the référentiel the regime refers to (F01 IFU, F02 BNC, F04 real), and the label Startup.
    // 2026-12-20 (the client): an auto-entrepreneur reads its own regime (0.5 %, 10 000 DA, 5 M DA, CASNOS flat
    // rate), never the general IFU; the label Startup is shown only to a startup (or where one was entered).
    codeReferentiel: regime ? (ctx.business.publicKey === 'PUB-02' && regime === 'ifu' ? 'F01AE' : FISCAL_CODE_OF_REGIME[regime]) : null,
    autoEntrepreneur: ctx.business.publicKey === 'PUB-02',
    activiteIbs: ctx.business.ibsActivity ?? null,
    // The VAT of the months at the real regime (the BNC reads its VAT on collection in its register; none under the IFU).
    tvaMensuelle: ['reel', 'irg'].includes(regime) ? await monthlyVat(prisma, ctx.business, y) : null,
    labelApplicable: ctx.business.publicKey === 'PUB-04' || Boolean(label),
    // R45: the day the activity started (the G8, the IFU's first year); null until declared.
    debutActivite: isoDay(ctx.business.activityStartedAt),
    labelStartup: labelView(label),
    salaries: staff,
    echeances: rows,
    // TST-00093: the official sites to prepare the declarations — the tax office, the social fund of the self-employed
    // (CASNOS: IFU, BNC and the auto-entrepreneur), the employees' fund (CNAS) when there is staff.
    // TST-00087: a liberal profession's obligations to its order — not taxes, never in the deadlines above.
    obligationsOrdinales: ctx.business.publicKey === 'PUB-01' ? ORDINAL_OBLIGATIONS.map((cle) => ({ cle, nature: 'ordinale', regle: 'default' })) : [],
    sourcesOfficielles: [
      { organisme: 'dgi', url: OFFICIAL_SOURCES.dgi },
      ...(['ifu', 'bnc'].includes(regime) ? [{ organisme: 'casnos', url: OFFICIAL_SOURCES.casnos }] : []),
      ...(staff ? [{ organisme: 'cnas', url: OFFICIAL_SOURCES.cnas }] : []),
    ],
    prochaine: rows.find((r) => r.status !== 'filed' && r.dueAt >= today) ?? null,
    enRetard: rows.filter((r) => r.status === 'late' && !r.aVerifier).length,
    // R61-4 (CAL-0079): declarations filed over declarations due by today. An instalment the person chose, a tax due
    // only if liable and a deadline before the organisation joined are not counted as due unless filed.
    progression: (() => {
      const due = rows.filter((r) => !r.optionnel && (r.status === 'filed' || (r.status === 'late' && !r.siAssujetti)));
      return administrativeProgress(due.filter((r) => r.status === 'filed').length, due.length);
    })(),
    aVerifier: toVerify.length > 0,
    reglesAVerifier: toVerify,
  };
}

/** The organisation declares its regime (the holder, or the firm under mandate). */
export async function setRegime(prisma, ctx, { regime, ibsActivity }) {
  const data = { taxRegime: regime, ...(ibsActivity !== undefined ? { ibsActivity } : {}) };
  const business = await prisma.finBusiness.update({ where: { id: ctx.business.id }, data });
  await journal(prisma, { businessId: business.id, actorId: ctx.member.userId, action: 'tax.regime', objectType: 'business', objectId: business.id, details: { regime, ibsActivity: business.ibsActivity } });
  return { regime: regimeOf(business), regimeDeclare: business.taxRegime, activiteIbs: business.ibsActivity };
}

/** R45-E: the organisation declares its label Startup (the day obtained, renewed or not), or removes it (null). */
export async function setStartupLabel(prisma, ctx, { obtainedAt, renewed }) {
  const data = obtainedAt ? { startupLabelAt: new Date(`${obtainedAt}T00:00:00.000Z`), startupLabelRenewed: Boolean(renewed) } : { startupLabelAt: null, startupLabelRenewed: false };
  const business = await prisma.finBusiness.update({ where: { id: ctx.business.id }, data });
  await journal(prisma, { businessId: business.id, actorId: ctx.member.userId, action: 'tax.label', objectType: 'business', objectId: business.id, details: { obtainedAt: obtainedAt ?? null, renewed: data.startupLabelRenewed } });
  return { labelStartup: labelView(startupLabelOf(business)) };
}

/** R45: the organisation declares the day its activity started (the legal trigger of the G8), or removes it. */
export async function setActivityStart(prisma, ctx, { startedAt }) {
  const business = await prisma.finBusiness.update({ where: { id: ctx.business.id }, data: { activityStartedAt: startedAt ? new Date(`${startedAt}T00:00:00.000Z`) : null } });
  await journal(prisma, { businessId: business.id, actorId: ctx.member.userId, action: 'tax.start', objectType: 'business', objectId: business.id, details: { startedAt: startedAt ?? null } });
  return { debutActivite: isoDay(business.activityStartedAt) };
}

/** A declaration of the calendar marked as filed (with its reference), or unmarked. */
export async function markFiled(prisma, ctx, { obligation, period, filedAt, reference, note }) {
  const regime = regimeOf(ctx.business);
  const rule = TAX_OBLIGATIONS.find((o) => o.key === obligation);
  if (!rule || !regime || !rule.regimes.includes(regime)) throw new HttpError(422, 'Not a declaration of this regime', { reason: 'obligationUnknown' });
  const year = Number(period.slice(0, 4));
  if (!occurrences(rule, year, ctx.business.activityStartedAt).some((o) => o.period === period)) throw new HttpError(422, 'Not a period of this declaration', { reason: 'periodInvalid' });
  const data = { filedAt: filedAt ? new Date(filedAt) : new Date(), reference: reference ?? null, note: note ?? null, byUserId: ctx.member.userId };
  const row = await prisma.finTaxFiling.upsert({
    where: { businessId_obligation_period: { businessId: ctx.business.id, obligation, period } },
    update: data,
    create: { businessId: ctx.business.id, obligation, period, ...data },
  });
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'tax.filed', objectType: 'tax', objectId: row.id, details: { obligation, period, reference: row.reference } });
  return row;
}

export async function unmarkFiled(prisma, ctx, id) {
  const row = await prisma.finTaxFiling.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!row) throw new HttpError(404, 'Not found');
  await prisma.finTaxFiling.delete({ where: { id } });
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'tax.unfiled', objectType: 'tax', objectId: id, details: { obligation: row.obligation, period: row.period } });
  return { ok: true };
}

// ---- the annual return, from the books ------------------------------------------------------

const sumOf = (rows, prefixes, side) => rows.filter((r) => prefixes.some((p) => r.code.startsWith(p))).reduce((s, r) => s + (side === 'debit' ? r.debit - r.credit : r.credit - r.debit), 0);
const detail = (rows, prefixes, side) =>
  rows
    .filter((r) => prefixes.some((p) => r.code.startsWith(p)))
    .map((r) => ({ compte: r.code, libelle: r.label, montant: side === 'debit' ? r.debit - r.credit : r.credit - r.debit }))
    .filter((r) => r.montant !== 0);

/**
 * The annual return of the regime for `year`, from the validated entries of
 * that year (the movements) and the balances at its end (the balance sheet).
 */
export async function annualReturn(prisma, ctx, { year } = {}) {
  const y = Number(year) || new Date().getUTCFullYear() - 1;
  const regime = regimeOf(ctx.business);
  const from = new Date(Date.UTC(y, 0, 1));
  const to = new Date(Date.UTC(y, 11, 31, 23, 59, 59));
  const [own, entries] = await Promise.all([
    prisma.finLedgerAccount.findMany({ where: { businessId: ctx.business.id } }),
    prisma.finLedgerEntry.findMany({ where: { businessId: ctx.business.id, status: 'validated' }, include: { lines: true } }),
  ]);
  const chart = chartOf(own);
  // The opening entry (AN) of the year carries the balances, not movements of the year.
  const movements = entries.filter((e) => e.journal !== 'AN');
  const year_ = trialBalance(movements, { from, to }, chart).comptes;
  const cut = await cutDate(prisma, ctx.business.id, to);
  const states = statements(trialBalance(afterCut(entries, cut), { to }, chart));
  const kind = regime ? RETURN_OF_REGIME[regime] : null;
  const booked = entries.some((e) => new Date(e.date) >= from && new Date(e.date) <= to);
  // 2026-12-19: an organisation that keeps no accounts (C01: the register of receipts and expenses — auto-entrepreneur,
  // IFU micro-enterprise, liberal profession) declares from its register, not from ledger accounts it does not have.
  const reg = !booked && (kind === 'g12' || kind === 'g13') ? await registerFigures(prisma, ctx.business, y) : null;
  const base = {
    annee: y,
    regime,
    modele: kind,
    source: reg ? 'registre' : 'comptabilite',
    vide: reg ? reg.vide : !booked,
    aVerifier: (await provisional(new Date())).length > 0,
    devise: ctx.business.currency,
  };
  if (kind === 'g12' && reg) {
    return { ...base, tableaux: { chiffreAffaires: { realise: reg.chiffreAffaires.facture, anneePrecedente: reg.chiffreAffaires.anneePrecedente, encaisse: reg.chiffreAffaires.encaisse, detail: [] } }, ifu: reg.ifu, seuil: reg.seuil, nonEncaissees: reg.nonEncaissees };
  }
  if (kind === 'g13' && reg) {
    // BNC: the receipts collected less the expenses paid in the year, both excluding tax (2026-12-20, the client); the
    // VAT collected and the VAT deductible are shown apart: they are owed to (or by) the State, not income or cost.
    // The depreciation of the year of the fixed assets in the register is an admitted expense (référentiel F02:
    // « dépenses admises 600 000, amortissements admis 100 000 : bénéfice 1 100 000 »).
    const assets = await listAssets(prisma, ctx, { year: y });
    const amortissements = assets.immobilisations.reduce((s, a) => s + (a.dotation || 0), 0);
    const groups = [{ rubrique: 'depensesPayees', montant: reg.horsTaxe.depenses }, { rubrique: 'amortissements', montant: amortissements }];
    const spent = reg.horsTaxe.depenses + amortissements;
    const benefice = reg.horsTaxe.recettes - spent;
    const irgBrut = annualIrgGross(Math.max(0, benefice));
    return { ...base, tableaux: { recettes: { total: reg.horsTaxe.recettes, detail: [] }, depenses: { total: spent, rubriques: groups }, resultat: { beneficeNet: benefice, irgBrut, minimumIrg: 1_000_000 }, tva: reg.tva } };
  }
  if (kind === 'g12') {
    const turnover = sumOf(year_, ['70'], 'credit');
    const before = trialBalance(movements, { from: new Date(Date.UTC(y - 1, 0, 1)), to: new Date(Date.UTC(y - 1, 11, 31, 23, 59, 59)) }, chart).comptes;
    return { ...base, tableaux: { chiffreAffaires: { realise: turnover, anneePrecedente: sumOf(before, ['70'], 'credit'), detail: detail(year_, ['70'], 'credit') } } };
  }
  if (kind === 'g13') {
    const receipts = sumOf(year_, ['70', '75', '76', '77'], 'credit');
    const groups = [
      ['achats', ['60']],
      ['servicesExterieurs', ['61', '62']],
      ['personnel', ['63']],
      ['impotsTaxes', ['64']],
      ['autresCharges', ['65', '67']],
      ['chargesFinancieres', ['66']],
      ['dotations', ['68']],
    ].map(([key, prefixes]) => ({ rubrique: key, montant: sumOf(year_, prefixes, 'debit') }));
    const spent = groups.reduce((s, g) => s + g.montant, 0);
    return { ...base, tableaux: { recettes: { total: receipts, detail: detail(year_, ['70', '75', '76', '77'], 'credit') }, depenses: { total: spent, rubriques: groups }, resultat: { beneficeNet: receipts - spent } } };
  }
  if (kind === 'liasse') {
    const assets = await listAssets(prisma, ctx, { year: y });
    // Stocks: the balance at the end of the year, and its change by the movements of the
    // year (the opening entry excluded): the start is the end minus the change.
    const closing = trialBalance(afterCut(entries, cut), { to }, chart).comptes.filter((r) => r.code.startsWith('3'));
    const change = new Map(year_.filter((r) => r.code.startsWith('3')).map((r) => [r.code, r.debit - r.credit]));
    return {
      ...base,
      tableaux: {
        bilanActif: states.bilan.actif,
        bilanPassif: states.bilan.passif,
        ecartBilan: states.bilan.ecart,
        compteResultat: states.resultat,
        stocks: {
          lignes: closing.map((r) => ({ compte: r.code, libelle: r.label, initial: r.closing - (change.get(r.code) ?? 0), final: r.closing, variation: change.get(r.code) ?? 0 })),
        },
        personnelImpots: { personnel: detail(year_, ['63'], 'debit'), impotsTaxes: detail(year_, ['64'], 'debit') },
        immobilisations: { lignes: assets.immobilisations.map((a) => ({ libelle: a.label, compte: a.account, acquisition: a.acquiredAt, cout: a.cost, dotation: a.dotation, cumul: a.cumul, valeurNette: a.valeurNette })), totaux: assets.totaux },
        resultatFiscal: { resultatComptable: states.resultat.resultat, reintegrations: null, deductions: null },
        ibs: ibsOf(states.resultat.avantImpots, ctx.business.ibsActivity),
      },
    };
  }
  return { ...base, tableaux: null };
}

/**
 * 2026-12-20 — the indicative IBS (référentiel F04): the result before tax × the rate of the declared activity (19,
 * 23 or 26 %); each of the three instalments of the next year is 30 % of it. The fiscal reintegrations and
 * deductions are not known here: the base is the accounting result, said so on screen. No activity declared: no
 * rate is chosen in the person's place (« ne pas choisir le taux le plus favorable »).
 */
export function ibsOf(resultBeforeTax, activity) {
  const rate = IBS_RATES[activity] ?? null;
  const base = Math.max(0, resultBeforeTax ?? 0);
  if (rate === null) return { activite: null, taux: null, base, montant: null, acompte: null };
  const montant = Math.round(base * rate);
  return { activite: activity, taux: rate, base, montant, acompte: Math.round(montant * IBS_INSTALMENT_SHARE) };
}

/** The annual return as a CSV file (one line per figure), for the accountant's own tools. */
export function returnCsv(ret) {
  const lines = [['tableau', 'rubrique', 'montant']];
  const push = (table, key, amount) => lines.push([table, key, amount === null || amount === undefined ? '' : (amount / 100).toFixed(2)]);
  const walk = (table, value) => {
    if (value === null || value === undefined) return;
    if (typeof value === 'string') return; // a code (the IBS activity), not an amount
    if (typeof value === 'number') return push(table, '', value);
    if (Array.isArray(value)) return value.forEach((row) => push(table, row.compte ?? row.rubrique ?? row.libelle ?? '', row.montant ?? row.variation ?? row.valeurNette ?? null));
    for (const [key, v] of Object.entries(value)) {
      if (key === 'taux') continue; // a rate, not an amount
      if (typeof v === 'number' || v === null) push(table, key, v);
      else walk(`${table}.${key}`, v);
    }
  };
  for (const [table, value] of Object.entries(ret.tableaux ?? {})) walk(table, value);
  const cell = (v) => { const s = neutralise(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return `${lines.map((row) => row.map(cell).join(';')).join('\n')}\n`;
}
