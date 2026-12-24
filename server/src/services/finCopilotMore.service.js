import { publicDashboards } from './finBusinessDashboards.service.js';
import { businessDashboard, businessCashPlan } from './finBusiness.service.js';
import { ratiosInAlert } from './finRatios.service.js';
import { validationBoard } from './finStartupValidation.service.js';
import { listOperations, operationScenario } from './finTrade.service.js';
import { INCOTERMS, OPEN_OPERATION_STATUSES } from '../constants/finTrade.js';
import { convert } from './finTradeView.service.js';

/**
 * test.txt E1 (2026-12-22) — the copilot of the professional spaces, from 8 closed questions to those of the client's
 * 17_COPILOTE (BOT-001 … BOT-111) that the application can really answer.
 *
 * Three kinds, all deterministic — no generation, no guess, no free answer:
 *   - `indicators`  the question is answered by the figures of the dashboards the organisation already has (the same engine, the
 *                   same formulas, the same « non calculé » when the data is missing — never 0). A figure the organisation's
 *                   public does not follow is said so, never invented.
 *   - `rows`        the open invoices to chase, oldest first.
 *   - `go`          a question about « where » or « how to do »: the answer is the part of the space that does it, opened on
 *                   a click, only if the person's role reaches it (the screen checks).
 *
 * A question the closed list does not recognise answers the menu — never an improvised sentence (the client: « aucune
 * réponse libre »).
 */

// What each question reads: the sources of the dashboards' indicators (finBusinessDashboards.service.js).
export const INDICATOR_INTENTS = [
  { intent: 'margin', sources: ['marge', 'contribution'], words: ['marge', 'rentable', 'margin', 'هامش'] },
  { intent: 'runway', sources: ['autonomie'], words: ['autonomie', 'combien de mois', 'mois puis je tenir', 'mois restants', 'tenir', 'runway', 'months left', 'how long can', 'كم شهر', 'الاستقلالية'] },
  { intent: 'breakEven', sources: ['seuil'], words: ['seuil de rentabilite', 'rentabilite', 'break even', 'breakeven', 'نقطة التعادل'] },
  { intent: 'bfr', sources: ['bfr', 'delaiClients', 'delaiFournisseurs'], words: ['bfr', 'besoin en fonds', 'immobilise', 'working capital', 'رأس المال العامل', 'cash baisse', 'tresorerie baisse', 'pourquoi ma tresorerie', 'pourquoi mon cash', 'cash diminue', 'cash dropping', 'cash falling', 'تنخفض خزينتي'] }, // TST-00079 (24/12): « pourquoi mon cash baisse ? » opens the working capital.
  { intent: 'mrr', sources: ['mrr'], words: ['mrr', 'revenu recurrent', 'recurring revenue', 'الإيراد المتكرر'] },
  { intent: 'threshold', sources: ['aeSeuil'], words: ['seuil', 'plafond', 'proche d un seuil', 'threshold', 'ceiling', 'سقف', 'عتبة'] },
  { intent: 'provision', sources: ['aeProvision', 'aeCotisations'], words: ['provision', 'provisionner', 'set aside', 'مخصص'] },
  { intent: 'deadlines', sources: ['obligations30'], words: ['echeance', 'echeances', 'deadline', 'due date', 'موعد'] },
  { intent: 'forecast', sources: ['semainesEnTension', 'besoin13'], words: ['13 semaines', 'prevision', 'forecast', '13 weeks', 'توقع'] },
  { intent: 'projectBudget', sources: ['projetsDisponible', 'projetsEcart', 'projetsAFinancer'], words: ['reste t il a depenser', 'reste a depenser', 'budget reste', 'budget restant', 'remaining budget', 'ما تبقى من الميزانية'] },
  { intent: 'projectMilestones', sources: ['projetsAvancement', 'projetsEnRetard'], words: ['jalon', 'jalons', 'avancement', 'milestone', 'milestones', 'progress of my', 'مراحل'] },
  { intent: 'projectProofs', sources: ['projetsJustifie', 'projetsNonJustifie'], words: ['justifie', 'justifies', 'non justifie', 'unjustified', 'justified', 'مبرر'] },
  { intent: 'exchange', sources: ['exposeChange'], words: ['impact du change', 'le change', 'taux de change', 'exchange rate', 'currency exposure', 'سعر الصرف'] },
];

// The questions that only point to the part of the space that does the job (the tab key of the space).
export const GO_INTENTS = [
  { intent: 'goCreate', tab: 'company', words: ['creer mon entreprise', 'creer une entreprise', 'create my business', 'إنشاء مؤسستي'] },
  // BOT-021 (24/12): the comparators of schemes, offers and Islamic financing are in the tools, not in the funding part.
  { intent: 'goCompareFunding', tab: 'tools', words: ['comparer les financements', 'comparer les financement', 'comparer des financements', 'comparer des financement', 'comparer mes financements', 'comparer mes financement', 'comparatif des financements', 'comparer les credits', 'comparer les offres de financement', 'compare financing', 'compare the financing', 'مقارنة التمويل'] },
  { intent: 'goFinancing', tab: 'funding', words: ['financement', 'financements', 'financer', 'financeurs', 'quelle solution', 'levee', 'financing', 'تمويل'] },
  { intent: 'goCrowdfunding', tab: 'funding', words: ['participatif', 'crowdfunding', 'تمويل تشاركي'] },
  { intent: 'goPassport', tab: 'funding', words: ['passeport', 'passport', 'جواز'] },
  { intent: 'goInvoice', tab: 'sales', words: ['facturation', 'facturer', 'creer une facture', 'nouvelle facture', 'devis', 'avoir', 'impaye', 'impayes', 'issue an invoice', 'quote', 'credit note', 'إصدار فاتورة'] },
  // BOT-010, BOT-096 (24/12): buying equipment or a machine is a simulation (cash or credit or lease), not a purchase order.
  { intent: 'goEquipment', tab: 'tools', words: ['acheter un equipement', 'acheter une machine', 'une machine', 'un equipement', 'equipement', 'materiel', 'acheter du materiel', 'acheter un materiel', 'buy equipment', 'buy a machine', 'شراء معدات', 'شراء آلة'] },
  { intent: 'goPurchasing', tab: 'purchasing', words: ['acheter une', 'acheter un', 'commander', 'achat', 'achats', 'purchase', 'شراء'] },
  { intent: 'goProject', tab: 'projects', words: ['projet', 'projets', 'creer un projet', 'nouveau projet', 'create a project', 'إنشاء مشروع'] },
  { intent: 'goDocuments', tab: 'documents', words: ['quels documents', 'documents necessaires', 'documents pour financer', 'pieces a fournir', 'required documents', 'documents for', 'الوثائق المطلوبة'] },
  { intent: 'goImport', tab: 'documents', words: ['importer', 'import my file', 'import file', 'استيراد ملف'] },
  { intent: 'goReport', tab: 'reports', words: ['rapport', 'ratios', 'report', 'تقرير'] },
  { intent: 'goClosing', tab: 'accounting', words: ['cloturer', 'cloture', 'synchroniser', 'cloture du mois', 'close the month', 'إقفال'] },
  { intent: 'goPayroll', tab: 'payroll', words: ['paie', 'bulletin', 'payroll', 'salaire', 'الأجور'] },
  { intent: 'goLeave', tab: 'hr', words: ['conge', 'conges', 'absence', 'absences', 'qui est disponible', 'leave', 'available staff', 'إجازة', 'غياب'] },
  { intent: 'goTrade', tab: 'trade', words: ['incoterm', 'import export', 'douane', 'customs', 'commerce exterieur', 'justificatifs manquent', 'cout rendu', 'landed cost', 'tresorerie pour mon voyage', 'export', 'voyage', 'trip', 'الجمارك'] },
  { intent: 'goWatch', tab: 'watch', words: ['veille', 'newsletter', 'abonnement', 'nouveau texte', 'nouvelle loi', 'changement de loi', 'regulatory watch', 'new law', 'المراقبة'] },
  { intent: 'goAccounting', tab: 'accounting', words: ['comptable', 'comptabilite', 'ecriture', 'plan de compte', 'plan comptable', 'debit', 'accounting', 'journal entry', 'محاسبة'] },
  { intent: 'goTeam', tab: 'team', words: ['equipe', 'team', 'inviter', 'الفريق'] },
  { intent: 'goPilot', tab: 'steer', words: ['ou est ma tresorerie', 'where is my cash', 'pilotage', 'أين خزينتي'] },
  { intent: 'goProduction', tab: 'production', words: ['machine', 'atelier', 'cout unitaire', 'coute mon produit', 'workshop', 'unit cost', 'production', 'الإنتاج'] },
  { intent: 'goCredit', tab: 'funding', words: ['credit professionnel', 'pret professionnel', 'capacite d emprunt', 'capacite de remboursement', 'business loan', 'borrowing capacity', 'قرض مهني'] },
  { intent: 'goLeasing', tab: 'funding', words: ['leasing', 'ijara', 'mourabaha', 'murabaha', 'location financement', 'إيجار تمويلي', 'مرابحة'] },
  { intent: 'goStockPlace', tab: 'stock', words: ['entrepot', 'entrepots', 'rupture de stock', 'ruptures', 'warehouse', 'stockout', 'مستودع'] },
  { intent: 'goRisks', tab: 'risks', words: ['dette', 'risque', 'risques', 'debt', 'risk', 'مخاطر'] },
];

// BOT-026 … BOT-042 (24/12): the answer of a theme also carries the figures of the dashboards that measure it — the same engine,
// the same « non calculé » — when the organisation's public follows them; a theme without such a figure only opens its part.
export const GO_FIGURES = {
  goInvoice: ['caFacture', 'creances', 'echu'],
  goEquipment: ['tresorerieDisponible', 'tresorerie', 'detteFinanciere'],
  goCredit: ['couvertureDette', 'detteFinanciere', 'solvabilite'],
  goLeasing: ['detteFinanciere', 'couvertureDette'],
  goProject: ['projetsAvancement', 'projetsEnRetard', 'projetsDisponible'],
  goPayroll: ['partCoutsPersonnel'],
  goWatch: ['obligations30', 'obligationsEnRetard'],
  goClosing: ['obligationsEnRetard'],
  goStockPlace: ['stock', 'rotationStock', 'rupturesCritiques'],
  goFinancing: ['besoin13', 'tresorerieDisponible'],
};

/** « Je suis perdu » and the like: the parts of the space, one click each — never a guess. */
export const LOST_WORDS = ['perdu', 'je ne trouve pas', 'cette fonction', 'aide', 'lost', 'help', 'can t find', 'ضائع', 'مساعدة'];

// BOT-016 (test.txt E4): « Quels ratios se dégradent ? » — the ratios past the limits the organisation set. First, so that its words win over « ratios » of the reports.
export const RATIO_INTENT = { intent: 'ratiosDegrading', words: ['ratios se degradent', 'ratio se degrade', 'ratios degrades', 'ratios deteriorating', 'which ratios', 'ratios worsening', 'نسب تتدهور'] };

// BOT-052 « Où en est mon MVP ? » : the proofs accepted so far — hypotheses validated and milestones reached, as the start-up wrote them.
export const MVP_INTENT = { intent: 'mvp', words: ['mon mvp', 'mvp', 'preuves acceptees', 'ou en est mon produit', 'where is my mvp', 'mvp progress', 'منتجي الأولي'] };

// BOT-063 … BOT-086 (17_COPILOTE): the menu of each module. Asked by its name, the copilot does not guess a figure: it lists the parts
// of the space (`tabs`) or the pages (`to`) that do the job, one click each; the screen only opens what the person's role reaches.
// A module this application does not have (« Bourse Lab ») is absent: it is never answered with a made-up menu.
// BOT-076 (2026-12-23): the cohorts — programme, cohort, session, status — open on the learner's « Mes cohortes » page.
export const MODULE_MENUS = [
  { code: 'FAC', tabs: ['sales'], words: ['facturation professionnelle', 'module facturation', 'invoicing module', 'الفوترة المهنية'] },
  { code: 'COM', tabs: ['accounting'], words: ['module comptabilite', 'accounting module', 'وحدة المحاسبة'] },
  { code: 'ERP', tabs: ['stock', 'purchasing', 'production'], words: ['erp', 'gestion des stocks et achats', 'stocks et achats'] },
  { code: 'PAY', tabs: ['payroll'], words: ['paie employeur', 'module paie', 'payroll module'] },
  { code: 'RH', tabs: ['hr'], words: ['gestion rh', 'ressources humaines', 'human resources', 'الموارد البشرية'] },
  { code: 'PRJ', tabs: ['projects'], words: ['module projets', 'gestion de projets', 'projects module', 'إدارة المشاريع'] },
  { code: 'MIC', tabs: ['trade'], words: ['micro importation', 'micro import', 'micro importer', 'micro-import', 'الاستيراد المصغر'] },
  { code: 'DIA', tabs: ['projects', 'patrimony'], words: ['diaspora projets', 'projet diaspora', 'espace diaspora', 'الجالية'] },
  { code: 'FND', tabs: ['funding'], words: ['financement professionnel', 'professional financing', 'التمويل المهني'] },
  { code: 'CFD', tabs: ['funding'], words: ['financement participatif', 'crowdfunding'] },
  { code: 'COU', tabs: ['funding'], words: ['courtage', 'orientation financement', 'brokerage', 'السمسرة'] },
  { code: 'CAB', to: '/cabinet', words: ['espace comptable', 'cabinet comptable', 'accountant space', 'فضاء المحاسب'] },
  { code: 'COH', to: '/app/mes-cohortes', words: ['mes cohortes', 'cohorte', 'programme de formation', 'session de formation', 'my cohorts', 'cohort', 'الأفواج', 'فوج'] },
  { code: 'EDU', to: '/formation', words: ['formations et progression', 'mes formations', 'training and progress', 'التكوين والتقدم'] },
  { code: 'RGL', tabs: ['watch'], words: ['reglementation et veille', 'reglementation', 'regulation and watch', 'التنظيم والمراقبة'] },
  { code: 'NWS', tabs: ['watch'], words: ['lettre d information', 'bulletin reglementaire', 'la newsletter', 'النشرة'] },
  { code: 'RCH', tabs: ['tools'], words: ['recherche guidee', 'guided search', 'البحث الموجه'] },
  { code: 'BOT', tabs: ['tools'], words: ['chatbot et copilote', 'le copilote', 'the copilot', 'المساعد'] },
  { code: 'PLT', tabs: ['documents', 'tools'], words: ['plateforme et echanges', 'imports et echanges', 'platform and exchanges', 'المنصة والتبادل'] },
  { code: 'LIB', tabs: ['steer', 'sales', 'reports'], words: ['espace liberal', 'profession liberale', 'liberal space'] },
  { code: 'AE', tabs: ['steer', 'sales', 'reports'], words: ['espace auto entrepreneur', 'auto entrepreneur space', 'فضاء المقاول الذاتي'] },
  { code: 'STP', tabs: ['validation', 'projects', 'steer'], words: ['espace startup', 'espace start up', 'startup space'] },
  { code: 'CFO', tabs: ['steer', 'analytics', 'reports'], words: ['pilotage pme', 'pilotage pmi', 'pilotage financier', 'financial steering'] },
];
const MODULE_INTENTS = MODULE_MENUS.map((m) => ({ intent: `menu${m.code}`, words: m.words }));

// QUESTIONS_AU_CLIENT points 10 to 13 (validated 2026-12-22): stage and label, prospects converted, pilot progress, sprint velocity.
export const STEERING_INTENT = { intent: 'steering', words: ['stade', 'label', 'prospects convertis', 'prospect', 'progression du pilotage', 'velocite', 'sprint', 'stage and label', 'velocity', 'مؤشرات القيادة'] };
// BOT-017 and BOT-025 (23/12): before « financement » of GO_INTENTS, so that their own words win.
export const FACTORING_INTENT = { intent: 'factoringCheck', words: ['financer mes factures', 'factures mobilisables', 'affacturage', 'finance my invoices', 'factoring', 'تمويل فواتيري'] };
export const SHARED_INTENT = { intent: 'sharedFiles', words: ['dossiers financeurs', 'ai je partage', 'dossiers partages', 'shared with financers', 'shared files', 'الملفات المشتركة'] };
// BOT-089 and BOT-090 (23/12): the acquisition cost of the start-up, and the effect of a fundraising round.
export const CAC_INTENT = { intent: 'cacQuestion', words: ['cout d acquisition', 'acquisition cost', 'customer acquisition', 'تكلفة الاكتساب'] };
export const ROUND_INTENT = { intent: 'roundEffect', words: ['effet aurait cette levee', 'effet d une levee', 'effet de la levee', 'dilution', 'effect of this round', 'effect of a round', 'التخفيف'] };
// BOT-050 (23/12): the margin of each service, from the profitability screen of the liberal profession and the micro-enterprise.
export const MISSION_INTENT = { intent: 'missionMargin', words: ['mission est elle rentable', 'mission rentable', 'missions rentables', 'prestations rentables', 'rentabilite de mes prestations', 'rentabilite par mission', 'is my mission profitable', 'profitable mission', 'هل مهمتي مربحة'] };
// BOT-023 (R60-57): « Quelle est ma prochaine action ? » — the plan of actions: the rules raised, then the open actions.
export const NEXT_INTENT = { intent: 'nextAction', words: ['prochaine action', 'prochaines actions', 'que dois je faire', 'quoi faire maintenant', 'next action', 'what should i do next', 'الإجراء التالي'] };
// CAL-0493, BOT-033, BOT-040, BOT-041 (2026-12-24): the right each part of the space needs. The copilot opens a part only
// for someone who has that right (the HR manager reaches payroll and leave without reading the finances); without it the
// question is refused, never answered with a closed door. An intent not listed here follows the right to read the figures
// (the accounting parts too: a public without the books module has no ledger right, yet its copilot still points to them).
export const INTENT_RIGHT = {
  goPayroll: 'payroll.read',
  goLeave: 'hr.read',
  goTrade: 'trade.read',
  goProduction: 'production.read',
  goStockPlace: 'stock.read',
  goPurchasing: 'purchase.read',
  goProject: 'project.read',
};

/** The right that opens an intent; the right to read the figures when it has none of its own. */
export const rightOf = (intent) => INTENT_RIGHT[intent] ?? 'finance.read';

// CAL-0494 (2026-12-24): the fields an intent needs before it can answer, listed and versioned — a change of the list
// is a new version, and each « missing field » answer says which version it follows.
export const REQUIRED_FIELDS = {
  version: 1,
  intents: { invoiceStatus: ['invoiceNumber'], clientBalance: ['client'], cashNegative: ['openingBalance'] },
};

/** The answer that asks for one missing field, with the list it comes from. */
export const needing = (intent, field, extra = {}) => ({ intent, needs: field, required: REQUIRED_FIELDS.intents[intent] ?? [field], fieldsVersion: REQUIRED_FIELDS.version, ...extra });

export const MORE_INTENTS = [NEXT_INTENT, RATIO_INTENT, MVP_INTENT, STEERING_INTENT, FACTORING_INTENT, SHARED_INTENT, CAC_INTENT, ROUND_INTENT, MISSION_INTENT, ...INDICATOR_INTENTS, ...MODULE_INTENTS, ...GO_INTENTS, { intent: 'lost', words: LOST_WORDS }, { intent: 'whoOwes', words: ['relancer', 'relance', 'qui doit', 'qui me doit', 'chase', 'who owes', 'من يدين لي'] }];

/** Accents, punctuation and case removed: « Je n'ai pas… » and « je n ai pas » read the same. */
export const plain = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Open invoices to chase: the largest overdue amounts first, then the oldest due date. */
async function whoOwes(prisma, ctx) {
  const board = await businessDashboard(prisma, ctx, {});
  const rows = board.enRetard
    .filter((row) => row.sens === 'sale')
    .sort((a, b) => b.resteDu - a.resteDu || new Date(a.echeance) - new Date(b.echeance))
    .slice(0, 5)
    .map((row) => ({ number: row.numero, label: row.libelle ?? null, dueAt: row.echeance, outstanding: row.resteDu }));
  return { intent: 'whoOwes', rows, currency: ctx.business.currency };
}

/** The figures of the dashboards for the sources a question reads; a source the public does not follow is simply absent. */
async function indicatorsFor(prisma, ctx, entry) {
  const dashboards = await publicDashboards(prisma, ctx, {});
  const found = new Map();
  for (const board of dashboards.tableaux) {
    for (const indicator of board.indicateurs) {
      if (indicator.source && entry.sources.includes(indicator.source) && !found.has(indicator.source)) found.set(indicator.source, indicator);
    }
  }
  const indicators = entry.sources
    .filter((source) => found.has(source))
    .map((source) => {
      const { cle, reponse } = found.get(source);
      // The whole answer of the engine: the screen draws it with the same card as the dashboards (unit, « non calculé », warnings).
      return { key: cle, source, answer: reponse };
    });
  return { intent: entry.intent, indicators, currency: dashboards.devise };
}

// BOT-104 (R60-56): the four costs an Incoterm shares out. The organisation is the buyer of an import, the seller of an export.
const INCOTERM_CHARGES = ['exportClearance', 'mainCarriage', 'insurance', 'importClearance'];

/** BOT-104: what the Incoterm of an operation leaves to the organisation — from the table of the Incoterms, never a guess. */
export function incotermShare(operation) {
  const row = INCOTERMS.find((r) => r.code === operation.incoterm);
  if (!row) return null;
  const side = operation.kind === 'export' ? 'seller' : 'buyer';
  return { code: row.code, version: operation.incotermVersion ?? null, place: operation.namedPlace ?? null, side, mine: INCOTERM_CHARGES.filter((c) => row[c] === side), risk: row.risk };
}

/**
 * BOT-103 (R60-56): the cash a micro-import trip needs — the goods and the other costs entered, converted into the
 * organisation's currency. A cost without its rate cannot be converted: the total is then null and the costs left out are
 * counted, never a total that quietly ignores them (the same rule as the import cash simulation, R60-16).
 */
export function tripCashNeed(operation, base) {
  const lines = operation.costs.map((c) => ({ kind: c.kind, converted: convert(c.amount, c.currency, base, c.rate) }));
  if (lines.length === 0) return { goods: null, others: null, total: null, withoutRate: 0, lines: 0 };
  const part = (rows) => (rows.length === 0 ? 0 : rows.some((r) => r.converted === null) ? null : rows.reduce((x, r) => x + r.converted, 0));
  const goods = part(lines.filter((l) => l.kind === 'goods'));
  const others = part(lines.filter((l) => l.kind !== 'goods'));
  return { goods, others, total: goods === null || others === null ? null : goods + others, withoutRate: lines.filter((l) => l.converted === null).length, lines: lines.length };
}

/**
 * BOT-019, BOT-098 (R60-56): « Pourquoi le coût unitaire monte ? » / « Que coûte mon produit ? » — for each product, the
 * material cost per good unit of its last two finished orders (the figure of the order's card, ECR-0234) and the change
 * between them, beside the standard cost of its latest bill of materials. An order without a valued draw has no unit
 * cost: it is skipped, never counted as 0. The cause is read on the orders (draws, scrap) and the comparison of versions.
 */
export function unitCostTrend({ ordres = [], nomenclatures = [] }) {
  const byProduct = new Map();
  for (const o of ordres) {
    if (o.statut !== 'done' || o.coutMatiereUnitaire === null || o.coutMatiereUnitaire === undefined) continue;
    const list = byProduct.get(o.productId) ?? [];
    list.push(o);
    byProduct.set(o.productId, list);
  }
  const rows = [];
  for (const [productId, list] of byProduct) {
    list.sort((a, b) => new Date(a.closLe ?? 0) - new Date(b.closLe ?? 0));
    const last = list.at(-1);
    const previous = list.length > 1 ? list.at(-2) : null;
    const bom = nomenclatures.filter((n) => n.productId === productId).at(-1) ?? null;
    rows.push({
      productId,
      product: last.produit,
      order: last.numero,
      unitCost: last.coutMatiereUnitaire,
      previousOrder: previous?.numero ?? null,
      previousUnitCost: previous?.coutMatiereUnitaire ?? null,
      change: previous ? last.coutMatiereUnitaire - previous.coutMatiereUnitaire : null,
      scrap: last.quantiteRebut ?? null,
      standard: bom?.coutStandard?.total ?? null,
      bomChange: bom?.comparaison?.ecartCout ?? null,
    });
  }
  // The largest rise first: the question is « why does it rise ».
  return rows.sort((a, b) => (b.change ?? -Infinity) - (a.change ?? -Infinity)).slice(0, 5);
}

/** BOT-049 (R60-56): « Qui est disponible ? » — the staff under contract today, minus an approved absence covering today. */
export async function availableToday(prisma, ctx, now = new Date()) {
  const employees = await prisma.finBusinessEmployee.findMany({
    where: { businessId: ctx.business.id, startedAt: { lte: now }, OR: [{ endedAt: null }, { endedAt: { gte: now } }] },
    include: { absences: { where: { status: 'approved', startsAt: { lte: now }, endsAt: { gte: new Date(now.getTime() - 86_400_000) } } } },
    orderBy: { fullName: 'asc' },
  });
  // An absence ending today still covers today (its end date is a day, not an instant).
  const covers = (a) => new Date(a.startsAt) <= now && new Date(a.endsAt).toISOString().slice(0, 10) >= now.toISOString().slice(0, 10);
  const away = employees.filter((e) => e.absences.some(covers));
  return {
    date: now.toISOString().slice(0, 10),
    available: employees.filter((e) => !away.includes(e)).map((e) => ({ id: e.id, name: e.fullName, position: e.position })),
    away: away.map((e) => {
      const a = e.absences.find(covers);
      return { id: e.id, name: e.fullName, position: e.position, kind: a.kind, until: a.endsAt };
    }),
  };
}

/** The answer of one of the new questions, or null when the intent is not one of them. */
export async function answerMore(prisma, ctx, intent) {
  const entry = INDICATOR_INTENTS.find((i) => i.intent === intent);
  if (entry) {
    const answer = await indicatorsFor(prisma, ctx, entry);
    if (intent === 'forecast') {
      // The 13 weeks of cash are said in weeks, from the plan the organisation already reads.
      const plan = await businessCashPlan(prisma, ctx, {});
      return { ...answer, forecast: plan.depart ? { week: plan.premiereTension ?? null, lowest: plan.plusBas ?? null } : null };
    }
    // BOT-105 (R60-56): « Quel impact si le change évolue de 5 % ? » — for each open operation, the effect on its landed cost
    // of every foreign rate raised by 5 %, the same scenario as the operation's screen (« non calculé » without a rate).
    if (intent === 'exchange' && ctx.permissions.includes('trade.read')) {
      const open = (await listOperations(prisma, ctx)).filter((op) => OPEN_OPERATION_STATUSES.includes(op.status)).slice(0, 5);
      const fx = [];
      for (const op of open) {
        const sc = await operationScenario(prisma, ctx, op.id, { variation: 0.05 });
        fx.push({ id: op.id, label: op.label, variation: 0.05, before: sc.reference.total, after: sc.scenario.total, effect: sc.effet });
      }
      return { ...answer, fx };
    }
    return answer;
  }
  if (intent === 'whoOwes') return whoOwes(prisma, ctx);
  if (intent === 'steering') {
    if (!ctx.permissions.includes('finance.read')) return { intent, go: { tab: 'home' } };
    const { startupIndicators } = await import('./finStartupIndicators.service.js');
    return { intent, steering: await startupIndicators(prisma, ctx, {}) };
  }
  if (intent === 'mvp') {
    // « Avancement preuves acceptées »: only what the organisation wrote; nothing written is said, never a 0 %.
    if (!ctx.permissions.includes('validation.read')) return { intent, go: { tab: 'validation' } };
    const { indicateurs: i } = await validationBoard(prisma, ctx);
    return { intent, mvp: { hypotheses: i.hypotheses, validated: i.validees, milestones: i.jalons, reached: i.jalonsAtteints }, go: { tab: 'validation' } };
  }
  const menu = MODULE_MENUS.find((m) => `menu${m.code}` === intent);
  if (menu) return { intent, module: menu.code, ...(menu.tabs ? { goMany: menu.tabs.map((tab) => ({ tab })) } : {}), ...(menu.to ? { goTo: menu.to } : {}) };
  // BOT-023 (R60-57): the next action — what the rules raise now (cash in tension, a ratio past its limit, a critical risk
  // without a plan, a late review), then the open actions of the plan, late and high priority first. Nothing invented.
  if (intent === 'nextAction') {
    if (!ctx.permissions.includes('actions.read')) return { intent, goMany: ['sales', 'steer', 'accounting', 'documents', 'funding', 'reports'].map((tab) => ({ tab })) };
    const { actionPlan } = await import('./finActionPlan.service.js');
    const plan = await actionPlan(prisma, ctx);
    const open = plan.actions.filter((a) => a.statut === 'open').sort((a, b) => Number(b.enRetard) - Number(a.enRetard)).slice(0, 3);
    return { intent, go: { tab: 'steer' }, next: { raised: plan.declenchees.slice(0, 3), actions: open.map((a) => ({ id: a.id, title: a.titre, dueAt: a.echeance, late: a.enRetard, priority: a.priorite, owner: a.responsable?.nom ?? null })), none: plan.declenchees.length === 0 && open.length === 0 } };
  }
  if (intent === 'ratiosDegrading') return { intent, ratiosAlert: await ratiosInAlert(prisma, ctx) };
  // BOT-017: the invoices that meet the declared preliminary criteria, from the same check as the financing screen; the
  // partner alone decides. Without the right to read it, the part of the space only.
  if (intent === 'factoringCheck') {
    if (!ctx.permissions.includes('factoring.read')) return { intent, go: { tab: 'funding' } };
    const { financingCandidates } = await import('./finPassport.service.js');
    const c = await financingCandidates(prisma, ctx, {});
    return { intent, go: { tab: 'funding' }, factoring: { eligible: c.eligibles.length, excluded: c.exclues.length, amount: c.montantEligible } };
  }
  // BOT-089: the CAC of each channel for the latest period entered — marketing spent / new paying clients, « non
  // calculé » without new payers (never 0); the alert when it exceeds the margin per client.
  if (intent === 'cacQuestion') {
    if (!ctx.permissions.includes('validation.read')) return { intent, go: { tab: 'validation' } };
    const { startupLab } = await import('./finStartupLab.service.js');
    const lab = (await startupLab(prisma, ctx)).acquisition ?? { lignes: [], cohortes: [] };
    const last = lab.lignes.map((r) => r.periode).sort().at(-1) ?? null;
    const total = lab.cohortes.find((c) => c.periode === last)?.cac ?? null;
    return { intent, go: { tab: 'validation' }, cac: { period: last, total, rows: lab.lignes.filter((r) => r.periode === last).map((r) => ({ channel: r.canal, cac: r.cac, alert: r.alerteCac })) } };
  }
  // BOT-090: the round scenarios already entered, with the share the new capital would take in this simplified model.
  if (intent === 'roundEffect') {
    if (!ctx.permissions.includes('investors.read')) return { intent, go: { tab: 'funding' } };
    const { rounds } = await import('./finInvestors.service.js');
    const data = await rounds(prisma, ctx);
    return { intent, go: { tab: 'funding' }, rounds: data.scenarios.map((r) => ({ id: r.id, label: r.libelle, investorsShare: r.resultat.partInvestisseurs, dilution: r.resultat.dilution })) };
  }
  // BOT-050: each service of the period with its revenue, its margin and its margin per hour; « non calculé » when its
  // direct cost is not known (never 0). The profitability screen belongs to the liberal profession and the micro-enterprise.
  if (intent === 'missionMargin') {
    const open = ['PUB-01', 'PUB-05'].includes(ctx.business.publicKey);
    if (!open || !ctx.permissions.includes('reports.read')) return { intent, go: { tab: 'reports' } };
    const { profitability } = await import('./finProfitability.service.js');
    const p = await profitability(prisma, ctx, {});
    return {
      intent,
      go: { tab: 'reports' },
      missions: { period: p.periode, rows: p.prestations.slice(0, 5).map((s) => ({ label: s.prestation, revenue: s.ca, margin: s.marge, marginRate: s.ratioMarge, marginPerHour: s.margeParHeure, negative: s.margeNegative })) },
    };
  }
  // BOT-025: the financer files shared — to whom, when, until when, opened how often; revocation is on the screen.
  if (intent === 'sharedFiles') {
    if (!ctx.permissions.includes('finance.read')) return { intent, go: { tab: 'funding' } };
    const { listPassports } = await import('./finPassport.service.js');
    const shares = (await listPassports(prisma, ctx)).flatMap((p) => p.partages.map((s) => ({ id: s.id, passport: p.number, space: s.espace, sharedAt: s.consentAt, expiresAt: s.expiresAt, active: s.actif, openings: s.ouvertures })));
    return { intent, go: { tab: 'funding' }, shares };
  }
  const go = GO_INTENTS.find((i) => i.intent === intent);
  // BOT-087, 100, 101, 106 (23/12): the trade questions also answer the organisation's own open operations — the pieces
  // still missing and the landed cost per unit, the same figures as the operation's card (« non calculé » when a rate
  // or the net quantity is missing, never 0). Only for a role that reads the trade; otherwise the part of the space only.
  if (go && intent === 'goTrade' && ctx.permissions.includes('trade.read')) {
    const operations = (await listOperations(prisma, ctx))
      .filter((op) => OPEN_OPERATION_STATUSES.includes(op.status))
      .slice(0, 5)
      .map((op) => ({
        id: op.id,
        label: op.label,
        kind: op.kind,
        required: op.calcul.dossier.required,
        accepted: op.calcul.dossier.accepted,
        missing: op.calcul.dossier.required - op.calcul.dossier.accepted,
        landed: op.calcul.coutRendu,
        unitCost: op.calcul.coutUnitaire,
        // BOT-104 and BOT-103 (R60-56): the costs the Incoterm leaves to the organisation, and the cash of a micro-import trip.
        incoterm: incotermShare(op),
        ...(op.kind === 'micro_import' ? { cashNeed: tripCashNeed(op, ctx.business.currency) } : {}),
      }));
    // BOT-088 and BOT-107: what the issued sale invoices of the export operations still owe — invoiced, paid, open, age.
    const exportIds = (await prisma.finBusinessOperation.findMany({ where: { businessId: ctx.business.id, kind: 'export' }, select: { id: true } })).map((o) => o.id);
    const invoices = exportIds.length === 0 ? [] : await prisma.finBusinessDocument.findMany({
      where: { businessId: ctx.business.id, operationId: { in: exportIds }, docType: 'invoice', kind: 'sale', state: 'issued', archivedAt: null, deletedAt: null },
      include: { payments: true },
      orderBy: { issuedAt: 'asc' },
    });
    const now = Date.now();
    const exportReceivables = invoices.map((d) => {
      const invoiced = Math.round(d.amountExcl + d.taxAmount);
      const paid = Math.round(d.payments.filter((p) => !p.deletedAt).reduce((x, p) => x + p.value, 0));
      return { id: d.id, number: d.number, currency: d.currency, invoiced, paid, open: invoiced - paid, ageDays: d.dueAt ? Math.max(0, Math.floor((now - new Date(d.dueAt).getTime()) / 86_400_000)) : null };
    }).filter((r) => r.open > 0);
    return { intent, go: { tab: go.tab }, trade: { operations, exportReceivables } };
  }
  // BOT-018 (23/12): « Quelle machine ralentit l’atelier ? » — the line the steering marks as the bottleneck (the most
  // loaded), with its utilisation and load of the month; none when no line has hours. Same figures as the steering.
  if (go && intent === 'goProduction' && ctx.permissions.includes('production.read')) {
    const { steeringOverview } = await import('./finProductionSteer.service.js');
    const view = await steeringOverview(prisma, ctx, {});
    const row = view.capacite.find((r) => r.goulot);
    // BOT-019, BOT-098: the unit cost of the last finished orders — only for those who read the figures (DRT-007).
    let unitCosts = null;
    if (ctx.permissions.includes('finance.read')) {
      const { productionOverview } = await import('./finProduction.service.js');
      unitCosts = unitCostTrend(await productionOverview(prisma, ctx));
    }
    return { intent, go: { tab: go.tab }, bottleneck: row ? { name: row.nom, utilisation: row.tauxUtilisation, load: row.tauxCharge, month: view.mois } : null, ...(unitCosts ? { unitCosts } : {}) };
  }
  // BOT-020 (23/12): « Quand faut-il commander ? » — the orders the replenishment plan proposes, by date, with their
  // quantity; an article whose average sales or offer is missing is not proposed (never a guessed quantity).
  if (go && intent === 'goPurchasing' && ctx.permissions.includes('purchase.read')) {
    const { supplyPlan } = await import('./finSupply.service.js');
    const plan = await supplyPlan(prisma, ctx);
    const orders = [...plan.calendrier].sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(0, 5).map((c) => ({ id: c.id, name: c.nom, quantity: c.quantite, date: c.date }));
    return { intent, go: { tab: go.tab }, orders };
  }
  // BOT-012 (R60-57): « Comment créer mon entreprise ? » — the creation path of the organisation: the steps done, those
  // left, the next one and the part of the space that does it. The same path as the creation screen.
  if (go && intent === 'goCreate' && ctx.permissions.includes('validation.read')) {
    const { creationPath } = await import('./finStartupValidation.service.js');
    const path = await creationPath(prisma, ctx);
    const left = path.steps.filter((s) => !s.done && !s.optional);
    return { intent, go: { tab: left[0]?.tab ?? go.tab }, creation: { done: path.faites, total: path.total, ready: path.pret, created: path.creeeLe, next: left[0] ?? null, left: left.map((s) => s.key) } };
  }
  // BOT-022, BOT-099 (R60-56): the checks of a passport of the last twelve months, what is still missing.
  if (go && (intent === 'goPassport' || intent === 'goDocuments') && ctx.permissions.includes('finance.read')) {
    const { passportReadiness } = await import('./finPassport.service.js');
    return { intent, go: { tab: go.tab }, passport: await passportReadiness(prisma, ctx) };
  }
  // BOT-049 (R60-56): who is available today — only for a role that reads the staff.
  if (go && intent === 'goLeave' && ctx.permissions.includes('hr.read')) return { intent, go: { tab: go.tab }, staff: await availableToday(prisma, ctx) };
  if (go) {
    const sources = GO_FIGURES[intent];
    if (sources) {
      const { indicators, currency } = await indicatorsFor(prisma, ctx, { intent, sources });
      if (indicators.length) return { intent, go: { tab: go.tab }, indicators, currency };
    }
    return { intent, go: { tab: go.tab } };
  }
  if (intent === 'lost') return { intent, goMany: ['sales', 'steer', 'accounting', 'documents', 'funding', 'reports'].map((tab) => ({ tab })) };
  return null;
}
