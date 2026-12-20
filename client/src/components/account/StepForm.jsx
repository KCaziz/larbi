import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../ui/Button.jsx';
import { clearMissing, markMissing } from '../../lib/missingFields.js';
import './StepForm.css';

// 2026-12-20 (the client): « le formulaire est trop gros, découpe la page, mets quelques champs par page, en thèmes »,
// and « je veux une mention des champs manquants sur les champs eux-mêmes ». A form in steps: one theme at a time,
// « Précédent » / « Suivant », and a step is left only once its fields are given — the missing ones are flagged in
// red (lib/missingFields.js). The last step sends the form; if an earlier step still misses something, it is shown.
//
// steps: [{ key, title, content, missing: () => [element ids] }]
export default function StepForm({ steps, onSubmit, submitting = false, submitLabel, error, setError, disabled = false, footer = null }) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const [pending, setPending] = useState(null);
  const formRef = useRef(null);
  const current = Math.min(index, steps.length - 1);
  const last = current === steps.length - 1;

  // The fields of a step shown again are flagged once it is on screen.
  useEffect(() => {
    if (!pending || !formRef.current) return;
    markMissing(formRef.current, pending);
    setPending(null);
  }, [pending, current]);

  const missingOf = (i) => steps[i]?.missing?.() ?? [];
  const refuse = (ids) => {
    clearMissing(formRef.current);
    setError(t('forms.missingCount', { count: ids.length }));
  };

  const go = (next) => {
    setError(null);
    clearMissing(formRef.current);
    setIndex(next);
    formRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  };

  const next = () => {
    const ids = missingOf(current);
    if (ids.length > 0) {
      refuse(ids);
      markMissing(formRef.current, ids);
      return;
    }
    go(current + 1);
  };

  const submit = (event) => {
    event.preventDefault();
    if (!last) {
      next();
      return;
    }
    for (let i = 0; i < steps.length; i += 1) {
      const ids = missingOf(i);
      if (ids.length > 0) {
        refuse(ids);
        setIndex(i);
        setPending(ids);
        return;
      }
    }
    onSubmit(event);
  };

  return (
    <form ref={formRef} className="form-stack step-form" onSubmit={submit} noValidate data-own-check="1">
      {steps.length > 1 && (
        <>
          <p className="step-form-count" aria-live="polite">
            {t('forms.stepOf', { current: current + 1, total: steps.length, title: steps[current].title })}
          </p>
          <ol className="step-form-progress">
            {steps.map((step, i) => (
              <li key={step.key} className={i === current ? 'is-current' : i < current ? 'is-done' : undefined} aria-current={i === current ? 'step' : undefined}>
                <span className="step-form-dot">{i + 1}</span>
                <span className="step-form-title">{step.title}</span>
              </li>
            ))}
          </ol>
        </>
      )}

      <div key={steps[current].key} className="step-form-body">
        {steps[current].content}
      </div>

      {error && (
        <p className="form-status form-status-error" role="alert">
          {error}
        </p>
      )}

      <div className="step-form-actions">
        {current > 0 && (
          <Button type="button" variant="secondary" onClick={() => go(current - 1)}>
            {t('forms.previous')}
          </Button>
        )}
        <Button type="submit" className="btn-lg" disabled={disabled || (last && submitting)}>
          {last ? (submitting ? t('state.sending') : submitLabel) : t('forms.next')}
        </Button>
      </div>
      {footer}
    </form>
  );
}
