import { BALANCE_ASSETS, BALANCE_LIABILITIES, INCOME_STATEMENT } from '../constants/scfStatements.js';
import { afterCut, cutDate } from './finLedger.service.js';
import { chartOf, trialBalance } from './finLedgerView.js';
import { DIRECT_LINES, annexTables, directCashFlows, incomeByFunction } from './finLedgerOfficialMore.js';

/**
 * R45-D (2026-12-15) — the financial statements in the models the State published (arrêté du 26 juillet 2008, JO
 * n° 19 du 25 mars 2009): EF01 Bilan actif (gross, depreciation and impairment, net), EF02 Bilan passif, EF03
 * Compte de résultat par nature, for a calendar year N and the year before (« comparatifs N−1 », loi 07-11 art.
 * 25–29), from the validated entries, with the correspondences the text publishes (constants/scfStatements.js).
 * Presented, never certified; the accounts no line takes up are listed, so nothing disappears silently.
 * Amounts in centimes.
 */

const matches = (code, rule) => rule.prefixes.some((p) => code.startsWith(p)) && !rule.excluded.some((p) => code.startsWith(p));
const sided = (row, rule) => rule.side === null || (rule.side === 'debit' ? row.closing > 0 : row.closing < 0);

/** The rows of the balance a set of rules takes (each row once), and their sum of balances (debit positive). */
function take(rows, rules, used) {
  let sum = 0;
  for (const row of rows) {
    if (!rules.some((rule) => matches(row.code, rule) && sided(row, rule))) continue;
    sum += row.closing;
    used.add(row.code);
  }
  return sum;
}

const sumOf = (values, keys) => keys.reduce((total, key) => total + (values[key] ?? 0), 0);

/** EF01 and EF02 from the balance at the end of the year. */
function balanceSheet(balance) {
  const rows = balance.comptes.filter((row) => Math.round(row.closing) !== 0);
  const used = new Set();
  const assets = {};
  const lines = { actif: [], passif: [] };
  // The lines first, then the subtotals and totals (a subtotal is printed above its lines).
  for (const line of BALANCE_ASSETS.filter((l) => !l.kind)) {
    const brut = take(rows, line.gross, used);
    // Depreciation and impairment are credit balances; shown as a positive deduction.
    const amort = line.amort ? -take(rows, line.amort, used) : 0;
    assets[line.key] = { brut, amort, net: brut - amort };
  }
  for (const line of BALANCE_ASSETS.filter((l) => l.kind && l.kind !== 'heading')) {
    const brut = line.of.reduce((total, key) => total + assets[key].brut, 0);
    const net = line.of.reduce((total, key) => total + assets[key].net, 0);
    assets[line.key] = { brut, amort: brut - net, net };
  }
  const NATURE = { subtotal: 'sous-total', total: 'total', grandTotal: 'total-general' };
  for (const line of BALANCE_ASSETS) {
    if (line.kind === 'heading') lines.actif.push({ cle: line.key, nature: 'titre' });
    else lines.actif.push({ cle: line.key, nature: line.kind ? NATURE[line.kind] : 'ligne', niveau: line.level ?? 1, brut: assets[line.key].brut, amortissements: assets[line.key].amort, net: assets[line.key].net });
  }
  // Classes 6 and 7 not yet carried to account 12 (the year not closed): the result of the year.
  const openResult = -rows.filter((row) => /^[67]/.test(row.code)).reduce((total, row) => total + row.closing, 0);
  const liabilities = {};
  for (const line of BALANCE_LIABILITIES) {
    if (line.kind === 'heading') {
      lines.passif.push({ cle: line.key, nature: 'titre' });
      continue;
    }
    if (line.kind) {
      liabilities[line.key] = sumOf(liabilities, line.of);
      lines.passif.push({ cle: line.key, nature: line.kind === 'total' ? 'total' : 'total-general', montant: liabilities[line.key] });
      continue;
    }
    const amount = -take(rows, line.rules, used) + (line.withOpenResult ? openResult : 0);
    liabilities[line.key] = amount;
    lines.passif.push({ cle: line.key, nature: 'ligne', montant: amount });
  }
  const notTaken = rows.filter((row) => /^[1-5]/.test(row.code) && !used.has(row.code)).map((row) => ({ compte: row.code, libelle: row.label, solde: row.closing }));
  return { lines, totalActif: assets.totalActif.net, totalPassif: liabilities.totalPassif, notTaken };
}

/** EF03 from the movements of classes 6 and 7 during the year. */
function incomeStatement(balance) {
  const rows = balance.comptes;
  const values = {};
  const used = new Set();
  const lines = [];
  for (const line of INCOME_STATEMENT) {
    if (line.formula) {
      values[line.key] = line.formula.reduce((total, [op, key]) => total + (op === '+' ? values[key] : -values[key]), 0);
      lines.push({ cle: line.key, nature: line.kind === 'info' ? 'info' : line.kind === 'grandTotal' ? 'total-general' : 'total', montant: values[line.key] });
      continue;
    }
    // The movements of the year (debit − credit), not the opening balance.
    const net = rows.filter((row) => line.accounts.some((p) => row.code.startsWith(p))).reduce((total, row) => {
      used.add(row.code);
      return total + row.debit - row.credit;
    }, 0);
    values[line.key] = line.sign === 'credit' ? -net : net;
    lines.push({ cle: line.key, nature: 'ligne', montant: values[line.key] });
  }
  const notTaken = rows.filter((row) => /^[67]/.test(row.code) && !used.has(row.code) && Math.round(row.debit - row.credit) !== 0).map((row) => ({ compte: row.code, libelle: row.label, solde: row.debit - row.credit }));
  return { lines, result: values.X, notTaken };
}

// ---- R45 (2026-12-15): EF06 cash flows (indirect method) and EF07 changes in equity ----------------------------
// From the balance of the year (opening = end of N−1, movements of N, closing = end of N). The model of the arrêté
// (p. 32 and 33); the classifications below are FINCLUDIA's convention, written here so they can be checked:
//   - treasury: 50 (except 509), 51 to 54, debit or credit (the bank overdrafts reduce it);
//   - acquisitions without TVA (the deductible TVA stays in the working capital), less the change of 404/405;
//   - disposals: gross value out, less the depreciation reversed, plus the gain (752), less the loss (652);
//   - a class 4 account is a receivable when its balance is a debit (else, at its opening), otherwise a debt;
//   - the dividends paid are the debits of 457; the capital, the changes of 101, 103, 104, 108, 109.
// What these conventions do not explain shows as a gap with the real change of the treasury, never hidden.
const pick = (rows, prefixes, excluded = []) => rows.filter((row) => prefixes.some((p) => row.code.startsWith(p)) && !excluded.some((p) => row.code.startsWith(p)));
const change = (rows, prefixes, excluded) => pick(rows, prefixes, excluded).reduce((total, row) => total + row.closing - row.opening, 0);
const debits = (rows, prefixes, excluded) => pick(rows, prefixes, excluded).reduce((total, row) => total + row.debit, 0);
const credits = (rows, prefixes, excluded) => pick(rows, prefixes, excluded).reduce((total, row) => total + row.credit, 0);
const net = (rows, prefixes) => pick(rows, prefixes).reduce((total, row) => total + row.debit - row.credit, 0);
const TREASURY = [['50', '51', '52', '53', '54'], ['509']];
const FIXED = [['20', '21', '22', '23', '24', '25', '26', '27'], []];
const CURRENT_OUT = ['404', '405', '457', '49'];

function cashFlows(rows, result) {
  const working = pick(rows, ['4'], CURRENT_OUT);
  const isReceivable = (row) => (Math.round(row.closing) !== 0 ? row.closing > 0 : row.opening > 0);
  const gain = -net(rows, ['752']);
  const loss = net(rows, ['652']);
  const v = {};
  v.resultat = result;
  // Charges with no cash: depreciation and provisions of the year, less their reversals.
  v.amortissements = net(rows, ['68']) + net(rows, ['78']);
  v.impotsDifferes = -change(rows, ['133', '134']);
  v.stocks = -change(rows, ['30', '31', '32', '33', '34', '35', '36', '37', '38']);
  v.creances = -working.filter(isReceivable).reduce((total, row) => total + row.closing - row.opening, 0);
  v.dettes = -working.filter((row) => !isReceivable(row)).reduce((total, row) => total + row.closing - row.opening, 0);
  v.plusMoinsValues = loss - gain;
  v.A = v.resultat + v.amortissements + v.impotsDifferes + v.stocks + v.creances + v.dettes + v.plusMoinsValues;
  v.acquisitions = -debits(rows, ...FIXED) - change(rows, ['404', '405']);
  v.cessions = credits(rows, ...FIXED) - debits(rows, ['28']) + gain - loss;
  v.B = v.acquisitions + v.cessions;
  v.dividendes = -debits(rows, ['457']);
  v.augmentationCapital = -change(rows, ['101', '103', '104', '108', '109']);
  v.emissionEmprunts = credits(rows, ['16', '17']);
  v.remboursementEmprunts = -debits(rows, ['16', '17']);
  v.C = v.dividendes + v.augmentationCapital + v.emissionEmprunts + v.remboursementEmprunts;
  v.variation = v.A + v.B + v.C;
  v.ouverture = pick(rows, ...TREASURY).reduce((total, row) => total + row.opening, 0);
  v.cloture = pick(rows, ...TREASURY).reduce((total, row) => total + row.closing, 0);
  v.variationReelle = v.cloture - v.ouverture;
  return v;
}

const CASH_FLOW_LINES = [
  ['operationnelles', 'titre'],
  ['resultat'],
  ['ajustements', 'titre'],
  ['amortissements', 'ligne', 2],
  ['impotsDifferes', 'ligne', 2],
  ['stocks', 'ligne', 2],
  ['creances', 'ligne', 2],
  ['dettes', 'ligne', 2],
  ['plusMoinsValues', 'ligne', 2],
  ['A', 'total'],
  ['investissement', 'titre'],
  ['acquisitions'],
  ['cessions'],
  ['B', 'total'],
  ['financement', 'titre'],
  ['dividendes'],
  ['augmentationCapital'],
  ['emissionEmprunts'],
  ['remboursementEmprunts'],
  ['C', 'total'],
  ['variation', 'total-general'],
  ['ouverture'],
  ['cloture'],
  ['variationReelle', 'total'],
];

// EF07: the columns of the model and their accounts (credit balances positive); the result not yet carried to
// account 12 (classes 6 and 7) belongs to « réserves et résultat », as on the balance sheet.
const EQUITY_COLUMNS = { capital: ['101', '108', '109'], prime: ['103'], ecartEvaluation: ['104'], ecartReevaluation: ['105'], reserves: ['106', '107', '11', '12'] };

function equityChanges(rows, result) {
  const balance = (prefixes, field) => -pick(rows, prefixes).reduce((total, row) => total + row[field], 0);
  const open = (field) => balance(['6', '7'], field);
  const column = (key) => {
    const opening = balance(EQUITY_COLUMNS[key], 'opening') + (key === 'reserves' ? open('opening') : 0);
    const closing = balance(EQUITY_COLUMNS[key], 'closing') + (key === 'reserves' ? open('closing') : 0);
    const moves = {
      reevaluation: key === 'ecartReevaluation' ? closing - opening : 0,
      dividendes: key === 'reserves' ? -credits(rows, ['457']) : 0,
      augmentationCapital: key === 'capital' || key === 'prime' ? closing - opening : 0,
      resultat: key === 'reserves' ? result : 0,
    };
    moves.autres = closing - opening - Object.values(moves).reduce((total, n) => total + n, 0);
    return { ouverture: opening, ...moves, cloture: closing };
  };
  const columns = Object.fromEntries(Object.keys(EQUITY_COLUMNS).map((key) => [key, column(key)]));
  const rowKeys = ['ouverture', 'reevaluation', 'dividendes', 'augmentationCapital', 'resultat', 'autres', 'cloture'];
  return rowKeys.map((key) => {
    const values = Object.fromEntries(Object.keys(EQUITY_COLUMNS).map((c) => [c, columns[c][key]]));
    return { cle: key, nature: key === 'cloture' || key === 'ouverture' ? 'total' : 'ligne', ...values, total: Object.values(values).reduce((total, n) => total + n, 0) };
  });
}

async function yearOf(prisma, businessId, entries, chart, year) {
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
  const validated = afterCut(entries.filter((e) => e.status === 'validated' && new Date(e.date) <= end), await cutDate(prisma, businessId, end.toISOString()));
  const sheet = balanceSheet(trialBalance(validated, { to: end.toISOString() }, chart));
  const movements = trialBalance(validated, { from: start.toISOString(), to: end.toISOString() }, chart);
  const income = incomeStatement(movements);
  const flows = cashFlows(movements.comptes, income.result);
  // test.txt C3: EF04, EF05 and the annex, from the same entries.
  const byFunction = incomeByFunction(movements);
  const direct = directCashFlows(validated, { from: start, to: end }, flows.ouverture, flows.cloture);
  return { sheet, income, flows, byFunction, direct, annex: annexTables(movements), equity: equityChanges(movements.comptes, income.result), empty: !validated.some((e) => new Date(e.date) >= start) };
}

/** Pairs the lines of N and N−1 (same models, same order). */
const pair = (now, before, fields) => now.map((line, i) => ({ ...line, ...Object.fromEntries(fields.map((f) => [`${f}N1`, before[i][f] ?? null])) }));

export async function officialStatements(prisma, ctx, { year } = {}) {
  const y = Number(year) || new Date().getUTCFullYear();
  const businessId = ctx.business.id;
  const [own, entries] = await Promise.all([
    prisma.finLedgerAccount.findMany({ where: { businessId } }),
    prisma.finLedgerEntry.findMany({ where: { businessId }, include: { lines: true } }),
  ]);
  const chart = chartOf(own);
  const [n, n1] = [await yearOf(prisma, businessId, entries, chart, y), await yearOf(prisma, businessId, entries, chart, y - 1)];
  return {
    annee: y,
    source: 'Arrêté du 26 juillet 2008, JO n° 19 du 25 mars 2009, p. 24 à 30',
    vide: n.empty,
    bilanActif: pair(n.sheet.lines.actif, n1.sheet.lines.actif, ['brut', 'amortissements', 'net']).map(({ brutN1, amortissementsN1, ...line }) => line),
    bilanPassif: pair(n.sheet.lines.passif, n1.sheet.lines.passif, ['montant']),
    compteResultat: pair(n.income.lines, n1.income.lines, ['montant']),
    // R45: EF06 (indirect method) and EF07 (the movements of N−1, then those of N, as in the model).
    fluxTresorerie: CASH_FLOW_LINES.map(([key, nature = 'ligne', level = 1]) =>
      nature === 'titre' ? { cle: key, nature } : { cle: key, nature, niveau: level, montant: n.flows[key], montantN1: n1.flows[key] },
    ),
    variationCapitaux: { n1: n1.equity, n: n.equity },
    // test.txt C3: EF04 (by function), EF05 (direct method), the annex tables of year N.
    compteResultatFonction: pair(n.byFunction.lines, n1.byFunction.lines, ['montant']),
    fluxTresorerieDirect: DIRECT_LINES.map(([key, nature = 'ligne']) => (nature === 'titre' ? { cle: key, nature } : { cle: key, nature, montant: n.direct.values[key], montantN1: n1.direct.values[key] })),
    annexe: n.annex,
    controles: {
      totalActif: n.sheet.totalActif,
      totalPassif: n.sheet.totalPassif,
      ecart: n.sheet.totalActif - n.sheet.totalPassif,
      resultat: n.income.result,
      comptesNonRepris: [...n.sheet.notTaken, ...n.income.notTaken],
      // R45: the change the flows explain against the real change of the treasury; the equity of EF07 against EF02.
      ecartTresorerie: n.flows.variationReelle - n.flows.variation,
      ecartCapitaux: n.equity.find((l) => l.cle === 'cloture').total - (n.sheet.lines.passif.find((l) => l.cle === 'totalI')?.montant ?? 0),
      // test.txt C3: the same result by function as by nature; the direct method explains the treasury.
      ecartFonction: n.byFunction.result - n.income.result,
      ecartTresorerieDirecte: n.direct.values.variationReelle - n.direct.values.variation,
      comptesNonClasses: n.direct.others,
    },
  };
}
