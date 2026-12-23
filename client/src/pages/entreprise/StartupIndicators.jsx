import { useTranslation } from 'react-i18next';
import { Gauge } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import LoadingState from '../../components/ui/LoadingState.jsx';

// QUESTIONS_AU_CLIENT points 10 to 13 (validated 2026-12-22) — stage and label, prospects converted, pilot progress and sprint
// velocity, each computed from what the organisation entered; a missing figure says « non calculé ».

const STAGES = ['idee', 'prototype', 'mvp', 'commercialisation', 'croissance'];
const pct = (x) => (x === null ? null : `${Math.round(x * 1000) / 10} %`);

export function StartupIndicatorsSection({ can, run }) {
  const { t } = useTranslation();
  const state = useApi('/fin/entreprise/indicateurs-pilotage');
  const clients = useApi('/fin/entreprise/tiers?kind=client');
  const data = state.data;
  if (!data) return state.status === 'loading' ? <LoadingState /> : null;
  const none = t('business.startupIndicators.notComputed');
  const after = async (action, key) => {
    const ok = await run(action, key);
    if (ok) {
      state.reload();
      clients.reload();
    }
  };
  const s = data.stadeLabel;
  const p = data.prospectsConvertis;
  const g = data.progressionPilotage;
  const v = data.velociteSprint;
  const list = clients.data?.tiers ?? clients.data ?? [];
  return (
    <section aria-labelledby="startup-ind-title">
      <h2 id="startup-ind-title">
        <Gauge size={18} aria-hidden="true" /> {t('business.startupIndicators.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.startupIndicators.intro', { du: data.periode.du, au: data.periode.au })}</p>
      <ul className="prod-kpis">
        <li>
          <span>{t('business.startupIndicators.stage')}</span>
          <strong>{s.stade ? t(`identity.profile.options.stage.${s.stade}`) : none}</strong>
          <small>{s.label.actif ? t('business.startupIndicators.labelUntil', { date: s.label.finLe }) : t('business.startupIndicators.noLabel')}</small>
        </li>
        <li>
          <span>{t('business.startupIndicators.prospects')}</span>
          <strong>{pct(p.taux) ?? none}</strong>
          <small>{t('business.startupIndicators.prospectsDetail', { convertis: p.convertis, prospects: p.prospects })}</small>
        </li>
        <li>
          <span>{t('business.startupIndicators.pilot')}</span>
          <strong>{pct(g.taux) ?? none}</strong>
          <small>{t('business.startupIndicators.pilotDetail', { terminees: g.terminees, total: g.total })}</small>
        </li>
        <li>
          <span>{t('business.startupIndicators.velocity')}</span>
          <strong>{v.velocite ?? none}</strong>
          <small>{v.velocite === null ? t('business.startupIndicators.velocityYoung') : t('business.startupIndicators.velocityDetail', { n: v.sprints.length })}</small>
        </li>
      </ul>
      {can('org.update') && (
        <label>
          {t('business.startupIndicators.setStage')}{' '}
          <select value={s.stade ?? ''} onChange={(e) => after(() => api.put('/fin/entreprise/stade', { stage: e.target.value || null }), 'business.startupIndicators.saved')}>
            <option value="">{t('business.startupIndicators.noStage')}</option>
            {STAGES.map((k) => (
              <option key={k} value={k}>
                {t(`identity.profile.options.stage.${k}`)}
              </option>
            ))}
          </select>
        </label>
      )}
      {can('contacts.write') && list.length > 0 && (
        <>
          <h3>{t('business.startupIndicators.prospectsTitle')}</h3>
          <ul className="business-documents">
            {list.map((c) => (
              <li key={c.id} className="business-document">
                <label>
                  <input type="checkbox" checked={Boolean(c.prospectAt)} onChange={(e) => after(() => api.put(`/fin/entreprise/tiers/${c.id}/prospect`, { prospect: e.target.checked }), 'business.startupIndicators.saved')} /> {c.name}
                </label>
                {c.prospectAt && <small>{t('business.startupIndicators.prospectSince', { date: String(c.prospectAt).slice(0, 10) })}</small>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
