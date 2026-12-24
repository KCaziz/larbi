// Espace entreprise (P7-02) — le socle de l'ERP annoncé par l'annexe 1 du
// contrat : entreprises, PME, PMI, micro-entreprises, auto-entrepreneurs,
// micro-importateurs et professions libérales.
//
// La ligne de partage de tout ce module, et il vaut la peine de la poser une
// fois pour toutes :
//
//   CE QUI SE CALCULE SANS RÉFÉRENTIEL COMPTABLE — ce qui est réellement entré
//   et sorti, qui doit quoi, depuis combien de temps — est calculé ici. Ce sont
//   des faits de trésorerie : ils ne dépendent d'aucune norme, seulement des
//   documents que l'entreprise a émis et des règlements qu'elle a reçus.
//
//   CE QUI SUPPOSE UNE NORME — bilan, compte de résultat, TVA à déclarer,
//   amortissements, stock — n'est pas calculé, et dit pourquoi. Ces états
//   supposent le Système Comptable Financier algérien et des règles fiscales
//   datées que le client n'a pas fournies.
//
// Un « compte de résultat » inventé serait faux ET présenté comme comptable.
// C'est la seule chose que ce module refuse absolument de produire.

export const BUSINESS_CONTACT_KINDS = ['client', 'supplier'];
// ECR-0075 (2026-12-07): the categories of a client (a versioned closed list), the share of its
// credit limit from which it is « proche du plafond », and the delay after which a late client
// without reminder is « à relancer ».
export const CLIENT_CATEGORIES = ['particulier', 'professionnel', 'revendeur', 'administration', 'autre'];
export const CREDIT_WARNING_SHARE = 0.8;
export const FOLLOW_UP_AFTER_DAYS = 15;
export const BUSINESS_DOCUMENT_KINDS = ['sale', 'purchase'];

// Le sens d'un document : une vente fait entrer de l'argent, un achat en fait
// sortir. Rien d'autre n'en dépend, mais tout en dépend.
export const DOCUMENT_DIRECTION = { sale: 'in', purchase: 'out' };

// P13-05, lot B (19_CYCLE_FACTURE) : un devis, une facture et un avoir sont
// tous des documents. Leur cycle :
//   devis   : brouillon → envoyé → accepté | refusé → facturé
//   facture : brouillon → émise (une facture émise ne se réécrit plus : CNV-02)
//   avoir   : émis, toujours rattaché à la facture qu'il corrige
export const DOCUMENT_TYPES = ['quote', 'proforma', 'invoice', 'credit_note'];
// R25-04: a pro forma follows the path of a quote (sent, accepted, invoiced) and owes nothing.
export const QUOTE_LIKE = ['quote', 'proforma'];
export const DOCUMENT_STATES = {
  quote: ['draft', 'sent', 'accepted', 'refused', 'invoiced'],
  invoice: ['draft', 'issued'],
  credit_note: ['issued'],
};
// Les numéros que FINCLUDIA attribue aux documents ÉMIS par l'organisation
// (un achat garde le numéro de son fournisseur) : préfixe, année, rang.
export const DOCUMENT_NUMBER_PREFIX = { quote: 'DEV', proforma: 'PF', invoice: 'FAC', credit_note: 'AV' };

// Les canaux d'une relance (FAC-008). FINCLUDIA prépare le texte ; la
// personne l'envoie par son propre canal et l'enregistre.
export const REMINDER_CHANNELS = ['email', 'telephone', 'sms', 'courrier', 'visite', 'autre'];

// P13-05, lot C : les familles de dépenses. Liste de NOTRE fait, pour classer
// et budgéter — ce n'est pas un plan comptable (le SCF reste au comptable,
// CNV-06). Chaque famille a une nature par défaut, que la personne peut
// changer pièce par pièce : le seuil de rentabilité sépare charges fixes et
// variables.
export const EXPENSE_CATEGORIES = [
  'marchandises',
  'matieres',
  'sous_traitance',
  'loyer',
  'salaires',
  'charges_sociales',
  'energie',
  'telecom',
  'transport',
  'honoraires',
  'assurance',
  'entretien',
  'marketing',
  'banque',
  'impots_taxes',
  'equipement',
  'autre',
];
export const COST_NATURES = ['fixed', 'variable'];
export const DEFAULT_COST_NATURE = {
  marchandises: 'variable',
  matieres: 'variable',
  sous_traitance: 'variable',
  transport: 'variable',
  energie: 'variable',
  loyer: 'fixed',
  salaires: 'fixed',
  charges_sociales: 'fixed',
  telecom: 'fixed',
  honoraires: 'fixed',
  assurance: 'fixed',
  entretien: 'fixed',
  marketing: 'fixed',
  banque: 'fixed',
  impots_taxes: 'fixed',
  equipement: 'fixed',
  autre: 'fixed',
};

// Les mouvements de stock (CNV-16) : une entrée EST un lot ; pertes et
// sorties nomment le lot d'où elles viennent.
export const STOCK_MOVE_KINDS = ['in', 'out', 'loss'];

// La trésorerie à 13 semaines : l'horizon, et le plancher sous lequel une
// semaine est « en tension ». Zéro tant que l'organisation n'en a pas fixé un.
export const CASH_PLAN_WEEKS = 13;
export const CASH_FLOOR = 0;

// La balance âgée des créances : jours de retard par tranche (FAC-006).
export const AGING_BUCKETS = [
  { key: 'notDue', max: 0 },
  { key: 'd30', max: 30 },
  { key: 'd60', max: 60 },
  { key: 'd90', max: 90 },
  { key: 'over90', max: Infinity },
];

// Les formes juridiques que le contrat énumère. Liste de NOTRE fait : le
// client les nomme dans l'annexe 1 sans les définir, et aucune obligation
// légale n'y est attachée ici — ce serait du droit, pas du logiciel.
export const BUSINESS_LEGAL_FORMS = [
  'auto_entrepreneur',
  'micro_entreprise',
  'profession_liberale',
  'micro_importateur',
  'startup',
  'pme',
  'pmi',
  'entreprise',
  'autre',
];

// Moyens de règlement. Même remarque que pour les mouvements personnels
// (P6-04) : le client demande le champ et n'énumère rien, donc la liste est de
// nous et « non précisé » reste distinct de « espèces ».
export const BUSINESS_PAYMENT_METHODS = ['especes', 'cheque', 'virement', 'carte', 'ccp', 'effet', 'autre'];

// L'état d'un document, DÉDUIT de ses règlements et jamais saisi : un document
// que l'on peut marquer « payé » à la main est un document qui ment dès que
// quelqu'un se trompe. « cancelled » : entièrement annulé par avoir, sans
// règlement (lot B).
export const DOCUMENT_SETTLEMENT_STATES = ['unpaid', 'partial', 'paid', 'overpaid', 'cancelled'];

// Les états financiers que le contrat annonce et que ce module NE produit PAS.
// Déclarés un par un, avec ce qui manque : un écran qui dit « indisponible »
// sans dire pourquoi se lit comme une fonction oubliée.
export const BUSINESS_BLOCKED_STATEMENTS = [
  {
    key: 'balance_sheet',
    label: 'Bilan',
    // test.txt C1 (2026-12-16): the statements now exist — say where, not what « is missing ».
    needs: 'Produit depuis la comptabilité, pas depuis ce tableau de trésorerie : États officiels EF01 et EF02 pour les publics qui tiennent des livres, situation PE01 ou PE02 pour les petites entités en comptabilité de trésorerie.',
  },
  {
    key: 'income_statement',
    label: 'Compte de résultat',
    needs: 'Produit depuis la comptabilité : EF03 pour les publics qui tiennent des livres, compte de résultat simplifié PE03 (recettes moins dépenses, corrigé à la clôture) pour les petites entités. Un résultat n’est pas une simple différence d’encaissements.',
  },
  {
    key: 'vat_return',
    label: 'Déclaration de TVA',
    needs: 'Taux en vigueur datés, régime d’imposition de l’entreprise, règles de déductibilité et périodicité déclarative.',
  },
  {
    key: 'depreciation',
    label: 'Amortissements',
    needs: 'Durées et modes d’amortissement admis, et le registre des immobilisations.',
  },
  {
    key: 'inventory',
    label: 'Stocks',
    needs: 'Méthode de valorisation retenue (CMP, FIFO…) et les mouvements d’entrée et de sortie.',
  },
];

// La phrase que les écrans affichent au-dessus de tout chiffre d'entreprise.
// Elle est ici, en un seul endroit, pour ne pas être reformulée au fil des
// pages jusqu'à perdre ce qu'elle protège.
export const CASH_BASIS_NOTICE =
  'Ces chiffres sont des faits de trésorerie : ce qui est réellement entré et sorti, d’après vos documents et vos règlements. Ce ne sont pas des états comptables, et ils ne remplacent pas un bilan ni une déclaration.';

export const contactKindExists = (kind) => BUSINESS_CONTACT_KINDS.includes(kind);
export const documentKindExists = (kind) => BUSINESS_DOCUMENT_KINDS.includes(kind);

// ---------------------------------------------------------------------------
// Les chiffres de l'espace entreprise, et leur contrat.
//
// Ils ne sont PAS ajoutés au catalogue F001-F057 : celui-là est la liste du
// client, et y glisser des identifiants de notre fait la rendrait impossible à
// relire face à son classeur. Ceux-ci portent donc un préfixe `E`, et il est
// écrit ici qu'ils sont de nous.
//
// Chacun est un fait de trésorerie. Aucun ne suppose une norme comptable, et
// c'est exactement pourquoi ils peuvent être calculés alors que le bilan ne le
// peut pas (voir `BUSINESS_BLOCKED_STATEMENTS`).
export const BUSINESS_FORMULAS = [
  { id: 'E001', fn: 'documentTotal', unit: 'money', version: 1, label: 'Total d’un document', rule: 'total_ttc = montant_ht + taxe', condition: 'Taxe déclarée sur le document, jamais déduite d’un taux supposé' },
  { id: 'E002', fn: 'documentSettled', unit: 'money', version: 1, label: 'Réglé sur un document', rule: 'Σ règlements du document', condition: 'Même devise que le document' },
  { id: 'E003', fn: 'documentOutstanding', unit: 'money', version: 1, label: 'Reste dû', rule: 'total_ttc - Σ règlements', condition: 'Négatif si trop-perçu, et alors signalé' },
  { id: 'E004', fn: 'cashIn', unit: 'money', version: 1, label: 'Encaissements', rule: 'Σ règlements reçus sur documents de vente', condition: 'Sur la période et dans la devise de l’entreprise' },
  { id: 'E005', fn: 'cashOut', unit: 'money', version: 1, label: 'Décaissements', rule: 'Σ règlements versés sur documents d’achat', condition: 'Sur la période et dans la devise de l’entreprise' },
  { id: 'E006', fn: 'cashBalance', unit: 'money', version: 1, label: 'Solde de trésorerie', rule: 'encaissements - décaissements', condition: 'Ce n’est pas un résultat comptable' },
  { id: 'E007', fn: 'receivables', unit: 'money', version: 1, label: 'Créances clients', rule: 'Σ reste dû des ventes non soldées', condition: 'Documents actifs uniquement' },
  { id: 'E008', fn: 'payables', unit: 'money', version: 1, label: 'Dettes fournisseurs', rule: 'Σ reste dû des achats non soldés', condition: 'Documents actifs uniquement' },
  { id: 'E009', fn: 'overdueAmount', unit: 'money', version: 1, label: 'Échu non réglé', rule: 'Σ reste dû des documents dont l’échéance est passée', condition: 'Une échéance absente n’est jamais comptée comme échue' },
  { id: 'E011', fn: 'invoicedNet', unit: 'money', version: 1, label: 'Chiffre d’affaires facturé net des avoirs', rule: 'Σ hors taxe des factures de vente émises - Σ hors taxe de leurs avoirs', condition: 'Factures émises sur la période ; un devis ou un brouillon ne compte pas' },
  { id: 'E012', fn: 'indicativeMargin', unit: 'money', version: 1, label: 'Marge indicative', rule: 'Σ (hors taxe net des avoirs - coûts directs déclarés)', condition: 'Seules les factures dont le coût est déclaré ; sans coût, non calculable. Avant impôts et charges' },
  { id: 'E013', fn: 'openQuotes', unit: 'money', version: 1, label: 'Devis en cours', rule: 'Σ hors taxe des devis envoyés ou acceptés, non facturés et non expirés', condition: 'Un engagement commercial, jamais un encaissement' },
  { id: 'E014', fn: 'refundDue', unit: 'money', version: 1, label: 'À rembourser aux clients', rule: 'Σ (règlements + avoirs - total) des factures où ils dépassent le total', condition: 'Un trop-perçu né d’un avoir, à traiter séparément' },
  { id: 'E015', fn: 'stockValue', unit: 'money', version: 1, label: 'Valeur du stock au coût des lots', rule: 'Σ quantité restante du lot × (coût total du lot / quantité nette du lot)', condition: 'Quantité nette = reçue - pertes ; un lot sans quantité nette n’a pas de coût unitaire' },
  { id: 'E016', fn: 'workingCapital', unit: 'money', version: 1, label: 'Besoin en fonds de roulement simplifié', rule: 'stock au coût + créances clients - dettes fournisseurs', condition: 'Au moins un des trois connu ; les autres comptés à zéro et signalés' },
  { id: 'E017', fn: 'clientDays', unit: 'days', version: 1, label: 'Délai moyen de paiement des clients', rule: 'créances clients / ventes émises sur la période × jours de la période', condition: 'Ventes sur la période ; sinon non calculable' },
  { id: 'E018', fn: 'supplierDays', unit: 'days', version: 1, label: 'Délai moyen de paiement des fournisseurs', rule: 'dettes fournisseurs / achats reçus sur la période × jours de la période', condition: 'Achats sur la période ; sinon non calculable' },
  { id: 'E019', fn: 'breakEven', unit: 'money', version: 1, label: 'Seuil de rentabilité', rule: 'charges fixes / (1 - charges variables / chiffre d’affaires hors taxe)', condition: 'Charges classées fixes ou variables, et marge sur coûts variables positive' },
  { id: 'E020', fn: 'clientConcentration', unit: 'ratio', version: 1, label: 'Part du premier client', rule: 'CA hors taxe du premier client / CA hors taxe total', condition: 'Ventes rattachées à un client sur la période' },
  { id: 'E021', fn: 'budgetGap', unit: 'money', version: 1, label: 'Écart au budget', rule: 'Σ dépenses réelles hors taxe - Σ budget, sur les familles budgétées du mois', condition: 'Un budget saisi pour le mois' },
  { id: 'E022', fn: 'cashAvailable', unit: 'money', version: 1, label: 'Trésorerie disponible', rule: 'dernier solde constaté + encaissements - décaissements depuis', condition: 'Un solde constaté saisi ; sans lui, non calculable' },
  { id: 'E023', fn: 'runway', unit: 'months', version: 1, label: 'Autonomie', rule: 'trésorerie disponible / consommation nette mensuelle moyenne des 3 derniers mois', condition: 'Consommation nette positive ; si les entrées couvrent les sorties, pas d’autonomie à calculer' },
  { id: 'E024', fn: 'cashNeed', unit: 'money', version: 1, label: 'Besoin de trésorerie sur 13 semaines', rule: 'max(0, plancher - solde projeté le plus bas)', condition: 'Un solde constaté de départ ; flux datés par leur échéance' },
  { id: 'E025', fn: 'landedCost', unit: 'money', version: 1, label: 'Coût rendu total', rule: 'Σ coûts de l’opération, chacun converti au cours daté et sourcé saisi', condition: 'Un cours daté pour chaque coût en devise ; sinon non calculable (CNV-10)' },
  { id: 'E026', fn: 'landedUnitCost', unit: 'money', version: 1, label: 'Coût rendu unitaire', rule: 'coût rendu total / unités nettes reçues (reçues - abîmées)', condition: 'Unités nettes strictement positives' },
  { id: 'E027', fn: 'operationMargin', unit: 'money', version: 1, label: 'Marge de l’opération', rule: 'ventes hors taxe liées, nettes des avoirs - coût rendu des unités vendues (ou coût rendu total sans stock)', condition: 'Au moins une vente liée à l’opération' },
  { id: 'E028', fn: 'fileCompleteness', unit: 'ratio', version: 1, label: 'Pièces du dossier acceptées', rule: 'pièces acceptées / pièces attendues', condition: 'Liste des pièces attendues selon le type d’opération' },
  { id: 'E029', fn: 'fxStress', unit: 'money', version: 1, label: 'Effet d’une variation de change', rule: 'Σ montant en devise × cours × variation', condition: 'Cours daté de chaque coût en devise ; un scénario ne crée ni ne modifie rien (CNV-12)' },
  { id: 'E030', fn: 'projectRealised', unit: 'money', version: 1, label: 'Dépenses validées du projet', rule: 'Σ dépenses validées, chacune convertie au cours daté saisi', condition: 'Une dépense compte quand elle est justifiée ET validée par une autre personne (DEC-018)' },
  { id: 'E031', fn: 'projectRemaining', unit: 'money', version: 1, label: 'Budget restant du projet', rule: 'budget - dépenses validées', condition: 'Dans la devise du projet ; cours daté pour chaque dépense en devise' },
  { id: 'E032', fn: 'justifiedShare', unit: 'ratio', version: 1, label: 'Part des dépenses justifiées', rule: 'dépenses validées / dépenses déclarées (hors refusées)', condition: 'Au moins une dépense déclarée' },
  { id: 'E033', fn: 'milestoneProgress', unit: 'ratio', version: 1, label: 'Avancement pondéré', rule: 'Σ poids des jalons acceptés / Σ poids des jalons', condition: 'L’avancement accepté, pas l’argent dépensé' },
  { id: 'E034', fn: 'toFinance', unit: 'money', version: 1, label: 'Reste à financer', rule: 'max(0, budget restant - fonds confirmés)', condition: 'Fonds confirmés déclarés sur le projet' },
  { id: 'E035', fn: 'netWorth', unit: 'money', version: 1, label: 'Patrimoine net consolidé', rule: 'Σ dernière valeur des actifs - Σ dernière valeur des dettes, chacune convertie au cours daté saisi', condition: 'Un cours daté pour chaque valeur en devise ; sinon non calculable (CNV-10)' },
  { id: 'E036', fn: 'headcount', unit: 'count', version: 1, label: 'Effectif', rule: 'personnes entrées et non sorties à la date', condition: 'Registre du personnel tenu' },
  { id: 'E037', fn: 'staffTurnover', unit: 'ratio', version: 1, label: 'Rotation du personnel', rule: 'départs de la période / effectif moyen (début + fin) / 2', condition: 'Effectif moyen positif' },
  { id: 'E038', fn: 'absenteeism', unit: 'ratio', version: 1, label: 'Absentéisme', rule: 'jours d’absence validés hors congés et formations / jours ouvrés théoriques', condition: 'Absences validées par une autre personne ; jours ouvrés = 5 jours sur 7' },
  { id: 'E039', fn: 'campaignRemaining', unit: 'money', version: 1, label: 'Reste à collecter', rule: 'objectif - engagements déclarés (non annulés)', condition: 'Engagements déclarés par la plateforme partenaire' },
  { id: 'E040', fn: 'campaignFunded', unit: 'ratio', version: 1, label: 'Part financée confirmée', rule: 'engagements confirmés / objectif', condition: 'Seuls les engagements confirmés comptent' },
  // Lot G, second part (2026-11-24): payroll and accounting, on default rules until confirmed.
  { id: 'E041', fn: 'payslipNet', unit: 'money', version: 1, label: 'Net à payer estimé', rule: 'brut - cotisations salariales - IRG - retenues nettes', condition: 'Barèmes par défaut tant qu’ils ne sont pas confirmés' },
  { id: 'E042', fn: 'employerCost', unit: 'money', version: 1, label: 'Coût employeur', rule: 'brut + cotisations patronales + œuvres sociales', condition: 'Barèmes par défaut tant qu’ils ne sont pas confirmés' },
  { id: 'E043', fn: 'payrollMass', unit: 'money', version: 1, label: 'Masse salariale chargée', rule: 'somme des coûts employeur des bulletins validés', condition: 'Au moins un lot de paie validé' },
  { id: 'E044', fn: 'mappingCoverage', unit: 'ratio', version: 1, label: 'Taux de couverture des correspondances', rule: 'comptes rattachés / comptes importés', condition: 'Un plan de comptes importé' },
  { id: 'E045', fn: 'bankGap', unit: 'money', version: 1, label: 'Écart de rapprochement', rule: 'solde du relevé - solde comptable à la même date', condition: 'Écritures validées du compte de trésorerie' },
  { id: 'E046', fn: 'netIncome', unit: 'money', version: 1, label: 'Résultat comptable', rule: 'produits (classe 7) - charges (classe 6), écritures validées', condition: 'Au moins une écriture validée ; présentation simplifiée, non certifiée' },
  // Lot I (2026-11-25): partners' and institutions' space.
  { id: 'E048', fn: 'cohortActivation', unit: 'ratio', version: 1, label: 'Activation de la cohorte', rule: 'apprenants actifs / apprenants invités', condition: 'Au moins une invitation' },
  { id: 'E049', fn: 'cohortCompletion', unit: 'ratio', version: 1, label: 'Complétion', rule: 'formations terminées / formations démarrées', condition: 'Au-dessus du seuil d’anonymat de l’institution' },
  { id: 'E050', fn: 'licenceUse', unit: 'ratio', version: 1, label: 'Utilisation des licences', rule: 'licences activées / licences disponibles', condition: 'Un nombre de licences défini' },
  { id: 'E051', fn: 'programProgress', unit: 'ratio', version: 1, label: 'Avancement du programme', rule: 'jalons validés / jalons prévus', condition: 'Au moins un jalon prévu' },
  { id: 'E052', fn: 'impactVariation', unit: 'points', version: 1, label: 'Variation des scores', rule: 'moyenne (dernier score - premier score) par apprenant', condition: 'Au moins deux quiz par apprenant, au-dessus du seuil d’anonymat' },
  { id: 'E053', fn: 'responseTime', unit: 'days', version: 1, label: 'Délai de réponse', rule: 'moyenne (date de réponse - date de demande)', condition: 'Au moins une demande de pièce répondue' },
  // P13-01 (2026-11-25): InvestLab, the client's market data 2020–2026.
  { id: 'E054', fn: 'stockTotalReturn', unit: 'money', version: 1, label: 'Valeur finale action (dividendes compris)', rule: 'quantité ajustée des opérations sur titres × cours final + dividendes encaissés', condition: 'Titre coté à la date de départ ; sinon non coté, jamais zéro' },
  { id: 'E055', fn: 'realValue', unit: 'money', version: 1, label: 'Valeur réelle', rule: 'valeur nominale / (1 + inflation cumulée)', condition: 'Inflation publiée pour chaque année couverte' },
  { id: 'E056', fn: 'metalDzdValue', unit: 'money', version: 1, label: 'Valeur finale métal en DZD', rule: 'montant × (1 + rendement métal en USD) × (1 + effet de change USD/DZD)', condition: 'Prix et change de fin de période des deux dates' },
  { id: 'E057', fn: 'indexValue', unit: 'money', version: 1, label: 'Valeur finale indice', rule: 'montant × indice final / indice de départ (indice prix, pas rendement total)', condition: 'Indice publié aux deux dates' },
  // P13-02 (2026-11-25): FINCLUDIA Academy, rule V10 of the pedagogical referential.
  { id: 'E058', fn: 'moduleMastery', unit: 'ratio', version: 1, label: 'Score de module', rule: '0,50 × QCM + 0,30 × exercice + 0,20 × mission', condition: 'Un QCM passé et un exercice corrigé' },
  { id: 'E059', fn: 'pathMastery', unit: 'ratio', version: 1, label: 'Moyenne de maîtrise du parcours', rule: 'moyenne des scores des modules notés (hors modules dispensés)', condition: 'Au moins un module noté' },
  // Lot D bis (2026-11-25): risk register and exchange effect on a project.
  { id: 'E060', fn: 'guaranteeCoverage', unit: 'ratio', version: 1, label: 'Taux de couverture garantie', rule: 'montant garanti documenté / exposition retenue', condition: 'Une exposition et un montant garanti dans la même devise' },
  { id: 'E061', fn: 'projectFxImpact', unit: 'money', version: 1, label: 'Impact change projet', rule: 'montant en devise × (cours scénario − cours de référence)', condition: 'Un cours de référence daté' },
  { id: 'E062', fn: 'counterValue', unit: 'money', version: 1, label: 'Contre-valeur', rule: 'montant en devise × cours', condition: 'Un cours daté' },
  // Lot F bis (2026-11-25): financial passport and receivables to finance.
  { id: 'E063', fn: 'passportCompleteness', unit: 'ratio', version: 1, label: 'Indice de complétude du passeport', rule: 'contrôles remplis / contrôles (identité, historique, règlements, coûts, comptes, rapprochement, pièces)', condition: 'Aucune : chaque contrôle est expliqué' },
  { id: 'E064', fn: 'financingNet', unit: 'money', version: 1, label: 'Trésorerie théorique nette de frais', rule: 'montant éligible × taux d’avance − montant éligible × taux de frais', condition: 'Au moins une facture éligible ; taux d’hypothèse, non une offre' },
  { id: 'E065', fn: 'clientConcentration', unit: 'ratio', version: 1, label: 'Concentration clients', rule: 'CA hors taxe des premiers clients / CA hors taxe facturé', condition: 'Au moins une facture à un client nommé' },
  // Lot I bis (2026-11-25): an institution's own training.
  { id: 'E066', fn: 'sessionAttendance', unit: 'ratio', version: 1, label: 'Taux de présence', rule: 'participants présents / participants dont la présence est notée', condition: 'Au moins une présence notée' },
  { id: 'E067', fn: 'trainingScore', unit: 'ratio', version: 1, label: 'Score de formation', rule: 'points obtenus / points possibles des évaluations validées (moyenne pondérée)', condition: 'Au-dessus du seuil d’anonymat, au moins une évaluation validée' },
  { id: 'E047', fn: 'workingCapitalNeed', unit: 'money', version: 1, label: 'Besoin en fonds de roulement', rule: 'stocks + créances clients - dettes fournisseurs', condition: 'Au moins une écriture validée ; présentation simplifiée, non certifiée' },
  // R30 (2026-12-03): the dashboards of each public (référentiel, 10_TABLEAUX).
  { id: 'E068', fn: 'receivablesAged', unit: 'money', version: 1, label: 'Créances par ancienneté', rule: 'Σ restes dus des factures de vente ouvertes dont l’échéance (sinon l’émission) est passée depuis la tranche de jours lue', condition: 'Au moins une facture de vente ouverte' },
  { id: 'E069', fn: 'invoiceCount', unit: 'count', version: 1, label: 'Nombre de factures émises', rule: 'nombre de factures de vente émises sur la période, hors avoirs', condition: 'Aucune : zéro facture est un compte exact' },
  { id: 'E070', fn: 'unpaidShare', unit: 'ratio', version: 1, label: 'Part non payée', rule: 'restes dus des factures de vente de la période / total de ces factures', condition: 'Au moins une facture de vente sur la période' },
  { id: 'E071', fn: 'fixedCharges', unit: 'money', version: 1, label: 'Charges fixes', rule: 'Σ achats hors taxe de la période dont la famille est fixe, nets des avoirs', condition: 'Au moins un achat sur la période' },
  { id: 'E072', fn: 'variableCharges', unit: 'money', version: 1, label: 'Charges variables', rule: 'Σ achats hors taxe de la période dont la famille est variable, nets des avoirs', condition: 'Au moins un achat sur la période' },
  { id: 'E073', fn: 'contributionMargin', unit: 'money', version: 1, label: 'Marge sur coûts variables', rule: 'CA hors taxe net des avoirs − charges variables de la période', condition: 'Au moins une vente sur la période' },
  { id: 'E074', fn: 'operationsLandedCost', unit: 'money', version: 1, label: 'Coût rendu des opérations', rule: 'Σ coût rendu des opérations dont le coût est calculable (E025)', condition: 'Au moins une opération au coût rendu calculable' },
  { id: 'E075', fn: 'operationsMargin', unit: 'money', version: 1, label: 'Marge des opérations', rule: 'Σ marges des opérations dont la marge est calculable (E027)', condition: 'Au moins une opération vendue au coût calculable' },
  { id: 'E076', fn: 'operationsMarginRate', unit: 'ratio', version: 1, label: 'Taux de marge des opérations', rule: 'Σ marges / Σ ventes des opérations dont la marge est calculable', condition: 'Au moins une vente d’opération' },
  { id: 'E077', fn: 'operationsFiles', unit: 'ratio', version: 1, label: 'Pièces des opérations acceptées', rule: 'Σ pièces acceptées / Σ pièces attendues des opérations', condition: 'Au moins une pièce attendue' },
  { id: 'E078', fn: 'projectsGap', unit: 'money', version: 1, label: 'Écart budgétaire des projets', rule: 'Σ (dépenses validées − budget) des projets dans la devise de l’organisation', condition: 'Au moins un projet aux dépenses calculables' },
  { id: 'E079', fn: 'projectsOverBudget', unit: 'count', version: 1, label: 'Projets en dépassement', rule: 'nombre de projets dont les dépenses validées dépassent le budget', condition: 'Au moins un projet aux dépenses calculables' },
  { id: 'E080', fn: 'projectsJustified', unit: 'ratio', version: 1, label: 'Part justifiée des projets', rule: 'Σ dépenses validées / Σ dépenses déclarées (hors refusées) des projets', condition: 'Au moins une dépense déclarée' },
  { id: 'E081', fn: 'projectsProgress', unit: 'ratio', version: 1, label: 'Avancement des jalons', rule: 'Σ poids des jalons acceptés / Σ poids des jalons (hors refusés), tous projets', condition: 'Au moins un jalon' },
  { id: 'E082', fn: 'projectsToFinance', unit: 'money', version: 1, label: 'Reste à financer des projets', rule: 'Σ max(0, budget − dépenses validées − fonds confirmés) des projets', condition: 'Au moins un projet aux dépenses calculables' },
  { id: 'E083', fn: 'projectsUnjustified', unit: 'money', version: 1, label: 'Dépenses non justifiées', rule: 'Σ dépenses déclarées non encore validées (hors refusées) des projets', condition: 'Au moins une dépense déclarée' },
  { id: 'E084', fn: 'projectsRemaining', unit: 'money', version: 1, label: 'Disponible des projets', rule: 'Σ (budget − dépenses validées) des projets', condition: 'Au moins un projet aux dépenses calculables' },
  // R41-04 (2026-12-09): the indicators of the PME dashboards (10_TABLEAUX) that were « pas encore suivis ».
  { id: 'E085', fn: 'costOfSales', unit: 'money', version: 1, label: 'Coût des ventes déclaré', rule: 'Σ coûts directs déclarés des factures de vente de la période', condition: 'Au moins une facture de vente dont le coût est déclaré ; un coût absent n’est pas un coût nul' },
  { id: 'E086', fn: 'salesGrowth', unit: 'ratio', version: 1, label: 'Croissance du chiffre d’affaires', rule: '(CA hors taxe net des avoirs de la période − celui de la période précédente de même durée) / celui de la période précédente', condition: 'Des ventes sur la période précédente' },
  { id: 'E087', fn: 'stockDays', unit: 'days', version: 1, label: 'Durée de rotation du stock', rule: 'valeur du stock / coût des ventes déclaré de la période × jours de la période', condition: 'Stock valorisé et coût des ventes déclaré sur la période' },
  { id: 'E088', fn: 'cashConversionCycle', unit: 'days', version: 1, label: 'Cycle de conversion de trésorerie', rule: 'délai clients + durée de rotation du stock − délai fournisseurs', condition: 'Les trois délais calculables' },
  { id: 'E089', fn: 'dsoMinus10', unit: 'money', version: 1, label: 'Trésorerie libérée si les clients payaient 10 jours plus tôt', rule: 'ventes toutes taxes de la période / jours de la période × 10', condition: 'Des ventes sur la période ; un scénario ne crée ni ne modifie rien' },
  { id: 'E090', fn: 'cashStrainWeeks', unit: 'count', version: 1, label: 'Semaines sous le plancher de trésorerie', rule: 'nombre de semaines du plan à 13 semaines dont le solde passe sous le plancher', condition: 'Un solde de départ constaté' },
  { id: 'E091', fn: 'openRiskActions', unit: 'count', version: 1, label: 'Plans d’action suivis', rule: 'actions ouvertes sur les risques et incidents ouverts', condition: 'Au moins un risque ouvert' },
  { id: 'E092', fn: 'highRisks', unit: 'count', version: 2, label: 'Risques élevés ou critiques', rule: 'risques et incidents ouverts au-dessus du seuil interne (score effectif ≥ 15/25, résiduel compté seulement avec sa preuve) ou contrôle impératif quel que soit le score', condition: 'Registre des risques tenu' },
  { id: 'E093', fn: 'financialDebt', unit: 'money', version: 1, label: 'Dette financière', rule: 'Σ capital restant dû des emprunts, crédits-bails et découverts en cours', condition: 'Emprunts déclarés dans « Dette et couverture »' },
  { id: 'E094', fn: 'debtDue12', unit: 'money', version: 1, label: 'Échéances à 12 mois', rule: 'Σ échéances des emprunts en cours sur les 12 prochains mois, jamais au-delà du restant dû', condition: 'Emprunts déclarés avec leur échéance et leur rythme' },
  { id: 'E095', fn: 'debtServiceCoverage', unit: 'ratio', version: 1, label: 'Couverture du service de la dette', rule: '(encaissements des ventes − paiements des achats des 12 derniers mois) / échéances des 12 prochains mois', condition: 'Des échéances à venir et des règlements enregistrés ; mesure de trésorerie, pas un ratio comptable' },
  { id: 'E096', fn: 'ledgerEbitda', unit: 'money', version: 1, label: 'Excédent brut d’exploitation (comptabilité)', rule: 'valeur ajoutée − charges de personnel − impôts et taxes, depuis les écritures validées', condition: 'Écritures validées ; comptabilité simplifiée, non certifiée' },
  { id: 'E097', fn: 'ledgerOperating', unit: 'money', version: 1, label: 'Résultat opérationnel (comptabilité)', rule: 'EBE + autres produits − autres charges − dotations + reprises, depuis les écritures validées', condition: 'Écritures validées ; comptabilité simplifiée, non certifiée' },
  { id: 'E098', fn: 'ledgerWorkingFund', unit: 'money', version: 1, label: 'Fonds de roulement net (comptabilité)', rule: 'capitaux propres + emprunts + provisions − actif immobilisé', condition: 'Écritures validées ; comptabilité simplifiée, non certifiée' },
  { id: 'E099', fn: 'ledgerLiquidity', unit: 'ratio', version: 1, label: 'Liquidité générale (comptabilité)', rule: '(stocks + clients + autres débiteurs + trésorerie) / (fournisseurs + dettes fiscales + autres dettes + trésorerie passive)', condition: 'Écritures validées ; comptabilité simplifiée, non certifiée' },
  { id: 'E100', fn: 'ledgerSolvency', unit: 'ratio', version: 1, label: 'Autonomie financière (comptabilité)', rule: 'capitaux propres / total du passif', condition: 'Écritures validées ; comptabilité simplifiée, non certifiée' },
  { id: 'E101', fn: 'ledgerNetMargin', unit: 'ratio', version: 1, label: 'Rentabilité nette des ventes (comptabilité)', rule: 'résultat de l’exercice / ventes', condition: 'Écritures validées et des ventes ; comptabilité simplifiée, non certifiée' },
  { id: 'E102', fn: 'lateProjects', unit: 'count', version: 1, label: 'Projets en retard', rule: 'projets dont un jalon non accepté a dépassé sa date prévue', condition: 'Au moins un projet avec des jalons datés' },
  { id: 'E103', fn: 'taxDue30', unit: 'count', version: 1, label: 'Obligations des 30 prochains jours', rule: 'obligations du calendrier fiscal et social à échéance dans les 30 jours, non déclarées', condition: 'Régime de l’entreprise connu' },
  { id: 'E104', fn: 'taxLate', unit: 'count', version: 1, label: 'Obligations en retard', rule: 'obligations du calendrier dont l’échéance est passée, non déclarées', condition: 'Régime de l’entreprise connu' },
  { id: 'E105', fn: 'fileCompleteness', unit: 'ratio', version: 1, label: 'Complétude du dossier de financement', rule: 'éléments présents / 5 : NIF, registre du commerce, factures émises, solde de trésorerie constaté, écritures validées', condition: '—' },
  { id: 'E106', fn: 'fxExposed', unit: 'money', version: 1, label: 'Montants exposés au change', rule: 'Σ reste dû (contre-valeur) des factures en devise non soldées', condition: 'Au moins une facture en devise non soldée' },
  { id: 'E107', fn: 'costCentresCost', unit: 'money', version: 1, label: 'Coûts imputés aux centres', rule: 'Σ achats hors taxe nets des avoirs imputés à un centre de coût, sur le mois', condition: 'Au moins un centre de coût' },
  // R42 (2026-12-09): the project space (ECR-0179 tableau de bord d'un projet, ECR-0181 coûts et engagements).
  { id: 'E108', fn: 'earnedValue', unit: 'money', version: 1, label: 'Valeur acquise (EV)', rule: 'budget de référence × Σ poids des jalons acceptés / Σ poids des jalons', condition: 'Budget de référence approuvé et au moins un jalon ; seuls les jalons acceptés comptent' },
  { id: 'E109', fn: 'plannedValue', unit: 'money', version: 1, label: 'Valeur planifiée (PV)', rule: 'budget de référence × Σ poids des jalons dont l’échéance est passée / Σ poids des jalons', condition: 'Budget de référence approuvé et des jalons datés' },
  { id: 'E110', fn: 'costPerformanceIndex', unit: 'points', version: 1, label: 'Indice de performance des coûts (CPI)', rule: 'valeur acquise / coût réel (dépenses facturées validées)', condition: 'Une valeur acquise et un coût réel positif' },
  { id: 'E111', fn: 'schedulePerformanceIndex', unit: 'points', version: 1, label: 'Indice de performance des délais (SPI)', rule: 'valeur acquise / valeur planifiée', condition: 'Une valeur planifiée positive' },
  { id: 'E112', fn: 'estimateAtCompletion', unit: 'money', version: 1, label: 'Estimation du coût à terminaison (EAC)', rule: 'budget de référence / CPI', condition: 'Un CPI positif ; signalé non fiable tant qu’il repose sur peu de jalons' },
  { id: 'E113', fn: 'remainingCommitted', unit: 'money', version: 1, label: 'Reste engagé', rule: 'Σ coûts engagés non encore facturés (hors refusés)', condition: 'Dans la devise du projet ; cours daté pour chaque coût en devise' },
  { id: 'E114', fn: 'projectMargin', unit: 'money', version: 1, label: 'Marge du projet', rule: 'revenu attendu du client - coût réel (prévue : - budget de référence)', condition: 'Un revenu attendu déclaré ; indicative, ce n’est pas un résultat comptable' },
  // test.txt B5 (2026-12-16): « coût final estimé = réalisé + engagé restant + reste à faire non engagé ; écart = coût
  // final − budget de référence » (référentiel de gestion de projet, partie 07; GP-T06).
  { id: 'E116', fn: 'projectFinalCost', unit: 'money', version: 1, label: 'Coût final estimé du projet', rule: 'réalisé + engagé restant + reste à faire non engagé', condition: 'Le reste à faire non engagé saisi ; un engagement n’est ni une charge ni un paiement, rien n’est compté deux fois' },
  { id: 'E117', fn: 'projectCostVariance', unit: 'ratio', version: 1, label: 'Écart du coût final au budget de référence', rule: '(coût final estimé − budget de référence) / budget de référence', condition: 'Un coût final estimé et un budget de référence positif' },
  // test.txt D2 (2026-12-16): the indicators the SCF manual's « matrice des parcours » (chapter 11) names per public.
  { id: 'E118', fn: 'aeThresholdProgress', unit: 'ratio', version: 1, label: 'Progression vers le plafond auto-entrepreneur', rule: 'CA facturé de l’année civile / plafond IFU auto-entrepreneur (5 M DA)', condition: 'Des factures de vente émises dans l’année ; règle provisoire tant qu’elle n’est pas confirmée' },
  { id: 'E119', fn: 'aeProvision', unit: 'money', version: 1, label: 'Provision fiscale et sociale indicative', rule: 'max(CA de l’année × 0,5 %, minimum IFU) + forfait CASNOS auto-entrepreneur', condition: 'Indicatif : l’IFU dû est celui de la déclaration ; le forfait CASNOS est l’option forfaitaire' },
  { id: 'E120', fn: 'aeContributions', unit: 'money', version: 1, label: 'Cotisation CASNOS de l’année (forfait)', rule: 'forfait annuel auto-entrepreneur', condition: 'Option forfaitaire ; au taux proportionnel, 15 % du revenu' },
  { id: 'E121', fn: 'capacityUse', unit: 'ratio', version: 1, label: 'Utilisation de la capacité', rule: 'volumes réels / capacité théorique des ateliers du mois', condition: 'Une capacité théorique saisie' },
  { id: 'E122', fn: 'scrapRate', unit: 'ratio', version: 1, label: 'Taux de rebut', rule: 'rebuts / quantités contrôlées du mois', condition: 'Des contrôles qualité dans le mois' },
  { id: 'E123', fn: 'openWorkOrders', unit: 'count', version: 1, label: 'Ordres de fabrication ouverts', rule: 'ordres planifiés ou lancés', condition: 'Au moins un ordre de fabrication' },
  { id: 'E124', fn: 'lateWorkOrders', unit: 'count', version: 1, label: 'Ordres de fabrication en retard', rule: 'ordres ouverts dont l’échéance est passée', condition: 'Au moins un ordre de fabrication' },
  { id: 'E125', fn: 'plannedUnits', unit: 'count', version: 1, label: 'Unités prévues', rule: 'Σ quantités cibles des ordres ouverts', condition: 'Au moins un ordre ouvert' },
  { id: 'E126', fn: 'goodUnits', unit: 'count', version: 1, label: 'Unités conformes du mois', rule: 'Σ quantités bonnes des ordres clôturés dans le mois', condition: 'Un ordre clôturé dans le mois' },
  { id: 'E127', fn: 'unitMaterialCost', unit: 'money', version: 1, label: 'Coût matière unitaire', rule: 'coût matière des ordres clôturés du mois / unités bonnes', condition: 'Des consommations valorisées et des unités bonnes' },
  { id: 'E128', fn: 'standardCostVariance', unit: 'money', version: 1, label: 'Écart sur coût standard', rule: 'coût réel − coût standard des ordres du mois', condition: 'Une nomenclature active avec son coût standard' },
  { id: 'E129', fn: 'plannedCapex', unit: 'money', version: 1, label: 'Investissements planifiés', rule: 'Σ budgets des projets d’investissement non abandonnés', condition: 'Au moins un projet d’investissement' },
  { id: 'E130', fn: 'churnRate', unit: 'ratio', version: 1, label: 'Attrition des contrats', rule: 'contrats terminés sur 12 mois / (contrats actifs + terminés sur 12 mois)', condition: 'Au moins un contrat récurrent' },
  { id: 'E131', fn: 'monthlyRecurringRevenue', unit: 'money', version: 1, label: 'Revenu récurrent mensuel (MRR)', rule: 'Σ montants HT mensualisés des contrats en vigueur', condition: 'Un contrat récurrent en vigueur' },
  { id: 'E132', fn: 'landedUnitCost', unit: 'money', version: 1, label: 'Coût rendu par unité', rule: 'Σ coûts rendus / Σ unités nettes reçues des opérations', condition: 'Des opérations réceptionnées avec leurs coûts' },
  { id: 'E133', fn: 'unitMarginMicroImport', unit: 'money', version: 1, label: 'Marge par unité vendue', rule: 'Σ marges des opérations / Σ unités vendues', condition: 'Des ventes liées aux opérations' },
  { id: 'E134', fn: 'damageRate', unit: 'ratio', version: 1, label: 'Taux d’avarie des lots', rule: 'Σ pertes à la réception / Σ unités reçues', condition: 'Au moins un lot réceptionné' },
  { id: 'E115', fn: 'paybackMonths', unit: 'months', version: 1, label: 'Délai de retour', rule: 'budget du projet / gain annuel attendu × 12', condition: 'Un gain annuel attendu positif ; hypothèse déclarée, non un fait' },
  { id: 'E010', fn: 'averageSettlementDays', unit: 'days', version: 1, label: 'Délai moyen de règlement', rule: 'moyenne(date_règlement - date_émission) pondérée par le montant réglé', condition: 'Documents soldés uniquement : un document en cours n’a pas de délai' },
  // test.txt « partiel » (2026-12-19): the dashboard indicators read from what is already entered.
  { id: 'E135', fn: 'averageInvoice', unit: 'money', version: 1, label: 'Montant moyen facturé', rule: 'Σ HT des factures émises sur 12 mois / nombre de factures', condition: 'Au moins une facture émise sur 12 mois' },
  { id: 'E136', fn: 'invoiceCount', unit: 'count', version: 1, label: 'Volume de factures', rule: 'nombre de factures de vente émises sur 12 mois', condition: 'Au moins une facture émise sur 12 mois' },
  { id: 'E137', fn: 'recurringClientShare', unit: 'ratio', version: 1, label: 'Part de clients récurrents', rule: 'clients facturés au moins deux fois sur 12 mois / clients facturés', condition: 'Des factures rattachées à un client' },
  { id: 'E138', fn: 'customerAcquisitionCost', unit: 'money', version: 1, label: 'Coût d’acquisition client (CAC)', rule: 'Σ achats de la famille « marketing » sur 12 mois / clients facturés pour la première fois sur 12 mois', condition: 'Des dépenses marketing et au moins un nouveau client' },
  { id: 'E139', fn: 'partialPayments', unit: 'count', version: 1, label: 'Factures partiellement réglées', rule: 'factures de vente avec un règlement inférieur au TTC', condition: 'Au moins une facture émise' },
  { id: 'E140', fn: 'disputedInvoices', unit: 'count', version: 1, label: 'Factures en litige', rule: 'factures de vente marquées en litige', condition: 'Au moins une facture émise' },
  { id: 'E141', fn: 'creditNotes', unit: 'money', version: 1, label: 'Avoirs émis', rule: 'Σ HT des avoirs émis sur 12 mois', condition: 'Au moins une facture ou un avoir sur 12 mois' },
  { id: 'E142', fn: 'chargesByFamily', unit: 'money', version: 1, label: 'Charges par famille', rule: 'Σ HT des achats sur 12 mois, détaillés par famille', condition: 'Au moins un achat sur 12 mois' },
  { id: 'E143', fn: 'variableCosts', unit: 'money', version: 1, label: 'Coûts variables (directs)', rule: 'Σ HT des achats classés « variable » sur 12 mois', condition: 'Des achats classés fixe / variable' },
  { id: 'E144', fn: 'fixedCostWeight', unit: 'ratio', version: 1, label: 'Poids des coûts fixes', rule: 'achats classés « fixe » / (fixes + variables) sur 12 mois', condition: 'Des achats classés fixe / variable' },
  { id: 'E145', fn: 'staffCostShare', unit: 'ratio', version: 1, label: 'Part des coûts de personnel', rule: 'achats des familles « salaires » et « charges sociales » / total des achats sur 12 mois', condition: 'Au moins un achat sur 12 mois' },
  { id: 'E146', fn: 'supplierDependency', unit: 'ratio', version: 1, label: 'Dépendance au premier fournisseur', rule: 'achats du premier fournisseur / achats rattachés à un fournisseur sur 12 mois', condition: 'Des achats rattachés à un fournisseur' },
  { id: 'E147', fn: 'maintenanceCosts', unit: 'money', version: 1, label: 'Coûts de maintenance', rule: 'Σ HT des achats de la famille « entretien » sur 12 mois', condition: 'Au moins un achat sur 12 mois' },
  { id: 'E148', fn: 'energySavings', unit: 'money', version: 1, label: 'Économies d’énergie', rule: 'achats « énergie » des 12 mois précédents − achats « énergie » des 12 derniers mois', condition: 'Des achats d’énergie sur les 12 mois précédents' },
  { id: 'E149', fn: 'cashResult', unit: 'money', version: 1, label: 'Solde de trésorerie des factures (12 mois)', rule: 'Σ encaissements − Σ décaissements des factures sur 12 mois', condition: 'Au moins un règlement sur 12 mois' },
  { id: 'E150', fn: 'cashReserveMonths', unit: 'months', version: 1, label: 'Réserve de trésorerie', rule: 'dernière position de trésorerie / décaissements mensuels moyens sur 12 mois', condition: 'Une position de trésorerie et des décaissements' },
  { id: 'E151', fn: 'receiptStability', unit: 'ratio', version: 1, label: 'Stabilité des encaissements', rule: '1 − coefficient de variation des encaissements des 6 derniers mois complets', condition: 'Des encaissements sur au moins 3 des 6 derniers mois' },
  { id: 'E152', fn: 'missingPieces', unit: 'count', version: 1, label: 'Pièces manquantes', rule: 'pièces demandées par le cabinet non fournies + pièces manquantes des opérations', condition: 'Un cabinet mandaté ou une opération suivie' },
  { id: 'E153', fn: 'riskActionClosure', unit: 'ratio', version: 1, label: 'Taux de clôture des actions', rule: 'actions des risques réalisées / actions prévues', condition: 'Au moins une action de risque' },
  { id: 'E154', fn: 'deliverablesAccepted', unit: 'ratio', version: 1, label: 'Livrables acceptés', rule: 'jalons acceptés / jalons non rejetés', condition: 'Au moins un jalon' },
  { id: 'E155', fn: 'lineHours', unit: 'count', version: 1, label: 'Heures de ligne du mois', rule: 'Σ heures machine réelles des ordres clôturés dans le mois', condition: 'Des ordres clôturés avec leurs heures' },
  { id: 'E156', fn: 'productionRate', unit: 'count', version: 1, label: 'Cadence', rule: 'unités conformes / heures machine réelles des ordres clôturés dans le mois', condition: 'Des heures machine réelles saisies' },
  { id: 'E157', fn: 'freeCapacity', unit: 'ratio', version: 1, label: 'Capacité libre', rule: '1 − utilisation de la capacité du mois', condition: 'Des ateliers avec une capacité déclarée' },
  { id: 'E158', fn: 'scrapCost', unit: 'money', version: 1, label: 'Coût des pertes', rule: 'Σ quantités rebutées × coût standard du produit, ordres clôturés sur 12 mois', condition: 'Un coût standard pour chaque produit rebuté' },
  { id: 'E159', fn: 'criticalShortages', unit: 'count', version: 1, label: 'Ruptures critiques', rule: 'articles sous leur stock minimum', condition: 'Au moins un article avec un stock minimum' },
  { id: 'E160', fn: 'internationalSettlementCost', unit: 'money', version: 1, label: 'Coût de règlement international', rule: 'Σ frais bancaires des opérations sur 12 mois, convertis au cours saisi', condition: 'Des frais bancaires saisis, avec leur cours' },
  { id: 'E161', fn: 'plannedTransportCost', unit: 'money', version: 1, label: 'Coût prévisionnel de transport', rule: 'Σ coûts de transport des opérations non encore payés', condition: 'Des coûts de transport saisis, avec leur cours' },
  { id: 'E162', fn: 'grossPatrimony', unit: 'money', version: 1, label: 'Patrimoine brut', rule: 'Σ valeurs des biens, converties au cours saisi', condition: 'Au moins un bien valorisé, avec son cours' },
  // test.txt D2 (2026-12-20, SIM-130 / SIM-180): the financing plan of a project.
  { id: 'E163', fn: 'projectFundingGap', unit: 'money', version: 1, label: 'Financement manquant du projet', rule: 'max(0, (budget + BFR initial) − (fonds reçus + fonds confirmés))', condition: 'Chaque source en devise avec son cours daté ; une source seulement prévue n’est pas comptée comme acquise' },
  // test.txt IND-0623 (2026-12-24): receipts confirmed against the bank statement.
  { id: 'E164', fn: 'reconciledReceipts', unit: 'ratio', version: 1, label: 'Encaissements rapprochés du relevé', rule: 'Σ règlements de ventes confirmés par une ligne du relevé ÷ Σ règlements de ventes de l’année', condition: 'Au moins une ligne de relevé importée et au moins un règlement de vente' },
  // test.txt IND-0313 (2026-12-24): the monthly churn of clients.
  // test.txt MES-0076… MES-0124 (2026-12-24): the budget measures of a project, shown on its screen.
  { id: 'E166', fn: 'projectBudgetAvailable', unit: 'money', version: 1, label: 'Budget encore disponible à engager', rule: 'budget de référence approuvé - réalisé - engagé non encore facturé', condition: 'Un budget de référence approuvé et un réalisé calculable' },
  { id: 'E167', fn: 'projectMarginAtCompletion', unit: 'ratio', version: 1, label: 'Marge à terminaison', rule: '(revenu attendu - coût final estimé) ÷ revenu attendu', condition: 'Un revenu attendu déclaré et un coût final calculable (réalisé, engagé et reste à faire)' },
  { id: 'E168', fn: 'projectMilestonesOnTime', unit: 'ratio', version: 1, label: 'Jalons à temps', rule: 'jalons acceptés au plus tard à leur échéance ÷ jalons acceptés qui ont une échéance', condition: 'Au moins un jalon accepté avec une échéance' },
  { id: 'E169', fn: 'projectExecutionDelay', unit: 'ratio', version: 1, label: 'Indice de retard d’exécution', rule: 'jalons échus non acceptés ÷ jalons échus (les tâches n’ont pas d’échéance propre)', condition: 'Au moins un jalon échu' },
  { id: 'E170', fn: 'projectBudgetVariation', unit: 'money', version: 1, label: 'Variation du budget', rule: 'budget révisé approuvé - budget initial (première version figée)', condition: 'Un budget de référence approuvé' },
  { id: 'E165', fn: 'clientChurn', unit: 'ratio', version: 1, label: 'Churn clients', rule: 'clients perdus dans le mois / clients actifs au début du mois (un client est actif tant qu’un de ses contrats est en cours)', condition: 'Au moins un client actif au début du mois, avec l’historique de ses contrats' },
];

/** The version of every formula of the catalogue, by id: what a closed month or year was computed with (SRV-0031). */
export const formulaVersions = () => Object.fromEntries(BUSINESS_FORMULAS.map((f) => [f.id, f.version ?? 1]));

export const BUSINESS_FORMULA_IDS = BUSINESS_FORMULAS.map((f) => f.id);
export const businessFormulaById = (id) => BUSINESS_FORMULAS.find((f) => f.id === id) ?? null;
