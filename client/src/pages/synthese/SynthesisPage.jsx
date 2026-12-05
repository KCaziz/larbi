import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Download, FileText, ListChecks, PieChart, Printer } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { useAccountScope } from '../../lib/accountScope.js';
import { formatAmount, formatDate, formatRatio } from '../../lib/format.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import FlowDetail from '../../components/fincludia/FlowDetail.jsx';
import FigureCard, { HowToCompute } from '../../components/fincludia/FigureCard.jsx';
import IncomeExpenseChart from '../../components/fincludia/IncomeExpenseChart.jsx';
import LineChart from '../../components/fincludia/charts/LineChart.jsx';
import '../../components/fincludia/Fincludia.css';
import './Synthesis.css';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// « Synthèse » (P8-10, tab 14_Synthese_Rapports): the month in sections R-01 to
// R-11, each block linking to the screen it comes from; « Aujourd'hui »; the
// download icon top right (CSV, spreadsheet, or the page printed as PDF). The
// report is served by the engine: nothing is computed here.
//
// P8-25: the same screen serves SYN-02 « Rapport mensuel » at its own address,
// `/app/synthese/rapport/:mois` (one month, reopened as it was from a copied
// address), and the list of reports (REP-01) is at `/app/synthese/rapports`.
export const thisMonth = () => new Date().toISOString().slice(0, 7);

export default function SynthesisPage() {
  const { t, i18n } = useTranslation();
  const { mois } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const isReport = Boolean(mois);
  const month = /^\d{4}-\d{2}$/.test(mois ?? '') ? mois : thisMonth();
  useDocumentMeta(isReport ? t('synthesis.reportTitle', { month }) : t('synthesis.title'), t('synthesis.intro'));
  const setMonth = (value) => navigate(`/app/synthese/rapport/${value}`);
  // R-06: the share of flexible spending the person imagines cutting — their
  // own figure, simulation only.
  const [reduction, setReduction] = useState('10');
  // `?instantane=1`: the report AS IT WAS kept (P8-24), not recomputed.
  const asKept = new URLSearchParams(location.search).get('instantane') === '1';
  // R17-05: the account chosen on any screen — its own income, spending and
  // flux (an account kept apart from the total included) — or the total.
  const [scope, setScope] = useAccountScope();
  const accountsApi = useApi('/fin/comptes');
  const openAccounts = (accountsApi.data?.accounts ?? []).filter((account) => !account.archivedAt);
  const oneAccount = scope !== 'total' && openAccounts.some((account) => account.id === scope) ? scope : null;
  const accountParam = oneAccount ? `&accountId=${oneAccount}` : '';
  const report = useApi(asKept ? `/fin/rapport/instantane/${month}` : `/fin/rapport?mois=${month}&reduction=${Math.min(100, Math.max(0, Number(reduction) || 0))}${accountParam}`);
  // G-05: the step of the history charts — month (the default), week or day.
  const [step, setStep] = useState('mois');
  // R19-01: by month, the window ends on the month shown, so choosing another
  // month moves the curves with the figures.
  const historyParams = [step === 'mois' ? `fin=${month}` : `pas=${step}`, oneAccount ? `accountId=${oneAccount}` : ''].filter(Boolean).join('&');
  const history = useApi(`/fin/argent/synthese/historique?${historyParams}`);
  const [kept, setKept] = useState(null);
  if (report.data && report.data !== kept) setKept(report.data);
  const data = report.data ?? kept;

  if (!data && report.status === 'loading') return <LoadingState />;
  if (report.status === 'error' && !data) return <ErrorState message={t('state.loadError')} onRetry={report.reload} />;

  const r = data.rapport;
  const s = r.sections;
  const money = (value) => (value === null || value === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, value, r.currency));

  return (
    <>
      <PageHeader icon={isReport ? FileText : PieChart} title={isReport ? t('synthesis.reportTitle', { month }) : t('synthesis.title')} subtitle={t('synthesis.intro')} maxWidth={1100} back={isReport ? { to: '/app/synthese/rapports', label: t('synthesis.backToReports') } : undefined} />
      <div className="synthesis-page">
        {asKept && data?.instantane && (
          <p className="fin-hint" role="status">
            {t('synthesis.keptBanner', { date: formatDate(i18n.language, data.instantane.capturedAt), version: data.instantane.version })}
          </p>
        )}
        <div className="synthesis-toolbar">
          <label htmlFor="synthesis-month">
            {fieldLabel(t('synthesis.month'))}
            <input id="synthesis-month" type="month" value={month} max={thisMonth()} onChange={(event) => event.target.value && setMonth(event.target.value)} />
          </label>
          {!asKept && openAccounts.length > 0 && (
            <label htmlFor="synthesis-account">
              {fieldLabel(t('synthesis.account'))}
              <select id="synthesis-account" value={oneAccount ?? 'total'} onChange={(event) => setScope(event.target.value)}>
                <option value="total">{t('appHome.allAccounts')}</option>
                {openAccounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {/* SYN-02 and REP-01, each at its own address (P8-25). */}
          {!isReport && (
            <Link to={`/app/synthese/rapport/${month}`} className="synthesis-report-link">
              <FileText size={16} aria-hidden="true" /> {t('synthesis.openReport')}
            </Link>
          )}
          <Link to="/app/synthese/rapports" className="synthesis-report-link">
            {t('synthesis.allReports')}
          </Link>
          {/* Tab 03B: the download icon, top right of the Synthèse. */}
          <div className="synthesis-download" role="group" aria-label={t('synthesis.download')}>
            <Download size={18} aria-hidden="true" />
            <a href={`/api/fin/rapport/export?mois=${month}`}>CSV</a>
            <a href={`/api/fin/rapport/export?mois=${month}&format=xlsx`}>XLSX</a>
            <button type="button" onClick={() => window.print()}>
              <Printer size={14} aria-hidden="true" /> PDF
            </button>
          </div>
        </div>
        <p className="fin-hint">{t('synthesis.version', { version: r.version, date: new Date(r.genereLe).toLocaleString(i18n.language) })}</p>

        <Link to="/app/aujourdhui" className="synthesis-today">
          <ListChecks size={18} aria-hidden="true" /> {t('synthesis.today')}
        </Link>

        <section aria-labelledby="r01">
          <h2 id="r01">{t('synthesis.sections.R01')}</h2>
          <div className="fin-figure-grid synthesis-figures">
            <FigureCard label={t('movements.tabs.income')} answer={s.R01.revenus} />
            <FigureCard label={t('movements.tabs.expense')} answer={s.R01.depenses} />
            <FigureCard label={t('appHome.netFlow')} answer={s.R01.fluxNet}>
              <FlowDetail detail={s.R01.fluxDetail} currency={s.R01.revenus?.unite ?? 'DZD'} />
            </FigureCard>
            {s.R01.soldeDebut?.resultat !== null && s.R01.soldeDebut?.resultat !== undefined && (
              <>
                <FigureCard label={t('synthesis.startBalance')} answer={s.R01.soldeDebut} />
                <FigureCard label={t('synthesis.endBalance')} answer={s.R01.soldeFin} />
              </>
            )}
          </div>
          <p className="fin-hint">{t('synthesis.balanceNote')}</p>
          {/* R31: a salary of the end of the month funds the next one — said where the sums are. */}
          {s.R01.revenusAvance?.recusAvant?.map((row, index) => (
            <p key={`in-${index}`} className="fin-hint">
              {t('synthesis.advanceIn', { label: row.libelle ?? '', amount: formatAmount(i18n.language, row.montant, row.currency), date: formatDate(i18n.language, row.recuLe) })}
            </p>
          ))}
          {/* Audit de cohérence: what moved the balance without being income or spending. */}
          {s.R01.ecartExplique?.epargne ? <p className="fin-hint">{t(s.R01.ecartExplique.epargne < 0 ? 'synthesis.gapSavingsOut' : 'synthesis.gapSavingsIn', { amount: formatAmount(i18n.language, Math.abs(s.R01.ecartExplique.epargne), s.R01.revenus?.unite ?? 'DZD') })}</p> : null}
          {s.R01.ecartExplique?.virements ? <p className="fin-hint">{t(s.R01.ecartExplique.virements < 0 ? 'synthesis.gapTransfersOut' : 'synthesis.gapTransfersIn', { amount: formatAmount(i18n.language, Math.abs(s.R01.ecartExplique.virements), s.R01.revenus?.unite ?? 'DZD') })}</p> : null}
          {s.R01.recuPourMoisSuivant > 0 && <p className="fin-hint">{t('synthesis.advanceOut', { amount: formatAmount(i18n.language, s.R01.recuPourMoisSuivant, s.R01.revenus?.unite ?? 'DZD') })}</p>}
          <p className="fin-hint">
            {t('synthesis.vsPrevious', {
              expenses: s.R01.tendance.depenses.resultat === null ? t('fincludia.notComputed') : formatRatio(i18n.language, s.R01.tendance.depenses.resultat),
            })}
          </p>
          <div role="group" aria-label={t('synthesis.stepLabel')} className="synthesis-steps">
            {['mois', 'semaine', 'jour'].map((value) => (
              <button key={value} type="button" aria-pressed={step === value} className={step === value ? 'is-active' : ''} onClick={() => setStep(value)}>
                {t(`synthesis.steps.${value}`)}
              </button>
            ))}
          </div>
          {history.data?.points && <IncomeExpenseChart points={history.data.points} currency={history.data.currency} />}
          {/* G-03: the net flow of each month, as the engine computed it. */}
          {history.data?.points && (
            <LineChart
              series={[{ key: 'net', label: t('appHome.netFlow'), tone: 0, points: history.data.points.map((point) => ({ month: point.month, ...(point.month.length > 7 ? { label: formatDate(i18n.language, point.month) } : {}), value: point.fluxNet ?? null })) }]}
              currency={history.data.currency}
              caption={t('synthesis.netFlowChart')}
            />
          )}
          {/* R31: « le flux net passe de 100 850 à 0 sans aucune justification » — each figure, explained. */}
          {history.data?.points && <FluxExplanation points={history.data.points} currency={history.data.currency} />}
          {/* The savings rate of each month (F008, the one the home shows); a month without income has none, and is a gap. */}
          {history.data?.points && history.data.points.some((point) => typeof point.tauxEpargne === 'number') && (
            <LineChart
              series={[{ key: 'rate', label: t('synthesis.savingsRateChart'), tone: 1, points: history.data.points.map((point) => ({ month: point.month, ...(point.month.length > 7 ? { label: formatDate(i18n.language, point.month) } : {}), value: typeof point.tauxEpargne === 'number' ? point.tauxEpargne : null })) }]}
              format={(value) => formatRatio(i18n.language, value)}
              caption={t('synthesis.savingsRateChart')}
            />
          )}
          {/* R19-01: say why the savings-rate curve is missing, rather than leave a blank. */}
          {history.data?.points && !history.data.points.some((point) => typeof point.tauxEpargne === 'number') && <p className="fin-hint">{t('synthesis.savingsRateNone')}</p>}
        </section>

        {/* G-10: the month in one line — income, then what took it, then what is left. */}
        {r.cascade.length > 0 && (
          <section aria-labelledby="cascade-title" className="synthesis-cascade">
            <h2 id="cascade-title">{t('synthesis.cascade.title')}</h2>
            <ul>
              {r.cascade.map((step) => {
                const max = Math.max(...r.cascade.map((row) => Math.abs(row.montant)), 1);
                return (
                  <li key={step.cle}>
                    <span>{t(`synthesis.cascade.${step.cle}`)}</span>
                    <span className="synthesis-cascade-bar" aria-hidden="true">
                      <span className={step.montant < 0 ? 'out' : 'in'} style={{ inlineSize: `${(Math.abs(step.montant) / max) * 100}%` }} />
                    </span>
                    <strong>{`${step.montant > 0 && step.cle !== 'income' ? '+' : ''}${money(step.montant)}`}</strong>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <div className="synthesis-grid">
          <Block id="r02" title={t('synthesis.sections.R02')} to="/app/comptes">
            <ul>
              {s.R02.map((account) => (
                <li key={account.id}>
                  <span>{account.label}</span>
                  <span>
                    {money(account.debut)} → <strong>{money(account.fin)}</strong>
                  </span>
                </li>
              ))}
            </ul>
          </Block>

          <Block id="r03" title={t('synthesis.sections.R03')} to="/app/mouvements">
            <ul>
              {s.R03.topCategories.map((row) => (
                <li key={row.categoryId ?? 'none'}>
                  <span>{row.transfer ? t('appHome.transfers') : (row.label ?? t('myMoney.noCategory'))}</span>
                  <strong>{money(row.total)}</strong>
                </li>
              ))}
            </ul>
            <p>
              {t('budget.dailyAverage')} : {money(s.R03.moyenneJournaliere.resultat)}
            </p>
          </Block>

          <Block id="r04" title={t('synthesis.sections.R04')} to="/app/budgets">
            {s.R04 ? (
              <>
                <p>
                  {s.R04.label} : {money(s.R04.reel.resultat)} / {money(s.R04.prevu.resultat)}
                </p>
                <p>
                  {t('budget.gap')} : {money(s.R04.reste.resultat)}
                </p>
                {s.R04.depassement > 0 && <p className="synthesis-alert">{t('budget.overspent', { amount: money(s.R04.depassement) })}</p>}
              </>
            ) : (
              <p className="fin-hint">{t('appHome.noBudget')}</p>
            )}
          </Block>

          {s.R05?.poches && (
            <Block id="r05" title={t('synthesis.sections.R05')} to="/app/budgets">
              <ul>
                {s.R05.poches.map((pocket) => (
                  <li key={pocket.cle}>
                    <span>{t(`budget.methods.pockets.${pocket.cle}`, { target: Math.round(pocket.cible * 100) })}</span>
                    <strong>{pocket.part?.resultat === null || !pocket.part ? t('fincludia.notComputed') : formatRatio(i18n.language, pocket.part.resultat)}</strong>
                  </li>
                ))}
              </ul>
            </Block>
          )}

          <Block id="r06" title={t('synthesis.sections.R06')} to="/app/objectifs">
            <p className="fin-hint">{t('synthesis.scenario.intro')}</p>
            <label htmlFor="synthesis-reduction" className="synthesis-reduction">
              {fieldLabel(t('synthesis.scenario.reduction'))}
              <input id="synthesis-reduction" type="number" inputMode="numeric" min="0" max="100" value={reduction} onChange={(event) => setReduction(event.target.value)} />
            </label>
            <ul>
              <li>
                <span>{t('synthesis.scenario.flexible')}</span>
                <strong>{money(s.R06.depensesFlexibles.resultat)}</strong>
              </li>
              <li>
                <span>{t('synthesis.scenario.cut')}</span>
                <strong>{money(s.R06.reductionSimulee.resultat)}</strong>
              </li>
              <li>
                <span>{t('synthesis.scenario.saved')}</span>
                <strong>{money(s.R06.epargneScenario.resultat)}</strong>
              </li>
              <li>
                <span>{t('synthesis.scenario.rate')}</span>
                <strong>{s.R06.tauxEpargneScenario.resultat === null ? t('fincludia.notComputed') : formatRatio(i18n.language, s.R06.tauxEpargneScenario.resultat)}</strong>
              </li>
            </ul>
            <p className="fin-hint">{t('synthesis.scenario.disclaimer')}</p>
          </Block>

          <Block id="r07" title={t('synthesis.sections.R07')} to="/app/objectifs">
            {s.R07.length === 0 ? (
              <p className="fin-hint">{t('appHome.createGoal')}</p>
            ) : (
              <ul>
                {s.R07.map((goal) => (
                  <li key={goal.id}>
                    <span>{goal.label}</span>
                    <strong>{goal.vue.progres.resultat === null ? '—' : formatRatio(i18n.language, goal.vue.progres.resultat)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </Block>

          <Block id="r08" title={t('synthesis.sections.R08')} to="/app/objectifs/fonds-urgence">
            <p>{s.R08.moisReserve.resultat === null ? t('fincludia.notComputed') : t('fincludia.months', { count: Math.round(s.R08.moisReserve.resultat * 10) / 10 })}</p>
            {s.R08.moisReserve.resultat === null && <HowToCompute answer={s.R08.moisReserve} />}
            <p>
              {t('reserve.gap')} : {money(s.R08.manque.resultat)}
            </p>
          </Block>

          {s.R09 && (
            <Block id="r09" title={t('synthesis.sections.R09')} to="/app/dettes">
              <p>
                {t('debts.outstanding')} : {money(s.R09.encours)}
              </p>
              {s.R09.tauxEffort && (
                <p>
                  {t('debts.effortRate')} : {s.R09.tauxEffort.resultat === null ? t('fincludia.notComputed') : formatRatio(i18n.language, s.R09.tauxEffort.resultat)}
                </p>
              )}
            </Block>
          )}

          <Block id="r10" title={t('synthesis.sections.R10')} to="/app/patrimoine">
            <p>
              <strong>{money(s.R10.patrimoineNet.resultat)}</strong>
            </p>
          </Block>

          <Block id="r11" title={t('synthesis.sections.R11')} to="/app/mouvements">
            <p>
              {t('movements.clearingRate')} : {s.R11.tauxPointage.resultat === null ? t('fincludia.notComputed') : formatRatio(i18n.language, s.R11.tauxPointage.resultat)}
            </p>
            {s.R11.tauxPointage.resultat === null && <HowToCompute hint={{ key: 'movements', to: '/app/mouvements/nouveau' }} />}
            {s.R11.nonPointees > 0 && <p className="synthesis-alert">{t('synthesis.toClear', { count: s.R11.nonPointees })}</p>}
            {s.R11.nonCategorisees > 0 && (
              <p>
                <Link to="/app/mouvements?sansCategorie=1">{t('myMoney.uncategorisedCount', { count: s.R11.nonCategorisees })}</Link>
              </p>
            )}
          </Block>

          <Block id="r12" title={t('synthesis.sections.R12')} to="/app/formation">
            <p className="fin-hint">{t('appHome.learningIntro')}</p>
          </Block>
        </div>
      </div>
    </>
  );
}

// One section of the report, linking to the screen it comes from (« chaque
// bloc cliquable »).
function Block({ id, title, to, children }) {
  const { t } = useTranslation();
  return (
    <section className="synthesis-block" aria-labelledby={id}>
      <div className="synthesis-block-head">
        <h2 id={id}>{title}</h2>
        <Link to={to}>{t('calendar.open')}</Link>
      </div>
      {children}
    </section>
  );
}

// R31: what each point of the net-flow curve is made of, in words — the last
// months that have figures, the most recent first.
function FluxExplanation({ points, currency }) {
  const { t, i18n } = useTranslation();
  const money = (value) => formatAmount(i18n.language, value ?? 0, currency);
  const name = (month) => (month.length > 7 ? formatDate(i18n.language, month) : new Date(`${month}-01T00:00:00Z`).toLocaleDateString(i18n.language, { month: 'long', year: 'numeric', timeZone: 'UTC' }));
  const shown = points.filter((point) => point.revenus !== null || point.depenses !== null).slice(-3).reverse();
  if (shown.length === 0) return null;
  return (
    <div className="synthesis-flux-explain">
      <h3>{t('synthesis.fluxExplainTitle')}</h3>
      <ul>
        {shown.map((point) => (
          <li key={point.month}>
            <strong>{name(point.month)}</strong> :{' '}
            {point.detail && point.detail.mouvements === 0 && !point.detail.revenuInitial && !point.detail.recusAvant?.length
              ? t('synthesis.fluxNothingYet')
              : point.detail?.horsActivite
                ? t(point.detail.horsActivite > 0 ? 'synthesis.fluxExplainMovesIn' : 'synthesis.fluxExplainMovesOut', { income: money(point.revenus), expenses: money(point.depenses), moves: money(Math.abs(point.detail.horsActivite)), flux: money(point.fluxNet) })
                : t('synthesis.fluxExplain', { income: money(point.revenus), expenses: money(point.depenses), flux: money(point.fluxNet) })}
            {point.detail?.revenuInitial > 0 && <> {t('synthesis.fluxPartInitial', { amount: money(point.detail.revenuInitial) })}</>}
            {point.detail?.recusAvant?.map((row, index) => (
              <span key={index}> {t('synthesis.fluxPartAdvance', { label: row.libelle ?? '', amount: money(row.montant), date: formatDate(i18n.language, row.recuLe) })}</span>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
