import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, CircleDashed, FlaskConical, Flag, Lightbulb, Trash2, XCircle } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import './Watch.css';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// R26 (2026-12-02): l'atelier de validation du start-uppeur (PUB-03, PUB-04):
// « Idée → marché → hypothèses → tests → plan → lancement ». Each hypothesis
// with its test, the criterion that says it holds, what was observed; the
// milestones of the project. The indicators are counted from them.
const KINDS = ['probleme', 'solution', 'marche', 'prix', 'canal', 'autre'];
const STATUS_ICONS = { a_tester: CircleDashed, en_test: FlaskConical, validee: CheckCircle2, invalidee: XCircle };

export function StartupValidationSection({ can, run }) {
  const { t, i18n } = useTranslation();
  const board = useApi('/fin/entreprise/validation');
  const write = can('validation.write');
  const [form, setForm] = useState({ kind: 'probleme', statement: '', test: '', criterion: '' });
  const [milestone, setMilestone] = useState({ label: '', dueDate: '' });
  const [results, setResults] = useState({});
  if (board.status === 'loading' && !board.data) return <LoadingState />;
  if (!board.data) return null;
  const { hypotheses, milestones, indicateurs: k } = board.data;
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) board.reload();
    return done;
  };
  const percent = k.tauxTestees === null ? null : `${Math.round(k.tauxTestees * 100)} %`;

  return (
    <section className="startup-validation" aria-labelledby="validation-title">
      <h2 id="validation-title">
        <Lightbulb size={18} aria-hidden="true" /> {t('startupValidation.title')}
      </h2>
      <p className="business-blocked-intro">{t('startupValidation.intro')}</p>

      <ul className="startup-stats">
        {[
          ['tested', k.hypotheses ? `${k.testees} / ${k.hypotheses}` : null],
          ['rate', percent],
          ['validated', k.hypotheses ? String(k.validees) : null],
          ['milestones', k.jalons ? `${k.jalonsAtteints} / ${k.jalons}` : null],
        ].map(([key, value]) => (
          <li key={key}>
            <span>{t(`startupValidation.kpis.${key}`)}</span>
            <strong>{value ?? t('fincludia.notComputed')}</strong>
          </li>
        ))}
      </ul>

      <h3>{t('startupValidation.hypothesesTitle')}</h3>
      {hypotheses.length === 0 ? (
        <p className="business-empty">{t('startupValidation.noHypothesis')}</p>
      ) : (
        <ul className="watch-list">
          {hypotheses.map((h) => {
            const Icon = STATUS_ICONS[h.status];
            return (
              <li key={h.id} className={`watch-card hyp-${h.status}`}>
                <div className="watch-card-top">
                  <span className="watch-theme">{t(`startupValidation.kinds.${h.kind}`)}</span>
                  <span className={`watch-state state-${h.status === 'validee' ? 'inForce' : h.status === 'invalidee' ? 'expired' : 'upcoming'}`}>
                    <Icon size={13} aria-hidden="true" /> {t(`startupValidation.statuses.${h.status}`)}
                    {h.testedAt ? ` · ${formatDate(i18n.language, h.testedAt)}` : ''}
                  </span>
                </div>
                <h3>{h.statement}</h3>
                {h.test && <p className="watch-ref">{t('startupValidation.testLine', { test: h.test })}</p>}
                {h.criterion && <p className="watch-ref">{t('startupValidation.criterionLine', { criterion: h.criterion })}</p>}
                {h.result && <p className="watch-summary">{t('startupValidation.resultLine', { result: h.result })}</p>}
                {write && (
                  <div className="watch-actions">
                    {h.status === 'a_tester' && (
                      <Button type="button" variant="secondary" onClick={() => act(() => api.put(`/fin/entreprise/validation/hypotheses/${h.id}`, { status: 'en_test' }), 'startupValidation.saved')}>
                        <FlaskConical size={15} aria-hidden="true" /> {t('startupValidation.start')}
                      </Button>
                    )}
                    {h.status !== 'validee' && h.status !== 'invalidee' && (
                      <>
                        <input
                          className="hyp-result"
                          value={results[h.id] ?? ''}
                          onChange={(e) => setResults((r) => ({ ...r, [h.id]: e.target.value }))}
                          placeholder={t('startupValidation.resultPlaceholder')}
                          aria-label={t('startupValidation.result')}
                          maxLength={1000}
                        />
                        <Button type="button" onClick={() => act(() => api.put(`/fin/entreprise/validation/hypotheses/${h.id}`, { status: 'validee', result: results[h.id] || null }), 'startupValidation.saved')}>
                          <CheckCircle2 size={15} aria-hidden="true" /> {t('startupValidation.validate')}
                        </Button>
                        <Button type="button" variant="ghost" onClick={() => act(() => api.put(`/fin/entreprise/validation/hypotheses/${h.id}`, { status: 'invalidee', result: results[h.id] || null }), 'startupValidation.saved')}>
                          <XCircle size={15} aria-hidden="true" /> {t('startupValidation.invalidate')}
                        </Button>
                      </>
                    )}
                    {(h.status === 'validee' || h.status === 'invalidee') && (
                      <Button type="button" variant="ghost" onClick={() => act(() => api.put(`/fin/entreprise/validation/hypotheses/${h.id}`, { status: 'en_test' }), 'startupValidation.saved')}>
                        {t('startupValidation.retest')}
                      </Button>
                    )}
                    <button type="button" className="inv-icon" aria-label={t('startupValidation.delete')} onClick={() => act(() => api.delete(`/fin/entreprise/validation/hypotheses/${h.id}`), 'startupValidation.deleted')}>
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {write && (
        <form
          className="business-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const done = await act(() => api.post('/fin/entreprise/validation/hypotheses', { kind: form.kind, statement: form.statement.trim(), test: form.test.trim() || null, criterion: form.criterion.trim() || null }), 'startupValidation.added');
            if (done) setForm({ kind: form.kind, statement: '', test: '', criterion: '' });
          }}
        >
          <h3>{t('startupValidation.newHypothesis')}</h3>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('startupValidation.kind'))}
              <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                {KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {t(`startupValidation.kinds.${kind}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="regw-wide">
              {fieldLabel(t('startupValidation.statement'))}
              <input value={form.statement} onChange={(e) => setForm({ ...form, statement: e.target.value })} required minLength={5} maxLength={500} placeholder={t('startupValidation.statementPlaceholder')} />
            </label>
          </div>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('startupValidation.test'))}
              <input value={form.test} onChange={(e) => setForm({ ...form, test: e.target.value })} maxLength={500} placeholder={t('startupValidation.testPlaceholder')} />
            </label>
            <label>
              {fieldLabel(t('startupValidation.criterion'))}
              <input value={form.criterion} onChange={(e) => setForm({ ...form, criterion: e.target.value })} maxLength={300} placeholder={t('startupValidation.criterionPlaceholder')} />
            </label>
          </div>
          <Button type="submit">{t('startupValidation.add')}</Button>
        </form>
      )}

      <h3>
        <Flag size={16} aria-hidden="true" /> {t('startupValidation.milestonesTitle')}
      </h3>
      {milestones.length === 0 ? (
        <p className="business-empty">{t('startupValidation.noMilestone')}</p>
      ) : (
        <ul className="business-late">
          {milestones.map((m) => (
            <li key={m.id}>
              <label className="business-late-label">
                <input type="checkbox" checked={Boolean(m.doneAt)} disabled={!write} onChange={(e) => act(() => api.put(`/fin/entreprise/validation/jalons/${m.id}`, { done: e.target.checked }), 'startupValidation.saved')} /> {m.label}
              </label>
              <span className="business-late-due">{m.dueDate ? formatDate(i18n.language, m.dueDate) : '—'}</span>
              {write && (
                <button type="button" className="inv-icon" aria-label={t('startupValidation.delete')} onClick={() => act(() => api.delete(`/fin/entreprise/validation/jalons/${m.id}`), 'startupValidation.deleted')}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {write && (
        <form
          className="business-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const done = await act(() => api.post('/fin/entreprise/validation/jalons', { label: milestone.label.trim(), dueDate: milestone.dueDate || null }), 'startupValidation.added');
            if (done) setMilestone({ label: '', dueDate: '' });
          }}
        >
          <div className="business-form-row">
            <label>
              {fieldLabel(t('startupValidation.milestone'))}
              <input value={milestone.label} onChange={(e) => setMilestone({ ...milestone, label: e.target.value })} required minLength={2} maxLength={200} placeholder={t('startupValidation.milestonePlaceholder')} />
            </label>
            <label>
              {fieldLabel(t('startupValidation.dueDate'))}
              <DateInput value={milestone.dueDate} onChange={(e) => setMilestone({ ...milestone, dueDate: e.target.value })} />
            </label>
          </div>
          <Button type="submit" variant="secondary">
            {t('startupValidation.addMilestone')}
          </Button>
        </form>
      )}
    </section>
  );
}
