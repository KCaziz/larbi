import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Info, Landmark } from 'lucide-react';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { formatAmount, formatDate, formatRatio } from '../../lib/format.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { track } from '../../lib/analytics.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';
import Section from '../../components/ui/Section.jsx';
import './Simulators.css';
import './FiscalSocial.css';

// Simulateurs IFU, CNAS et CASNOS (demande du client du 2026-12-12), d'après
// son « Référentiel Algérie 2026 ». Le serveur calcule tout et renvoie chaque
// chiffre avec sa formule : cet écran ne fait que convertir les dinars saisis
// en centimes, et l'inverse pour l'affichage.
const CURRENCY = 'DZD';
const FISCAL_SOCIAL_SCREENS = ['ifu', 'cnas', 'casnos'];

const toCentimes = (raw) => {
  if (raw === undefined || raw === '') return undefined;
  const value = Number(String(raw).replace(',', '.'));
  return Number.isFinite(value) ? Math.round(value * 100) : undefined;
};
const toInt = (raw) => {
  if (raw === undefined || raw === '') return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.round(value) : undefined;
};

/** The tabs between the three simulators and the activity finder. */
export function FiscalSocialTabs({ current }) {
  const { t } = useTranslation();
  const base = useLocation().pathname.startsWith('/app') ? '/app/outils' : '/outils';
  return (
    <nav className="fiscal-tabs" aria-label={t('fiscalSocial.nav.label')}>
      {/* R44-07: the référentiel's forms, publics and international circuits follow the activity lists. */}
      {[...FISCAL_SOCIAL_SCREENS, 'activites', 'formes', 'publics', 'international', 'pays', 'scf', 'scf-officiel', 'schemas-comptables'].map((key) => (
        <NavLink key={key} to={`${base}/${key}`} className="fiscal-tab" aria-current={current === key ? 'page' : undefined}>
          {t(`fiscalSocial.nav.${key}`)}
        </NavLink>
      ))}
    </nav>
  );
}

export default function FiscalSocialPage({ screen }) {
  const { t } = useTranslation();
  useDocumentMeta(t(`fiscalSocial.${screen}.title`), t(`fiscalSocial.${screen}.intro`));
  return (
    <>
      <PageHeader icon={Landmark} title={t(`fiscalSocial.${screen}.title`)} subtitle={t(`fiscalSocial.${screen}.intro`)} />
      <Section>
        <FiscalSocialTabs current={screen} />
        <div className="narrow">
          <Notice variant="info">{t('fiscalSocial.disclaimer')}</Notice>
        </div>
        {/* A new form for each simulator: nothing typed in one leaks into the other. */}
        <Simulator key={screen} screen={screen} />
      </Section>
    </>
  );
}

const FORMS = {
  ifu: { initial: { regime: 'general', year: String(new Date().getFullYear()), firstYear: false } },
  cnas: { initial: { employees: '1' } },
  casnos: { initial: { regime: 'ordinaire', year: String(new Date().getFullYear()), agriculture: false } },
};

function bodyOf(screen, v) {
  if (screen === 'ifu') {
    const body = { regime: v.regime, year: toInt(v.year), firstYear: Boolean(v.firstYear), latePaymentMonths: toInt(v.latePaymentMonths), lateFilingMonths: toInt(v.lateFilingMonths), g8Missing: Boolean(v.g8Missing), registerMissing: Boolean(v.registerMissing), g12bisUnpaidMonths: toInt(v.g12bisUnpaidMonths) };
    if (v.regime === 'general') Object.assign(body, { salesTurnover: toCentimes(v.salesTurnover), otherTurnover: toCentimes(v.otherTurnover) });
    else body.turnover = toCentimes(v.turnover);
    if (toCentimes(v.refunds) !== undefined) body.refunds = toCentimes(v.refunds);
    return body;
  }
  if (screen === 'cnas') return { grossSalary: toCentimes(v.grossSalary), employees: toInt(v.employees), activityLateMonths: toInt(v.activityLateMonths), unaffiliatedEmployees: toInt(v.unaffiliatedEmployees), dasLateMonths: toInt(v.dasLateMonths), dasErrorEmployees: toInt(v.dasErrorEmployees) };
  return { regime: v.regime, annualIncome: toCentimes(v.annualIncome), year: toInt(v.year), agriculture: Boolean(v.agriculture) };
}

// Undefined values are left out: the server reads an absent optional field as « nothing here ».
const compact = (body) => Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined));

function Simulator({ screen }) {
  const { t, i18n } = useTranslation();
  const overview = useApi('/tools/fiscal-social');
  const [values, setValues] = useState(FORMS[screen].initial);
  const [answer, setAnswer] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (key) => (event) => setValues((previous) => ({ ...previous, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  const amount = (value) => formatAmount(i18n.language, value, CURRENCY);
  // Noon, so a date never shifts by a day in a time zone behind UTC.
  const date = (iso) => formatDate(i18n.language, `${iso}T12:00:00`);
  const rules = overview.data;

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setAnswer(await api.post(`/tools/fiscal-social/${screen}`, compact(bodyOf(screen, values))));
      track('simulator_run', { simulator: `fiscal-${screen}` });
    } catch (err) {
      setError(t(errorKey(err)));
      setAnswer(null);
    } finally {
      setBusy(false);
    }
  }

  const money = (key, { required = false, hint = null } = {}) => (
    <div className="form-field" key={key}>
      <label htmlFor={`fs-${key}`}>
        {fieldLabel(t(`fiscalSocial.fields.${key}`))}
        <span className="simulator-unit"> ({CURRENCY})</span>
        {!required && <span className="simulator-unit"> — {t('simulators.optional')}</span>}
      </label>
      <input id={`fs-${key}`} type="number" inputMode="decimal" min="0" step="any" required={required} value={values[key] ?? ''} onChange={set(key)} />
      {hint && <p className="fin-hint">{hint}</p>}
    </div>
  );
  const count = (key, { required = false, min = 0, max } = {}) => (
    <div className="form-field" key={key}>
      <label htmlFor={`fs-${key}`}>
        {fieldLabel(t(`fiscalSocial.fields.${key}`))}
        {!required && <span className="simulator-unit"> — {t('simulators.optional')}</span>}
      </label>
      <input id={`fs-${key}`} type="number" inputMode="numeric" min={min} max={max} step="1" required={required} value={values[key] ?? ''} onChange={set(key)} />
    </div>
  );
  const choice = (key, options) => (
    <div className="form-field" key={key}>
      <label htmlFor={`fs-${key}`}>{fieldLabel(t(`fiscalSocial.fields.${key}`))}</label>
      <select id={`fs-${key}`} value={values[key]} onChange={set(key)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {t(`fiscalSocial.choices.${option}`)}
          </option>
        ))}
      </select>
    </div>
  );
  const check = (key) => (
    <div className="form-field fiscal-check" key={key}>
      <label htmlFor={`fs-${key}`}>
        <input id={`fs-${key}`} type="checkbox" checked={Boolean(values[key])} onChange={set(key)} /> {t(`fiscalSocial.fields.${key}`)}
      </label>
    </div>
  );

  let fields;
  if (screen === 'ifu') {
    const general = values.regime === 'general';
    const ceiling = rules ? (general ? rules.ifu.general.ceiling : rules.ifu.ae.ceiling) : null;
    fields = [
      choice('regime', ['general', 'auto_entrepreneur']),
      general ? money('salesTurnover', { hint: t('fiscalSocial.ifu.salesHint') }) : money('turnover', { required: true }),
      general ? money('otherTurnover', { hint: t('fiscalSocial.ifu.otherHint') }) : null,
      money('refunds', { hint: t('fiscalSocial.ifu.refundsHint') }),
      count('year', { required: true, min: 2000, max: 2100 }),
      check('firstYear'),
      count('latePaymentMonths', { max: 120 }),
      count('lateFilingMonths', { max: 120 }),
      check('g8Missing'),
      check('registerMissing'),
      count('g12bisUnpaidMonths', { max: 120 }),
      ceiling !== null ? (
        <p className="fin-hint fiscal-span" key="ceiling">
          {t('fiscalSocial.ifu.ceilingHint', { ceiling: amount(ceiling) })}
        </p>
      ) : null,
    ];
  } else if (screen === 'cnas') {
    fields = [money('grossSalary', { required: true, hint: t('fiscalSocial.cnas.grossHint') }), count('employees', { required: true, min: 1, max: 100000 }), count('activityLateMonths', { max: 120 }), count('unaffiliatedEmployees', { max: 100000 }), count('dasLateMonths', { max: 120 }), count('dasErrorEmployees', { max: 100000 })];
  } else {
    fields = [choice('regime', ['ordinaire', 'auto_entrepreneur']), money('annualIncome', { required: true, hint: t('fiscalSocial.casnos.incomeHint') }), count('year', { required: true, min: 2000, max: 2100 }), check('agriculture')];
  }

  const why = (id) => rules?.formules.find((formula) => formula.id === id);

  return (
    <>
      <form className="simulator-form" onSubmit={submit} noValidate>
        <div className="simulator-fields">{fields}</div>
        <div className="simulator-actions">
          <Button type="submit" disabled={busy}>
            {busy ? t('simulators.computing') : t('simulators.compute')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setValues(FORMS[screen].initial);
              setAnswer(null);
              setError(null);
            }}
          >
            {t('simulators.reset')}
          </Button>
        </div>
      </form>

      {error && (
        <div className="narrow mt-lg">
          <Notice variant="error">{error}</Notice>
        </div>
      )}

      {answer && (
        <div className="simulator-results mt-lg">
          <h2>{t('simulators.resultsTitle')}</h2>
          {answer.provisoires?.length > 0 && <Notice variant="action-needed">{t('fiscalSocial.provisional')}</Notice>}

          <ul className="simulator-result-list">
            {Object.entries(answer.resultats).map(([name, result]) => (
              <li className="simulator-result" key={name}>
                <div className="simulator-result-head">
                  <span className="simulator-result-name">{t(`fiscalSocial.results.${name}`)}</span>
                  <strong className={result.resultat === null ? 'simulator-value simulator-value-unknown' : 'simulator-value'}>
                    {result.resultat === null ? t('simulators.notComputed') : amount(result.resultat)}
                  </strong>
                </div>
                <details className="simulator-why">
                  <summary aria-label={t('simulators.why')} title={t('simulators.why')}>
                    <Info size={13} aria-hidden="true" />
                  </summary>
                  <p className="simulator-why-text">{t(`fiscalSocial.why.${result.formule_id}`)}</p>
                  {why(result.formule_id) && i18n.language === 'fr' && <p className="fin-hint">{why(result.formule_id).rule}</p>}
                </details>
              </li>
            ))}
          </ul>

          {screen === 'ifu' && <IfuDetails answer={answer} amount={amount} date={date} />}
          {screen === 'cnas' && <CnasDetails answer={answer} amount={amount} />}
          {screen === 'casnos' && <CasnosDetails answer={answer} amount={amount} date={date} />}
        </div>
      )}
    </>
  );
}

function IfuDetails({ answer, amount, date }) {
  const { t, i18n } = useTranslation();
  const base = useLocation().pathname.startsWith('/app') ? '/app/outils' : '/outils';
  return (
    <div className="fiscal-details">
      {!answer.eligible && <Notice variant="action-needed">{t(`fiscalSocial.ifu.overCeiling.${answer.regime}`)}</Notice>}
      {answer.minimumApplique && <p>{t('fiscalSocial.ifu.minimumApplied')}</p>}
      {answer.tauxEffectif !== null && <p>{t('fiscalSocial.ifu.effectiveRate', { rate: formatRatio(i18n.language, answer.tauxEffectif, { digits: 2 }) })}</p>}

      {answer.echeancier && (
        <section aria-labelledby="ifu-schedule">
          <h3 id="ifu-schedule">{t('fiscalSocial.ifu.scheduleTitle')}</h3>
          <table className="simulator-serie-table">
            <thead>
              <tr>
                <th scope="col">{t('fiscalSocial.ifu.option')}</th>
                <th scope="col">{t('fiscalSocial.ifu.period')}</th>
                <th scope="col">{t('fiscalSocial.ifu.amount')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">{t('fiscalSocial.ifu.integral')}</th>
                <td>{t('fiscalSocial.ifu.dueOn', { date: date(answer.echeancier.integral.due) })}</td>
                <td>{amount(answer.echeancier.integral.amount)}</td>
              </tr>
              {(answer.echeancier.fractionne ?? []).map((step, index) => (
                <tr key={step.from}>
                  <th scope="row">{t('fiscalSocial.ifu.instalment', { number: index + 1, share: formatRatio(i18n.language, step.share, { digits: 0 }) })}</th>
                  <td>{step.from === step.to ? t('fiscalSocial.ifu.dueOn', { date: date(step.to) }) : t('fiscalSocial.ifu.window', { from: date(step.from), to: date(step.to) })}</td>
                  <td>{amount(step.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="fin-hint">{t(answer.echeancier.minimumNonFractionnable ? 'fiscalSocial.ifu.minimumNotSplit' : 'fiscalSocial.ifu.splitLost')}</p>
        </section>
      )}

      <section aria-labelledby="ifu-declarations">
        <h3 id="ifu-declarations">{t('fiscalSocial.ifu.declarationsTitle')}</h3>
        <ul className="fiscal-list">
          {answer.declarations.map((declaration) => (
            <li key={declaration.form}>{t(`fiscalSocial.ifu.forms.${declaration.form}`, { date: date(declaration.due) })}</li>
          ))}
        </ul>
        {answer.declarations.length === 1 && <p className="fin-hint">{t('fiscalSocial.ifu.firstYearNote')}</p>}
      </section>

      {(answer.resultats.majorationPaiement || answer.resultats.majorationDepot) && <p className="fin-hint">{t('fiscalSocial.ifu.penaltiesNote')}</p>}
      <p className="fin-hint">{t(answer.regime === 'general' ? 'fiscalSocial.ifu.exclusionsNote' : 'fiscalSocial.ifu.aeNote')}</p>
      {answer.regime === 'auto_entrepreneur' && (
        <Button to={`${base}/activites`} variant="ghost" arrow>
          {t('fiscalSocial.ifu.checkActivity')}
        </Button>
      )}
    </div>
  );
}

function CnasDetails({ answer, amount }) {
  const { t, i18n } = useTranslation();
  const rate = (value) => formatRatio(i18n.language, value, { digits: 2 });
  return (
    <div className="fiscal-details">
      {answer.avertissements.includes('belowMinimumWage') && <Notice variant="action-needed">{t('fiscalSocial.cnas.belowMinimumWage', { snmg: amount(answer.snmg) })}</Notice>}

      <section aria-labelledby="cnas-totals">
        <h3 id="cnas-totals">{t('fiscalSocial.cnas.totalsTitle', { count: answer.employes })}</h3>
        <table className="simulator-serie-table">
          <thead>
            <tr>
              <th scope="col">{t('fiscalSocial.cnas.period')}</th>
              <th scope="col">{t('fiscalSocial.results.totalCotisations')}</th>
              <th scope="col">{t('fiscalSocial.results.irg')}</th>
              <th scope="col">{t('fiscalSocial.results.coutEmployeur')}</th>
            </tr>
          </thead>
          <tbody>
            {['mensuel', 'annuel'].map((period) => (
              <tr key={period}>
                <th scope="row">{t(`fiscalSocial.cnas.${period}`)}</th>
                <td>{amount(answer.totaux[period].cotisations)}</td>
                <td>{amount(answer.totaux[period].irg)}</td>
                <td>{amount(answer.totaux[period].coutEmployeur)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {answer.branches && (
        <section aria-labelledby="cnas-branches">
          <h3 id="cnas-branches">{t('fiscalSocial.cnas.branchesTitle')}</h3>
          <table className="simulator-serie-table">
            <thead>
              <tr>
                <th scope="col">{t('fiscalSocial.cnas.branch')}</th>
                <th scope="col">{t('fiscalSocial.cnas.employer')}</th>
                <th scope="col">{t('fiscalSocial.cnas.employee')}</th>
                <th scope="col">{t('fiscalSocial.cnas.socialWorks')}</th>
              </tr>
            </thead>
            <tbody>
              {answer.branches.map((branch) => (
                <tr key={branch.key}>
                  <th scope="row">{t(`fiscalSocial.cnas.branches.${branch.key}`)}</th>
                  <td>
                    {amount(branch.employer)} <span className="simulator-unit">({rate(branch.rates.employer)})</span>
                  </td>
                  <td>
                    {amount(branch.employee)} <span className="simulator-unit">({rate(branch.rates.employee)})</span>
                  </td>
                  <td>{branch.socialWorks ? `${amount(branch.socialWorks)} (${rate(branch.rates.socialWorks)})` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <p>{t(`fiscalSocial.cnas.declaration.${answer.declaration.periodicite}`, { days: answer.declaration.jours, day: answer.declaration.irgJour })}</p>
      <p className="fin-hint">{t('fiscalSocial.cnas.extrasNote')}</p>
    </div>
  );
}

function CasnosDetails({ answer, amount, date }) {
  const { t } = useTranslation();
  return (
    <div className="fiscal-details">
      <p>{t('fiscalSocial.casnos.split', { insurance: amount(answer.repartition.assurances), pension: amount(answer.repartition.retraite) })}</p>
      <p>{t('fiscalSocial.casnos.bounds', { floor: amount(answer.bornes.plancher), ceiling: amount(answer.bornes.plafond), min: amount(answer.bornes.cotisationMin), max: amount(answer.bornes.cotisationMax) })}</p>
      {answer.ramene && <Notice variant="info">{t(`fiscalSocial.casnos.ramene.${answer.ramene}`)}</Notice>}
      {answer.moinsCher && <p>{t(`fiscalSocial.casnos.cheaper.${answer.moinsCher}`)}</p>}
      <p>{t('fiscalSocial.casnos.dueOn', { date: date(answer.echeance) })}</p>
      {answer.regime === 'auto_entrepreneur' && <p className="fin-hint">{t('fiscalSocial.casnos.aeNote')}</p>}
    </div>
  );
}
