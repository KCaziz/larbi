import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { measureValue } from './SalesMeasures.jsx';

// R61-3 (2026-12-22): what each position requires — a skill, its level and its weight in the competence index, as the
// organisation sets them. Without them, coverage and index stay « not computed ».

export function PositionRequirements({ requirements = [], positions = [], manage, run }) {
  const { t } = useTranslation();
  const listId = useId();
  const [form, setForm] = useState({ position: positions[0] ?? '', skill: '', level: '2', weight: '1' });
  const byPosition = requirements.reduce((map, r) => map.set(r.position, [...(map.get(r.position) ?? []), r]), new Map());
  return (
    <div className="trade-details" data-requirements>
      <h3 className="pilot-subtitle">{t('hrMeasures.requirementsTitle')}</h3>
      <p className="inv-muted inv-note">{t('hrMeasures.requirementsIntro')}</p>
      {byPosition.size === 0 ? (
        <p className="business-empty">{t('hrMeasures.noRequirement')}</p>
      ) : (
        <ul className="trade-pieces">
          {[...byPosition.entries()].map(([position, rows]) => (
            <li key={position}>
              <strong>{position}</strong>
              <span>
                {rows.map((r) => (
                  <span key={r.id} className="inv-muted">
                    {' '}
                    {t('hrMeasures.requirementLine', { skill: r.skill, level: t(`business.staff.levels.${r.level}`), weight: r.weight })}
                    {manage && (
                      <Button type="button" variant="ghost" aria-label={t('hrMeasures.removeRequirement', { skill: r.skill, position })} onClick={() => run(() => api.delete(`/fin/entreprise/rh/exigences/${r.id}`), 'business.staff.saved')}>
                        <Trash2 size={14} aria-hidden="true" />
                      </Button>
                    )}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
      {manage && (
        <form
          className="business-form business-payment"
          onSubmit={async (e) => {
            e.preventDefault();
            const body = { position: form.position.trim(), skill: form.skill.trim(), level: Number(form.level), weight: Number(form.weight) };
            if (await run(() => api.post('/fin/entreprise/rh/exigences', body), 'business.staff.saved')) setForm((p) => ({ ...p, skill: '' }));
          }}
        >
          <label>
            {fieldLabel(t('hrMeasures.position'))}
            <input list={listId} value={form.position} onChange={(e) => setForm((p) => ({ ...p, position: e.target.value }))} maxLength={120} required />
            <datalist id={listId}>
              {positions.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </label>
          <label>
            {fieldLabel(t('business.staff.skill'))}
            <input value={form.skill} onChange={(e) => setForm((p) => ({ ...p, skill: e.target.value }))} maxLength={120} required />
          </label>
          <label>
            {fieldLabel(t('hrMeasures.requiredLevel'))}
            <select value={form.level} onChange={(e) => setForm((p) => ({ ...p, level: e.target.value }))}>
              {[1, 2, 3, 4].map((l) => (
                <option key={l} value={l}>
                  {t(`business.staff.levels.${l}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(t('hrMeasures.weight'))}
            <input type="number" min="0.1" max="100" step="0.1" value={form.weight} onChange={(e) => setForm((p) => ({ ...p, weight: e.target.value }))} required />
          </label>
          <Button type="submit" variant="secondary">
            {t('hrMeasures.addRequirement')}
          </Button>
        </form>
      )}
    </div>
  );
}

/** Coverage and index of one employee's position, and the skills still below the required level. */
export function SkillCoverage({ coverage }) {
  const { t, i18n } = useTranslation();
  if (!coverage) return null;
  const rate = measureValue(t, i18n.language, coverage.couverture);
  if (rate === null) return <p className="inv-muted inv-note">{t('hrMeasures.noRequirementFor')}</p>;
  return (
    <p className="inv-muted inv-note" data-measure="couvertureCompetences">
      {t('hrMeasures.coverageLine', {
        rate,
        compliant: coverage.couverture.entrees.competencesConformes,
        required: coverage.couverture.entrees.competencesRequises,
        index: measureValue(t, i18n.language, coverage.indice) ?? t('fincludia.notComputed'),
      })}
      {coverage.manquantes.length > 0 && ` · ${t('hrMeasures.missing', { list: coverage.manquantes.map((m) => m.skill).join(', ') })}`}
    </p>
  );
}
