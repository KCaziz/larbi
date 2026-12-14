import { Router } from 'express';
import { getSegment, getSummary, getTheme, listTools, postUsageFit } from '../controllers/comparator.controller.js';
import { getExplorer } from '../controllers/explorer.controller.js';
import { getSimulator, listSimulators, runSimulation } from '../controllers/simulations.controller.js';
import { getFiscalSocial, postFiscalSocial } from '../controllers/fiscalSocial.controller.js';
import { FISCAL_SOCIAL_SCHEMAS } from '../validation/fiscalSocial.schemas.js';
import { getComparisonMeta, runComparison, runJobOfferComparison } from '../controllers/comparisons.controller.js';
import {
  compareScenarios,
  deleteScenario,
  getScenario,
  listScenarios,
  renameScenario,
  saveScenario,
} from '../controllers/scenarios.controller.js';
import { EXPLICIT_SEGMENTS, themeByKey } from '../constants/comparator.js';
import {
  getCatalogue,
  getControls,
  getPinpad,
  getService,
  getSummary as getPostalSummary,
  postAnnualTotal,
} from '../controllers/finPostal.controller.js';
import { annualTotalSchema, catalogueQuerySchema } from '../validation/finPostal.schemas.js';
import { getComparison, getCreditRules, getOffer, getOffers, postSimulate } from '../controllers/finCredit.controller.js';
import { offerQuerySchema, offerRefSchema, simulateCreditSchema } from '../validation/finCredit.schemas.js';
import { simulatorByKey } from '../constants/simulators.js';
import { requireAdult, requireAuth } from '../middleware/auth.js';
import { publicReadLimiter } from '../middleware/rateLimit.js';
import { toolAccess } from '../middleware/toolAccess.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { SIMULATION_SCHEMAS } from '../validation/simulations.schemas.js';
import { comparisonSchema, jobOffersSchema, usageFitSchema } from '../validation/comparisons.schemas.js';
import { explorerQuerySchema } from '../validation/explorer.schemas.js';
import { calculateInvoice, invoiceExcel } from '../controllers/invoice.controller.js';
import { compareScenariosSchema, renameScenarioSchema, saveScenarioSchema } from '../validation/scenarios.schemas.js';
import { asyncRoute, uuidParam } from '../utils/asyncRoute.js';
import { HttpError } from '../utils/httpError.js';
import { getCountries } from '../controllers/tradeCountries.controller.js';

// Tools API (P4-01). Every tool is mounted behind toolAccess(<its key>): who may
// use it is decided once, in constants/tools.js, and enforced here.
const router = Router();
router.use(publicReadLimiter);

router.get('/', listTools);

// R45-A: the register of countries for international trade (FATF, EU, agreements), free to read.
router.get('/pays', asyncRoute(getCountries));

// Bank comparator (P4-06). Unknown rubric or segment: 404, like an unknown page.
const comparator = Router();
comparator.param('theme', (req, res, next, value) => (themeByKey(value) ? next() : next(new HttpError(404, 'Not found'))));
comparator.param('segment', (req, res, next, value) => (EXPLICIT_SEGMENTS.includes(value) ? next() : next(new HttpError(404, 'Not found'))));
comparator.get('/', asyncRoute(getSummary));
comparator.get('/themes/:theme', asyncRoute(getTheme));
comparator.get('/segments/:segment', asyncRoute(getSegment));
// "Adéquation à l'usage" (P4-13, écran ET06) : lit les mêmes données publiques
// que ci-dessus, poids fournis par la personne — aucune écriture.
comparator.post('/adequation', validateBody(usageFitSchema), asyncRoute(postUsageFit));
router.use('/comparator', ...toolAccess('comparateur-bancaire'), comparator);

// Référentiel Algérie Poste / CCP (P4-17). Libre d'accès comme le comparateur
// bancaire : ce sont des données de référence, pas des données de compte.
//
// Ce que ces routes NE servent PAS : les montants. Aucune des 75 fiches n'est
// publiable tant que la grille officielle datée n'est pas fournie, et la vue
// publique les retire en disant pourquoi — « non publié » et « gratuit » ne
// doivent jamais se ressembler.
const postal = Router();
postal.get('/', asyncRoute(getPostalSummary));
postal.get('/services', validateQuery(catalogueQuerySchema), asyncRoute(getCatalogue));
postal.get('/services/:id', asyncRoute(getService));
postal.get('/pinpad', asyncRoute(getPinpad));
postal.get('/controles', asyncRoute(getControls));
// Calcul pur, aucune écriture : la sélection vient du corps de la requête.
postal.post('/cout-annuel', validateBody(annualTotalSchema), asyncRoute(postAnnualTotal));
router.use('/postal', ...toolAccess('referentiel-postal'), postal);

// Simulateur de crédit (P4-02) et comparaison de financements (P4-15).
// Compte requis, comme le cahier des charges le demande pour les outils.
//
// Ce que ces routes servent : des MATHÉMATIQUES sur les chiffres saisis, et la
// liste de ce que le référentiel documente. Ce qu'elles ne servent pas : les
// taux des banques, parce qu'aucune des 25 fiches n'est publiable tant que le
// client n'a pas contrôlé les brochures officielles.
const credit = Router();
credit.param('ref', (req, res, next, value) => (offerRefSchema.safeParse(value).success ? next() : next(new HttpError(404, 'Not found'))));
credit.get('/regles', asyncRoute(getCreditRules));
credit.post('/simuler', validateBody(simulateCreditSchema), asyncRoute(postSimulate));
credit.get('/offres', validateQuery(offerQuerySchema), asyncRoute(getOffers));
credit.get('/offres/:ref', asyncRoute(getOffer));
credit.get('/comparaison', validateQuery(offerQuerySchema), asyncRoute(getComparison));
router.use('/credit', ...toolAccess('simulateur-credit'), credit);

// "Explorer" (P4-13, écran C20) : réservé aux 18 ans et plus (P3-18) — un
// compte est nécessaire pour connaître l'âge, donc `requireAdult` s'ajoute à
// l'accès "authenticated" du registre (constants/tools.js), qui ne le couvre pas.
const explorer = Router();
explorer.get('/', validateQuery(explorerQuerySchema), asyncRoute(getExplorer));
router.use('/explorateur', ...toolAccess('explorateur-financier'), requireAdult, explorer);

// FINCLUDIA simulators (P4-10). Pure compute: the body is validated, the maths
// run, nothing is read from or written to the database.
const simulations = Router();
simulations.param('key', (req, res, next, value) => (simulatorByKey(value) ? next() : next(new HttpError(404, 'Not found'))));
simulations.get('/', listSimulators);
simulations.get('/:key', getSimulator);
// The schema depends on the simulator, so it is picked per request — from the
// SAME registry that describes the form, which is why a field cannot be offered
// to the interface and refused by the server.
simulations.post('/:key', (req, res, next) => validateBody(SIMULATION_SCHEMAS[req.params.key])(req, res, next), runSimulation);
router.use('/simulations', ...toolAccess('simulateurs'), simulations);

// IFU, CNAS et CASNOS (2026-12-12): simulators too, in the same free access.
// They read the regulatory rules in force (confirmed, else provisional), nothing else.
const fiscalSocial = Router();
fiscalSocial.get('/', asyncRoute(getFiscalSocial));
fiscalSocial.post('/:kind(ifu|cnas|casnos)', (req, res, next) => validateBody(FISCAL_SOCIAL_SCHEMAS[req.params.kind])(req, res, next), asyncRoute(postFiscalSocial));
router.use('/fiscal-social', ...toolAccess('simulateurs'), fiscalSocial);

// Multi-criteria comparison and job-offer comparator (P4-12). Pure compute as
// well: the table is built from the body, nothing is stored.
const comparisons = Router();
comparisons.get('/', getComparisonMeta);
comparisons.post('/', validateBody(comparisonSchema), runComparison);
comparisons.post('/offres-emploi', validateBody(jobOffersSchema), runJobOfferComparison);
router.use('/comparaisons', ...toolAccess('comparaisons'), comparisons);

// Saved scenarios of the simulation workshop (P4-16, screen C18). Running a
// simulation needs no account (the client's C18 works "en mode découverte");
// KEEPING one does, because a scenario belongs to someone. Every route below
// requires a session, and every query filters on the owner.
const scenarios = Router();
scenarios.use(requireAuth);
scenarios.param('id', uuidParam);
scenarios.get('/', asyncRoute(listScenarios));
scenarios.post('/', validateBody(saveScenarioSchema), asyncRoute(saveScenario));
scenarios.post('/comparaison', validateBody(compareScenariosSchema), asyncRoute(compareScenarios));
scenarios.get('/:id', asyncRoute(getScenario));
scenarios.patch('/:id', validateBody(renameScenarioSchema), asyncRoute(renameScenario));
scenarios.delete('/:id', asyncRoute(deleteScenario));
router.use('/scenarios', ...toolAccess('simulateurs'), scenarios);

// Invoice generator (P4-03): checks and computes an invoice, and builds its Excel
// file. Stateless: nothing is stored. The PDF is the printed sheet (browser).
const invoices = Router();
invoices.post('/calcul', calculateInvoice);
invoices.post('/excel', asyncRoute(invoiceExcel));
router.use('/factures', ...toolAccess('generateur-facture'), invoices);

export default router;
