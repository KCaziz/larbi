// Safety reserve (P6-09), screen C12, measured by the client's final rules
// PB-F017 to PB-F019 (P8-01 point 1). No table of its own: the capital is the
// one allocated to this account's emergency-fund goal, and the only thing the
// reserve owns outright is the target it chooses (users.finReserveTargetMonths,
// P3-18's extension). The page itself merges into « Objectifs & sécurité » in
// P8-12; the measure is corrected now (P8-04, diagnostic n°2, C3 and C4).
import { SAFETY_RESERVE_DEFAULT_MONTHS, SAFETY_RESERVE_MONTHS, SAFETY_RESERVE_TEMPLATE, defaultEmergencyMonths } from '../constants/finGoal.js';
import { goalsWithCapital } from './finGoal.service.js';
import { ONBOARDING_QUESTIONS } from '../constants/finOnboarding.js';
import { HttpError } from '../utils/httpError.js';
import { essentialCategoryIds } from './finCategory.service.js';
import { openingIncomes } from './finSynthesis.service.js';
import { accountsWithBalances } from './finAccount.service.js';
import { computed } from './finance/contract.js';
import { livingAllowance, monthlyAmount, safetyFundGap, safetyFundMonths, safetyFundTarget, safetyReserveGap, safetyReserveMonths } from './finance/formulas.js';

// The essential expenses are averaged over at most this many whole months.
const ESSENTIAL_WINDOW_MONTHS = 3;

// The goal template that IS the emergency fund (GO-01 in the client's last
// workbook; `emergency` in constants/finGoal.js).
export const EMERGENCY_GOAL_TEMPLATE = 'emergency';

// A goal IS the emergency fund when made from that model — or, made by hand
// (« Autre objectif »), when its name says so (recette R6-01): a person who
// named a goal « Fonds d'urgence » was told no emergency fund existed. The
// database collation ignores case and accents.
const EMERGENCY_NAMES = ['urgence', 'emergency', 'طوارئ'];
export const EMERGENCY_GOAL_WHERE = {
  OR: [{ templateKey: EMERGENCY_GOAL_TEMPLATE }, { templateKey: null, OR: EMERGENCY_NAMES.map((name) => ({ label: { contains: name } })) }],
};
// Its complement, written out: `NOT` over a nullable column would also drop
// every goal without a model (SQL's NULL is neither equal nor different).
export const NOT_EMERGENCY_GOAL_WHERE = {
  OR: [{ templateKey: { not: EMERGENCY_GOAL_TEMPLATE } }, { templateKey: null, NOT: EMERGENCY_NAMES.map((name) => ({ label: { contains: name } })) }],
};

const normalise = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const startOfDay = (date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
const monthsBefore = (date, months) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - months, date.getUTCDate()));

/**
 * How many WHOLE months of history lie between `first` and `now`, capped at
 * `ESSENTIAL_WINDOW_MONTHS`. 0 when the history is shorter than a month.
 *
 * Diagnostic n°2, C4: the average used to divide by 3 whatever the history,
 * so two weeks of rent and groceries became a third of themselves per month —
 * essential expenses under-estimated, months of reserve over-estimated.
 */
export function coveredMonths(first, now) {
  if (!first) return 0;
  let months = 0;
  while (months < ESSENTIAL_WINDOW_MONTHS && monthsBefore(now, months + 1).getTime() >= startOfDay(first).getTime()) months += 1;
  return months;
}

export const RESERVE_ESTIMATE_KEY = 'essentialExpenses';

/**
 * Saves the monthly estimate of essential expenses typed on the reserve screen
 * (recette R12-01). The screen used to send it as an onboarding answer, which
 * the onboarding refuses for every profile that has its own questions instead
 * (salaried: « charges fixes », student: rent, food…) — « Cette valeur n'est
 * pas valide » for them. Kept with the sign-up answers, where the reserve reads
 * the declared estimate, under the common key.
 */
export async function saveEssentialEstimate(prisma, userId, { amount, currency }) {
  const existing = await prisma.finOnboarding.findUnique({ where: { userId }, select: { id: true, answers: true, currency: true } });
  const estimate = { amount, frequency: 'mensuel', confirmed: true };
  if (!existing) {
    await prisma.finOnboarding.create({ data: { userId, currency, answers: { [RESERVE_ESTIMATE_KEY]: estimate }, fictional: false, source: 'manual', status: 'declared' } });
    return;
  }
  // The sign-up answers carry ONE currency; an estimate in another one would be
  // read as if it were in theirs.
  if (existing.currency !== currency) throw new HttpError(409, 'The sign-up answers are in another currency', { reason: 'currency' });
  await prisma.finOnboarding.update({ where: { id: existing.id }, data: { answers: { ...(existing.answers ?? {}), [RESERVE_ESTIMATE_KEY]: estimate }, version: { increment: 1 } } });
}

// What the person declared at sign-up for the essential expenses, normalised
// to the month (F001), or null. The bridge for an account whose real history
// does not yet cover one whole month.
async function declaredEssentialExpenses(prisma, userId, currency) {
  const onboarding = await prisma.finOnboarding.findUnique({ where: { userId }, select: { answers: true, currency: true } });
  if (!onboarding || onboarding.currency !== currency) return null;
  // Recette R12-01: the total corrected on the reserve screen is kept under the
  // common key, whatever the profile; when it is there it IS the estimate, and
  // replaces the detail given at sign-up (rent, transport… of a student).
  const corrected = onboarding.answers?.[RESERVE_ESTIMATE_KEY];
  if (corrected && !corrected.skipped && typeof corrected.amount === 'number') {
    const monthly = monthlyAmount(corrected.amount, corrected.frequency);
    if (monthly !== null) return monthly;
  }
  const essentialKeys = new Set(ONBOARDING_QUESTIONS.filter((q) => q.role === 'essentialExpenses').map((q) => q.key));
  let total = 0;
  let any = false;
  for (const [key, value] of Object.entries(onboarding.answers ?? {})) {
    if (!essentialKeys.has(key) || !value || value.skipped || typeof value.amount !== 'number') continue;
    const monthly = monthlyAmount(value.amount, value.frequency);
    if (monthly === null) continue;
    total += monthly;
    any = true;
  }
  return any ? total : null;
}

/**
 * The monthly essential expenses, and where the figure comes from.
 *
 * The average of the real spending on the client's « dépenses essentielles »
 * categories over the whole months the history actually covers (1 to 3).
 * Shorter than a month, the sign-up declaration is used instead, and said so;
 * without either, the figure is unknown — never a guess.
 */
export async function essentialMonthlyExpenses(prisma, userId, currency, now = new Date(), accountId = null) {
  // The categories flagged « Essentielle ? » — by the client's reference, or by
  // the person on their own categories (P8-08).
  const categoryIds = await essentialCategoryIds(prisma, userId);
  const where = {
    userId,
    deletedAt: null,
    status: 'real',
    planned: false,
    kind: 'expense',
    currency,
    categoryId: { in: categoryIds },
    // The Accueil on one account: only what that account paid.
    ...(accountId ? { accountId } : {}),
  };
  const first = await prisma.finTransaction.findFirst({ where: { ...where, occurredAt: { lte: now } }, orderBy: { occurredAt: 'asc' }, select: { occurredAt: true } });
  const months = coveredMonths(first?.occurredAt ?? null, now);

  if (months > 0) {
    const sum = await prisma.finTransaction.aggregate({ where: { ...where, occurredAt: { gte: monthsBefore(now, months), lte: now } }, _sum: { value: true } });
    return { amount: Math.round((sum._sum.value ?? 0) / months), source: 'history', months };
  }
  const declared = await declaredEssentialExpenses(prisma, userId, currency);
  if (declared !== null) return { amount: declared, source: 'declared', months: 0 };
  // Recette R9-08: less than a month of history and no estimate — what is
  // already recorded is used, never ignored: first the budget's essential
  // envelopes (what the person plans to spend on them each month), then the
  // essential expenses recorded so far (a floor, said so).
  const planned = await budgetedEssentialExpenses(prisma, userId, currency, categoryIds, now);
  if (planned !== null) return { amount: planned, source: 'budget', months: 0 };
  if (first) {
    const sum = await prisma.finTransaction.aggregate({ where: { ...where, occurredAt: { lte: now } }, _sum: { value: true } });
    if (sum._sum.value) return { amount: Math.round(sum._sum.value), source: 'recorded', months: 0 };
  }
  return { amount: null, source: null, months: 0 };
}

// The current budget's planned amount on essential categories, by the month,
// or null. An envelope on a whole group counts when the group holds an
// essential category.
async function budgetedEssentialExpenses(prisma, userId, currency, categoryIds, now) {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const budget = await prisma.finBudget.findFirst({
    where: { userId, deletedAt: null, archivedAt: null, currency, periodStart: { lte: now }, periodEnd: { gte: today } },
    select: { periodStart: true, periodEnd: true, envelopes: { where: { deletedAt: null, archivedAt: null }, select: { categoryId: true, categoryGroup: true, value: true } } },
    orderBy: { periodStart: 'desc' },
  });
  if (!budget || budget.envelopes.length === 0) return null;
  const essential = new Set(categoryIds);
  const groups = new Set(
    (await prisma.finCategory.findMany({ where: { id: { in: categoryIds } }, select: { group: true } })).map((row) => row.group).filter(Boolean),
  );
  const total = budget.envelopes
    .filter((line) => (line.categoryId ? essential.has(line.categoryId) : groups.has(line.categoryGroup)))
    .reduce((sum, line) => sum + line.value, 0);
  if (total === 0) return null;
  // A budget of about a month is taken as is; another length is brought to the month.
  const days = Math.max(1, Math.round((budget.periodEnd - budget.periodStart) / 86400000));
  return Math.round(days >= 27 && days <= 31 ? total : (total * 30.4375) / days);
}

// PB-F018's « capital_fonds_urgence »: what is allocated to this account's
// real emergency-fund goal(s), in this currency. Diagnostic n°2, C3: the
// reserve used to be the cumulative sum of every « épargne » movement, which
// is neither a balance nor the fund the client measures.
async function emergencyFundCapital(prisma, userId, currency, accountId = null) {
  const rows = await prisma.finGoal.findMany({
    where: { userId, deletedAt: null, archivedAt: null, currency, status: { not: 'fictional' }, ...(accountId ? { accountId } : {}), ...EMERGENCY_GOAL_WHERE },
    select: { allocated: true, accountId: true },
  });
  if (rows.length === 0) return null;
  // On its own account (P8-12), the fund holds what the account holds.
  const goals = await goalsWithCapital(prisma, userId, rows);
  return goals.reduce((sum, goal) => sum + goal.allocated, 0);
}

/**
 * The person's « reste à vivre » (F006, recette R11-15): net income − fixed
 * charges − mandatory instalments, by the month. Shown beside the reserve —
 * the reserve's target stays the client's F015 (months × essential spending);
 * the reste à vivre is what pays for building it. Each part says where it
 * comes from; an unknown income or fixed charges leave it uncomputed.
 */
export async function livingAllowanceOf(prisma, userId, currency, now = new Date()) {
  const incomes = await prisma.finIncome.findMany({
    where: { userId, deletedAt: null, archivedAt: null, currency, status: { not: 'fictional' } },
    select: { value: true, frequency: true },
  });
  let netIncome = incomes.length === 0 ? null : incomes.reduce((sum, row) => sum + (monthlyAmount(row.value, row.frequency) ?? 0), 0);
  // R16 (the client's rule): no income declared yet → computed from the
  // « revenu initial », the opening balance of the accounts counted in the
  // total; the declared incomes replace it as soon as there is one.
  let incomeSource = netIncome === null ? null : 'declared';
  if (netIncome === null) {
    const initial = (await openingIncomes(prisma, userId, { currency })).reduce((sum, row) => sum + row.value, 0);
    if (initial !== 0) [netIncome, incomeSource] = [initial, 'initial'];
  }

  // Fixed charges: the real spending on the client's « charges fixes »
  // categories, averaged over the whole months the history covers (1 to 3).
  const fixedIds = (await prisma.finCategory.findMany({ where: { family: 'fixed', deletedAt: null, OR: [{ userId: null }, { userId }] }, select: { id: true } })).map((row) => row.id);
  const where = { userId, deletedAt: null, status: 'real', planned: false, kind: 'expense', currency, categoryId: { in: fixedIds } };
  const first = await prisma.finTransaction.findFirst({ where: { ...where, occurredAt: { lte: now } }, orderBy: { occurredAt: 'asc' }, select: { occurredAt: true } });
  const months = coveredMonths(first?.occurredAt ?? null, now);
  let fixedCharges = null;
  if (months > 0) {
    const sum = await prisma.finTransaction.aggregate({ where: { ...where, occurredAt: { gte: monthsBefore(now, months), lte: now } }, _sum: { value: true } });
    fixedCharges = Math.round((sum._sum.value ?? 0) / months);
  }
  // Recette R12-02: shorter than a month, the same bridges as the essential
  // expenses — the declared estimate, then the budget's fixed envelopes — so
  // a new account is not left with « non calculé ».
  let fixedSource = months > 0 ? 'history' : null;
  if (fixedCharges === null) {
    const declared = await declaredEssentialExpenses(prisma, userId, currency);
    if (declared !== null) [fixedCharges, fixedSource] = [declared, 'declared'];
  }
  if (fixedCharges === null) {
    const planned = await budgetedEssentialExpenses(prisma, userId, currency, fixedIds, now);
    if (planned !== null) [fixedCharges, fixedSource] = [planned, 'budget'];
  }

  const debts = await prisma.finDebt.findMany({
    where: { userId, deletedAt: null, archivedAt: null, currency, direction: { not: 'lent' } },
    select: { monthlyInstalment: true },
  });
  const instalments = debts.reduce((sum, row) => sum + (row.monthlyInstalment ?? 0), 0);

  const inputs = { revenus_nets_mensuels: netIncome, charges_fixes_mensuelles: fixedCharges, mensualites: instalments, mois_historique: months };
  const warnings = [];
  if (netIncome === null) warnings.push('Aucun revenu déclaré : le reste à vivre n’est pas encore calculé.');
  if (incomeSource === 'initial') warnings.push('Aucun revenu déclaré : le reste à vivre part de votre revenu initial (le solde de départ de vos comptes). Il sera recalculé dès que vous déclarez vos revenus.');
  if (fixedCharges === null) warnings.push('Moins d’un mois de dépenses enregistrées et ni estimation ni budget : les charges fixes ne sont pas encore connues.');
  if (fixedSource === 'declared') warnings.push('Moins d’un mois de dépenses enregistrées : les charges fixes viennent de votre estimation.');
  if (fixedSource === 'budget') warnings.push('Moins d’un mois de dépenses enregistrées : les charges fixes viennent des enveloppes de votre budget.');
  const result = netIncome === null || fixedCharges === null ? null : livingAllowance({ netIncome, fixedCharges, mandatoryInstalments: instalments });
  return { answer: computed('F006', result, { inputs, currency, warnings, now }), netIncome, incomeSource, fixedCharges, fixedSource, instalments };
}

export async function buildReserveView(prisma, userId, { currency, targetMonths, now = new Date(), accountId = null } = {}) {
  const warnings = [];
  // GO-01's target by educational profile when the person has not chosen one
  // (decision P8-01 point 3) — always changeable.
  let defaultTarget = false;
  if (targetMonths === null || targetMonths === undefined) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { finPublic: true, finIncomeRegularity: true } });
    const months = defaultEmergencyMonths({ finPublic: user?.finPublic ?? null, incomeRegularity: user?.finIncomeRegularity ?? 'stable' });
    if (months !== null) {
      targetMonths = months;
      defaultTarget = true;
    }
  }
  const capital = await emergencyFundCapital(prisma, userId, currency, accountId);
  // Recette R10-07: which goal(s) ARE the fund, so the screen can open or delete them.
  const fundGoals = await prisma.finGoal.findMany({
    where: { userId, deletedAt: null, archivedAt: null, currency, status: { not: 'fictional' }, ...(accountId ? { accountId } : {}), ...EMERGENCY_GOAL_WHERE },
    select: { id: true, label: true, accountId: true },
  });
  const essential = await essentialMonthlyExpenses(prisma, userId, currency, now, accountId);
  // R31: the fund's goal is on no account while an account is NAMED after it
  // (« Fonds d'urgence », 8 000 DZD on it, the fund said 0): offered to be tied,
  // never tied in the person's place.
  const toTie =
    fundGoals.length > 0 && fundGoals.every((goal) => !goal.accountId)
      ? (await accountsWithBalances(prisma, userId, { now })).accounts
          .filter((account) => !account.archivedAt && !account.liability && account.currency === currency && EMERGENCY_NAMES.some((name) => normalise(account.label).includes(normalise(name))))
          .map((account) => ({ id: account.id, label: account.label, solde: account.solde.resultat ?? 0 }))
      : [];

  if (capital === null) warnings.push('Aucun objectif « Fonds d’urgence » n’existe encore : créez-le dans vos objectifs pour mesurer votre réserve.');
  if (essential.source === 'declared') {
    warnings.push('Votre historique couvre moins d’un mois : les dépenses essentielles sont celles déclarées à l’inscription.');
  }
  if (essential.source === 'budget') warnings.push('Votre historique couvre moins d’un mois : les dépenses essentielles sont celles prévues dans votre budget.');
  if (essential.source === 'recorded') warnings.push('Votre historique couvre moins d’un mois : les dépenses essentielles sont celles déjà enregistrées, un minimum.');
  if (essential.amount === null) warnings.push('Les dépenses essentielles ne sont pas encore connues : ni l’historique, ni l’inscription ne les renseignent.');
  if (targetMonths === null || targetMonths === undefined) warnings.push('Aucune cible en mois n’a encore été choisie.');

  const inputs = {
    capital_fonds_urgence: capital,
    depenses_essentielles_mensuelles: essential.amount,
    source_depenses_essentielles: essential.source,
    mois_historique: essential.months,
    cible_mois: targetMonths ?? null,
  };
  const answer = (id, result) => computed(id, result, { inputs, currency, warnings, now });

  const target = targetMonths === null || targetMonths === undefined ? null : safetyFundTarget(targetMonths, essential.amount);
  const gap = target === null || capital === null ? null : safetyFundGap(target, capital);
  // C12's « date estimée » (recette R9-08): at the fund's planned monthly
  // saving, the month the gap is closed. Unknown without a monthly saving.
  const contributions = capital === null ? [] : await prisma.finGoal.findMany({
    where: { userId, deletedAt: null, archivedAt: null, currency, status: { not: 'fictional' }, ...(accountId ? { accountId } : {}), ...EMERGENCY_GOAL_WHERE },
    select: { monthlyContribution: true },
  });
  const monthly = contributions.reduce((sum, row) => sum + (row.monthlyContribution ?? 0), 0);
  let estimatedDate = null;
  if (gap === 0) estimatedDate = now.toISOString();
  else if (gap > 0 && monthly > 0) {
    const months = Math.ceil(gap / monthly);
    estimatedDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + months, 1)).toISOString();
  }

  return {
    currency,
    // Kept under its old name for the screens that read it; it now holds the
    // emergency fund's capital (null when there is no such goal).
    epargneLiquide: capital,
    depensesEssentielles: essential.amount,
    // 'history' (the real spending), 'declared' (the person's estimate) or null.
    sourceDepensesEssentielles: essential.source,
    moisReserve: answer('PB-F018', capital === null ? null : safetyFundMonths(capital, essential.amount)),
    cibleMontant: answer('PB-F017', target),
    manque: answer('PB-F019', gap),
    cibleMois: targetMonths ?? null,
    cibleParDefaut: defaultTarget,
    fonds: fundGoals,
    comptesARattacher: toTie,
    epargneMensuelle: monthly > 0 ? monthly : null,
    dateEstimee: estimatedDate,
    // R11-15: beside the target (dépenses essentielles), the reste à vivre (F006).
    resteAVivre: await livingAllowanceOf(prisma, userId, currency, now),
    avertissements: warnings,
  };
}

// ---- Réserve de sécurité, apart from the emergency fund -----------------------

/**
 * The client's rule of 2026-12-05: « la réserve de sécurité est calculée à
 * partir des totaux de 2, 3, 4, 5 ou 6 mois de salaire mensuel, contrairement
 * au fonds d'urgence qui se calcule sur les dépenses mensuelles ». The reading
 * of R31 (all the savings accounts) « miroite une addition de chiffres destinés
 * à d'autres besoins »: the reserve is now a GOAL of its own (model GO-18), its
 * capital is the goal's own (its contributions, or its account), and it is
 * measured in months of salary.
 */
/** The monthly salary: the declared salaries, else every declared income, normalised to the month (F001). */
export async function monthlySalary(prisma, userId, currency) {
  const incomes = await prisma.finIncome.findMany({
    where: { userId, deletedAt: null, archivedAt: null, currency, status: { not: 'fictional' } },
    select: { label: true, value: true, frequency: true, category: { select: { key: true, group: true } } },
  });
  const isSalary = (row) => row.category?.group === 'Salaire & emploi' || /salaire/i.test(row.category?.key ?? '') || /salaire/i.test(row.label ?? '');
  const salaries = incomes.filter(isSalary);
  const rows = salaries.length > 0 ? salaries : incomes;
  const amounts = rows.map((row) => monthlyAmount(row.value, row.frequency)).filter((amount) => amount !== null);
  if (amounts.length === 0) return { amount: null, source: null, labels: [] };
  return { amount: amounts.reduce((sum, amount) => sum + amount, 0), source: salaries.length > 0 ? 'salary' : 'incomes', labels: rows.map((row) => row.label).filter(Boolean) };
}

async function salaryReserveView(prisma, userId, { currency, now = new Date(), accountId = null } = {}) {
  const warnings = [];
  const salary = await monthlySalary(prisma, userId, currency);
  const rows = await prisma.finGoal.findMany({
    where: { userId, deletedAt: null, archivedAt: null, currency, status: { not: 'fictional' }, templateKey: SAFETY_RESERVE_TEMPLATE, ...(accountId ? { accountId } : {}) },
    select: { id: true, label: true, target: true, allocated: true, accountId: true, monthlyContribution: true },
    orderBy: { createdAt: 'asc' },
  });
  const goals = await goalsWithCapital(prisma, userId, rows);
  const hasReserve = goals.length > 0;
  const capital = hasReserve ? goals.reduce((sum, goal) => sum + goal.allocated, 0) : null;
  const target = hasReserve ? goals.reduce((sum, goal) => sum + goal.target, 0) : null;
  const monthsAimed = target !== null && salary.amount ? Math.round((target / salary.amount) * 10) / 10 : null;

  if (!hasReserve) warnings.push('Aucune réserve de sécurité n’est encore créée : choisissez 2 à 6 mois de salaire pour la mettre en place.');
  if (salary.amount === null) warnings.push('Aucun salaire déclaré : la réserve se mesure en mois de salaire mensuel.');
  if (salary.source === 'incomes') warnings.push('Aucun salaire n’est déclaré comme tel : le calcul part de l’ensemble de vos revenus déclarés.');

  const inputs = { capital_reserve: capital, salaire_mensuel: salary.amount, source_salaire: salary.source, montant_cible: target, mois_vises: monthsAimed };
  const answer = (id, result) => computed(id, result, { inputs, currency, warnings, now });
  const monthly = goals.reduce((sum, goal) => sum + (goal.monthlyContribution ?? 0), 0);
  const gap = target === null || capital === null ? null : safetyReserveGap(target, capital);
  let estimatedDate = null;
  if (gap === 0) estimatedDate = now.toISOString();
  else if (gap > 0 && monthly > 0) estimatedDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + Math.ceil(gap / monthly), 1)).toISOString();
  return {
    currency,
    salaireMensuel: salary.amount,
    sourceSalaire: salary.source,
    salaires: salary.labels,
    moisPossibles: SAFETY_RESERVE_MONTHS,
    moisParDefaut: SAFETY_RESERVE_DEFAULT_MONTHS,
    // The goal(s) that ARE the reserve, to open them, contribute or delete.
    objectifs: goals.map((goal) => ({ id: goal.id, label: goal.label, capital: goal.allocated, cible: goal.target, accountId: goal.accountId })),
    hasReserve,
    capital,
    cibleMois: monthsAimed,
    moisReserve: answer('RS-01', capital === null ? null : safetyReserveMonths(capital, salary.amount)),
    cibleMontant: answer('RS-02', target),
    manque: answer('RS-03', gap),
    epargneMensuelle: monthly > 0 ? monthly : null,
    dateEstimee: estimatedDate,
    avertissements: warnings,
  };
}

// ---- the safety reserve as a RATIO (R31, screen C12), kept beside the salary method -------------

// The account types whose money is « épargne liquide » (C12: « actifs illiquides exclus par défaut ; ne
// pas compter portefeuille fictif »): the savings accounts. A default of ours; every account retained is
// listed with its balance (« Voir composition »).
export const LIQUID_SAVINGS_TYPES = ['AC-04'];

/**
 * R31 (client, 2026-12-03), screen C12: « Mois réserve = épargne liquide / dépenses essentielles
 * mensuelles ; manque = cible × essentielles − épargne liquide » — ALL the liquid savings, whatever goal
 * they are meant for. Kept on 2026-12-05 (« conserve la version précédente comme un ratio ») as the
 * second method the person may choose.
 */
async function savingsRatioReserveView(prisma, userId, { currency, targetMonths, now = new Date(), accountId = null } = {}) {
  const warnings = [];
  let defaultTarget = false;
  if (targetMonths === null || targetMonths === undefined) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { finPublic: true, finIncomeRegularity: true } });
    const months = defaultEmergencyMonths({ finPublic: user?.finPublic ?? null, incomeRegularity: user?.finIncomeRegularity ?? 'stable' });
    if (months !== null) [targetMonths, defaultTarget] = [months, true];
  }
  const { accounts } = await accountsWithBalances(prisma, userId, { now });
  const retained = accounts.filter(
    (account) => !account.archivedAt && account.status !== 'fictional' && account.currency === currency && LIQUID_SAVINGS_TYPES.includes(account.type) && (!accountId || account.id === accountId),
  );
  const composition = retained.map((account) => ({ id: account.id, label: account.label, type: account.type, solde: account.solde.resultat ?? 0 }));
  const liquid = composition.length === 0 ? null : composition.reduce((sum, row) => sum + Math.max(0, row.solde), 0);
  const essential = await essentialMonthlyExpenses(prisma, userId, currency, now, null);

  if (liquid === null) warnings.push('Aucun compte d’épargne n’est encore suivi : ce ratio se mesure sur l’argent de vos comptes d’épargne.');
  if (essential.source === 'declared') warnings.push('Votre historique couvre moins d’un mois : les dépenses essentielles sont celles déclarées à l’inscription.');
  if (essential.source === 'budget') warnings.push('Votre historique couvre moins d’un mois : les dépenses essentielles sont celles prévues dans votre budget.');
  if (essential.source === 'recorded') warnings.push('Votre historique couvre moins d’un mois : les dépenses essentielles sont celles déjà enregistrées, un minimum.');
  if (essential.amount === null) warnings.push('Les dépenses essentielles ne sont pas encore connues : ni l’historique, ni l’inscription ne les renseignent.');

  const inputs = { epargne_liquide: liquid, comptes_retenus: composition.length, depenses_essentielles_mensuelles: essential.amount, source_depenses_essentielles: essential.source, cible_mois: targetMonths ?? null };
  const answer = (id, result) => computed(id, result, { inputs, currency, warnings, now });
  const target = targetMonths === null || targetMonths === undefined ? null : safetyFundTarget(targetMonths, essential.amount);
  const gap = target === null || liquid === null ? null : safetyFundGap(target, liquid);
  return {
    currency,
    hasReserve: liquid !== null,
    capital: liquid,
    epargneLiquide: liquid,
    composition,
    depensesEssentielles: essential.amount,
    sourceDepensesEssentielles: essential.source,
    moisReserve: answer('F014', liquid === null ? null : safetyFundMonths(liquid, essential.amount)),
    cibleMontant: answer('F015', target),
    manque: answer('F016', gap),
    cibleMois: targetMonths ?? null,
    cibleParDefaut: defaultTarget,
    avertissements: warnings,
  };
}

export const SAFETY_RESERVE_METHODS = ['salaire', 'epargne'];
// No choice made yet: the client's latest rule (2 to 6 months of salary). A default, modifiable.
export const DEFAULT_SAFETY_RESERVE_METHOD = 'salaire';

/**
 * The safety reserve, by the method the person chose (2026-12-05: « laisser libre cours à l'utilisateur de
 * choisir la méthode »). Both are computed and returned (`parMethode`); the top-level figures are those
 * of the method chosen, so the Accueil and the page read the same numbers.
 */
export async function buildSafetyReserveView(prisma, userId, { currency, now = new Date(), accountId = null, method = null, targetMonths } = {}) {
  let chosen = method;
  let ratioTarget = targetMonths;
  if (!chosen || ratioTarget === undefined) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { finReserveMethod: true, finReserveTargetMonths: true } });
    chosen = chosen ?? user?.finReserveMethod ?? null;
    if (ratioTarget === undefined) ratioTarget = user?.finReserveTargetMonths ?? null;
  }
  if (!SAFETY_RESERVE_METHODS.includes(chosen)) chosen = DEFAULT_SAFETY_RESERVE_METHOD;
  const [salaire, epargne] = await Promise.all([
    salaryReserveView(prisma, userId, { currency, now, accountId }),
    savingsRatioReserveView(prisma, userId, { currency, targetMonths: ratioTarget, now, accountId }),
  ]);
  const view = chosen === 'epargne' ? epargne : salaire;
  return {
    ...view,
    // Kept whatever the method: the salary is said on both.
    salaireMensuel: salaire.salaireMensuel,
    sourceSalaire: salaire.sourceSalaire,
    salaires: salaire.salaires,
    objectifs: salaire.objectifs,
    methode: chosen,
    methodes: SAFETY_RESERVE_METHODS,
    parMethode: { salaire, epargne },
  };
}

export async function saveSafetyReserveMethod(prisma, userId, method) {
  if (!SAFETY_RESERVE_METHODS.includes(method)) throw new HttpError(422, 'Unknown method', { reason: 'method' });
  await prisma.user.update({ where: { id: userId }, data: { finReserveMethod: method } });
}
