import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Building, Check, Download, Handshake, Plus, Trash2, X } from 'lucide-react';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate, formatRatio } from '../../lib/format.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';
import FigureCard from '../../components/fincludia/FigureCard.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { FinancerShares } from '../entreprise/Financing.jsx';
import { InstitutionSearch, OwnFormations, Sessions } from './InstitutionTraining.jsx';
import { matches } from '../../lib/textMatch.js';
import { InstitutionSeats } from './InstitutionSeats.jsx';
import AccountingFirm from './AccountingFirm.jsx';
import { useAuth } from '../../auth/useAuth.js';
import '../entreprise/Business.css';
import DateInput from '../../components/ui/DateInput.jsx';
import FirmRegWatch from './FirmRegWatch.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// P13-05, lot I (2026-11-25): the partners' and institutions' own space
// (ECR-0287 to 0294, ECR-0307). Nothing is shown without a consent given
// elsewhere; an institution sees aggregates only, above its threshold.

const STATUSES = ['received', 'in_review', 'answered', 'closed'];
const RANKINGS = ['prioritaire', 'a_etudier', 'en_attente', 'ecarte'];
const ANNOTATION_TARGETS = ['profile', 'dashboard', 'cashPlan', 'documents', 'projects', 'scenarios'];

async function download(path, name, t) {
  try {
    const response = await fetch(`${import.meta.env.VITE_API_URL || '/api'}${path}`, { credentials: 'include', cache: 'no-store' });
    if (!response.ok) throw new Error(String(response.status));
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
  } catch {
    window.alert(t('partnerPortal.downloadFailed'));
  }
}

export default function PartnerPortalPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const spaces = useApi('/fin/partenaire/espaces');
  const [chosen, setChosen] = useState(null);
  const [message, setMessage] = useState(null);
  useDocumentMeta(t('partnerPortal.title'), t('partnerPortal.intro'));
  const list = spaces.data?.espaces ?? [];
  const current = list.find((s) => s.id === chosen) ?? list[0] ?? null;

  const run = async (action, okKey) => {
    setMessage(null);
    try {
      const result = await action();
      setMessage({ kind: 'ok', text: t(okKey) });
      return result ?? true;
    } catch (err) {
      const reason = err?.details?.reason;
      setMessage({ kind: 'error', text: reason ? t(`partnerPortal.errors.${reason}`, { ...err.details, defaultValue: t(errorKey(err)) }) : t(errorKey(err)) });
      return false;
    }
  };

  return (
    <>
      <PageHeader icon={Handshake} title={t('partnerPortal.title')} subtitle={t('partnerPortal.intro')} maxWidth={1100} />
      <div className="business-page">
        {message && (
          <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
            {message.text}
          </p>
        )}
        {spaces.status === 'loading' && !spaces.data ? (
          <LoadingState />
        ) : list.length === 0 ? (
          // R21 (2026-11-29): what this space is, and how one becomes a member.
          <section className="partner-none" aria-labelledby="partner-none-title">
            <h2 id="partner-none-title">{t('partnerPortal.none')}</h2>
            <p>{t('partnerPortal.noneWhat')}</p>
            <ul>
              <li>{t('partnerPortal.kinds.financer')}</li>
              <li>{t('partnerPortal.kinds.institution')}</li>
              <li>{t('partnerPortal.kinds.cip')}</li>
              <li>{t('partnerPortal.kinds.accounting')}</li>
            </ul>
            <p>
              <strong>{t('partnerPortal.noneHow')}</strong>
            </p>
            {user?.role === 'admin' && (
              <Button to="/admin/partenaires" variant="primary" arrow>
                {t('partnerPortal.noneAdmin')}
              </Button>
            )}
          </section>
        ) : (
          <>
            {list.length > 1 && (
              <div className="business-tabs" role="tablist" aria-label={t('partnerPortal.spaces')}>
                {list.map((s) => (
                  <button key={s.id} type="button" role="tab" aria-selected={current?.id === s.id} className={current?.id === s.id ? 'business-tab is-on' : 'business-tab'} onClick={() => setChosen(s.id)}>
                    {s.name}
                  </button>
                ))}
              </div>
            )}
            {current && <p className="inv-muted inv-note">{t(`partnerPortal.kinds.${current.kind}`)}</p>}
            {current?.kind === 'financer' && <Financer key={current.id} spaceId={current.id} run={run} />}
            {current?.kind === 'financer' && <FinancerShares key={`shares-${current.id}`} spaceId={current.id} />}
            {current?.kind === 'institution' && current.role === 'trainer' && <Sessions key={`trainer-${current.id}`} spaceId={current.id} cohorts={[]} run={run} trainer />}
            {current?.kind === 'institution' && current.role !== 'trainer' && <Institution key={current.id} spaceId={current.id} run={run} />}
            {/* ECR-0143 (2026-12-07): the offers and places the institution buys, and its invoices. */}
            {current?.kind === 'institution' && current.role !== 'trainer' && <InstitutionSeats key={`seats-${current.id}`} spaceId={current.id} run={run} />}
            {current?.kind === 'cip' && <Platform key={current.id} spaceId={current.id} />}
            {/* R23: the accounting firm (ECR-0129 to 0133). */}
            {current?.kind === 'accounting' && <AccountingFirm key={current.id} spaceId={current.id} run={run} />}
            {/* R25: the firm, regulatory validator (DRT-013). */}
            {current?.kind === 'accounting' && <FirmRegWatch key={`watch-${current.id}`} spaceId={current.id} run={run} />}
          </>
        )}
      </div>
    </>
  );
}

// ---- financer (ECR-0287, 0288) -----------------------------------------------------------

function Financer({ spaceId, run }) {
  const { t, i18n } = useTranslation();
  const files = useApi(`/fin/partenaire/espaces/${spaceId}/dossiers`);
  const [open, setOpen] = useState(null);
  const [filter, setFilter] = useState({ query: '', status: '', ranking: '', from: '', to: '' });
  const data = files.data;
  if (files.status === 'loading' && !data) return <LoadingState />;
  if (!data) return null;
  const setF = (key) => (e) => setFilter((f) => ({ ...f, [key]: e.target.value }));
  const q = filter.query.trim().toLowerCase();
  const shownFiles = data.dossiers.filter(
    (d) =>
      (!q || `${d.business.tradeName ?? ''} ${d.business.name} ${d.offer.title}`.toLowerCase().includes(q)) &&
      (!filter.status || d.status === filter.status) &&
      (!filter.ranking || (filter.ranking === 'none' ? !d.ranking : d.ranking === filter.ranking)) &&
      (!filter.from || d.createdAt.slice(0, 10) >= filter.from) &&
      (!filter.to || d.createdAt.slice(0, 10) <= filter.to),
  );
  const pipe = data.synthese;
  const rank = async (id, ranking) => {
    const done = await run(() => api.put(`/fin/partenaire/espaces/${spaceId}/dossiers/${id}/classement`, { ranking: ranking || null }), 'partnerPortal.saved');
    if (done) files.reload();
  };
  return (
    <section aria-labelledby="partner-files">
      <h2 id="partner-files">{t('partnerPortal.filesTitle')}</h2>
      <p className="business-blocked-intro">{t('partnerPortal.filesIntro')}</p>
      <div className="fin-figure-grid">
        <FigureCard label={t('partnerPortal.responseTime')} answer={data.delaiReponse} />
        <article className="fin-figure">
          <h3 className="fin-figure-label">{t('partnerPortal.pipeline.complete')}</h3>
          <p className={pipe.tauxComplets === null ? 'fin-figure-value fin-figure-unknown' : 'fin-figure-value'}>{pipe.tauxComplets === null ? t('fincludia.notComputed') : formatRatio(i18n.language, pipe.tauxComplets)}</p>
          <p className="inv-muted">{t('partnerPortal.pipeline.completeHint', { done: pipe.complets, total: pipe.dossiers })}</p>
        </article>
        <article className="fin-figure">
          <h3 className="fin-figure-label">{t('partnerPortal.pipeline.late')}</h3>
          <p className="fin-figure-value">{pipe.demandesEnRetard}</p>
          <p className="inv-muted">{t('partnerPortal.pipeline.lateHint')}</p>
        </article>
      </div>
      {data.dossiers.length > 0 && (
        <div className="business-actions" role="search" aria-label={t('partnerPortal.filters.title')}>
          <label>
            {t('partnerPortal.filters.query')}
            <input value={filter.query} onChange={setF('query')} />
          </label>
          <label>
            {t('partnerPortal.filters.status')}
            <select value={filter.status} onChange={setF('status')}>
              <option value="">{t('partnerPortal.filters.all')}</option>
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {t(`partnerPortal.statuses.${st}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('partnerPortal.filters.ranking')}
            <select value={filter.ranking} onChange={setF('ranking')}>
              <option value="">{t('partnerPortal.filters.all')}</option>
              <option value="none">{t('partnerPortal.rankings.none')}</option>
              {RANKINGS.map((k) => (
                <option key={k} value={k}>
                  {t(`partnerPortal.rankings.${k}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('partnerPortal.filters.from')}
            <input type="date" value={filter.from} onChange={setF('from')} />
          </label>
          <label>
            {t('partnerPortal.filters.to')}
            <input type="date" value={filter.to} onChange={setF('to')} />
          </label>
        </div>
      )}
      {data.dossiers.length === 0 ? (
        <div className="business-empty">
          <p>{t('partnerPortal.noFile')}</p>
          <p className="inv-muted">{t('partnerPortal.noFileHelp')}</p>
        </div>
      ) : shownFiles.length === 0 ? (
        <p className="business-empty">{t('partnerPortal.filters.none')}</p>
      ) : (
        <ul className="business-documents">
          {shownFiles.map((d) => (
            <li key={d.id} className="business-document">
              <div className="business-document-head">
                <strong>{d.business.tradeName || d.business.name}</strong>
                <span>{d.offer.title}</span>
                <span className="inv-muted">{formatDate(i18n.language, d.createdAt)}</span>
                <span className="business-document-state">{t(`partnerPortal.statuses.${d.status}`)}</span>
                {d.demandesOuvertes > 0 && <span className="inv-badge">{t('partnerPortal.openRequests', { n: d.demandesOuvertes })}</span>}
                {d.echeance && <span className="inv-muted">{t('partnerPortal.dueOn', { date: formatDate(i18n.language, d.echeance) })}</span>}
                {/* SRV-0161: with its agrément missing or stale, the partner neither reads nor answers the file. */}
                {(d.agrement === 'missing' || d.agrement === 'expired') && <span className="inv-badge inv-danger">{t(`partnerPortal.agrement.${d.agrement}`)}</span>}
              </div>
              <label className="pilot-inline">
                {t('partnerPortal.filters.ranking')}
                <select value={d.ranking ?? ''} onChange={(e) => rank(d.id, e.target.value)}>
                  <option value="">{t('partnerPortal.rankings.none')}</option>
                  {RANKINGS.map((k) => (
                    <option key={k} value={k}>
                      {t(`partnerPortal.rankings.${k}`)}
                    </option>
                  ))}
                </select>
              </label>
              <Button type="button" variant="ghost" aria-expanded={open === d.id} onClick={() => setOpen(open === d.id ? null : d.id)}>
                {open === d.id ? t('partnerPortal.hide') : t('partnerPortal.open')}
              </Button>
              {open === d.id && <File spaceId={spaceId} id={d.id} run={run} onChange={files.reload} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function File({ spaceId, id, run, onChange }) {
  const { t, i18n } = useTranslation();
  const file = useApi(`/fin/partenaire/espaces/${spaceId}/dossiers/${id}`);
  const [form, setForm] = useState({ kind: 'piece', body: '', dueAt: '' });
  const [note, setNote] = useState({ target: 'dashboard', body: '' });
  const [months, setMonths] = useState({ a: '', b: '' });
  const compare = useApi(months.a && months.b ? `/fin/partenaire/espaces/${spaceId}/dossiers/${id}/comparaison?a=${months.a}&b=${months.b}` : null);
  const base = `/fin/partenaire/espaces/${spaceId}/dossiers/${id}`;
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) {
      file.reload();
      onChange();
    }
    return done;
  };
  const d = file.data?.dossier;
  if (file.status === 'loading' && !d) return <LoadingState />;
  if (!d) return null;
  const shared = d.partage;
  const currency = shared.profile?.currency ?? 'DZD';
  return (
    <div className="trade-details">
      <p className="inv-muted inv-note">{t('partnerPortal.motive', { motive: d.motive })}</p>
      {d.amount !== null && <p className="inv-muted inv-note">{t('partnerPortal.amount', { amount: formatAmount(i18n.language, d.amount, d.currency ?? currency) })}</p>}
      {d.message && <p className="forum-body">{d.message}</p>}
      <h3 className="pilot-subtitle">{t('partnerPortal.sharedTitle')}</h3>
      {(d.sharedItems ?? []).length === 0 ? (
        <p className="inv-muted inv-note">{t('partnerPortal.nothingShared')}</p>
      ) : (
        <ul className="trade-pieces">
          {shared.profile && (
            <li>
              <span>
                {t('partnerPortal.items.profile')} : {[shared.profile.name, shared.profile.legalForm, shared.profile.sector, shared.profile.wilaya].filter(Boolean).join(' · ')}
              </span>
            </li>
          )}
          {shared.dashboard && (
            <li>
              <span>{t('partnerPortal.items.dashboard')}</span>
              <span className="fin-figure-grid trade-figures">
                {['tresorerie', 'encaissements', 'creances', 'dettes', 'echu']
                  .filter((k) => shared.dashboard[k] && typeof shared.dashboard[k] === 'object' && 'resultat' in shared.dashboard[k])
                  .map((k) => (
                    <FigureCard key={k} label={t(`partnerPortal.figures.${k}`)} answer={shared.dashboard[k]} />
                  ))}
              </span>
              <span className="business-actions">
                <label>
                  {fieldLabel(t('partnerPortal.compare.a'))}
                  <input type="month" value={months.a} onChange={(e) => setMonths((m) => ({ ...m, a: e.target.value }))} />
                </label>
                <label>
                  {fieldLabel(t('partnerPortal.compare.b'))}
                  <input type="month" value={months.b} onChange={(e) => setMonths((m) => ({ ...m, b: e.target.value }))} />
                </label>
              </span>
              {compare.data && (
                <table className="pilot-table">
                  <caption>{t('partnerPortal.compare.title')}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t('partnerPortal.compare.figure')}</th>
                      <th scope="col">{compare.data.periodes.a}</th>
                      <th scope="col">{compare.data.periodes.b}</th>
                      <th scope="col">{t('partnerPortal.compare.gap')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {compare.data.lignes.map((l) => (
                      <tr key={l.cle}>
                        <th scope="row">{t(`partnerPortal.figures.${l.cle}`)}</th>
                        <td>{l.a === null ? t('partnerPortal.compare.none') : formatAmount(i18n.language, l.a, compare.data.devise)}</td>
                        <td>{l.b === null ? t('partnerPortal.compare.none') : formatAmount(i18n.language, l.b, compare.data.devise)}</td>
                        <td>{l.ecart === null ? t('partnerPortal.compare.none') : formatAmount(i18n.language, l.ecart, compare.data.devise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {/* ECR-0135 (24/12): the version of this reading — date and fingerprint of the figures. */}
              {compare.data?.empreinte && (
                <p className="inv-muted">{t('partnerPortal.compare.version', { date: new Date(compare.data.luLe).toLocaleString(i18n.language), print: compare.data.empreinte.slice(0, 12) })}</p>
              )}
            </li>
          )}
          {shared.loans && (
            <li>
              <span>
                {t('partnerPortal.items.loans')} : {t('partnerPortal.loansCount', { n: shared.loans.length })}
              </span>
              {shared.couverture && <CoverageTable coverage={shared.couverture} currency={d.currency ?? currency} />}
            </li>
          )}
          {shared.cashPlan && (
            <li>
              <span>{t('partnerPortal.items.cashPlan')}</span>
              <span className="inv-muted">{t('partnerPortal.cashWeeks', { n: (shared.cashPlan.semaines ?? []).length })}</span>
            </li>
          )}
          {shared.documents && (
            <li>
              <span>{t('partnerPortal.items.documents')}</span>
              <span className="inv-muted">{t('partnerPortal.documentsCount', { n: shared.documents.length })}</span>
            </li>
          )}
          {shared.projects && (
            <li>
              <span>{t('partnerPortal.items.projects')}</span>
              <span className="inv-muted">{shared.projects.map((p) => p.name).join(' · ') || '-'}</span>
            </li>
          )}
        </ul>
      )}

      {shared.scenarios && (
        <>
          <h3 className="pilot-subtitle">{t('partnerPortal.scenarios.title')}</h3>
          {shared.scenarios.length === 0 ? (
            <p className="inv-muted inv-note">{t('partnerPortal.scenarios.none')}</p>
          ) : (
            <div className="pilot-table-wrap">
              <table className="pilot-table">
                <thead>
                  <tr>
                    {['project', 'need', 'secured', 'missing', 'own', 'debt', 'grant', 'duration', 'monthly', 'flows', 'updated'].map((c) => (
                      <th key={c}>{t(`partnerPortal.scenarios.cols.${c}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shared.scenarios.map((sc) => {
                    const money = (v) => (v === null || v === undefined ? '—' : formatAmount(i18n.language, v, sc.devise));
                    return (
                      <tr key={sc.projet}>
                        <th scope="row">
                          {sc.projet}
                          {sc.obsolete && (
                            <span className="form-error" role="alert">
                              {' '}
                              {t('partnerPortal.scenarios.stale', { date: formatDate(i18n.language, sc.misAJour) })}
                            </span>
                          )}
                        </th>
                        <td>{money(sc.besoin)}</td>
                        <td>{money(sc.securise)}</td>
                        <td>{money(sc.manque)}</td>
                        <td>{money(sc.apport)}</td>
                        <td>{money(sc.dette)}</td>
                        <td>{money(sc.aides)}</td>
                        <td>{sc.dureeMois ? t('partnerPortal.scenarios.months', { n: sc.dureeMois }) : '—'}</td>
                        <td>{money(sc.mensualite)}</td>
                        <td>{sc.flux}</td>
                        <td>{formatDate(i18n.language, sc.misAJour)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="inv-muted inv-note">{t('partnerPortal.scenarios.indicative')}</p>
          {shared.scenarios.length > 0 && (
            <Button type="button" variant="ghost" onClick={() => download(`/fin/partenaire/espaces/${spaceId}/dossiers/${id}/scenarios/export`, 'fincludia-scenarios.csv', t)}>
              <Download size={16} aria-hidden="true" />
              {t('partnerPortal.scenarios.export')}
            </Button>
          )}
        </>
      )}

      <h3 className="pilot-subtitle">{t('partnerPortal.annotations.title')}</h3>
      <p className="inv-muted inv-note">{t('partnerPortal.annotations.private')}</p>
      {d.annotations.length > 0 && (
        <ul className="trade-pieces">
          {d.annotations.map((a) => (
            <li key={a.id}>
              <span>
                <strong>{t(`partnerPortal.items.${a.cible}`, { defaultValue: a.cible })}</strong> · {formatDate(i18n.language, a.le)}
                <br />
                {a.texte}
              </span>
            </li>
          ))}
        </ul>
      )}
      {d.status !== 'closed' && (
        <form
          className="business-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act(() => api.post(`${base}/annotations`, { target: note.target, body: note.body.trim() }), 'partnerPortal.annotations.saved')) setNote((p) => ({ ...p, body: '' }));
          }}
        >
          <label>
            {fieldLabel(t('partnerPortal.annotations.target'))}
            <select value={note.target} onChange={(e) => setNote((p) => ({ ...p, target: e.target.value }))}>
              {ANNOTATION_TARGETS.map((k) => (
                <option key={k} value={k}>
                  {t(`partnerPortal.items.${k}`, { defaultValue: k })}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(t('partnerPortal.annotations.body'))}
            <textarea className="inv-preview" rows={2} value={note.body} onChange={(e) => setNote((p) => ({ ...p, body: e.target.value }))} maxLength={500} required />
          </label>
          <Button type="submit" variant="secondary">
            {t('partnerPortal.annotations.add')}
          </Button>
        </form>
      )}

      <div className="inv-actions">
        <label className="pilot-inline">
          {fieldLabel(t('partnerPortal.status'))}
          <select value={d.status} onChange={(e) => act(() => api.put(base, { status: e.target.value }), 'partnerPortal.saved')} disabled={d.status === 'closed'}>
            {[d.status, ...STATUSES.filter((s) => s !== d.status)].map((s) => (
              <option key={s} value={s}>
                {t(`partnerPortal.statuses.${s}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <h3 className="pilot-subtitle">{t('partnerPortal.messagesTitle')}</h3>
      {d.messages.length === 0 ? (
        <p className="inv-muted inv-note">{t('partnerPortal.noMessage')}</p>
      ) : (
        <ul className="trade-pieces">
          {d.messages.map((m) => (
            <li key={m.id} className={m.side === 'partner' ? 'dia-status-submitted' : 'dia-status-validated'}>
              <span>
                <strong>{t(`partnerPortal.kindsOfMessage.${m.kind}`)}</strong> · {formatDate(i18n.language, m.createdAt)}
                {m.dueAt ? ` · ${t('partnerPortal.dueOn', { date: formatDate(i18n.language, m.dueAt) })}` : ''}
                <br />
                {m.body}
              </span>
              {m.vaultDocId && (
                <Button type="button" variant="ghost" onClick={() => download(`/fin/partenaire/espaces/${spaceId}/dossiers/${id}/messages/${m.id}/fichier`, 'piece-jointe', t)}>
                  <Download size={16} aria-hidden="true" />
                  {t('partnerPortal.joinedDocument')}
                </Button>
              )}
              {m.side === 'partner' && m.kind === 'piece' && !m.closedAt && (
                <Button type="button" variant="ghost" onClick={() => act(() => api.post(`${base}/messages/${m.id}/clore`, {}), 'partnerPortal.saved')}>
                  <Check size={16} aria-hidden="true" />
                  {t('partnerPortal.closeRequest')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {d.status !== 'closed' && (
        <form
          className="business-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act(() => api.post(`${base}/messages`, { kind: form.kind, body: form.body.trim(), ...(form.dueAt ? { dueAt: form.dueAt } : {}) }), 'partnerPortal.sent')) setForm((p) => ({ ...p, body: '' }));
          }}
        >
          <div className="business-form-row">
            <label>
              {fieldLabel(t('partnerPortal.messageKind'))}
              <select value={form.kind} onChange={(e) => setForm((p) => ({ ...p, kind: e.target.value }))}>
                <option value="piece">{t('partnerPortal.kindsOfMessage.piece')}</option>
                <option value="comment">{t('partnerPortal.kindsOfMessage.comment')}</option>
              </select>
            </label>
            {form.kind === 'piece' && (
              <label>
                {fieldLabel(t('partnerPortal.dueAt'))}
                <DateInput value={form.dueAt} onChange={(e) => setForm((p) => ({ ...p, dueAt: e.target.value }))} />
              </label>
            )}
          </div>
          <label>
            {fieldLabel(t('partnerPortal.messageBody'))}
            <textarea className="inv-preview" rows={3} value={form.body} onChange={(e) => setForm((p) => ({ ...p, body: e.target.value }))} maxLength={3000} required />
          </label>
          <Button type="submit" variant="secondary">
            {t('partnerPortal.send')}
          </Button>
        </form>
      )}
    </div>
  );
}

// ---- institution (ECR-0289 to 0294) -----------------------------------------------------------

// Point 3 of the client: the month's cash the plan foresees ÷ the month's instalment, over 12 months. « Indicatif »: never a decision.
function CoverageTable({ coverage, currency }) {
  const { t, i18n } = useTranslation();
  const times = (v) => `× ${v.toLocaleString(i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return (
    <div className="trade-details">
      <p className="inv-muted inv-note">
        <span className="inv-badge">{t('partnerPortal.coverage.indicative')}</span> {t('partnerPortal.coverage.rule')}
      </p>
      <p className="inv-muted inv-note">{coverage.computedCount === 0 ? t('partnerPortal.coverage.none') : t('partnerPortal.coverage.summary', { below: coverage.below1, total: coverage.computedCount })}</p>
      <table className="business-table">
        <caption className="sr-only">{t('partnerPortal.coverage.title')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('partnerPortal.coverage.month')}</th>
            <th scope="col">{t('partnerPortal.coverage.cash')}</th>
            <th scope="col">{t('partnerPortal.coverage.instalment')}</th>
            <th scope="col">{t('partnerPortal.coverage.ratio')}</th>
          </tr>
        </thead>
        <tbody>
          {coverage.months.map((m) => (
            <tr key={m.month}>
              <th scope="row">{m.month}</th>
              <td>{m.cash === null ? '—' : formatAmount(i18n.language, m.cash, currency)}</td>
              <td>{formatAmount(i18n.language, m.instalment, currency)}</td>
              <td>{m.coverage === null ? t(`partnerPortal.coverage.reasons.${m.reason}`) : times(m.coverage)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Institution({ spaceId, run }) {
  const { t, i18n } = useTranslation();
  const view = useApi(`/fin/partenaire/espaces/${spaceId}/institution`);
  const [form, setForm] = useState({ name: '', audience: '', startsAt: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), milestones: '' });
  const base = `/fin/partenaire/espaces/${spaceId}`;
  const [query, setQuery] = useState('');
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) view.reload();
    return done;
  };
  const data = view.data;
  if (view.status === 'loading' && !data) return <LoadingState />;
  if (!data) return null;
  // A programme shows when its own name or audience matches (all its cohorts), or
  // when one of its cohorts matches (those cohorts only).
  const programmes = data.programmes
    .map((p) => (matches(query, p.name, p.audience) ? p : { ...p, cohorts: p.cohorts.filter((c) => matches(query, c.name)) }))
    .filter((p) => matches(query, p.name, p.audience) || p.cohorts.length > 0);
  return (
    <>
    <section aria-labelledby="partner-institution">
      <h2 id="partner-institution">
        <Building size={18} aria-hidden="true" /> {t('partnerPortal.institutionTitle')}
      </h2>
      <Notice variant="info">{t('partnerPortal.aggregatesOnly', { n: data.espace.seuil })}</Notice>
      <div className="fin-figure-grid">
        <FigureCard label={t('partnerPortal.licenceUse')} answer={data.licences.utilisation} />
      </div>
      <p className="inv-muted inv-note">{t('partnerPortal.licences', { used: data.licences.activees, total: data.licences.disponibles || t('partnerPortal.unlimited') })}</p>
      <Button type="button" variant="ghost" onClick={() => download(`${base}/institution/export`, 'fincludia-institution.csv', t)}>
        <Download size={16} aria-hidden="true" />
        {t('partnerPortal.export')}
      </Button>

      <form
        className="business-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const milestones = form.milestones
            .split('\n')
            .map((m) => m.trim())
            .filter(Boolean);
          if (await act(() => api.post(`${base}/programmes`, { name: form.name.trim(), startsAt: form.startsAt, ...(form.audience.trim() ? { audience: form.audience.trim() } : {}), milestones }), 'partnerPortal.programCreated')) {
            setForm((p) => ({ ...p, name: '', audience: '', milestones: '' }));
          }
        }}
      >
        <h3 className="pilot-subtitle">{t('partnerPortal.newProgram')}</h3>
        <div className="business-form-row">
          <label>
            {fieldLabel(t('partnerPortal.programName'))}
            <input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} maxLength={160} required />
          </label>
          <label>
            {fieldLabel(t('partnerPortal.audience'))}
            <input value={form.audience} onChange={(e) => setForm((p) => ({ ...p, audience: e.target.value }))} maxLength={160} />
          </label>
          <label>
            {fieldLabel(t('partnerPortal.startsAt'))}
            <DateInput value={form.startsAt} onChange={(e) => setForm((p) => ({ ...p, startsAt: e.target.value }))} required />
          </label>
        </div>
        <label>
          {fieldLabel(t('partnerPortal.milestones'))}
          <textarea className="inv-preview" rows={3} value={form.milestones} onChange={(e) => setForm((p) => ({ ...p, milestones: e.target.value }))} />
        </label>
        <Button type="submit" variant="secondary">
          <Plus size={16} aria-hidden="true" />
          {t('partnerPortal.createProgram')}
        </Button>
      </form>

      <InstitutionSearch value={query} onChange={setQuery} />
      {programmes.length === 0 ? (
        <p className="business-empty">{data.programmes.length > 0 ? t('institution.search.none') : t('partnerPortal.noProgram')}</p>
      ) : (
        <ul className="business-documents">
          {programmes.map((p) => (
            <li key={p.id} className="business-document">
              <div className="business-document-head">
                <strong>{p.name}</strong>
                {p.audience && <span className="inv-muted">{p.audience}</span>}
                <span className="inv-muted">{formatDate(i18n.language, p.startsAt)}</span>
              </div>
              <div className="fin-figure-grid trade-figures">
                <FigureCard label={t('partnerPortal.progress')} answer={p.avancement} />
              </div>
              {(p.milestones ?? []).length > 0 && (
                <ul className="trade-pieces">
                  {p.milestones.map((m, index) => (
                    <li key={`${m.label}-${index}`} className={m.done ? 'dia-status-validated' : 'dia-status-planned'}>
                      <label className="pilot-check">
                        <input type="checkbox" checked={m.done} onChange={(e) => act(() => api.put(`${base}/programmes/${p.id}`, { milestone: { index, done: e.target.checked } }), 'partnerPortal.saved')} />
                        {m.label}
                      </label>
                    </li>
                  ))}
                </ul>
              )}
              {p.cohorts.map((c) => (
                <Cohort key={c.id} cohort={c} formations={data.formations} base={base} act={act} />
              ))}
              <form
                className="business-form business-payment"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const name = new FormData(e.currentTarget).get('name');
                  if (await act(() => api.post(`${base}/programmes/${p.id}/cohortes`, { name: String(name).trim() }), 'partnerPortal.cohortCreated')) e.currentTarget?.reset?.();
                }}
              >
                <label>
                  {fieldLabel(t('partnerPortal.cohortName'))}
                  <input name="name" maxLength={160} required />
                </label>
                <Button type="submit" variant="secondary">
                  <Plus size={16} aria-hidden="true" />
                  {t('partnerPortal.addCohort')}
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
    {/* SRV-0100 (2026-12-24): the figures of every cohort and across cohorts, a small cohort masked and left out. */}
    <CohortsSynthesis base={`/fin/partenaire/espaces/${spaceId}`} key={`syn-${data.programmes.length}`} />
    {/* Lot I bis (ECR-0294): the institution's own courses and sessions. */}
    <OwnFormations spaceId={spaceId} run={run} onChange={view.reload} query={query} />
    <Sessions key={data.programmes.length} spaceId={spaceId} cohorts={data.programmes.flatMap((p) => p.cohorts)} run={run} query={query} trainers={data.formateurs ?? []} />
    </>
  );
}

const pctOf = (lang, value) => (value === null || value === undefined ? '—' : formatRatio(lang, value));

export function CohortFigures({ c }) {
  const { t, i18n } = useTranslation();
  if (c.masque) return <span className="inv-muted">{t('partnerPortal.cohortsSynthesis.masked', { n: c.seuil })}</span>;
  return (
    <span>
      {t('partnerPortal.cohortsSynthesis.figures', { participants: c.participants, sessions: c.seances, presence: pctOf(i18n.language, c.tauxPresence), completion: pctOf(i18n.language, c.tauxAchevement), score: pctOf(i18n.language, c.scoreMoyen) })}
    </span>
  );
}

function CohortsSynthesis({ base }) {
  const { t } = useTranslation();
  const view = useApi(`${base}/cohortes/synthese`);
  if (!view.data || view.data.cohortes.length === 0) return null;
  const d = view.data;
  return (
    <section className="trade-details" id="cohorts-synthesis">
      <h3 className="pilot-subtitle">{t('partnerPortal.cohortsSynthesis.title')}</h3>
      <ul className="trade-pieces">
        {d.cohortes.map((c) => (
          <li key={c.id}>
            <strong>{c.nom}</strong> · {c.programme} · <CohortFigures c={c} />
          </li>
        ))}
      </ul>
      <p>
        <strong>{t('partnerPortal.cohortsSynthesis.all')}</strong> : {d.ensemble ? <CohortFigures c={d.ensemble} /> : t('partnerPortal.cohortsSynthesis.none')}
      </p>
      {d.cohortesMasquees > 0 && <p className="inv-muted">{t('partnerPortal.cohortsSynthesis.leftOut', { count: d.cohortesMasquees })}</p>}
    </section>
  );
}

// SRV-0142 (2026-12-24): the employers this cohort is opened to, which read its aggregates only.
function CohortEmployers({ cohort, base, act }) {
  const { t, i18n } = useTranslation();
  const list = useApi(`${base}/cohortes/${cohort.id}/employeurs`);
  const [email, setEmail] = useState('');
  const open = (list.data?.acces ?? []).filter((a) => !a.retireLe);
  return (
    <div className="cohort-employers">
      <h4 className="pilot-subtitle">{t('partnerPortal.cohortEmployers.title')}</h4>
      <p className="inv-muted">{t('partnerPortal.cohortEmployers.hint')}</p>
      {open.length > 0 && (
        <ul className="trade-pieces">
          {open.map((a) => (
            <li key={a.id}>
              <span>{a.organisation.nom} · {formatDate(i18n.language, a.ouvertLe)}</span>
              <Button type="button" variant="ghost" aria-label={t('partnerPortal.cohortEmployers.revoke', { name: a.organisation.nom })} onClick={() => act(() => api.delete(`${base}/cohortes/${cohort.id}/employeurs/${a.id}`), 'partnerPortal.saved').then(() => list.reload())}>
                <X size={16} aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="inv-actions"
        onSubmit={async (e) => {
          e.preventDefault();
          if (email.trim() && (await act(() => api.post(`${base}/cohortes/${cohort.id}/employeurs`, { email: email.trim() }), 'partnerPortal.saved'))) {
            setEmail('');
            list.reload();
          }
        }}
      >
        <label className="pilot-inline">
          {fieldLabel(t('partnerPortal.cohortEmployers.email'))}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} />
        </label>
        <Button type="submit" variant="secondary">{t('partnerPortal.cohortEmployers.open')}</Button>
      </form>
    </div>
  );
}

function Cohort({ cohort, formations, base, act }) {
  const { t } = useTranslation();
  const [emails, setEmails] = useState('');
  const [formationId, setFormationId] = useState('');
  const s = cohort.stats;
  return (
    <div className="trade-details">
      <h3 className="pilot-subtitle">{cohort.name}</h3>
      <div className="fin-figure-grid trade-figures">
        <FigureCard label={t('partnerPortal.activation')} answer={s.activation} />
        <FigureCard label={t('partnerPortal.completion')} answer={s.completion} />
        <FigureCard label={t('partnerPortal.impact')} answer={s.impact} />
      </div>
      <p className="inv-muted inv-note">
        {s.masque ? t('partnerPortal.masked', { n: s.seuil }) : t('partnerPortal.cohortCounts', { invited: s.invites, active: s.actifs, started: s.demarres ?? 0, done: s.termines ?? 0, certificates: s.attestations ?? 0 })}
      </p>
      <ul className="trade-pieces">
        {cohort.formations.map((f) => (
          <li key={f.id}>
            <span>{f.title}</span>
            <Button type="button" variant="ghost" aria-label={t('partnerPortal.unassign', { title: f.title })} onClick={() => act(() => api.delete(`${base}/cohortes/${cohort.id}/formations/${f.id}`), 'partnerPortal.saved')}>
              <X size={16} aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      <div className="inv-actions">
        <label className="pilot-inline">
          {fieldLabel(t('partnerPortal.assign'))}
          <select value={formationId} onChange={(e) => setFormationId(e.target.value)}>
            <option value="">{t('partnerPortal.chooseCourse')}</option>
            {formations.map((f) => (
              <option key={f.id} value={f.id}>
                {f.title}
              </option>
            ))}
          </select>
        </label>
        <Button type="button" variant="secondary" disabled={!formationId} onClick={() => act(() => api.post(`${base}/cohortes/${cohort.id}/formations`, { formationId }), 'partnerPortal.assigned').then(() => setFormationId(''))}>
          {t('partnerPortal.assignButton')}
        </Button>
      </div>
      <form
        className="business-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const list = emails
            .split(/[\s,;]+/)
            .map((x) => x.trim())
            .filter(Boolean);
          if (list.length && (await act(() => api.post(`${base}/cohortes/${cohort.id}/invitations`, { emails: list }), 'partnerPortal.invited'))) setEmails('');
        }}
      >
        <label>
          {fieldLabel(t('partnerPortal.inviteEmails'))}
          <textarea className="inv-preview" rows={2} value={emails} onChange={(e) => setEmails(e.target.value)} />
        </label>
        <Button type="submit" variant="secondary">
          {t('partnerPortal.invite')}
        </Button>
      </form>
      <CohortEmployers cohort={cohort} base={base} act={act} />
      {cohort.membres.length > 0 && (
        <ul className="trade-pieces">
          {cohort.membres.map((m) => (
            <li key={m.id}>
              <span>
                {m.email} · {t(`partnerPortal.memberStatuses.${m.status}`)}
              </span>
              <Button type="button" variant="ghost" aria-label={t('partnerPortal.removeLearner', { email: m.email })} onClick={() => act(() => api.delete(`${base}/cohortes/${cohort.id}/membres/${m.id}`), 'partnerPortal.saved')}>
                <Trash2 size={16} aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---- crowdfunding platform (ECR-0307) -------------------------------------------------------------

function Platform({ spaceId }) {
  const { t, i18n } = useTranslation();
  const reports = useApi(`/fin/partenaire/espaces/${spaceId}/rapports`);
  const list = reports.data?.rapports ?? [];
  if (reports.status === 'loading' && !reports.data) return <LoadingState />;
  return (
    <section aria-labelledby="partner-reports">
      <h2 id="partner-reports">{t('partnerPortal.reportsTitle')}</h2>
      <p className="business-blocked-intro">{t('partnerPortal.reportsIntro')}</p>
      {list.length === 0 ? (
        <p className="business-empty">{t('partnerPortal.noReport')}</p>
      ) : (
        <ul className="business-documents">
          {list.map((r) => (
            <li key={r.id} className="business-document">
              <div className="business-document-head">
                <strong>{r.campaign.name}</strong>
                <span>{r.campaign.business.tradeName || r.campaign.business.name}</span>
                <span className="inv-muted">{t('partnerPortal.period', { from: formatDate(i18n.language, r.periodFrom), to: formatDate(i18n.language, r.periodTo) })}</span>
              </div>
              <Button type="button" variant="ghost" onClick={() => download(`/fin/partenaire/espaces/${spaceId}/rapports/${r.id}/export`, 'fincludia-rapport-campagne.csv', t)}>
                <Download size={16} aria-hidden="true" />
                {t('partnerPortal.export')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
