import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Eye, Plus } from 'lucide-react';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import { downloadCsv } from '../../lib/downloadCsv.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt F2 (2026-12-22): the statutory auditors' space. It opens once the administration has verified the quality « commissaire aux
// comptes »; the auditor reads the appointed organisations (read-only, every reading logged), exports, and keeps its own file.
const READINGS = ['balance', 'ledger', 'statements', 'documents', 'closings', 'journal'];
const KINDS = ['program', 'finding', 'request', 'conclusion', 'report'];
const MONEY = /debit|credit|solde|montant|amount|total|brut|net/i;
const ROWS = 200;

const isScalar = (v) => v === null || ['string', 'number', 'boolean'].includes(typeof v);

/** An array of flat objects as a table; anything else is shown by its parts. */
function Table({ rows, currency, lang }) {
  const { t } = useTranslation();
  if (!rows.length) return <p className="inv-muted">{t('audit.space.empty')}</p>;
  const columns = Object.keys(rows[0]).filter((k) => rows.slice(0, 20).every((r) => isScalar(r[k]))).slice(0, 8);
  const show = (key, value) => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number' && MONEY.test(key)) return formatAmount(lang, value, currency);
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return formatDate(lang, value);
    return String(value);
  };
  return (
    <div className="table-scroll">
      <table className="fin-table">
        <thead>
          <tr>{columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr>
        </thead>
        <tbody>
          {rows.slice(0, ROWS).map((r, i) => (
            <tr key={r.id ?? i}>{columns.map((c) => <td key={c}>{show(c, r[c])}</td>)}</tr>
          ))}
        </tbody>
      </table>
      {rows.length > ROWS && <p className="inv-muted">{t('audit.space.truncated', { count: ROWS })}</p>}
    </div>
  );
}

// The parts of a reading carry the server's keys; the known ones are shown under the name of their tab.
const PART_TAB = { balance: 'balance', ecritures: 'ledger', etats: 'statements', documents: 'documents', clotures: 'closings', journal: 'journal' };

function Reading({ data, currency, lang }) {
  const { t } = useTranslation();
  const label = (key) => (PART_TAB[key] ? t(`audit.space.tabs.${PART_TAB[key]}`) : key);
  const parts = Object.entries(data).filter(([k, v]) => !['entreprise', 'lectureSeule', 'provisoire', 'certifie'].includes(k) && v !== null && typeof v === 'object');
  return parts.map(([key, value]) =>
    Array.isArray(value) ? (
      <section key={key}>
        <h4>{label(key)}</h4>
        <Table rows={value.filter((r) => r && typeof r === 'object')} currency={currency} lang={lang} />
      </section>
    ) : (
      <section key={key}>
        <h4>{label(key)}</h4>
        <Reading data={value} currency={currency} lang={lang} />
      </section>
    ),
  );
}

function Dossier({ base, run }) {
  const { t, i18n } = useTranslation();
  const list = useApi(`${base}/dossier`);
  const [form, setForm] = useState({ kind: 'program', title: '', body: '' });
  const [file, setFile] = useState(null);
  const submit = async (event) => {
    event.preventDefault();
    const ok = await run(async () => {
      const fields = { kind: form.kind, title: form.title.trim(), ...(form.body.trim() ? { body: form.body.trim() } : {}) };
      if (file) await api.upload(`${base}/dossier`, file, { fields });
      else await api.post(`${base}/dossier`, fields);
    }, 'audit.space.dossier.saved');
    if (ok) {
      setForm({ kind: form.kind, title: '', body: '' });
      setFile(null);
      list.reload();
    }
  };
  const points = list.data?.points ?? [];
  return (
    <div id="audit-dossier">
      <h4>{t('audit.space.tabs.dossier')}</h4>
      {points.length === 0 ? (
        <p className="inv-muted">{t('audit.space.dossier.none')}</p>
      ) : (
        <ul className="business-list">
          {points.map((p) => (
            <li key={p.id}>
              <strong>{p.titre}</strong> · {t(`audit.kind.${p.type}`)} · {t(`audit.itemStatus.${p.statut}`)} · {formatDate(i18n.language, p.date)}
              {p.texte && <div>{p.texte}</div>}
              {p.reponse && <div className="inv-muted">{t('audit.space.dossier.answer')} : {p.reponse}</div>}
              {p.fichier && (
                <Button variant="ghost" onClick={() => api.openFile(`${base}/dossier/${p.id}/fichier`).catch(() => window.alert(t('audit.space.openFailed')))}>
                  {t('audit.space.dossier.file')}
                </Button>
              )}
              {p.fichierReponse && (
                <Button variant="ghost" onClick={() => api.openFile(`${base}/dossier/${p.id}/fichier?which=response`).catch(() => window.alert(t('audit.space.openFailed')))}>
                  {t('audit.space.dossier.answerFile')}
                </Button>
              )}
              {p.statut !== 'closed' && (
                <Button variant="ghost" onClick={async () => { if (await run(() => api.post(`${base}/dossier/${p.id}/cloture`, {}), 'audit.space.dossier.closedDone')) list.reload(); }}>
                  {t('audit.space.dossier.close')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="business-form" id="audit-item-form">
        <div className="business-form-row">
          <label>
            {fieldLabel(t('audit.space.dossier.kind'))}
            <select id="audit-item-kind" value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}>
              {KINDS.map((k) => <option key={k} value={k}>{t(`audit.kind.${k}`)}</option>)}
            </select>
          </label>
          <label>
            {fieldLabel(t('audit.space.dossier.title'))}
            <input id="audit-item-title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} maxLength={200} required />
          </label>
        </div>
        <label>
          {fieldLabel(t('audit.space.dossier.text'))}
          <textarea id="audit-item-body" value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} maxLength={8000} rows={3} />
        </label>
        <label>
          {fieldLabel(t(form.kind === 'report' ? 'audit.space.dossier.reportFile' : 'audit.space.dossier.attach'))}
          <input id="audit-item-file" type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <Button type="submit" variant="primary" disabled={form.title.trim().length < 2 || (form.kind === 'report' && !file)}>
          <Plus size={16} aria-hidden="true" /> {t('audit.space.dossier.add')}
        </Button>
      </form>
    </div>
  );
}

function Client({ base, appointment, run }) {
  const { t, i18n } = useTranslation();
  const [tab, setTab] = useState('balance');
  const reading = useApi(READINGS.includes(tab) ? `${base}/lecture/${tab}` : null);
  const currency = appointment.entreprise.devise;
  return (
    <section id="audit-client" className="business-card">
      <h3>{appointment.entreprise.nom}</h3>
      <p className="inv-muted" id="audit-read-only">{t('audit.space.readOnly')}</p>
      <div className="business-tabs" role="tablist">
        {[...READINGS, 'dossier'].map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'business-tab is-on' : 'business-tab'} onClick={() => setTab(k)}>
            {t(`audit.space.tabs.${k}`)}
          </button>
        ))}
        <Button variant="ghost" onClick={() => downloadCsv(`${base}/export`, 'commissariat-export.json')}>
          <Download size={16} aria-hidden="true" /> {t('audit.space.export')}
        </Button>
      </div>
      {tab === 'dossier' ? (
        <Dossier base={base} run={run} />
      ) : reading.status === 'loading' && !reading.data ? (
        <LoadingState />
      ) : tab === 'documents' ? (
        <ul className="business-list" id="audit-documents">
          {(reading.data?.documents ?? []).map((d) => (
            <li key={d.id}>
              {d.title ?? d.titre} · {d.docType ?? d.type}
              <Button variant="ghost" onClick={() => api.openFile(`${base}/lecture/documents/${d.id}/fichier`).catch(() => window.alert(t('audit.space.openFailed')))}>
                <Eye size={16} aria-hidden="true" /> {t('audit.space.open')}
              </Button>
            </li>
          ))}
          {(reading.data?.documents ?? []).length === 0 && <li className="inv-muted">{t('audit.space.empty')}</li>}
        </ul>
      ) : reading.data ? (
        <div id="audit-reading">
          <Reading data={reading.data} currency={currency} lang={i18n.language} />
        </div>
      ) : null}
    </section>
  );
}

export default function AuditSpace({ spaceId }) {
  const { t, i18n } = useTranslation();
  const home = useApi(`/fin/partenaire/espaces/${spaceId}/audit`);
  const [ref, setRef] = useState('');
  const [open, setOpen] = useState(null);
  const [message, setMessage] = useState(null);
  const run = async (action, okKey) => {
    setMessage(null);
    try {
      await action();
      setMessage({ kind: 'ok', text: t(okKey) });
      return true;
    } catch (err) {
      const reason = err?.details?.reason;
      setMessage({ kind: 'error', text: reason ? t(`audit.errors.${reason}`, { defaultValue: t(errorKey(err)) }) : t(errorKey(err)) });
      return false;
    }
  };
  if (home.status === 'loading' && !home.data) return <LoadingState />;
  const data = home.data;
  if (!data) return null;
  const base = `/fin/partenaire/espaces/${spaceId}/audit`;
  const manager = data.moi.role === 'manager';
  const current = (data.nominations ?? []).find((n) => n.id === open) ?? null;

  return (
    <div id="audit-space">
      {message && <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">{message.text}</p>}
      <section className="business-card">
        <h3>{t('audit.space.quality.title')}</h3>
        {data.ouvert ? (
          <p id="audit-quality-ok">{t('audit.space.quality.verified', { ref: data.moi.reference })}</p>
        ) : (
          <>
            <p id="audit-closed">{t('audit.space.closed')}</p>
            {data.moi.qualite === 'cac' ? (
              <p className="inv-muted">{t('audit.space.quality.pending', { ref: data.moi.reference })}</p>
            ) : null}
            <form
              className="business-form-row"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await run(() => api.post(`${base}/qualite`, { ref: ref.trim() }), 'audit.space.quality.declared')) home.reload();
              }}
            >
              <label>
                {fieldLabel(t('audit.space.quality.ref'))}
                <input id="audit-quality-ref" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={80} required />
              </label>
              <Button type="submit" variant="primary" disabled={ref.trim().length < 2}>{t('audit.space.quality.declare')}</Button>
            </form>
          </>
        )}
      </section>
      {data.ouvert && (
        <section className="business-card">
          <h3>{t('audit.space.clients')}</h3>
          {(data.nominations ?? []).length === 0 ? (
            <p className="inv-muted">{t('audit.space.noClient')}</p>
          ) : (
            <ul className="business-list" id="audit-appointments">
              {data.nominations.map((n) => (
                <li key={n.id} data-appointment={n.id}>
                  <strong>{n.entreprise.nom}</strong> · {t(`audit.owner.status.${n.statut}`)} · {t('audit.owner.assembly')} {formatDate(i18n.language, n.assemblee)}
                  {n.enVigueur && <> · {t('audit.owner.period', { from: formatDate(i18n.language, n.debut), to: formatDate(i18n.language, n.fin) })}</>}
                  {n.statut === 'proposed' && manager && (
                    <>
                      <Button variant="primary" onClick={async () => { if (await run(() => api.post(`${base}/clients/${n.id}/reponse`, { accept: true }), 'audit.space.accepted')) home.reload(); }}>{t('audit.space.accept')}</Button>
                      <Button variant="ghost" onClick={async () => { if (await run(() => api.post(`${base}/clients/${n.id}/reponse`, { accept: false }), 'audit.space.declined')) home.reload(); }}>{t('audit.space.decline')}</Button>
                    </>
                  )}
                  {n.enVigueur && <Button variant="ghost" onClick={() => setOpen(n.id)}>{t('audit.space.open')}</Button>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {current && current.enVigueur && <Client key={current.id} base={`${base}/clients/${current.id}`} appointment={current} run={run} />}
    </div>
  );
}
