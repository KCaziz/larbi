// Notifications and alerts (P6-18), screen C24, onglet « 14_Etats_Alertes ».
import { ACTION_PRIORITIES } from './finDashboard.js';

// The client's three filters on the notification list.
export const NOTIFICATION_CATEGORIES = ['action', 'information', 'securite'];

// The client's own ordering for competing alerts, reused from the home
// dashboard (P6-06) rather than redeclared: one list, one source of truth.
export const NOTIFICATION_PRIORITIES = ACTION_PRIORITIES;

/**
 * The closed catalogue of notification types. Nothing is ever free text: a
 * type decides its category (filter), its priority (sort order), whether it
 * needs explicit opt-in (the client's "rappels uniquement sur consentement"),
 * and whether it is on by default.
 *
 * `securite` has no wired trigger yet — nothing in FINCLUDIA currently raises
 * a security event — so the category exists and is filterable, but the list
 * documents that gap rather than inventing a fake alert to fill it.
 */
// The families the person sets one by one (the client's answer D7,
// 2026-10-28): budgets, revenus, échéances, dettes, objectifs, formation,
// sécurité. A family is a group of types; turning a family off turns off its
// types. Account alerts belong to « budgets » (budgets et comptes).
export const NOTIFICATION_FAMILIES = ['budgets', 'revenus', 'echeances', 'dettes', 'objectifs', 'formation', 'securite', 'collectif', 'reglementaire'];

export const NOTIFICATION_TYPES = [
  // AL-P04 / AL-P05 (P6-05): an envelope crosses 80 % or 100 %.
  { key: 'budget_alert', family: 'budgets', alert: 'AL-P04', category: 'action', priority: 'budget', requiresOptIn: false, defaultEnabled: true },
  // AL-P02 / AL-P03 (P8-05): an account under its threshold, or in the red.
  { key: 'account_alert', family: 'budgets', alert: 'AL-P02', category: 'action', priority: 'securite', requiresOptIn: false, defaultEnabled: true },
  // AL-P01 (P8-11): an expected income whose date has come — confirm it.
  { key: 'income_to_confirm', family: 'revenus', alert: 'AL-P01', category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  // AL-P06 (P6-07): a payment, recurrence or provision is coming up. Opt-in
  // only — the client's own rule for reminders. `enabled` defaults to true
  // like every other type; the gate is `optedIn`, false by default.
  { key: 'reminder_upcoming', family: 'echeances', alert: 'AL-P06', category: 'action', priority: 'echeance', requiresOptIn: true, defaultEnabled: true },
  // AL-P07: a planned or regular payment whose date has passed, unconfirmed.
  { key: 'payment_to_confirm', family: 'echeances', alert: 'AL-P07', category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  // AL-P10: a debt's due date in 3 days, or passed (referential, tab 13).
  { key: 'debt_due', family: 'dettes', alert: 'AL-P10', category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  // AL-P10: the share of income taken by instalments, at the referential's
  // levels (30 %, 40 %, 50 %).
  { key: 'debt_ratio', family: 'dettes', alert: 'AL-P10', category: 'information', priority: 'budget', requiresOptIn: false, defaultEnabled: true },
  // AL-P08 (P6-08): a goal's date has passed, unreached.
  { key: 'goal_overdue', family: 'objectifs', alert: 'AL-P08', category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  // AL-P08: a goal reaches a quarter, a half, three quarters, all of it.
  { key: 'goal_milestone', family: 'objectifs', alert: 'AL-P08', category: 'information', priority: 'apprentissage', requiresOptIn: false, defaultEnabled: true },
  // AL-P08: the planned monthly contribution has not been made this month.
  { key: 'goal_contribution_missed', family: 'objectifs', alert: 'AL-P08', category: 'action', priority: 'budget', requiresOptIn: false, defaultEnabled: true },
  // AL-P09: the emergency fund under one month, under its target, or reached.
  { key: 'emergency_fund', family: 'objectifs', alert: 'AL-P09', category: 'action', priority: 'securite', requiresOptIn: false, defaultEnabled: true },
  // AL-P12: a course started and left for a week.
  { key: 'learning_to_continue', family: 'formation', alert: 'AL-P12', category: 'information', priority: 'apprentissage', requiresOptIn: false, defaultEnabled: true },
  // Gestion commune (P9-09, tab 14 of the collective workbook).
  { key: 'space_member', family: 'collectif', alert: null, category: 'information', priority: 'apprentissage', requiresOptIn: false, defaultEnabled: true },
  { key: 'space_expense', family: 'collectif', alert: null, category: 'information', priority: 'apprentissage', requiresOptIn: false, defaultEnabled: true },
  { key: 'space_budget', family: 'collectif', alert: null, category: 'action', priority: 'budget', requiresOptIn: false, defaultEnabled: true },
  { key: 'space_settlement', family: 'collectif', alert: null, category: 'action', priority: 'budget', requiresOptIn: false, defaultEnabled: true },
  { key: 'space_bill', family: 'collectif', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  { key: 'space_task', family: 'collectif', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  { key: 'space_contribution', family: 'collectif', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  { key: 'space_goal_gap', family: 'collectif', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  { key: 'space_permission', family: 'collectif', alert: null, category: 'information', priority: 'apprentissage', requiresOptIn: false, defaultEnabled: true },
  // P6-13: another member of a shared space changed what they share.
  { key: 'sharing_changed', family: 'securite', alert: null, category: 'information', priority: 'apprentissage', requiresOptIn: false, defaultEnabled: true },
  // R25: a published regulatory rule that concerns one of the person's organisations.
  // ECR-0073 (2026-12-07): « Écart au-delà tolérance : notification responsable. »
  // ECR-0182 (2026-12-07): « Escalader » — a risk awaits the arbitration of the owner or the finance manager.
  // ECR-0051 (2026-12-07) NOT-00051: « Proche d'un seuil : dossier transition suggéré. »
  // ECR-0143 (2026-12-07) NOT-00143: « Quota atteint : refus ou demande extension. »
  { key: 'seats_quota', family: 'budgets', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  { key: 'transition_threshold', family: 'budgets', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  { key: 'risk_escalated', family: 'budgets', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  { key: 'cash_gap', family: 'budgets', alert: null, category: 'action', priority: 'securite', requiresOptIn: false, defaultEnabled: true },
  // ECR-0084 (2026-12-07): « BFR en hausse vs cash : notification. »
  { key: 'wc_rise', family: 'budgets', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  // ECR-0006 (2026-12-07): « Document arrive à expiration : rappel. »
  { key: 'vault_expiry', family: 'budgets', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  // ECR-0004 (2026-12-07): « Import validé : vues recalculées » ; ECR-0313 : « Synchronisation échouée ».
  // R60-28 (ECR-0071): a decision tied to a milestone that is late and not reached.
  { key: 'milestone_missed', family: 'budgets', alert: null, category: 'information', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  // 27/12: an accounting firm invites the person's organisation to give it a mandate.
  { key: 'firm_invitation', family: 'budgets', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  // R63-08 (MI-23): an invoice reaches J-7, J or J+1 and still owes.
  { key: 'due_reminder', family: 'budgets', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  // GP-F11 / SOC-F035 (2026-12-24): an open alert of a project, and a review of a project that is late.
  // plan.txt lot L3 (2026-12-24): a limit of an international-trade file reaches J-30, J-15, J-7, J-1, J0 or is late.
  { key: 'trade_clock', family: 'echeances', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  { key: 'project_alert', family: 'budgets', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  { key: 'project_review_late', family: 'budgets', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  // R60-27 (ECR-0348): a month of the books is closed, its snapshot frozen.
  { key: 'period_closed', family: 'budgets', alert: null, category: 'information', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  { key: 'import_done', family: 'budgets', alert: null, category: 'information', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  { key: 'import_failed', family: 'budgets', alert: null, category: 'action', priority: 'securite', requiresOptIn: false, defaultEnabled: true },
  // ECR-0075 (2026-12-07): « Retard selon politique : rappel » — the next action planned with a client reminder.
  { key: 'client_followup', family: 'budgets', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  // ECR-0056 (R60-2): a test of a startup has its result — the criterion written beforehand is reached or not.
  { key: 'experiment_result', family: 'objectifs', alert: null, category: 'information', priority: 'apprentissage', requiresOptIn: false, defaultEnabled: true },
  // SRV-0155 (2026-12-24): an export taken in the background is ready.
  { key: 'export_ready', family: 'budgets', alert: null, category: 'information', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  // ECR-0052 (24/12): the runway of a startup is under its target — once a month.
  { key: 'runway_low', family: 'budgets', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  // SRV-0015 (2026-12-24): an official source of the watch changed since the server last read it — to read again.
  { key: 'reg_source_changed', family: 'reglementaire', alert: null, category: 'action', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
  { key: 'reg_rule', family: 'reglementaire', alert: null, category: 'information', priority: 'echeance', requiresOptIn: false, defaultEnabled: true },
];

export const NOTIFICATION_TYPE_KEYS = NOTIFICATION_TYPES.map((t) => t.key);
export const notificationTypeByKey = (key) => NOTIFICATION_TYPES.find((t) => t.key === key) ?? null;

// Anti-repetition: an ESCALATING signal (a threshold level going up) is new
// information and gets a new row; the same level does not. A ONE-OFF fact
// (a goal going overdue) is created once per reference, full stop — matching
// is done by the caller via `dedupeBy` ('level' vs 'reference').
export const NOTIFICATIONS_PER_DAY_MAX = 30;
export const REMINDER_WINDOW_DAYS = 7;
