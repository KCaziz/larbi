import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BarChart3 } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import DateInput from '../../components/ui/DateInput.jsx';

// test.txt GP02-F019 to GP12-F018 (2026-12-23): the dashboard of the project's model. Each indicator says its formula and
// its source; one without its data is « non mesurable » with what is missing, never 0. The period is kept while browsing.

function shown(i, currency, t) {
  if (i.valeur === null || i.valeur === undefined) return t('business.projectKpis.notMeasurable');
  if (typeof i.valeur === 'string') return t(`business.projectKpis.states.${i.valeur}`, { defaultValue: i.valeur });
  if (i.unite === 'ratio') return `${Math.round(i.valeur * 1000) / 10} %`;
  if (i.unite === currency || i.unite === 'DZD') return formatAmount(i.valeur, currency);
  return i.unite ? `${i.valeur} ${i.unite}` : String(i.valeur);
}

export default function ProjectKpis({ base }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`business.projectKpis.${key}`, options);
  const [du, setDu] = useState('');
  const [au, setAu] = useState('');
  const query = new URLSearchParams(Object.entries({ du, au }).filter(([, v]) => v)).toString();
  const view = useApi(`${base}/kpi${query ? `?${query}` : ''}`);
  const d = view.data;
  if (!d || !d.applicable) return null;
  return (
    <div className="dia-shares" id="project-kpis">
      <h3 className="pilot-subtitle">
        <BarChart3 size={16} aria-hidden="true" /> {k('title', { model: d.modele })}
      </h3>
      <p className="inv-muted">{k('intro')}</p>
      <div className="business-form-row">
        <label>
          {k('from')}
          <DateInput value={du} onChange={(e) => setDu(e.target.value)} />
        </label>
        <label>
          {k('to')}
          <DateInput value={au} onChange={(e) => setAu(e.target.value)} />
        </label>
      </div>
      <ul className="prod-kpis">
        {d.indicateurs.map((i) => (
          <li key={i.cle} data-kpi={i.cle} className={i.etat === 'non_mesurable' ? 'is-muted' : i.etat === 'a_verifier' || i.etat === 'bloque' ? 'is-alert' : ''}>
            <span>{i.libelle}</span>
            <strong>{shown(i, d.devise, t)}</strong>
            {i.note && <small>{i.note}</small>}
            {(i.formule || i.source) && <small>{[i.formule, i.source].filter(Boolean).join(' · ')}</small>}
          </li>
        ))}
      </ul>
    </div>
  );
}
