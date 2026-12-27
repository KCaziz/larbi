import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { DataCorrectionsPanel } from './DataCorrections.jsx';
import { Calculator, MessageCircleQuestion, Scale, Search } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate, formatNumber, formatRatio } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import Notice from '../../components/ui/Notice.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { invoicingError } from './Invoicing.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import FundingChoice from './FundingChoice.jsx';
import FigureCard from '../../components/fincludia/FigureCard.jsx';
import TransferChoice from './TransferChoice.jsx';
import ProjectModes from './ProjectModes.jsx';
import FormulaCalculator from './FormulaCalculator.jsx';
import { OfferCompare, StockLayouts, StockMethods } from './OfferCompare.jsx';
import NeedOrientation from './NeedOrientation.jsx';
import PublicSchemes from './PublicSchemes.jsx';
import IslamicChoice from './IslamicChoice.jsx';

// P13-05, lot F (2026-11-24): the copilot (closed questions, CNV-08), the
// universal search (REC-001), the simulators and comparators of the client's
// tabs 14 and 15. Every figure is computed by the server; a simulation
// creates and stores nothing (CNV-12).

const SUGGESTED = ['clientBalance', 'invoiceStatus', 'earned', 'cashNow', 'cashNegative', 'overdue', 'stock', 'budget'];
// E1 (2026-12-22): the other closed questions, shown after the first eight and recognised in a typed question as well.
const MORE_SUGGESTED = ['margin', 'runway', 'breakEven', 'bfr', 'threshold', 'provision', 'deadlines', 'forecast', 'whoOwes', 'goInvoice', 'goFinancing', 'goPassport', 'goReport', 'goClosing', 'nextAction', 'lost'];
// Where a search result opens.
const TAB_OF = { instrument: 'tools', reminder: 'sales', projectBudgetLine: 'projects', projectAllocation: 'projects', projectHse: 'projects', riskAction: 'risks', position: 'hr', training: 'hr', vacancy: 'hr', campaign: 'funding', projectExpense: 'projects', projectFunding: 'projects', document: 'sales', contact: 'sales', operation: 'trade', item: 'stock', project: 'projects', holding: 'projects', purchaseOrder: 'purchasing', salesOrder: 'sales', risk: 'risks', formula: 'tools', action: 'steer', payment: 'sales', journalEntry: 'accounting', vaultDoc: 'documents', workOrder: 'production', bom: 'production', hypothesis: 'validation', member: 'team', simulator: 'tools', financing: 'funding', financingRequest: 'funding', rule: 'watch', projectLot: 'projects', projectTask: 'projects', projectMilestone: 'projects', projectPiece: 'projects', projectChange: 'projects', projectReview: 'projects', projectObligation: 'projects', ledgerPeriod: 'accounting', payrollRun: 'payroll', report: 'reports', stockLot: 'stock', reception: 'purchasing', delivery: 'sales', productionSite: 'production', qualityCheck: 'production', startupMilestone: 'validation', segment: 'validation', campaignPoint: 'funding', campaignCommitment: 'funding', indicator: 'steer' };

function useFormat(currency) {
  const { t, i18n } = useTranslation();
  return (value, unit) => {
    if (value === null || value === undefined) return t('fincludia.notComputed');
    if (unit === 'money') return formatAmount(i18n.language, value, currency);
    if (unit === 'ratio') return formatRatio(i18n.language, value);
    if (unit === 'days') return t('fincludia.days', { count: Math.round(value) });
    if (unit === 'months') return t('fincludia.months', { count: Math.round(value * 10) / 10 });
    if (unit === 'years') return t('business.tools.years', { n: formatNumber(i18n.language, value, { digits: 1 }) });
    return formatNumber(i18n.language, value, { digits: 2 });
  };
}

export function ToolsSection({ business, can, onOpen }) {
  const readsFinance = can('finance.read');
  return (
    <>
      {readsFinance && <CopilotPanel business={business} onOpen={onOpen} />}
      {can('corrections.read') && <DataCorrectionsPanel onOpen={onOpen} />}
      <SearchPanel business={business} onOpen={onOpen} />
      <SimulatorsPanel business={business} />
    </>
  );
}

// ---- copilot ---------------------------------------------------------------------

function CopilotPanel({ business, onOpen }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState(null);
  const [error, setError] = useState(null);
  const money = (v) => (v === null || v === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, v, business.currency));

  const ask = async (body) => {
    setError(null);
    try {
      setAnswer(await api.post('/fin/entreprise/copilote', body));
    } catch (err) {
      setError(invoicingError(t, err));
    }
  };

  const text = () => {
    if (!answer) return null;
    if (!answer.intent) return t('business.tools.copilot.unknown');
    // E1: the questions that read the dashboards, list the invoices to chase or point to a part of the space.
    if (answer.indicators) return t(`business.tools.copilot.leads.${answer.intent}`);
    if (answer.rows) return t(answer.rows.length ? 'business.tools.copilot.leads.whoOwes' : 'business.tools.copilot.noneToChase');
    if (answer.ratiosAlert) {
      const r = answer.ratiosAlert;
      if (!r.saisies) return t('business.tools.copilot.ratiosAnswer.noEntries');
      if (!r.limitsSet) return t('business.tools.copilot.ratiosAnswer.noLimits');
      if (r.enAlerte.length === 0) return t('business.tools.copilot.ratiosAnswer.none');
      return t('business.tools.copilot.ratiosAnswer.list', { ratios: r.enAlerte.map((x) => t(`business.ratios.names.${x.id}`)).join(', ') });
    }
    // BOT-052: the proofs accepted so far; BOT-063 … 086: the menu of a module.
    // QUESTIONS_AU_CLIENT points 10 to 13: the four steering indicators, « non calculé » when a figure is missing.
    if (answer.steering) {
      const st = answer.steering;
      const none = t('business.startupIndicators.notComputed');
      const pct = (x) => (x === null ? none : `${Math.round(x * 1000) / 10} %`);
      return t('business.tools.copilot.steeringAnswer', {
        stage: st.stadeLabel.stade ? t(`identity.profile.options.stage.${st.stadeLabel.stade}`) : none,
        label: st.stadeLabel.label.actif ? t('business.startupIndicators.labelUntil', { date: st.stadeLabel.label.finLe }) : t('business.startupIndicators.noLabel'),
        prospects: pct(st.prospectsConvertis.taux),
        pilot: pct(st.progressionPilotage.taux),
        velocity: st.velociteSprint.velocite ?? none,
      });
    }
    if (answer.mvp) return answer.mvp.hypotheses + answer.mvp.milestones === 0 ? t('business.tools.copilot.mvpEmpty') : t('business.tools.copilot.mvpAnswer', { ...answer.mvp });
    if (answer.module) return t('business.tools.copilot.moduleLead', { module: t(`business.tools.copilot.modules.${answer.module}`) });
    if (answer.go || answer.goMany) return t(`business.tools.copilot.leads.${answer.intent}`);
    if (answer.needs) return t(`business.tools.copilot.needs.${answer.needs}`);
    const v = answer.values;
    const values = {
      ...v,
      amount: money(v.amount),
      paid: money(v.paid),
      outstanding: money(v.outstanding),
      invoiced: money(v.invoiced),
      collected: money(v.collected),
      cash: money(v.cash),
      receivables: money(v.receivables),
      lowest: money(v.lowest),
      value: money(v.value),
      gap: money(v.gap),
      date: v.date ? formatDate(i18n.language, v.date) : '',
      state: v.state ? t(`business.states.${v.state}`) : '',
    };
    if (answer.intent === 'cashNegative' && !v.week) return t('business.tools.copilot.answers.cashNeverNegative', values);
    return t(`business.tools.copilot.answers.${answer.intent}`, values);
  };

  return (
    <section aria-labelledby="business-copilot">
      <h2 id="business-copilot">
        <MessageCircleQuestion size={18} aria-hidden="true" /> {t('business.tools.copilot.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.tools.copilot.intro')}</p>
      <form
        className="tools-ask"
        onSubmit={(e) => {
          e.preventDefault();
          if (question.trim()) ask({ question: question.trim() });
        }}
      >
        <input id="copilot-question" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={300} placeholder={t('business.tools.copilot.placeholder')} aria-label={t('business.tools.copilot.title')} />
        <Button type="submit" variant="secondary">
          {t('business.tools.copilot.ask')}
        </Button>
      </form>
      <div className="inv-filters">
        {SUGGESTED.map((intent) => (
          <button key={intent} type="button" className="inv-filter" onClick={() => ask({ intent, question })}>
            {t(`business.tools.copilot.questions.${intent}`)}
          </button>
        ))}
      </div>
      {error && <p className="form-error">{error}</p>}
      <div className="inv-filters">
        {[...MORE_SUGGESTED, ...(['PUB-06', 'PUB-07'].includes(business.publicKey) ? ['ratiosDegrading'] : []), ...(['PUB-03', 'PUB-04'].includes(business.publicKey) ? ['mvp'] : []), ...(business.publicKey === 'PUB-03' ? ['steering'] : [])].map((intent) => (
          <button key={intent} type="button" className="inv-filter" onClick={() => ask({ intent, question })}>
            {t(`business.tools.copilot.questions.${intent}`)}
          </button>
        ))}
      </div>
      {answer && (
        <div className="tools-answer" role="status">
          <p>{text()}</p>
          {answer.indicators && answer.indicators.length === 0 && <p className="inv-muted">{t('business.tools.copilot.notFollowed')}</p>}
          {answer.indicators && answer.indicators.length > 0 && (
            <div className="business-figures">
              {answer.indicators.map((i) => (
                <FigureCard key={i.source} label={t(`business.tdb.ind.${i.key}`)} answer={i.answer} />
              ))}
            </div>
          )}
          {answer.forecast && (
            <p className="inv-muted">
              {answer.forecast.week
                ? t('business.tools.copilot.forecastTension', { week: answer.forecast.week, lowest: money(answer.forecast.lowest) })
                : t('business.tools.copilot.forecastOk')}
            </p>
          )}
          {answer.rows && answer.rows.length > 0 && (
            <ul className="trade-pieces" id="copilot-chase">
              {answer.rows.map((r) => (
                <li key={r.number}>
                  <span>{r.number}{r.label ? ` — ${r.label}` : ''} <span className="inv-muted">· {formatDate(i18n.language, r.dueAt)}</span></span>
                  <strong>{money(r.outstanding)}</strong>
                </li>
              ))}
            </ul>
          )}
          {/* BOT-088, 107: what the export invoices still owe; BOT-089: the CAC; BOT-090: the effect of the rounds entered. */}
          {answer.trade?.exportReceivables?.length > 0 && (
            <ul className="trade-pieces" id="copilot-export-receivables">
              {answer.trade.exportReceivables.map((r) => (
                <li key={r.id}>
                  <span>{r.number ?? '—'} <span className="inv-muted">· {t('business.tools.copilot.exportPaid', { paid: formatAmount(i18n.language, r.paid, r.currency), invoiced: formatAmount(i18n.language, r.invoiced, r.currency) })}{r.ageDays ? ` · ${t('business.tools.copilot.exportAge', { count: r.ageDays })}` : ''}</span></span>
                  <strong>{formatAmount(i18n.language, r.open, r.currency)}</strong>
                </li>
              ))}
            </ul>
          )}
          {answer.cac && (
            <p className="inv-muted" id="copilot-cac">
              {answer.cac.period
                ? t('business.tools.copilot.cacAnswer', { period: answer.cac.period, cac: money(answer.cac.total) })
                : t('business.tools.copilot.cacNone')}
            </p>
          )}
          {/* BOT-050: the margin of each service of the period. */}
          {answer.missions && answer.missions.rows.length === 0 && <p className="inv-muted">{t('business.tools.copilot.missionsNone')}</p>}
          {answer.missions && answer.missions.rows.length > 0 && (
            <ul className="trade-pieces" id="copilot-missions">
              {answer.missions.rows.map((r) => (
                <li key={r.label}>
                  <span>
                    {r.label} · {t('business.tools.copilot.missionRevenue', { amount: money(r.revenue) })}
                  </span>
                  <strong className={r.negative ? 'fin-figure-unknown' : undefined}>
                    {r.margin === null
                      ? `${t('fincludia.notComputed')} — ${t('business.tools.copilot.missionNoCost')}`
                      : t('business.tools.copilot.missionMargin', { margin: money(r.margin), rate: r.marginRate === null ? '—' : formatRatio(i18n.language, r.marginRate) })}
                    {r.marginPerHour !== null && ` · ${t('business.tools.copilot.missionPerHour', { amount: money(r.marginPerHour) })}`}
                  </strong>
                </li>
              ))}
            </ul>
          )}
          {answer.rounds && answer.rounds.length === 0 && <p className="inv-muted">{t('business.tools.copilot.roundsNone')}</p>}
          {answer.rounds && answer.rounds.length > 0 && (
            <ul className="trade-pieces" id="copilot-rounds">
              {answer.rounds.map((r) => (
                <li key={r.id}>
                  <span>{r.label}</span>
                  <strong>{r.investorsShare === null || r.investorsShare === undefined ? t('fincludia.notComputed') : t('business.tools.copilot.roundShare', { share: Math.round(r.investorsShare * 1000) / 10 })}</strong>
                </li>
              ))}
            </ul>
          )}
          {/* BOT-017: the invoices meeting the declared criteria; BOT-025: the financer files shared. */}
          {answer.factoring && (
            <p className="inv-muted" id="copilot-factoring">
              {t('business.tools.copilot.factoring', { count: answer.factoring.eligible, amount: money(answer.factoring.amount?.resultat) })}
            </p>
          )}
          {answer.shares && answer.shares.length === 0 && <p className="inv-muted">{t('business.tools.copilot.sharesNone')}</p>}
          {answer.shares && answer.shares.length > 0 && (
            <ul className="trade-pieces" id="copilot-shares">
              {answer.shares.map((sh) => (
                <li key={sh.id}>
                  <span>{sh.space ?? '—'} <span className="inv-muted">· {formatDate(i18n.language, sh.sharedAt)}</span></span>
                  <strong>{sh.active ? t('business.tools.copilot.shareUntil', { date: formatDate(i18n.language, sh.expiresAt), count: sh.openings }) : t('business.tools.copilot.shareEnded')}</strong>
                </li>
              ))}
            </ul>
          )}
          {/* BOT-018: the bottleneck of the month; BOT-020: the orders to place, by date. */}
          {'bottleneck' in answer && (
            <p className="inv-muted" id="copilot-bottleneck">
              {answer.bottleneck
                ? t('business.tools.copilot.bottleneck', { name: answer.bottleneck.name, utilisation: answer.bottleneck.utilisation ?? t('fincludia.notComputed'), load: answer.bottleneck.load ?? t('fincludia.notComputed') })
                : t('business.tools.copilot.bottleneckNone')}
            </p>
          )}
          {answer.orders && answer.orders.length === 0 && <p className="inv-muted">{t('business.tools.copilot.ordersNone')}</p>}
          {answer.orders && answer.orders.length > 0 && (
            <ul className="trade-pieces" id="copilot-orders">
              {answer.orders.map((o) => (
                <li key={o.id}>
                  <span>{o.name}</span>
                  <strong>{t('business.tools.copilot.orderLine', { quantity: o.quantity, date: formatDate(i18n.language, o.date) })}</strong>
                </li>
              ))}
            </ul>
          )}
          {/* BOT-087, 100, 101, 106: the open operations, their missing pieces and their landed cost per unit. */}
          {answer.trade && answer.trade.operations.length === 0 && <p className="inv-muted">{t('business.tools.copilot.tradeNone')}</p>}
          {answer.trade && answer.trade.operations.length > 0 && (
            <ul className="trade-pieces" id="copilot-trade">
              {answer.trade.operations.map((op) => (
                <li key={op.id}>
                  <span>
                    {op.label} <span className="inv-muted">· {op.missing > 0 ? t('business.tools.copilot.tradeMissing', { count: op.missing, required: op.required }) : t('business.tools.copilot.tradeComplete')}</span>
                  </span>
                  <strong>{op.unitCost?.resultat === null || op.unitCost?.resultat === undefined ? t('fincludia.notComputed') : t('business.tools.copilot.tradeUnit', { total: money(op.landed?.resultat), cost: money(op.unitCost.resultat) })}</strong>
                  {/* BOT-104: the costs the Incoterm leaves to the organisation; BOT-103: the cash of a micro-import trip. */}
                  {op.incoterm && (
                    <span className="inv-muted" data-incoterm={op.incoterm.code}>
                      {t('business.tools.copilot.tradeIncoterm', { code: op.incoterm.code, place: op.incoterm.place ?? '—' })}{' '}
                      {op.incoterm.mine.length === 0 ? t('business.tools.copilot.tradeIncotermNone') : op.incoterm.mine.map((c) => t(`business.trade.columns.${c}`)).join(', ')}
                    </span>
                  )}
                  {op.kind === 'micro_import' && !op.incoterm && <span className="inv-muted">{t('business.tools.copilot.tradeIncotermMissing')}</span>}
                  {op.cashNeed && (
                    <span className="inv-muted" data-trip-cash={op.cashNeed.total ?? ''}>
                      {op.cashNeed.lines === 0
                        ? t('business.tools.copilot.tripNone')
                        : op.cashNeed.total === null
                          ? `${t('fincludia.notComputed')} — ${t('business.tools.copilot.tripNoRate', { count: op.cashNeed.withoutRate })}`
                          : t('business.tools.copilot.tripNeed', { total: money(op.cashNeed.total), goods: money(op.cashNeed.goods), others: money(op.cashNeed.others) })}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {/* BOT-012: the creation path — done, left, the next step. */}
          {answer.creation && (
            <p className="inv-muted" id="copilot-creation">
              {answer.creation.created
                ? t('business.tools.copilot.creationCreated', { date: formatDate(i18n.language, answer.creation.created) })
                : answer.creation.ready
                  ? t('business.tools.copilot.creationReady', { done: answer.creation.done, total: answer.creation.total })
                  : t('business.tools.copilot.creationNext', { done: answer.creation.done, total: answer.creation.total, step: t(`startupCreation.steps.${answer.creation.next.key}.title`) })}
            </p>
          )}
          {/* BOT-023: what the rules raise now, then the open actions of the plan. */}
          {answer.next && answer.next.none && <p className="inv-muted">{t('business.tools.copilot.nextNone')}</p>}
          {answer.next && !answer.next.none && (
            <ul className="trade-pieces" id="copilot-next">
              {answer.next.raised.map((r, i) => (
                <li key={`r-${i}`} data-raised={r.cle}>
                  <span>{t(`business.actions.raised.${r.cle}`, { ...r.params, ratio: r.params.ratio ? t(`business.ratios.names.${r.params.ratio}`) : '' })}</span>
                  <strong>{t('business.tools.copilot.nextRule')}</strong>
                </li>
              ))}
              {answer.next.actions.map((a) => (
                <li key={a.id}>
                  <span>{a.title}{a.owner ? <span className="inv-muted"> · {a.owner}</span> : null}</span>
                  <strong>{a.dueAt ? t(a.late ? 'business.tools.copilot.nextLate' : 'business.tools.copilot.nextDue', { date: formatDate(i18n.language, a.dueAt) }) : t('business.tools.copilot.nextNoDate')}</strong>
                </li>
              ))}
            </ul>
          )}
          {/* BOT-022, BOT-099: the checks of a passport of the last twelve months, what is still missing. */}
          {answer.passport && (
            <div id="copilot-passport">
              <p className="inv-muted">
                {answer.passport.missing.length === 0 ? t('business.tools.copilot.passportReady') : t('business.tools.copilot.passportMissing', { count: answer.passport.missing.length, total: answer.passport.checks.length })}
                {answer.passport.provisional ? ` ${t('business.tools.copilot.passportProvisional')}` : ''}
                {answer.passport.last ? ` ${t('business.tools.copilot.passportLast', { number: answer.passport.last.number })}` : ''}
              </p>
              <ul className="passport-checks">
                {answer.passport.checks.map((check) => (
                  <li key={check.key} className={check.ok ? 'ok' : ''} data-check={check.key}>
                    {check.ok ? '✓ ' : '○ '}
                    {t(`business.passport.checks.${check.key}`)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {/* BOT-019, BOT-098: the material cost per good unit of the last finished orders, and its change. */}
          {answer.unitCosts && answer.unitCosts.length === 0 && <p className="inv-muted">{t('business.tools.copilot.unitCostNone')}</p>}
          {answer.unitCosts && answer.unitCosts.length > 0 && (
            <ul className="trade-pieces" id="copilot-unit-costs">
              {answer.unitCosts.map((r) => (
                <li key={r.productId}>
                  <span>
                    {r.product} <span className="inv-muted">· {r.order}{r.standard !== null ? ` · ${t('business.tools.copilot.unitCostStandard', { amount: money(r.standard) })}` : ''}</span>
                  </span>
                  <strong>
                    {money(r.unitCost)}
                    {r.change !== null && ` · ${t('business.tools.copilot.unitCostChange', { change: money(r.change), order: r.previousOrder })}`}
                  </strong>
                </li>
              ))}
            </ul>
          )}
          {/* BOT-049: who is available today, who is away and until when. */}
          {answer.staff && (
            <div id="copilot-staff">
              <p className="inv-muted">{t('business.tools.copilot.staffToday', { available: answer.staff.available.length, away: answer.staff.away.length })}</p>
              {answer.staff.away.length > 0 && (
                <ul className="trade-pieces">
                  {answer.staff.away.map((e) => (
                    <li key={e.id}>
                      <span>{e.name} <span className="inv-muted">· {e.position}</span></span>
                      <strong>{t(`business.g.absenceKinds.${e.kind}`)} · {t('business.tools.copilot.staffUntil', { date: formatDate(i18n.language, e.until) })}</strong>
                    </li>
                  ))}
                </ul>
              )}
              {answer.staff.available.length > 0 && <p className="inv-muted">{answer.staff.available.map((e) => e.name).join(', ')}</p>}
            </div>
          )}
          {/* BOT-105: the effect of every foreign rate raised by 5 % on the landed cost of each open operation. */}
          {answer.fx && answer.fx.length === 0 && <p className="inv-muted">{t('business.tools.copilot.fxNone')}</p>}
          {answer.fx && answer.fx.length > 0 && (
            <ul className="trade-pieces" id="copilot-fx">
              {answer.fx.map((r) => (
                <li key={r.id}>
                  <span>{r.label}</span>
                  <strong>{r.effect?.resultat === null || r.effect?.resultat === undefined ? t('fincludia.notComputed') : t('business.tools.copilot.fxLine', { effect: money(r.effect.resultat), after: money(r.after) })}</strong>
                </li>
              ))}
            </ul>
          )}
          {answer.go && (
            <Button type="button" variant="secondary" onClick={() => onOpen?.(answer.go.tab)}>
              {t('business.tools.copilot.open', { part: t(`business.pilot.tabs.${answer.go.tab}`) })}
            </Button>
          )}
          {answer.goMany && (
            <div className="inv-filters">
              {answer.goMany.map((g) => (
                <button key={g.tab} type="button" className="inv-filter" onClick={() => onOpen?.(g.tab)}>
                  {t(`business.pilot.tabs.${g.tab}`)}
                </button>
              ))}
            </div>
          )}
          {answer.goTo && (
            <Button type="button" variant="secondary" onClick={() => navigate(answer.goTo)}>
              {t('business.tools.copilot.openPage')}
            </Button>
          )}
          {answer.needs === 'client' && (
            <div className="inv-filters">
              {answer.options.map((c) => (
                <button key={c.id} type="button" className="inv-filter" onClick={() => ask({ intent: 'clientBalance', params: { clientId: c.id } })}>
                  {c.name}
                </button>
              ))}
            </div>
          )}
          {answer.needs === 'invoiceNumber' && (
            <div className="inv-filters">
              {answer.options.map((number) => (
                <button key={number} type="button" className="inv-filter" onClick={() => ask({ intent: 'invoiceStatus', params: { number } })}>
                  {number}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// ---- universal search (REC-001) ------------------------------------------------------

// R60-58: the modules of the generic search contract (server SEARCH_MODULES) and the orders a person may choose.
const SEARCH_MODULES = ['finance', 'tiers', 'trade', 'stock', 'production', 'projects', 'actions', 'ledger', 'payroll', 'hr', 'reports', 'vault', 'validation', 'team', 'formulas', 'simulators', 'financing', 'regulatory', 'patrimony'];
const SEARCH_SORTS = ['pertinence', 'recent', 'montant'];

function SearchPanel({ business, onOpen }) {
  const { t, i18n } = useTranslation();
  const currency = business?.currency ?? 'DZD';
  // REC-063: the words typed on the home arrive in the address (?q=).
  const [q, setQ] = useState(() => new URLSearchParams(window.location.search).get('q')?.slice(0, 80) ?? '');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(q.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [q]);
  const [kind, setKind] = useState('');
  const [periode, setPeriode] = useState('');
  const [statut, setStatut] = useState('');
  const [duree, setDuree] = useState('');
  const [module, setModule] = useState('');
  const [minText, setMinText] = useState('');
  const [maxText, setMaxText] = useState('');
  const [tri, setTri] = useState('pertinence');
  // A new search or a new filter starts again on the first page: the page is kept only for the filters it was chosen with.
  const filterKey = [debounced, kind, module, periode, statut, minText, maxText, duree, tri].join('\u0001');
  const [paging, setPaging] = useState({ key: '', page: 1 });
  const page = paging.key === filterKey ? paging.page : 1;
  const setPage = (next) => setPaging({ key: filterKey, page: typeof next === 'function' ? next(page) : next });
  // An amount typed in the organisation's currency, sent in minor units; a text that is not an amount is left out, never read as 0.
  const min = minText.trim() ? toMinorUnits(minText, currency, { allowZero: true }) : null;
  const max = maxText.trim() ? toMinorUnits(maxText, currency, { allowZero: true }) : null;
  const inverted = min !== null && max !== null && min > max;
  const filters = `${kind ? `&type=${kind}` : ''}${module ? `&module=${module}` : ''}${/^\d{4}(-\d{2})?$/.test(periode) ? `&periode=${periode}` : ''}${statut.trim() ? `&statut=${encodeURIComponent(statut.trim())}` : ''}${min !== null && !inverted ? `&montantMin=${min}` : ''}${max !== null && !inverted ? `&montantMax=${max}` : ''}${tri !== 'pertinence' ? `&tri=${tri}` : ''}&page=${page}&taille=20${/^\d{1,3}$/.test(duree.trim()) && Number(duree) > 0 ? `&duree=${Number(duree)}` : ''}`;
  const results = useApi(debounced.length >= 2 ? `/fin/entreprise/recherche?q=${encodeURIComponent(debounced)}${filters}` : null);
  const rows = results.data?.resultats ?? [];
  const pages = results.data?.pages ?? 1;

  return (
    <section aria-labelledby="business-search">
      <h2 id="business-search">
        <Search size={18} aria-hidden="true" /> {t('business.tools.search.title')}
      </h2>
      <input id="business-search-input" className="tools-search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} placeholder={t('business.tools.search.placeholder')} aria-label={t('business.tools.search.title')} />
      <div className="business-search-fields">
      <select id="business-search-kind" value={kind} onChange={(e) => setKind(e.target.value)} aria-label={t('business.tools.search.kind')}>
        <option value="">{t('business.tools.search.allKinds')}</option>
        {Object.keys(TAB_OF).map((k) => (
          <option key={k} value={k}>
            {t(`business.tools.search.types.${k}`)}
          </option>
        ))}
      </select>
      <input id="business-search-period" value={periode} onChange={(e) => setPeriode(e.target.value)} maxLength={7} placeholder={t('business.tools.search.periodPlaceholder')} aria-label={t('business.tools.search.period')} />
      <input id="business-search-status" value={statut} onChange={(e) => setStatut(e.target.value)} maxLength={40} placeholder={t('business.tools.search.statusPlaceholder')} aria-label={t('business.tools.search.status')} />
      {/* REC-003: the two flags a person may look for directly — late invoices, dependent third parties. */}
      <select id="business-search-flag" value={['retard', 'dependance', 'tresorerie', 'financement', 'industrie', 'activite'].includes(statut) ? statut : ''} onChange={(e) => setStatut(e.target.value)} aria-label={t('business.tools.search.flag')}>
        <option value="">{t('business.tools.search.flags.none')}</option>
        <option value="retard">{t('business.tools.search.flags.retard')}</option>
        <option value="dependance">{t('business.tools.search.flags.dependance')}</option>
        {['tresorerie', 'financement', 'industrie', 'activite'].map((f) => (<option key={f} value={f}>{t(`business.tools.search.flags.${f}`)}</option>))}
      </select>
      <input id="business-search-duration" type="number" min="1" max="600" value={duree} onChange={(e) => setDuree(e.target.value)} placeholder={t('business.tools.search.durationPlaceholder')} aria-label={t('business.tools.search.duration')} />
      <select id="business-search-module" value={module} onChange={(e) => setModule(e.target.value)} aria-label={t('business.tools.search.module')}>
        <option value="">{t('business.tools.search.allModules')}</option>
        {SEARCH_MODULES.map((m) => (
          <option key={m} value={m}>
            {t(`business.tools.search.modules.${m}`)}
          </option>
        ))}
      </select>
      <input id="business-search-min" inputMode="decimal" value={minText} onChange={(e) => setMinText(e.target.value)} maxLength={18} placeholder={t('business.tools.search.amountMin', { currency })} aria-label={t('business.tools.search.amountMin', { currency })} />
      <input id="business-search-max" inputMode="decimal" value={maxText} onChange={(e) => setMaxText(e.target.value)} maxLength={18} placeholder={t('business.tools.search.amountMax', { currency })} aria-label={t('business.tools.search.amountMax', { currency })} />
      <select id="business-search-sort" value={tri} onChange={(e) => setTri(e.target.value)} aria-label={t('business.tools.search.sort')}>
        {SEARCH_SORTS.map((x) => (
          <option key={x} value={x}>
            {t(`business.tools.search.sorts.${x}`)}
          </option>
        ))}
      </select>
      </div>
      {(minText.trim() || maxText.trim()) && (
        <p className="inv-muted" id="business-search-amount-note">
          {inverted ? t('business.tools.search.amountInverted') : (minText.trim() && min === null) || (maxText.trim() && max === null) ? t('business.tools.search.amountInvalid') : t('business.tools.search.amountNote', { currency })}
        </p>
      )}
      {debounced.length >= 2 &&
        (results.status === 'loading' && !results.data ? (
          <LoadingState />
        ) : results.status === 'error' ? (
          <p className="business-empty" role="alert">{t('business.tools.search.unavailable')}</p>
        ) : rows.length === 0 ? (
          <p className="business-empty">{t('business.tools.search.none')}</p>
        ) : (
          <ul className="trade-pieces tools-results">
            {rows.map((row) => (
              <li key={`${row.type}-${row.id}`}>
                <span>
                  <span className="inv-badge">{t(`business.tools.search.types.${row.type}`)}</span> <strong>{row.title}</strong>
                  {/* R60-58: the status and the amount an object carries. */}
                  {row.statut && <small className="inv-muted" data-status={row.statut}> · {t(`business.tools.search.statuses.${row.statut}`, { defaultValue: row.statut })}</small>}
                  {row.montant !== undefined && row.montant !== null && <small className="inv-muted"> · {formatAmount(i18n.language, row.montant, row.devise)}</small>}
                  {(row.flags ?? []).map((f) => (<small key={f} className="inv-badge" data-tone="warn"> {t(`business.tools.search.flags.${f}`)}</small>))}
                  {row.resteDu > 0 && <small className="inv-muted"> · {t('business.tools.search.stillDue', { amount: formatAmount(i18n.language, row.resteDu, row.devise) })}</small>}
                  {row.dureeMaxMois != null && <small className="inv-muted"> · {t('business.tools.search.durationUpTo', { count: row.dureeMaxMois })}</small>}
                  {row.partCA !== undefined && <small className="inv-muted"> · {t('business.tools.search.share', { pct: (row.partCA * 100).toFixed(1) })}</small>}
                  {/* CAL-0661: an instrument comes with the dated source of its hypotheses — never a real price. */}
                  {row.type === 'instrument' && row.source && <small className="inv-muted"> · {t('business.tools.search.instrumentSource', { date: formatDate(i18n.language, row.source.date), version: row.source.version, risk: row.risque })}</small>}
                  {/* MES-0146: the age of the official source of a rule found. */}
                  {row.type === 'rule' && row.ageSource && (
                    <small className="inv-muted">
                      {' '}
                      · {row.ageSource.resultat === null ? t('business.tools.search.sourceNeverChecked') : t('business.tools.search.sourceAge', { count: row.ageSource.resultat })}
                      {row.ageSource.perimee ? ` · ${t('business.tools.search.sourceStale')}` : ''}
                    </small>
                  )}
                </span>
                <Button type="button" variant="ghost" onClick={() => onOpen(TAB_OF[row.type])}>
                  {t('business.tools.search.open')}
                </Button>
              </li>
            ))}
          </ul>
        ))}
      {debounced.length >= 2 && results.data && results.data.total > 0 && (
        <div className="inv-filters" id="business-search-pages">
          <span className="inv-muted">{t('business.tools.search.count', { count: results.data.total, page: results.data.page, pages })}</span>
          <button type="button" className="inv-filter" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            {t('business.tools.search.previous')}
          </button>
          <button type="button" className="inv-filter" disabled={page >= pages} onClick={() => setPage((p) => Math.min(pages, p + 1))}>
            {t('business.tools.search.next')}
          </button>
        </div>
      )}
    </section>
  );
}

// ---- simulators and comparators ----------------------------------------------------------

function InputField({ id, input, currency, value, onChange }) {
  const { t } = useTranslation();
  const label = t(`business.tools.in.${input.key}`);
  if (input.unit === 'money') return <AmountField id={id} label={label} currency={currency} value={value ?? ''} onChange={onChange} required={!input.optional} />;
  return (
    <label>
      <span className="label-text">
        {fieldLabel(label)}
        {input.unit === 'ratio' ? ' (%)' : ''}
        {input.optional && <span className="label-tag">{t('fincludia.optional')}</span>}
      </span>
      <input id={id} type="number" step="any" value={value ?? ''} onChange={(e) => onChange(e.target.value)} required={!input.optional} />
    </label>
  );
}

// From what the person typed to what the server expects: money in minor units, percentages as decimals.
function toInputs(spec, values, currency) {
  const inputs = {};
  for (const input of spec.entrees) {
    const raw = values[input.key];
    if (raw === undefined || raw === '') continue;
    if (input.unit === 'money') inputs[input.key] = toMinorUnits(raw, currency, { allowZero: true });
    else if (input.unit === 'ratio') inputs[input.key] = Number(String(raw).replace(',', '.')) / 100;
    else inputs[input.key] = Number(String(raw).replace(',', '.'));
  }
  return inputs;
}

function SimulatorsPanel({ business }) {
  const { t } = useTranslation();
  const catalogue = useApi('/fin/entreprise/simulateurs');
  const [mode, setMode] = useState('simulate');
  const [code, setCode] = useState('breakEven');
  const [publicFilter, setPublicFilter] = useState('');
  const data = catalogue.data;
  const publics = useMemo(() => [...new Set((data?.catalogue ?? []).flatMap((row) => row.publics.split(';').map((p) => p.trim())).filter(Boolean))].sort(), [data]);

  if (catalogue.status === 'loading' && !data) return <LoadingState />;
  if (!data) return null;
  const rows = (data.catalogue ?? []).filter((row) => !publicFilter || row.publics.includes(publicFilter));

  return (
    <section aria-labelledby="business-simulators">
      <h2 id="business-simulators">
        <Calculator size={18} aria-hidden="true" /> {t('business.tools.sim.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.tools.sim.intro')}</p>
      <div className="inv-filters" role="group">
        {['simulate', 'compare', 'formulas', 'catalogue'].map((m) => (
          <button key={m} type="button" className={mode === m ? 'inv-filter is-on' : 'inv-filter'} aria-pressed={mode === m} onClick={() => setMode(m)}>
            {t(`business.tools.sim.modes.${m}`)}
          </button>
        ))}
      </div>

      {mode === 'simulate' && (
        <>
          <label className="pilot-inline">
            {fieldLabel(t('business.tools.sim.choose'))}
            <select id="simulator-code" value={code} onChange={(e) => setCode(e.target.value)}>
              {data.simulateurs.map((s) => (
                <option key={s.code} value={s.code}>
                  {t(`business.tools.sims.${s.code}`)}
                </option>
              ))}
            </select>
          </label>
          <SimulatorForm key={code} spec={data.simulateurs.find((s) => s.code === code)} business={business} />
        </>
      )}

      {mode === 'compare' && <Comparator data={data} business={business} />}

      {mode === 'formulas' && <FormulaCalculator />}

      {mode === 'catalogue' && (
        <>
          <label className="pilot-inline">
            {fieldLabel(t('business.tools.sim.public'))}
            <select value={publicFilter} onChange={(e) => setPublicFilter(e.target.value)}>
              <option value="">{t('business.tools.sim.allPublics')}</option>
              {publics.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <ul className="trade-pieces">
            {rows.map((row, index) => (
              <li key={`${row.nom}-${index}`} className={row.code ? 'dia-status-validated' : 'dia-status-planned'}>
                <span>
                  <strong>{row.nom}</strong> <span className="inv-muted">· {row.publics}</span>
                </span>
                {row.code ? (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setCode(row.code);
                      setMode('simulate');
                    }}
                  >
                    {t(`business.tools.sims.${row.code}`)}
                  </Button>
                ) : (
                  <span className="inv-muted">{t(`business.tools.sim.reasons.${row.reason}`)}</span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function SimulatorForm({ spec, business }) {
  const { t } = useTranslation();
  const [values, setValues] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const format = useFormat(business.currency);
  if (!spec) return null;

  return (
    <form
      className="business-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        try {
          setResult(await api.post(`/fin/entreprise/simulateurs/${spec.code}`, { inputs: toInputs(spec, values, business.currency) }));
        } catch (err) {
          setError(invoicingError(t, err));
        }
      }}
    >
      <p className="inv-muted">{t(`business.tools.simHelp.${spec.code}`)}</p>
      <div className="business-form-row">
        {spec.entrees.map((input) => (
          <InputField key={input.key} id={`sim-${spec.code}-${input.key}`} input={input} currency={business.currency} value={values[input.key]} onChange={(v) => setValues((p) => ({ ...p, [input.key]: v }))} />
        ))}
      </div>
      <Button type="submit" variant="secondary">
        {t('business.tools.sim.run')}
      </Button>
      {error && <p className="form-error">{error}</p>}
      {result && (
        <div className="tools-answer" role="status">
          {result.regleNonPubliee && <Notice variant="info">{t('business.tools.sim.ruleNotPublished')}</Notice>}
          {result.baremesProvisoires && <Notice variant="info">{t('business.tools.sim.payrollProvisional')}</Notice>}
          <table className="pilot-table">
            <tbody>
              {result.outputs.map((o) => (
                <tr key={o.key}>
                  <th scope="row">{t(`business.tools.out.${o.key}`)}</th>
                  <td>{format(o.value, o.unit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="inv-muted">{t('business.tools.sim.hypothesis')}</p>
        </div>
      )}
    </form>
  );
}

// The same simulator on two or three options, side by side (15_COMPARATEURS).
function Comparator({ data, business }) {
  const { t } = useTranslation();
  const [code, setCode] = useState(data.comparateurs[0]?.code);
  const comparator = data.comparateurs.find((c) => c.code === code);
  const spec = data.simulateurs.find((s) => s.code === comparator?.simulator);
  const count = Math.max(2, comparator?.options ?? 2);
  const [values, setValues] = useState({});
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  const format = useFormat(business.currency);
  if (!comparator || (!spec && !comparator.custom)) return null;

  return (
    <>
      <label className="pilot-inline">
        {fieldLabel(t('business.tools.sim.compareChoose'))}
        <select
          id="comparator-code"
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setValues({});
            setResults(null);
          }}
        >
          {data.comparateurs.map((c) => (
            <option key={c.code} value={c.code}>
              {t(`business.tools.comparators.${c.code}`)}
            </option>
          ))}
        </select>
      </label>
      {comparator.code === 'transferChannels' ? (
        <TransferChoice />
      ) : comparator.code === 'projectModes' ? (
        <ProjectModes business={business} />
      ) : comparator.code === 'offersCompare' ? (
        <OfferCompare business={business} />
      ) : comparator.code === 'stockMethods' ? (
        <StockMethods business={business} />
      ) : comparator.code === 'stockLayouts' ? (
        <StockLayouts business={business} />
      ) : comparator.code === 'needOrientation' ? (
        <NeedOrientation business={business} />
      ) : comparator.code === 'islamicCompare' ? (
        <IslamicChoice business={business} />
      ) : comparator.code === 'publicSchemes' ? (
        <PublicSchemes business={business} />
      ) : comparator.custom ? (
        <FundingChoice business={business} />
      ) : (
      <form
        className="business-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          try {
            setResults(await Promise.all(Array.from({ length: count }, (_, i) => api.post(`/fin/entreprise/simulateurs/${spec.code}`, { inputs: toInputs(spec, values[i] ?? {}, business.currency) }))));
          } catch (err) {
            setError(invoicingError(t, err));
          }
        }}
      >
        <div className="tools-options">
          {Array.from({ length: count }, (_, i) => (
            <fieldset key={i} className="inv-lines">
              <legend>{fieldLabel(t('business.tools.sim.option', { n: i + 1 }))}</legend>
              {spec.entrees.map((input) => (
                <InputField
                  key={input.key}
                  id={`cmp-${i}-${input.key}`}
                  input={input}
                  currency={business.currency}
                  value={values[i]?.[input.key]}
                  onChange={(v) => setValues((p) => ({ ...p, [i]: { ...(p[i] ?? {}), [input.key]: v } }))}
                />
              ))}
            </fieldset>
          ))}
        </div>
        <Button type="submit" variant="secondary">
          <Scale size={16} aria-hidden="true" />
          {t('business.tools.sim.compare')}
        </Button>
        {error && <p className="form-error">{error}</p>}
        {results && (
          <div className="pilot-table-wrap">
            <table className="pilot-table">
              <thead>
                <tr>
                  <th scope="col"> </th>
                  {results.map((_, i) => (
                    <th key={i} scope="col">
                      {t('business.tools.sim.option', { n: i + 1 })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {results[0].outputs.map((o, row) => (
                  <tr key={o.key}>
                    <th scope="row">{t(`business.tools.out.${o.key}`)}</th>
                    {results.map((r, i) => (
                      <td key={i}>{format(r.outputs[row].value, r.outputs[row].unit)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {(() => {
              // R60-14: with a net cost on every option, say which one costs least — never when one of them cannot be computed.
              const costs = results.map((r) => r.outputs.find((o) => o.key === 'netCost')?.value);
              if (costs.length < 2 || costs.some((c) => c === null || c === undefined)) return null;
              return <p>{t('business.tools.sim.cheapest', { n: costs.indexOf(Math.min(...costs)) + 1 })}</p>;
            })()}
            <p className="inv-muted">{t('business.tools.sim.compareNote')}</p>
          </div>
        )}
      </form>
      )}
    </>
  );
}
