import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Target } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import Button from '../../components/ui/Button.jsx';
import { formatAmount, formatDate, formatRatio } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt E5 (2026-12-22) — ECR-0105 « Diagnostic du besoin financier » (PME) and ECR-0067 « Besoins de capitaux » (startup).
// The server reads the organisation's own 13-week cash plan; nothing is stored and no granting is predicted.

const NEEDS = ['receivable', 'stock', 'capex', 'growth', 'cashGap'];

export function FinancingNeedSection({ currency }) {
  const { t, i18n } = useTranslation();
  const [form, setForm] = useState({ need: '', months: '', margin: '', growth: '', rate: '', valuation: '', contribution: '', subsidy: '', subsidyObtained: false, guarantee: '' });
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
  const contribution = form.contribution.trim() ? toMinorUnits(form.contribution, currency, { allowZero: true }) : null;
  if (contribution !== null) params.set('apport', String(contribution));
  const subsidy = form.subsidy.trim() ? toMinorUnits(form.subsidy, currency) : null;
  if (subsidy) {
    params.set('subvention', String(subsidy));
    if (form.subsidyObtained) params.set('subventionObtenue', '1');
  }
  // CAL-0293: whether the person can give a guarantee — the routing then ranks the families that ask for one.
  if (form.guarantee) params.set('garantie', form.guarantee);
  const [round, setRound] = useState(null);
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
        <div className="business-form-row">
          <label>
            {fieldLabel(`${t('business.need.measures.apport')} (${t('business.prod.optional')})`)}
            <input id="need-contribution" inputMode="decimal" value={form.contribution} onChange={set('contribution')} />
          </label>
          <label>
            {fieldLabel(`${t('business.need.measures.subvention')} (${t('business.prod.optional')})`)}
            <input id="need-subsidy" inputMode="decimal" value={form.subsidy} onChange={set('subsidy')} />
          </label>
          <label>
            {fieldLabel(`${t('business.need.guarantee.label')} (${t('business.prod.optional')})`)}
            <select id="need-guarantee" className="input" value={form.guarantee} onChange={set('guarantee')}>
              <option value="">{t('business.need.guarantee.unknown')}</option>
              <option value="oui">{t('business.need.guarantee.yes')}</option>
              <option value="non">{t('business.need.guarantee.no')}</option>
            </select>
          </label>
          <label>
            <input id="need-subsidy-obtained" type="checkbox" checked={form.subsidyObtained} onChange={(e) => setForm((f) => ({ ...f, subsidyObtained: e.target.checked }))} />{' '}
            {t('business.need.measures.subsidyObtained')}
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
          {data.scenarioPrudent && (
            <p className={data.scenarioPrudent.cashOut ? 'form-error' : 'business-hint'} data-need="prudent">
              {data.scenarioPrudent.cashOut
                ? t(data.scenarioPrudent.avanceJours > 0 ? 'business.need.prudent.earlier' : 'business.need.prudent.tension', { delay: data.scenarioPrudent.retardClientsJours, date: formatDate(i18n.language, data.scenarioPrudent.cashOut.date), days: data.scenarioPrudent.avanceJours })
                : t('business.need.prudent.none', { delay: data.scenarioPrudent.retardClientsJours })}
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
          {data.mesures && (
            <ul className="prod-kpis" data-measures="financing">
              {[
                ['apportRelatif', 'kpiApport', (v) => formatRatio(i18n.language, v)],
                ['besoinAFinancer', 'kpiToFinance', money],
              ].map(([key, label, show]) => {
                const m = data.mesures[key];
                return (
                  <li key={key} data-measure={key}>
                    <span>{t(`business.need.measures.${label}`)}</span>
                    <strong className={m.resultat === null ? 'fin-figure-unknown' : undefined}>{m.resultat === null ? t('business.need.notComputed') : show(m.resultat)}</strong>
                    {m.resultat === null && m.raison && <small>{t(`business.need.measures.reasons.${m.raison}`)}</small>}
                  </li>
                );
              })}
            </ul>
          )}
          {data.campagne && (
            <p className="business-hint" data-measure="campaignCoverage">
              {data.campagne.couverture.resultat === null
                ? t('business.need.measures.campaignNone', { name: data.campagne.nom })
                : t('business.need.measures.campaignCoverage', { name: data.campagne.nom, done: data.campagne.couverture.entrees.elementsValides, total: data.campagne.couverture.entrees.elementsRequis, ratio: formatRatio(i18n.language, data.campagne.couverture.resultat) })}{' '}
              {t(`business.need.measures.cip.${data.campagne.couverture.statutCip}`)}
            </p>
          )}
          {data.mesures?.besoinAFinancer?.subventionEcartee && (
            <p className="business-hint">{t('business.need.measures.subsidyDiscarded', { amount: money(data.mesures.besoinAFinancer.subventionEcartee) })}</p>
          )}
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
              {/* R60-19 (ECR-0067, « créer dossier »): the need becomes a round to simulate and compare — only with the valuation the person gave. */}
              {valuation && data.totalAMobiliser > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={async () => {
                    try {
                      await api.post('/fin/entreprise/levees', { libelle: t('business.need.roundLabel'), valorisationAvant: valuation, apport: data.totalAMobiliser });
                      setRound('ok');
                    } catch {
                      setRound('error');
                    }
                  }}
                >
                  {t('business.need.createRound')}
                </Button>
              )}
              {round && <p className={round === 'ok' ? 'business-muted' : 'form-error'}>{t(`business.need.round.${round}`)}</p>}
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
