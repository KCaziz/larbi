import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Eye, Flame, RotateCcw, Trash2 } from 'lucide-react';
import { api, errorKey } from '../../../lib/api.js';
import { useApi } from '../../../lib/useApi.js';
import { downloadCsv } from '../../../lib/downloadCsv.js';
import { fieldLabel } from '../../../lib/fieldLabel.jsx';
import Button from '../../../components/ui/Button.jsx';
import ErrorState from '../../../components/ui/ErrorState.jsx';
import LoadingState from '../../../components/ui/LoadingState.jsx';
import FlameGraph from './FlameGraph.jsx';
import './ServerHealth.css';

// 2026-12-27 (/admin/incidents, « je veux plus de mesures »): the live state of the server, the slowest database queries
// and the processor measure (flame graph) — next to the answers, errors and slow answers already on the page.

const number = (v, digits = 1) => (v === null || v === undefined ? '—' : v.toLocaleString(undefined, { maximumFractionDigits: digits }));

/**
 * 2026-12-27 (« des toggles pour les sections, fermées par défaut »): one section of the page, closed until opened. Its
 * content is mounted only while open, so a closed section asks nothing of the server.
 */
export function Toggle({ title, badge, children }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="health-section health-toggle" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="health-toggle-title">{title}</span>
        {badge ? <span className="health-toggle-badge">{badge}</span> : null}
      </summary>
      {open && <div className="health-toggle-body">{children}</div>}
    </details>
  );
}

function useEvery(reload, ms, active = true) {
  useEffect(() => {
    if (!active) return undefined;
    const id = window.setInterval(reload, ms);
    return () => window.clearInterval(id);
  }, [reload, ms, active]);
}

function duration(seconds, t) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return t('adminIncidents.server.uptimeDays', { d, h });
  if (h > 0) return t('adminIncidents.server.uptimeHours', { h, m });
  return t('adminIncidents.server.uptimeMinutes', { m: Math.max(m, 0) });
}

export function ServerStatePanel() {
  const { t } = useTranslation();
  const state = useApi('/admin/serveur', { keep: true });
  useEvery(state.reload, 10_000);
  if (state.status === 'loading' && !state.data) return <LoadingState />;
  if (!state.data) return <ErrorState message={t('state.loadError')} onRetry={state.reload} />;
  const s = state.data;
  const heapShare = s.memoire.limiteTasMo ? Math.round((s.memoire.tasUtiliseMo / s.memoire.limiteTasMo) * 100) : null;
  const level = (value, warn, danger) => (value === null ? '' : value >= danger ? 'is-danger' : value >= warn ? 'is-warn' : 'is-ok');
  const tiles = [
    { key: 'cpu', value: s.processeurPct === null ? '—' : `${number(s.processeurPct)} %`, hint: t('adminIncidents.server.cpuHint', { s: number(s.periodeS) }), tone: level(s.processeurPct, 60, 90) },
    { key: 'busy', value: `${number(s.occupationPct)} %`, hint: t('adminIncidents.server.busyHint'), tone: level(s.occupationPct, 60, 90) },
    { key: 'delay', value: t('adminIncidents.profile.ms', { value: number(s.retardMs.p99) }), hint: t('adminIncidents.server.delayHint', { max: number(s.retardMs.max) }), tone: level(s.retardMs.p99, 50, 200) },
    { key: 'memory', value: t('adminIncidents.server.mb', { value: number(s.memoire.totalMo) }), hint: t('adminIncidents.server.memoryHint', { used: number(s.memoire.tasUtiliseMo), limit: number(s.memoire.limiteTasMo, 0), share: heapShare ?? '—' }), tone: level(heapShare, 70, 90) },
    { key: 'inFlight', value: String(s.demandesEnCours), hint: t('adminIncidents.server.inFlightHint', { pool: s.connexionsBaseMax }), tone: level(s.demandesEnCours, s.connexionsBaseMax * 2, s.connexionsBaseMax * 4) },
    { key: 'uptime', value: duration(s.dureeS, t), hint: t('adminIncidents.server.uptimeHint', { node: s.node, pid: s.processus }), tone: '' },
  ];
  return (
    <>
      <p className="business-empty">{t('adminIncidents.server.intro')}</p>
      <div className="health-tiles">
        {tiles.map((tile) => (
          <div key={tile.key} className={`health-tile ${tile.tone}`}>
            <span className="health-tile-label">{t(`adminIncidents.server.${tile.key}`)}</span>
            <strong className="health-tile-value">{tile.value}</strong>
            <span className="health-tile-hint">{tile.hint}</span>
          </div>
        ))}
      </div>
    </>
  );
}

const SORTS = ['total', 'max', 'moyenne', 'appels'];

export function SlowQueriesPanel() {
  const { t, i18n } = useTranslation();
  const [sort, setSort] = useState('total');
  const board = useApi(`/admin/requetes-lentes?tri=${sort}`, { keep: true });
  const [busy, setBusy] = useState(false);
  if (board.status === 'loading' && !board.data) return <LoadingState />;
  if (!board.data) return <ErrorState message={t('state.loadError')} onRetry={board.reload} />;
  const b = board.data;
  const ms = (v) => t('adminIncidents.profile.ms', { value: number(v) });
  const since = new Intl.DateTimeFormat(i18n.language === 'tzm' ? 'fr' : i18n.language, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(b.depuis));
  const reset = async () => {
    setBusy(true);
    try {
      await api.post('/admin/requetes-lentes/reinitialiser', {});
      board.reload();
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <p className="business-empty">{t('adminIncidents.queries.intro', { since, count: b.appels, total: ms(b.totalMs) })}</p>
      <div className="health-toolbar">
        <label>
          {fieldLabel(t('adminIncidents.queries.sort'))}{' '}
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS.map((key) => (
              <option key={key} value={key}>
                {t(`adminIncidents.queries.sorts.${key}`)}
              </option>
            ))}
          </select>
        </label>
        <Button type="button" variant="ghost" onClick={board.reload}>
          {t('adminIncidents.refresh')}
        </Button>
        <Button type="button" variant="ghost" onClick={reset} disabled={busy}>
          <RotateCcw size={16} aria-hidden="true" /> {t('adminIncidents.queries.reset')}
        </Button>
      </div>
      {b.plein && <p className="business-empty">{t('adminIncidents.queries.full', { count: b.suivies })}</p>}
      {b.requetes.length === 0 ? (
        <p className="business-empty">{t('adminIncidents.queries.none')}</p>
      ) : (
        <div className="cms-table-wrap">
          <table className="cms-table health-queries">
            <thead>
              <tr>
                <th>{t('adminIncidents.queries.text')}</th>
                <th>{t('adminIncidents.queries.calls')}</th>
                <th>{t('adminIncidents.queries.total')}</th>
                <th>{t('adminIncidents.queries.share')}</th>
                <th>{t('adminIncidents.metrics.average')}</th>
                <th>{t('adminIncidents.cols.max')}</th>
              </tr>
            </thead>
            <tbody>
              {b.requetes.map((r) => (
                <tr key={r.texte}>
                  <td>
                    <code title={r.texte}>{r.texte}</code>
                  </td>
                  <td>{r.appels}</td>
                  <td>{ms(r.totalMs)}</td>
                  <td>{r.part === null ? '—' : `${number(r.part * 100)} %`}</td>
                  <td>{ms(r.moyenneMs)}</td>
                  <td>{ms(r.maxMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

const DURATIONS = [10, 30, 60];

export function ProfilesPanel() {
  const { t, i18n } = useTranslation();
  const list = useApi('/admin/profils', { keep: true });
  const [seconds, setSeconds] = useState(30);
  const [message, setMessage] = useState(null);
  const [open, setOpen] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const running = list.data?.enCours ?? null;
  useEvery(list.reload, 2000, Boolean(running));
  useEvery(() => setNow(Date.now()), 1000, Boolean(running));
  const opened = useApi(open ? `/admin/profils/${open}` : null);
  if (list.status === 'loading' && !list.data) return <LoadingState />;
  if (!list.data) return <ErrorState message={t('state.loadError')} onRetry={list.reload} />;
  const when = (iso) => new Intl.DateTimeFormat(i18n.language === 'tzm' ? 'fr' : i18n.language, { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(iso));
  const left = running ? Math.max(0, Math.ceil((new Date(running.finPrevue).getTime() - now) / 1000)) : 0;

  const start = async () => {
    setMessage(null);
    try {
      await api.post('/admin/profils', { secondes: seconds });
      list.reload();
    } catch (err) {
      setMessage(t(errorKey(err, { 409: 'adminIncidents.profile.running', 503: 'adminIncidents.profile.unavailable' })));
    }
  };
  const remove = async (id) => {
    await api.delete(`/admin/profils/${id}`);
    if (open === id) setOpen(null);
    list.reload();
  };

  return (
    <>
      <p className="business-empty">{t('adminIncidents.profile.intro', { keep: list.data.garde })}</p>
      <div className="health-toolbar">
        <label>
          {fieldLabel(t('adminIncidents.profile.duration'))}{' '}
          <select value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} disabled={Boolean(running)}>
            {DURATIONS.map((value) => (
              <option key={value} value={value}>
                {t('adminIncidents.profile.seconds', { count: value })}
              </option>
            ))}
          </select>
        </label>
        <Button type="button" variant="primary" onClick={start} disabled={Boolean(running)}>
          <Flame size={16} aria-hidden="true" /> {t('adminIncidents.profile.start')}
        </Button>
        {running && (
          <span className="health-running" role="status">
            {t('adminIncidents.profile.inProgress', { count: left })}
          </span>
        )}
      </div>
      {message && (
        <p className="business-empty" role="alert">
          {message}
        </p>
      )}
      <p className="business-empty">{t('adminIncidents.profile.oneCopy', { pid: list.data.processus })}</p>
      {list.data.mesures.length === 0 ? (
        <p className="business-empty">{t('adminIncidents.profile.none')}</p>
      ) : (
        <div className="cms-table-wrap">
          <table className="cms-table">
            <thead>
              <tr>
                <th>{t('adminIncidents.cols.at')}</th>
                <th>{t('adminIncidents.profile.duration')}</th>
                <th>{t('adminIncidents.profile.samples')}</th>
                <th>{t('adminIncidents.profile.idle')}</th>
                <th>{t('adminIncidents.profile.size')}</th>
                <th>{t('adminIncidents.profile.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {list.data.mesures.map((m) => (
                <tr key={m.id} className={open === m.id ? 'is-open' : undefined}>
                  <td>{when(m.debut)}</td>
                  <td>{t('adminIncidents.profile.seconds', { count: m.secondes })}</td>
                  <td>{m.echantillons ?? '—'}</td>
                  <td>{m.dureeMs ? `${number((m.attenteMs / m.dureeMs) * 100)} %` : '—'}</td>
                  <td>{m.tailleKo === undefined ? '—' : t('adminIncidents.profile.kb', { value: m.tailleKo })}</td>
                  <td>
                    <div className="health-actions">
                      <Button type="button" variant="ghost" onClick={() => setOpen(open === m.id ? null : m.id)}>
                        <Eye size={16} aria-hidden="true" /> {open === m.id ? t('adminIncidents.profile.close') : t('adminIncidents.profile.view')}
                      </Button>
                      <Button type="button" variant="ghost" onClick={() => downloadCsv(`/admin/profils/${m.id}/fichier`, `fincludia-serveur-${m.id}.cpuprofile`)}>
                        <Download size={16} aria-hidden="true" /> {t('adminIncidents.profile.download')}
                      </Button>
                      <Button type="button" variant="ghost" onClick={() => remove(m.id)} aria-label={t('adminIncidents.profile.delete')}>
                        <Trash2 size={16} aria-hidden="true" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && opened.status === 'loading' && <LoadingState />}
      {open && opened.status === 'error' && <ErrorState message={t('state.loadError')} onRetry={opened.reload} />}
      {open && opened.data?.arbre && (
        <div className="health-profile">
          <h3>{t('adminIncidents.profile.graphTitle', { at: when(opened.data.mesure.debut) })}</h3>
          <p className="business-empty">{t('adminIncidents.profile.graphHelp')}</p>
          <FlameGraph key={open} tree={opened.data.arbre} />
          <h3>{t('adminIncidents.profile.topTitle')}</h3>
          <div className="cms-table-wrap">
            <table className="cms-table">
              <thead>
                <tr>
                  <th>{t('adminIncidents.profile.function')}</th>
                  <th>{t('adminIncidents.profile.place')}</th>
                  <th>{t('adminIncidents.profile.kind')}</th>
                  <th>{t('adminIncidents.profile.selfTime')}</th>
                </tr>
              </thead>
              <tbody>
                {opened.data.fonctions.map((f) => (
                  <tr key={`${f.n}|${f.u}|${f.l}`}>
                    <td>
                      <code>{f.n}</code>
                    </td>
                    <td>
                      <code>{f.u ? `${f.u}${f.l ? `:${f.l}` : ''}` : '—'}</code>
                    </td>
                    <td>{t(`adminIncidents.profile.kinds.${f.k === 'folded' ? 'system' : f.k}`)}</td>
                    <td>{t('adminIncidents.profile.ms', { value: number(f.s) })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
