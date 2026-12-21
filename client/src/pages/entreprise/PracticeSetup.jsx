import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Stethoscope, Check } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { WILAYAS } from '../../lib/wilayas.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import './Watch.css';

// R57-2 — ECR-0020 « Paramétrer mon exercice » (profession libérale): the profile of the practice in five steps, what is still
// missing, and the next obligations those answers give. Each step saves on its own, with the endpoints the rest of the space
// already uses; nothing here is required to go on working.

const STEPS = ['specialite', 'forme', 'wilaya', 'regime', 'debut'];
const FORMS = ['profession_liberale', 'micro_entreprise', 'autre'];
const REGIMES = ['bnc', 'irg', 'reel', 'ifu'];

export function PracticeSetup({ business, can, run, onOpen = null }) {
  const { t, i18n } = useTranslation();
  const profile = useApi('/fin/entreprise/pratique', { keep: true });
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState({ specialite: '', forme: '', wilaya: '', regime: '', debut: '' });
  const [step, setStep] = useState(null);
  if (profile.status === 'loading' && !profile.data) return <LoadingState />;
  const p = profile.data;
  if (!p) return null;
  const todo = p.manquants.length > 0 || p.verificationManquante.length > 0;
  const given = Object.fromEntries(p.etapes.map((s) => [s.cle, s.valeur]));
  const writable = can('org.update') && can('tax.write');
  const set = (key) => (event) => setAnswers((a) => ({ ...a, [key]: event.target.value }));
  const first = STEPS.find((s) => p.manquants.includes(s)) ?? STEPS[0];
  const current = step ?? first;

  const save = async (key) => {
    const value = answers[key].trim();
    if (!value) return;
    const calls = {
      specialite: () => api.put('/fin/entreprise', { activity: value }, { ifMatch: business.version }),
      forme: () => api.put('/fin/entreprise', { legalForm: value }, { ifMatch: business.version }),
      wilaya: () => api.put('/fin/entreprise', { wilaya: value }, { ifMatch: business.version }),
      regime: () => api.put('/fin/entreprise/fiscalite/regime', { regime: value }),
      debut: () => api.put('/fin/entreprise/fiscalite/debut-activite', { startedAt: value }),
    };
    const done = await run(calls[key], 'practice.saved');
    if (done !== false) {
      setAnswers((a) => ({ ...a, [key]: '' }));
      setStep(STEPS[STEPS.indexOf(key) + 1] ?? null);
      profile.reload();
    }
  };

  const field = (key) => {
    if (key === 'forme')
      return (
        <select value={answers.forme} onChange={set('forme')} aria-label={t('practice.steps.forme')}>
          <option value="">{t('practice.choose')}</option>
          {FORMS.map((f) => (
            <option key={f} value={f}>
              {t(`business.org.legalForms.${f}`)}
            </option>
          ))}
        </select>
      );
    if (key === 'wilaya')
      return (
        <select value={answers.wilaya} onChange={set('wilaya')} aria-label={t('practice.steps.wilaya')}>
          <option value="">{t('practice.choose')}</option>
          {WILAYAS.map((w) => (
            <option key={w} value={w}>
              {w}
            </option>
          ))}
        </select>
      );
    if (key === 'regime')
      return (
        <select value={answers.regime} onChange={set('regime')} aria-label={t('practice.steps.regime')}>
          <option value="">{t('practice.choose')}</option>
          {REGIMES.map((r) => (
            <option key={r} value={r}>
              {t(`tax.regimes.${r}`)}
            </option>
          ))}
        </select>
      );
    if (key === 'debut') return <input type="date" value={answers.debut} onChange={set('debut')} aria-label={t('practice.steps.debut')} />;
    return <input value={answers.specialite} onChange={set('specialite')} maxLength={160} aria-label={t('practice.steps.specialite')} />;
  };
  const shown = (key) => {
    const v = given[key];
    if (!v) return t('practice.notGiven');
    if (key === 'forme') return t(`business.org.legalForms.${v}`, { defaultValue: v });
    if (key === 'regime') return t(`tax.regimes.${v}`, { defaultValue: v });
    if (key === 'debut') return formatDate(i18n.language, v);
    return v;
  };

  return (
    <section className="startup-validation" aria-labelledby="practice-title">
      <h2 id="practice-title">
        <Stethoscope size={18} aria-hidden="true" /> {t('practice.title')}
      </h2>
      <p className="business-blocked-intro">{t(todo ? 'practice.introTodo' : 'practice.intro')}</p>
      <p className="inv-muted">{t('practice.sensitive')}</p>

      <ol className="business-late">
        {STEPS.map((key, index) => (
          <li key={key}>
            <span className="business-late-label">
              {p.etapes[index].renseigne ? <Check size={14} aria-hidden="true" /> : null} {t(`practice.steps.${key}`)}
            </span>
            <span className="business-late-amount">{shown(key)}</span>
          </li>
        ))}
      </ol>

      {p.verificationManquante.includes('orderNumber') && <p className="form-error">{t('practice.orderMissing')}</p>}
      {p.regime.aValider && (
        <p className="form-error" role="alert">
          {t('practice.regimeCheck', { declared: t(`tax.regimes.${p.regime.declare}`), usual: t(`tax.regimes.${p.regime.habituel}`) })}
        </p>
      )}

      {writable && (todo || open) && (
        <div className="business-form">
          <h3>{t('practice.stepTitle', { n: STEPS.indexOf(current) + 1, total: STEPS.length, name: t(`practice.steps.${current}`) })}</h3>
          <label>
            {t(`practice.steps.${current}`)}
            {field(current)}
          </label>
          <div className="business-actions">
            <Button type="button" onClick={() => save(current)} disabled={!answers[current].trim()}>
              {t('practice.saveNext')}
            </Button>
            {STEPS.map((s) => (
              <Button key={s} type="button" variant="ghost" onClick={() => setStep(s)} aria-current={s === current ? 'step' : undefined}>
                {STEPS.indexOf(s) + 1}
              </Button>
            ))}
          </div>
        </div>
      )}
      {writable && !todo && !open && (
        <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
          {t('practice.edit')}
        </Button>
      )}

      <h3>{t('practice.nextTitle')}</h3>
      {p.obligations.length === 0 ? (
        <p className="business-empty">{t('practice.nextEmpty')}</p>
      ) : (
        <ul className="business-late">
          {p.obligations.map((o) => (
            <li key={`${o.obligation}-${o.period}`}>
              <span className="business-late-label">
                {o.form} — {o.period}
              </span>
              <span className="business-late-amount">
                {formatDate(i18n.language, o.dueAt)} {o.status === 'late' ? `(${t('practice.late')})` : `(${t('practice.inDays', { count: o.jours })})`}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="inv-muted">{t('practice.indicative')}</p>
      <div className="business-actions">
        {onOpen && (
          <Button type="button" variant="secondary" onClick={() => onOpen('accounting')}>
            {t('practice.seeObligations')}
          </Button>
        )}
        {onOpen && can('members.manage') && (
          <Button type="button" variant="secondary" onClick={() => onOpen('team')}>
            {t('practice.addMember')}
          </Button>
        )}
      </div>
    </section>
  );
}
