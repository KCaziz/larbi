import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Archive, Braces, Download, FileSpreadsheet, FileText, Printer, Share2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { AgeText, BankGapText } from './FreshnessMeasures.jsx';
import { SignaturePanel } from './SignaturePanel.jsx';
import { downloadCsv } from '../../lib/downloadCsv.js';
import { formatDate } from '../../lib/format.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { ReportTable } from './Reports.jsx';
import BackgroundExports from './BackgroundExports.jsx';
import './Watch.css';

// R56-13 — ECR-0016 « Exports et rapports », ECR-0189 « Rapports et exportations », ECR-0322 « Centre des exports »,
// ECR-0349 « Centre exports et archives »: every generated report is an archive — dated, numbered, with its author, its quality
// and a fingerprint — that leaves as CSV, Excel or PDF from the SAME snapshot, and the journal says who took what and when.
const PDF_NOTE_KEY = 'exportCenter.pdfHint';
// R60-4 (ECR-0322): the module exports the server says this person may take, each by its own route.
const MODULE_PATHS = {
  documents: '/fin/entreprise/documents/export',
  clients: '/fin/entreprise/clients/export',
  tresorerie: '/fin/entreprise/tresorerie/export',
  coffre: '/fin/entreprise/coffre/export',
};

/** The snapshot laid out for the printer: opened by « PDF », it prints at once and closes when the print dialog does. */
function PrintableArchive({ archive, business, onDone }) {
  const { t, i18n } = useTranslation();
  const [finish] = useState(() => onDone);
  useEffect(() => {
    document.body.classList.add('printing-document');
    const done = () => finish();
    window.addEventListener('afterprint', done);
    const timer = window.setTimeout(() => window.print(), 120);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', done);
      document.body.classList.remove('printing-document');
    };
  }, [finish]);
  const period = archive.parametres?.du ? `${formatDate(i18n.language, archive.parametres.du)} → ${formatDate(i18n.language, archive.parametres.au)}` : '';
  return createPortal(
    <div className="print-sheet-root">
      <article className="print-sheet" dir={i18n.dir?.() ?? 'ltr'}>
        <header className="print-head">
          <div>
            <strong className="print-org">{business.tradeName || business.name}</strong>
            <div>{t('exportCenter.print.line', { number: archive.numero, version: archive.version })}</div>
          </div>
          <div className="print-title">
            <h1>{archive.titre}</h1>
            <div>{period}</div>
          </div>
        </header>
        <ReportTable result={archive.resultat} currency={business.currency} />
        <p className="inv-muted">{t('exportCenter.print.fingerprint', { value: archive.empreinte })}</p>
      </article>
    </div>,
    document.body,
  );
}

export function ExportCenterSection({ business }) {
  const { t, i18n } = useTranslation();
  const center = useApi('/fin/entreprise/exports-archives');
  const [printing, setPrinting] = useState(null);
  const [failed, setFailed] = useState(null);
  const [sharing, setSharing] = useState(null);
  const [share, setShare] = useState({ destinataire: '', jours: 7 });
  const [link, setLink] = useState(null);
  if (center.status === 'loading' && !center.data) return <LoadingState />;
  if (!center.data) return null;
  const { archives, exports: journal, limiteLignes, droits } = center.data;

  const take = async (name, fn) => {
    setFailed(null);
    const done = await fn();
    if (done === false) setFailed(name);
    center.reload();
  };
  const print = async (archive) => {
    setFailed(null);
    const answer = await api.get(`/fin/entreprise/rapports/generes/${archive.id}`).catch(() => null);
    if (!answer?.rapport) return setFailed(archive.id);
    // The printed copy is a take like the others: the journal says who and when.
    await api.post(`/fin/entreprise/rapports/generes/${archive.id}/impression`, {}).catch(() => null);
    setPrinting({ ...answer.rapport, empreinte: archive.empreinte });
    center.reload();
  };
  const file = (a, ext) => `rapport-${a.numero}-v${a.version}.${ext}`;
  // R60-4 (ECR-0189): share an archive from here, through the same time-limited link as the reports' history.
  const doShare = async (event, id) => {
    event.preventDefault();
    setFailed(null);
    const answer = await api
      .post(`/fin/entreprise/rapports/generes/${id}/partages`, { destinataire: share.destinataire.trim(), joursValidite: Number(share.jours) }, { idempotencyKey: newIdempotencyKey() })
      .catch(() => null);
    if (!answer?.secret) return setFailed(id);
    setLink({ id, url: `${window.location.origin}/rapport-partage/${answer.secret}` });
    setSharing(null);
    setShare({ destinataire: '', jours: 7 });
    center.reload();
  };
  const modules = (center.data.modules ?? []).filter((m) => MODULE_PATHS[m.cle]);

  return (
    <section className="startup-validation" aria-labelledby="export-center-title">
      <h2 id="export-center-title">
        <Archive size={18} aria-hidden="true" /> {t('exportCenter.title')}
      </h2>
      <p className="business-blocked-intro">{t('exportCenter.intro')}</p>
      <p className="inv-muted">{t('exportCenter.rule', { limit: limiteLignes.toLocaleString(i18n.language) })}</p>
      {center.data.donnees && (
        <p className="inv-muted" data-measure="dataState">
          {t('exportCenter.dataState')} <AgeText age={center.data.donnees.age} /> · {t('freshness.bankGapLabel')} <BankGapText gap={center.data.donnees.rapprochement} />
        </p>
      )}
      {failed && (
        <p className="form-error" role="alert">
          {t('exportCenter.failed')}
        </p>
      )}

      <h3>{t('exportCenter.archivesTitle')}</h3>
      {archives.length === 0 ? (
        <p className="business-empty">{t(droits.generer ? 'exportCenter.archivesEmpty' : 'exportCenter.archivesEmptyReader')}</p>
      ) : (
        <div className="pilot-table-wrap">
          <table className="pilot-table">
            <thead>
              <tr>
                {['number', 'title', 'period', 'date', 'author', 'quality', 'fingerprint'].map((c) => (
                  <th key={c}>{t(`exportCenter.cols.${c}`)}</th>
                ))}
                <th>{t('exportCenter.cols.files')}</th>
              </tr>
            </thead>
            <tbody>
              {archives.map((a) => (
                <tr key={a.id}>
                  <td>
                    {a.numero} · {t('reports.versionShort', { version: a.version })}
                  </td>
                  <td>{a.titre}</td>
                  <td>
                    {formatDate(i18n.language, a.periode.du)} → {formatDate(i18n.language, a.periode.au)}
                  </td>
                  <td>{formatDate(i18n.language, a.creeLe)}</td>
                  <td>{a.auteur ?? '—'}</td>
                  <td>{a.partiel ? t('exportCenter.quality.partial') : t('exportCenter.quality.complete')}</td>
                  <td>
                    <code title={a.empreinte}>{a.empreinte.slice(0, 12)}…</code>
                  </td>
                  <td>
                    <Button type="button" variant="ghost" onClick={() => take(a.id, () => downloadCsv(`/fin/entreprise/rapports/generes/${a.id}/export`, file(a, 'csv')))}>
                      <Download size={14} aria-hidden="true" /> CSV
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => take(a.id, () => downloadCsv(`/fin/entreprise/rapports/generes/${a.id}/export.xlsx`, file(a, 'xlsx')))}>
                      <FileSpreadsheet size={14} aria-hidden="true" /> Excel
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => print(a)}>
                      <Printer size={14} aria-hidden="true" /> PDF
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => take(a.id, () => downloadCsv(`/fin/entreprise/rapports/generes/${a.id}/export.json`, file(a, 'json')))}>
                      <Braces size={14} aria-hidden="true" /> JSON
                    </Button>
                    {droits.generer && (
                      <Button type="button" variant="ghost" aria-expanded={sharing === a.id} onClick={() => setSharing(sharing === a.id ? null : a.id)}>
                        <Share2 size={14} aria-hidden="true" /> {t('exportCenter.share')}
                      </Button>
                    )}
                    {sharing === a.id && (
                      <form className="business-form" onSubmit={(e) => doShare(e, a.id)} aria-label={t('exportCenter.shareTitle')}>
                        <label>
                          {t('exportCenter.shareRecipient')}
                          <input value={share.destinataire} onChange={(e) => setShare((s) => ({ ...s, destinataire: e.target.value }))} minLength={2} maxLength={160} required />
                        </label>
                        <label>
                          {t('exportCenter.shareDays')}
                          <input type="number" min={1} max={30} value={share.jours} onChange={(e) => setShare((s) => ({ ...s, jours: e.target.value }))} required />
                        </label>
                        <Button type="submit" variant="secondary">
                          {t('exportCenter.shareSend')}
                        </Button>
                      </form>
                    )}
                    <SignaturePanel objet="rapport" id={a.id} canSign={droits.generer} />
                    {link?.id === a.id && (
                      <p className="inv-muted">
                        {t('exportCenter.shareLink')} <code>{link.url}</code>
                      </p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="inv-muted">{t(PDF_NOTE_KEY)}</p>

      {modules.length > 0 && (
        <>
          <h3>{t('exportCenter.modulesTitle')}</h3>
          <ul className="business-late">
            {modules.map((m) => (
              <li key={m.cle}>
                <span className="business-late-label">{t(`exportCenter.modules.${m.cle}`)}</span>
                <Button type="button" variant="ghost" onClick={() => take(m.cle, () => downloadCsv(MODULE_PATHS[m.cle], `fincludia-${m.cle}.csv`))}>
                  <Download size={14} aria-hidden="true" /> CSV
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}

      <BackgroundExports modules={modules} />

      <h3>
        <FileText size={16} aria-hidden="true" /> {t('exportCenter.journalTitle')}
      </h3>
      {journal.length === 0 ? (
        <p className="business-empty">{t('exportCenter.journalEmpty')}</p>
      ) : (
        <ul className="business-late">
          {journal.map((e) => (
            <li key={e.id}>
              <span className="business-late-label">
                {t(`exportCenter.actions.${e.action}`, { defaultValue: e.action })}
                {e.format ? ` (${e.format.toUpperCase()})` : ''} — {e.qui ?? t('exportCenter.unknownActor')}
              </span>
              <span className="business-late-due">{new Date(e.le).toLocaleString(i18n.language)}</span>
            </li>
          ))}
        </ul>
      )}
      {printing && <PrintableArchive archive={printing} business={business} onDone={() => setPrinting(null)} />}
    </section>
  );
}
