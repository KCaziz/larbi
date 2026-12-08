import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Circle, Route } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import Button from '../../components/ui/Button.jsx';
import './Watch.css';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { tabLabelKey } from './businessTabs.js';

// R22-03 (2026-12-08): the start guide of the organisation's public, read from
// tab 09_PARCOURS of the professionals' referential. It replaces, in the
// professional and international spaces, the « premiers pas » of the personal
// budget management: each stage says what to do and opens the part where it
// is done; it is ticked by hand. Once every stage is done, the guide folds
// into one line, and can be opened again.
export function BusinessJourney({ can, run, tabs, publicKey, onOpen }) {
  const { t } = useTranslation();
  const journey = useApi('/fin/entreprise/parcours');
  const [open, setOpen] = useState(false);
  if (!journey.data || journey.data.total === 0) return null;
  const { etapes, faites, total, termine } = journey.data;
  const write = can('journey.write');
  const tick = (key, done) => run(() => api.put(`/fin/entreprise/parcours/etapes/${key}`, { done }), 'businessJourney.saved').then((ok) => ok && journey.reload());
  const shown = !termine || open;

  return (
    <section className="startup-creation business-journey" aria-labelledby="journey-title">
      <h2 id="journey-title">
        <Route size={18} aria-hidden="true" /> {t('businessJourney.title')}
      </h2>
      {termine ? (
        <div className="creation-finish">
          <p>{t('businessJourney.finished', { total })}</p>
          <Button type="button" variant="ghost" onClick={() => setOpen(!open)} aria-expanded={open}>
            {t(open ? 'businessJourney.hide' : 'businessJourney.show')}
          </Button>
        </div>
      ) : (
        <p className="business-blocked-intro">{t('businessJourney.intro')}</p>
      )}
      {shown && (
        <>
          <div className="creation-progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={faites} aria-label={t('businessJourney.progress', { done: faites, total })}>
            <span style={{ inlineSize: `${Math.round((faites / total) * 100)}%` }} />
          </div>
          <p className="creation-count">{t('businessJourney.progress', { done: faites, total })}</p>
          <ol className="creation-steps">
            {etapes.map((step) => (
              <li key={step.key} className={step.done ? 'is-done' : ''}>
                <span className="creation-icon" aria-hidden="true">
                  {step.done ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                </span>
                <div className="creation-body">
                  <strong>{t(`businessJourney.steps.${publicKey}.${step.key}.title`)}</strong>
                  <p>{t(`businessJourney.steps.${publicKey}.${step.key}.hint`)}</p>
                  <div className="creation-actions">
                    {write && (
                      <label className="creation-tick">
                        <input type="checkbox" checked={step.done} onChange={(e) => tick(step.key, e.target.checked)} /> {fieldLabel(t('businessJourney.markDone'))}
                      </label>
                    )}
                    {tabs.includes(step.tab) && (
                      <Button type="button" variant="ghost" onClick={() => onOpen(step.tab)}>
                        {t('businessJourney.open', { part: t(tabLabelKey(step.tab, publicKey)) })}
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
