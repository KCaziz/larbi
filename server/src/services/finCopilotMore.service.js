import { publicDashboards } from './finBusinessDashboards.service.js';
import { businessDashboard, businessCashPlan } from './finBusiness.service.js';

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

export const MORE_INTENTS = [...INDICATOR_INTENTS, ...GO_INTENTS, { intent: 'lost', words: LOST_WORDS }, { intent: 'whoOwes', words: ['relancer', 'relance', 'qui doit', 'qui me doit', 'chase', 'who owes', 'من يدين لي'] }];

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
  const go = GO_INTENTS.find((i) => i.intent === intent);
  if (go) return { intent, go: { tab: go.tab } };
  if (intent === 'lost') return { intent, goMany: ['sales', 'steer', 'accounting', 'documents', 'funding', 'reports'].map((tab) => ({ tab })) };
  return null;
}
