import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BellRing } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import Button from '../../components/ui/Button.jsx';

// MES-0026, MES-0125, MES-0177 (R60-52, 23/12): an alert on any indicator of the dashboards, with the person's own
// threshold — none is proposed, no banking or regulatory threshold is assumed. It fires once when the indicator crosses
// the threshold, waits until the value comes back, and each alert is acknowledged once. An indicator not computed
// never fires: the line says so.

// The threshold as the person types it, in the indicator's unit: money in the organisation's currency, a ratio in %.
function toThreshold(text, unit, currency) {
  const raw = String(text ?? '').trim();
  if (raw === '') return null;
  const negative = raw.startsWith('-');
  const body = negative ? raw.slice(1) : raw;
  if (unit === currency) {
    const minor = toMinorUnits(body, currency, { allowZero: true });
    return minor === null ? null : negative ? -minor : minor;
  }
  const n = Number(body.replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  const v = negative ? -n : n;
  return unit === 'ratio' ? v / 100 : v;
}

function showValue(value, unit, currency, language) {
  if (value === null || value === undefined) return null;
  if (unit === currency) return formatAmount(language, value, currency);
  if (unit === 'ratio') return `${new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(value * 100)} %`;
  return new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(value);
}

export default function IndicatorAlerts({ canSet = false }) {
  const { t, i18n } = useTranslation();
  const data = useApi('/fin/entreprise/tableaux/alertes');
  const [form, setForm] = useState({ indicatorKey: '', direction: 'below', threshold: '' });
  const [key, setKey] = useState(newIdempotencyKey);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!data.data) return null;
  const { devise, indicateurs, alertes, nonLues } = data.data;
  if (!canSet && alertes.length === 0) return null;
  const unitOf = (cle) => indicateurs.find((i) => i.cle === cle)?.unite ?? null;
  const show = (value, unit) => showValue(value, unit, devise, i18n.language);
  const name = (cle) => t(`business.tdb.ind.${cle}`);

  const run = async (call) => {
    setBusy(true);
    setError(null);
    try {
      await call();
      data.reload();
      return true;
    } catch {
      setError(t('business.tdb.alerts.error'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    const threshold = toThreshold(form.threshold, unitOf(form.indicatorKey), devise);
    if (!form.indicatorKey || threshold === null) return setError(t('business.tdb.alerts.thresholdNeeded'));
    if (await run(() => api.post('/fin/entreprise/tableaux/alertes', { indicatorKey: form.indicatorKey, direction: form.direction, threshold }, { idempotencyKey: key }))) {
      setKey(newIdempotencyKey());
      setForm({ indicatorKey: '', direction: 'below', threshold: '' });
    }
    return undefined;
  };

  const unit = unitOf(form.indicatorKey);
  return (
    <section className="indicator-alerts" aria-labelledby="indicator-alerts-title">
      <h3 id="indicator-alerts-title">
        <BellRing size={16} aria-hidden="true" /> {t('business.tdb.alerts.heading')}
        {nonLues > 0 && <span className="label-tag"> {t('business.tdb.alerts.unread', { count: nonLues })}</span>}
      </h3>
      <p className="inv-muted inv-note">
        {t('business.tdb.alerts.intro')} {t('business.tdb.alerts.freshness')}
      </p>
      {alertes.length === 0 ? (
        <p className="inv-muted">{t('business.tdb.alerts.none')}</p>
      ) : (
        <ul className="trade-pieces">
          {alertes.map((a) => (
            <li key={a.id} data-alert={a.indicateur}>
              <span>
                <strong>{name(a.indicateur)}</strong> · {t(`business.tdb.alerts.rule.${a.sens}`, { threshold: show(a.seuil, a.unite) ?? a.seuil })}
                <span className="inv-muted"> · {t('business.tdb.alerts.version', { version: a.version })}</span>
                {!a.active && <span className="inv-muted"> · {t('business.tdb.alerts.paused')}</span>}
                <br />
                <span className="inv-muted">
                  {a.raison ? t(`business.tdb.alerts.reason.${a.raison}`, { days: a.ageDonnee, max: data.data.ageMaxJours }) : t(a.franchie ? 'business.tdb.alerts.crossed' : 'business.tdb.alerts.within', { value: show(a.valeur, a.unite) })}
                </span>
                {a.evenements.length > 0 && (
                  <ul className="indicator-alert-events">
                    {a.evenements.map((e) => (
                      <li key={e.id}>
                        {t('business.tdb.alerts.event', { date: formatDate(i18n.language, e.declencheLe), value: show(e.valeur, a.unite), threshold: show(e.seuil, a.unite), version: e.version })}
                        {e.luLe ? (
                          <span className="inv-muted"> · {t('business.tdb.alerts.readOn', { date: formatDate(i18n.language, e.luLe) })}</span>
                        ) : (
                          <Button type="button" variant="ghost" disabled={busy} onClick={() => run(() => api.post(`/fin/entreprise/tableaux/alertes/${a.id}/evenements/${e.id}/lu`, {}))}>
                            {t('business.tdb.alerts.markRead')}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </span>
              {canSet && (
                <span>
                  <Button type="button" variant="ghost" disabled={busy} onClick={() => run(() => api.put(`/fin/entreprise/tableaux/alertes/${a.id}`, { active: !a.active }))}>
                    {t(a.active ? 'business.tdb.alerts.pause' : 'business.tdb.alerts.resume')}
                  </Button>
                  <Button type="button" variant="ghost" disabled={busy} onClick={() => run(() => api.delete(`/fin/entreprise/tableaux/alertes/${a.id}`))}>
                    {t('business.tdb.alerts.remove')}
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {canSet && indicateurs.length > 0 && (
        <form className="business-form-row" onSubmit={submit}>
          <label>
            {fieldLabel(t('business.tdb.alerts.indicator'))}
            <select value={form.indicatorKey} required onChange={(e) => setForm((f) => ({ ...f, indicatorKey: e.target.value }))}>
              <option value="">{t('business.tdb.alerts.choose')}</option>
              {indicateurs.map((i) => (
                <option key={i.cle} value={i.cle}>
                  {name(i.cle)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(t('business.tdb.alerts.direction'))}
            <select value={form.direction} onChange={(e) => setForm((f) => ({ ...f, direction: e.target.value }))}>
              <option value="below">{t('business.tdb.alerts.below')}</option>
              <option value="above">{t('business.tdb.alerts.above')}</option>
            </select>
          </label>
          <label>
            {fieldLabel(t('business.tdb.alerts.threshold'))} {unit === devise ? `(${devise})` : unit === 'ratio' ? '(%)' : ''}
            <input inputMode="decimal" value={form.threshold} required onChange={(e) => setForm((f) => ({ ...f, threshold: e.target.value }))} />
          </label>
          <Button type="submit" variant="secondary" disabled={busy || !form.indicatorKey || form.threshold === ''}>
            {t('business.tdb.alerts.create')}
          </Button>
        </form>
      )}
      {error && <p className="form-error">{error}</p>}
    </section>
  );
}
