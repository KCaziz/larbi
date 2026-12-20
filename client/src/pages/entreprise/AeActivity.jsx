import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { TrendingUp } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';

// 2026-12-20 (the client: « j'ai émis une facture mais ça n'a rien donné côté chiffre d'affaires », « je ne trouve
// plus marge d'activité »): the auto-entrepreneur's own activity block on its home — what was invoiced, what was
// collected (the taxable turnover), what is still to collect, the margin, and the ceiling of 5 M DA with its
// warnings at 70, 80, 90 and 100 % and beyond.

/** The warning step of a share of the ceiling: 100 (reached or over), 90, 80, 70, or null below 70 %. */
export function ceilingStep(part) {
  if (part === null || part === undefined) return null;
  if (part >= 1) return 100;
  return [0.9, 0.8, 0.7].find((s) => part >= s) * 100 || null;
}

/** The warning of the ceiling, by step; nothing below 70 %. */
export function CeilingAlert({ seuil, money, id = 'ceiling-alert' }) {
  const { t } = useTranslation();
  if (!seuil) return null;
  const step = ceilingStep(seuil.part);
  if (step === null) return null;
  const pct = Math.round(seuil.part * 1000) / 10;
  const over = seuil.base > seuil.plafond;
  const key = over ? 'over' : step === 100 ? 'reached' : `step${step}`;
  return (
    <Notice variant={over || step === 100 ? 'error' : step === 90 ? 'action-needed' : 'info'}>
      <span id={id} data-step={over ? 'over' : step}>
        {t(`business.aeActivity.ceiling.${key}`, {
          pct,
          ceiling: money(seuil.plafond),
          rest: money(Math.max(0, seuil.plafond - seuil.base)),
          over: money(Math.max(0, seuil.base - seuil.plafond)),
        })}
      </span>
    </Notice>
  );
}

/** The rate of the margin, or « not computable » when nothing was collected (AE correctifs §2, 2026-12-20). */
const rateOf = (marge, k) => (marge.taux === null || marge.taux === undefined ? k('margin.noRate') : `${String(marge.taux).replace('.', ',')} %`);

/**
 * 2026-12-20 (FINCLUDIA_PRO_Auto_Entrepreneur_Correctifs §1 AE-01, §2 « Marge non cliquable », §6 « Accueil —
 * indicateurs »): the auto-entrepreneur's home shows only the figures of its activity, all read from its register —
 * collected turnover (net of refunds actually paid), invoiced turnover for the commercial follow-up, the cash margin
 * of the activity with its detail, the real cash by account, what customers and suppliers still owe or are owed, the
 * surplus after the IFU, the CASNOS and the interest, and the ceiling.
 */
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The period of the home figures (AE correctifs §2, « filtre période courant/année/personnalisé »), kept in the address
 * so that going back returns to the same period: the year (default), the month, the past year, or from one day to
 * another. The IFU and the ceiling stay those of the year.
 */
function periodOf(params, now = new Date()) {
  const kind = params.get('periode') ?? 'annee';
  const year = now.getFullYear();
  if (kind === 'mois') return { kind, year, from: ymd(new Date(year, now.getMonth(), 1)), to: ymd(new Date(year, now.getMonth() + 1, 0)) };
  if (kind === 'precedente') return { kind, year: year - 1, from: null, to: null };
  const du = params.get('du');
  const au = params.get('au');
  if (kind === 'perso' && DAY_RE.test(du ?? '') && DAY_RE.test(au ?? '') && du <= au) return { kind, year: Number(au.slice(0, 4)), from: du, to: au };
  return { kind: kind === 'perso' ? 'perso' : 'annee', year, from: null, to: null };
}

export function AeActivity({ business, onOpen }) {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const period = periodOf(params);
  const year = period.year;
  const res = useApi(`/fin/entreprise/registre?year=${year}${period.from ? `&from=${period.from}&to=${period.to}` : ''}`);
  const setPeriod = (changes) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );

  const r = res.data;
  const g = r?.gestion;
  const money = (v) => formatAmount(i18n.language, v ?? 0, business.currency);
  const k = (key, values) => t(`business.aeActivity.${key}`, values);
  const figure = (key, label, value, sub) => (
    <div data-figure={key}>
      <dt>{label}</dt>
      <dd>
        {value}
        {sub && <small>{sub}</small>}
      </dd>
    </div>
  );
  return (
    <section aria-labelledby="ae-activity">
      <h2 id="ae-activity">
        <TrendingUp size={18} aria-hidden="true" /> {k('title', { year })}
      </h2>
      <div className="inv-actions" id="ae-period">
        <label>
          {k('periodChoice')}
          <select
            id="ae-period-kind"
            value={period.kind}
            onChange={(event) => setPeriod({ periode: event.target.value === 'annee' ? null : event.target.value, ...(event.target.value === 'perso' ? {} : { du: null, au: null }) })}
          >
            {['annee', 'mois', 'precedente', 'perso'].map((key) => (
              <option key={key} value={key}>
                {k(`periods.${key}`)}
              </option>
            ))}
          </select>
        </label>
        {period.kind === 'perso' && (
          <>
            <label>
              {k('from')}
              <input type="date" id="ae-period-from" value={params.get('du') ?? ''} onChange={(event) => setPeriod({ du: event.target.value })} />
            </label>
            <label>
              {k('to')}
              <input type="date" id="ae-period-to" value={params.get('au') ?? ''} onChange={(event) => setPeriod({ au: event.target.value })} />
            </label>
          </>
        )}
      </div>
      {g && (
        <p className="fin-hint" id="ae-activity-period">
          {k('periodLine', { from: g.periode.debut, to: g.periode.fin, date: new Date().toLocaleDateString(i18n.language) })}
        </p>
      )}
      {r && g && (
        <dl className="firm-figures" id="ae-activity-figures">
          {figure('encaisse', k('collected'), money(g.caEncaisseNet))}
          {figure('facture', k('invoiced'), money(g.caFactureNet))}
          {figure('marge', k('margin.title'), money(g.marge.montant), rateOf(g.marge, k))}
          {figure(
            'tresorerie',
            k('cash'),
            money(g.tresorerie.fin.total),
            k('cashSplit', {
              bank: money(g.tresorerie.fin.banque),
              till: money(g.tresorerie.fin.caisse),
              change: money(g.tresorerie.variation),
            }),
          )}
          {figure('creances', k('receivables'), money(g.creances.reste), g.creances.echues > 0 ? k('overdue', { amount: money(g.creances.echues) }) : null)}
          {figure('dettes', k('payables'), money(g.dettes.reste), g.dettes.echues > 0 ? k('overdue', { amount: money(g.dettes.echues) }) : null)}
          {figure('excedent', k('surplus'), money(g.excedent))}
          {r.seuil && figure('seuil', k('ceilingShare', { ceiling: money(r.seuil.plafond) }), `${Math.round(r.seuil.part * 1000) / 10} %`)}
        </dl>
      )}
      {g && (g.aRembourser.clients > 0 || g.aRembourser.fournisseurs > 0) && (
        <Notice variant="action-needed">
          <span id="ae-to-refund">
            {k('toRefund', {
              clients: money(g.aRembourser.clients),
              suppliers: money(g.aRembourser.fournisseurs),
            })}
          </span>
        </Notice>
      )}
      {g && (
        <details className="ae-margin-detail" id="ae-margin-detail">
          <summary>{k('margin.open')}</summary>
          <table className="ledger-table">
            <caption>{k('margin.caption', { year })}</caption>
            <tbody>
              <tr data-margin="recettes">
                <th scope="row">{k('margin.receipts')}</th>
                <td>{money(g.caEncaisseNet)}</td>
              </tr>
              <tr data-margin="depenses">
                <th scope="row">{k('margin.expenses')}</th>
                <td>{money(-g.depensesNettes)}</td>
              </tr>
              <tr data-margin="marge">
                <th scope="row">
                  <strong>{k('margin.title')}</strong>
                </th>
                <td>
                  <strong>{money(g.marge.montant)}</strong>
                </td>
              </tr>
              <tr data-margin="taux">
                <th scope="row">{k('margin.rate')}</th>
                <td>{rateOf(g.marge, k)}</td>
              </tr>
            </tbody>
          </table>
          <p className="fin-hint">{k('margin.explain')}</p>
          {onOpen && (
            <p className="inv-actions">
              <Button type="button" variant="ghost" onClick={() => onOpen('accounting')} id="ae-margin-open-register">
                {k('margin.openRegister')}
              </Button>
            </p>
          )}
        </details>
      )}
      {r && <p className="fin-hint">{k('explain')}</p>}
      {r && <CeilingAlert seuil={r.seuil} money={money} id="home-ceiling-alert" />}
    </section>
  );
}
