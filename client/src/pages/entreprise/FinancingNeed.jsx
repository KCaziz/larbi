import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Target } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate, formatRatio } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt E5 (2026-12-22) — ECR-0105 « Diagnostic du besoin financier » (PME) and ECR-0067 « Besoins de capitaux » (startup).
// The server reads the organisation's own 13-week cash plan; nothing is stored and no granting is predicted.

const NEEDS = ['receivable', 'stock', 'capex', 'growth', 'cashGap'];

export function FinancingNeedSection({ currency }) {
  const { t, i18n } = useTranslation();
  const [form, setForm] = useState({ need: '', months: '', margin: '', growth: '', rate: '', valuation: '' });
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const params = new URLSearchParams();
  if (form.need) params.set('besoin', form.need);
  if (form.months) params.set('mois', form.months);
  if (form.margin) params.set('marge', form.margin.replace(',', '.'));
  const growth = form.growth.trim() ? toMinorUnits(form.growth, currency) : null;
  if (growth) params.set('croissance', String(growth));
  if (form.rate) params.set('taux', String(Number(form.rate.replace(',', '.')) / 100));
  const valuation = form.valuation.trim() ? toMinorUnits(form.valuation, currency) : null;
  if (valuation) params.set('valorisation', String(valuation));
  const state = useApi(`/fin/entreprise/besoin-financement?${params.toString()}`);
  const data = state.data;
  const money = (v) => (v === null || v === undefined ? t('business.need.notComputed') : formatAmount(i18n.language, v, currency));
  return (
    <section aria-labelledby="need-title">
      <h2 id="need-title">
        <Target size={18} aria-hidden="true" /> {t('business.need.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.need.intro')}</p>
      <form className="business-form" onSubmit={(e) => e.preventDefault()}>
        <div className="business-form-row">
          <label>
            {fieldLabel(`${t('business.need.f.need')} (${t('business.prod.optional')})`)}
            <select id="need-kind" value={form.need} onChange={set('need')}>
              <option value="">{t('business.need.noNeed')}</option>
              {NEEDS.map((n) => (
                <option key={n} value={n}>
                  {t(`business.need.needs.${n}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(`${t('business.need.f.months')} (${t('business.prod.optional')})`)}
            <input id="need-months" type="number" min="1" max="120" value={form.months} onChange={set('months')} />
          </label>
          <label>
            {fieldLabel(`${t('business.need.f.margin')} (${t('business.prod.optional')})`)}
            <input id="need-margin" inputMode="decimal" value={form.margin} onChange={set('margin')} />
          </label>
        </div>
        <div className="business-form-row">
          <label>
            {fieldLabel(`${t('business.need.f.growth', { currency })} (${t('business.prod.optional')})`)}
            <input id="need-growth" inputMode="decimal" value={form.growth} onChange={set('growth')} />
          </label>
          <label>
            {fieldLabel(`${t('business.need.f.rate')} (${t('business.prod.optional')})`)}
            <input id="need-rate" inputMode="decimal" value={form.rate} onChange={set('rate')} />
          </label>
          <label>
            {fieldLabel(`${t('business.need.f.valuation', { currency })} (${t('business.prod.optional')})`)}
            <input id="need-valuation" inputMode="decimal" value={form.valuation} onChange={set('valuation')} />
          </label>
        </div>
      </form>
      {!data ? (
        state.status === 'loading' ? <LoadingState /> : null
      ) : (
        <div id="need-result">
          {data.incomplet && (
            <p className="business-hint">
              {t('business.need.incomplete')} {data.motifsIncomplet.map((r) => t(`business.need.reasons.${r}`)).join(' ')}
            </p>
          )}
          {data.action && <p className="form-error">{t('business.need.action', { week: data.action.semaine })}</p>}
          {data.cashOut && (
            <p className={data.cashOut.rappel ? 'form-error' : 'business-hint'} role={data.cashOut.rappel ? 'alert' : undefined}>
              {t(data.cashOut.rappel ? 'business.need.cashOutSoon' : 'business.need.cashOut', { date: formatDate(i18n.language, data.cashOut.date), days: data.cashOut.jours })}
            </p>
          )}
          <ul className="prod-kpis">
            <li>
              <span>{t('business.need.kpi.gross')}</span>
              <strong>{money(data.besoinBrut)}</strong>
            </li>
            <li>
              <span>{t('business.need.kpi.margin')}</span>
              <strong>{data.margeSecurite.pourcent === null ? t('business.need.noMargin') : money(data.margeSecurite.montant)}</strong>
            </li>
            <li>
              <span>{t('business.need.kpi.operating')}</span>
              <strong>{money(data.besoinExploitation)}</strong>
            </li>
            <li>
              <span>{t('business.need.kpi.growth')}</span>
              <strong>{money(data.depensesCroissance)}</strong>
            </li>
            <li>
              <span>{t('business.need.kpi.total')}</span>
              <strong>{money(data.totalAMobiliser)}</strong>
            </li>
          </ul>
          {data.questions && <p className="business-muted">{t('business.need.questions')}</p>}
          {data.jalons.total > 0 && (
            <>
              <h3>{t('business.need.milestonesTitle')}</h3>
              <p className="business-muted">{t('business.need.milestonesLine', { done: data.jalons.finances, total: data.jalons.total })}</p>
              <ul className="business-documents">
                {data.jalons.lignes.map((j) => (
                  <li key={`${j.libelle}-${j.echeance}`} className="business-document">
                    <strong>{j.libelle}</strong>
                    <span className="business-muted">
                      {j.echeance ? formatDate(i18n.language, j.echeance) : t('business.need.noDate')} — {t(`business.need.milestoneState.${j.finance === null ? 'unknown' : j.finance ? 'covered' : 'notCovered'}`)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {data.comparaison && (
            <>
              <h3>{t('business.need.compareTitle')}</h3>
              <ul className="business-documents">
                <li className="business-document">
                  <strong>{t('business.need.debt')}</strong>
                  <span className="business-muted">
                    {data.comparaison.dette ? t('business.need.debtLine', { instalment: money(data.comparaison.dette.mensualite), interest: money(data.comparaison.dette.interets) }) : t('business.need.debtNeedsRate')}
                  </span>
                </li>
                <li className="business-document">
                  <strong>{t('business.need.equity')}</strong>
                  <span className="business-muted">
                    {data.comparaison.fondsPropres.dilution === null ? t('business.need.equityNeedsValuation') : t('business.need.equityLine', { share: formatRatio(i18n.language, data.comparaison.fondsPropres.dilution) })}
                  </span>
                </li>
              </ul>
              <p className="business-muted">{t('business.need.compareNote')}</p>
            </>
          )}
          {data.orientation?.familles && (
            <>
              <h3>{t('business.need.familiesTitle')}</h3>
              <ul className="business-documents">
                {data.orientation.familles.map((f) => (
                  <li key={f.cle} className="business-document">
                    <div>
                      <strong>{t(`business.tools.orient.families.${f.cle}.name`)}</strong>
                      {f.cout && <p className="business-muted">{t('business.need.instalment', { amount: money(f.cout.mensualite) })}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="business-muted">{t('business.need.disclaimer')}</p>
        </div>
      )}
    </section>
  );
}
