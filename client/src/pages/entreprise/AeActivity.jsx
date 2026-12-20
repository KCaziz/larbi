import { useTranslation } from 'react-i18next';
import { TrendingUp } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import { marginDetail } from '../../lib/marginDetail.js';
import FigureCard from '../../components/fincludia/FigureCard.jsx';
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
        {t(`business.aeActivity.ceiling.${key}`, { pct, ceiling: money(seuil.plafond), rest: money(Math.max(0, seuil.plafond - seuil.base)), over: money(Math.max(0, seuil.base - seuil.plafond)) })}
      </span>
    </Notice>
  );
}

export function AeActivity({ business, dashboard }) {
  const { t, i18n } = useTranslation();
  const year = new Date().getFullYear();
  const res = useApi(`/fin/entreprise/registre?year=${year}`);
  const r = res.data;
  const money = (v) => formatAmount(i18n.language, v ?? 0, business.currency);
  const k = (key, values) => t(`business.aeActivity.${key}`, values);
  return (
    <section aria-labelledby="ae-activity">
      <h2 id="ae-activity">
        <TrendingUp size={18} aria-hidden="true" /> {k('title', { year })}
      </h2>
      {r && (
        <dl className="firm-figures" id="ae-activity-figures">
          <div data-figure="facture">
            <dt>{k('invoiced')}</dt>
            <dd>{money(r.chiffreAffaires.facture)}</dd>
          </div>
          <div data-figure="encaisse">
            <dt>{k('collected')}</dt>
            <dd>{money(r.caImposable.net)}</dd>
          </div>
          <div data-figure="reste">
            <dt>{k('toCollect')}</dt>
            <dd>{money(r.nonEncaissees?.reste)}</dd>
          </div>
          {r.seuil && (
            <div data-figure="seuil">
              <dt>{k('ceilingShare', { ceiling: money(r.seuil.plafond) })}</dt>
              <dd>{Math.round(r.seuil.part * 1000) / 10} %</dd>
            </div>
          )}
        </dl>
      )}
      {r && <p className="fin-hint">{k('explain')}</p>}
      {r && <CeilingAlert seuil={r.seuil} money={money} id="home-ceiling-alert" />}
      {dashboard?.marge && (
        <div className="fin-figure-grid">
          <FigureCard label={t('business.inv.margin')} answer={dashboard.marge} detail={marginDetail(dashboard.marge, t, i18n.language)} />
        </div>
      )}
    </section>
  );
}
