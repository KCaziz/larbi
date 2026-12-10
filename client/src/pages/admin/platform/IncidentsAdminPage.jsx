import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../../lib/useApi.js';
import ErrorState from '../../../components/ui/ErrorState.jsx';
import LoadingState from '../../../components/ui/LoadingState.jsx';
import PageToolbar from '../../../components/cms/PageToolbar.jsx';
import { fieldLabel } from '../../../lib/fieldLabel.jsx';
import '../../legal/DataRequest.css';

// 2026-12-10 (the client: « une erreur est survenue », lenteurs et bugs en ligne): what went wrong online, seen at
// last — the server's errors, its slow answers (2 s or more) and the errors the browsers met. The routes most
// concerned first, then the latest incidents with their reference.
const KINDS = ['', 'server', 'slow', 'client', 'network'];
const DAYS = [1, 7, 30];

export default function IncidentsAdminPage() {
  const { t, i18n } = useTranslation();
  const [kind, setKind] = useState('');
  const [days, setDays] = useState(7);
  const list = useApi(`/admin/incidents?jours=${days}&type=${kind}`, { keep: true });
  if (list.status === 'loading' && !list.data) return <LoadingState />;
  if (list.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={list.reload} />;
  const { counts, routes, incidents } = list.data;
  const when = (iso) => new Intl.DateTimeFormat(i18n.language === 'tzm' ? 'fr' : i18n.language, { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(iso));
  const ms = (value) => (value === null || value === undefined ? '—' : t('adminIncidents.seconds', { value: (value / 1000).toFixed(1) }));

  return (
    <>
      <PageToolbar title={t('adminIncidents.title')} subtitle={t('adminIncidents.intro')} />
      <div className="data-request-history" style={{ marginBottom: 16, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <label>
          {fieldLabel(t('adminIncidents.kind'))}{' '}
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            {KINDS.map((key) => (
              <option key={key} value={key}>
                {key ? `${t(`adminIncidents.kinds.${key}`)} (${counts[key] ?? 0})` : t('adminIncidents.all')}
              </option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(t('adminIncidents.period'))}{' '}
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {DAYS.map((value) => (
              <option key={value} value={value}>
                {t('adminIncidents.days', { count: value })}
              </option>
            ))}
          </select>
        </label>
      </div>

      {incidents.length === 0 ? (
        <p className="business-empty">{t('adminIncidents.none')}</p>
      ) : (
        <>
          <h2 style={{ marginBlock: '24px 12px' }}>{t('adminIncidents.byRoute')}</h2>
          <div className="cms-table-wrap">
            <table className="cms-table">
              <thead>
                <tr>
                  <th>{t('adminIncidents.cols.kind')}</th>
                  <th>{t('adminIncidents.cols.route')}</th>
                  <th>{t('adminIncidents.cols.count')}</th>
                  <th>{t('adminIncidents.cols.avg')}</th>
                  <th>{t('adminIncidents.cols.max')}</th>
                  <th>{t('adminIncidents.cols.last')}</th>
                </tr>
              </thead>
              <tbody>
                {routes.map((row) => (
                  <tr key={`${row.kind} ${row.method} ${row.route}`}>
                    <td>{t(`adminIncidents.kinds.${row.kind}`)}</td>
                    <td>
                      <code>
                        {row.method} {row.route}
                      </code>
                    </td>
                    <td>{row.count}</td>
                    <td>{ms(row.avgMs)}</td>
                    <td>{ms(row.maxMs)}</td>
                    <td>{when(row.lastAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 style={{ marginBlock: '32px 12px' }}>{t('adminIncidents.latest')}</h2>
          <div className="cms-table-wrap">
            <table className="cms-table">
              <thead>
                <tr>
                  <th>{t('adminIncidents.cols.at')}</th>
                  <th>{t('adminIncidents.cols.kind')}</th>
                  <th>{t('adminIncidents.cols.route')}</th>
                  <th>{t('adminIncidents.cols.status')}</th>
                  <th>{t('adminIncidents.cols.duration')}</th>
                  <th>{t('adminIncidents.cols.page')}</th>
                  <th>{t('adminIncidents.cols.message')}</th>
                  <th>{t('adminIncidents.cols.reference')}</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((row) => (
                  <tr key={row.id}>
                    <td>{when(row.createdAt)}</td>
                    <td>{t(`adminIncidents.kinds.${row.kind}`)}</td>
                    <td>
                      <code>
                        {row.method} {row.route}
                      </code>
                    </td>
                    <td>{row.status ?? '—'}</td>
                    <td>{ms(row.durationMs)}</td>
                    <td>{row.page ?? '—'}</td>
                    <td>{row.message ?? '—'}</td>
                    <td>
                      <code>{row.reference ?? '—'}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
