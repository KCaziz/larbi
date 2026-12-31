// Simulateurs IFU, CNAS et CASNOS (demande du client du 2026-12-12, « je voudrais
// que tu me fasses aussi un simulateur IFU, CNAS et CASNOS »), d'après son
// « FINCLUDIA PRO — Référentiel Algérie 2026 », onglets Fiscalité (F01, F02, F09,
// F10, F11, F16, F17) et Social (S01 à S08).
//
// Les valeurs ci-dessous sont celles du référentiel. Elles restent PROVISOIRES
// tant que l'administration ne les a pas confirmées (DEC-001, même règle que la
// paie) : chaque résultat dit alors « valeur provisoire, à confirmer ». Les
// valeurs chiffrées que l'administration peut corriger (taux et plafond de
// l'IFU auto-entrepreneur, SNMG, taux CNAS) sont lues dans regulatoryParams ;
// les règles écrites en phrase (barème IFU général, majorations, CASNOS) sont
// approuvées telles qu'écrites, comme le barème de l'IRG (PAIE-005).
//
// Montants en centimes de dinar, taux en décimal (0,05 = 5 %).

const DA = 100;

export const IFU_REGIMES = ['general', 'auto_entrepreneur'];

// F01 — IFU général : CA annuel ≤ 8 M DA ; 5 % production/vente, 12 % autres
// activités (dont BNC admissible) ; minimum 30 000 DA sauf exceptions.
export const IFU_GENERAL = { ceiling: 8_000_000 * DA, salesRate: 0.05, otherRate: 0.12, minimum: 30_000 * DA };

// F02 — IFU auto-entrepreneur : 0,5 % du CA, plafond 5 M DA (PARM-002, PARM-003),
// minimum 10 000 DA sauf disposition spéciale.
export const IFU_AE = { ceiling: 5_000_000 * DA, rate: 0.005, minimum: 10_000 * DA };

// 2026-12-20 — micro-importation (référentiel 2026, P10, art. 143 LF 2026): « IFU libératoire 0,5 % par opération,
// assiette : valeur en douane majorée des droits de douane et d'une marge forfaitaire de 30 % ; payé à la mise à la
// consommation » ; « 1,8 M DA de biens par déplacement, au plus 2/mois ». Not a tax on the sales turnover.
export const IFU_MICRO_IMPORT = { rate: 0.005, flatMargin: 0.3, dutyRate: 0.05, goodsPerTrip: 1_800_000 * DA, tripsPerMonth: 2 };

// F09 — paiement : 100 % au 30/06, ou 50 % au 30/06 + 25 % du 1er au 15/09 +
// 25 % du 1er au 15/12 ; régularisation au 20/01 N+1 (G12 bis). Première année :
// G12 bis seule. Mois et jours, l'année est celle de la simulation.
export const IFU_CALENDAR = {
  g12: { month: 6, day: 30 },
  instalments: [
    { share: 0.5, from: { month: 6, day: 30 }, to: { month: 6, day: 30 } },
    { share: 0.25, from: { month: 9, day: 1 }, to: { month: 9, day: 15 } },
    { share: 0.25, from: { month: 12, day: 1 }, to: { month: 12, day: 15 } },
  ],
  g12bis: { month: 1, day: 20 }, // de l'année suivante
};

// F17 — paiement tardif : 10 %, puis +3 % par mois ou fraction après le premier
// mois, plafond 25 %. F16 — dépôt tardif : 10 % jusqu'à 1 mois, 20 % de plus d'un
// à 2 mois, 25 % au-delà. Les deux se calculent à part (« ne pas confondre dépôt
// et paiement ») et leur cumul n'est pas fait (« sous conditions à vérifier »).
export const IFU_PENALTIES = {
  latePayment: { first: 0.1, perMonth: 0.03, cap: 0.25 },
  lateFiling: [
    { upToMonths: 1, rate: 0.1 },
    { upToMonths: 2, rate: 0.2 },
    { upToMonths: Infinity, rate: 0.25 },
  ],
};

// Audit 26/12 (référentiel juridique fiscal comptable du 15/12, F16 et F17 ;
// référentiel formes-publics S17 à S19). Amendes fixes, en centimes. Le barème de
// la G12 bis sans paiement (2 500 / 5 000 / 10 000 DA) dépend du délai : les
// seuils ci-dessous reprennent ceux du dépôt tardif (≤ 1 mois, > 1 à 2, > 2) et
// restent « à confirmer », comme le dit le référentiel.
export const FIXED_PENALTIES = {
  g8Missing: 3_000_000,
  registerMissing: 1_000_000,
  g12bisUnpaid: [
    { upToMonths: 1, amount: 250_000 },
    { upToMonths: 2, amount: 500_000 },
    { upToMonths: Infinity, amount: 1_000_000 },
  ],
};

export function g12bisUnpaidPenalty(months) {
  if (!months) return 0;
  return FIXED_PENALTIES.g12bisUnpaid.find((step) => months <= step.upToMonths).amount;
}

// CNAS : S17 déclaration d'activité tardive, S18 affiliation, S19 DAS.
export const CNAS_PENALTIES = {
  activityDeclaration: { fixed: 500_000, perMonthShare: 0.2 },
  affiliationPerEmployee: 100_000,
  das: { share: 0.15, perMonthShare: 0.05 },
  dasErrorPerEmployee: 100_000,
};

export function latePaymentRate(months) {
  if (!months) return 0;
  const { first, perMonth, cap } = IFU_PENALTIES.latePayment;
  return Math.min(cap, Math.round((first + perMonth * (months - 1)) * 10_000) / 10_000);
}

export function lateFilingRate(months) {
  if (!months) return 0;
  return IFU_PENALTIES.lateFiling.find((step) => months <= step.upToMonths).rate;
}

// S03 à S07 — la répartition des 34,5 % de la CNAS par branche. Elle n'est
// montrée que si les taux en vigueur sont bien 25 % / 9 % / 0,5 % : un taux
// corrigé par l'administration rendrait cette ventilation fausse.
export const CNAS_BRANCHES = [
  { key: 'assurancesSociales', code: 'S03', employer: 0.115, employee: 0.015, socialWorks: 0 },
  { key: 'accidentsTravail', code: 'S04', employer: 0.0125, employee: 0, socialWorks: 0 },
  { key: 'retraite', code: 'S05', employer: 0.11, employee: 0.0675, socialWorks: 0.005 },
  { key: 'chomage', code: 'S06', employer: 0.01, employee: 0.005, socialWorks: 0 },
  { key: 'retraiteAnticipee', code: 'S07', employer: 0.0025, employee: 0.0025, socialWorks: 0 },
];
export const CNAS_TOTALS = { employer: 0.25, employee: 0.09, socialWorks: 0.005 };

// S01 — CASNOS ordinaire : 15 % (7,5 % assurances + 7,5 % retraite) d'une
// assiette comprise entre le SNMG annuel et 20 fois ce montant ; versement
// avant le 1er juillet (activité agricole exclusive : avant le 1er octobre).
// S02 — auto-entrepreneur : forfait optionnel de 24 000 DA par an, ou 15 %.
export const CASNOS = {
  rate: 0.15,
  insuranceRate: 0.075,
  pensionRate: 0.075,
  ceilingMultiple: 20,
  aeFlat: 24_000 * DA,
  due: { month: 7, day: 1 },
  dueAgriculture: { month: 10, day: 1 },
};
export const CASNOS_REGIMES = ['ordinaire', 'auto_entrepreneur'];

// Les règles dont dépend chaque simulateur : une seule non confirmée suffit à
// rendre le résultat provisoire.
export const SIMULATOR_RULE_KEYS = {
  ifu: ['PARM-002', 'PARM-003', 'FISC-003', 'FISC-004'],
  cnas: ['PAIE-001', 'PAIE-002', 'PAIE-003', 'PAIE-004', 'PAIE-005', 'PAIE-006', 'PARM-006'],
  casnos: ['PAIE-001', 'PARM-005'],
};

// Le catalogue des formules de ces simulateurs, pour le « Pourquoi ? » de
// chaque chiffre. Préfixe FS : elles viennent du référentiel 2026, pas du
// classeur F001-F057.
export const FISCAL_SOCIAL_FORMULAS = [
  { id: 'FS-F01', unit: 'money', version: 1, label: 'IFU général', rule: 'CA production/vente × 5 % + CA autres activités × 12 %, au moins 30 000 DA', condition: 'CA annuel total ≤ 8 000 000 DA et activité non exclue de l’IFU (art. 282 ter).' },
  { id: 'FS-F02', unit: 'money', version: 1, label: 'IFU auto-entrepreneur', rule: 'CA × 0,5 %, au moins 10 000 DA', condition: 'Carte ANAE, activité admissible et CA annuel ≤ 5 000 000 DA.' },
  { id: 'FS-F03', unit: 'money', version: 1, label: 'Échéancier de l’IFU', rule: '100 % au 30/06, ou 50 % au 30/06 + 25 % du 1er au 15/09 + 25 % du 1er au 15/12', condition: 'Hors première année ; fractionnement perdu si la G12 est déposée en retard.' },
  { id: 'FS-F04', unit: 'money', version: 1, label: 'Majoration de paiement tardif de l’IFU', rule: 'IFU × (10 % + 3 % par mois ou fraction après le premier mois), plafond 25 %', condition: 'Calculée à part de la majoration de dépôt ; cumul à vérifier.' },
  { id: 'FS-F05', unit: 'money', version: 1, label: 'Majoration de dépôt tardif de l’IFU', rule: 'IFU × 10 % (≤ 1 mois), 20 % (> 1 à 2 mois), 25 % (> 2 mois)', condition: 'Sans droits dus : amende fixe selon le délai, à confirmer.' },
  { id: 'FS-F06', unit: 'money', version: 1, label: 'Cotisations CNAS salariales', rule: 'assiette cotisable × 9 %', condition: 'Taux ordinaire ; régimes réduits et exonérations non appliqués.' },
  { id: 'FS-F07', unit: 'money', version: 1, label: 'Cotisations CNAS patronales', rule: 'assiette cotisable × 25 %', condition: 'Taux ordinaire ; régimes réduits et exonérations non appliqués.' },
  { id: 'FS-F08', unit: 'money', version: 1, label: 'Quote-part œuvres sociales', rule: 'assiette cotisable × 0,5 %', condition: 'Comprise dans les 34,5 % ; ne pas l’ajouter une seconde fois.' },
  { id: 'FS-F09', unit: 'money', version: 1, label: 'Total des cotisations CNAS', rule: 'salariales + patronales + œuvres sociales (34,5 %)', condition: 'Ne pas ajouter de nouveau les branches.' },
  { id: 'FS-F10', unit: 'money', version: 1, label: 'Coût employeur', rule: 'salaire brut + cotisations patronales (25 %)', condition: 'Fonds des œuvres sociales (0,5 %) suivi à part, selon son financement ; hors CACOBATPH, taxes de formation et d’apprentissage.' },
  { id: 'FS-F11', unit: 'money', version: 1, label: 'Salaire net estimé', rule: 'salaire brut − cotisations salariales − IRG (barème des salaires)', condition: 'Sans prime ni retenue particulière ; le décodeur de fiche de paie détaille un bulletin.' },
  { id: 'FS-F12', unit: 'money', version: 1, label: 'Assiette CASNOS retenue', rule: 'revenu annuel déclaré, ramené entre 12 × SNMG et 20 × 12 × SNMG', condition: 'Assiette légale à confirmer selon la situation.' },
  { id: 'FS-F13', unit: 'money', version: 1, label: 'Cotisation CASNOS', rule: 'assiette retenue × 15 % (7,5 % assurances + 7,5 % retraite)', condition: 'Taux ordinaire des non-salariés.' },
  { id: 'FS-F14', unit: 'money', version: 1, label: 'Forfait CASNOS auto-entrepreneur', rule: '24 000 DA par an', condition: 'Option, non obligatoire : le régime ordinaire à 15 % reste possible.' },
  { id: 'FS-F16', unit: 'money', version: 1, label: 'IFU micro-importation', rule: '(valeur en douane + droits de douane) × 1,30 × 0,5 %', condition: 'Valeur en douane = marchandise + transport + assurance convertis au cours daté ; droits déclarés depuis l’avis de la douane, sinon liquidation officielle, sinon 5 % légaux de la valeur en douane (art. 143). Payé au dédouanement (art. 143 LF 2026).' },
  { id: 'FS-F17', unit: 'money', version: 1, label: 'Amende : G8 non déposée', rule: 'forfait de 30 000 DA', condition: 'Référentiel juridique, fiscal et comptable 2026 ; montant indicatif, la décision revient à l’administration fiscale.' },
  { id: 'FS-F18', unit: 'money', version: 1, label: 'Amende : défaut de registre IFU', rule: 'forfait de 10 000 DA', condition: 'Registre des achats et des ventes, ou des recettes, absent ou non tenu.' },
  { id: 'FS-F19', unit: 'money', version: 1, label: 'Amende : G12 bis sans paiement', rule: '2 500 DA (≤ 1 mois), 5 000 DA (> 1 à 2 mois), 10 000 DA (> 2 mois)', condition: 'Déclaration définitive déposée sans les droits ; les seuils de délai sont à confirmer.' },
  { id: 'FS-F20', unit: 'money', version: 1, label: 'Pénalité CNAS : déclaration d’activité tardive (S17)', rule: '5 000 DA + 20 % des cotisations mensuelles par mois de retard', condition: 'Début d’activité à déclarer sous 10 jours ; assiette de la majoration à confirmer.' },
  { id: 'FS-F21', unit: 'money', version: 1, label: 'Pénalité CNAS : salarié non affilié (S18)', rule: '1 000 DA par salarié', condition: 'Affiliation à faire sous 10 jours après le recrutement ; les sanctions judiciaires sont distinctes.' },
  { id: 'FS-F22', unit: 'money', version: 1, label: 'Majoration CNAS : DAS tardive (S19)', rule: '(15 % + 5 % par mois de retard) × cotisations annuelles dues', condition: 'DAS annuelle, au plus tard 30 jours après l’année civile ; taux selon l’article 16, à confirmer.' },
  { id: 'FS-F23', unit: 'money', version: 1, label: 'Pénalité CNAS : DAS omise ou inexacte (S19)', rule: '1 000 DA par salarié concerné', condition: 'Omission ou inexactitude volontaire ; ne pas cumuler automatiquement avec la majoration de retard.' },
  { id: 'FS-F15', unit: 'money', version: 1, label: 'IRG retenu sur le salaire', rule: 'barème mensuel de l’IRG des salaires sur (brut − cotisations salariales)', condition: 'Barème PAIE-005, valeur provisoire tant qu’il n’est pas confirmé.' },
];

export const fiscalSocialFormulaById = (id) => FISCAL_SOCIAL_FORMULAS.find((formula) => formula.id === id) ?? null;
