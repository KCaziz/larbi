import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, BarChart3, Download, Gauge, Lightbulb, Plus, Wrench, Zap } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { currentOrganisation, newIdempotencyKey } from '../../lib/organisation.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import { toMinorUnits, fromMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import ProductionMeasure from './ProductionMeasures.jsx';

// Lot P, 2nd part (2026-12-06, public_cible 07_PMI): the month of the plant — capacity (ECR-0114/0236),
// stops and maintenance (ECR-0240), non-quality (ECR-0116), material variances (ECR-0118), industrial
// margin (ECR-0119), energy (ECR-0126), investments (ECR-0240) and the consolidated view (ECR-0241).
// Every figure is the server's; this page lays them out and asks for the few the plant types itself.

const num = (value) => Number(String(value).replace(',', '.'));
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const iso = (date) => new Date(`${date}T08:00:00.000Z`).toISOString();
const thisMonth = () => new Date().toISOString().slice(0, 7);
const optionalLabel = (t, key) => fieldLabel(`${t(key)} (${t('business.prod.optional')})`);
const PROD = '/fin/entreprise/production';

function useFormat() {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  return {
    lang,
    n: (v, digits = 2) => (v === null || v === undefined ? '—' : new Intl.NumberFormat(lang, { maximumFractionDigits: digits }).format(v)),
    p: (v) => (v === null || v === undefined ? '—' : `${new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(v)} %`),
  };
}

export function SteeringPart({ currency, canWrite, showValues, run }) {
  const { t, i18n } = useTranslation();
  const [month, setMonth] = useState(thisMonth());
  const [basis, setBasis] = useState('reel');
  const steering = useApi(`${PROD}/pilotage?mois=${month}${showValues ? `&cout=${basis}` : ''}`, { keep: true });
  const data = steering.data;
  const after = async (action, okKey) => {
    const ok = await run(action, okKey);
    if (ok) steering.reload();
    return ok;
  };
  const money = (value) => (value === null || value === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, value, currency));
  if (!data) return steering.status === 'loading' ? <LoadingState /> : null;
  const props = { data, month, canWrite, showValues, after, money, currency };
  return (
    <>
      <section aria-labelledby="steer-month">
        <h2 id="steer-month">
          <BarChart3 size={18} aria-hidden="true" /> {t('business.prod.steer.title')}
        </h2>
        <p className="business-blocked-intro">{t('business.prod.steer.intro')}</p>
        <label className="steer-month">
          {fieldLabel(t('business.prod.steer.month'))}
          <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </label>
        {showValues && <Consolidated {...props} />}
      </section>
      <CapacityPart {...props} />
      <MaintenancePart {...props} />
      {showValues && (
        <>
          <NonQualityPart {...props} />
          <VariancesPart {...props} />
          <MarginPart {...props} basis={basis} setBasis={setBasis} />
          <EnergyPart {...props} />
          <ProjectsPart {...props} />
        </>
      )}
    </>
  );
}

// R60-53 (MES-0414, ECR-0238): the stock turnover and days of stock of the month, on the industrial stock screen —
// the same figures as the consolidated steering (cost of sales ÷ average stock; average stock ÷ cost of sales × days).
export function StockTurnLine() {
  const { t } = useTranslation();
  const { n } = useFormat();
  const month = new Date().toISOString().slice(0, 7);
  const steering = useApi(`${PROD}/pilotage?mois=${month}`);
  const c = steering.data?.consolide;
  if (!c) return null;
  const missing = t('fincludia.notComputed');
  return (
    <p className="inv-muted inv-note" data-measure="rotationStock">
      {t('business.prod.steer.kpi.stockTurn')} : {c.rotationStock === null ? missing : n(c.rotationStock)} · {t('business.prod.steer.kpi.stockDays')} :{' '}
      {c.joursDeStock === null || c.joursDeStock === undefined ? missing : t('business.prod.steer.days', { count: c.joursDeStock })} · {t('business.prod.steer.stockTurnMonth', { month })}
    </p>
  );
}

// ---- ECR-0241: the month in one view -------------------------------------------------------------

function Consolidated({ data, money }) {
  const { t } = useTranslation();
  const { n, p } = useFormat();
  const c = data.consolide;
  const days = (v) => (v === null || v === undefined ? '—' : t('business.prod.steer.days', { count: v }));
  const tiles = [
    ['margin', money(c.margeIndustrielle), c.margeIndustrielle !== null && c.margeIndustrielle < 0],
    ['sales', money(c.ventesNettes)],
    ['capacityUse', p(c.utilisationCapacite)],
    ['oee', p(c.efficaciteGlobale)],
    ['scrapRate', p(c.tauxRebut)],
    ['unitMaterial', money(c.coutMatiereUnitaire)],
    ['stdVariance', money(c.ecartCoutStandard), c.ecartCoutStandard > 0],
    ['stockTurn', n(c.rotationStock)],
    ['stockDays', days(c.joursDeStock)],
    ['dso', days(c.delaiClients)],
    ['dpo', days(c.delaiFournisseurs)],
    ['ccc', days(c.cycleConversion)],
    ['bfr', money(c.bfr)],
    ['projects', t('business.prod.steer.projectsOf', { count: c.projets.nombre, budget: money(c.projets.budget) })],
  ];
  return (
    <>
      <h3>{t('business.prod.steer.consolidated')}</h3>
      <ul className="prod-kpis steer-kpis">
        {tiles.map(([key, value, alert]) => (
          <li key={key} className={alert ? 'is-alert' : ''}>
            <span>{t(`business.prod.steer.kpi.${key}`)}</span>
            <strong>{value}</strong>
          </li>
        ))}
      </ul>
      <ProductionMeasure id="materialYield" label={t('prodMeasures.materialYield')} answer={data.mesures?.rendementMatiere} />
      <ProductionMeasure id="executionDelay" label={t('prodMeasures.executionDelay')} answer={data.mesures?.retardExecution} />
      <p className="fin-hint">{t('business.prod.steer.netCashNotComputed')}</p>
    </>
  );
}

// ---- ECR-0114 / ECR-0236: capacity ---------------------------------------------------------------

async function downloadCsv(month, onFail) {
  try {
    const organisation = currentOrganisation();
    const response = await fetch(`${import.meta.env.VITE_API_URL || '/api'}${PROD}/capacite.csv?mois=${month}`, { credentials: 'include', cache: 'no-store', headers: organisation ? { 'X-Organisation': organisation } : {} });
    if (!response.ok) throw new Error(String(response.status));
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = `capacite-${month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  } catch {
    onFail();
  }
}

function CapacityPart({ data, month, canWrite, after }) {
  const { t } = useTranslation();
  const { n, p } = useFormat();
  const rows = data.capacite;
  return (
    <section aria-labelledby="steer-capacity">
      <h2 id="steer-capacity">
        <Gauge size={18} aria-hidden="true" /> {t('business.prod.steer.capacity.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.prod.steer.capacity.intro')}</p>
      <ProductionMeasure id="executionDelay" label={t('prodMeasures.executionDelay')} answer={data.mesures?.retardExecution} />
      {rows.length === 0 ? (
        <p className="business-empty">{t('business.prod.steer.capacity.empty')}</p>
      ) : (
        <>
          <div className="pilot-table-wrap">
            <table className="pilot-table">
              <caption className="sr-only">{t('business.prod.steer.capacity.title')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('business.prod.steer.capacity.line')}</th>
                  <th scope="col">{t('business.prod.steer.capacity.available')}</th>
                  <th scope="col">{t('business.prod.steer.capacity.plannedStops')}</th>
                  <th scope="col">{t('business.prod.steer.capacity.breakdowns')}</th>
                  <th scope="col">{t('business.prod.steer.capacity.used')}</th>
                  <th scope="col">{t('business.prod.steer.capacity.projected')}</th>
                  <th scope="col">{t('business.prod.steer.capacity.free')}</th>
                  <th scope="col">{t('business.prod.steer.capacity.utilisation')}</th>
                  <th scope="col">{t('business.prod.steer.capacity.load')}</th>
                  <th scope="col">{t('business.prod.steer.capacity.availability')}</th>
                  <th scope="col">{t('business.prod.steer.capacity.oee')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.siteId} className={r.sature ? 'is-alert' : ''}>
                    <th scope="row">
                      {r.nom}
                      {r.goulot && <span className="steer-tag">{t('business.prod.steer.capacity.bottleneck')}</span>}
                      {r.sature && (
                        <span className="steer-tag is-alert">
                          <AlertTriangle size={12} aria-hidden="true" /> {t('business.prod.steer.capacity.saturated')}
                        </span>
                      )}
                    </th>
                    <td>{r.heuresDisponibles === null ? <span className="inv-muted">{t('business.prod.steer.capacity.toType')}</span> : n(r.heuresDisponibles)}</td>
                    <td>{n(r.arretsPlanifies)}</td>
                    <td>{n(r.arretsNonPlanifies)}</td>
                    <td>{n(r.heuresUtilisees)}</td>
                    <td>{n(r.chargeProjetee)}</td>
                    <td>{n(r.capaciteLibre)}</td>
                    <td>{p(r.tauxUtilisation)}</td>
                    <td>{p(r.tauxCharge)}</td>
                    <td>{p(r.disponibilite)}</td>
                    <td>{p(r.efficaciteGlobale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="fin-hint">{t('business.prod.steer.capacity.oeeHint')}</p>
          <Button type="button" variant="ghost" onClick={() => downloadCsv(month, () => window.alert(t('business.prod.steer.exportFailed')))}>
            <Download size={16} aria-hidden="true" /> {t('business.prod.steer.capacity.export')}
          </Button>
          {canWrite && <HoursForm rows={rows} month={month} after={after} />}
          <TeamSimulation rows={rows} month={month} />
        </>
      )}
    </section>
  );
}

function HoursForm({ rows, month, after }) {
  const { t } = useTranslation();
  const [siteId, setSiteId] = useState('');
  const [hours, setHours] = useState('');
  const row = rows.find((r) => r.siteId === siteId);
  return (
    <form
      className="business-form"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await after(() => api.put(`${PROD}/capacite`, { siteId, month, availableHours: num(hours) }), 'business.prod.steer.capacity.saved')) setHours('');
      }}
    >
      <h3>{t('business.prod.steer.capacity.setHours')}</h3>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.prod.steer.capacity.line'))}
          <select
            id="steer-hours-site"
            value={siteId}
            onChange={(e) => {
              setSiteId(e.target.value);
              const chosen = rows.find((r) => r.siteId === e.target.value);
              setHours(chosen?.heuresDisponibles ?? chosen?.heuresProposees ?? '');
            }}
            required
          >
            <option value="">{t('business.prod.choose')}</option>
            {rows.map((r) => (
              <option key={r.siteId} value={r.siteId}>
                {r.nom}
              </option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(t('business.prod.steer.capacity.available'))}
          <input id="steer-hours" type="number" min="0" max="744" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} required />
        </label>
      </div>
      {row && row.heuresDisponibles === null && row.heuresProposees !== null && <p className="fin-hint">{t('business.prod.steer.capacity.proposal', { hours: row.heuresProposees, days: 22 })}</p>}
      <Button type="submit" variant="secondary">
        {t('business.prod.steer.save')}
      </Button>
    </form>
  );
}

function TeamSimulation({ rows, month }) {
  const { t } = useTranslation();
  const { n, p } = useFormat();
  const [siteId, setSiteId] = useState('');
  const [hours, setHours] = useState('');
  const [result, setResult] = useState(null);
  const [failed, setFailed] = useState(false);
  return (
    <details className="trade-details">
      <summary>{t('business.prod.steer.capacity.simulate')}</summary>
      <form
        className="business-form"
        onSubmit={async (event) => {
          event.preventDefault();
          setFailed(false);
          try {
            setResult(await api.get(`${PROD}/simulations/capacite?mois=${month}&siteId=${siteId}&heures=${num(hours)}`));
          } catch {
            setFailed(true);
          }
        }}
      >
        <p className="fin-hint">{t('business.prod.steer.capacity.simulateHint')}</p>
        <div className="business-form-row">
          <label>
            {fieldLabel(t('business.prod.steer.capacity.line'))}
            <select value={siteId} onChange={(e) => setSiteId(e.target.value)} required>
              <option value="">{t('business.prod.choose')}</option>
              {rows.map((r) => (
                <option key={r.siteId} value={r.siteId}>
                  {r.nom}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(t('business.prod.steer.capacity.hoursTested'))}
            <input type="number" min="0" max="100000" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} required />
          </label>
        </div>
        <Button type="submit" variant="ghost">
          {t('business.prod.steer.compute')}
        </Button>
        {failed && <p className="form-error">{t('business.prod.steer.simulationFailed')}</p>}
        {result?.actuel && result?.simule && (
          <table className="pilot-table steer-compare">
            <thead>
              <tr>
                <th scope="col" />
                <th scope="col">{t('business.prod.steer.now')}</th>
                <th scope="col">{t('business.prod.steer.tested')}</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['available', n(result.actuel.heuresDisponibles), n(result.simule.heuresDisponibles)],
                ['free', n(result.actuel.capaciteLibre), n(result.simule.capaciteLibre)],
                ['utilisation', p(result.actuel.tauxUtilisation), p(result.simule.tauxUtilisation)],
                ['load', p(result.actuel.tauxCharge), p(result.simule.tauxCharge)],
              ].map(([key, a, b]) => (
                <tr key={key}>
                  <th scope="row">{t(`business.prod.steer.capacity.${key}`)}</th>
                  <td>{a}</td>
                  <td>{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </form>
    </details>
  );
}

// ---- ECR-0236 / ECR-0240: stops and maintenance ---------------------------------------------------

function MaintenancePart({ data, canWrite, showValues, after, money, currency }) {
  const { t } = useTranslation();
  const { n, lang } = useFormat();
  const m = data.maintenance;
  const sites = data.capacite;
  const kinds = data.references.naturesArret;
  const empty = { siteId: '', occurredAt: today(), hours: '', kind: 'panne', partsCost: '', labourCost: '', contractorCost: '', note: '' };
  const [form, setForm] = useState(empty);
  const [key, setKey] = useState(newIdempotencyKey());
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const cost = (field) => (form[field] === '' ? {} : { [field]: toMinorUnits(form[field], currency, { allowZero: true }) });
  return (
    <section aria-labelledby="steer-maintenance">
      <h2 id="steer-maintenance">
        <Wrench size={18} aria-hidden="true" /> {t('business.prod.steer.maintenance.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.prod.steer.maintenance.intro')}</p>
      {m.arrets.length === 0 ? (
        <p className="business-empty">{t('business.prod.steer.maintenance.empty')}</p>
      ) : (
        <>
          <p>{showValues && m.total.cout !== null ? t('business.prod.steer.maintenance.totalWithCost', { hours: n(m.total.heuresArret), cost: money(m.total.cout) }) : t('business.prod.steer.maintenance.total', { hours: n(m.total.heuresArret) })}</p>
          <ul className="inv-line-list">
            {m.arrets.map((a) => (
              <li key={a.id}>
                <span>
                  {formatDate(lang, a.date)} · {a.site}
                </span>
                <span className="inv-muted">
                  {t(`business.prod.steer.kinds.${a.nature}`)} · {t('business.prod.steer.maintenance.hoursOf', { hours: n(a.heures) })} · {a.planifie ? t('business.prod.steer.maintenance.planned') : t('business.prod.steer.maintenance.unplanned')}
                </span>
                {showValues && <span>{a.cout === null ? '' : money(a.cout)}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
      {canWrite && sites.length > 0 && (
        <form
          className="business-form"
          onSubmit={async (event) => {
            event.preventDefault();
            const body = { siteId: form.siteId, occurredAt: iso(form.occurredAt), hours: num(form.hours), kind: form.kind, ...(showValues ? { ...cost('partsCost'), ...cost('labourCost'), ...cost('contractorCost') } : {}), ...(form.note.trim() ? { note: form.note.trim() } : {}) };
            if (await after(() => api.post(`${PROD}/arrets`, body, { idempotencyKey: key }), 'business.prod.steer.maintenance.recorded')) {
              setForm(empty);
              setKey(newIdempotencyKey());
            }
          }}
        >
          <h3>{t('business.prod.steer.maintenance.add')}</h3>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('business.prod.steer.capacity.line'))}
              <select id="steer-stop-site" value={form.siteId} onChange={set('siteId')} required>
                <option value="">{t('business.prod.choose')}</option>
                {sites.map((s) => (
                  <option key={s.siteId} value={s.siteId}>
                    {s.nom}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('business.prod.steer.maintenance.kind'))}
              <select value={form.kind} onChange={set('kind')}>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {t(`business.prod.steer.kinds.${k}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('business.prod.steer.maintenance.date'))}
              <DateInput value={form.occurredAt} onChange={set('occurredAt')} required />
            </label>
            <label>
              {fieldLabel(t('business.prod.steer.maintenance.hours'))}
              <input id="steer-stop-hours" type="number" min="0.1" max="744" step="0.1" value={form.hours} onChange={set('hours')} required />
            </label>
          </div>
          <p className="fin-hint">{data.references.arretsPlanifies.includes(form.kind) ? t('business.prod.steer.maintenance.isPlanned') : t('business.prod.steer.maintenance.isUnplanned')}</p>
          {showValues && (
            <div className="business-form-row">
              <AmountField id="steer-parts" label={t('business.prod.steer.maintenance.parts')} currency={currency} value={form.partsCost} onChange={(v) => setForm((f) => ({ ...f, partsCost: v }))} />
              <AmountField id="steer-labour" label={t('business.prod.steer.maintenance.labour')} currency={currency} value={form.labourCost} onChange={(v) => setForm((f) => ({ ...f, labourCost: v }))} />
              <AmountField id="steer-contractor" label={t('business.prod.steer.maintenance.contractor')} currency={currency} value={form.contractorCost} onChange={(v) => setForm((f) => ({ ...f, contractorCost: v }))} />
            </div>
          )}
          <label>
            {optionalLabel(t, 'business.prod.steer.note')}
            <input type="text" maxLength={300} value={form.note} onChange={set('note')} />
          </label>
          <Button type="submit" variant="secondary">
            <Plus size={16} aria-hidden="true" /> {t('business.prod.steer.maintenance.save')}
          </Button>
        </form>
      )}
    </section>
  );
}

// ---- ECR-0116: non-quality -----------------------------------------------------------------------

function NonQualityPart({ data, month, canWrite, after, money, currency }) {
  const { t } = useTranslation();
  const { n } = useFormat();
  const q = data.nonQualite;
  const minor = (v) => (v === null || v === undefined ? '' : fromMinorUnits(v, currency));
  const [form, setForm] = useState(null);
  const [reduction, setReduction] = useState('20');
  const [saving, setSaving] = useState(null);
  const start = () => setForm({ scrapCost: minor(q.saisie?.scrapCost), reworkHours: q.saisie?.reworkHours ?? '', hourlyCost: minor(q.saisie?.hourlyCost), claimsCost: minor(q.saisie?.claimsCost), qualityBudget: minor(q.saisie?.qualityBudget) });
  const amount = (v) => (v === '' ? null : toMinorUnits(v, currency, { allowZero: true }));
  return (
    <section aria-labelledby="steer-nq">
      <h2 id="steer-nq">
        <AlertTriangle size={18} aria-hidden="true" /> {t('business.prod.steer.nq.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.prod.steer.nq.intro')}</p>
      <ProductionMeasure id="materialYield" label={t('prodMeasures.materialYield')} answer={data.mesures?.rendementMatiere} />
      <ul className="prod-kpis">
        <li>
          <span>{q.sourceRebut === 'saisi' ? t('business.prod.steer.nq.scrapTyped') : t('business.prod.steer.nq.scrap')}</span>
          <strong>{money(q.rebutValorise)}</strong>
        </li>
        <li>
          <span>{t('business.prod.steer.nq.rework')}</span>
          <strong>{money(q.retouches)}</strong>
        </li>
        <li>
          <span>{t('business.prod.steer.nq.claims')}</span>
          <strong>{money(q.reclamations)}</strong>
        </li>
        <li className={q.depasseBudget ? 'is-alert' : ''}>
          <span>{t('business.prod.steer.nq.total')}</span>
          <strong>{money(q.total)}</strong>
        </li>
        <li>
          <span>{t('business.prod.steer.nq.perGood')}</span>
          <strong>{money(q.coutParProduitBon)}</strong>
        </li>
      </ul>
      {q.depasseBudget && <p className="form-error">{t('business.prod.steer.nq.overBudget', { budget: money(q.budget) })}</p>}
      {q.partiel && <p className="fin-hint">{t('business.prod.steer.nq.partial')}</p>}
      {q.parProduit.length > 0 && (
        <ul className="inv-line-list">
          {q.parProduit.map((r) => (
            <li key={r.productId}>
              <span>{r.produit}</span>
              <span className="inv-muted">{t('business.prod.steer.nq.productLine', { scrap: n(r.rebuts, 3), rate: r.tauxRebut ?? '—' })}</span>
              <span>{money(r.rebutValorise)}</span>
            </li>
          ))}
        </ul>
      )}
      {canWrite && !form && (
        <Button type="button" variant="ghost" onClick={start}>
          {t('business.prod.steer.nq.edit')}
        </Button>
      )}
      {form && (
        <form
          className="business-form"
          onSubmit={async (event) => {
            event.preventDefault();
            const body = { month, scrapCost: amount(form.scrapCost), reworkHours: form.reworkHours === '' ? null : num(form.reworkHours), hourlyCost: amount(form.hourlyCost), claimsCost: amount(form.claimsCost), qualityBudget: amount(form.qualityBudget) };
            if (await after(() => api.put(`${PROD}/non-qualite`, body), 'business.prod.steer.nq.saved')) setForm(null);
          }}
        >
          <div className="business-form-row">
            <label>
              {optionalLabel(t, 'business.prod.steer.nq.reworkHours')}
              <input id="steer-rework-hours" type="number" min="0" step="0.1" value={form.reworkHours} onChange={(e) => setForm((f) => ({ ...f, reworkHours: e.target.value }))} />
            </label>
            <AmountField id="steer-hourly" label={t('business.prod.steer.nq.hourlyCost')} currency={currency} value={form.hourlyCost} onChange={(v) => setForm((f) => ({ ...f, hourlyCost: v }))} />
            <AmountField id="steer-claims" label={t('business.prod.steer.nq.claims')} currency={currency} value={form.claimsCost} onChange={(v) => setForm((f) => ({ ...f, claimsCost: v }))} />
          </div>
          <div className="business-form-row">
            <AmountField id="steer-budget" label={t('business.prod.steer.nq.budget')} currency={currency} value={form.qualityBudget} onChange={(v) => setForm((f) => ({ ...f, qualityBudget: v }))} />
            <AmountField id="steer-scrap-typed" label={t('business.prod.steer.nq.scrapOverride')} currency={currency} value={form.scrapCost} onChange={(v) => setForm((f) => ({ ...f, scrapCost: v }))} hint={t('business.prod.steer.nq.scrapOverrideHint')} />
          </div>
          <div className="business-form-actions">
            <Button type="submit" variant="secondary">
              {t('business.prod.steer.save')}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setForm(null)}>
              {t('business.prod.sites.close')}
            </Button>
          </div>
        </form>
      )}
      <details className="trade-details">
        <summary>{t('business.prod.steer.nq.simulate')}</summary>
        <form
          className="business-form"
          onSubmit={async (event) => {
            event.preventDefault();
            try {
              setSaving((await api.get(`${PROD}/simulations/non-qualite?mois=${month}&reduction=${num(reduction)}`)).economie);
            } catch {
              setSaving(undefined);
            }
          }}
        >
          <label>
            {fieldLabel(t('business.prod.steer.nq.reduction'))}
            <input type="number" min="0" max="100" step="1" value={reduction} onChange={(e) => setReduction(e.target.value)} required />
          </label>
          <Button type="submit" variant="ghost">
            {t('business.prod.steer.compute')}
          </Button>
          {saving !== null && <p>{t('business.prod.steer.nq.saving', { amount: money(saving) })}</p>}
        </form>
      </details>
    </section>
  );
}

// ---- ECR-0118: material variances ------------------------------------------------------------------

function VariancesPart({ data, money }) {
  const { t } = useTranslation();
  const e = data.ecarts;
  const Table = ({ rows, caption }) => (
    <div className="pilot-table-wrap">
      <table className="pilot-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{caption}</th>
            <th scope="col">{t('business.prod.steer.var.quantity')}</th>
            <th scope="col">{t('business.prod.steer.var.price')}</th>
            <th scope="col">{t('business.prod.steer.var.total')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row">{r.nom}</th>
              <td>{money(r.effetQuantite)}</td>
              <td>{money(r.effetPrix)}</td>
              <td className={r.total > 0 ? 'steer-unfavourable' : ''}>{money(r.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <section aria-labelledby="steer-var">
      <h2 id="steer-var">
        <BarChart3 size={18} aria-hidden="true" /> {t('business.prod.steer.var.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.prod.steer.var.intro')}</p>
      {e.total === null ? (
        <p className="business-empty">{e.ordres === 0 ? t('business.prod.steer.var.noOrder') : t('business.prod.steer.var.noStandard')}</p>
      ) : (
        <>
          <p>{t('business.prod.steer.var.totalOf', { quantity: money(e.total.effetQuantite), price: money(e.total.effetPrix), total: money(e.total.total) })}</p>
          <Table rows={e.parProduit} caption={t('business.prod.steer.var.byProduct')} />
          <Table rows={e.parAtelier} caption={t('business.prod.steer.var.byWorkshop')} />
          <p className="fin-hint">{t('business.prod.steer.var.sign')}</p>
        </>
      )}
      {e.composantsSansStandard > 0 && <p className="fin-hint">{t('business.prod.steer.var.withoutStandard', { count: e.composantsSansStandard })}</p>}
    </section>
  );
}

// ---- ECR-0119: industrial margin --------------------------------------------------------------------

function MarginPart({ data, month, money, basis, setBasis }) {
  const { t } = useTranslation();
  const { n, p } = useFormat();
  const m = data.marge;
  const [variation, setVariation] = useState('5');
  const [sim, setSim] = useState(null);
  return (
    <section aria-labelledby="steer-margin">
      <h2 id="steer-margin">
        <BarChart3 size={18} aria-hidden="true" /> {t('business.prod.steer.margin.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.prod.steer.margin.intro')}</p>
      <div className="inv-filters" role="group" aria-label={t('business.prod.steer.margin.basis')}>
        {['reel', 'standard'].map((key) => (
          <button key={key} type="button" className={`inv-filter${basis === key ? ' is-on' : ''}`} aria-pressed={basis === key} onClick={() => setBasis(key)}>
            {t(`business.prod.steer.margin.bases.${key}`)}
          </button>
        ))}
      </div>
      {m.produits.length === 0 ? (
        <p className="business-empty">{t('business.prod.steer.margin.empty')}</p>
      ) : (
        <>
          <div className="pilot-table-wrap">
            <table className="pilot-table">
              <caption className="sr-only">{t('business.prod.steer.margin.title')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('business.prod.steer.margin.product')}</th>
                  <th scope="col">{t('business.prod.steer.margin.qty')}</th>
                  <th scope="col">{t('business.prod.steer.margin.sales')}</th>
                  <th scope="col">{t('business.prod.steer.margin.cost')}</th>
                  <th scope="col">{t('business.prod.steer.margin.margin')}</th>
                  <th scope="col">{t('business.prod.steer.margin.rate')}</th>
                </tr>
              </thead>
              <tbody>
                {m.produits.map((r) => (
                  <tr key={r.productId} className={r.deficitaire ? 'is-alert' : ''}>
                    <th scope="row">
                      {r.produit}
                      {r.provisoire && <span className="steer-tag">{t('business.prod.steer.margin.provisional')}</span>}
                      {r.deficitaire && <span className="steer-tag is-alert">{t('business.prod.steer.margin.loss')}</span>}
                    </th>
                    <td>{n(r.quantite, 3)}</td>
                    <td>{money(r.ventesNettes)}</td>
                    <td>{money(r.coutDesVentes)}</td>
                    <td>{money(r.marge)}</td>
                    <td>{p(r.tauxMarge)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {m.total?.provisoire && <p className="fin-hint">{t('business.prod.steer.margin.provisionalHint')}</p>}
          {m.concentration !== null && m.concentration >= 50 && m.produits.length > 1 && <p className="fin-hint">{t('business.prod.steer.margin.concentration', { share: p(m.concentration) })}</p>}
          <details className="trade-details">
            <summary>{t('business.prod.steer.margin.simulate')}</summary>
            <form
              className="business-form"
              onSubmit={async (event) => {
                event.preventDefault();
                try {
                  setSim(await api.get(`${PROD}/simulations/prix?mois=${month}&variation=${num(variation)}&cout=${basis}`));
                } catch {
                  setSim(null);
                }
              }}
            >
              <label>
                {fieldLabel(t('business.prod.steer.margin.variation'))}
                <input type="number" min="-100" max="1000" step="0.5" value={variation} onChange={(e) => setVariation(e.target.value)} required />
              </label>
              <Button type="submit" variant="ghost">
                {t('business.prod.steer.compute')}
              </Button>
              {sim?.simule?.total && <p>{t('business.prod.steer.margin.simResult', { before: money(sim.actuel.total.marge), after: money(sim.simule.total.marge) })}</p>}
              <p className="fin-hint">{t('business.prod.steer.margin.simHint')}</p>
            </form>
          </details>
        </>
      )}
    </section>
  );
}

// ---- ECR-0126: energy ---------------------------------------------------------------------------------

function EnergyPart({ data, month, canWrite, after, money, currency }) {
  const { t } = useTranslation();
  const { n } = useFormat();
  const e = data.energie;
  const scopes = data.capacite;
  const [form, setForm] = useState({ siteId: '', kwh: '', unitPrice: '' });
  const [sim, setSim] = useState({ economie: '10', capex: '', result: null });
  return (
    <section aria-labelledby="steer-energy">
      <h2 id="steer-energy">
        <Zap size={18} aria-hidden="true" /> {t('business.prod.steer.energy.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.prod.steer.energy.intro')}</p>
      {e.total === null ? (
        <p className="business-empty">{t('business.prod.steer.energy.empty')}</p>
      ) : (
        <>
          <ul className="prod-kpis">
            <li>
              <span>{t('business.prod.steer.energy.kwh')}</span>
              <strong>{n(e.total.kwh)}</strong>
            </li>
            <li>
              <span>{t('business.prod.steer.energy.cost')}</span>
              <strong>{money(e.total.cout)}</strong>
            </li>
            <li>
              <span>{t('business.prod.steer.energy.perUnit')}</span>
              <strong>{money(e.total.coutParUnite)}</strong>
            </li>
            <li className={e.moisPrecedent.ecart > 0 ? 'is-alert' : ''}>
              <span>{t('business.prod.steer.energy.vsPrevious')}</span>
              <strong>{e.moisPrecedent.ecart === null ? t('fincludia.notComputed') : money(e.moisPrecedent.ecart)}</strong>
            </li>
          </ul>
          {e.total.production === 0 && <p className="fin-hint">{t('business.prod.steer.energy.noProduction')}</p>}
          <ul className="inv-line-list">
            {e.releves.map((r) => (
              <li key={r.id}>
                <span>{r.site ?? t('business.prod.steer.energy.wholePlant')}</span>
                <span className="inv-muted">{t('business.prod.steer.energy.readingOf', { kwh: n(r.kwh), perUnit: r.kwhParUnite === null ? '—' : n(r.kwhParUnite, 3) })}</span>
                <span>{money(r.cout)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {canWrite && (
        <form
          className="business-form"
          onSubmit={async (event) => {
            event.preventDefault();
            const body = { month, siteId: form.siteId || null, kwh: num(form.kwh), unitPrice: toMinorUnits(form.unitPrice, currency, { allowZero: true }) };
            if (await after(() => api.put(`${PROD}/energie`, body), 'business.prod.steer.energy.saved')) setForm({ siteId: '', kwh: '', unitPrice: '' });
          }}
        >
          <h3>{t('business.prod.steer.energy.add')}</h3>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('business.prod.steer.energy.scope'))}
              <select value={form.siteId} onChange={(ev) => setForm((f) => ({ ...f, siteId: ev.target.value }))}>
                <option value="">{t('business.prod.steer.energy.wholePlant')}</option>
                {scopes.map((s) => (
                  <option key={s.siteId} value={s.siteId}>
                    {s.nom}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('business.prod.steer.energy.kwh'))}
              <input id="steer-kwh" type="number" min="0" step="1" value={form.kwh} onChange={(ev) => setForm((f) => ({ ...f, kwh: ev.target.value }))} required />
            </label>
            <AmountField id="steer-kwh-price" label={t('business.prod.steer.energy.price')} currency={currency} value={form.unitPrice} onChange={(v) => setForm((f) => ({ ...f, unitPrice: v }))} required />
          </div>
          <p className="fin-hint">{t('business.prod.steer.energy.replaces')}</p>
          <Button type="submit" variant="secondary">
            {t('business.prod.steer.save')}
          </Button>
        </form>
      )}
      <details className="trade-details">
        <summary>{t('business.prod.steer.energy.simulate')}</summary>
        <form
          className="business-form"
          onSubmit={async (event) => {
            event.preventDefault();
            const capex = sim.capex === '' ? 0 : toMinorUnits(sim.capex, currency, { allowZero: true }) ?? 0;
            try {
              const result = await api.get(`${PROD}/simulations/energie?mois=${month}&economie=${num(sim.economie)}&capex=${capex}`);
              setSim((s) => ({ ...s, result }));
            } catch {
              setSim((s) => ({ ...s, result: null }));
            }
          }}
        >
          <div className="business-form-row">
            <label>
              {fieldLabel(t('business.prod.steer.energy.saving'))}
              <input type="number" min="0" max="100" step="1" value={sim.economie} onChange={(ev) => setSim((s) => ({ ...s, economie: ev.target.value }))} required />
            </label>
            <AmountField id="steer-energy-capex" label={t('business.prod.steer.energy.capex')} currency={currency} value={sim.capex} onChange={(v) => setSim((s) => ({ ...s, capex: v }))} />
          </div>
          <Button type="submit" variant="ghost">
            {t('business.prod.steer.compute')}
          </Button>
          {sim.result && (sim.result.moisLus === 0 ? <p className="fin-hint">{t('business.prod.steer.energy.noReading')}</p> : <p>{t('business.prod.steer.energy.simResult', { months: sim.result.moisLus, kwh: n(sim.result.kwhEvites), gain: money(sim.result.gainAnnuel), payback: sim.result.retourAnnees === null ? '—' : n(sim.result.retourAnnees) })}</p>)}
        </form>
      </details>
    </section>
  );
}

// ---- ECR-0240: investments -------------------------------------------------------------------------

function ProjectsPart({ data, canWrite, after, money, currency }) {
  const { t } = useTranslation();
  const { n } = useFormat();
  const projects = data.projets;
  const { naturesProjet, statutsProjet } = data.references;
  const empty = { name: '', kind: 'machine', siteId: '', budget: '', annualGain: '', horizonYears: '' };
  const [form, setForm] = useState(empty);
  const [key, setKey] = useState(newIdempotencyKey());
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const update = (p, body) => after(() => api.put(`${PROD}/projets/${p.id}`, body), 'business.prod.steer.projects.saved');
  return (
    <section aria-labelledby="steer-projects">
      <h2 id="steer-projects">
        <Lightbulb size={18} aria-hidden="true" /> {t('business.prod.steer.projects.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.prod.steer.projects.intro')}</p>
      {projects.length === 0 ? (
        <p className="business-empty">{t('business.prod.steer.projects.empty')}</p>
      ) : (
        <ul className="business-documents">
          {projects.map((p) => (
            <li key={p.id} className="steer-project">
              <div>
                <strong>{p.nom}</strong> <span className="inv-muted">· {t(`business.prod.steer.capexKinds.${p.nature}`)}{p.site ? ` · ${p.site}` : ''}</span>
              </div>
              <p className="inv-muted">{t('business.prod.steer.projects.figures', { budget: money(p.budget), committed: money(p.engage), left: money(p.reste) })}</p>
              <p>{p.rendement === null ? t('business.prod.steer.projects.noReturn') : t('business.prod.steer.projects.returnOf', { rate: n(p.rendement), years: p.retourAnnees === null ? '—' : n(p.retourAnnees), horizon: p.horizonAnnees })}</p>
              {canWrite ? (
                <label className="steer-inline">
                  {fieldLabel(t('business.prod.steer.projects.status'))}
                  <select value={p.statut} onChange={(e) => update(p, { status: e.target.value })}>
                    {statutsProjet.map((s) => (
                      <option key={s} value={s}>
                        {t(`business.prod.steer.capexStatuses.${s}`)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <span className="steer-tag">{t(`business.prod.steer.capexStatuses.${p.statut}`)}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {canWrite && (
        <form
          className="business-form"
          onSubmit={async (event) => {
            event.preventDefault();
            const body = {
              name: form.name.trim(),
              kind: form.kind,
              budget: toMinorUnits(form.budget, currency, { allowZero: true }),
              ...(form.siteId ? { siteId: form.siteId } : {}),
              ...(form.annualGain !== '' ? { annualGain: toMinorUnits(form.annualGain, currency, { allowZero: true }) } : {}),
              ...(form.horizonYears !== '' ? { horizonYears: Math.round(num(form.horizonYears)) } : {}),
            };
            if (await after(() => api.post(`${PROD}/projets`, body, { idempotencyKey: key }), 'business.prod.steer.projects.created')) {
              setForm(empty);
              setKey(newIdempotencyKey());
            }
          }}
        >
          <h3>{t('business.prod.steer.projects.add')}</h3>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('business.prod.steer.projects.name'))}
              <input id="steer-project-name" type="text" maxLength={160} value={form.name} onChange={set('name')} required />
            </label>
            <label>
              {fieldLabel(t('business.prod.steer.projects.kind'))}
              <select value={form.kind} onChange={set('kind')}>
                {naturesProjet.map((k) => (
                  <option key={k} value={k}>
                    {t(`business.prod.steer.capexKinds.${k}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {optionalLabel(t, 'business.prod.steer.projects.machine')}
              <select value={form.siteId} onChange={set('siteId')}>
                <option value="">—</option>
                {data.capacite.map((s) => (
                  <option key={s.siteId} value={s.siteId}>
                    {s.nom}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="business-form-row">
            <AmountField id="steer-project-budget" label={t('business.prod.steer.projects.budget')} currency={currency} value={form.budget} onChange={(v) => setForm((f) => ({ ...f, budget: v }))} required />
            <AmountField id="steer-project-gain" label={t('business.prod.steer.projects.gain')} currency={currency} value={form.annualGain} onChange={(v) => setForm((f) => ({ ...f, annualGain: v }))} />
            <label>
              {optionalLabel(t, 'business.prod.steer.projects.horizon')}
              <input type="number" min="1" max="50" step="1" value={form.horizonYears} onChange={set('horizonYears')} />
            </label>
          </div>
          <p className="fin-hint">{t('business.prod.steer.projects.projection')}</p>
          <Button type="submit" variant="secondary">
            <Plus size={16} aria-hidden="true" /> {t('business.prod.steer.projects.create')}
          </Button>
        </form>
      )}
    </section>
  );
}
