import { useTranslation } from 'react-i18next';
import { CheckCircle2, Circle, Rocket } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { AdministrativeProgress } from './FreshnessMeasures.jsx';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import './Watch.css';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// R27 (2026-12-02, le client): « si on est une startup en création nous
// aurons en premier les différentes étapes de création d'une startup ensuite
// on accède au tableau de bord de gestion ». The home of a startup being
// created (PUB-03): its creation path, phase by phase. Some steps are counted
// from what is written (the workshop, the company file), the others are
// ticked. When every required step is done, « Ma startup est créée » opens
// the management dashboard (the organisation becomes an operating startup).
const PHASES = ['projet', 'formalites'];

export function StartupCreationPath({ can, run, tabs, onOpen, onCreated }) {
  const { t } = useTranslation();
  const path = useApi('/fin/entreprise/creation');
  const write = can('validation.write');
  if (path.status === 'loading' && !path.data) return <LoadingState />;
  if (!path.data) return null;
  const { steps, etapes, faites, total, pret } = path.data;
  const tick = (key, done) => run(() => api.put(`/fin/entreprise/creation/etapes/${key}`, { done }), 'startupCreation.saved').then((ok) => ok && path.reload());

  return (
    <section className="startup-creation" aria-labelledby="creation-title">
      <h2 id="creation-title">
        <Rocket size={18} aria-hidden="true" /> {t('startupCreation.title')}
      </h2>
      <p className="business-blocked-intro">{t('startupCreation.intro')}</p>
      <div className="creation-progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={faites} aria-label={t('startupCreation.progress', { done: faites, total })}>
        <span style={{ inlineSize: `${total ? Math.round((faites / total) * 100) : 0}%` }} />
      </div>
      <p className="creation-count">{t('startupCreation.progress', { done: faites, total })}</p>
      <AdministrativeProgress progression={path.data.progressionAdministrative} />

      <ol className="creation-steps creation-stages" aria-label={t('startupCreation.stages.title')}>
        {etapes.map((stage) => (
          <li key={stage.key} className={stage.etat === 'done' ? 'is-done' : ''}>
            <span className="creation-icon" aria-hidden="true">
              {stage.etat === 'done' ? <CheckCircle2 size={20} /> : <Circle size={20} />}
            </span>
            <div className="creation-body">
              <strong>{t(`startupCreation.stages.${stage.key}.title`)}</strong>
              <p>{t(`startupCreation.stages.${stage.key}.hint`)}</p>
              <p className="creation-count">
                {stage.key === 'execution'
                  ? stage.jalons
                    ? t('startupCreation.stages.milestones', { done: stage.jalonsAtteints, total: stage.jalons })
                    : t('startupCreation.stages.notStarted')
                  : t('startupCreation.stages.progress', { done: stage.faites, total: stage.total })}
              </p>
              {stage.tab && tabs.includes(stage.tab) && (
                <Button type="button" variant="ghost" onClick={() => onOpen(stage.tab)}>
                  {t(`startupCreation.open.${stage.tab}`)}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ol>

      {PHASES.map((phase) => (
        <div key={phase} className="creation-phase">
          <h3>{t(`startupCreation.phases.${phase}`)}</h3>
          <ol className="creation-steps">
            {steps
              .filter((step) => step.phase === phase)
              .map((step) => (
                <li key={step.key} className={step.done ? 'is-done' : ''}>
                  <span className="creation-icon" aria-hidden="true">
                    {step.done ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                  </span>
                  <div className="creation-body">
                    <strong>
                      {t(`startupCreation.steps.${step.key}.title`)}
                      {step.optional && <span className="label-tag">{t('startupCreation.optional')}</span>}
                    </strong>
                    <p>{t(`startupCreation.steps.${step.key}.hint`)}</p>
                    <div className="creation-actions">
                      {step.auto ? (
                        <span className="creation-auto">{t(step.done ? 'startupCreation.autoDone' : 'startupCreation.autoTodo')}</span>
                      ) : (
                        write && (
                          <label className="creation-tick">
                            <input type="checkbox" checked={step.done} onChange={(e) => tick(step.key, e.target.checked)} /> {fieldLabel(t('startupCreation.markDone'))}
                          </label>
                        )
                      )}
                      {step.tab && tabs.includes(step.tab) && (
                        <Button type="button" variant="ghost" onClick={() => onOpen(step.tab)}>
                          {t(`startupCreation.open.${step.tab}`)}
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
          </ol>
        </div>
      ))}

      <div className="creation-finish">
        <p>{t(pret ? 'startupCreation.readyText' : 'startupCreation.notReadyText')}</p>
        {can('org.update') && (
          <Button
            type="button"
            className="btn-lg"
            disabled={!pret}
            onClick={async () => {
              if (!window.confirm(t('startupCreation.confirm'))) return;
              const ok = await run(() => api.post('/fin/entreprise/creation/terminer', {}), 'startupCreation.created');
              if (ok) onCreated();
            }}
          >
            <Rocket size={18} aria-hidden="true" /> {t('startupCreation.finish')}
          </Button>
        )}
      </div>
    </section>
  );
}
