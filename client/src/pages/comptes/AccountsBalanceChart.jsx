import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, WRITE_DONE_EVENT } from '../../lib/api.js';
import LineChart from '../../components/fincludia/charts/LineChart.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// G-06, the balance of the accounts over the last twelve months, from each
// account's own history (`/fin/comptes/:id/historique`): the server computes
// every point, and a month before an account was opened is a gap, not a zero.
// The filter picks one account or up to four at once; the series colours are
// fixed and follow the order of the accounts, never their rank.
const MAX_SERIES = 4;

// `days` (recette R10-10): one point a day over the last N days, so this
// month's movements show on the curve.
export default function AccountsBalanceChart({ accounts, days = null }) {
  const { t, i18n } = useTranslation();
  const usable = accounts.filter((account) => !account.archivedAt).slice(0, MAX_SERIES);
  const [filter, setFilter] = useState('all');
  const [histories, setHistories] = useState({});

  const wanted = filter === 'all' ? usable : usable.filter((account) => account.id === filter);
  const key = wanted.map((account) => account.id).join(',');
  // R19-01 (« les graphes ne bougent pas »): read again after every save — the
  // quick-add sheet of the top bar, an edit, a deletion — and whenever a
  // balance shown on the page changed.
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const again = () => setVersion((n) => n + 1);
    window.addEventListener(WRITE_DONE_EVENT, again);
    return () => window.removeEventListener(WRITE_DONE_EVENT, again);
  }, []);
  const balances = wanted.map((account) => account.solde?.resultat ?? '').join(',');

  useEffect(() => {
    let cancelled = false;
    Promise.all(wanted.map((account) => api.get(days ? `/fin/comptes/${account.id}/historique?jours=${days}` : `/fin/comptes/${account.id}/historique?months=12`).then((res) => [account.id, res]).catch(() => [account.id, null]))).then((rows) => {
      if (!cancelled) setHistories(Object.fromEntries(rows));
    });
    return () => {
      cancelled = true;
    };
    // `key` is the list of accounts asked for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version, balances]);

  if (usable.length === 0) return null;
  const currencies = new Set(wanted.map((account) => account.currency));
  // One axis, one currency: accounts in another currency are never drawn on the same scale.
  const currency = wanted[0]?.currency;
  const series = wanted
    .filter((account) => account.currency === currency && histories[account.id])
    .map((account, index) => ({
      key: account.id,
      label: account.label,
      tone: index,
      points: histories[account.id].points.map((point) => ({
        month: point.month,
        value: point.solde,
        // R16: the point before the account existed is its starting balance.
        ...(point.depart
          ? { label: t('accounts.startPoint') }
          : days
            ? { label: new Intl.DateTimeFormat(i18n.language === 'tzm' ? 'fr' : i18n.language, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${point.month}T00:00:00Z`)) }
            : {}),
      })),
    }));

  return (
    <section aria-labelledby="accounts-chart-title" className="accounts-chart">
      <h2 id="accounts-chart-title">{t(days ? 'accounts.chartTitleDays' : 'accounts.chartTitle', { count: days })}</h2>
      {usable.length > 1 && (
        <div className="fin-field">
          <label htmlFor="accounts-chart-filter">{fieldLabel(t('accounts.chartFilter'))}</label>
          <select id="accounts-chart-filter" value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">{t('accounts.chartAll')}</option>
            {usable.map((account) => (
              <option key={account.id} value={account.id}>
                {account.label}
              </option>
            ))}
          </select>
        </div>
      )}
      <LineChart series={series} currency={currency} caption={t(days ? 'accounts.chartTitleDays' : 'accounts.chartTitle', { count: days })} />
      {currencies.size > 1 && <p className="fin-hint">{t('accounts.chartCurrencies')}</p>}
    </section>
  );
}
