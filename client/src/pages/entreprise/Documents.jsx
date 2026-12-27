import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Archive, Download, FileUp, History, Upload } from 'lucide-react';
import { api, ApiError } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { STAMP_PATH, useStampUrl } from '../../lib/stamp.js';
import { formatDate } from '../../lib/format.js';
import { formatMoney } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import { downloadCsv } from '../../lib/downloadCsv.js';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { SourcesSection } from './Sources.jsx';
import './Watch.css';

// ECR-0006 « Coffre des documents » and ECR-0004 / ECR-0313 / ECR-0330 / ECR-0347 « Imports », 2026-12-07:
// the part « Documents et imports », common to every public.

// A refused file says why: its type (sniffed from its content) or its size.
const fileError = (err) => {
  if (err instanceof ApiError && err.status === 415 && !err.details?.reason) return new ApiError(415, err.message, { reason: 'unsupportedFile' });
  if (err instanceof ApiError && err.status === 413 && !err.details?.reason) return new ApiError(413, err.message, { reason: 'fileTooLarge' });
  return err;
};
const upload = (path, file) => api.upload(path, file).catch((err) => Promise.reject(fileError(err)));
const sizeText = (bytes) => (bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`);

export function DocumentsSection({ business, can, run }) {
  return (
    <>
      {can('stamp.read') && <StampSection can={can} run={run} />}
      {can('vault.read') && <VaultSection business={business} can={can} run={run} />}
      {can('imports.read') && <ImportsSection business={business} can={can} run={run} />}
      {can('imports.read') && <SourcesSection run={run} />}
    </>
  );
}

// ---- G1: the stamp of the organisation ----------------------------------------------------------------

function StampPreview() {
  const { t } = useTranslation();
  const at = useMemo(() => new Date().toISOString(), []);
  const url = useStampUrl({ at });
  return <div className="stamp-preview">{url ? <img src={url} alt={t('stamp.alt')} /> : <span className="inv-muted">{t('stamp.none')}</span>}</div>;
}

function StampSection({ can, run }) {
  const { t, i18n } = useTranslation();
  const data = useApi(STAMP_PATH);
  if (data.status === 'loading' && !data.data) return <LoadingState />;
  if (!data.data) return null;
  const { current, history } = data.data;
  const write = can('stamp.write');
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) data.reload();
    return done;
  };
  return (
    <section className="vault-section" aria-labelledby="stamp-title" id="stamp-section">
      <h3 id="stamp-title">{t('stamp.title')}</h3>
      <p className="business-blocked-intro">{t('stamp.intro')}</p>
      <StampPreview key={current?.id ?? 'none'} />
      <p className="inv-muted">{current ? t('stamp.since', { date: formatDate(i18n.language, current.validFrom) }) : t('stamp.noneYet')}</p>
      {write && (
        <p className="inv-actions">
          <label className="btn btn-ghost inv-upload">
            <Upload size={14} aria-hidden="true" /> {t(current ? 'stamp.replace' : 'stamp.upload')}
            <input
              type="file"
              hidden
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const chosen = e.target.files?.[0];
                e.target.value = '';
                if (chosen) act(() => upload(STAMP_PATH, chosen), current ? 'stamp.replaced' : 'stamp.added');
              }}
            />
          </label>
          {current && (
            <Button type="button" variant="ghost" onClick={() => act(() => api.delete(STAMP_PATH), 'stamp.removed')}>
              {t('stamp.remove')}
            </Button>
          )}
        </p>
      )}
      <p className="print-small">{t('stamp.rules')}</p>
      {history.length > 1 && <p className="inv-muted">{t('stamp.history', { count: history.length })}</p>}
    </section>
  );
}

// ---- ECR-0006: the vault ----------------------------------------------------------------------------

const EMPTY_DOC = { type: 'juridique', titre: '', date: '', expireLe: '', tiersId: '', confidentiel: false, note: '' };

function VaultSection({ can, run }) {
  const { t, i18n } = useTranslation();
  const [filter, setFilter] = useState({ type: '', q: '', revoques: false });
  const query = new URLSearchParams({ ...(filter.type ? { type: filter.type } : {}), ...(filter.q.trim() ? { q: filter.q.trim() } : {}), ...(filter.revoques ? { revoques: 'true' } : {}) }).toString();
  const data = useApi(`/fin/entreprise/coffre?${query}`);
  const contacts = useApi(can('finance.read') ? '/fin/entreprise/tiers' : null);
  const [form, setForm] = useState(EMPTY_DOC);
  const [file, setFile] = useState(null);
  const [revoking, setRevoking] = useState(null);
  const [reason, setReason] = useState('');
  const rules = useApi('/fin/entreprise/coffre/conservation');
  // SRV-0039: what the law keeps whatever the durations chosen here (invoices, payslips).
  const legal = useApi('/fin/entreprise/conservation-legale');
  const write = can('vault.write');
  if (data.status === 'loading' && !data.data) return <LoadingState />;
  if (!data.data) return null;
  const v = data.data;
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) data.reload();
    return done;
  };

  const create = async (e) => {
    e.preventDefault();
    const body = { type: form.type, titre: form.titre.trim(), date: form.date || null, expireLe: form.expireLe || null, tiersId: form.tiersId || null, note: form.note.trim() || null, ...(can('vault.confidential') ? { confidentiel: form.confidentiel } : {}) };
    const done = await act(async () => {
      const { document } = await api.post('/fin/entreprise/coffre', body, { idempotencyKey: newIdempotencyKey() });
      if (file) await upload(`/fin/entreprise/coffre/${document.id}/fichier`, file);
    }, 'vault.added');
    if (done) {
      setForm(EMPTY_DOC);
      setFile(null);
    }
  };

  const expiryTag = (d) => {
    if (!d.expiration || d.statut !== 'actif') return null;
    if (d.expiration.etat === 'expire') return <span className="academy-tag vault-tag-late">{t('vault.expired', { date: formatDate(i18n.language, d.expireLe) })}</span>;
    if (d.expiration.etat === 'bientot') return <span className="academy-tag vault-tag-soon">{t('vault.expiresSoon', { count: d.expiration.jours, date: formatDate(i18n.language, d.expireLe) })}</span>;
    return <span className="inv-muted">{t('vault.validUntil', { date: formatDate(i18n.language, d.expireLe) })}</span>;
  };

  return (
    <section className="startup-validation" aria-labelledby="vault-title">
      <h2 id="vault-title">
        <Archive size={18} aria-hidden="true" /> {t('vault.title')}
      </h2>
      <p className="business-blocked-intro">{t('vault.intro')}</p>

      <ul className="startup-stats">
        <li>
          <span>{t('vault.kpis.documents')}</span>
          <strong>{v.totaux.documents}</strong>
        </li>
        <li>
          <span>{t('vault.kpis.soon', { days: v.joursRappel })}</span>
          <strong>{v.totaux.bientotExpires}</strong>
        </li>
        <li>
          <span>{t('vault.kpis.expired')}</span>
          <strong>{v.totaux.expires}</strong>
        </li>
        <li>
          <span>{t('vault.kpis.noFile')}</span>
          <strong>{v.totaux.sansFichier}</strong>
        </li>
      </ul>

      {write && (
        <form className="business-form" onSubmit={create}>
          <h3>{t(v.vide ? 'vault.firstTitle' : 'vault.addTitle')}</h3>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('vault.type'))}
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                {v.types.map((type) => (
                  <option key={type} value={type}>
                    {t(`vault.types.${type}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="regw-wide">
              {fieldLabel(t('vault.docTitle'))}
              <input required maxLength={160} value={form.titre} onChange={(e) => setForm({ ...form, titre: e.target.value })} />
            </label>
            <label>
              {fieldLabel(t('vault.date'))}
              <DateInput value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </label>
            <label>
              {fieldLabel(t('vault.expiresAt'))}
              <DateInput value={form.expireLe} onChange={(e) => setForm({ ...form, expireLe: e.target.value })} />
            </label>
            {(contacts.data?.tiers ?? []).length > 0 && (
              <label>
                {fieldLabel(t('vault.contact'))}
                <select value={form.tiersId} onChange={(e) => setForm({ ...form, tiersId: e.target.value })}>
                  <option value="">{t('vault.noContact')}</option>
                  {contacts.data.tiers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="regw-wide">
              {fieldLabel(t('vault.file'))}
              <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
          </div>
          {can('vault.confidential') && (
            <label className="pilot-check">
              <input type="checkbox" checked={form.confidentiel} onChange={(e) => setForm({ ...form, confidentiel: e.target.checked })} /> {fieldLabel(t('vault.confidentialHint'))}
            </label>
          )}
          <p className="watch-ref">{t('vault.fileHint')}</p>
          <Button type="submit">
            <FileUp size={16} aria-hidden="true" /> {t('vault.add')}
          </Button>
        </form>
      )}

      <div className="business-form-row vault-filters">
        <label>
          {fieldLabel(t('vault.filterType'))}
          <select value={filter.type} onChange={(e) => setFilter({ ...filter, type: e.target.value })}>
            <option value="">{t('vault.allTypes')}</option>
            {v.types.map((type) => (
              <option key={type} value={type}>
                {t(`vault.types.${type}`)} ({v.totaux.parType[type] ?? 0})
              </option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(t('vault.search'))}
          <input type="search" value={filter.q} maxLength={100} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
        </label>
        <label className="pilot-check">
          <input type="checkbox" checked={filter.revoques} onChange={(e) => setFilter({ ...filter, revoques: e.target.checked })} /> {t('vault.showRevoked')}
        </label>
        <Button type="button" variant="ghost" onClick={() => downloadCsv(`/fin/entreprise/coffre/export?${query}`, 'coffre-documents.csv')}>
          <Download size={16} aria-hidden="true" /> {t('vault.export')}
        </Button>
      </div>

      {v.vide ? (
        <p className="business-empty">{t('vault.empty')}</p>
      ) : v.documents.length === 0 ? (
        <p className="business-empty">{t('vault.noMatch')}</p>
      ) : (
        <ul className="business-late">
          {v.documents.map((d) => {
            const own = d.origine === 'coffre';
            return (
              <li key={d.id}>
                <span className="business-late-label">
                  <strong>{d.titre}</strong> · {t(`vault.types.${d.type}`)}
                  {!own && <span className="academy-tag">{t(`vault.origins.${d.origine}`)}</span>}
                  {d.confidentiel && <span className="academy-tag">{t('vault.confidential')}</span>}
                  {d.statut === 'revoque' && <span className="academy-tag vault-tag-late">{t('vault.revokedTag', { date: formatDate(i18n.language, d.revoqueLe) })}</span>}
                  {d.date && ` · ${formatDate(i18n.language, d.date)}`}
                  {d.tiers && ` · ${d.tiers.nom}`} {expiryTag(d)}
                  <br />
                  <span className="inv-muted">{d.fichier ? t('vault.fileLine', { version: d.version, name: d.fichier.nom, size: sizeText(d.fichier.taille) }) : t('vault.noFileYet')}</span>
                  {d.motifRevocation && <span className="inv-muted"> — {d.motifRevocation}</span>}
                  {own && (
                    <>
                      <br />
                      <span className="inv-muted">
                        {t(`vault.retention.state.${d.conservation.etat}`, { years: d.conservation.annees, date: d.conservation.jusqu ? formatDate(i18n.language, d.conservation.jusqu) : '' })}
                        {d.gelLegal && ` · ${t('vault.hold.tag', { reason: d.motifGel })}`}
                      </span>
                    </>
                  )}
                </span>
                <span className="inv-actions">
                  {d.fichier && (
                    <Button type="button" variant="ghost" onClick={() => api.openFile(d.lien).catch(() => window.alert(t('vault.openFailed')))}>
                      {t('vault.preview')}
                    </Button>
                  )}
                  {own && write && d.statut === 'actif' && (
                    <label className="btn btn-ghost inv-upload">
                      <Upload size={14} aria-hidden="true" /> {t(d.fichier ? 'vault.newVersion' : 'vault.upload')}
                      <input
                        type="file"
                        className="sr-only"
                        accept="application/pdf,image/png,image/jpeg,image/webp"
                        onChange={(e) => {
                          const chosen = e.target.files?.[0];
                          e.target.value = '';
                          if (chosen) act(() => upload(`/fin/entreprise/coffre/${d.id}/fichier`, chosen), 'vault.uploaded');
                        }}
                      />
                    </label>
                  )}
                  {own && write && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={async () => {
                        if (d.gelLegal) return act(() => api.post(`/fin/entreprise/coffre/${d.id}/gel`, { actif: false }), 'vault.hold.lifted');
                        const motif = window.prompt(t('vault.hold.reasonPrompt'));
                        if (motif?.trim()) await act(() => api.post(`/fin/entreprise/coffre/${d.id}/gel`, { actif: true, motif: motif.trim() }), 'vault.hold.put_done');
                      }}
                    >
                      {t(d.gelLegal ? 'vault.hold.lift' : 'vault.hold.put')}
                    </Button>
                  )}
                  {own && write && d.statut === 'revoque' && d.conservation.etat === 'echue' && !d.gelLegal && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={async () => {
                        if (window.confirm(t('vault.retention.purgeConfirm', { title: d.titre }))) await act(() => api.delete(`/fin/entreprise/coffre/${d.id}`), 'vault.retention.purged');
                      }}
                    >
                      {t('vault.retention.purge')}
                    </Button>
                  )}
                  {own && write && d.statut === 'actif' && revoking !== d.id && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setRevoking(d.id);
                        setReason('');
                      }}
                    >
                      {t('vault.revoke')}
                    </Button>
                  )}
                </span>
                {revoking === d.id && (
                  <form
                    className="business-form-row"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (await act(() => api.post(`/fin/entreprise/coffre/${d.id}/revoquer`, { motif: reason.trim() }), 'vault.revoked')) setRevoking(null);
                    }}
                  >
                    <label className="regw-wide">
                      {fieldLabel(t('vault.revokeReason'))}
                      <input required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
                    </label>
                    <Button type="submit">{t('vault.revokeConfirm')}</Button>
                    <Button type="button" variant="ghost" onClick={() => setRevoking(null)}>
                      {t('vault.cancel')}
                    </Button>
                  </form>
                )}
                {d.versions.length > 0 && (
                  <details>
                    <summary>{t('vault.history', { count: d.versions.length })}</summary>
                    <ul>
                      {d.versions.map((ver) => (
                        <li key={ver.version}>
                          {t('vault.historyLine', { version: ver.version, name: ver.nom, date: formatDate(i18n.language, ver.le) })} <code className="inv-muted">{ver.empreinte.slice(0, 16)}</code>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {rules.data && (
        <details>
          <summary>{t('vault.retention.title')}</summary>
          <p className="inv-muted">{t('vault.retention.intro')}</p>
          <ul className="trade-pieces">
            {rules.data.types.map((r) => (
              <li key={r.type}>
                <span>{t(`vault.types.${r.type}`)}</span>
                <input
                  type="number"
                  min={1}
                  max={rules.data.maxAnnees}
                  defaultValue={r.annees ?? ''}
                  disabled={!write}
                  aria-label={t('vault.retention.yearsFor', { type: t(`vault.types.${r.type}`) })}
                  onBlur={async (e) => {
                    const value = e.target.value.trim() === '' ? null : Number(e.target.value);
                    if (value === r.annees) return;
                    if (await act(() => api.put('/fin/entreprise/coffre/conservation', { type: r.type, annees: value }), 'vault.retention.saved')) rules.reload();
                  }}
                />
                <span className="inv-muted">{r.annees === null ? t('vault.retention.undefined') : t('vault.retention.years', { count: r.annees })}</span>
              </li>
            ))}
          </ul>
          {legal.data?.conservationLegale && (
            <>
              <p className="inv-muted">{t('vault.retention.legalIntro')}</p>
              <ul className="trade-pieces">
                {['factures', 'bulletins'].map((k) => {
                  const row = legal.data.conservationLegale[k];
                  return (
                    <li key={k}>
                      <span>{t(`vault.retention.legal.${k}`)}</span>
                      <span>{t('vault.retention.years', { count: row.annees })}</span>
                      <span className="inv-muted">{row.nombre === 0 ? t('vault.retention.legalNone') : t('vault.retention.legalKept', { n: row.nombre, date: formatDate(i18n.language, row.jusqu) })}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </details>
      )}
      <p className="watch-ref">{t('vault.note')}</p>
    </section>
  );
}

// ---- ECR-0004 / ECR-0313 / ECR-0330 / ECR-0347: imports -----------------------------------------------

export function ImportsSection({ business, can, run }) {
  const { t, i18n } = useTranslation();
  const view = useApi('/fin/entreprise/imports');
  const [type, setType] = useState('');
  const [read, setRead] = useState(null);
  const [mapping, setMapping] = useState({});
  const [report, setReport] = useState(null);
  const [onlyAccepted, setOnlyAccepted] = useState(false);
  if (view.status === 'loading' && !view.data) return <LoadingState />;
  if (!view.data) return null;
  const v = view.data;
  const write = can('imports.write');
  const allowed = v.types.filter((x) => x.autorise);
  const current = type || allowed[0]?.type || '';
  const fields = v.types.find((x) => x.type === current)?.champs ?? [];
  const money = (x) => formatMoney(i18n.language, x, business.currency);
  const reset = () => {
    setRead(null);
    setReport(null);
    setMapping({});
    setOnlyAccepted(false);
  };
  const reasonText = (r) => t(`imports.reasons.${r.raison}`, { defaultValue: t('imports.reasons.refused') });

  const readFile = async (file) => {
    reset();
    let answer = null;
    const done = await run(async () => {
      answer = await upload(`/fin/entreprise/imports/lire?type=${current}`, file);
    }, 'imports.read');
    if (done && answer) {
      setRead(answer);
      setMapping(answer.correspondance ?? {});
    }
  };
  const body = () => ({ type: current, correspondance: Object.fromEntries(fields.map((f) => [f.cle, mapping[f.cle] ?? null])), lignes: read.lignes });
  const test = async () => {
    let answer = null;
    const done = await run(async () => {
      answer = await api.post('/fin/entreprise/imports/verifier', body());
    }, 'imports.tested');
    if (done && answer) setReport(answer.rapport);
  };
  const apply = async () => {
    let answer = null;
    const done = await run(async () => {
      answer = await api.post('/fin/entreprise/imports', { ...body(), fichier: { nom: read.fichier.nom, empreinte: read.fichier.empreinte, format: read.fichier.format }, seulementAcceptees: onlyAccepted }, { idempotencyKey: newIdempotencyKey() });
    }, 'imports.applied');
    if (done && answer) {
      reset();
      view.reload();
    }
  };
  const missing = fields.filter((f) => f.obligatoire && (mapping[f.cle] === null || mapping[f.cle] === undefined));

  return (
    <section className="startup-validation" aria-labelledby="imports-title">
      <h2 id="imports-title">
        <FileUp size={18} aria-hidden="true" /> {t('imports.title')}
      </h2>
      <p className="business-blocked-intro">{t('imports.intro')}</p>

      <h3>{t('imports.statusTitle')}</h3>
      <table className="pilot-table">
        <thead>
          <tr>
            <th scope="col">{t('imports.type')}</th>
            <th scope="col">{t('imports.last')}</th>
            <th scope="col">{t('imports.status')}</th>
            <th scope="col">{t('imports.gaps')}</th>
            <th scope="col">{t('imports.template')}</th>
          </tr>
        </thead>
        <tbody>
          {v.types.map((x) => (
            <tr key={x.type}>
              <th scope="row">{t(`imports.types.${x.type}`)}</th>
              <td>{x.dernier ? t('imports.lastLine', { date: formatDate(i18n.language, x.dernier.le), count: x.latenceJours }) : x.autorise ? t('imports.never') : t('imports.notAvailable')}</td>
              <td>{x.dernier ? t(`imports.statuses.${x.dernier.statut}`) : '—'}</td>
              <td>{x.dernier ? x.dernier.ecarts : '—'}</td>
              <td>
                {x.autorise && (
                  <Button type="button" variant="ghost" onClick={() => downloadCsv(`/fin/entreprise/imports/modeles/${x.type}`, `modele-${x.type}.csv`)}>
                    <Download size={14} aria-hidden="true" /> {t('imports.download')}
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {write && allowed.length > 0 && (
        <div className="business-form">
          <h3>{t('imports.newTitle')}</h3>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('imports.whatType'))}
              <select
                value={current}
                onChange={(e) => {
                  setType(e.target.value);
                  reset();
                }}
              >
                {allowed.map((x) => (
                  <option key={x.type} value={x.type}>
                    {t(`imports.types.${x.type}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="btn btn-ghost inv-upload">
              <Upload size={14} aria-hidden="true" /> {t(read ? 'imports.otherFile' : 'imports.chooseFile')}
              <input
                type="file"
                className="sr-only"
                accept=".csv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => {
                  const chosen = e.target.files?.[0];
                  e.target.value = '';
                  if (chosen) readFile(chosen);
                }}
              />
            </label>
          </div>
          <p className="watch-ref">{t(`imports.hints.${current}`)}</p>
          <p className="watch-ref">{t('imports.limits', { rows: v.limites.lignes, size: sizeText(v.limites.octets) })}</p>

          {read && (
            <>
              <p className="watch-ref">{t('imports.fileLine', { name: read.fichier.nom, format: read.fichier.format.toUpperCase(), rows: read.lignes.length, columns: read.colonnes.length })}</p>
              {read.dejaImporte && (
                <p className="business-document-warning">
                  <AlertTriangle size={14} aria-hidden="true" /> {t('imports.alreadyImported', { date: formatDate(i18n.language, read.dejaImporte.le), type: t(`imports.types.${read.dejaImporte.type}`) })}
                </p>
              )}
              <h4>{t('imports.mappingTitle')}</h4>
              <div className="business-form-row">
                {fields.map((f) => (
                  <label key={f.cle}>
                    {fieldLabel(f.obligatoire ? t(`imports.fields.${f.cle}`) : `${t(`imports.fields.${f.cle}`)} (${t('imports.optional')})`)}
                    <select
                      value={mapping[f.cle] ?? ''}
                      onChange={(e) => {
                        setMapping({ ...mapping, [f.cle]: e.target.value === '' ? null : Number(e.target.value) });
                        setReport(null);
                      }}
                    >
                      <option value="">{t('imports.notImported')}</option>
                      {read.colonnes.map((c, i) => (
                        <option key={`${c}-${i}`} value={i}>
                          {c}
                          {read.lignes[0]?.[i] ? ` — ${read.lignes[0][i].slice(0, 24)}` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              {missing.length > 0 && <p className="business-document-warning">{t('imports.missingFields', { list: missing.map((f) => t(`imports.fields.${f.cle}`)).join(', ') })}</p>}
              <Button type="button" variant="ghost" disabled={missing.length > 0} onClick={test}>
                {t('imports.test')}
              </Button>
            </>
          )}

          {report && (
            <>
              <h4>{t('imports.reportTitle')}</h4>
              <ul className="startup-stats">
                <li>
                  <span>{t(current === 'ecritures' ? 'imports.kpis.acceptedLines' : 'imports.kpis.accepted')}</span>
                  <strong>{report.acceptees}</strong>
                </li>
                <li>
                  <span>{t('imports.kpis.rejected')}</span>
                  <strong>{report.rejetees}</strong>
                </li>
                <li>
                  <span>{t(current === 'ecritures' ? 'imports.kpis.duplicatePieces' : 'imports.kpis.duplicates')}</span>
                  <strong>{report.doublons}</strong>
                </li>
                {report.aCreer?.tiers > 0 && (
                  <li>
                    <span>{t('imports.kpis.newContacts')}</span>
                    <strong>{report.aCreer.tiers}</strong>
                  </li>
                )}
              </ul>
              {report.totaux && current === 'factures' && <p className="watch-ref">{t('imports.invoiceTotals', { excl: money(report.totaux.montantHT), tax: money(report.totaux.tva) })}</p>}
              {report.totaux && current === 'ecritures' && <p className="watch-ref">{t('imports.entryTotals', { pieces: report.totaux.pieces, debit: money(report.totaux.debit), credit: money(report.totaux.credit) })}</p>}
              {report.rejets.length > 0 && (
                <table className="pilot-table">
                  <thead>
                    <tr>
                      <th scope="col">{t('imports.line')}</th>
                      <th scope="col">{t('imports.field')}</th>
                      <th scope="col">{t('imports.problem')}</th>
                      <th scope="col">{t('imports.value')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.rejets.slice(0, 100).map((r, i) => (
                      <tr key={`${r.ligne}-${i}`}>
                        <td>{r.ligne ?? '—'}</td>
                        <td>{r.champ ? t(`imports.fields.${r.champ}`) : '—'}</td>
                        <td>{reasonText(r)}</td>
                        <td>{r.valeur ?? ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {report.rejetees > 0 && current !== 'ecritures' && report.acceptees > 0 && (
                <label className="pilot-check">
                  <input type="checkbox" checked={onlyAccepted} onChange={(e) => setOnlyAccepted(e.target.checked)} /> {t('imports.onlyAccepted')}
                </label>
              )}
              {report.rejetees > 0 && current === 'ecritures' && <p className="business-document-warning">{t('imports.entriesAllOrNothing')}</p>}
              {report.acceptees === 0 && report.rejetees === 0 && report.doublons > 0 && <p className="watch-ref">{t('imports.nothingNew')}</p>}
              <Button type="button" disabled={report.acceptees === 0 || (report.rejetees > 0 && (current === 'ecritures' || !onlyAccepted))} onClick={apply}>
                {t('imports.apply')}
              </Button>
            </>
          )}
        </div>
      )}
      {can('ledger.read') && <p className="watch-ref">{t('imports.bankHint')}</p>}

      {v.historique.length > 0 && (
        <details>
          <summary>
            <History size={14} aria-hidden="true" /> {t('imports.history', { count: v.historique.length })}
          </summary>
          <table className="pilot-table">
            <thead>
              <tr>
                <th scope="col">{t('imports.date')}</th>
                <th scope="col">{t('imports.type')}</th>
                <th scope="col">{t('imports.file')}</th>
                <th scope="col">{t('imports.status')}</th>
                <th scope="col">{t('imports.counts')}</th>
              </tr>
            </thead>
            <tbody>
              {v.historique.map((h) => (
                <tr key={h.id}>
                  <td>{formatDate(i18n.language, h.le)}</td>
                  <td>{t(`imports.types.${h.type}`)}</td>
                  <td>
                    {h.fichier} <span className="inv-muted">({h.format.toUpperCase()})</span>
                  </td>
                  <td>{t(`imports.statuses.${h.statut}`)}</td>
                  <td>{t('imports.countsLine', { created: h.creees, rejected: h.rejetees, duplicates: h.doublons })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}
