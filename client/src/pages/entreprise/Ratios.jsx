import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Gauge } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt E4 (2026-12-22) — ECR-0092 « Ratios de performance ». The server computes each ratio from the validated books, with its
// numerator, its denominator and its history; this page lays them out and keeps the organisation's own limits.

const PATH = '/fin/entreprise/ratios';

function show(ratio, language, t) {
  if (ratio.valeur === null) return t('business.ratios.notComputed');
  const n = new Intl.NumberFormat(language, { maximumFractionDigits: ratio.kind === 'share' ? 1 : 2 });
  if (ratio.kind === 'share') return `${n.format(ratio.valeur * 100)} %`;
  if (ratio.kind === 'days') return t('business.ratios.days', { count: n.format(ratio.valeur) });
  if (ratio.kind === 'years') return t('business.ratios.years', { count: n.format(ratio.valeur) });
  return n.format(ratio.valeur);
}

export function RatiosSection({ can, run }) {
  const { t, i18n } = useTranslation();
  const state = useApi(PATH);
  const data = state.data;
  if (!data) return state.status === 'loading' ? <LoadingState /> : null;
  const write = can('ratios.write');
  const after = async (action, okKey) => {
    const ok = await run(action, okKey);
    if (ok) state.reload();
    return ok;
  };
  return (
    <section aria-labelledby="ratios-title">
      <h2 id="ratios-title">
        <Gauge size={18} aria-hidden="true" /> {t('business.ratios.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.ratios.intro')}</p>
      {!data.saisies && <p className="business-hint">{t('business.ratios.noEntries')}</p>}
      {data.provisoire && <p className="business-hint">{t('business.ratios.provisional')}</p>}
      <p className="business-muted">{t('business.ratios.noReference')}</p>
      {data.familles.map((family) => (
        <div key={family}>
          <h3>{t(`business.ratios.families.${family}`)}</h3>
          <ul className="business-documents">
            {data.ratios
              .filter((r) => r.family === family)
              .map((r) => (
                <Ratio key={r.id} ratio={r} write={write} after={after} language={i18n.language} />
              ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function Ratio({ ratio, write, after, language }) {
  const { t } = useTranslation();
  const [min, setMin] = useState(ratio.limite?.min ?? '');
  const [max, setMax] = useState(ratio.limite?.max ?? '');
  const number = (v) => (String(v).trim() === '' ? null : Number(String(v).replace(',', '.')));
  const label = t(`business.ratios.names.${ratio.id}`);
  const previous = ratio.historique.find((h) => h.valeur !== null);
  return (
    <li className={`business-document${ratio.alerte ? ' is-alert' : ''}`}>
      <div>
        <strong>{label}</strong> : <span id={`ratio-${ratio.id}`}>{show(ratio, language, t)}</span>
        {ratio.alerte && <span className="business-muted"> — {t(`business.ratios.alert.${ratio.alerte}`)}</span>}
        <p className="business-muted">{t(`business.ratios.formulas.${ratio.id}`)}</p>
        {ratio.valeur !== null && (
          <p className="business-muted">
            {t('business.ratios.parts', { numerator: ratio.numerator / 100, denominator: ratio.denominator / 100 })}
          </p>
        )}
        {ratio.valeur === null && ratio.reason && <p className="business-muted">{t(`business.ratios.reasons.${ratio.reason}`)}</p>}
        {previous && <p className="business-muted">{t('business.ratios.history', { date: previous.au, value: show({ ...ratio, valeur: previous.valeur }, language, t) })}</p>}
      </div>
      {write && (
        <form
          className="business-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const lo = number(min);
            const hi = number(max);
            if ((lo !== null && Number.isNaN(lo)) || (hi !== null && Number.isNaN(hi))) return;
            await after(() => api.put(`${PATH}/${ratio.id}/limites`, { min: lo, max: hi }), 'business.ratios.limitSaved');
          }}
        >
          <div className="business-form-row">
            <label>
              {fieldLabel(`${t('business.ratios.min')} (${t('business.prod.optional')})`)}
              <input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} />
            </label>
            <label>
              {fieldLabel(`${t('business.ratios.max')} (${t('business.prod.optional')})`)}
              <input inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} />
            </label>
          </div>
          <Button type="submit" variant="secondary">
            {t('business.ratios.limitSave')}
          </Button>
        </form>
      )}
    </li>
  );
}
