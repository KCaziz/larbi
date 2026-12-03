import { useEffect, useRef, useState } from 'react';
import { ArrowDown, CircleCheck, Lock, PencilLine } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api, errorKey } from '../../lib/api.js';
import Button from '../ui/Button.jsx';
import BlockRenderer from '../blocks/BlockRenderer.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// R24 (2026-11-30, test.txt « coté formations »): a lesson read one part at a
// time. The parts already validated stay readable (going back), the current
// one ends with « Continuer » — or, for an exercise, with its question, whose
// answer the server checks — and the next parts are only announced, never
// shown (the server does not even send them).
export default function LessonParts({ slug, courseId, course, onProgress }) {
  const { t } = useTranslation();
  const [choice, setChoice] = useState({});
  const [feedback, setFeedback] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lastShown = useRef(course.parts.length);
  const refs = useRef({});

  // A part just opened: bring it into view.
  useEffect(() => {
    if (course.parts.length > lastShown.current) refs.current[course.parts.length - 1]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    lastShown.current = course.parts.length;
  }, [course.parts.length]);

  const validate = async (part) => {
    setBusy(true);
    setError('');
    try {
      const body = part.choices.length ? { answer: choice[part.index] } : undefined;
      const res = await api.post(`/learn/formations/${slug}/courses/${courseId}/parties/${part.index}`, body);
      setFeedback((f) => ({ ...f, [part.index]: res }));
      if (res.correct) await onProgress();
    } catch (err) {
      setError(t(errorKey(err)));
    } finally {
      setBusy(false);
    }
  };

  const total = course.partCount;
  const lastIndex = total - 1;

  return (
    <div className="learn-parts">
      <ol className="learn-parts-steps" aria-label={t('learn.parts.steps')}>
        {Array.from({ length: total }, (_, i) => (
          <li key={i} className={i < course.partsDone ? 'done' : i === course.partsDone ? 'current' : 'locked'} aria-current={i === course.partsDone ? 'step' : undefined}>
            <span className="sr-only">{t('learn.parts.partOf', { n: i + 1, total })}</span>
          </li>
        ))}
      </ol>

      {course.parts.map((part) => {
        const isCurrent = !part.validated;
        const asks = part.choices.length > 0;
        const answer = feedback[part.index];
        return (
          <section key={part.index} ref={(el) => (refs.current[part.index] = el)} className={`learn-part ${part.kind === 'exercise' ? 'is-exercise' : ''} ${isCurrent ? 'is-current' : 'is-done'}`} aria-labelledby={`part-${part.index}`}>
            <header className="learn-part-head">
              <span className="learn-part-number">{t('learn.parts.partOf', { n: part.index + 1, total })}</span>
              {part.kind === 'exercise' && (
                <span className="learn-chip learn-chip-exercise">
                  <PencilLine size={13} strokeWidth={2} aria-hidden="true" /> {t('learn.parts.exercise')}
                </span>
              )}
              {part.validated && (
                <span className="learn-chip learn-chip-done">
                  <CircleCheck size={13} strokeWidth={2} aria-hidden="true" /> {t('learn.parts.validated')}
                </span>
              )}
            </header>
            <h2 id={`part-${part.index}`} className={part.title ? '' : 'sr-only'}>
              {part.title || t('learn.parts.partOf', { n: part.index + 1, total })}
            </h2>

            {part.blocks.length > 0 && <BlockRenderer blocks={part.blocks} />}

            {part.kind === 'exercise' && part.question && (
              <fieldset className="learn-part-question" disabled={part.validated || busy}>
                <legend>{part.question}</legend>
                {asks &&
                  part.choices.map((label, i) => (
                    <label key={i} className="learn-part-choice">
                      <input type="radio" name={`part-${part.index}`} checked={choice[part.index] === i} onChange={() => setChoice((c) => ({ ...c, [part.index]: i }))} />
                      <span>{fieldLabel(label)}</span>
                    </label>
                  ))}
              </fieldset>
            )}
            {answer && !answer.correct && (
              <p className="cms-inline-message error" role="alert">
                {t('learn.parts.wrong')}
              </p>
            )}
            {(part.explanation || answer?.explanation) && (
              <p className="cms-inline-message ok" role="status">
                {part.explanation || answer.explanation}
              </p>
            )}

            {isCurrent && (part.index < lastIndex || part.kind === 'exercise') && (
              <div className="learn-part-actions">
                {error && (
                  <p className="cms-inline-message error" role="alert">
                    {error}
                  </p>
                )}
                <Button onClick={() => validate(part)} disabled={busy || (asks && choice[part.index] === undefined)}>
                  {asks ? t('learn.parts.check') : part.kind === 'exercise' ? t('learn.parts.exerciseDone') : t('learn.parts.continue')}
                  {!asks && <ArrowDown size={16} strokeWidth={1.9} aria-hidden="true" />}
                </Button>
              </div>
            )}
          </section>
        );
      })}

      {course.parts.length < total && (
        <p className="learn-parts-next">
          <Lock size={15} strokeWidth={1.8} aria-hidden="true" /> {t('learn.parts.nextLocked', { count: total - course.parts.length })}
        </p>
      )}
    </div>
  );
}
