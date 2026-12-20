import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import { fromMinorUnits, toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import ColorPicker from '../../components/fincludia/ColorPicker.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// The pieces of « Mes comptes » that the list, the detail, the form and the
// transfer screens share (P8-25: each screen of the client at its own
// address, COM-02 to COM-04).

// COM-03: the balance at the end of each of the last six months, as a list
// that reads without the chart (and a bar beside each value for the eye).
export function BalanceHistory({ account }) {
  const { t, i18n } = useTranslation();
  const history = useApi(`/fin/comptes/${account.id}/historique`);
  if (history.status === 'loading') return <LoadingState />;
  if (history.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={history.reload} />;
  const points = history.data.points;
  const max = Math.max(1, ...points.map((point) => Math.abs(point.solde ?? 0)));
  return (
    <ul className="accounts-curve" aria-label={t('accounts.balanceCurve')}>
      {points.map((point) => (
        <li key={point.month}>
          {/* Audit 2026-12-03: the month by its name, never « 2026-07 ». */}
          <span className="accounts-curve-month">{point.depart ? t('accounts.startPoint') : new Date(`${point.month}-01T00:00:00Z`).toLocaleDateString(i18n.language, { month: 'short', year: 'numeric', timeZone: 'UTC' })}</span>
          <span className="accounts-curve-bar" aria-hidden="true">
            <span style={{ inlineSize: `${(Math.abs(point.solde ?? 0) / max) * 100}%` }} className={point.solde < 0 ? 'negative' : ''} />
          </span>
          <span className="accounts-curve-value">{point.solde === null ? '—' : formatAmount(i18n.language, point.solde, account.currency)}</span>
        </li>
      ))}
    </ul>
  );
}

export function AccountForm({ types, currency, initial, onSubmit }) {
  const { t } = useTranslation();
  const [state, setState] = useState(() => ({
    label: initial?.label ?? '',
    type: initial?.type ?? types[0]?.id ?? 'AC-01',
    opening: initial ? fromMinorUnits(initial.openingBalance, initial.currency) : '0',
    openingDate: (initial?.openingDate ? new Date(initial.openingDate) : new Date()).toISOString().slice(0, 10),
    color: null,
    // P10-05: the account's currency, chosen once (it decides how every
    // movement on it reads).
    currency: initial?.currency ?? currency,
    // Recette (2026-11-11): said at creation, not only when editing — does this
    // account count in the global balance and figures, or is it computed on
    // its own? The type's default is proposed (a loan or a receivable apart).
    includeInTotal: null,
    includeInNetWorth: null,
  }));
  const currencies = useApi('/fin/devises');
  const accountCurrency = state.currency;
  const chosenType = types.find((type) => type.id === state.type);
  const inTotal = state.includeInTotal ?? chosenType?.includeInTotal ?? true;
  const inNetWorth = state.includeInNetWorth ?? chosenType?.includeInNetWorth ?? true;
  const [error, setError] = useState(null);

  const submit = (event) => {
    event.preventDefault();
    const openingBalance = toMinorUnits(state.opening, accountCurrency, { allowZero: true });
    if (openingBalance === null) {
      setError(t('accounts.errors.amount'));
      return;
    }
    setError(null);
    onSubmit({ label: state.label.trim(), type: state.type, currency: accountCurrency, openingBalance, openingDate: new Date(state.openingDate).toISOString(), includeInTotal: inTotal, includeInNetWorth: inNetWorth, ...(state.color ? { color: state.color } : {}) });
  };

  return (
    <form className="accounts-form" onSubmit={submit}>
      <div className="fin-field">
        <label htmlFor="account-label">{fieldLabel(t('accounts.fields.label'))}</label>
        <input id="account-label" value={state.label} maxLength={80} required onChange={(event) => setState({ ...state, label: event.target.value })} />
      </div>
      <div className="fin-field">
        <label htmlFor="account-type">{fieldLabel(t('accounts.fields.type'))}</label>
        <select id="account-type" value={state.type} onChange={(event) => setState({ ...state, type: event.target.value, includeInTotal: null, includeInNetWorth: null })}>
          {types.map((type) => (
            <option key={type.id} value={type.id}>
              {t(`accounts.typeNames.${type.id}`, { defaultValue: type.label })}
            </option>
          ))}
        </select>
        <p className="fin-hint">{types.find((type) => type.id === state.type)?.rule}</p>
      </div>
      <div className="fin-field">
        <label htmlFor="account-currency">{fieldLabel(t('accounts.fields.currency'))}</label>
        <select id="account-currency" value={state.currency} onChange={(event) => setState({ ...state, currency: event.target.value })}>
          {(currencies.data?.devises ?? [currency]).map((code) => (
            <option key={code} value={code}>
              {t(`currencies.${code}`, code)}
            </option>
          ))}
        </select>
        {state.currency !== (currencies.data?.officielle ?? 'DZD') && <p className="fin-hint">{t('accounts.foreignHint')}</p>}
      </div>
      <div className="fin-field">
        <label htmlFor="account-opening">{fieldLabel(t('accounts.fields.opening', { currency: accountCurrency }))}</label>
        <input id="account-opening" inputMode="decimal" value={state.opening} onChange={(event) => setState({ ...state, opening: event.target.value })} aria-invalid={Boolean(error)} />
        {error && <p className="form-error">{error}</p>}
      </div>
      <div className="fin-field">
        <label htmlFor="account-opening-date">{fieldLabel(t('accounts.fields.openingDate'))}</label>
        <DateInput id="account-opening-date" value={state.openingDate} required onChange={(event) => setState({ ...state, openingDate: event.target.value })} />
      </div>
      <fieldset className="accounts-include">
        <legend>{fieldLabel(t('accounts.include.title'))}</legend>
        <label>
          <input type="checkbox" checked={inTotal} onChange={(event) => setState({ ...state, includeInTotal: event.target.checked })} />
          {fieldLabel(t('accounts.fields.includeInTotal'))}
        </label>
        <p className="fin-hint">{t(inTotal ? 'accounts.include.totalYes' : 'accounts.include.totalNo')}</p>
        <label>
          <input type="checkbox" checked={inNetWorth} onChange={(event) => setState({ ...state, includeInNetWorth: event.target.checked })} />
          {fieldLabel(t('accounts.fields.includeInNetWorth'))}
        </label>
        <p className="fin-hint">{t(inNetWorth ? 'accounts.include.netWorthYes' : 'accounts.include.netWorthNo')}</p>
        <p className="fin-hint">{t('accounts.include.later')}</p>
      </fieldset>
      {/* P10-02 */}
      <ColorPicker name="account-color" value={state.color} onChange={(color) => setState({ ...state, color })} />
      <Button type="submit">{t('accounts.save')}</Button>
    </form>
  );
}

// Correcting an account: what tab 04B lets the person change. The type and the
// currency are shown, not changed — they decide how every past movement reads.
// Recette R11-11: the starting balance and its date are here too, with every
// detail of the account, so a balance entered twice can be put right.
export function AccountEditForm({ account, types = [], onSubmit }) {
  const { t, i18n } = useTranslation();
  const money = (value) => (value === null || value === undefined ? '' : fromMinorUnits(value, account.currency));
  const [state, setState] = useState({
    label: account.label,
    opening: money(account.openingBalance ?? 0),
    openingDate: (account.openingDate ? new Date(account.openingDate) : new Date()).toISOString().slice(0, 10),
    includeInTotal: account.includeInTotal,
    includeInNetWorth: account.includeInNetWorth,
    minBalanceAlert: money(account.minBalanceAlert),
    overdraftAllowed: money(account.overdraftAllowed),
    note: account.note ?? '',
    color: account.customColor ?? null,
  });
  const [error, setError] = useState(null);
  const type = types.find((row) => row.id === account.type);

  const submit = (event) => {
    event.preventDefault();
    const parse = (text) => (text.trim() === '' ? null : toMinorUnits(text, account.currency, { allowZero: true }));
    const minBalanceAlert = parse(state.minBalanceAlert);
    const overdraftAllowed = parse(state.overdraftAllowed);
    const openingBalance = toMinorUnits(state.opening, account.currency, { allowZero: true });
    if (openingBalance === null || (state.minBalanceAlert.trim() && minBalanceAlert === null) || (state.overdraftAllowed.trim() && overdraftAllowed === null)) {
      setError(t('accounts.errors.amount'));
      return;
    }
    setError(null);
    const openingDate = new Date(`${state.openingDate}T00:00:00.000Z`).toISOString();
    const previousDate = account.openingDate ? new Date(account.openingDate).toISOString().slice(0, 10) : null;
    onSubmit({
      label: state.label.trim(),
      // Sent only when changed: each change is kept in the account's history.
      ...(openingBalance !== account.openingBalance ? { openingBalance } : {}),
      ...(state.openingDate !== previousDate ? { openingDate } : {}),
      includeInTotal: state.includeInTotal,
      includeInNetWorth: state.includeInNetWorth,
      minBalanceAlert,
      overdraftAllowed,
      note: state.note.trim() || null,
      color: state.color,
    });
  };

  const id = (name) => `account-${account.id}-${name}`;
  return (
    <form className="accounts-form" onSubmit={submit}>
      <dl className="accounts-details">
        <div>
          <dt>{t('accounts.fields.type')}</dt>
          <dd>{type?.label ?? account.type}</dd>
        </div>
        <div>
          <dt>{t('accounts.fields.currency')}</dt>
          <dd>{t(`currencies.${account.currency}`, account.currency)}</dd>
        </div>
        {account.solde?.resultat !== undefined && account.solde?.resultat !== null && (
          <div>
            <dt>{t('accounts.details.balanceNow')}</dt>
            <dd>{formatAmount(i18n.language, account.solde.resultat, account.currency)}</dd>
          </div>
        )}
      </dl>
      <p className="fin-hint">{t('accounts.details.fixed')}</p>
      <div className="fin-field">
        <label htmlFor={id('label')}>{fieldLabel(t('accounts.fields.label'))}</label>
        <input id={id('label')} value={state.label} maxLength={80} required onChange={(event) => setState({ ...state, label: event.target.value })} />
      </div>
      <div className="fin-field">
        <label htmlFor={id('opening')}>{fieldLabel(t('accounts.fields.opening', { currency: account.currency }))}</label>
        <input id={id('opening')} inputMode="decimal" value={state.opening} onChange={(event) => setState({ ...state, opening: event.target.value })} aria-invalid={Boolean(error)} />
        <p className="fin-hint">{t('accounts.details.openingHint')}</p>
      </div>
      <div className="fin-field">
        <label htmlFor={id('opening-date')}>{fieldLabel(t('accounts.fields.openingDate'))}</label>
        <DateInput id={id('opening-date')} value={state.openingDate} required onChange={(event) => setState({ ...state, openingDate: event.target.value })} />
      </div>
      <fieldset className="accounts-include">
        <legend>{fieldLabel(t('accounts.include.title'))}</legend>
        <label>
          <input type="checkbox" checked={state.includeInTotal} onChange={(event) => setState({ ...state, includeInTotal: event.target.checked })} />
          {fieldLabel(t('accounts.fields.includeInTotal'))}
        </label>
        <p className="fin-hint">{t(state.includeInTotal ? 'accounts.include.totalYes' : 'accounts.include.totalNo')}</p>
        <label>
          <input type="checkbox" checked={state.includeInNetWorth} onChange={(event) => setState({ ...state, includeInNetWorth: event.target.checked })} />
          {fieldLabel(t('accounts.fields.includeInNetWorth'))}
        </label>
        <p className="fin-hint">{t(state.includeInNetWorth ? 'accounts.include.netWorthYes' : 'accounts.include.netWorthNo')}</p>
      </fieldset>
      <div className="fin-field">
        <label htmlFor={id('min')}>{fieldLabel(t('accounts.fields.minBalanceAlert', { currency: account.currency }))}</label>
        <input id={id('min')} inputMode="decimal" value={state.minBalanceAlert} onChange={(event) => setState({ ...state, minBalanceAlert: event.target.value })} />
      </div>
      {!account.liability && (
        <div className="fin-field">
          <label htmlFor={id('overdraft')}>{fieldLabel(t('accounts.fields.overdraftAllowed', { currency: account.currency }))}</label>
          <input id={id('overdraft')} inputMode="decimal" value={state.overdraftAllowed} onChange={(event) => setState({ ...state, overdraftAllowed: event.target.value })} />
        </div>
      )}
      <div className="fin-field">
        <label htmlFor={id('note')}>{fieldLabel(t('accounts.fields.note'))}</label>
        <input id={id('note')} value={state.note} maxLength={300} onChange={(event) => setState({ ...state, note: event.target.value })} />
      </div>
      {/* P10-02 */}
      <ColorPicker name={id('color')} value={state.color} onChange={(color) => setState({ ...state, color })} />
      {error && <p className="form-error">{error}</p>}
      <Button type="submit">{t('accounts.save')}</Button>
    </form>
  );
}

export function TransferForm({ accounts, onSubmit }) {
  const { t } = useTranslation();
  const [state, setState] = useState({ from: accounts[0]?.id ?? '', to: accounts[1]?.id ?? '', amount: '', fee: '', date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), note: '' });
  const [error, setError] = useState(null);
  const source = accounts.find((account) => account.id === state.from);

  const submit = (event) => {
    event.preventDefault();
    const accountCurrency = source?.currency ?? 'DZD';
    const value = toMinorUnits(state.amount, accountCurrency);
    const fee = state.fee.trim() === '' ? null : toMinorUnits(state.fee, accountCurrency);
    if (value === null || (state.fee.trim() !== '' && fee === null)) {
      setError(t('accounts.errors.amount'));
      return;
    }
    setError(null);
    onSubmit({ fromAccountId: state.from, toAccountId: state.to, value, fee, occurredAt: new Date(state.date).toISOString(), note: state.note.trim() || null });
  };

  return (
    <form className="accounts-form" onSubmit={submit}>
      <p className="fin-hint">{t('accounts.transferHint')}</p>
      {['from', 'to'].map((side) => (
        <div className="fin-field" key={side}>
          <label htmlFor={`transfer-${side}`}>{fieldLabel(t(`accounts.fields.${side}`))}</label>
          <select id={`transfer-${side}`} value={state[side]} onChange={(event) => setState({ ...state, [side]: event.target.value })}>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.label} ({account.currency})
              </option>
            ))}
          </select>
        </div>
      ))}
      <div className="fin-field">
        <label htmlFor="transfer-amount">{fieldLabel(t('accounts.fields.amount'))}</label>
        <input id="transfer-amount" inputMode="decimal" value={state.amount} required onChange={(event) => setState({ ...state, amount: event.target.value })} aria-invalid={Boolean(error)} />
      </div>
      <div className="fin-field">
        <label htmlFor="transfer-fee">{fieldLabel(t('accounts.fields.fee'))}</label>
        <input id="transfer-fee" inputMode="decimal" value={state.fee} onChange={(event) => setState({ ...state, fee: event.target.value })} />
        <p className="fin-hint">{t('accounts.feeHint')}</p>
      </div>
      {error && <p className="form-error">{error}</p>}
      <div className="fin-field">
        <label htmlFor="transfer-date">{fieldLabel(t('accounts.fields.date'))}</label>
        <DateInput id="transfer-date" value={state.date} required onChange={(event) => setState({ ...state, date: event.target.value })} />
      </div>
      <div className="fin-field">
        <label htmlFor="transfer-note">{fieldLabel(t('accounts.fields.note'))}</label>
        <input id="transfer-note" value={state.note} maxLength={300} onChange={(event) => setState({ ...state, note: event.target.value })} />
      </div>
      <Button type="submit" disabled={state.from === state.to}>
        {t('accounts.transfer')}
      </Button>
    </form>
  );
}
