import { MODEL_OF_PUBLIC, TOOLS_OF_MODE } from './finProjectDossier.js';
// R42 (2026-12-09, the client: « Pour la gestion de projet il faut qu'il y ait un espace dédié spécialement avec
// des fonctionnalités appropriées pour chaque public cible »). The project management is its own space, for every
// public (ECR-0177 to ECR-0182, « Tous les publics habilités »): portfolio, project and reference budget, project
// dashboard, milestones and deliverables, costs and commitments, risks and arbitrations.
//
// What differs from one public to another:
//   - the TYPES of project it runs, each with its model of weighted milestones (« Aucun projet : créer depuis
//     modèle »), read from its own screens: the mission of a liberal profession (ECR-0196), the equipment of an
//     auto-entrepreneur (PAR-0115), the prototype of a start-uppeur (ECR-0211), the product roadmap of a startup
//     (ECR-0219), the investment of a micro-entreprise (ECR-0226), of a PME (ECR-0233), the machine of a PMI
//     (ECR-0240), the projects in Algeria of the diaspora (ECR-0374);
//   - the FUNCTIONS of its projects:
//       client   the client of the project and the revenue expected from it: the margin of a mission, an order;
//       gain     the yearly gain expected from an investment: the payback;
//       funding  the funds confirmed and what remains to finance;
//       fx       expenses in another currency, at a dated and sourced rate;
//       remote   a project followed from abroad: its place, its manager on site, its shares with proxies.
// The weights of a model add up to 100; its labels are the screen's (projectsSpace.templates.<type>.<step>).

const MISSION = [['cadrage', 20], ['realisation', 50], ['livraison', 20], ['facturation', 10]];
const EQUIPMENT = [['devis', 20], ['financement', 30], ['achat', 30], ['miseEnService', 20]];
const PREMISES = [['etude', 20], ['travaux', 50], ['ouverture', 30]];

export const PROJECT_TYPES = {
  mission: MISSION,
  equipement: EQUIPMENT,
  cabinet: PREMISES,
  prestation: [['etude', 30], ['lancement', 40], ['premiersClients', 30]],
  commande: [['devis', 20], ['realisation', 60], ['livraison', 20]],
  prototype: [['cahier', 20], ['construction', 50], ['tests', 30]],
  marche: [['entretiens', 40], ['analyse', 30], ['decision', 30]],
  creation: [['statuts', 30], ['formalites', 40], ['compte', 30]],
  produit: [['specification', 20], ['developpement', 50], ['lancement', 30]],
  lancement: [['plan', 30], ['campagne', 40], ['bilan', 30]],
  levee: [['dossier', 30], ['rencontres', 40], ['closing', 30]],
  local: PREMISES,
  gamme: [['selection', 30], ['approvisionnement', 40], ['miseEnVente', 30]],
  investissement: [['etude', 20], ['financement', 20], ['realisation', 40], ['miseEnService', 20]],
  client: MISSION,
  organisation: [['cadrage', 30], ['deploiement', 50], ['bilan', 20]],
  machine: [['etude', 20], ['commande', 30], ['installation', 30], ['miseEnService', 20]],
  capacite: [['etude', 20], ['travaux', 50], ['montee', 30]],
  qualite: [['diagnostic', 30], ['actions', 50], ['mesure', 20]],
  entrepot: [['etude', 30], ['amenagement', 50], ['ouverture', 20]],
  vehicule: [['devis', 30], ['financement', 30], ['achat', 40]],
  export: [['etude', 30], ['partenaires', 30], ['premiereOperation', 40]],
  logistique: [['cahier', 30], ['prestataire', 30], ['miseEnPlace', 40]],
  certification: [['diagnostic', 30], ['miseEnConformite', 40], ['obtention', 30]],
  // The diaspora's projects in Algeria, by their nature (ECR-0374).
  construction: [['terrain', 20], ['permis', 20], ['grosOeuvre', 40], ['finitions', 20]],
  immobilier: [['recherche', 30], ['acquisition', 50], ['miseEnLocation', 20]],
  agriculture: [['terrain', 30], ['equipement', 40], ['recolte', 30]],
  commerce: [['local', 30], ['stock', 40], ['ouverture', 30]],
  industrie: [['etude', 20], ['equipement', 40], ['demarrage', 40]],
  services: [['etude', 30], ['lancement', 40], ['premiersClients', 30]],
  autre: [],
};
export const PROJECT_TYPE_KEYS = Object.keys(PROJECT_TYPES);

// The types that are an investment: their yearly gain gives a payback.
export const INVESTMENT_TYPES = ['equipement', 'cabinet', 'local', 'investissement', 'machine', 'capacite', 'qualite', 'entrepot', 'vehicule', 'construction', 'immobilier', 'agriculture', 'industrie'];
// The types done for a client: its expected revenue gives a margin.
export const CLIENT_TYPES = ['mission', 'commande', 'prestation', 'client', 'export'];

export const PROJECT_SPACE_BY_PUBLIC = {
  'PUB-01': { types: ['mission', 'equipement', 'cabinet', 'autre'], functions: ['client', 'gain'] },
  'PUB-02': { types: ['commande', 'prestation', 'equipement', 'autre'], functions: ['client', 'gain'] },
  'PUB-03': { types: ['prototype', 'marche', 'creation', 'autre'], functions: ['funding'] },
  'PUB-04': { types: ['produit', 'lancement', 'levee', 'autre'], functions: ['client', 'funding'] },
  'PUB-05': { types: ['local', 'equipement', 'gamme', 'autre'], functions: ['gain', 'funding'] },
  'PUB-06': { types: ['investissement', 'client', 'organisation', 'export', 'autre'], functions: ['client', 'gain', 'funding', 'fx'] },
  'PUB-07': { types: ['machine', 'capacite', 'qualite', 'produit', 'autre'], functions: ['gain', 'funding', 'fx'] },
  'PUB-08': { types: ['gamme', 'entrepot', 'vehicule', 'autre'], functions: ['gain', 'fx'] },
  'PUB-09': { types: ['export', 'logistique', 'certification', 'autre'], functions: ['client', 'fx'] },
  'PUB-10': { types: ['construction', 'immobilier', 'agriculture', 'commerce', 'industrie', 'services', 'autre'], functions: ['gain', 'funding', 'fx', 'remote'] },
};
// An organisation created before the publics: every type, every function.
const ANY = { types: PROJECT_TYPE_KEYS, functions: ['client', 'gain', 'funding', 'fx', 'remote'] };
export const projectSpaceOf = (publicKey) => PROJECT_SPACE_BY_PUBLIC[publicKey] ?? ANY;

/** The frame of the project space of a public, as the screen reads it: its types with their models, its functions. */
export function projectFrame(publicKey) {
  const own = projectSpaceOf(publicKey);
  return {
    types: own.types.map((key) => ({ key, jalons: PROJECT_TYPES[key].map(([step, weight]) => ({ step, weight })), investissement: INVESTMENT_TYPES.includes(key), client: CLIENT_TYPES.includes(key) })),
    fonctions: own.functions,
    // R45-C: the business model a project of this public starts from, and the models it may choose.
    modeleParDefaut: MODEL_OF_PUBLIC[publicKey] ?? 'GP06',
    modes: TOOLS_OF_MODE,
  };
}

// ECR-0181: committed (an order, a contract), then invoiced; paid is a date of its own.
export const EXPENSE_STAGES = ['committed', 'invoiced'];
