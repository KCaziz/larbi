/**
 * test.txt C3 (2026-12-16) — the statements the books can also give, beside EF01 to EF03, EF06 and EF07 (R45-D):
 *   - EF04, the income statement by function (arrêté du 26 juillet 2008, B p. 27);
 *   - EF05, the cash flows by the direct method (B p. 31);
 *   - the annex tables AN01 to AN06 (B p. 37–38).
 * Each is built from the validated entries; each convention FINCLUDIA had to choose is written below, shown on the
 * screen, and checked against the statements by nature (same result, same change of treasury). Amounts in centimes.
 */

const starts = (code, prefixes) => prefixes.some((p) => code.startsWith(p));
const within = (code, prefixes, excluded = []) => starts(code, prefixes) && !starts(code, excluded);

// ---- EF04 — by function ----------------------------------------------------------------------------------------
// « L'affectation par fonction dépend de l'organisation de l'entité » (the model's own note). FINCLUDIA's convention,
// for an entity that keeps its books by nature:
//   - cost of sales: the purchases consumed (60), less the production stored (72) and capitalised (73);
//   - commercial costs: advertising and public relations (623);
//   - administrative charges: the other external services (61, 62 except 623), personnel (63), taxes (64), the
//     depreciation and provisions (68);
//   - other operating income: subsidies (74), other income (75), reversals (78); other operating charges: 65.
// The detail by nature the model asks for (personnel, depreciation) is given below the operating result.
const FUNCTION_LINES = [
  ['chiffreAffaires', 'ligne', (m) => m.credit(['70'])],
  ['coutVentes', 'ligne', (m) => m.debit(['60']) - m.credit(['72']) - m.credit(['73'])],
  ['margeBrute', 'total', (v) => v.chiffreAffaires - v.coutVentes],
  ['autresProduits', 'ligne', (m) => m.credit(['74', '75', '78'])],
  ['coutsCommerciaux', 'ligne', (m) => m.debit(['623'])],
  ['chargesAdministratives', 'ligne', (m) => m.debit(['61', '62', '63', '64', '68'], ['623'])],
  ['autresCharges', 'ligne', (m) => m.debit(['65'])],
  ['resultatOperationnel', 'total', (v) => v.margeBrute + v.autresProduits - v.coutsCommerciaux - v.chargesAdministratives - v.autresCharges],
  ['dontPersonnel', 'info', (m) => m.debit(['63'])],
  ['dontAmortissements', 'info', (m) => m.debit(['681'])],
  ['produitsFinanciers', 'ligne', (m) => m.credit(['76'])],
  ['chargesFinancieres', 'ligne', (m) => m.debit(['66'])],
  ['resultatAvantImpot', 'total', (v) => v.resultatOperationnel + v.produitsFinanciers - v.chargesFinancieres],
  ['impotsExigibles', 'ligne', (m) => m.debit(['695', '698'])],
  ['impotsDifferes', 'ligne', (m) => m.debit(['692', '693'])],
  ['resultatOrdinaire', 'total', (v) => v.resultatAvantImpot - v.impotsExigibles - v.impotsDifferes],
  ['chargesExtraordinaires', 'ligne', (m) => m.debit(['67'])],
  ['produitsExtraordinaires', 'ligne', (m) => m.credit(['77'])],
  ['resultatNet', 'total-general', (v) => v.resultatOrdinaire - v.chargesExtraordinaires + v.produitsExtraordinaires],
];

/** The movements of the year, by account prefix: debit − credit, or credit − debit. */
function movementsOf(rows) {
  const net = (prefixes, excluded) => rows.filter((row) => within(row.code, prefixes, excluded)).reduce((total, row) => total + row.debit - row.credit, 0);
  return { debit: (prefixes, excluded) => net(prefixes, excluded), credit: (prefixes, excluded) => -net(prefixes, excluded) };
}

export function incomeByFunction(movements) {
  const m = movementsOf(movements.comptes);
  const values = {};
  const lines = [];
  for (const [key, nature, compute] of FUNCTION_LINES) {
    values[key] = nature === 'total' || nature === 'total-general' ? compute(values) : compute(m);
    lines.push({ cle: key, nature, montant: values[key] });
  }
  return { lines, result: values.resultatNet };
}

// ---- EF05 — direct method --------------------------------------------------------------------------------------
// Each validated entry of the year that moves the treasury (50 except 509, 51 to 54) is read through its other
// lines: what each of them credits (less what it debits) is the cash it brought in, so the lines add up exactly to
// the movement of the treasury. A transfer between two treasury accounts moves nothing. Each counterpart goes to a
// line of the model by its account; a tax line (445, 447) follows the main counterpart of its entry — the TVA of a
// machine paid in cash is part of the acquisition, that of a cash sale part of what the client paid. An account the
// convention does not place stays visible, among the operating flows, and named in the checks.
const TREASURY = (code) => within(code, ['50', '51', '52', '53', '54'], ['509']);
const NEUTRAL = ['445', '447'];
const CATEGORY_RULES = [
  ['impotsResultat', ['444', '69']],
  ['interetsPayes', ['66']],
  ['extraordinaires', ['67', '77']],
  ['dividendesRecus', ['761']],
  ['interetsEncaisses', ['76']],
  ['immobilisationsFinancieres', ['26', '27']],
  ['immobilisationsCorporelles', ['20', '21', '22', '23', '404', '462', '752', '652']],
  ['capital', ['101', '103', '104', '108', '109']],
  ['dividendesVerses', ['457']],
  ['emprunts', ['16', '17', '455']],
  ['clients', ['41', '70', '71', '74', '75']],
  ['fournisseursPersonnel', ['40', '42', '43', '44', '46', '47', '48', '60', '61', '62', '63', '64', '65', '3']],
];
const categoryOf = (code) => (starts(code, NEUTRAL) ? null : (CATEGORY_RULES.find(([, prefixes]) => starts(code, prefixes))?.[0] ?? 'autres'));

export function directCashFlows(entries, { from, to }, openingTreasury, closingTreasury) {
  const sums = {};
  const others = new Map();
  const add = (key, amount) => {
    sums[key] = (sums[key] ?? 0) + amount;
  };
  for (const entry of entries) {
    const date = new Date(entry.date);
    if (date < from || date > to) continue;
    const moved = entry.lines.filter((line) => TREASURY(line.account)).reduce((total, line) => total + (line.debit ?? 0) - (line.credit ?? 0), 0);
    if (Math.round(moved) === 0) continue;
    const counterparts = entry.lines.filter((line) => !TREASURY(line.account)).map((line) => ({ code: line.account, cash: (line.credit ?? 0) - (line.debit ?? 0), category: categoryOf(line.account) }));
    const main = counterparts.filter((c) => c.category).sort((a, b) => Math.abs(b.cash) - Math.abs(a.cash))[0]?.category ?? 'fournisseursPersonnel';
    for (const c of counterparts) {
      const category = c.category ?? main;
      // Investment and financing lines split by direction: what comes in, what goes out.
      if (category === 'immobilisationsCorporelles' || category === 'immobilisationsFinancieres' || category === 'emprunts') add(`${category}${c.cash >= 0 ? 'In' : 'Out'}`, c.cash);
      else add(category, c.cash);
      if (category === 'autres') others.set(c.code, (others.get(c.code) ?? 0) + c.cash);
    }
  }
  const v = (key) => sums[key] ?? 0;
  const f = {};
  f.encaissementsClients = v('clients');
  f.versementsFournisseursPersonnel = v('fournisseursPersonnel');
  f.interetsPayes = v('interetsPayes');
  f.impotsResultatPayes = v('impotsResultat');
  f.autresOperationnels = v('autres');
  f.avantExtraordinaires = f.encaissementsClients + f.versementsFournisseursPersonnel + f.interetsPayes + f.impotsResultatPayes + f.autresOperationnels;
  f.extraordinaires = v('extraordinaires');
  f.A = f.avantExtraordinaires + f.extraordinaires;
  f.acquisitionsCorporelles = v('immobilisationsCorporellesOut');
  f.cessionsCorporelles = v('immobilisationsCorporellesIn');
  f.acquisitionsFinancieres = v('immobilisationsFinancieresOut');
  f.cessionsFinancieres = v('immobilisationsFinancieresIn');
  f.interetsEncaisses = v('interetsEncaisses');
  f.dividendesRecus = v('dividendesRecus');
  f.B = f.acquisitionsCorporelles + f.cessionsCorporelles + f.acquisitionsFinancieres + f.cessionsFinancieres + f.interetsEncaisses + f.dividendesRecus;
  f.emissionActions = v('capital');
  f.dividendesVerses = v('dividendesVerses');
  f.encaissementsEmprunts = v('empruntsIn');
  f.remboursementsEmprunts = v('empruntsOut');
  f.C = f.emissionActions + f.dividendesVerses + f.encaissementsEmprunts + f.remboursementsEmprunts;
  // The books keep the treasury in the currency of the organisation: no exchange effect to show apart.
  f.incidenceChange = 0;
  f.variation = f.A + f.B + f.C + f.incidenceChange;
  f.ouverture = openingTreasury;
  f.cloture = closingTreasury;
  f.variationReelle = closingTreasury - openingTreasury;
  return { values: f, others: [...others].map(([compte, montant]) => ({ compte, montant })) };
}

export const DIRECT_LINES = [
  ['operationnelles', 'titre'],
  ['encaissementsClients'],
  ['versementsFournisseursPersonnel'],
  ['interetsPayes'],
  ['impotsResultatPayes'],
  ['autresOperationnels'],
  ['avantExtraordinaires', 'sous-total'],
  ['extraordinaires'],
  ['A', 'total'],
  ['investissement', 'titre'],
  ['acquisitionsCorporelles'],
  ['cessionsCorporelles'],
  ['acquisitionsFinancieres'],
  ['cessionsFinancieres'],
  ['interetsEncaisses'],
  ['dividendesRecus'],
  ['B', 'total'],
  ['financement', 'titre'],
  ['emissionActions'],
  ['dividendesVerses'],
  ['encaissementsEmprunts'],
  ['remboursementsEmprunts'],
  ['C', 'total'],
  ['incidenceChange'],
  ['variation', 'total-general'],
  ['ouverture'],
  ['cloture'],
  ['variationReelle', 'total'],
];

// ---- Annex AN01 to AN06 ----------------------------------------------------------------------------------------
// From the balance of the year (opening = end of N−1, the movements of N, closing). What the books cannot give is
// null — « à compléter » on the screen —, never 0: the figures of the subsidiaries (AN04), the maturities of the
// loans beyond one year (AN06).
const pick = (rows, prefixes, excluded = []) => rows.filter((row) => within(row.code, prefixes, excluded));
const sumBy = (rows, field) => rows.reduce((total, row) => total + row[field], 0);

function movementTable(rows, lines, { credit = false, increase = 'debit' } = {}) {
  const sign = credit ? -1 : 1;
  return lines.map(([key, prefixes, excluded]) => {
    const of = pick(rows, prefixes, excluded);
    const ouverture = sign * sumBy(of, 'opening');
    const cloture = sign * sumBy(of, 'closing');
    const up = increase === 'debit' ? sumBy(of, 'debit') : sumBy(of, 'credit');
    const down = increase === 'debit' ? sumBy(of, 'credit') : sumBy(of, 'debit');
    return { cle: key, nature: 'ligne', ouverture, augmentations: up, diminutions: down, cloture };
  });
}

const withTotal = (lines, key, columns) => [...lines, { cle: key, nature: 'total', ...Object.fromEntries(columns.map((c) => [c, lines.reduce((total, l) => (l[c] === null || total === null ? null : total + l[c]), 0)])) }];

export function annexTables(balance) {
  const rows = balance.comptes;
  const MOVE = ['ouverture', 'augmentations', 'diminutions', 'cloture'];
  const an01 = withTotal(
    movementTable(rows, [
      ['incorporelles', ['20']],
      ['corporelles', ['21', '22', '23']],
      ['participations', ['26']],
      ['autresFinanciers', ['27']],
    ]),
    'total',
    MOVE,
  );
  // Depreciation: credit balances; the year's charges increase them (credits), the disposals reduce them (debits).
  const an02 = withTotal(
    movementTable(
      rows,
      [
        ['goodwill', ['2807']],
        ['incorporelles', ['280'], ['2807']],
        ['corporelles', ['281', '282']],
        ['participations', ['286']],
        ['autresFinanciers', ['287']],
      ],
      { credit: true, increase: 'credit' },
    ),
    'total',
    MOVE,
  );
  const an03 = withTotal(
    movementTable(
      rows,
      [
        ['goodwill', ['2907']],
        ['incorporelles', ['290'], ['2907']],
        ['corporelles', ['291', '292', '293']],
        ['participations', ['296']],
        ['autresFinanciers', ['297']],
      ],
      { credit: true, increase: 'credit' },
    ),
    'total',
    MOVE,
  );
  // AN04: one line per participation account; the subsidiary's own figures are not in these books.
  const an04 = pick(rows, ['26'])
    .filter((row) => Math.round(row.closing) !== 0)
    .map((row) => ({ compte: row.code, libelle: row.label, nature: 'ligne', capitauxPropres: null, capital: null, quotePart: null, resultat: null, prets: null, dividendes: null, valeurComptable: row.closing }));
  const an05 = withTotal(
    movementTable(
      rows,
      [
        ['pensions', ['153']],
        ['impots', ['155']],
        ['litiges', ['151']],
        ['autresProvisions', ['15'], ['151', '153', '155']],
      ],
      { credit: true, increase: 'credit' },
    ),
    'total',
    MOVE,
  );
  // AN06: the receivables and debts of class 4 fall due within the year (current, as on the balance sheet); a loan
  // of class 16/17 is split by the books only for the part due within the year (« partie à moins d'un an »).
  const due = (prefixes, excluded, side) => {
    const closing = pick(rows, prefixes, excluded).reduce((total, row) => total + (side === 'debit' ? Math.max(row.closing, 0) : Math.max(-row.closing, 0)), 0);
    return closing;
  };
  const current = (key, prefixes, excluded, side) => {
    const amount = due(prefixes, excluded, side);
    return { cle: key, nature: 'ligne', unAn: amount, unACinqAns: 0, plusCinqAns: 0, total: amount };
  };
  const loans = due(['16', '17'], [], 'credit');
  const DUE = ['unAn', 'unACinqAns', 'plusCinqAns', 'total'];
  const an06 = [
    { cle: 'creances', nature: 'titre' },
    ...withTotal(
      [
        { cle: 'prets', nature: 'ligne', ...(due(['27'], [], 'debit') ? { unAn: null, unACinqAns: null, plusCinqAns: null } : { unAn: 0, unACinqAns: 0, plusCinqAns: 0 }), total: due(['27'], [], 'debit') },
        current('clients', ['41'], [], 'debit'),
        current('impotsCreances', ['44'], [], 'debit'),
        current('autresDebiteurs', ['42', '43', '45', '46', '47', '48'], [], 'debit'),
      ],
      'totalCreances',
      DUE,
    ),
    { cle: 'dettes', nature: 'titre' },
    ...withTotal(
      [
        { cle: 'emprunts', nature: 'ligne', ...(loans ? { unAn: null, unACinqAns: null, plusCinqAns: null } : { unAn: 0, unACinqAns: 0, plusCinqAns: 0 }), total: loans },
        current('fournisseurs', ['40'], [], 'credit'),
        current('impotsDettes', ['44'], [], 'credit'),
        current('autresCrediteurs', ['42', '43', '45', '46', '47', '48'], [], 'credit'),
      ],
      'totalDettes',
      DUE,
    ),
  ];
  return {
    an01: { colonnes: MOVE, lignes: an01 },
    an02: { colonnes: ['ouverture', 'dotations', 'sorties', 'cloture'], lignes: an02.map(({ augmentations, diminutions, ...l }) => ({ ...l, dotations: augmentations, sorties: diminutions })) },
    an03: { colonnes: ['ouverture', 'pertes', 'reprises', 'cloture'], lignes: an03.map(({ augmentations, diminutions, ...l }) => ({ ...l, pertes: augmentations, reprises: diminutions })) },
    an04: { colonnes: ['capitauxPropres', 'capital', 'quotePart', 'resultat', 'prets', 'dividendes', 'valeurComptable'], lignes: an04 },
    an05: { colonnes: ['ouverture', 'dotations', 'reprises', 'cloture'], lignes: an05.map(({ augmentations, diminutions, ...l }) => ({ ...l, dotations: augmentations, reprises: diminutions })) },
    an06: { colonnes: DUE, lignes: an06 },
  };
}
