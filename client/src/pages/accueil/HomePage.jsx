import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ArrowRight, Calculator, CalendarDays, GraduationCap, HeartPulse, Home, PiggyBank, PieChart, Plus, Scale, ShieldCheck, Target, Wallet, Wrench } from 'lucide-react';
import { api } from '../../lib/api.js';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate, outOf100 } from '../../lib/format.js';
import { periodRange } from '../../lib/finControls.js';
import { useAccountScope } from '../../lib/accountScope.js';
import Waves from '../../components/ui/Waves.jsx';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import FlowDetail, { FLOW_PARTS } from '../../components/fincludia/FlowDetail.jsx';
import FigureCard, { HowToCompute } from '../../components/fincludia/FigureCard.jsx';
import NextActionCard from '../../components/fincludia/NextActionCard.jsx';
import CategoryChip from '../../components/fincludia/CategoryChip.jsx';
import { flowClass, flowOf } from '../../lib/flows.js';
import PeriodSelector from '../../components/fincludia/PeriodSelector.jsx';
import RingChart from '../../components/fincludia/RingChart.jsx';
import { QuickAddLink } from '../../components/fincludia/QuickAdd.jsx';
import MiniFlow from './MiniFlow.jsx';
import '../../components/fincludia/Fincludia.css';
import '../argent/MyMoney.css';
import '../mouvements/Movements.css';
import './Home.css';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// The Accueil (P8-06, tab 03_Accueil_Synthese): ONE screen, the same for every
// profile (ARC-01) — only the learning block depends on the profile. Block by
// block in the client's order: the total balance (or one account), the
// Synthèse beside it, the three central shortcuts, the period, the ring that
// changes with the active tab and filters the movements under it, the tools,
// « Nos budgets », the goals and the emergency fund, the due dates, « Aujourd'hui
// », the financial health and the learning. Nothing is computed here.
const RING_TABS = ['accounts', 'expenses', 'income', 'flow'];
const QUICK_ACTIONS = [
  { key: 'budget', to: '/app/budgets/nouveau', icon: PiggyBank, tone: 'deep' },
  { key: 'goal', to: '/app/objectifs', icon: Target, tone: 'teal' },
  { key: 'simulate', to: '/app/outils/simulateurs', icon: Calculator, tone: 'mint' },
  { key: 'compare', to: '/app/outils/comparateur', icon: Scale, tone: 'light' },
];

// R17-02: the period chosen on the Accueil is kept when the person goes to
// another screen and comes back; the account is shared by every screen
// (lib/accountScope). Kept in this browser; nothing personal in the value.
const HOME_VIEW_KEY = 'fincludia.home.view';
function readHomeView() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(HOME_VIEW_KEY) ?? 'null');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}
function saveHomeView(view) {
  try {
    window.localStorage.setItem(HOME_VIEW_KEY, JSON.stringify({ ...readHomeView(), ...view }));
  } catch {
    // Private browsing: the choice lasts as long as the page.
  }
}

export default function HomePage() {
  const { t, i18n } = useTranslation();
  useDocumentMeta(t('appHome.title'), t('appHome.intro'));
  const [period, setPeriodState] = useState(() => (typeof readHomeView().period === 'string' && readHomeView().period !== 'periode' ? readHomeView().period : 'mois'));
  const setPeriod = (value) => {
    setPeriodState(value);
    saveHomeView({ period: value });
  };
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [ringTab, setRingTab] = useState('expenses');
  const [tabChosen, setTabChosen] = useState(false);
  const [slice, setSlice] = useState(null);
  // R17-05: the account chosen is the one of every screen (lib/accountScope).
  const [accountView, setAccountView] = useAccountScope();

  const range = periodRange(period, new Date(), custom);
  // One account chosen (recette R9-06): the ring, the flow, the figures and the
  // movements are those of that account only.
  const oneAccount = accountView !== 'total' ? accountView : null;
  const periodQuery = [range ? `from=${new Date(`${range.from}T00:00:00.000Z`).toISOString()}&to=${new Date(`${range.to}T23:59:59.999Z`).toISOString()}` : '', oneAccount ? `accountId=${oneAccount}` : ''].filter(Boolean).join('&');
  const home = useApi(`/fin/accueil?${periodQuery}`);
  const today = useApi('/fin/aujourdhui');
  // Keep the previous answer on screen while a new period loads.
  const [kept, setKept] = useState(null);
  if (home.data && home.data !== kept) setKept(home.data);
  const data = home.data ?? kept;

  const movementsQuery = useMemo(() => {
    const params = new URLSearchParams({ pageSize: '8' });
    if (range) {
      params.set('from', new Date(`${range.from}T00:00:00.000Z`).toISOString());
      params.set('to', new Date(`${range.to}T23:59:59.999Z`).toISOString());
    } else {
      // Audit 2026-12-03 (ACC-05: the period applies to everything on the page):
      // « Mois » is the current month, for the movements too.
      const today = new Date();
      params.set('from', new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)).toISOString());
      params.set('to', new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1) - 1).toISOString());
    }
    if (ringTab === 'expenses') params.set('kind', 'expense');
    if (ringTab === 'income') params.set('kind', 'income');
    // R16: the « revenu initial » slice is no movement: nothing to filter.
    if (slice && slice !== 'initial' && (ringTab === 'expenses' || ringTab === 'income')) params.set(slice === 'none' ? 'uncategorised' : 'categoryId', slice === 'none' ? 'true' : slice);
    if (slice && ringTab === 'accounts') params.set('accountId', slice);
    if (oneAccount) params.set('accountId', oneAccount);
    else if (!params.has('accountId')) params.set('inTotal', 'true');
    return params.toString();
  }, [range?.from, range?.to, ringTab, slice, oneAccount]); // eslint-disable-line react-hooks/exhaustive-deps
  const movements = useApi(`/fin/transactions?${movementsQuery}`);

  if (!data && home.status === 'loading') return <LoadingState />;
  if (home.status === 'error' && !data) return <ErrorState message={t('state.loadError')} onRetry={home.reload} />;

  const { comptes, synthese, budget, objectifs, reserve, echeances } = data;
  // A first income shows at once (recette R9-03): with income and no spending
  // yet, the ring opens on « Revenus » — until the person picks a tab.
  if (!tabChosen && ringTab === 'expenses' && synthese.depensesParCategorie.length === 0 && synthese.revenusParCategorie.length > 0) setRingTab('income');
  const currency = synthese.currency;
  const total = comptes.totals.find((row) => row.currency === currency) ?? comptes.totals[0] ?? null;
  const openAccounts = comptes.accounts.filter((account) => !account.archivedAt);
  const shownAccount = openAccounts.find((account) => account.id === accountView) ?? null;
  // An account kept from before that no longer exists (deleted, archived): back to the total.
  // (After this render: the choice is shared with other screens, which must not
  // be updated while this one renders.)
  if (accountView !== 'total' && !shownAccount) queueMicrotask(() => setAccountView('total'));
  const view = today.data?.aujourdhui ?? null;

  // The category of a movement, from the breakdowns the server already named.
  const named = new Map([...synthese.depensesParCategorie, ...synthese.revenusParCategorie].filter((row) => row.categoryId).map((row) => [row.categoryId, row]));
  // Audit 2026-12-03: else the movement's own category (a movement may fall outside the breakdowns).
  const categoryOf = (row) => (row.categoryId ? (named.get(row.categoryId) ?? (row.category ? { ...row.category, categoryId: row.categoryId } : null)) : null);

  const carry = synthese.soldeRestant ?? null;
  const chooseCarry = async (choix) => {
    try {
      await api.put('/fin/solde-restant', { cle: carry.cle, choix });
      home.reload();
    } catch {
      // The question stays: nothing was saved.
    }
  };
  const ringRows = {
    accounts: openAccounts
      .filter((account) => !account.liability && account.solde.resultat > 0 && (oneAccount ? account.id === oneAccount : account.includeInTotal))
      .map((account) => ({ key: account.id, label: account.label, icon: account.icon, color: account.color, total: account.solde.resultat })),
    // R33: a transfer is its own slice, « Transferts ».
    expenses: synthese.depensesParCategorie.map((row) =>
      row.transfer
        ? { key: 'transfer', label: t('appHome.transfers'), icon: null, color: 'var(--chart-5)', total: row.total }
        : { key: row.categoryId ?? 'none', label: row.label ?? t('myMoney.noCategory'), icon: row.icon, color: row.color, total: row.total },
    ),
    income: [
      ...synthese.revenusParCategorie.map((row) =>
        row.initial
          ? { key: 'initial', label: t('appHome.initialIncome'), icon: null, color: null, total: row.total }
          : row.transfer
            ? { key: 'transfer', label: t('appHome.transfers'), icon: null, color: 'var(--chart-5)', total: row.total }
            : { key: row.categoryId ?? 'none', label: row.label ?? t('myMoney.noCategory'), icon: row.icon, color: row.color, total: row.total },
      ),
      // R33: the balance left from the period before, apart and in its own colour; negative, in red.
      ...(carry && carry.affiche && carry.montant > 0 ? [{ key: 'carry', label: t('appHome.carry.left'), icon: null, color: 'var(--chart-6)', total: carry.montant }] : []),
      ...(carry && carry.affiche && carry.montant < 0 ? [{ key: 'carry-negative', label: t('appHome.carry.negative'), icon: null, color: 'var(--danger, #C62828)', total: -carry.montant }] : []),
    ],
    flow: [
      // R33: income and spending carry the transfers now — the ring shows them apart, never twice.
      { key: 'in', label: t('appHome.receivedIncome'), color: 'var(--chart-4)', total: (synthese.revenus.resultat ?? 0) - (synthese.transferts?.recus ?? 0) },
      { key: 'out', label: t('appHome.paidExpenses'), color: 'var(--chart-2)', total: (synthese.depenses.resultat ?? 0) - (synthese.transferts?.emis ?? 0) },
      // R32: the transfers and the savings, in and out, beside income and spending.
      ...FLOW_PARTS.filter(([key]) => (synthese.fluxDetail?.[key] ?? 0) > 0).map(([key, label], index) => ({ key, label: t(`flowDetail.${label}`), color: `var(--chart-${[1, 3, 5, 6][index]})`, total: synthese.fluxDetail[key] })),
    ],
  }[ringTab];

  return (
    // P13-03: a wave at the head of the page and one at its foot; they cross as the page scrolls.
    <div className="waves-page home-waves">
      <Waves position="top" height={110} />
      <PageHeader icon={Home} title={t('appHome.title')} subtitle={t('appHome.intro')} maxWidth={1100} />
      <div className="home-page">
        {/* ACC-01 / ACC-02: the balance, total or one account, and the
            Synthèse right beside it. */}
        <section className="home-balance" aria-labelledby="home-balance-title">
          <div className="home-balance-main">
            <h2 id="home-balance-title" className="home-balance-label">
              <label htmlFor="home-account">{fieldLabel(t('appHome.balance'))}</label>
            </h2>
            <select id="home-account" value={accountView} onChange={(event) => setAccountView(event.target.value)} className="home-account-select">
              <option value="total">{t('appHome.allAccounts')}</option>
              {openAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.label}
                </option>
              ))}
            </select>
            <Link to="/app/comptes" className="home-balance-value">
              {shownAccount
                ? formatAmount(i18n.language, shownAccount.solde.resultat, shownAccount.currency)
                : total?.soldeTotal.resultat === null || !total
                  ? t('fincludia.notComputed')
                  : formatAmount(i18n.language, total.soldeTotal.resultat, total.currency)}
            </Link>
            {!shownAccount && (total?.soldeTotal.resultat === null || !total) && <HowToCompute hint={{ key: 'accounts', to: '/app/comptes/nouveau' }} />}
          </div>
          {/* Recette R9-14: « + » right under « Synthèse ». */}
          <div className="home-balance-side">
            <Link to="/app/synthese" className="home-synthesis-link">
              <PieChart size={18} aria-hidden="true" /> {t('appNav.synthesis')}
            </Link>
            <QuickAddLink className="home-add-link">
              <Plus size={18} aria-hidden="true" /> {t('appHome.expensesAndIncome')}
            </QuickAddLink>
          </div>
        </section>

        {/* Refonte 2026-11-16: the four quick actions of the client's model,
            each to a screen that exists (adding a movement is the « + » above). */}
        <nav className="home-quick" aria-label={t('appHome.quick.label')}>
          {QUICK_ACTIONS.map((action) => (
            <Link key={action.key} to={action.to} className={`home-quick-tile home-quick-${action.tone}`}>
              <action.icon size={24} aria-hidden="true" />
              <span>{t(`appHome.quick.${action.key}`)}</span>
            </Link>
          ))}
        </nav>

        {/* ACC-03: the three central shortcuts, always visible. */}
        <nav className="home-shortcuts" aria-label={t('appHome.shortcuts')}>
          <Link to="/app/comptes">
            <Wallet size={18} aria-hidden="true" /> {t('appNav.accounts')}
          </Link>
          <button type="button" onClick={() => setRingTab('flow')}>
            {t('appHome.netFlow')} :{' '}
            <strong>{synthese.fluxNet.resultat === null ? t('fincludia.notComputed') : formatAmount(i18n.language, synthese.fluxNet.resultat, currency)}</strong>
          </button>
        </nav>

        {/* ACC-05: the period drives every figure of the page. */}
        <PeriodSelector value={period} onChange={setPeriod} name="home-period" periods={['jour', 'semaine', 'mois', '90jours', 'annee', 'periode']} custom={custom} onCustomChange={setCustom} />

        {/* R33: a negative balance left — the person says what to do with it. */}
        {carry && carry.montant < 0 && !carry.choixFait && (
          <div className="home-carry-question" role="group" aria-label={t('appHome.carry.question', { amount: formatAmount(i18n.language, -carry.montant, currency) })}>
            <p>{t('appHome.carry.question', { amount: formatAmount(i18n.language, -carry.montant, currency) })}</p>
            <div className="inv-actions">
              <Button type="button" onClick={() => chooseCarry('settle')}>
                {t('appHome.carry.settle')}
              </Button>
              <Button type="button" variant="secondary" onClick={() => chooseCarry('visible')}>
                {t('appHome.carry.visible')}
              </Button>
              <Button type="button" variant="ghost" onClick={() => chooseCarry('hide')}>
                {t('appHome.carry.hide')}
              </Button>
            </div>
          </div>
        )}
        {/* R33: « consommer le revenu mensuel ; un dépassement doit être signalé ». */}
        {synthese.depassement?.montant > 0 && (
          <Notice variant="action-needed">
            {t(synthese.depassement.entameSoldeRestant ? 'appHome.overspend.eatsCarry' : 'appHome.overspend.beyond', { amount: formatAmount(i18n.language, synthese.depassement.montant, currency) })}
          </Notice>
        )}

        <div className="fin-figure-grid">
          <FigureCard label={t('movements.tabs.income')} answer={synthese.revenus}>
            {/* R16: the part of the income that is the starting balance of an account opened in the period. */}
            {!!synthese.revenuInitial?.montant && <p className="fin-hint" title={t('appHome.initialIncomeTitle')}>{t('appHome.initialIncomeHint', { amount: formatAmount(i18n.language, synthese.revenuInitial.montant, currency) })}</p>}
            {/* Audit 2026-12-03: movements in another currency are counted apart, never converted. */}
            {synthese.autresDevises?.length > 0 && <p className="fin-hint">{t('appHome.otherCurrencies', { currencies: synthese.autresDevises.join(', '), currency })}</p>}
            {/* R31: the salary of the end of last month, counted in the month it funds. */}
            {synthese.revenusAvance?.recusAvant?.map((row, index) => (
              <p key={`adv-${index}`} className="fin-hint">
                {t('appHome.advanceIncomeHint', { label: row.libelle ?? '', amount: formatAmount(i18n.language, row.montant, currency), date: formatDate(i18n.language, row.recuLe) })}
              </p>
            ))}
            {/* R33: the balance left from the period before — apart from the income of the period. */}
            {carry && carry.affiche && carry.montant !== 0 && (
              <p className={`fin-hint home-carry${carry.montant < 0 ? ' is-negative' : ''}`} title={carry.montant > 0 ? t('appHome.carry.leftTitle') : undefined}>
                {t(carry.montant > 0 ? 'appHome.carry.leftHint' : 'appHome.carry.negativeHint', { amount: formatAmount(i18n.language, Math.abs(carry.montant), currency) })}
                {carry.montant < 0 && ` ${t(`appHome.carry.choice.${carry.choix}`)}`}
              </p>
            )}
            {/* Recette R10-05: what is still expected this period, to confirm on arrival. */}
            {synthese.revenusAttendus?.count > 0 && (
              <p className="fin-hint home-expected">
                {t('appHome.incomeExpected', { amount: formatAmount(i18n.language, synthese.revenusAttendus.total, currency) })} <Link to="/app/aujourdhui">{t('appHome.incomeConfirm')}</Link>
              </p>
            )}
          </FigureCard>
          <FigureCard label={t('movements.tabs.expense')} answer={synthese.depenses}>
            {/* R13: where the spending of the month stands against the budgets. */}
            {period === 'mois' && !data.budget && synthese.depenses.resultat > 0 && (
              <p className="fin-hint">
                {t('appHome.noBudgetForSpending')} <Link to="/app/budgets/nouveau">{t('appHome.createBudget')}</Link>
              </p>
            )}
            {period === 'mois' && data.budget?.horsEnveloppe?.resultat > 0 && (
              <p className="fin-hint">
                {t('appHome.outsideBudget', { amount: formatAmount(i18n.language, data.budget.horsEnveloppe.resultat, currency) })} <Link to={`/app/budgets/${data.budget.id}`}>{t('appHome.seeBudget')}</Link>
              </p>
            )}
          </FigureCard>
          <FigureCard label={t('appHome.netFlow')} answer={synthese.fluxNet}>
            {/* R32: every movement in and out — transfers and savings included. */}
            <FlowDetail detail={synthese.fluxDetail} currency={currency} />
          </FigureCard>
          {/* Recette R18 (2026-11-18): « j'ai déclaré un revenu prévu mais il ne
              s'affiche pas à l'accueil dans les calculs ». What arrived stays
              apart (the flux above equals the balance); what is still expected
              this period is now a figure of its own, the same rule as the
              budget's: resources (received + expected) − expenses. */}
          {synthese.revenusAttendus?.count > 0 && (
            <FigureCard
              label={t('appHome.plannedFlow')}
              answer={{ resultat: (synthese.revenus.resultat ?? 0) + synthese.revenusAttendus.total - (synthese.depenses.resultat ?? 0), unite: currency, formule_id: 'PB-F006' }}
            >
              <p className="fin-hint">
                {t('appHome.plannedFlowDetail', {
                  received: formatAmount(i18n.language, synthese.revenus.resultat ?? 0, currency),
                  expected: formatAmount(i18n.language, synthese.revenusAttendus.total, currency),
                  expenses: formatAmount(i18n.language, synthese.depenses.resultat ?? 0, currency),
                })}
              </p>
            </FigureCard>
          )}
        </div>

        {/* P8-24: the declared resources, the salary first — what is expected, apart
            from what was received (the figures above). */}
        {synthese.revenusDeclares?.length > 0 && (
          <section className="home-resources" aria-labelledby="home-resources-title">
            <h2 id="home-resources-title">{t('appHome.expectedIncome')}</h2>
            <ul className="home-resources-list">
              {synthese.revenusDeclares.map((row) => (
                <li key={row.id}>
                  <span>
                    {row.label ?? t('myMoney.noCategory')}
                    {row.salary && <span className="home-resources-tag">{t('appHome.salary')}</span>}
                  </span>
                  <span>
                    {formatAmount(i18n.language, row.value, row.currency)} · {t(`calendar.frequencies.${row.frequency}`, row.frequency)}
                  </span>
                </li>
              ))}
            </ul>
            <Link to="/app/budgets/revenus">{t('appHome.manageIncome')}</Link>
          </section>
        )}

        {/* ACC-04 / ACC-06; the movements below it and their link are ACC-10 (budget personnel) = moteur consolidé ACC-19. The tools square, then the ring of the active tab;
            a slice filters the movements under it (ACC-07 / ACC-08). */}
        <MiniFlow
          targetId="home-ring-section"
          rows={ringRows}
          title={t(`appHome.ringTabs.${ringTab}`)}
          figure={ringTab === 'flow' ? (synthese.revenus.resultat ?? 0) - (synthese.depenses.resultat ?? 0) : null}
          currency={currency}
        />
        <section id="home-ring-section" className="home-ring-section" aria-labelledby="home-ring-title">
          <h2 id="home-ring-title" className="sr-only">
            {t('appHome.distribution')}
          </h2>
          <div className="movements-tabs" role="tablist" aria-label={t('appHome.distribution')}>
            {RING_TABS.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={ringTab === key}
                className={ringTab === key ? 'movements-tab active' : 'movements-tab'}
                onClick={() => {
                  setRingTab(key);
                  setTabChosen(true);
                  setSlice(null);
                }}
              >
                {t(`appHome.ringTabs.${key}`)}
              </button>
            ))}
          </div>
          <div className="home-ring-row">
            <Link to="/app/outils" className="home-tools-tile">
              <Wrench size={22} aria-hidden="true" />
              <span>{t('appNav.tools')}</span>
            </Link>
            <RingChart
              rows={ringRows}
              currency={currency}
              selected={slice}
              onSelect={ringTab === 'flow' ? null : setSlice}
              label={t(`appHome.ringTabs.${ringTab}`)}
              center={ringTab === 'flow' ? { label: t('appHome.netFlow'), value: (synthese.revenus.resultat ?? 0) - (synthese.depenses.resultat ?? 0) } : null}
              shares={ringTab !== 'flow'}
            />
          </div>

          {movements.data && (
            <div className="home-movements">
              <ul className="money-list">
                {movements.data.transactions.map((row) => (
                  // P8-27: each movement in its flow's colour, its category as a chip.
                  <li key={row.id} className={`money-row movements-row ${flowClass(flowOf(row, categoryOf(row)))}`}>
                    <span className="money-row-date">{formatDate(i18n.language, row.occurredAt)}</span>
                    <span className="money-row-amount flow-amount">
                      {row.kind === 'income' || row.kind === 'transfer_in' ? '+' : '−'} {formatAmount(i18n.language, row.value, row.currency)}
                    </span>
                    <span className="money-row-category">
                      <CategoryChip category={categoryOf(row)} fallback={row.note ?? t('myMoney.noCategory')} compact />
                    </span>
                  </li>
                ))}
              </ul>
              {movements.data.transactions.length === 0 && <p className="fin-hint">{t('myMoney.noTransaction')}</p>}
              <Link to={`/app/mouvements${movementsLink(ringTab, slice)}`} className="home-more">
                {t('appHome.allMovements')} <ArrowRight size={14} aria-hidden="true" className="icon-dir" />
              </Link>
            </div>
          )}
        </section>

        {/* The client's « 1–3 actions » (screen C04), his « 3 suggestions »:
            the first one as THE next action, the others beside it, in the
            server's order (sécurité > échéance > budget > apprentissage). */}
        {view?.actions?.length > 0 && (
          <section aria-labelledby="home-today">
            <h2 id="home-today">{t('appHome.suggestions')}</h2>
            <div className="home-suggestions">
              <NextActionCard action={view.actions[0]} />
              {view.actions.length > 1 && (
                <ul className="home-suggestion-list">
                  {view.actions.slice(1, 3).map((action) => (
                    <li key={action.key} className={`home-suggestion today-action-${action.priority}`}>
                      <Link to={action.to}>
                        <span>{t(`today.actions.${action.key}`, action.contexte ?? {})}</span>
                        <ArrowRight size={16} aria-hidden="true" className="icon-dir" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <Link to="/app/aujourdhui" className="home-more">
              {t('appHome.seeToday')} <ArrowRight size={14} aria-hidden="true" className="icon-dir" />
            </Link>
          </section>
        )}

        <div className="home-grid">
          {/* Moteur consolidé ACC-10. « Nos budgets » and its « + », which opens budget management —
              never an implicit entry. */}
          <section className="home-card" aria-labelledby="home-budgets">
            <div className="home-card-head">
              <h2 id="home-budgets">{t('appHome.budgets')}</h2>
              <Link to="/app/budgets" className="app-icon-button" title={t('appHome.manageBudgets')}>
                <Plus size={16} aria-hidden="true" />
                <span className="sr-only">{t('appHome.manageBudgets')}</span>
              </Link>
            </div>
            {!budget ? (
              <p className="fin-hint">
                {t(oneAccount ? 'appHome.noBudgetForAccount' : 'appHome.noBudget')} <Link to="/app/budgets">{t('appHome.createBudget')}</Link>
              </p>
            ) : (
              <>
                <Link to={`/app/budgets/${budget.id}`}>{budget.label}</Link>
                <span className="fin-hint"> · {budget.accountId ? openAccounts.find((account) => account.id === budget.accountId)?.label ?? '' : t('appHome.budgetOnTotal')}</span>
                <ul className="home-budget-lines">
                  {budget.enveloppes.slice(0, 5).map((line) => (
                    <li key={line.id}>
                      <span>
                        {line.label ?? t('budget.noCategory')}
                        {/* ACC-10: « prévu, réel, reste » of each envelope. */}
                        <span className="home-budget-detail">
                          {t('appHome.budgetLine', {
                            reel: formatAmount(i18n.language, line.reel ?? 0, budget.currency ?? currency),
                            prevu: formatAmount(i18n.language, line.prevu ?? 0, budget.currency ?? currency),
                            reste: line.reste?.resultat === null || line.reste?.resultat === undefined ? '—' : formatAmount(i18n.language, line.reste.resultat, budget.currency ?? currency),
                          })}
                        </span>
                      </span>
                      <span className="home-meter" aria-hidden="true">
                        <span style={{ inlineSize: `${Math.min(100, Math.round((line.taux.resultat ?? 0) * 100))}%` }} className={line.alerte === 'exceeded' ? 'over' : ''} />
                      </span>
                      <span className="home-budget-rate">{line.taux.resultat === null ? '—' : `${Math.round(line.taux.resultat * 100)} %`}</span>
                    </li>
                  ))}
                </ul>
                {/* ACC-10: the budget's own totals and its average per day. */}
                {budget.totalPrevu?.resultat !== null && budget.totalPrevu?.resultat !== undefined && (
                  <p className="fin-hint home-budget-totals">
                    {t('appHome.budgetTotals', {
                      prevu: formatAmount(i18n.language, budget.totalPrevu.resultat, budget.currency ?? currency),
                      reel: budget.totalReel?.resultat === null || budget.totalReel?.resultat === undefined ? '—' : formatAmount(i18n.language, budget.totalReel.resultat, budget.currency ?? currency),
                      reste: budget.restant?.resultat === null || budget.restant?.resultat === undefined ? '—' : formatAmount(i18n.language, budget.restant.resultat, budget.currency ?? currency),
                    })}
                  </p>
                )}
                {budget.moyenneJournaliere?.resultat !== null && budget.moyenneJournaliere?.resultat !== undefined && (
                  <p className="fin-hint">{t('appHome.dailyAverage', { amount: formatAmount(i18n.language, budget.moyenneJournaliere.resultat, budget.currency ?? currency) })}</p>
                )}
              </>
            )}
          </section>

          {/* Moteur consolidé ACC-11 and ACC-13: at most three priority goals, and the emergency fund. */}
          <section className="home-card" aria-labelledby="home-goals">
            <div className="home-card-head">
              <h2 id="home-goals">
                <Target size={16} aria-hidden="true" /> {t('appNav.goals')}
              </h2>
            </div>
            {objectifs.length === 0 ? (
              <p className="fin-hint">
                {oneAccount && <>{t('appHome.noGoalForAccount')} </>}
                <Link to="/app/objectifs">{t('appHome.createGoal')}</Link>
              </p>
            ) : (
              <ul className="home-budget-lines">
                {objectifs.map((goal) => (
                  <li key={goal.id}>
                    <Link to="/app/objectifs">{goal.label}</Link>
                    {/* ACC-11: a circular progress, the capital set aside over the target. */}
                    <ProgressRing value={goal.view.progres.resultat} label={goal.view.progres.resultat === null ? t('fincludia.notComputed') : t('appHome.goalRing', { value: `${Math.round(goal.view.progres.resultat * 100)} %` })} />
                    <span className="home-budget-rate">{goal.view.progres.resultat === null ? '—' : `${Math.round(goal.view.progres.resultat * 100)} %`}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Moteur consolidé ACC-12. The safety reserve, a card of its own (R14): months covered, target,
              what is missing, and the way to its screen. */}
          <section className="home-card" aria-labelledby="home-reserve">
            <div className="home-card-head">
              <h2 id="home-reserve">
                <ShieldCheck size={16} aria-hidden="true" /> {t('appHome.reserve.title')}
              </h2>
              <Link to="/app/reserve">{t('appHome.reserve.open')}</Link>
            </div>
            {!reserve.hasReserve ? (
              <p className="fin-hint">
                {t(oneAccount ? 'appHome.reserve.noneForAccount' : reserve.methode === 'epargne' ? 'appHome.reserve.noneRatio' : 'appHome.reserve.none')} <Link to="/app/reserve">{t('appHome.reserve.create')}</Link>
              </p>
            ) : (
              <>
                <p className="home-reserve">
                  <strong>{reserve.moisReserve.resultat === null ? t('fincludia.notComputed') : t('fincludia.months', { count: Math.round(reserve.moisReserve.resultat * 10) / 10 })}</strong>
                  {reserve.cibleMois ? ` / ${t('fincludia.months', { count: reserve.cibleMois })}` : ''}
                </p>
                {reserve.moisReserve.resultat !== null && reserve.cibleMois > 0 && (
                  <span className="home-meter" aria-hidden="true">
                    <span style={{ inlineSize: `${Math.min(100, Math.round((reserve.moisReserve.resultat / reserve.cibleMois) * 100))}%` }} />
                  </span>
                )}
                {reserve.manque?.resultat > 0 && <p className="fin-hint">{t('appHome.reserve.missing', { amount: formatAmount(i18n.language, reserve.manque.resultat, reserve.currency ?? currency) })}</p>}
                {reserve.moisReserve.resultat === null && <HowToCompute answer={reserve.moisReserve} />}
              </>
            )}
          </section>

          {/* Moteur consolidé ACC-14 and ACC-15: the next due dates, and the way to the calendar. */}
          <section className="home-card" aria-labelledby="home-due">
            <div className="home-card-head">
              <h2 id="home-due">
                <CalendarDays size={16} aria-hidden="true" /> {t('appHome.upcoming')}
              </h2>
              {/* ACC-15: the calendar opens on the period chosen here. */}
              <Link to={range ? `/app/calendrier?du=${range.from}&au=${range.to}` : '/app/calendrier'}>{t('appHome.calendar')}</Link>
            </div>
            {echeances.length === 0 ? (
              <p className="fin-hint">{t('calendar.nothingPlanned')}</p>
            ) : (
              <ul className="home-budget-lines">
                {echeances.map((event) => (
                  <li key={`${event.kind}-${event.sourceId}-${event.date}`}>
                    <span>{formatDate(i18n.language, event.date)}</span>
                    <span>{event.label ?? t(`calendar.kinds.${event.kind}`)}</span>
                    <span className="home-budget-rate">{formatAmount(i18n.language, event.value, currency)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Moteur consolidé ACC-17 and ACC-16. Financial health with « Voir pourquoi », and the learning block —
              the only part of the page the profile changes. */}
          <section className="home-card" aria-labelledby="home-health">
            <div className="home-card-head">
              <h2 id="home-health">
                <HeartPulse size={16} aria-hidden="true" /> {t('appNav.health')}
              </h2>
            </div>
            {view?.santeFinanciere?.answer ? (
              <>
                <p className="home-health-score">
                  {view.santeFinanciere.answer.resultat === null ? t('fincludia.notComputed') : outOf100(view.santeFinanciere.answer.resultat)}
                </p>
                {view.santeFinanciere.answer.resultat === null && <HowToCompute hint={{ key: 'health', to: '/app/sante' }} />}
                {/* ACC-17: the change since the last month kept with the same version of the score. */}
                {view.santeFinanciere.answer.resultat !== null && (
                  <p className="fin-hint">
                    {view.santeFinanciere.variation
                      ? t('appHome.healthVariation', {
                          value: `${view.santeFinanciere.variation.valeur > 0 ? '+' : ''}${Math.round(view.santeFinanciere.variation.valeur)}`,
                          month: monthName(i18n.language, view.santeFinanciere.variation.depuis),
                        })
                      : t('appHome.healthNoVariation')}
                  </p>
                )}
              </>
            ) : (
              <p className="fin-hint">{t('health.notForYouth')}</p>
            )}
            <Link to="/app/sante">{t('appHome.seeWhy')}</Link>
          </section>

          <section className="home-card" aria-labelledby="home-learning">
            <div className="home-card-head">
              <h2 id="home-learning">
                <GraduationCap size={16} aria-hidden="true" /> {t('appNav.learning')}
              </h2>
            </div>
            <p className="fin-hint">{t('appHome.learningIntro')}</p>
            <Link to="/app/formation">{t('appHome.continueLearning')}</Link>
          </section>
        </div>

        {/* ACC-09 (budget personnel) = moteur consolidé ACC-18: planned, real and the trend of the period. */}
        <dl className="money-extras">
          <dt>{t('myMoney.plannedVsReal')}</dt>
          <dd>
            {t(synthese.prevuReel.source === 'budget' ? 'myMoney.plannedVsRealBudget' : 'myMoney.plannedVsRealLine', {
              planned: synthese.prevuReel.prevu === null ? t('fincludia.notComputed') : formatAmount(i18n.language, synthese.prevuReel.prevu, currency),
              real: synthese.prevuReel.reel === null ? t('fincludia.notComputed') : formatAmount(i18n.language, synthese.prevuReel.reel, currency),
            })}
          </dd>
          <dt>{t('myMoney.trend')}</dt>
          <dd>
            {synthese.tendance.variation === null
              ? t('fincludia.notComputed')
              : t('myMoney.trendLine', { amount: formatAmount(i18n.language, synthese.tendance.variation, currency) })}
          </dd>
        </dl>
      </div>
      <Waves position="bottom" height={130} />
    </div>
  );
}

// Where « Voir tous les mouvements » goes: the movements page with the same
// filter as the ring (ACC-07: « le filtre reste synchronisé »).
function movementsLink(tab, slice) {
  if (!slice || tab === 'flow') return '';
  if (tab === 'accounts') return `?compte=${slice}`;
  return slice === 'none' ? '?sansCategorie=1' : `?categorie=${slice}`;
}

// ACC-11: a small ring for a progress between 0 and 1. No value: an empty ring.
function ProgressRing({ value, label }) {
  const radius = 14;
  const length = 2 * Math.PI * radius;
  const share = value === null || value === undefined ? 0 : Math.max(0, Math.min(1, value));
  return (
    <svg className="home-ring" width="36" height="36" viewBox="0 0 36 36" role="img" aria-label={label}>
      <circle cx="18" cy="18" r={radius} className="home-ring-track" />
      <circle cx="18" cy="18" r={radius} className="home-ring-value" strokeDasharray={`${share * length} ${length}`} transform="rotate(-90 18 18)" />
    </svg>
  );
}

// « novembre 2026 » from « 2026-11 ».
function monthName(language, month) {
  try {
    return new Intl.DateTimeFormat(language === 'tzm' ? 'fr' : language, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00.000Z`));
  } catch {
    return month;
  }
}
