import { publicDashboards } from './finBusinessDashboards.service.js';
import { businessDashboard, businessCashPlan } from './finBusiness.service.js';
import { ratiosInAlert } from './finRatios.service.js';
import { validationBoard } from './finStartupValidation.service.js';
import { listOperations } from './finTrade.service.js';
import { OPEN_OPERATION_STATUSES } from '../constants/finTrade.js';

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
  { intent: 'bfr', sources: ['bfr', 'delaiClients', 'delaiFournisseurs'], words: ['bfr', 'besoin en fonds', 'immobilise', 'working capital', 'رأس المال العامل'] },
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
  { intent: 'goFinancing', tab: 'funding', words: ['financement', 'financements', 'financer', 'financeurs', 'quelle solution', 'levee', 'financing', 'تمويل'] },
  { intent: 'goCrowdfunding', tab: 'funding', words: ['participatif', 'crowdfunding', 'تمويل تشاركي'] },
  { intent: 'goPassport', tab: 'funding', words: ['passeport', 'passport', 'جواز'] },
  { intent: 'goInvoice', tab: 'sales', words: ['facturer', 'creer une facture', 'nouvelle facture', 'devis', 'avoir', 'impaye', 'impayes', 'issue an invoice', 'quote', 'credit note', 'إصدار فاتورة'] },
  { intent: 'goPurchasing', tab: 'purchasing', words: ['acheter une', 'acheter un', 'commander', 'achat', 'achats', 'purchase', 'شراء'] },
  { intent: 'goProject', tab: 'projects', words: ['creer un projet', 'nouveau projet', 'create a project', 'إنشاء مشروع'] },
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

/** « Je suis perdu » and the like: the parts of the space, one click each — never a guess. */
export const LOST_WORDS = ['perdu', 'je ne trouve pas', 'cette fonction', 'prochaine action', 'next action', 'aide', 'lost', 'help', 'can t find', 'ضائع', 'مساعدة'];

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
export const MORE_INTENTS = [RATIO_INTENT, MVP_INTENT, STEERING_INTENT, FACTORING_INTENT, SHARED_INTENT, CAC_INTENT, ROUND_INTENT, MISSION_INTENT, ...INDICATOR_INTENTS, ...MODULE_INTENTS, ...GO_INTENTS, { intent: 'lost', words: LOST_WORDS }, { intent: 'whoOwes', words: ['relancer', 'relance', 'qui doit', 'qui me doit', 'chase', 'who owes', 'من يدين لي'] }];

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
      .map((op) => ({ id: op.id, label: op.label, kind: op.kind, required: op.calcul.dossier.required, accepted: op.calcul.dossier.accepted, missing: op.calcul.dossier.required - op.calcul.dossier.accepted, landed: op.calcul.coutRendu, unitCost: op.calcul.coutUnitaire }));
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
    return { intent, go: { tab: go.tab }, bottleneck: row ? { name: row.nom, utilisation: row.tauxUtilisation, load: row.tauxCharge, month: view.mois } : null };
  }
  // BOT-020 (23/12): « Quand faut-il commander ? » — the orders the replenishment plan proposes, by date, with their
  // quantity; an article whose average sales or offer is missing is not proposed (never a guessed quantity).
  if (go && intent === 'goPurchasing' && ctx.permissions.includes('purchase.read')) {
    const { supplyPlan } = await import('./finSupply.service.js');
    const plan = await supplyPlan(prisma, ctx);
    const orders = [...plan.calendrier].sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(0, 5).map((c) => ({ id: c.id, name: c.nom, quantity: c.quantite, date: c.date }));
    return { intent, go: { tab: go.tab }, orders };
  }
  if (go) return { intent, go: { tab: go.tab } };
  if (intent === 'lost') return { intent, goMany: ['sales', 'steer', 'accounting', 'documents', 'funding', 'reports'].map((tab) => ({ tab })) };
  return null;
}
