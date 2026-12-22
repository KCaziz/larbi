import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Rocket, Boxes, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate, formatRatio } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import FigureCard from '../../components/fincludia/FigureCard.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { toMinorUnits } from '../../lib/money.js';
import './Watch.css';

// R56-14 — ECR-0052 « Cockpit de la start-up », ECR-0264 « Tableau de pilotage ERP », ECR-0324 « Rapports et tendances ».
// One read, `GET /fin/entreprise/cockpit`: the figures are the ones of the dashboards, laid out for the question each public asks.
// Nothing is shown as zero when it is not known; a runway built on an old balance is suspended, not guessed.

const STATE_ICON = { up: TrendingUp, down: TrendingDown, steady: Minus };

function useCockpit(query = '') {
  return useApi(`/fin/entreprise/cockpit?${query.slice(1)}`, { keep: true });
}

/** ECR-0052: cash, runway, paying clients, milestones, hypotheses and the quality of the proof. */
export function StartupCockpit({ currency, can, run, onOpen = null }) {
  const { t, i18n } = useTranslation();
  const cockpit = useCockpit();
  if (cockpit.status === 'loading' && !cockpit.data) return <LoadingState />;
  const s = cockpit.data?.startup;
  if (!s) return null;
  const a = s.autonomie;
  const months = a.mois === null ? null : { resultat: a.mois, unite: 'mois', formule_id: 'E023', entrees_snapshot: {} };
  const warn = a.suspendue ? 'suspended' : a.sousObjectif ? 'underTarget' : null;
  const curve = s.courbe;
  const top = Math.max(1, ...curve.map((w) => Math.abs(w.solde ?? 0)));
  const createAction = () =>
    run(
      () => api.post('/fin/entreprise/plan-actions', { title: t('cockpits.startup.actionTitle', { months: a.objectifMois }), priority: 'high' }, { idempotencyKey: `cockpit-${Date.now()}` }),
      'cockpits.startup.actionCreated',
    );

  return (
    <section className="startup-validation" aria-labelledby="cockpit-startup-title">
      <h2 id="cockpit-startup-title">
        <Rocket size={18} aria-hidden="true" /> {t('cockpits.startup.title')}
      </h2>
      <p className="business-blocked-intro">{t('cockpits.startup.intro')}</p>
      {warn && (
        <p className="form-error" role="alert">
          {warn === 'suspended' ? t('cockpits.startup.suspended', { days: a.joursDepuisSolde, limit: a.seuilJours }) : t('cockpits.startup.underTarget', { months: a.mois, target: a.objectifMois })}
        </p>
      )}
      <div className="fin-figure-grid">
        <FigureCard label={t('cockpits.startup.cash')} answer={s.tresorerie} />
        <article className="fin-figure">
          <h3 className="fin-figure-label">{t('cockpits.startup.burn')}</h3>
          <p className={s.consommationMensuelle ? 'fin-figure-value' : 'fin-figure-value fin-figure-unknown'}>
            {s.consommationMensuelle ? formatAmount(i18n.language, s.consommationMensuelle, currency) : t('fincludia.notComputed')}
          </p>
        </article>
        {months ? (
          <FigureCard label={t('cockpits.startup.runway')} answer={months} />
        ) : (
          <article className="fin-figure">
            <h3 className="fin-figure-label">{t('cockpits.startup.runway')}</h3>
            <p className="fin-figure-value fin-figure-unknown">{a.suspendue ? t('cockpits.startup.runwaySuspended') : t('fincludia.notComputed')}</p>
          </article>
        )}
        <article className="fin-figure">
          <h3 className="fin-figure-label">{t('cockpits.startup.payers')}</h3>
          <p className="fin-figure-value">{s.clientsPayants}</p>
          <p className="inv-muted">{t('cockpits.startup.payersHint')}</p>
        </article>
      </div>

      {s.sansRevenus && <p className="business-empty">{t('cockpits.startup.noRevenue')}</p>}

      <h3>{t('cockpits.startup.validationTitle')}</h3>
      <ul className="business-late">
        <li>
          <span className="business-late-label">{t('cockpits.startup.milestones')}</span>
          <span className="business-late-amount">{s.jalons.total ? t('cockpits.startup.ratio', { a: s.jalons.atteints, b: s.jalons.total }) : t('cockpits.startup.none')}</span>
        </li>
        {s.jalons.prochain && (
          <li>
            <span className="business-late-label">{t('cockpits.startup.nextMilestone')}</span>
            <span className="business-late-amount">
              {s.jalons.prochain.libelle}
              {s.jalons.prochain.echeance ? ` — ${formatDate(i18n.language, s.jalons.prochain.echeance)}` : ''}
            </span>
          </li>
        )}
        <li>
          <span className="business-late-label">{t('cockpits.startup.hypotheses')}</span>
          <span className="business-late-amount">
            {s.hypotheses.total ? t('cockpits.startup.hypothesesLine', { toTest: s.hypotheses.aTester, validated: s.hypotheses.validees, total: s.hypotheses.total }) : t('cockpits.startup.none')}
          </span>
        </li>
        <li>
          <span className="business-late-label">{t('cockpits.startup.proof')}</span>
          <span className="business-late-amount">
            {s.preuves.hypothesesTestees || s.preuves.experiencesTotal
              ? t('cockpits.startup.proofLine', { withResult: s.preuves.hypothesesAvecResultat, tested: s.preuves.hypothesesTestees, numbered: s.preuves.experiencesChiffrees, experiments: s.preuves.experiencesTotal })
              : t('cockpits.startup.none')}
          </span>
        </li>
      </ul>

      <h3>{t('cockpits.startup.curveTitle')}</h3>
      {curve.length === 0 ? (
        <p className="business-empty">{t('cockpits.startup.curveEmpty')}</p>
      ) : (
        <ol className="business-late" aria-label={t('cockpits.startup.curveTitle')}>
          {curve.map((w) => (
            <li key={w.semaine}>
              <span className="business-late-label">{t('cockpits.startup.week', { n: w.semaine })}</span>
              <span className="business-late-amount" style={{ color: (w.solde ?? 0) < 0 ? 'var(--color-danger, #b3261e)' : undefined }}>
                {formatAmount(i18n.language, w.solde, currency)}
              </span>
              <span aria-hidden="true" style={{ display: 'inline-block', height: 6, width: `${Math.round((Math.abs(w.solde ?? 0) / top) * 100)}px`, background: 'currentColor', opacity: 0.35, marginInlineStart: 8, borderRadius: 3 }} />
            </li>
          ))}
        </ol>
      )}

      <div className="business-actions">
        <Button type="button" variant="secondary" onClick={() => onOpen?.('steer')} disabled={!onOpen}>
          {t('cockpits.startup.seeRunway')}
        </Button>
        {can('actions.write') && (
          <Button type="button" onClick={createAction}>
            {t('cockpits.startup.createAction')}
          </Button>
        )}
      </div>
    </section>
  );
}

/** ECR-0264: orders cycle, restocking, margin, working capital and gaps — with the sources one click away. */
export function ErpCockpit({ currency, onOpen = null }) {
  const { t, i18n } = useTranslation();
  const cockpit = useCockpit();
  if (cockpit.status === 'loading' && !cockpit.data) return <LoadingState />;
  const e = cockpit.data?.erp;
  if (!e) return null;
  const count = (group, key) => e.cycle[group][key] ?? 0;
  const salesSteps = ['draft', 'confirmed', 'partial', 'delivered'];
  const buySteps = ['draft', 'approved', 'partial', 'received'];

  return (
    <section className="startup-validation" aria-labelledby="cockpit-erp-title">
      <h2 id="cockpit-erp-title">
        <Boxes size={18} aria-hidden="true" /> {t('cockpits.erp.title')}
      </h2>
      <p className="business-blocked-intro">{t('cockpits.erp.intro')}</p>
      {e.vide ? (
        <div className="business-empty">
          <p>{t('cockpits.erp.emptyTitle')}</p>
          <ol>
            {['one', 'two', 'three'].map((k) => (
              <li key={k}>{t(`cockpits.erp.steps.${k}`)}</li>
            ))}
          </ol>
          {onOpen && (
            <Button type="button" variant="secondary" onClick={() => onOpen('stock')}>
              {t('cockpits.erp.start')}
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="fin-figure-grid">
            <FigureCard label={t('cockpits.erp.margin')} answer={e.marge} />
            <FigureCard label={t('cockpits.erp.bfr')} answer={e.bfr} />
            <FigureCard label={t('cockpits.erp.rotation')} answer={e.rotationStock} />
            <FigureCard label={t('cockpits.erp.cycle')} answer={e.cycleTresorerie} />
            <FigureCard label={t('cockpits.erp.gap')} answer={e.ecarts} />
          </div>

          <h3>{t('cockpits.erp.cycleTitle')}</h3>
          <div className="pilot-table-wrap">
            <table className="pilot-table">
              <thead>
                <tr>
                  <th>{t('cockpits.erp.flow')}</th>
                  {['draft', 'step2', 'partial', 'done'].map((c) => (
                    <th key={c}>{t(`cockpits.erp.cols.${c}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{t('cockpits.erp.sales')}</th>
                  {salesSteps.map((k) => (
                    <td key={k}>{count('ventes', k)}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">{t('cockpits.erp.purchases')}</th>
                  {buySteps.map((k) => (
                    <td key={k}>{count('achats', k)}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          <h3>{t('cockpits.erp.restockTitle')}</h3>
          {e.reappro.sousMinimum.length === 0 ? (
            <p className="inv-muted">{t(e.reappro.articles ? 'cockpits.erp.restockOk' : 'cockpits.erp.restockNone')}</p>
          ) : (
            <ul className="business-late">
              {e.reappro.sousMinimum.map((row) => (
                <li key={row.id}>
                  <span className="business-late-label">{row.nom}</span>
                  <span className="business-late-amount">{t('cockpits.erp.belowMin', { qty: row.quantite, min: row.minimum })}</span>
                </li>
              ))}
            </ul>
          )}
          {e.reappro.tauxRupture !== null && e.reappro.tauxRupture !== undefined && <p className="inv-muted">{t('cockpits.erp.stockout', { rate: formatRatio(i18n.language, e.reappro.tauxRupture / 100) })}</p>}
          <PurchaseSimulation currency={currency} onOpen={onOpen} />
        </>
      )}
      <p className="inv-muted">{t('cockpits.erp.sourcesHint', { currency })}</p>
    </section>
  );
}

/** R60-15 (ECR-0264): what a purchase does to the cash and to the working capital, before it is made. */
function PurchaseSimulation({ currency, onOpen }) {
  const { t, i18n } = useTranslation();
  const [form, setForm] = useState({ quantite: '', cout: '', delai: '' });
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const money = (v) => (v === null ? t('fincludia.notComputed') : formatAmount(i18n.language, v, currency));
  return (
    <form
      className="business-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        try {
          const cost = toMinorUnits(form.cout, currency, { allowZero: true });
          if (cost === null || cost === undefined) throw new Error('amount');
          setResult(await api.post('/fin/entreprise/cockpit/simulation-achat', { quantite: Number(form.quantite.replace(',', '.')), coutUnitaire: cost, ...(form.delai ? { delaiJours: Number(form.delai) } : {}) }));
        } catch {
          setResult(null);
          setError(t('cockpits.erp.purchase.error'));
        }
      }}
    >
      <h3>{t('cockpits.erp.purchase.title')}</h3>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('cockpits.erp.purchase.quantity'))}
          <input inputMode="decimal" value={form.quantite} onChange={set('quantite')} required />
        </label>
        <label>
          {fieldLabel(t('cockpits.erp.purchase.unitCost', { currency }))}
          <input inputMode="decimal" value={form.cout} onChange={set('cout')} required />
        </label>
        <label>
          {fieldLabel(t('cockpits.erp.purchase.days'))}
          <input type="number" min="0" max="365" value={form.delai} onChange={set('delai')} />
        </label>
      </div>
      <Button type="submit" variant="secondary">
        {t('cockpits.erp.purchase.run')}
      </Button>
      {onOpen && (
        <Button type="button" variant="ghost" onClick={() => onOpen('purchasing')}>
          {t('cockpits.erp.simulate')}
        </Button>
      )}
      {error && <p className="form-error">{error}</p>}
      {result && (
        <div className="pilot-table-wrap">
          <table className="pilot-table">
            <thead>
              <tr>
                <th scope="col"> </th>
                <th scope="col">{t('cockpits.erp.purchase.before')}</th>
                <th scope="col">{t('cockpits.erp.purchase.after')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">{t('cockpits.erp.purchase.cash')}</th>
                <td>{money(result.tresorerie.avant)}</td>
                <td>{money(result.tresorerie.apres)}</td>
              </tr>
              <tr>
                <th scope="row">{t('cockpits.erp.purchase.workingCapital')}</th>
                <td>{money(result.bfr.avant)}</td>
                <td>{money(result.bfr.apres)}</td>
              </tr>
            </tbody>
          </table>
          <p className="inv-muted">
            {t('cockpits.erp.purchase.amount', { amount: money(result.montant) })}
            {result.echeance && ` ${t('cockpits.erp.purchase.due', { date: formatDate(i18n.language, result.echeance), cash: money(result.tresorerie.apresEcheance) })}`}
          </p>
          <p className="inv-muted">{t('cockpits.erp.purchase.rule')}</p>
        </div>
      )}
    </form>
  );
}

/** ECR-0324: period N, N-1 and the budget, with the progress state of each line. */
export function TrendsSection({ currency }) {
  const { t, i18n } = useTranslation();
  const [range, setRange] = useState({ from: '', to: '' });
  const query = range.from && range.to ? `?from=${range.from}&to=${range.to}` : '';
  const cockpit = useCockpit(query);
  if (cockpit.status === 'loading' && !cockpit.data) return <LoadingState />;
  const d = cockpit.data?.tendances;
  if (!d) return null;
  const set = (key) => (event) => setRange((r) => ({ ...r, [key]: event.target.value }));

  return (
    <section className="startup-validation" aria-labelledby="trends-title">
      <h2 id="trends-title">
        <TrendingUp size={18} aria-hidden="true" /> {t('cockpits.trends.title')}
      </h2>
      <p className="business-blocked-intro">{t('cockpits.trends.intro')}</p>
      <div className="business-actions">
        <label>
          {t('cockpits.trends.from')}
          <input type="date" value={range.from} onChange={set('from')} />
        </label>
        <label>
          {t('cockpits.trends.to')}
          <input type="date" value={range.to} onChange={set('to')} />
        </label>
      </div>
      <p className="inv-muted">
        {t('cockpits.trends.periods', { n: `${formatDate(i18n.language, d.periode.du)} → ${formatDate(i18n.language, d.periode.au)}`, n1: `${formatDate(i18n.language, d.precedente.du)} → ${formatDate(i18n.language, d.precedente.au)}` })}
      </p>
      <div className="pilot-table-wrap">
        <table className="pilot-table">
          <thead>
            <tr>
              {['line', 'n', 'n1', 'variation', 'budget', 'gap'].map((c) => (
                <th key={c}>{t(`cockpits.trends.cols.${c}`)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {d.lignes.map((row) => {
              const Icon = row.etat ? STATE_ICON[row.etat] : null;
              return (
                <tr key={row.cle}>
                  <th scope="row">{t(`cockpits.trends.lines.${row.cle}`)}</th>
                  <td>{row.n === null ? t('fincludia.notComputed') : formatAmount(i18n.language, row.n, currency)}</td>
                  <td>{row.n1 === null ? t('fincludia.notComputed') : formatAmount(i18n.language, row.n1, currency)}</td>
                  <td>
                    {row.variation === null ? (
                      '—'
                    ) : (
                      <span>
                        {Icon && <Icon size={14} aria-hidden="true" />} {formatRatio(i18n.language, row.variation)} <span className="inv-muted">({t(`cockpits.trends.state.${row.etat}`)})</span>
                      </span>
                    )}
                  </td>
                  <td>{row.budget === undefined ? '' : row.budget === null ? t('cockpits.trends.noBudget') : formatAmount(i18n.language, row.budget, currency)}</td>
                  <td>{row.ecartBudget === undefined || row.ecartBudget === null ? '' : `${formatAmount(i18n.language, row.ecartBudget, currency)} (${t(`cockpits.trends.budgetState.${row.etatBudget}`)})`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {d.mensuel?.length > 0 && (
        <>
          <h3>{t('cockpits.trends.monthly.title')}</h3>
          <div className="pilot-table-wrap">
            <table className="pilot-table">
              <thead>
                <tr>
                  <th>{t('cockpits.trends.monthly.month')}</th>
                  {['encaissements', 'decaissements', 'tresorerie'].map((k) => (
                    <th key={k}>{t(`cockpits.trends.lines.${k}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.mensuel.map((m) => (
                  <tr key={m.mois}>
                    <th scope="row">{m.mois}</th>
                    {['encaissements', 'decaissements', 'tresorerie'].map((k) => (
                      <td key={k}>{m[k] === null ? t('fincludia.notComputed') : formatAmount(i18n.language, m[k], currency)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="inv-muted">{t('cockpits.trends.cashBasis')}</p>
    </section>
  );
}
