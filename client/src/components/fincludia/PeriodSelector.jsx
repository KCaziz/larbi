import { useTranslation } from 'react-i18next';
import { PERIODS } from '../../lib/finControls.js';
import './Fincludia.css';
import DateInput from '../ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// The period selector of the connected space (P1-12): week, month, 90 days,
// year. The client's four windows, in the client's order, and nothing else —
// an arbitrary date range is a different control and a different question.
//
// A radio group, not a row of buttons: the four options are mutually exclusive
// and one of them is always chosen, which is what a radio group means. The
// consequence is free keyboard behaviour (arrow keys move between options) and
// a state a screen reader announces as "mois, 2 sur 4" rather than as four
// unrelated buttons.
// `custom` / `onCustomChange`: the two dates of « Période » (ACC-05). A
// screen that does not offer a free range simply passes `periods` without it.
export default function PeriodSelector({ value, onChange, name = 'fin-period', label = null, periods = PERIODS.filter((p) => p !== 'periode'), custom = null, onCustomChange = null }) {
  const { t } = useTranslation();

  return (
    <fieldset className="fin-period">
      <legend>{fieldLabel(label ?? t('fincludia.period.legend'))}</legend>
      <div className="fin-period-options">
        {periods.map((period) => (
          <label key={period} className={value === period ? 'fin-period-option checked' : 'fin-period-option'}>
            <input
              type="radio"
              name={name}
              value={period}
              checked={value === period}
              onChange={() => onChange(period)}
            />
            <span>{fieldLabel(t(`fincludia.period.${period}`))}</span>
          </label>
        ))}
      </div>
      {value === 'periode' && onCustomChange && (
        <div className="fin-period-custom">
          <label>
            {fieldLabel(t('myMoney.from'))}
            <DateInput value={custom?.from ?? ''} onChange={(event) => onCustomChange({ ...custom, from: event.target.value })} />
          </label>
          <label>
            {fieldLabel(t('myMoney.to'))}
            <DateInput value={custom?.to ?? ''} onChange={(event) => onCustomChange({ ...custom, to: event.target.value })} />
          </label>
        </div>
      )}
    </fieldset>
  );
}
