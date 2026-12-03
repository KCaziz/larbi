import { useTranslation } from 'react-i18next';

// Progress of a learner in a formation. `progress` = { completed, total, percent }
// as computed by the server (the browser never computes or decides progress).
export default function ProgressBar({ progress }) {
  const { t } = useTranslation();
  return (
    <div className="learn-progress">
      <div
        className="learn-progress-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        aria-label={t('learn.progress.aria', { percent: progress.percent })}
      >
        <span style={{ width: `${progress.percent}%` }} />
      </div>
      <p className="learn-progress-text">
        <strong>{progress.percent}%</strong> ·{' '}
        {/* Audit 2026-12-03: the percentage is what finishing needs — said as such, the bonus lessons apart. */}
        {progress.requiredTotal > 0
          ? t('learn.progress.required', { completed: progress.requiredDone, total: progress.requiredTotal })
          : t('learn.progress.text', { completed: progress.completed, total: progress.total })}
        {progress.requiredQuizzes > 0 && <> · {t('learn.progress.quizzes', { passed: progress.requiredQuizzes - progress.requiredQuizzesRemaining, total: progress.requiredQuizzes })}</>}
        {progress.requiredTotal > 0 && progress.bonusTotal > 0 && <> · {t('learn.progress.bonus', { completed: progress.bonusDone, total: progress.bonusTotal })}</>}
      </p>
    </div>
  );
}
