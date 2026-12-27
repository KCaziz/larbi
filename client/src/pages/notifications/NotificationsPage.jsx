import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Bell, BellOff, Check } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import BrowserPush from './BrowserPush.jsx';
import { formatDate } from '../../lib/format.js';
import { formatMoney } from '../../lib/money.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import './Notifications.css';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// The client's families of notifications (answer D7), in his order.
const FAMILIES = ['budgets', 'revenus', 'echeances', 'dettes', 'objectifs', 'formation', 'securite', 'collectif'];

// Notifications and alerts (P6-18), screen C24. In-app only for now (« canal
// in-app d'abord ; e-mail / push selon P6-01 »).
export default function NotificationsPage() {
  const { t, i18n } = useTranslation();
  const [category, setCategory] = useState('');
  const [readFilter, setReadFilter] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  useDocumentMeta(t('notifications.title'), t('notifications.intro'));

  const query = new URLSearchParams();
  if (category) query.set('category', category);
  if (readFilter) query.set('read', readFilter);
  const notifications = useApi(`/fin/notifications?${query.toString()}`);

  async function markRead(id, read) {
    await api.put(`/fin/notifications/${id}/lu`, { read });
    notifications.reload();
  }

  async function markAllRead() {
    await api.post('/fin/notifications/tout-lire', {});
    notifications.reload();
  }

  if (notifications.status === 'loading' && !notifications.data) return <LoadingState />;
  if (notifications.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={notifications.reload} />;

  const list = notifications.data.notifications;

  return (
    <>
      <PageHeader icon={Bell} title={t('notifications.title')} subtitle={t('notifications.intro')} maxWidth={760} />
      <div className="notifications-page">
        <div className="notifications-toolbar">
          <label className="sr-only" htmlFor="notif-category">
            {fieldLabel(t('notifications.filterCategory'))}
          </label>
          <select id="notif-category" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">{t('notifications.allCategories')}</option>
            <option value="action">{t('notifications.categories.action')}</option>
            <option value="information">{t('notifications.categories.information')}</option>
            <option value="securite">{t('notifications.categories.securite')}</option>
          </select>

          <label className="sr-only" htmlFor="notif-read">
            {fieldLabel(t('notifications.filterRead'))}
          </label>
          <select id="notif-read" value={readFilter} onChange={(event) => setReadFilter(event.target.value)}>
            <option value="">{t('notifications.allStatuses')}</option>
            <option value="false">{t('notifications.unread')}</option>
            <option value="true">{t('notifications.read')}</option>
          </select>

          <Button variant="secondary" onClick={markAllRead} disabled={notifications.data.nonLues === 0}>
            <Check size={15} aria-hidden="true" /> {t('notifications.markAllRead')}
          </Button>
          <button type="button" className="notifications-plain" onClick={() => setShowSettings((v) => !v)}>
            <BellOff size={15} aria-hidden="true" /> {t('notifications.settings')}
          </button>
        </div>

        {showSettings && <NotificationSettings t={t} onDone={() => setShowSettings(false)} />}

        {list.length === 0 ? (
          <Notice variant="info">{t('notifications.none')}</Notice>
        ) : (
          <ul className="notifications-list">
            {list.map((n) => (
              <li key={n.id} className={n.read ? 'notifications-row' : 'notifications-row notifications-row-unread'}>
                <span className={`notifications-dot notifications-dot-${n.category}`} aria-hidden="true" />
                <div className="notifications-body">
                  <p className="notifications-text">
                    <NotificationText t={t} language={i18n.language} notification={n} />
                  </p>
                  <span className="notifications-date">{formatDate(i18n.language, n.createdAt)}</span>
                </div>
                {n.link && (
                  <Link to={n.link} className="notifications-link">
                    {t('notifications.open')}
                  </Link>
                )}
                <button type="button" className="notifications-icon" onClick={() => markRead(n.id, !n.read)}>
                  {n.read ? t('notifications.markUnread') : t('notifications.markRead')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function NotificationText({ t, language, notification: n }) {
  switch (n.type) {
    case 'budget_alert':
      return t(`notifications.messages.budgetAlert.${n.params.niveau}`, { label: n.params.label ?? t('notifications.noCategory') });
    case 'goal_overdue':
      return t('notifications.messages.goalOverdue', { label: n.params.label });
    case 'goal_milestone':
      return t('notifications.messages.goalMilestone', { label: n.params.label, percent: Math.round(Number(n.params.niveau ?? 0) * 100) });
    case 'sharing_changed':
      return t('notifications.messages.sharingChanged', { kinds: (n.params.kinds ?? []).map((kind) => t(`spaces.dataKinds.${kind}`)).join(', ') });
    // Gestion commune (P9-09).
    case 'space_member':
      return t(`notifications.messages.spaceMember.${n.params.event}`);
    case 'space_expense':
      return t('notifications.messages.spaceExpense', { label: n.params.label });
    case 'space_budget':
      return t(`notifications.messages.spaceBudget.${n.params.niveau}`);
    case 'space_settlement':
      return t('notifications.messages.spaceSettlement');
    case 'space_bill':
      return t('notifications.messages.spaceBill', { label: n.params.label, count: n.params.days, date: formatDate(language, n.params.date) });
    case 'space_task':
      return t(`notifications.messages.spaceTask.${n.params.niveau}`, { label: n.params.label, date: formatDate(language, n.params.date) });
    case 'space_contribution':
      return t('notifications.messages.spaceContribution', { date: formatDate(language, n.params.date) });
    case 'space_goal_gap':
      return t(`notifications.messages.spaceGoalGap.${n.params.event}`, {
        label: n.params.label,
        percent: n.params.percent,
        gap: n.params.gap === undefined ? '' : formatMoney(language, n.params.gap, n.params.currency),
        expected: n.params.expected === undefined ? '' : formatMoney(language, n.params.expected, n.params.currency),
      });
    case 'space_permission':
      return t(`notifications.messages.spacePermission.${n.params.role}`);
    case 'reminder_upcoming':
      return t(`notifications.messages.reminder.${n.params.kind}`, { label: n.params.label ?? '', date: formatDate(language, n.params.date) });
    // P8-18: the client's alerts AL-P01 to AL-P12.
    case 'account_alert':
      return t(`notifications.messages.accountAlert.${n.params.niveau}`, { label: n.params.label });
    case 'income_to_confirm':
      return t('notifications.messages.incomeToConfirm', { label: n.params.label ?? '', date: formatDate(language, n.params.date) });
    case 'payment_to_confirm':
      return t('notifications.messages.paymentToConfirm', { label: n.params.label ?? '', date: formatDate(language, n.params.date) });
    case 'debt_due':
      return t(`notifications.messages.debtDue.${n.params.niveau}`, { label: n.params.label, date: formatDate(language, n.params.date) });
    case 'debt_ratio':
      return t(`notifications.messages.debtRatio.${n.params.niveau}`);
    case 'goal_contribution_missed':
      return t('notifications.messages.goalContributionMissed', { label: n.params.label });
    case 'emergency_fund':
      return t(`notifications.messages.emergencyFund.${n.params.niveau}`);
    case 'learning_to_continue':
      return t('notifications.messages.learningToContinue', { label: n.params.label });
    // ECR-0182: a risk escalated, awaiting an arbitration.
    // ECR-0143 (NOT-00143): a cohort's places are all taken.
    case 'seats_quota':
      return t('notifications.messages.seatsQuota', { institution: n.params.institution, cohort: n.params.cohort, count: n.params.places });
    // ECR-0051 (NOT-00051): near the ceiling, a transition file is suggested.
    case 'transition_threshold':
      return t('notifications.messages.transitionThreshold', { organisation: n.params.organisation, part: n.params.part });
    case 'risk_escalated':
      return t('notifications.messages.riskEscalated', { organisation: n.params.organisation, title: n.params.title });
    // ECR-0073: a cash day closed with a gap above the tolerance.
    case 'cash_gap':
      return t('notifications.messages.cashGap', { organisation: n.params.organisation, date: formatDate(language, n.params.date), gap: n.params.gapText });
    // ECR-0084: the working capital up while the cash is down.
    case 'wc_rise':
      return t('notifications.messages.wcRise', { organisation: n.params.organisation, rise: n.params.riseText });
    // ECR-0006: a document of the vault reaches its end of validity.
    case 'vault_expiry':
      return t('notifications.messages.vaultExpiry', { organisation: n.params.organisation, title: n.params.title, date: formatDate(language, n.params.date) });
    // ECR-0004 / ECR-0313: an import applied, or applied in part / refused.
    case 'import_done':
      return t('notifications.messages.importDone', { organisation: n.params.organisation, type: t(`imports.types.${n.params.type}`), count: n.params.created });
    // ECR-0071: a decision tied to a milestone not reached by its date.
    case 'milestone_missed':
      return t('notifications.messages.milestoneMissed', { organisation: n.params.organisation, milestone: n.params.milestone, date: formatDate(language, n.params.date) });
    // 27/12: an accounting firm invites the person's organisation to give it a mandate.
    case 'firm_invitation':
      return t('notifications.messages.firmInvitation', { cabinet: n.params.cabinet, entity: n.params.entity });
    // R63-08 (MI-23): an invoice reaches J-7, J or J+1 of its due date and still owes.
    case 'due_reminder':
      return t('notifications.messages.dueReminder', { organisation: n.params.organisation, number: n.params.number, milestone: n.params.milestone, date: formatDate(language, n.params.date) });
    // ECR-0348: a month closed, with its version.
    case 'period_closed':
      return t('notifications.messages.periodClosed', { organisation: n.params.organisation, period: n.params.period, version: n.params.version });
    case 'import_failed':
      return t('notifications.messages.importFailed', { organisation: n.params.organisation, type: t(`imports.types.${n.params.type}`), created: n.params.created, rejected: n.params.rejected });
    // ECR-0075: the next action planned with a client who still owes.
    case 'client_followup':
      return t('notifications.messages.clientFollowup', { organisation: n.params.organisation, client: n.params.client, date: formatDate(language, n.params.date) });
    // ECR-0056: the criterion of a test is reached or not.
    case 'experiment_result':
      return t(n.params.reached ? 'notifications.messages.experimentReached' : 'notifications.messages.experimentMissed', { organisation: n.params.organisation, criterion: n.params.criterion });
    // plan.txt lot L3: a limit of an international-trade file reaches a tier, or is late.
    case 'trade_clock':
      return t(n.params.tier === 'late' ? 'notifications.messages.tradeClockLate' : 'notifications.messages.tradeClock', { organisation: n.params.organisation, reference: n.params.reference, kind: t(`tradeFile.clockKinds.${n.params.kind}`), date: formatDate(language, n.params.date), days: n.params.days });
    // GP-F11 / SOC-F035: an open alert of a project, a review that is late.
    case 'project_alert':
      return t('notifications.messages.projectAlert', { organisation: n.params.organisation, project: n.params.project });
    case 'project_review_late':
      return t('notifications.messages.projectReviewLate', { organisation: n.params.organisation, project: n.params.project, date: n.params.date ? formatDate(language, n.params.date) : '—' });
    // ECR-0052: the runway of a startup is under its target.
    case 'runway_low':
      return t('notifications.messages.runwayLow', { organisation: n.params.organisation, months: n.params.months, target: n.params.target });
    // SRV-0155: an export taken in the background is ready.
    case 'export_ready':
      return t('notifications.messages.exportReady', { organisation: n.params.organisation, module: t(`exportCenter.modules.${n.params.module}`), format: String(n.params.format ?? 'csv').toUpperCase() });
    // R25: a published regulatory rule that concerns one of the person's organisations.
    case 'reg_rule':
      return t('notifications.messages.regRule', { title: n.params.title, theme: t(`regWatch.themes.${n.params.theme}`), date: n.params.date ? formatDate(language, n.params.date) : '—' });
    default:
      return n.type;
  }
}

function NotificationSettings({ t, onDone }) {
  const settings = useApi('/fin/notifications/parametres');
  const [message, setMessage] = useState(null);

  async function toggle(type, field, value) {
    setMessage(null);
    try {
      await api.put('/fin/notifications/parametres', { [type]: { [field]: value } });
      settings.reload();
    } catch {
      setMessage({ text: t('notifications.errors.refused') });
    }
  }

  // A whole family at once: every one of its types in one change.
  async function toggleFamily(rows, enabled) {
    setMessage(null);
    try {
      await api.put('/fin/notifications/parametres', Object.fromEntries(rows.map((setting) => [setting.type, { enabled }])));
      settings.reload();
    } catch {
      setMessage({ text: t('notifications.errors.refused') });
    }
  }

  if (!settings.data) return null;

  return (
    <div className="notifications-settings">
      <BrowserPush />
      {message && (
        <p className="form-error" role="status">
          {message.text}
        </p>
      )}
      {/* By family (the client's answer D7): budgets, revenus, échéances,
          dettes, objectifs, formation, sécurité — each one on or off, and
          its alerts one by one. */}
      {FAMILIES.map((family) => {
        const rows = settings.data.parametres.filter((setting) => setting.family === family);
        if (rows.length === 0) return null;
        const on = rows.some((setting) => setting.enabled);
        return (
          <fieldset key={family} className="notifications-family">
            <legend>
              <label className="notifications-check notifications-family-toggle">
                <input type="checkbox" checked={on} onChange={(event) => toggleFamily(rows, event.target.checked)} />
                {fieldLabel(t(`notifications.families.${family}`))}
              </label>
            </legend>
      <ul className="notifications-settings-list">
        {rows.map((setting) => (
          <li key={setting.type}>
            <span className="notifications-settings-label">{t(`notifications.typeLabels.${setting.type}`)}</span>
            <label className="notifications-check">
              <input type="checkbox" checked={setting.enabled} onChange={(event) => toggle(setting.type, 'enabled', event.target.checked)} />
              {fieldLabel(t('notifications.enabled'))}
            </label>
            {setting.requiresOptIn && (
              <label className="notifications-check">
                <input type="checkbox" checked={setting.optedIn} onChange={(event) => toggle(setting.type, 'optedIn', event.target.checked)} />
                {fieldLabel(t('notifications.optedIn'))}
              </label>
            )}
          </li>
        ))}
      </ul>
          </fieldset>
        );
      })}
      <button type="button" className="notifications-plain" onClick={onDone}>
        {t('notifications.close')}
      </button>
    </div>
  );
}
