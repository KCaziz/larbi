// The regulatory values of the client's « Référentiel unique Professionnels,
// Commerce, Diaspora » (2026-11-23), tab 25_PARAMETRES: the ones its own
// « Statut » column leaves « NON ACTIVÉE sans signature » (PARM-002 to 007)
// or « soumise à homologation » (PARM-026 to 031). Decision DEC-001: no
// regulatory amount is ever computed from a value the client has not
// confirmed, with the date it applies from (P13-05). The administrator is
// asked once, in a window of the administration, to confirm each one.
//
// `kind`: 'rate' (a decimal, 0.005 = 0.5 %), 'amount' (DZD), or 'text' (a
// rule written in words, when there is no single figure). `candidate`: the
// value the workbook proposes, if any — to confirm or correct, never applied
// on its own. The names shown on screen live in the client's translations.
export const REGULATORY_PARAMS = [
  { key: 'PARM-002', group: 'tax', kind: 'rate', candidate: '0.005', source: 'https://www.mfdgi.gov.dz/fr/professionnels/services-pro/regime-forfaitaire-unique/ifu' },
  { key: 'PARM-003', group: 'tax', kind: 'amount', candidate: '5000000', source: 'https://www.mfdgi.gov.dz/fr/professionnels/services-pro/regime-forfaitaire-unique/ifu' },
  { key: 'PARM-004', group: 'tax', kind: 'text', candidate: null, source: 'https://www.mfdgi.gov.dz/' },
  // 2026-12-12: candidates from the client's « Référentiel Algérie 2026 », tab Social (S01, S02, S03 to S08).
  {
    key: 'PARM-005',
    group: 'social',
    kind: 'text',
    candidate:
      'CASNOS ordinaire : 15 % (7,5 % assurances + 7,5 % retraite) d’une assiette comprise entre le SNMG annuel et 20 fois ce montant, à verser avant le 1er juillet (activité agricole exclusive : avant le 1er octobre). Auto-entrepreneur : forfait optionnel de 24 000 DA par an, ou régime ordinaire à 15 %.',
    source: 'https://www.casnos.dz/',
  },
  {
    key: 'PARM-006',
    group: 'social',
    kind: 'text',
    candidate:
      'CNAS : 34,5 % de l’assiette cotisable, soit 25 % employeur + 9 % salarié + 0,5 % œuvres sociales. Assurances sociales 13 % (11,5 + 1,5), accidents du travail 1,25 % (employeur), retraite 18,25 % (11 + 6,75 + 0,5 œuvres sociales), chômage 1,5 % (1 + 0,5), retraite anticipée 0,5 % (0,25 + 0,25).',
    source: 'https://cnas.dz/',
  },
  { key: 'PARM-007', group: 'tax', kind: 'text', candidate: null, source: 'https://www.mfdgi.gov.dz/' },
  { key: 'PARM-026', group: 'import', kind: 'text', candidate: null, source: 'https://www.joradp.dz/FTP/jo-francais/2025/F2025040.pdf' },
  { key: 'PARM-027', group: 'import', kind: 'text', candidate: null, source: 'https://www.joradp.dz/FTP/jo-francais/2025/F2025040.pdf' },
  { key: 'PARM-028', group: 'import', kind: 'text', candidate: null, source: 'https://www.joradp.dz/FTP/jo-francais/2025/F2025040.pdf' },
  { key: 'PARM-029', group: 'import', kind: 'amount', candidate: null, source: 'https://www.joradp.dz/FTP/jo-francais/2025/F2025040.pdf' },
  { key: 'PARM-030', group: 'import', kind: 'text', candidate: null, source: 'https://www.douane.gov.dz/' },
  { key: 'PARM-031', group: 'import', kind: 'text', candidate: null, source: 'https://www.douane.gov.dz/' },
  // test.txt D10 (2026-12-22) — RGL-0117 « Change règlement 26-02/2007-01 » (18_REGLES): the rules on the operations and the foreign-currency
  // accounts. « Source institutionnelle vérifiée – paramètres à valider avant calcul ; expert humain avant activation ». No candidate is
  // supplied: the administrator writes the rule in force and the date it applies from, and until then the screens say it is not published.
  { key: 'RGL-0117', group: 'exchange', kind: 'text', candidate: null, source: 'https://www.bank-of-algeria.dz/' },
  // plan.txt lot L0 (2026-12-24): the rules of the cahier « Paiements, Garanties et Commerce International », sheet « Règles
  // versionnées » (REG-01 to REG-25, all « À valider »). Until the administrator confirms one, a computation from it is a
  // SIMULATION (plan D3). 04M and 05M are the floors of REG-04 and REG-05.
  { key: 'TRD-REG-01', group: 'trade', kind: 'text', candidate: "Domiciliation bancaire avant l’expédition des biens importés, sauf exception documentée.", source: 'https://www.bank-of-algeria.dz/stoodroa/2026/05/note-01-DGC-2026.pdf' },
  { key: 'TRD-REG-02', group: 'trade', kind: 'text', candidate: "Revente en l’état : actif net au moins égal au capital ; encours toutes banques après la demande au plus égal aux fonds propres. Feu vert donné par la banque seule.", source: 'https://www.bank-of-algeria.dz/stoodroa/2026/05/Instruction-05-2026-Fr.pdf' },
  { key: 'TRD-REG-03', group: 'trade', kind: 'text', candidate: "Conditions de crédit et de risque propres à chaque banque et à chaque secteur ; pas de règle générale de 30 jours ni de 120 %.", source: 'https://www.bank-of-algeria.dz/stoodroa/2022/07/instruction022022.pdf' },
  { key: 'TRD-REG-04', group: 'trade', kind: 'rate', candidate: "0.005", source: 'https://www.cn-onec.dz/images/Loi_de_finance_2025_FR.pdf' },
  { key: 'TRD-REG-04M', group: 'trade', kind: 'amount', candidate: "20000", source: 'https://www.cn-onec.dz/images/Loi_de_finance_2025_FR.pdf' },
  { key: 'TRD-REG-05', group: 'trade', kind: 'rate', candidate: "0.01", source: 'https://www.cn-onec.dz/images/Loi_de_finance_2025_FR.pdf' },
  { key: 'TRD-REG-05M', group: 'trade', kind: 'amount', candidate: "20000", source: 'https://www.cn-onec.dz/images/Loi_de_finance_2025_FR.pdf' },
  { key: 'TRD-REG-06', group: 'trade', kind: 'rate', candidate: "0.04", source: 'https://www.cn-onec.dz/images/Loi_de_finance_2025_FR.pdf' },
  { key: 'TRD-REG-07', group: 'trade', kind: 'rate', candidate: "0.05", source: 'https://www.cn-onec.dz/images/Loi_de_finance_2025_FR.pdf' },
  { key: 'TRD-REG-08', group: 'trade', kind: 'text', candidate: "Exemption seulement sur décision et justificatif : type, destination, engagement et pièces ; jamais automatique.", source: 'https://www.cn-onec.dz/images/Loi_de_finance_2025_FR.pdf' },
  { key: 'TRD-REG-09', group: 'trade', kind: 'text', candidate: "Export : la taxe de domiciliation des importations ne s’applique pas ; les frais bancaires restent distincts.", source: 'https://www.mfdgi.gov.dz/fr/professionnels/services-pro/regimes-fiscaux-speciaux/fiscalite-des-entreprises-etrangeres' },
  { key: 'TRD-REG-10', group: 'trade', kind: 'text', candidate: "Prestations d’un non-résident : retenue à la source, TVA, convention fiscale et attestation de transfert, sans double imposition.", source: 'https://www.mfdgi.gov.dz/fr/professionnels/demarches-fiscales' },
  { key: 'TRD-REG-11', group: 'trade', kind: 'rate', candidate: "0.15", source: 'https://www.bank-of-algeria.dz/wp-content/uploads/2023/01/reglement200701.pdf' },
  { key: 'TRD-REG-12', group: 'trade', kind: 'text', candidate: "Rapatriement dans les 120 jours suivant l’expédition ou le service fait ; de 120 à 180 jours avec une assurance préalable habilitée.", source: 'https://www.joradp.dz/FTP/JO-FRANCAIS/2026/F2026058.pdf' },
  { key: 'TRD-REG-13', group: 'trade', kind: 'text', candidate: "Services numériques, startups et professions visées : dispense de domiciliation possible avec déclaration préalable ; le rapatriement reste dû.", source: 'https://www.joradp.dz/FTP/JO-FRANCAIS/2021/F2021030.pdf' },
  { key: 'TRD-REG-14', group: 'trade', kind: 'text', candidate: "Crédit documentaire soumis aux RUU 600 : 5 jours bancaires d’examen ; présentation au plus tard 21 jours calendaires après l’expédition, et avant l’expiration.", source: 'https://library.iccwbo.org/tfb/tfb-iccrules.htm' },
  { key: 'TRD-REG-15', group: 'trade', kind: 'text', candidate: "Remise documentaire soumise aux RUE 522 si elles sont incorporées ; D/P ou D/A selon l’instruction.", source: 'https://2go.iccwbo.org/explore-our-products/ebooks/trade-finance/collections/urc-522-uniform-rules-for-collections-config-1.html' },
  { key: 'TRD-REG-16', group: 'trade', kind: 'text', candidate: "Garanties internationales : contre-garantie préalable pour les actes visés ; pas de provision ni de dépôt effectif à l’étranger.", source: 'https://www.bank-of-algeria.dz/wp-content/uploads/2021/03/reglement9302.pdf' },
  { key: 'TRD-REG-17', group: 'trade', kind: 'text', candidate: "Mise en jeu d’une garantie : 30 jours pour les explications, 40 jours pour le compte rendu (délais historiques à revalider).", source: 'https://www.bank-of-algeria.dz/stoodroa/2023/01/instruction0594.pdf' },
  { key: 'TRD-REG-18', group: 'trade', kind: 'text', candidate: "Garantie ou standby : RUGD 758, ISP98 ou RUU selon le texte de l’acte ; pas de délai universel.", source: 'https://library.iccwbo.org/tfb/tfb-iccrules.htm' },
  { key: 'TRD-REG-19', group: 'trade', kind: 'text', candidate: "Apurement d’une importation au comptant : 3 mois après le règlement final (délai historique à vérifier).", source: 'https://www.bank-of-algeria.dz/wp-content/uploads/2023/01/reglement200701.pdf' },
  { key: 'TRD-REG-20', group: 'trade', kind: 'text', candidate: "Apurement d’une importation à paiement différé : 30 jours après le dernier règlement (délai historique à vérifier).", source: 'https://www.bank-of-algeria.dz/wp-content/uploads/2023/01/reglement200701.pdf' },
  { key: 'TRD-REG-21', group: 'trade', kind: 'text', candidate: "Apurement d’une exportation : trimestre suivant l’échéance réglementaire (délai historique à vérifier).", source: 'https://www.bank-of-algeria.dz/wp-content/uploads/2023/01/reglement200701.pdf' },
  { key: 'TRD-REG-22', group: 'trade', kind: 'text', candidate: "Messages ISO 20022 et SWIFT : avis reçus et importés seulement, aucun ordre émis.", source: 'https://www.swift.com/' },
  { key: 'TRD-REG-23', group: 'trade', kind: 'text', candidate: "Listes de pays, de produits et de licences datées ; une donnée inconnue passe en revue.", source: 'https://www.bank-of-algeria.dz/devises-reglement/' },
  { key: 'TRD-REG-24', group: 'trade', kind: 'text', candidate: "Frais, marge, couverture, crédit et jours de service fixés par chaque banque ; aucun taux universel.", source: 'https://www.bank-of-algeria.dz/devises-reglement/' },
  { key: 'TRD-REG-25', group: 'trade', kind: 'text', candidate: "Alertes internes à 30, 15, 7 et 1 jours puis à l’échéance, et en retard ; aucune sanction calculée.", source: 'https://www.bank-of-algeria.dz/devises-reglement/' },
  // Lot G, second part (2026-11-24): the defaults of payroll and accounting
  // (constants/finEmployerRules.js). Used as « valeur provisoire » until confirmed.
  { key: 'PAIE-001', group: 'payroll', kind: 'amount', candidate: '24000', source: 'https://www.joradp.dz/FTP/jo-francais/2026/F2026001.pdf' },
  { key: 'PAIE-002', group: 'payroll', kind: 'rate', candidate: '0.09', source: 'https://www.joradp.dz/FTP/jo-francais/2015/F2015049.pdf' },
  { key: 'PAIE-003', group: 'payroll', kind: 'rate', candidate: '0.25', source: 'https://www.joradp.dz/FTP/jo-francais/2015/F2015049.pdf' },
  { key: 'PAIE-004', group: 'payroll', kind: 'rate', candidate: '0.005', source: 'https://www.joradp.dz/FTP/jo-francais/2015/F2015049.pdf' },
  {
    key: 'PAIE-005',
    group: 'payroll',
    kind: 'text',
    candidate:
      'Barème mensuel 0 % jusqu’à 20 000 DA, 23 % jusqu’à 40 000, 27 % jusqu’à 80 000, 30 % jusqu’à 160 000, 33 % jusqu’à 320 000, 35 % au-delà ; abattement de 40 % (entre 1 000 et 1 500 DA) ; exonération jusqu’à 30 000 DA ; lissage × 137/51 − 27 925/8 jusqu’à 35 000 DA ; base arrondie à la dizaine de dinars inférieure.',
    source: 'https://mfdgi.gov.dz/fr/particuliers/irg-traitements-et-salaires',
  },
  {
    key: 'PAIE-006',
    group: 'payroll',
    kind: 'text',
    candidate: 'IRG retenu versé avant le 20 du mois suivant ; cotisations sociales dans les 30 jours après le mois (10 salariés ou plus) ou après le trimestre (moins de 10) ; déclaration d’embauche à la CNAS dans les 10 jours suivant le recrutement ; DAS annuelle dans les 30 jours suivant la fin de l’année.',
    source: 'https://cnas.dz/',
  },
  { key: 'SCF-001', group: 'accounting', kind: 'text', candidate: 'Nomenclature des comptes du SCF (classes 1 à 7), comptes principaux, sous-comptes libres sous ces racines.', source: 'https://www.joradp.dz/FTP/jo-francais/2009/F2009019.pdf' },
  { key: 'SCF-002', group: 'accounting', kind: 'text', candidate: 'Bilan et compte de résultat simplifiés par classe de comptes, non certifiés.', source: 'https://www.joradp.dz/FTP/jo-francais/2009/F2009019.pdf' },
  // R24 (2026-11-30): the tax calendar and the forms by regime (constants/finTaxRules.js),
  // shown « à vérifier » until confirmed (RGL-0041, RGL-0042, PARM-007).
  {
    key: 'FISC-001',
    group: 'tax',
    kind: 'text',
    candidate:
      'G50 avant le 20 du mois suivant (G50 ter trimestriel pour l’IFU employeur) ; acomptes IBS les 20 mars, 20 juin et 20 novembre ; déclaration annuelle des résultats et liasse fiscale, G13 et G1 avant le 30 avril de l’année suivante ; solde IBS le 20 mai ; G12 avant le 30 juin, G12 bis avant le 20 janvier suivant ; DAS avant le 30 janvier ; dépôt des comptes au CNRC avant le 31 juillet.',
    source: 'https://www.mfdgi.gov.dz/',
  },
  {
    key: 'FISC-002',
    group: 'tax',
    kind: 'text',
    candidate: 'IFU : G12 et G12 bis. Professions libérales (régime simplifié BNC) : G50, G13 et G1. Régime réel (startups, micro-entreprises au réel, PME, PMI) : G50, acomptes et solde IBS, déclaration annuelle (G4 ou G11) avec la liasse fiscale SCF.',
    source: 'https://www.mfdgi.gov.dz/',
  },
  // 2026-12-12: the IFU simulator (constants/finFiscalSocialRules.js), from the client's
  // « Référentiel Algérie 2026 », tab Fiscalité (F01, F02, F09, F16, F17). Approved as written.
  {
    key: 'FISC-003',
    group: 'tax',
    kind: 'text',
    candidate:
      'IFU général : CA annuel jusqu’à 8 000 000 DA ; 5 % pour la production et la vente de biens, 12 % pour les autres activités ; minimum 30 000 DA. IFU auto-entrepreneur : minimum 10 000 DA. Paiement : 100 % au 30 juin, ou 50 % au 30 juin, 25 % du 1er au 15 septembre et 25 % du 1er au 15 décembre ; régularisation au 20 janvier suivant (G12 bis). Première année : G12 bis seule.',
    source: 'https://www.mfdgi.gov.dz/fr/professionnels/services-pro/regime-forfaitaire-unique/ifu',
  },
  {
    key: 'FISC-004',
    group: 'tax',
    kind: 'text',
    candidate:
      'IFU, paiement tardif : 10 %, puis 3 % de plus par mois ou fraction de mois après le premier mois, plafond 25 %. Dépôt tardif : 10 % jusqu’à un mois, 20 % de plus d’un mois à deux mois, 25 % au-delà.',
    source: 'https://www.mfdgi.gov.dz/',
  },
];

export const REGULATORY_KEYS = REGULATORY_PARAMS.map((param) => param.key);

// Where the decisions are kept: one row of `platform_settings`, never shown by
// the settings form (which only reads its own keys).
export const REGULATORY_SETTING_KEY = 'regulatoryParams';
