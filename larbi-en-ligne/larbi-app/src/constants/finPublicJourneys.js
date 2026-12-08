// R22-03 (2026-12-08, the client): « pour les parcours on doit travailler avec
// le cahier des charges des professionnels, pas comme le premier pour la
// gestion budgétaire ». Each professional public has its own start guide,
// read from tab 09_PARCOURS of the professionals' referential: its stages, in
// order, each leading to the part of the space where it is done. It replaces,
// in the professional and international spaces, the « premiers pas » of the
// personal budget management.
//
// The Start-uppeur (PUB-03) is not listed: its home is already its creation
// path (R27, finStartupValidation.service.js), the « Préparer création » stage.
export const PUBLIC_JOURNEYS = {
  // Profession libérale: Se déclarer → Enregistrer son activité → Facturer et
  // encaisser → Mesurer la rentabilité → Gérer ses projets → Vérifier et clôturer.
  'PUB-01': [
    { key: 'fiche', tab: 'company' },
    { key: 'activite', tab: 'sales' },
    { key: 'facturer', tab: 'sales' },
    { key: 'rentabilite', tab: 'steer' },
    { key: 'projets', tab: 'funding' },
    { key: 'cloturer', tab: 'accounting' },
  ],
  // Auto-entrepreneur: Démarrer → Suivre les recettes → Facturer → Piloter les
  // charges → Rester conforme → Progresser et financer.
  'PUB-02': [
    { key: 'fiche', tab: 'company' },
    { key: 'recettes', tab: 'sales' },
    { key: 'facturer', tab: 'sales' },
    { key: 'charges', tab: 'steer' },
    { key: 'conforme', tab: 'accounting' },
    { key: 'progresser', tab: 'transition' },
  ],
  // Startup: Créer espace société → Mesurer revenus → Protéger trésorerie →
  // Piloter produit → Préparer levée → Clôturer et partager.
  'PUB-04': [
    { key: 'fiche', tab: 'company' },
    { key: 'revenus', tab: 'sales' },
    { key: 'tresorerie', tab: 'steer' },
    { key: 'produit', tab: 'validation' },
    { key: 'levee', tab: 'funding' },
    { key: 'partager', tab: 'reports' },
  ],
  // Micro-entreprise: Paramétrer activité → Configurer produits → Vendre et
  // facturer → Suivre stock et marge → Gérer un projet → Financer et clôturer.
  'PUB-05': [
    { key: 'fiche', tab: 'company' },
    { key: 'produits', tab: 'stock' },
    { key: 'vendre', tab: 'sales' },
    { key: 'marge', tab: 'stock' },
    { key: 'projet', tab: 'risks' },
    { key: 'financer', tab: 'funding' },
  ],
  // PME: Ouvrir entreprise → Importer comptabilité → Analyser finances →
  // Prévoir et financer → Piloter projets → Clôturer & partager.
  'PUB-06': [
    { key: 'fiche', tab: 'company' },
    { key: 'importer', tab: 'documents' },
    { key: 'analyser', tab: 'steer' },
    { key: 'financer', tab: 'funding' },
    { key: 'projets', tab: 'risks' },
    { key: 'cloturer', tab: 'reports' },
  ],
  // PMI: Préparer usine → Structurer nomenclatures → Mesurer capacité →
  // Calculer rentabilité → Exécuter projets → Décider et clôturer.
  'PUB-07': [
    { key: 'usine', tab: 'production' },
    { key: 'nomenclatures', tab: 'production' },
    { key: 'capacite', tab: 'production' },
    { key: 'rentabilite', tab: 'analytics' },
    { key: 'projets', tab: 'risks' },
    { key: 'cloturer', tab: 'reports' },
  ],
  // Micro-importation (its screens, in the order of its journey).
  'PUB-08': [
    { key: 'operation', tab: 'trade' },
    { key: 'achat', tab: 'trade' },
    { key: 'cout', tab: 'trade' },
    { key: 'reception', tab: 'stock' },
    { key: 'prix', tab: 'sales' },
    { key: 'pieces', tab: 'documents' },
  ],
  // Commerce international.
  'PUB-09': [
    { key: 'operation', tab: 'trade' },
    { key: 'incoterms', tab: 'trade' },
    { key: 'change', tab: 'trade' },
    { key: 'transport', tab: 'trade' },
    { key: 'douane', tab: 'documents' },
    { key: 'marge', tab: 'trade' },
  ],
  // Diaspora.
  'PUB-10': [
    { key: 'patrimoine', tab: 'projects' },
    { key: 'projet', tab: 'projects' },
    { key: 'depenses', tab: 'projects' },
    { key: 'suivi', tab: 'projects' },
    { key: 'change', tab: 'projects' },
    { key: 'partager', tab: 'reports' },
  ],
};

export const journeyOf = (publicKey) => PUBLIC_JOURNEYS[publicKey] ?? null;
