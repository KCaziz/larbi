// R22-03 (2026-12-08, the client): « pour les parcours on doit travailler avec
// le cahier des charges des professionnels, pas comme le premier pour la
// gestion budgétaire ». Each professional public has its own start guide, read
// from tab 09_PARCOURS of its workbook (public_cible/): its stages, in order,
// each opening the part of the space where it is done. It replaces, in the
// professional and international spaces, the « premiers pas » of the personal
// budget management.
//
// R41-05 (2026-12-09, the user: « oui version détaillée »): the DETAILED version
// of 09_PARCOURS (11 to 13 stages linked to the public's own screens), no longer
// the short one in 6 stages. The Start-uppeur (PUB-03) is not listed: its home is
// already its creation path (finStartupValidation.service.js); the Startup
// (PUB-04) takes stages 07 to 13, those of the operating startup.
//
// 2026-12-26 (the client, looking for the import-export process: « j'ai consulté les différents parcours je ne l'ai
// pas trouvé dedans »): the stages of the import-export file are added — four in the Commerce international guide,
// beside the stages of 09_PARCOURS kept as they are, and one in the PME's and the PMI's (R27: they may import or export).
export const PUBLIC_JOURNEYS = {
  // Profession libérale: PAR-0094 to PAR-0104.
  'PUB-01': [
    { key: 'adhesion', tab: 'company' }, // PAR-0094 Adhésion et exercice
    { key: 'prestations', tab: 'sales' }, // PAR-0095 Catalogue des prestations
    { key: 'devis', tab: 'sales' }, // PAR-0096 Prospection et devis
    { key: 'dossiers', tab: 'sales' }, // PAR-0097 Dossiers et temps
    { key: 'facture', tab: 'sales' }, // PAR-0098 Facture et créance
    { key: 'encaissement', tab: 'sales' }, // PAR-0099 Encaissement et recouvrement
    { key: 'charges', tab: 'sales' }, // PAR-0100 Charges professionnelles
    { key: 'obligations', tab: 'accounting' }, // PAR-0101 Obligations fiscales et sociales
    { key: 'tresorerie', tab: 'steer' }, // PAR-0102 Trésorerie et provisions
    { key: 'investir', tab: 'tools' }, // PAR-0103 Investir et comparer
    { key: 'passeport', tab: 'funding' }, // PAR-0104 Passeport et revue mensuelle
  ],
  // Auto-entrepreneur: PAR-0105 to PAR-0116.
  'PUB-02': [
    { key: 'profil', tab: 'company' }, // PAR-0105 Profil et statut
    { key: 'activites', tab: 'company' }, // PAR-0106 Recherche des activités
    { key: 'carte', tab: 'documents' }, // PAR-0107 Carte et échéances
    { key: 'facturer', tab: 'sales' }, // PAR-0108 Du devis à la facture
    { key: 'journal', tab: 'sales' }, // PAR-0109 Journal des factures
    { key: 'reglements', tab: 'sales' }, // PAR-0110 Règlements partiels
    { key: 'clients', tab: 'sales' }, // PAR-0111 Clients et récurrence
    { key: 'depenses', tab: 'steer' }, // PAR-0112 Dépenses et marge
    { key: 'fiscal', tab: 'accounting' }, // PAR-0113 Impôt et cotisations
    { key: 'seuils', tab: 'transition' }, // PAR-0114 Surveillance des seuils
    { key: 'prevision', tab: 'steer' }, // PAR-0115 Prévision et équipement
    { key: 'evolution', tab: 'transition' }, // PAR-0116 Passeport et évolution
  ],
  // Startup (steps 07 to 13, the operating startup): PAR-0123 to PAR-0129.
  'PUB-04': [
    { key: 'active', tab: 'company' }, // PAR-0123 Passer en startup active
    { key: 'revenus', tab: 'sales' }, // PAR-0124 Produits et revenus
    { key: 'acquisition', tab: 'validation' }, // PAR-0125 Acquisition et fidélisation
    { key: 'autonomie', tab: 'steer' }, // PAR-0126 Budget, trésorerie et autonomie
    { key: 'levee', tab: 'funding' }, // PAR-0127 Croissance et levée
    { key: 'investisseurs', tab: 'funding' }, // PAR-0128 Investisseurs et dossier
    { key: 'revue', tab: 'validation' }, // PAR-0129 Revue et décision
  ],
  // Micro-entreprise: PAR-0130 to PAR-0141.
  'PUB-05': [
    { key: 'profil', tab: 'company' }, // PAR-0130 Profil du commerce
    { key: 'caisse', tab: 'home' }, // PAR-0131 Caisse d’ouverture
    { key: 'comptant', tab: 'home' }, // PAR-0132 Vente au comptant
    { key: 'credit', tab: 'sales' }, // PAR-0133 Vente à crédit ou facture
    { key: 'recouvrement', tab: 'sales' }, // PAR-0134 Recouvrement
    { key: 'achats', tab: 'purchasing' }, // PAR-0135 Achats et fournisseurs
    { key: 'stock', tab: 'stock' }, // PAR-0136 Stock simplifié
    { key: 'charges', tab: 'steer' }, // PAR-0137 Charges et coûts
    { key: 'seuil', tab: 'steer' }, // PAR-0138 Seuil de rentabilité
    { key: 'bfr', tab: 'steer' }, // PAR-0139 Besoin en fonds de roulement
    { key: 'reappro', tab: 'purchasing' }, // PAR-0140 Réapprovisionner
    { key: 'financement', tab: 'funding' }, // PAR-0141 Obligations et financement
  ],
  // PME: PAR-0142 to PAR-0154.
  'PUB-06': [
    { key: 'espace', tab: 'company' }, // PAR-0142 Espace et habilitations
    { key: 'import', tab: 'documents' }, // PAR-0143 Import des données comptables
    { key: 'ventes', tab: 'sales' }, // PAR-0144 Ventes et créances
    { key: 'importexport', tab: 'trade' }, // 2026-12-26: the import-export file (R27: a PME may import or export)
    { key: 'resultat', tab: 'accounting' }, // PAR-0145 Situation et résultat
    { key: 'ratios', tab: 'analytics' }, // PAR-0146 Ratios et coûts
    { key: 'tresorerie', tab: 'steer' }, // PAR-0147 Position de trésorerie
    { key: 'bfr', tab: 'steer' }, // PAR-0148 BFR et cycle
    { key: 'budget', tab: 'steer' }, // PAR-0149 Budget et réalisé
    { key: 'projets', tab: 'projects' }, // PAR-0150 Projets financiers
    { key: 'risques', tab: 'risks' }, // PAR-0151 Risques et dette
    { key: 'factures', tab: 'funding' }, // PAR-0152 Mobilisation des factures
    { key: 'financement', tab: 'tools' }, // PAR-0153 Orientation du financement
    { key: 'passeport', tab: 'funding' }, // PAR-0154 Passeport et clôture
  ],
  // PMI: PAR-0155 to PAR-0167.
  'PUB-07': [
    { key: 'perimetre', tab: 'production' }, // PAR-0155 Périmètre industriel
    { key: 'nomenclatures', tab: 'production' }, // PAR-0156 Nomenclatures et gammes
    { key: 'ordres', tab: 'production' }, // PAR-0157 Ordres de fabrication
    { key: 'matieres', tab: 'production' }, // PAR-0158 Consommation des matières
    { key: 'capacite', tab: 'production' }, // PAR-0159 Capacité et charge
    { key: 'qualite', tab: 'production' }, // PAR-0160 Qualité et rebuts
    { key: 'revient', tab: 'production' }, // PAR-0161 Coûts de revient
    { key: 'marge', tab: 'production' }, // PAR-0162 Marge par référence
    { key: 'appro', tab: 'purchasing' }, // PAR-0163 Approvisionnements
    { key: 'importexport', tab: 'trade' }, // 2026-12-26: the import-export file (R27: a PMI may import or export)
    { key: 'bfr', tab: 'steer' }, // PAR-0164 BFR industriel
    { key: 'maintenance', tab: 'production' }, // PAR-0165 Maintenance et énergie
    { key: 'investissement', tab: 'projects' }, // PAR-0166 Investissement et arbitrage
    { key: 'dossier', tab: 'funding' }, // PAR-0167 Dossier de financement et clôture
  ],
  // Micro-importation: PAR-0168 to PAR-0177.
  'PUB-08': [
    { key: 'situation', tab: 'trade' }, // PAR-0168 Vérifier ma situation
    { key: 'operation', tab: 'trade' }, // PAR-0169 Créer une opération
    { key: 'achat', tab: 'trade' }, // PAR-0170 Enregistrer l’achat à l’étranger
    { key: 'cout', tab: 'trade' }, // PAR-0171 Coût rendu
    { key: 'reception', tab: 'stock' }, // PAR-0172 Réceptionner les marchandises
    { key: 'prix', tab: 'trade' }, // PAR-0173 Prix cible et marge
    { key: 'pieces', tab: 'trade' }, // PAR-0174 Pièces et déclarations
    { key: 'pilotage', tab: 'home' }, // PAR-0175 Piloter les opérations
    { key: 'tresorerie', tab: 'steer' }, // PAR-0176 Besoin de trésorerie
    { key: 'journal', tab: 'trade' }, // PAR-0177 Journal des opérations et limites
  ],
  // Commerce international: PAR-0178 to PAR-0189.
  'PUB-09': [
    { key: 'operation', tab: 'trade' }, // PAR-0178 Qualifier une opération
    { key: 'dossier', tab: 'trade' }, // 2026-12-26: the file of the operation — its circuit, its tasks, its deadlines
    { key: 'partenaire', tab: 'trade' }, // PAR-0179 Vérifier le partenaire
    { key: 'socle', tab: 'trade' }, // 2026-12-26: counterparty, contract, compliance, domiciliation and its tax
    { key: 'incoterms', tab: 'trade' }, // PAR-0180 Comparer les Incoterms
    { key: 'paiement', tab: 'trade' }, // PAR-0181 Moyens de paiement
    { key: 'exposition', tab: 'trade' }, // PAR-0182 Montants exposés au change
    { key: 'change', tab: 'trade' }, // PAR-0183 Simuler une variation de change
    { key: 'transport', tab: 'trade' }, // PAR-0184 Transport et expédition
    { key: 'banque', tab: 'trade' }, // PAR-0185 Étapes bancaires et documentaires
    { key: 'reglements', tab: 'trade' }, // 2026-12-26: payments, documentary credits and collections, guarantees
    { key: 'douane', tab: 'trade' }, // PAR-0186 Documents douaniers
    { key: 'marge', tab: 'trade' }, // PAR-0187 Coût rendu et marge
    { key: 'risques', tab: 'trade' }, // PAR-0188 Risques pays, transport et partenaire
    { key: 'cloture', tab: 'trade' }, // 2026-12-26: the bank's clearance, the internal review, the closing
    { key: 'pilotage', tab: 'home' }, // PAR-0189 Piloter les opérations
  ],
  // Diaspora: PAR-0190 to PAR-0199.
  'PUB-10': [
    { key: 'patrimoine', tab: 'patrimony' }, // PAR-0190 Patrimoine dans plusieurs pays
    { key: 'actif', tab: 'patrimony' }, // PAR-0191 Documenter un actif
    { key: 'projet', tab: 'projects' }, // PAR-0192 Créer un projet à distance
    { key: 'jalons', tab: 'projects' }, // PAR-0193 Suivre le plan de réalisation
    { key: 'depenses', tab: 'projects' }, // PAR-0194 Justifier les dépenses
    { key: 'ecart', tab: 'projects' }, // PAR-0195 Budget et réalisé
    { key: 'change', tab: 'projects' }, // PAR-0196 Effet du change sur un projet
    { key: 'demarches', tab: 'watch' }, // PAR-0197 Démarches d’investissement
    { key: 'controle', tab: 'home' }, // PAR-0198 Contrôler ses projets à distance
    { key: 'rapport', tab: 'projects' }, // PAR-0199 Partager un rapport
  ],
};

export const journeyOf = (publicKey) => PUBLIC_JOURNEYS[publicKey] ?? null;
