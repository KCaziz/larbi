import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Archive, ArchiveRestore, Lightbulb, Pencil, PiggyBank, Plus, Scale, Trash2 } from 'lucide-react';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate, formatRatio } from '../../lib/format.js';
import CategoryPicker from '../../components/fincludia/CategoryPicker.jsx';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import FigureCard from '../../components/fincludia/FigureCard.jsx';
import CategoryChip from '../../components/fincludia/CategoryChip.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import BudgetMeter from '../../components/fincludia/BudgetMeter.jsx';
import BudgetDistribution from '../../components/fincludia/BudgetDistribution.jsx';
import GroupedBars from '../../components/fincludia/charts/GroupedBars.jsx';
import LineChart from '../../components/fincludia/charts/LineChart.jsx';
import { toMinorUnits } from '../../lib/money.js';
import '../../components/fincludia/Fincludia.css';
import './Budget.css';
import { askConfirm } from '../../components/ui/ConfirmDialog.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// One budget, computed (P6-05, screen C06): planned vs real per envelope, the
// alerts at the declared thresholds, and what is still "non affecté". Nothing
// here is recomputed in the browser — every figure is the server's own
// engine answer (formula, version, inputs).
//
// P8-25: correcting the budget (BUD-02) and reading it through a method
// (BUD-04) have their own addresses, `/app/budgets/:id/modifier` and
// `/app/budgets/:id/methode`; this page leads to them.
export default function BudgetDetailPage() {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [message, setMessage] = useState(location.state?.message ? { kind: 'ok', text: t(location.state.message) } : null);
  const [addingEnvelope, setAddingEnvelope] = useState(false);
  const [showProposal, setShowProposal] = useState(false);

  const view = useApi(`/fin/budgets/${id}`);
  const categories = useApi('/fin/categories');
  const references = useApi('/fin/budgets/references');

  useDocumentMeta(view.data?.budget?.label ?? t('budget.title'), t('budget.intro'));

  const formulas = useMemo(() => new Map((references.data?.formulas ?? []).map((formula) => [formula.id, formula])), [references.data]);
  const flatCategories = useMemo(
    () =>
      (categories.data?.groups ?? [])
        // Le serveur refuse une enveloppe sur une catégorie de revenu (on ne
        // budgétise pas son salaire) : ce groupe n'a rien à faire dans ce
        // sélecteur, sous peine d'un 422 que l'utilisateur ne peut pas deviner.
        .filter((group) => group.code !== 'income')
        .flatMap((group) => group.categories.map((category) => ({ ...category, family: group.label }))),
    [categories.data],
  );
  const usedCategoryIds = useMemo(() => new Set((view.data?.vue?.enveloppes ?? []).map((line) => line.categoryId).filter(Boolean)), [view.data]);
  // R13-01: the accounts a budget or an envelope can be spent from, and their names.
  const accountsApi = useApi('/fin/comptes');
  const allAccounts = accountsApi.data?.accounts ?? [];
  const spendableAccounts = allAccounts.filter((account) => !account.archivedAt && !account.liability && account.currency === view.data?.budget?.currency);
  const accountLabel = (accountId) => allAccounts.find((account) => account.id === accountId)?.label ?? '—';

  async function run(action, okKey) {
    setMessage(null);
    try {
      await action();
      setMessage({ kind: 'ok', text: t(okKey) });
      view.reload();
      return { ok: true };
    } catch (err) {
      setMessage({ kind: 'error', text: t(errorKey(err, { 422: 'budget.errors.refused' })) });
      return { ok: false };
    }
  }

  if (view.status === 'loading' && !view.data) return <LoadingState />;
  if (view.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={view.reload} />;

  const { budget, vue } = view.data;
  const currency = vue.currency;

  return (
    <>
      <PageHeader back={{ to: '/app/budgets', label: t('budget.backToList') }} icon={PiggyBank} title={budget.label} subtitle={t('budget.detailSubtitle')} maxWidth={1040} />
      {/* P10-02: the budget's own colour, as a band under its title. */}
      <div className="budget-page" style={budget.color ? { borderBlockStart: `5px solid ${budget.color}`, paddingBlockStart: 12 } : undefined}>
        <div className="budget-section-actions budget-screen-links">
          <Link className="budget-plain" to={`/app/budgets/${id}/modifier`}>
            <Pencil size={15} aria-hidden="true" /> {t('budget.edit')}
          </Link>
          <Link className="budget-plain" to={`/app/budgets/${id}/methode`}>
            <Scale size={15} aria-hidden="true" /> {t('budget.methods.title')}
          </Link>
          {/* Recette R18 (2026-11-18): archive and delete at the top of the
              budget too, beside « Modifier ». */}
          <button
            type="button"
            className="budget-plain"
            onClick={() => run(() => api.put(`/fin/budgets/${id}/archive`, { archived: !budget.archivedAt }), budget.archivedAt ? 'budget.restored' : 'budget.archived')}
          >
            {budget.archivedAt ? <ArchiveRestore size={15} aria-hidden="true" /> : <Archive size={15} aria-hidden="true" />} {budget.archivedAt ? t('budget.restore') : t('budget.archive')}
          </button>
          <button
            type="button"
            className="budget-plain budget-plain-danger"
            onClick={async () => {
              if (!(await askConfirm(t('budget.deleteConfirm', { label: budget.label })))) return;
              try {
                await api.delete(`/fin/budgets/${id}`);
                navigate('/app/budgets', { state: { message: 'budget.deleted' } });
              } catch (err) {
                setMessage({ kind: 'error', text: t(errorKey(err, { 422: 'budget.errors.refused' })) });
              }
            }}
          >
            <Trash2 size={15} aria-hidden="true" /> {t('budget.delete')}
          </button>
        </div>

        {message && (
          <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
            {message.text}
          </p>
        )}

        <p className="budget-period-line">
          {formatDate(i18n.language, vue.periode.debut)} – {formatDate(i18n.language, vue.periode.fin)} ·{' '}
          {t('budget.daysRemaining', { count: vue.periode.joursRestants })} ·{' '}
          {budget.accountId ? t('budget.accountLine', { account: accountLabel(budget.accountId) }) : t('budget.accountLineAll')}
        </p>

        {vue.avertissements.length > 0 && (
          <div className="fin-warnings">
            {vue.avertissements.map((warning, index) => (
              <p key={index}>{warning}</p>
            ))}
          </div>
        )}

        <div className="fin-figure-grid">
          {/* R17-01: received + still expected, said under the figure. */}
          <FigureCard label={t('budget.resources')} answer={vue.ressources} formula={formulas.get('F002')}>
            {(vue.revenusRecus?.resultat != null || vue.revenusAttendus?.resultat != null) && (
              <p className="fin-hint">
                {t('budget.resourcesDetail', {
                  received: formatAmount(i18n.language, vue.revenusRecus?.resultat ?? 0, currency),
                  expected: formatAmount(i18n.language, vue.revenusAttendus?.resultat ?? 0, currency),
                })}
              </p>
            )}
            {/* R31: the income for this period received before it began (a salary of the 27th). */}
            {vue.revenusRecusAvant?.liste?.map((row, index) => (
              <p key={index} className="fin-hint">
                {t('budget.receivedBefore', { label: row.libelle ?? t('budget.anIncome'), amount: formatAmount(i18n.language, row.montant, currency), date: formatDate(i18n.language, row.recuLe) })}
              </p>
            ))}
            {/* R28: a salary paid at the end of the month funds the next one. */}
            {vue.revenusMoisSuivant?.length > 0 && (
              <p className="fin-hint">{t('budget.nextMonthIncome', { labels: vue.revenusMoisSuivant.map((row) => row.libelle).join(', ') })}</p>
            )}
          </FigureCard>
          {budget.countBalance !== false && vue.soldeDebut?.resultat !== null && vue.soldeDebut?.resultat !== undefined && (
            <>
              {/* R33: the balance left from the period before, distinct from the income of the month. */}
              <FigureCard label={t('budget.carryLeft')} answer={vue.soldeDebut}>
                {vue.soldeDebutChoix && <p className="fin-hint">{t(`appHome.carry.choice.${vue.soldeDebutChoix}`)}</p>}
                {vue.revenusRecusAvant?.total > 0 && <p className="fin-hint">{t('budget.startBalanceWithoutAdvance', { amount: formatAmount(i18n.language, vue.revenusRecusAvant.total, currency) })}</p>}
              </FigureCard>
              <FigureCard label={t('budget.totalResources')} answer={vue.ressourcesTotales} />
            </>
          )}
          <FigureCard label={t('budget.totalPlanned')} answer={vue.totalPrevu} formula={formulas.get('F003')} />
          <FigureCard label={t('budget.totalReal')} answer={vue.totalReel} formula={formulas.get('F003')} />
          {/* R17-01: « les ressources moins les dépenses », with its numbers. */}
          <FigureCard label={t('budget.netFlow')} answer={vue.fluxNet} formula={formulas.get('F004')}>
            {vue.fluxNet?.resultat != null && vue.ressourcesTotales?.resultat != null && (
              <p className="fin-hint">
                {t('budget.netFlowDetail', {
                  resources: formatAmount(i18n.language, vue.ressourcesTotales.resultat, currency),
                  spent: formatAmount(i18n.language, vue.totalReel?.resultat ?? 0, currency),
                })}
              </p>
            )}
          </FigureCard>
          {/* R28: what the other budgets of the same account already allocate. */}
          {vue.autresBudgets?.total > 0 && (
            <FigureCard label={t('budget.otherBudgets')} answer={{ resultat: vue.autresBudgets.total, unite: currency }}>
              <p className="fin-hint">
                {vue.autresBudgets.liste.map((row) => `${row.libelle} : ${formatAmount(i18n.language, row.montant, currency)}`).join(' · ')}
              </p>
            </FigureCard>
          )}
          <FigureCard label={t('budget.remainingToAllocate')} answer={vue.resteAAffecter} formula={formulas.get('F009')}>
            {/* R31: the subtraction itself, so the figure can be checked. */}
            {vue.resteAAffecter?.resultat != null && vue.ressourcesTotales?.resultat != null && (
              <p className="fin-hint">
                {t('budget.remainingDetail', {
                  resources: formatAmount(i18n.language, vue.ressourcesTotales.resultat, currency),
                  planned: formatAmount(i18n.language, vue.totalPrevu?.resultat ?? 0, currency),
                  others: formatAmount(i18n.language, vue.autresBudgets?.total ?? 0, currency),
                  goals: formatAmount(i18n.language, vue.resteAAffecter.entrees_snapshot?.contributions_objectifs ?? 0, currency),
                  provisions: formatAmount(i18n.language, vue.resteAAffecter.entrees_snapshot?.provisions ?? 0, currency),
                })}
              </p>
            )}
          </FigureCard>
          <FigureCard label={t('budget.dailyBudget')} answer={vue.budgetJournalier} formula={formulas.get('F012')} />
          {/* PB-F011 / PB-F012 / PB-F022 (tab 10B): the pace of the period. */}
          <FigureCard label={t('budget.dailyAverage')} answer={vue.moyenneJournaliere} />
          <FigureCard label={t('budget.projection')} answer={vue.projectionFinPeriode} />
          <FigureCard label={t('budget.plannedVsRealGap')} answer={vue.ecartPrevuReel} />
        </div>

        {/* « Report du reste » (PB-F008): the positive remainder of last
            period's envelopes is added to the same envelopes here. */}
        <label className="money-check budget-carry">
          <input
            type="checkbox"
            checked={Boolean(budget.carryOver)}
            onChange={(event) => run(() => api.patch(`/fin/budgets/${id}`, { carryOver: event.target.checked }), 'budget.saved')}
          />
          {fieldLabel(t('budget.carryOver'))}
          {vue.report && vue.report.total > 0 && <span className="budget-row-tag">{t('budget.carried', { amount: formatAmount(i18n.language, vue.report.total, currency) })}</span>}
        </label>
        {/* The client's answer C1: an overspend is carried only if the person
            asks for it, and it is then taken from this budget. */}
        <label className="money-check budget-carry">
          <input
            type="checkbox"
            checked={Boolean(budget.carryOverspend)}
            onChange={(event) => run(() => api.patch(`/fin/budgets/${id}`, { carryOverspend: event.target.checked }), 'budget.saved')}
          />
          {fieldLabel(t('budget.carryOverspend'))}
          {vue.report && vue.report.total < 0 && (
            <span className="budget-row-tag">{t('budget.carriedOverspend', { amount: formatAmount(i18n.language, -vue.report.total, currency) })}</span>
          )}
        </label>

        {vue.depassementRessources && <Notice variant="action-needed">{t('budget.overResources')}</Notice>}
        {/* PB-F013: the daily budget never goes below zero; an overspend is
            said apart, with its amount. */}
        {vue.depassement > 0 && (
          <Notice variant="action-needed">{t('budget.overspent', { amount: formatAmount(i18n.language, vue.depassement, currency) })}</Notice>
        )}

        {vue.horsEnveloppe?.resultat !== null && vue.horsEnveloppe?.resultat !== undefined && (
          <p className="budget-outside">
            {t('budget.outsideEnvelopes', { amount: formatAmount(i18n.language, vue.horsEnveloppe.resultat, currency) })}
          </p>
        )}
        {/* R14: spending in these categories from an account the budget does not follow. */}
        {vue.autreCompte && (
          <Notice variant="info">
            {t('budget.otherAccount', { count: vue.autreCompte.nombre, amount: formatAmount(i18n.language, vue.autreCompte.montant, currency) })}{' '}
            <Link to={`/app/mouvements?type=depense&du=${String(budget.periodStart).slice(0, 10)}&au=${String(budget.periodEnd).slice(0, 10)}`}>{t('budget.otherAccountLink')}</Link>
          </Notice>
        )}

        <section>
          <div className="budget-section-head">
            <h2>{t('budget.envelopes')}</h2>
            <div className="budget-section-actions">
              <button type="button" className="budget-plain" onClick={() => setShowProposal((v) => !v)}>
                <Lightbulb size={15} aria-hidden="true" /> {t('budget.proposalToggle')}
              </button>
              <Button variant="secondary" onClick={() => setAddingEnvelope((v) => !v)}>
                <Plus size={15} aria-hidden="true" /> {t('budget.addEnvelope')}
              </Button>
            </div>
          </div>

          {vue.enveloppes.length > 0 && <BudgetDistribution envelopes={vue.enveloppes} />}
          {/* G-04: planned and real side by side, per envelope. */}
          {vue.enveloppes.length > 0 && (
            <GroupedBars
              rows={vue.enveloppes.map((line) => ({ key: line.id, label: envelopeCategory(line, flatCategories)?.label ?? line.label ?? t('budget.noCategory'), a: line.prevu, b: line.reel }))}
              names={{ a: t('budget.planned'), b: t('budget.real') }}
              currency={currency}
              caption={t('budget.plannedVsRealChart')}
            />
          )}

          {/* G-04: the spending so far against the pace that would use the budget evenly. */}
          {vue.courbe?.length > 1 && (
            <LineChart
              currency={currency}
              caption={t('budget.paceChart')}
              xLabel={t('budget.paceDay')}
              series={[
                { key: 'real', label: t('budget.paceReal'), tone: 0, points: vue.courbe.map((point) => ({ month: point.jour, label: formatDate(i18n.language, point.jour), value: point.reel })) },
                { key: 'pace', label: t('budget.pacePlanned'), tone: 2, points: vue.courbe.map((point) => ({ month: point.jour, label: formatDate(i18n.language, point.jour), value: point.rythme })) },
              ]}
            />
          )}

          {showProposal && <Proposal budgetId={id} currency={currency} usedCategoryIds={usedCategoryIds} categories={flatCategories} run={run} />}

          {addingEnvelope && (
            <EnvelopeForm
              budgetId={id}
              currency={currency}
              usedGroups={new Set(vue.enveloppes.map((line) => line.categoryGroup).filter(Boolean))}
              categories={flatCategories}
              pickerGroups={(categories.data?.groups ?? []).filter((group) => group.code !== 'income')}
              usedCategoryIds={usedCategoryIds}
              accounts={spendableAccounts}
              onDone={() => {
                setAddingEnvelope(false);
                view.reload();
              }}
              onCancel={() => setAddingEnvelope(false)}
            />
          )}

          {vue.enveloppes.length === 0 ? (
            <Notice variant="info">{t('budget.noEnvelope')}</Notice>
          ) : (
            <ul className="budget-envelope-list">
              {vue.enveloppes.map((line) => (
                <EnvelopeRow key={line.id} budgetId={id} budget={budget} line={line} category={envelopeCategory(line, flatCategories)} currency={currency} run={run} accountLabel={accountLabel} />
              ))}
            </ul>
          )}
        </section>

      </div>
    </>
  );
}

// The optional methods (P8-09, tab 12): compare, never judge (ARC-08). The
// category → pocket mapping is shown and can be changed here (tab 12B).
export function MethodPanel({ budgetId, budget, references, run, initialMethod = '' }) {
  const { t, i18n } = useTranslation();
  const [method, setMethod] = useState(initialMethod);
  const analysis = useApi(method ? `/fin/budgets/${budgetId}/methode?methode=${method}` : null);
  const methods = (references?.methods ?? []).filter((row) => row.id !== 'M-05');

  const setPocket = (group, pocket) => {
    const mapping = { ...(budget.methodMapping ?? {}) };
    if (pocket) mapping[group] = pocket;
    else delete mapping[group];
    run(() => api.patch(`/fin/budgets/${budgetId}`, { methodMapping: mapping }), 'budget.saved').then(() => analysis.reload?.());
  };

  return (
    <section className="budget-methods">
      <h2>{t('budget.methods.title')}</h2>
      <p className="fin-hint">{t('budget.methods.intro')}</p>
      {/* 2026-12-07 (client: « il y a que celle de 50/30/20 »): every method in view, with what it does. */}
      <fieldset className="budget-method-cards">
        <legend>{fieldLabel(t('budget.methods.choose'))}</legend>
        {methods.map((row) => (
          <button key={row.id} type="button" className={`budget-method-card${method === row.id ? ' is-active' : ''}`} aria-pressed={method === row.id} onClick={() => setMethod(method === row.id ? '' : row.id)}>
            <strong>{row.label}</strong>
            <span>{t(`budget.methods.summaries.${row.id}`)}</span>
          </button>
        ))}
      </fieldset>

      {/* 2026-12-05: « je ne trouve pas comment le répartir » — the distribution itself, proposed then applied. */}
      {(method === 'M-01' || method === 'M-02') && <AllocationPanel budgetId={budgetId} method={method} currency={budget.currency} run={run} onApplied={() => analysis.reload?.()} />}
      {method && analysis.data && (
        <>
          {analysis.data.poches && (
            <div className="fin-figure-grid">
              {analysis.data.poches.map((pocket) => (
                <FigureCard key={pocket.cle} label={t(`budget.methods.pockets.${pocket.cle}`, { target: Math.round(pocket.cible * 100) })} answer={pocket.part ?? pocket.ecart} />
              ))}
            </div>
          )}
          {/* G-09: the share really spent against the method's target. Side by side, never a verdict. */}
          {analysis.data.poches && (
            <GroupedBars
              rows={analysis.data.poches.map((pocket) => ({ key: pocket.cle, label: t(`budget.methods.pocketNames.${pocket.cle}`), a: pocket.part?.resultat ?? pocket.partBrute ?? null, b: pocket.cible }))}
              names={{ a: t('charts.actual'), b: t('charts.target') }}
              format={(value) => formatRatio(i18n.language, value, { digits: 0 })}
              caption={t('budget.methods.chartCaption')}
            />
          )}
          {analysis.data.resteAAllouer && <FigureCard label={t('budget.remainingToAllocate')} answer={analysis.data.resteAAllouer} />}
          {analysis.data.budgetsRespectes && <FigureCard label={t('budget.methods.respected')} answer={analysis.data.budgetsRespectes} />}

          {(method === 'M-01' || method === 'M-02') && (
            <details className="budget-mapping">
              <summary>{t('budget.methods.mapping')}</summary>
              <ul>
                {analysis.data.rattachement.map((row) => (
                  <li key={row.groupe}>
                    <span>
                      {row.groupe} <span className="fin-hint">({row.texteClient})</span>
                    </span>
                    <label className="sr-only" htmlFor={`pocket-${row.groupe}`}>
                      {row.groupe}
                    </label>
                    <select id={`pocket-${row.groupe}`} value={row.choisi ?? ''} onChange={(event) => setPocket(row.groupe, event.target.value)}>
                      <option value="">{t('budget.methods.defaultPocket', { pocket: t(`budget.methods.pocketNames.${row.parDefaut}`) })}</option>
                      {(references?.pockets ?? []).map((pocket) => (
                        <option key={pocket} value={pocket}>
                          {t(`budget.methods.pocketNames.${pocket}`)}
                        </option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}

// What an envelope covers, as a chip (P8-27): its category, or for a whole
// group of the client's, the group with the colour its categories share.
function envelopeCategory(line, categories) {
  if (line.categoryId) return categories.find((category) => category.id === line.categoryId) ?? null;
  const member = categories.find((category) => category.group === line.categoryGroup);
  return line.categoryGroup ? { label: line.categoryGroup, icon: member?.icon ?? null, color: member?.groupColor ?? member?.color ?? null } : null;
}

function EnvelopeRow({ budgetId, budget, line, category, currency, run, accountLabel }) {
  const { t, i18n } = useTranslation();
  const alertClass = { none: '', warning: 'budget-alert-warning', reached: 'budget-alert-reached', exceeded: 'budget-alert-exceeded' }[line.alerte.niveau];

  return (
    <li className={`budget-envelope-row ${alertClass}`}>
      <div className="budget-envelope-head">
        <strong>{category ? <CategoryChip category={category} /> : (line.label ?? t('budget.noCategory'))}</strong>
        <span className="budget-row-tag">{t(`budget.envelopeKinds.${line.kind}`)}</span>
        {line.accountId && <span className="budget-row-tag">{t('budget.accountLine', { account: accountLabel(line.accountId) })}</span>}
        {line.alerte.niveau !== 'none' && <span className="budget-row-tag budget-alert-tag">{t(`budget.alertLevels.${line.alerte.niveau}`)}</span>}
        <button
          type="button"
          className="budget-icon"
          title={t('budget.delete')}
          onClick={async () => {
            if (await askConfirm(t('budget.deleteEnvelopeConfirm'))) {
              run(() => api.delete(`/fin/budgets/${budgetId}/enveloppes/${line.id}`), 'budget.envelopeDeleted');
            }
          }}
        >
          <Trash2 size={14} aria-hidden="true" />
          <span className="sr-only">{t('budget.delete')}</span>
        </button>
      </div>
      <p className="budget-envelope-amounts">
        {t('budget.plannedVsRealLine', {
          planned: formatAmount(i18n.language, line.prevu, currency),
          real: formatAmount(i18n.language, line.reel, currency),
        })}
        {line.cap !== null && <span className="budget-row-tag">{t('budget.cap', { amount: formatAmount(i18n.language, line.cap, currency) })}</span>}
        {line.report > 0 && <span className="budget-row-tag">{t('budget.carried', { amount: formatAmount(i18n.language, line.report, currency) })}</span>}
      </p>
      <BudgetMeter prevu={line.prevu} reel={line.reel} currency={currency} alertLevel={line.alerte.niveau} />
      {/* R13-04: what this envelope weighs in the budget and in the spending, and how much is already committed. */}
      <ul className="budget-envelope-shares">
        {line.tauxConsommation?.resultat !== null && line.tauxConsommation?.resultat !== undefined && (
          <li>{t('budget.shareConsumed', { percent: formatRatio(i18n.language, line.tauxConsommation.resultat) })}</li>
        )}
        {line.partDuBudget !== null && line.partDuBudget !== undefined && <li>{t('budget.shareOfBudget', { percent: formatRatio(i18n.language, line.partDuBudget) })}</li>}
        {line.partDesDepenses !== null && line.partDesDepenses !== undefined && <li>{t('budget.shareOfSpending', { percent: formatRatio(i18n.language, line.partDesDepenses) })}</li>}
        {line.aVenir > 0 && (
          <li>
            {t('budget.committed', { amount: formatAmount(i18n.language, line.engage, currency), toCome: formatAmount(i18n.language, line.aVenir, currency), percent: formatRatio(i18n.language, line.tauxEngage ?? 0) })}
          </li>
        )}
      </ul>
      <FigureCard label={t('budget.gap')} answer={line.ecart} />
      {/* Recette R9-04: from the envelope down to the expenses it counts. */}
      {/* Recette R12-04: an envelope on a main category covers its whole group. */}
      {(line.categoryId || line.categoryGroup) && budget && (
        <Link className="budget-plain" to={`/app/mouvements?type=depense&${line.categoryId && !(category?.main && category.group) ? `categorie=${line.categoryId}` : `groupe=${encodeURIComponent(line.categoryGroup ?? category.group)}`}&du=${String(budget.periodStart).slice(0, 10)}&au=${String(budget.periodEnd).slice(0, 10)}`}>
          {t('budget.seeExpenses')}
        </Link>
      )}
      {line.note && <p className="budget-envelope-note">{line.note}</p>}
    </li>
  );
}

function EnvelopeForm({ budgetId, currency, usedGroups, categories, pickerGroups, usedCategoryIds, accounts, onDone, onCancel }) {
  const { t } = useTranslation();
  // R17-04: the category is chosen with the SAME picker as an expense or an
  // income (search, then category → sub-category), not a long list. A main
  // category (P10-01) still means its whole group (« Logement »), a
  // sub-category just itself (P8-09).
  const [form, setForm] = useState({ categoryId: '', kind: 'variable', value: '', cap: '', note: '', accountId: '' });
  const picked = categories.find((category) => category.id === form.categoryId) ?? null;
  const target = !picked ? '' : picked.main && picked.group ? `group:${picked.group}` : `category:${picked.id}`;
  const alreadyCovered = picked ? (picked.main && picked.group ? usedGroups.has(picked.group) : usedCategoryIds.has(picked.id)) : false;
  const [error, setError] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    const value = toMinorUnits(form.value, currency);
    if (!target) {
      setError(t('budget.chooseCategory'));
      return;
    }
    if (alreadyCovered) {
      setError(t('budget.alreadyCovered'));
      return;
    }
    const [targetKind, targetValue] = [target.slice(0, target.indexOf(':')), target.slice(target.indexOf(':') + 1)];
    if (value === null || !targetValue) return;
    const cap = form.cap ? toMinorUnits(form.cap, currency) : null;
    try {
      await api.post(`/fin/budgets/${budgetId}/enveloppes`, {
        ...(targetKind === 'group' ? { categoryGroup: targetValue } : { categoryId: targetValue }),
        kind: form.kind,
        value,
        cap,
        note: form.note.trim() || null,
        accountId: form.accountId || null,
      });
      onDone();
    } catch (err) {
      setError(t(errorKey(err, { 422: 'budget.errors.refused' })));
    }
  };

  return (
    <form className="budget-envelope-form" onSubmit={submit}>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="budget-create-grid">
        <div className="fin-field">
          <label htmlFor="env-category">{fieldLabel(t('budget.category'))}</label>
          <CategoryPicker id="env-category" value={form.categoryId} groups={pickerGroups} emptyLabel={t('budget.chooseCategory')} onChange={(categoryId) => setForm({ ...form, categoryId })} />
          {alreadyCovered && <p className="form-error" role="alert">{t('budget.alreadyCovered')}</p>}
          <p className="fin-hint">{t('budget.mostSpecificHint')}</p>
        </div>
        <div className="fin-field">
          <label htmlFor="env-kind">{fieldLabel(t('budget.kind'))}</label>
          <select id="env-kind" value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}>
            <option value="fixed">{t('budget.envelopeKinds.fixed')}</option>
            <option value="variable">{t('budget.envelopeKinds.variable')}</option>
          </select>
        </div>
        <div className="fin-field">
          <label htmlFor="env-account">{fieldLabel(t('budget.envelopeAccount'))}</label>
          <select id="env-account" value={form.accountId} onChange={(event) => setForm({ ...form, accountId: event.target.value })}>
            <option value="">{t('budget.envelopeAccountBudget')}</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.label}
              </option>
            ))}
            {/* R14: an envelope spent in cash. */}
            {!accounts.some((account) => account.type === 'AC-01') && <option value="cash">{t('movements.cashAccount')}</option>}
          </select>
          <span className="fin-hint">{t('budget.envelopeAccountHelp')}</span>
        </div>
        <AmountField id="env-value" label={t('budget.plannedAmount')} value={form.value} currency={currency} onChange={(value) => setForm({ ...form, value })} required />
        <AmountField id="env-cap" label={t('budget.capLabel')} value={form.cap} currency={currency} onChange={(cap) => setForm({ ...form, cap })} hint={t('budget.capHint')} />
      </div>
      <div className="fin-field">
        <label htmlFor="env-note">{fieldLabel(t('budget.note'))}</label>
        <input id="env-note" value={form.note} maxLength={300} onChange={(event) => setForm({ ...form, note: event.target.value })} />
      </div>
      <div className="budget-create-actions">
        <Button type="submit">{t('budget.save')}</Button>
        <button type="button" className="budget-plain" onClick={onCancel}>
          {t('budget.cancel')}
        </button>
      </div>
    </form>
  );
}

// The proposed distribution (screens JA03 / JA04): figures from the person's
// own history and from what they declared at sign-up, never imposed. Picking
// one only fills the amount field of the "add envelope" form above it — it is
// never written on its own.
function Proposal({ budgetId, currency, usedCategoryIds, categories, run }) {
  const { t, i18n } = useTranslation();
  const proposal = useApi(`/fin/budgets/proposition?currency=${currency}`);

  if (proposal.status === 'loading') return <LoadingState />;
  if (proposal.status === 'error' || !proposal.data) return null;

  const byId = new Map(categories.map((category) => [category.id, category]));
  const rows = proposal.data.proposition.filter((row) => !usedCategoryIds.has(row.categoryId));
  if (rows.length === 0) return <Notice variant="info">{t('budget.noProposal')}</Notice>;

  return (
    <div className="budget-proposal">
      <p className="fin-hint">{t('budget.proposalHint')}</p>
      <ul>
        {rows.map((row) => (
          <li key={row.categoryId}>
            <span>
              {row.label ?? byId.get(row.categoryId)?.label ?? t('budget.noCategory')}{' '}
              <span className="budget-row-tag">{t(`budget.proposalSources.${row.source}`)}</span>
            </span>
            <span>{formatAmount(i18n.language, row.propose, currency)}</span>
            <button
              type="button"
              className="budget-plain"
              onClick={() =>
                run(
                  () => api.post(`/fin/budgets/${budgetId}/enveloppes`, { categoryId: row.categoryId, kind: row.kind, value: row.propose }),
                  'budget.envelopeAdded',
                )
              }
            >
              {t('budget.useProposal')}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// The method's distribution of the period's income, envelope by envelope:
// what it is, what it would become; nothing changes until « Appliquer ».
function AllocationPanel({ budgetId, method, currency, run, onApplied }) {
  const { t, i18n } = useTranslation();
  // 2026-12-07: without income on the period, the amount to distribute is typed here (never saved).
  const [typed, setTyped] = useState('');
  const [amount, setAmount] = useState(null);
  const proposal = useApi(`/fin/budgets/${budgetId}/methode/repartition?methode=${method}${amount ? `&montant=${amount}` : ''}`);
  const [busy, setBusy] = useState(false);
  const money = (value) => formatAmount(i18n.language, value ?? 0, currency);
  if (!proposal.data) return null;
  const p = proposal.data;
  const amountForm = (
    <form
      className="budget-allocation-amount"
      onSubmit={(event) => {
        event.preventDefault();
        const minor = toMinorUnits(typed, currency);
        if (minor) setAmount(minor);
      }}
    >
      <AmountField id="allocation-amount" label={t('budget.allocation.amountLabel')} value={typed} currency={currency} onChange={setTyped} hint={t('budget.allocation.amountHint')} required />
      <Button type="submit">{t('budget.allocation.propose')}</Button>
    </form>
  );
  if (!p.disponible) {
    return (
      <section className="budget-allocation">
        <p className="fin-hint">{t(`budget.allocation.unavailable.${p.raison}`, { defaultValue: t('budget.allocation.unavailable.noIncome') })}</p>
        {p.raison === 'noIncome' && amountForm}
      </section>
    );
  }
  const changes = p.poches.some((pocket) => pocket.enveloppes.some((envelope) => envelope.propose !== envelope.actuel)) || p.aCreer.length > 0;
  const apply = async () => {
    setBusy(true);
    const res = await run(() => api.post(`/fin/budgets/${budgetId}/methode/repartition`, { methode: method, ...(amount ? { montant: amount } : {}) }), 'budget.allocation.applied');
    setBusy(false);
    if (res?.ok) {
      proposal.reload();
      onApplied?.();
    }
  };
  return (
    <section className="budget-allocation" aria-labelledby="budget-allocation-title">
      <h3 id="budget-allocation-title">{t('budget.allocation.title')}</h3>
      <p className="fin-hint">{t(p.baseSaisie ? 'budget.allocation.baseTyped' : 'budget.allocation.base', { amount: money(p.base) })}</p>
      {!p.baseSaisie && <details><summary>{t('budget.allocation.otherAmount')}</summary>{amountForm}</details>}
      <ul className="budget-allocation-pockets">
        {p.poches.map((pocket) => (
          <li key={pocket.cle}>
            <strong>
              {t(`budget.methods.pocketNames.${pocket.cle}`)} · {Math.round(pocket.part * 100)} % = {money(pocket.cible)}
            </strong>
            <span className="fin-hint"> {t('budget.allocation.current', { amount: money(pocket.actuel) })}</span>
            {pocket.enveloppes.length > 0 && (
              <ul>
                {pocket.enveloppes.map((envelope) => (
                  <li key={envelope.id}>
                    {envelope.label ?? t('budget.noCategory')} : {money(envelope.actuel)} → <strong>{money(envelope.propose)}</strong>
                  </li>
                ))}
              </ul>
            )}
            {p.aCreer.some((row) => row.cle === pocket.cle) && <p className="fin-hint">{t('budget.allocation.createSavings', { amount: money(pocket.cible) })}</p>}
            {p.pochesSansEnveloppe.includes(pocket.cle) && <p className="fin-hint">{t('budget.allocation.noEnvelope')}</p>}
          </li>
        ))}
      </ul>
      <Button type="button" disabled={busy || !changes} onClick={apply}>
        {t(changes ? 'budget.allocation.apply' : 'budget.allocation.applied')}
      </Button>
      <p className="fin-hint">{t('budget.allocation.never')}</p>
    </section>
  );
}
