import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../../lib/useApi.js';
import ErrorState from '../../../components/ui/ErrorState.jsx';
import LoadingState from '../../../components/ui/LoadingState.jsx';
import PageToolbar from '../../../components/cms/PageToolbar.jsx';
import { fieldLabel } from '../../../lib/fieldLabel.jsx';
import '../../legal/DataRequest.css';
import { ProfilesPanel, ServerStatePanel, SlowQueriesPanel, Toggle } from './ServerHealth.jsx';

// 2026-12-10 (the client: « une erreur est survenue », lenteurs et bugs en ligne): what went wrong online, seen at
// last — the server's errors, its slow answers (2 s or more) and the errors the browsers met. The routes most
// concerned first, then the latest incidents with their reference.
const KINDS = ['', 'server', 'slow', 'client', 'network', 'alert'];
const DAYS = [1, 7, 30];

export default function IncidentsAdminPage() {
  const { t, i18n } = useTranslation();
  const [kind, setKind] = useState('');
  const [days, setDays] = useState(7);
  const list = useApi(`/admin/incidents?jours=${days}&type=${kind}`, { keep: true });
  const metrics = useApi('/admin/metrics?heures=24', { keep: true });
  if (list.status === 'loading' && !list.data) return <LoadingState />;
  if (list.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={list.reload} />;
  const { counts, routes, incidents } = list.data;
  const board = metrics.data;
  const pct = (value) => (value === null || value === undefined ? t('adminIncidents.metrics.notComputed') : `${(value * 100).toFixed(1)} %`);
  const p95 = (row) => (row.p95SousMs === null ? (row.p95AuDela ? t('adminIncidents.metrics.beyond') : '—') : t('adminIncidents.metrics.under', { value: row.p95SousMs }));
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

      {/* 2026-12-27: the live state of the server first — what is happening now. Every section is closed until opened. */}
      <Toggle title={t('adminIncidents.server.title')}>
        <ServerStatePanel />
      </Toggle>

      {board && (
        <Toggle title={t('adminIncidents.metrics.title')} badge={t('adminIncidents.toggle.metricsBadge', { count: board.total.reponses, errors: pct(board.total.tauxErreurServeur) })}>
          <p className="business-empty">{t('adminIncidents.metrics.intro', { count: board.heures })}</p>
          <div className="cms-table-wrap">
            <table className="cms-table">
              <thead>
                <tr>
                  <th>{t('adminIncidents.metrics.answers')}</th>
                  <th>{t('adminIncidents.metrics.errorRate')}</th>
                  <th>{t('adminIncidents.metrics.average')}</th>
                  <th>{t('adminIncidents.metrics.p95')}</th>
                  <th>{t('adminIncidents.metrics.slow')}</th>
                  <th>{t('adminIncidents.metrics.recent', { minutes: board.recent.minutes })}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{board.total.reponses}</td>
                  <td>{pct(board.total.tauxErreurServeur)}</td>
                  <td>{ms(board.total.moyenneMs)}</td>
                  <td>{p95(board.total)}</td>
                  <td>{board.total.lentes}</td>
                  <td>{board.recent.reponses === 0 ? t('adminIncidents.metrics.notComputed') : `${board.recent.reponses} · ${pct(board.recent.tauxErreurServeur)}`}</td>
                </tr>
              </tbody>
            </table>
          </div>
          {/* SRV-0207 (2026-12-24): the durable events of the period. */}
          {board.evenements && (
            <p className="business-empty" id="metrics-events">
              {t('adminIncidents.metrics.events', {
                made: board.evenements.produits,
                published: board.evenements.publies,
                waiting: board.evenements.enAttente,
                delay: board.evenements.delaiPublicationMoyenMs === null ? t('adminIncidents.metrics.notComputed') : ms(board.evenements.delaiPublicationMoyenMs),
                abandoned: board.evenements.notifications?.abandoned ?? 0,
              })}
            </p>
          )}
          <p className="business-empty">{t('adminIncidents.metrics.thresholds', { min: board.seuils.minReponses, errors: Math.round(board.seuils.tauxErreur * 100), slow: Math.round(board.seuils.tauxLentes * 100) })}</p>
          {board.parRoute.length > 0 && (
            <div className="cms-table-wrap">
              <table className="cms-table">
                <thead>
                  <tr>
                    <th>{t('adminIncidents.cols.route')}</th>
                    <th>{t('adminIncidents.metrics.answers')}</th>
                    <th>{t('adminIncidents.metrics.serverErrors')}</th>
                    <th>{t('adminIncidents.metrics.average')}</th>
                    <th>{t('adminIncidents.metrics.p95')}</th>
                  </tr>
                </thead>
                <tbody>
                  {board.parRoute.slice(0, 10).map((row) => (
                    <tr key={row.route}>
                      <td>
                        <code>{row.route}</code>
                      </td>
                      <td>{row.reponses}</td>
                      <td>{row.erreursServeur}</td>
                      <td>{ms(row.moyenneMs)}</td>
                      <td>{p95(row)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Toggle>
      )}

      <Toggle title={t('adminIncidents.queries.title')}>
        <SlowQueriesPanel />
      </Toggle>

      {incidents.length === 0 ? (
        <p className="business-empty">{t('adminIncidents.none')}</p>
      ) : (
        <>
          <Toggle title={t('adminIncidents.byRoute')} badge={t('adminIncidents.toggle.routesBadge', { count: routes.length })}>
          <div className="cms-table-wrap">
            <table className="cms-table">
              <thead>
                <tr>
                  <th>{t('adminIncidents.cols.kind')}</th>
                  <th>{t('adminIncidents.cols.route')}</th>
                  <th>{t('adminIncidents.cols.count')}</th>
                  <th>{t('adminIncidents.cols.avg')}</th>
                  <th>{t('adminIncidents.cols.avgDb')}</th>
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
                    <td>{ms(row.avgDbMs)}</td>
                    <td>{ms(row.maxMs)}</td>
                    <td>{when(row.lastAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          </Toggle>

          <Toggle title={t('adminIncidents.latest')} badge={t('adminIncidents.toggle.incidentsBadge', { count: incidents.length })}>
          <div className="cms-table-wrap">
            <table className="cms-table">
              <thead>
                <tr>
                  <th>{t('adminIncidents.cols.at')}</th>
                  <th>{t('adminIncidents.cols.kind')}</th>
                  <th>{t('adminIncidents.cols.route')}</th>
                  <th>{t('adminIncidents.cols.status')}</th>
                  <th>{t('adminIncidents.cols.duration')}</th>
                  <th>{t('adminIncidents.cols.db')}</th>
                  <th>{t('adminIncidents.cols.rest')}</th>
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
                    <td>{row.dbMs === null || row.dbMs === undefined ? '—' : t('adminIncidents.cols.dbValue', { count: row.dbQueries ?? 0, time: ms(row.dbMs) })}</td>
                    <td>{row.dbMs === null || row.dbMs === undefined || row.durationMs === null ? '—' : ms(Math.max(0, row.durationMs - row.dbMs))}</td>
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
          </Toggle>
        </>
      )}

      <Toggle title={t('adminIncidents.profile.title')}>
        <ProfilesPanel />
      </Toggle>
    </>
  );
}
