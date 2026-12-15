// R45-D (2026-12-15, complément 2): « il y a aussi le SCF et les états financiers à importer de l'État » — the models
// of the financial statements of the arrêté du 26 juillet 2008 (JO n° 19 du 25 mars 2009, p. 24 to 26) and the
// correspondences the same text publishes between their lines and the accounts (p. 28 to 30), as the client's
// « SCF officiel — nomenclature, états financiers » transcribes them (parts II and III):
//   EF01 Bilan actif, EF02 Bilan passif, EF03 Compte de résultat par nature (TCR).
// The consolidated lines (« (1) ») are left out: an organisation of FINCLUDIA presents individual statements.
//
// A rule: [prefixes, excluded prefixes, side]. `side`: 'debit' = only the accounts whose balance is a debit (« débit
// 42, 43… »), 'credit' = only those in credit; none = the net balance. Where the published text is ambiguous
// (« Vigilances » III.5: 519 in both treasury lines, 296/297 and 133 not named), the choice is written beside.

const r = (prefixes, excluded = [], side = null) => ({ prefixes, excluded, side });

// EF01 — Bilan actif: gross accounts, depreciation and impairment (shown as a deduction), net.
export const BALANCE_ASSETS = [
  { key: 'nonCourants', kind: 'heading' },
  { key: 'goodwill', gross: [r(['207'])], amort: [r(['2807', '2907'])] },
  { key: 'incorporelles', gross: [r(['20'], ['207'])], amort: [r(['280', '290'], ['2807', '2907'])] },
  { key: 'corporelles', kind: 'subtotal', of: ['terrains', 'batiments', 'autresCorporelles', 'concession'] },
  { key: 'terrains', level: 2, gross: [r(['211', '212'])], amort: [r(['2811', '2812', '2911', '2912'])] },
  { key: 'batiments', level: 2, gross: [r(['213'])], amort: [r(['2813', '2913'])] },
  { key: 'autresCorporelles', level: 2, gross: [r(['21'], ['211', '212', '213'])], amort: [r(['281', '291'], ['2811', '2812', '2813', '2911', '2912', '2913'])] },
  { key: 'concession', level: 2, gross: [r(['22'], ['229'])], amort: [r(['282', '292'])] },
  { key: 'enCours', gross: [r(['23'])], amort: [r(['293'])] },
  { key: 'financieres', kind: 'subtotal', of: ['titresMee', 'participations', 'autresTitres', 'prets', 'impotsDifferesActif'] },
  { key: 'titresMee', level: 2, gross: [r(['265'])] },
  // 296 (impairment of participations) is not named by the text: deducted from the participations.
  { key: 'participations', level: 2, gross: [r(['26'], ['265', '269'])], amort: [r(['296'])] },
  // 297 likewise: deducted from the other financial fixed assets.
  { key: 'autresTitres', level: 2, gross: [r(['271', '272', '273'])], amort: [r(['297'])] },
  { key: 'prets', level: 2, gross: [r(['274', '275', '276'])] },
  // 133 « Impôts différés actif » (class 1) — the model's line, not listed in the correspondences.
  { key: 'impotsDifferesActif', level: 2, gross: [r(['133'], [], 'debit')] },
  { key: 'totalNonCourant', kind: 'total', of: ['goodwill', 'incorporelles', 'corporelles', 'enCours', 'financieres'] },
  { key: 'courants', kind: 'heading' },
  { key: 'stocks', gross: [r(['30', '31', '32', '33', '34', '35', '36', '37', '38'])], amort: [r(['39'])] },
  { key: 'creances', kind: 'subtotal', of: ['clients', 'autresDebiteurs', 'impotsActif', 'autresCreances'] },
  { key: 'clients', level: 2, gross: [r(['41'], ['419'])], amort: [r(['491'])] },
  { key: 'autresDebiteurs', level: 2, gross: [r(['409']), r(['42', '43', '44', '45', '46', '486', '489'], ['444', '445', '446', '447', '448', '409'], 'debit')], amort: [r(['495', '496'])] },
  { key: 'impotsActif', level: 2, gross: [r(['444', '445', '447'], [], 'debit')] },
  { key: 'autresCreances', level: 2, gross: [r(['48'], ['486', '489'], 'debit')] },
  { key: 'disponibilites', kind: 'subtotal', of: ['placements', 'tresorerie'] },
  { key: 'placements', level: 2, gross: [r(['50'], ['509'])] },
  // « 519 et autres débit [51 à 54] »: 519 (bank overdrafts) is a liability when in credit — only debit balances here.
  { key: 'tresorerie', level: 2, gross: [r(['51', '52', '53', '54'], [], 'debit')], amort: [r(['59'])] },
  { key: 'totalCourant', kind: 'total', of: ['stocks', 'creances', 'disponibilites'] },
  { key: 'totalActif', kind: 'grandTotal', of: ['totalNonCourant', 'totalCourant'] },
];

// EF02 — Bilan passif: credit balances counted positive.
export const BALANCE_LIABILITIES = [
  { key: 'capitauxPropres', kind: 'heading' },
  { key: 'capitalEmis', rules: [r(['101', '108'])] },
  { key: 'capitalNonAppele', rules: [r(['109'])] },
  // 103 is not named by the text (« Vigilances »): kept with the reserves.
  { key: 'primesReserves', rules: [r(['103', '104', '106'])] },
  { key: 'ecartReevaluation', rules: [r(['105'])] },
  { key: 'ecartEquivalence', rules: [r(['107'])] },
  // The result of the year: account 12 and, before the closing entry, the balance of classes 6 and 7.
  { key: 'resultatNet', rules: [r(['12'])], withOpenResult: true },
  { key: 'reportNouveau', rules: [r(['11'])] },
  { key: 'totalI', kind: 'total', of: ['capitalEmis', 'capitalNonAppele', 'primesReserves', 'ecartReevaluation', 'ecartEquivalence', 'resultatNet', 'reportNouveau'] },
  { key: 'nonCourants', kind: 'heading' },
  { key: 'emprunts', rules: [r(['16', '17'])] },
  { key: 'impotsDifferes', rules: [r(['134', '155'])] },
  { key: 'autresDettesNonCourantes', rules: [r(['229'])] },
  { key: 'provisions', rules: [r(['15'], ['155']), r(['131', '132'])] },
  { key: 'totalII', kind: 'total', of: ['emprunts', 'impotsDifferes', 'autresDettesNonCourantes', 'provisions'] },
  { key: 'courants', kind: 'heading' },
  { key: 'fournisseurs', rules: [r(['40'], ['409'])] },
  { key: 'impotsPassif', rules: [r(['444', '445', '447'], [], 'credit')] },
  { key: 'autresDettes', rules: [r(['419', '509']), r(['42', '43', '44', '45', '46', '48'], ['444', '445', '446', '447', '419'], 'credit')] },
  { key: 'tresoreriePassif', rules: [r(['51', '52', '53', '54'], [], 'credit')] },
  { key: 'totalIII', kind: 'total', of: ['fournisseurs', 'impotsPassif', 'autresDettes', 'tresoreriePassif'] },
  { key: 'totalPassif', kind: 'grandTotal', of: ['totalI', 'totalII', 'totalIII'] },
];

// EF03 — Compte de résultat par nature (p. 26, correspondences p. 30). `sign`: 'credit' = a product (credit balance
// positive), 'debit' = a charge (debit balance positive). `formula`: the published totals I to X.
export const INCOME_STATEMENT = [
  { key: 'chiffreAffaires', accounts: ['70'], sign: 'credit' },
  { key: 'variationStocks', accounts: ['72'], sign: 'credit' },
  { key: 'productionImmobilisee', accounts: ['73'], sign: 'credit' },
  { key: 'subventions', accounts: ['74'], sign: 'credit' },
  { key: 'I', kind: 'total', formula: [['+', 'chiffreAffaires'], ['+', 'variationStocks'], ['+', 'productionImmobilisee'], ['+', 'subventions']] },
  { key: 'achatsConsommes', accounts: ['60'], sign: 'debit' },
  { key: 'servicesExterieurs', accounts: ['61', '62'], sign: 'debit' },
  { key: 'II', kind: 'total', formula: [['+', 'achatsConsommes'], ['+', 'servicesExterieurs']] },
  { key: 'III', kind: 'total', formula: [['+', 'I'], ['-', 'II']] },
  { key: 'personnel', accounts: ['63'], sign: 'debit' },
  { key: 'impotsTaxes', accounts: ['64'], sign: 'debit' },
  { key: 'IV', kind: 'total', formula: [['+', 'III'], ['-', 'personnel'], ['-', 'impotsTaxes']] },
  { key: 'autresProduits', accounts: ['75'], sign: 'credit' },
  { key: 'autresCharges', accounts: ['65'], sign: 'debit' },
  { key: 'dotations', accounts: ['68'], sign: 'debit' },
  { key: 'reprises', accounts: ['78'], sign: 'credit' },
  { key: 'V', kind: 'total', formula: [['+', 'IV'], ['+', 'autresProduits'], ['-', 'autresCharges'], ['-', 'dotations'], ['+', 'reprises']] },
  { key: 'produitsFinanciers', accounts: ['76'], sign: 'credit' },
  { key: 'chargesFinancieres', accounts: ['66'], sign: 'debit' },
  { key: 'VI', kind: 'total', formula: [['+', 'produitsFinanciers'], ['-', 'chargesFinancieres']] },
  { key: 'VII', kind: 'total', formula: [['+', 'V'], ['+', 'VI']] },
  { key: 'impotsExigibles', accounts: ['695', '698'], sign: 'debit' },
  { key: 'impotsDifferes', accounts: ['692', '693'], sign: 'debit' },
  {
    key: 'totalProduits',
    kind: 'info',
    formula: [['+', 'chiffreAffaires'], ['+', 'variationStocks'], ['+', 'productionImmobilisee'], ['+', 'subventions'], ['+', 'autresProduits'], ['+', 'reprises'], ['+', 'produitsFinanciers']],
  },
  {
    key: 'totalCharges',
    kind: 'info',
    formula: [['+', 'achatsConsommes'], ['+', 'servicesExterieurs'], ['+', 'personnel'], ['+', 'impotsTaxes'], ['+', 'autresCharges'], ['+', 'dotations'], ['+', 'chargesFinancieres'], ['+', 'impotsExigibles'], ['+', 'impotsDifferes']],
  },
  { key: 'VIII', kind: 'total', formula: [['+', 'VII'], ['-', 'impotsExigibles'], ['-', 'impotsDifferes']] },
  { key: 'extraProduits', accounts: ['77'], sign: 'credit' },
  { key: 'extraCharges', accounts: ['67'], sign: 'debit' },
  { key: 'IX', kind: 'total', formula: [['+', 'extraProduits'], ['-', 'extraCharges']] },
  { key: 'X', kind: 'grandTotal', formula: [['+', 'VIII'], ['+', 'IX']] },
];
