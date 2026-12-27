import { useEffect, useState } from 'react';
import FirmProjects from './FirmProjects.jsx';
import { useTranslation } from 'react-i18next';
import { BookOpenCheck, UserMinus, UserPlus } from 'lucide-react';
import { api, clearFirmContext, errorKey, setFirmContext } from '../../lib/api.js';
import { LedgerSection } from '../entreprise/Ledger.jsx';
import { ImportsSection } from '../entreprise/Documents.jsx';
import { TaxSection } from '../entreprise/Tax.jsx';
import { SmallEntityStatements } from '../entreprise/SmallEntityStatements.jsx';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate, formatRatio } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { measureValue } from '../entreprise/SalesMeasures.jsx';
import { FIRM_TABS } from './firmTabs.js';
import { FirmApi, FirmClosing, FirmHome, FirmMissions, MyQuality } from './FirmExtras.jsx';
import { Thread } from '../entreprise/FirmDossier.jsx';

// R23 (2026-11-30): the accounting firm's space — « Partenaire comptable » of
// the professionals' referential (ECR-0129 to 0133). Everything goes through
// the mandates the client companies gave; the server checks each one on every
// request, and a collaborator sees only the clients assigned to them.

const TABS = FIRM_TABS;
const DOSSIER = ['to_start', 'in_progress', 'review', 'done'];
const PIECE_KINDS = ['invoice', 'receipt', 'bank', 'payroll', 'tax', 'other'];
// complement 3, 05: the expert signs visa 2; the statutory auditor reads only.
const ROLES = ['manager', 'controller', 'member', 'expert', 'auditor'];
const thisMonth = () => new Date().toISOString().slice(0, 7);
const nameOf = (business) => business?.tradeName || business?.name || '';

/** `view`: the tab chosen by the address (the cabinet space's sidebar); without it, the tabs are shown here. */
export default function AccountingFirm({ spaceId, run, view = null }) {
  const { t } = useTranslation();
  const [ownTab, setTab] = useState('portfolio');
  const tab = view ?? ownTab;
  const [client, setClient] = useState('');
  const base = `/fin/partenaire/espaces/${spaceId}/cabinet`;
  const data = useApi(base);
  const p = data.data;
  if (data.status === 'loading' && !p) return <LoadingState />;
  if (!p) return null;
  const clients = p.clients;
  const lead = p.moi.role === 'manager' || p.moi.role === 'controller' || p.moi.role === 'expert';
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) data.reload();
    return done;
  };
  const shared = { base, p, clients, client, setClient, act, lead };

  return (
    <section aria-labelledby="firm-title">
      <h2 id="firm-title">
        <BookOpenCheck size={20} aria-hidden="true" /> {t('firm.title', { name: p.cabinet.nom })}
      </h2>
      <p className="business-blocked-intro">{t('firm.intro')}</p>
      <p className="inv-muted inv-note">{t('firm.myRole', { role: t(`firm.roles.${p.moi.role}`) })}</p>
      {!view && (
        <div className="business-tabs" role="tablist" aria-label={t('firm.tabsLabel')}>
          {TABS.map(({ key, icon: Icon }) => (
            <button key={key} id={`firm-tab-${key}`} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'business-tab is-on' : 'business-tab'} onClick={() => setTab(key)}>
              <Icon size={16} aria-hidden="true" /> {t(`firm.tabs.${key}`)}
            </button>
          ))}
        </div>
      )}
      {view && <h3 className="firm-view-title">{t(`firm.tabs.${tab}`)}</h3>}
      {tab === 'portfolio' && <FirmSearch base={base} onOpen={(row) => { setClient(row.mandateId); if (!view) setTab(OPENS[row.type] ?? 'portfolio'); }} />}
      {tab === 'portfolio' && <Portfolio {...shared} />}
      {tab === 'portfolio' && <FirmProjects spaceId={spaceId} members={p.membres} isManager={p.moi.role === 'manager'} />}
      {tab === 'pieces' && <Pieces {...shared} />}
      {tab === 'exchange' && <Exchange {...shared} />}
      {tab === 'anomalies' && <Anomalies {...shared} />}
      {tab === 'review' && <Review {...shared} />}
      {tab === 'books' && <Books {...shared} spaceId={spaceId} run={run} />}
      {tab === 'financing' && <Financing {...shared} />}
      {tab === 'journal' && <Journal {...shared} />}
      {tab === 'team' && <Team {...shared} run={run} />}
      {tab === 'missions' && <FirmMissions {...shared} run={run} />}
      {tab === 'closing' && <FirmClosing {...shared} run={run} />}
    </section>
  );
}

// R61-7 (REC-164 to 166): the search of the firm — a client, a piece, an anomaly or a review opens its part, on that client.
// REC-165 / REC-166 (24/12): an import, an account mapping and a closing file open on the client's books.
const OPENS = { client: 'portfolio', piece: 'pieces', anomalie: 'anomalies', revue: 'review', import: 'books', correspondance: 'books', cloture: 'books' };

function FirmSearch({ base, onOpen }) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [asked, setAsked] = useState('');
  const found = useApi(asked.length >= 2 ? `${base}/recherche?q=${encodeURIComponent(asked)}` : null);
  return (
    <form
      className="firm-search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        setAsked(q.trim());
      }}
    >
      <label>
        {t('firm.search.label')}
        <input type="search" value={q} minLength={2} maxLength={80} onChange={(e) => setQ(e.target.value)} placeholder={t('firm.search.placeholder')} />
      </label>
      <Button type="submit" variant="ghost">
        {t('firm.search.go')}
      </Button>
      {found.data && (
        found.data.total === 0 ? (
          <p className="inv-muted">{t('firm.search.none')}</p>
        ) : (
          <ul className="trade-pieces" data-firm-results={found.data.total}>
            {found.data.resultats.map((row) => (
              <li key={`${row.type}-${row.id}`}>
                <span>
                  {t(`firm.search.types.${row.type}`)} · {row.titre}
                  {row.client && row.type !== 'client' ? ` · ${row.client}` : ''}
                  {row.periode ? ` · ${row.periode}` : ''}
                </span>
                <Button type="button" variant="ghost" onClick={() => onOpen(row)}>
                  {t('firm.search.open')}
                </Button>
              </li>
            ))}
          </ul>
        )
      )}
    </form>
  );
}

function ClientPicker({ clients, client, setClient, scope, allowAll = false }) {
  const { t } = useTranslation();
  const usable = scope ? clients.filter((c) => c.portee[scope]) : clients;
  return (
    <label className="firm-client-picker">
      {fieldLabel(t('firm.client'))}
      <select value={client} onChange={(e) => setClient(e.target.value)}>
        <option value="">{allowAll ? t('firm.allClients') : t('firm.chooseClient')}</option>
        {usable.map((c) => (
          <option key={c.mandateId} value={c.mandateId}>
            {nameOf(c.entreprise)}
          </option>
        ))}
      </select>
    </label>
  );
}

// ---- R24: the client's books, from the firm's space ----
// The organisation's own accounting and tax screens, for the chosen client:
// while this part is open every request of those screens is made through the
// firm (`X-Cabinet`), and the server checks the « finance » mandate each time.
function Books({ clients, client, setClient, spaceId, run }) {
  const { t } = useTranslation();
  const usable = clients.filter((c) => c.portee.finance);
  const chosen = usable.find((c) => c.mandateId === client) ?? null;
  return (
    <>
      <ClientPicker clients={clients} client={chosen ? client : ''} setClient={setClient} scope="finance" />
      {chosen ? <ClientBooks key={chosen.mandateId} spaceId={spaceId} businessId={chosen.entreprise.id} run={run} /> : <p className="business-empty">{t('firm.chooseFinanceClient')}</p>}
    </>
  );
}

function ClientBooks({ spaceId, businessId, run }) {
  const { t } = useTranslation();
  // Set before the screens below ask anything, cleared when the part closes.
  const [context] = useState(() => ({ spaceId, businessId }));
  setFirmContext(context);
  // Declared before the request below: set again on every mount (React's
  // development mode mounts twice), cleared when the part closes.
  useEffect(() => {
    setFirmContext(context);
    return () => clearFirmContext(context);
  }, [context]);
  const business = useApi('/fin/entreprise');
  const entreprise = business.data?.entreprise;
  if (!entreprise) {
    if (business.status !== 'error') return <LoadingState />;
    const reason = business.error?.details?.reason;
    return <p className="form-error">{reason ? t(`firm.errors.${reason}`, { defaultValue: t(errorKey(business.error)) }) : t(errorKey(business.error))}</p>;
  }
  const can = (action) => (business.data?.permissions ?? []).includes(action);
  return (
    <>
      <LedgerSection business={entreprise} can={can} run={run} />
      {can('imports.read') && <ImportsSection business={entreprise} can={can} run={run} />}
      {can('smallbooks.read') && <SmallEntityStatements business={entreprise} can={can} run={run} />}
      <TaxSection can={can} run={run} currency={entreprise.currency} />
    </>
  );
}

// ---- ECR-0129 ----
// TST-00130 (24/12): a verified snapshot of the portfolio, with its fingerprint. Default rules, to be confirmed.
function PortfolioSnapshots({ base, readOnly, act }) {
  const { t, i18n } = useTranslation();
  const list = useApi(`${base}/instantanes`);
  const rows = list.data?.instantanes ?? [];
  return (
    <details className="trade-details" data-firm-snapshots>
      <summary>{t('firm.snapshots.title', { count: rows.length })}</summary>
      <p className="fin-hint">{t('firm.snapshots.hint')}</p>
      {!readOnly && (
        <Button
          type="button"
          variant="ghost"
          onClick={async () => {
            if (await act(() => api.post(`${base}/instantanes`, {}, { idempotencyKey: crypto.randomUUID() }), 'firm.snapshots.saved')) list.reload();
          }}
        >
          {t('firm.snapshots.take')}
        </Button>
      )}
      {rows.length > 0 && (
        <ul className="inv-line-list">
          {rows.map((sn) => (
            <li key={sn.id}>
              <span>{t('firm.snapshots.line', { date: formatDate(i18n.language, sn.takenAt), clients: sn.figures.totaux.clients, late: sn.figures.totaux.piecesEnRetard, anomalies: sn.figures.totaux.anomaliesOuvertes })}</span>
              <span className={sn.verified ? 'inv-muted' : 'form-error'}>
                {sn.verified ? t('firm.snapshots.verified') : t('firm.snapshots.altered')} <code>{sn.fingerprint.slice(0, 12)}</code>
              </span>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

function Portfolio({ base, p, clients: all, act, lead }) {
  const { t, i18n } = useTranslation();
  const isManager = p.moi.role === 'manager';
  // C8: the filters of the portfolio (regime, priority); the collaborator and the state are asked of the server.
  const [filter, setFilter] = useState({ regime: '', priorite: '', membre: '', exercice: '' });
  const years = [...new Set(all.map((c) => c.exercice?.annee).filter(Boolean))].sort((a, b) => b - a);
  const clients = all.filter(
    (c) =>
      (!filter.regime || c.regime === filter.regime) &&
      (!filter.priorite || c.priorite === filter.priorite) &&
      (!filter.membre || Object.values(c.equipe ?? {}).includes(filter.membre)) &&
      (!filter.exercice || String(c.exercice?.annee) === filter.exercice),
  );
  if (clients.length === 0)
    return (
      <>
        <p className="business-empty">{t(p.moi.role === 'member' ? 'firm.noAssigned' : 'firm.noClient')}</p>
        {lead && <Invitations base={base} act={act} />}
      </>
    );
  return (
    <>
    <FirmHome p={p} />
    {/* R61-2 (CAL-0262): the anomalies closed over those the controls found, on every dossier the member sees. */}
    {measureValue(t, i18n.language, p.mesures?.tauxCorrection) !== null && (
      <p className="fin-hint" data-measure="tauxCorrection">
        {t('ledgerMeasures.firmCorrection', { rate: measureValue(t, i18n.language, p.mesures.tauxCorrection), closed: p.mesures.tauxCorrection.entrees.corrigees, found: p.mesures.tauxCorrection.entrees.constatees })}
      </p>
    )}
    {lead && <Invitations base={base} act={act} />}
    <div className="firm-row">
      <label>
        {fieldLabel(t('firm.filters.regime'))}
        <select value={filter.regime} onChange={(e) => setFilter({ ...filter, regime: e.target.value })}>
          <option value="">{t('firm.filters.all')}</option>
          {['ifu', 'bnc', 'irg', 'reel'].map((r) => (
            <option key={r} value={r}>
              {t(`firm.regimes.${r}`)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {fieldLabel(t('firm.filters.priority'))}
        <select value={filter.priorite} onChange={(e) => setFilter({ ...filter, priorite: e.target.value })}>
          <option value="">{t('firm.filters.all')}</option>
          <option value="haute">{t('firm.filters.high')}</option>
          <option value="normale">{t('firm.filters.normal')}</option>
        </select>
      </label>
      <label>
        {fieldLabel(t('firm.filters.member'))}
        <select value={filter.membre} onChange={(e) => setFilter({ ...filter, membre: e.target.value })}>
          <option value="">{t('firm.filters.all')}</option>
          {p.membres.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nom ?? m.email}
            </option>
          ))}
        </select>
      </label>
      <label>
        {fieldLabel(t('firm.filters.year'))}
        <select value={filter.exercice} onChange={(e) => setFilter({ ...filter, exercice: e.target.value })}>
          <option value="">{t('firm.filters.all')}</option>
          {years.map((y) => (
            <option key={y} value={String(y)}>
              {y}
            </option>
          ))}
        </select>
      </label>
    </div>
    <PortfolioSnapshots base={base} readOnly={p.moi.role === 'auditor'} act={act} />
    <ul className="business-documents">
      {clients.map((c) => (
        <li key={c.mandateId} className="business-document">
          <div className="business-document-head">
            <strong>{nameOf(c.entreprise)}</strong>
            {c.entreprise.publicKey && <span>{t(`business.org.publics.${c.entreprise.publicKey}`)}</span>}
            <span className="inv-muted">{t('firm.since', { date: formatDate(i18n.language, c.debut) })}</span>
            <span className="business-document-state">{t(`firm.dossier.${c.etatDossier}`)}</span>
            {c.anomaliesOuvertes > 0 && <span className="inv-badge">{t('firm.openAnomalies', { count: c.anomaliesOuvertes })}</span>}
            {measureValue(t, i18n.language, c.tauxCorrection) !== null && <span className="inv-muted">{t('ledgerMeasures.dossierCorrection', { rate: measureValue(t, i18n.language, c.tauxCorrection) })}</span>}
            {c.pieces.deposees > 0 && <span className="inv-badge">{t('firm.files.depositedCount', { count: c.pieces.deposees })}</span>}
            {c.dernierMessageClient && <span className="inv-muted">{t('firm.files.lastClientMessage', { date: formatDate(i18n.language, c.dernierMessageClient) })}</span>}
          </div>
          <p className="inv-muted inv-note">
            {t('firm.scope')} : {['documents', 'finance', 'financing', 'payroll', 'filing'].filter((k) => c.portee[k]).map((k) => t(`firm.scopes.${k}`)).join(' · ')} — {c.objet}
          </p>
          <p className="inv-note">
            {t('firm.piecesLine', { asked: c.pieces.demandees, provided: c.pieces.fournies, validated: c.pieces.validees, late: c.pieces.enRetard })}
            {' · '}
            {c.completude === null ? t('firm.completenessNone') : t('firm.completeness', { value: Math.round(c.completude * 100) })}
          </p>
          <div className="firm-row">
            <label>
              {fieldLabel(t('firm.dossierLabel'))}
              <select value={c.etatDossier} onChange={(e) => act(() => api.put(`${base}/clients/${c.mandateId}`, { dossierStatus: e.target.value }), 'firm.saved')}>
                {DOSSIER.map((s) => (
                  <option key={s} value={s}>
                    {t(`firm.dossier.${s}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('firm.collaborator'))}
              <select value={c.collaborateur ?? ''} disabled={!isManager} onChange={(e) => act(() => api.put(`${base}/clients/${c.mandateId}`, { assignedMemberId: e.target.value || null }), 'firm.saved')}>
                <option value="">{t('firm.unassigned')}</option>
                {p.membres.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nom || m.email}
                  </option>
                ))}
              </select>
            </label>
            {[['leadMemberId', 'chef', 'firm.team.lead'], ['reviewerMemberId', 'reviseur', 'firm.team.reviewer'], ['expertMemberId', 'expert', 'firm.team.expert'], ['backupMemberId', 'suppleant', 'firm.team.backup']].map(([field, key, label]) => (
              <label key={field}>
                {fieldLabel(t(label))}
                <select value={c.equipe?.[key] ?? ''} disabled={!isManager} onChange={(e) => act(() => api.put(`${base}/clients/${c.mandateId}`, { [field]: e.target.value || null }), 'firm.saved')}>
                  <option value="">{t('firm.unassigned')}</option>
                  {p.membres.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nom || m.email}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <p className="inv-note">{t('firm.team.rule')}</p>
          <EntryDiagnostic base={base} client={c} canConfirm={lead} act={act} />
          {isManager && <EndEngagement base={base} mandateId={c.mandateId} name={c.entreprise.name} act={act} />}
        </li>
      ))}
    </ul>
    </>
  );
}

// ---- ECR-0130 ----
function Pieces({ base, clients, client, setClient, act }) {
  const { t, i18n } = useTranslation();
  const list = useApi(`${base}/pieces${client ? `?mandateId=${client}` : ''}`);
  const [form, setForm] = useState({ period: thisMonth(), kind: 'invoice', label: '', dueAt: '' });
  const [notes, setNotes] = useState({});
  const reload = (done) => done && list.reload();
  const ask = async (event) => {
    event.preventDefault();
    if (!client || !form.label.trim()) return;
    const done = await act(() => api.post(`${base}/pieces`, { mandateId: client, period: form.period, kind: form.kind, label: form.label.trim(), dueAt: form.dueAt || null }), 'firm.pieceAsked');
    if (done) {
      setForm((f) => ({ ...f, label: '' }));
      list.reload();
    }
  };
  const decide = async (id, decision) => reload(await act(() => api.put(`${base}/pieces/${id}`, { decision, ...(notes[id] ? { note: notes[id] } : {}) }), decision === 'validated' ? 'firm.pieceValidated' : 'firm.pieceFlagged'));
  const pieces = list.data?.pieces ?? [];
  return (
    <>
      <ClientPicker clients={clients} client={client} setClient={setClient} scope="documents" allowAll />
      {client && (
        <form className="business-form" onSubmit={ask}>
          <h3 className="pilot-subtitle">{t('firm.askPiece')}</h3>
          <div className="firm-row">
            <label>
              {fieldLabel(t('firm.period'))}
              <input type="month" value={form.period} onChange={(e) => setForm((f) => ({ ...f, period: e.target.value }))} required />
            </label>
            <label>
              {fieldLabel(t('firm.pieceKind'))}
              <select value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}>
                {PIECE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`firm.pieceKinds.${k}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fieldLabel(t('firm.dueAt'))}
              <DateInput value={form.dueAt} onChange={(e) => setForm((f) => ({ ...f, dueAt: e.target.value }))} />
            </label>
          </div>
          <label>
            {fieldLabel(t('firm.pieceLabel'))}
            <input value={form.label} onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))} maxLength={200} required />
          </label>
          <Button type="submit" variant="primary">
            {t('firm.ask')}
          </Button>
        </form>
      )}
      {pieces.length === 0 ? (
        <p className="business-empty">{t('firm.noPiece')}</p>
      ) : (
        <ul className="business-documents">
          {pieces.map((piece) => (
            <li key={piece.id} className="business-document">
              <div className="business-document-head">
                <strong>{piece.label}</strong>
                <span>{nameOf(piece.mandate.business)}</span>
                <span className="inv-muted">
                  {t(`firm.pieceKinds.${piece.kind}`)} · {piece.period}
                  {piece.dueAt ? ` · ${t('firm.due', { date: formatDate(i18n.language, piece.dueAt) })}` : ''}
                </span>
                <span className="business-document-state">{t(`firm.pieceStatus.${piece.status}`)}</span>
                {piece.origin === 'client' && <span className="inv-badge">{t('firm.files.depositedByClient')}</span>}
              </div>
              {piece.vaultDocId && (
                <Button variant="ghost" onClick={() => api.openFile(`${base}/pieces/${piece.id}/fichier`).catch(() => window.alert(t('firm.files.openFailed')))}>
                  {t('firm.files.open')}
                </Button>
              )}
              {(piece.reference || piece.amount != null || piece.documentDate) && (
                <p className="inv-note inv-muted">
                  {t('firm.files.identityLine', { reference: piece.reference ?? '—', amount: piece.amount != null ? (piece.amount / 100).toFixed(2) : '—', date: piece.documentDate ? formatDate(i18n.language, piece.documentDate) : '—' })}
                </p>
              )}
              {piece.duplicateReason && <p className="inv-note inv-muted">{t('firm.files.duplicateKept', { reason: piece.duplicateReason })}</p>}
              {piece.status === 'validated' && <ProofLink base={base} piece={piece} act={act} reload={reload} />}
              {piece.answer && <p className="inv-note">{t('firm.answer', { answer: piece.answer })}</p>}
              {piece.note && <p className="inv-note inv-muted">{t('firm.note', { note: piece.note })}</p>}
              {piece.status === 'provided' && (
                <div className="firm-row">
                  <label>
                    {fieldLabel(t('firm.flagNote'))}
                    <input value={notes[piece.id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [piece.id]: e.target.value }))} maxLength={2000} />
                  </label>
                  <Button variant="primary" onClick={() => decide(piece.id, 'validated')}>
                    {t('firm.validate')}
                  </Button>
                  <Button variant="ghost" onClick={() => decide(piece.id, 'anomaly')}>
                    {t('firm.flag')}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// ---- 2026-12-20 (complement 3, 02 §02-§05): the client's vault, read through the mandate, and the thread ----
function Exchange({ base, clients, client, setClient }) {
  const { t } = useTranslation();
  const chosen = clients.find((c) => c.mandateId === client) ?? null;
  return (
    <>
      <ClientPicker clients={clients} client={chosen ? client : ''} setClient={setClient} />
      {chosen ? (
        <>
          {chosen.portee.documents ? <ClientVault key={`v${chosen.mandateId}`} base={base} mandateId={chosen.mandateId} /> : <p className="business-empty">{t('firm.files.noDocumentsScope')}</p>}
          <Thread key={`t${chosen.mandateId}`} path={`${base}/clients/${chosen.mandateId}/messages`} side="firm" />
        </>
      ) : (
        <p className="business-empty">{t('firm.chooseClient')}</p>
      )}
    </>
  );
}

function ClientVault({ base, mandateId }) {
  const { t, i18n } = useTranslation();
  const list = useApi(`${base}/clients/${mandateId}/coffre`);
  const docs = list.data?.documents ?? [];
  return (
    <div id="firm-client-vault">
      <h3 className="pilot-subtitle">{t('firm.files.vaultTitle')}</h3>
      <p className="inv-muted inv-note">{t('firm.files.vaultHint')}</p>
      {docs.length === 0 ? (
        <p className="business-empty">{t('firm.files.vaultEmpty')}</p>
      ) : (
        <ul className="trade-pieces">
          {docs.map((d) => (
            <li key={d.id} data-vault-doc={d.id}>
              <span>
                <strong>{d.titre}</strong> · {t(`vault.types.${d.type}`, { defaultValue: d.type })}
                {d.date ? ` · ${formatDate(i18n.language, d.date)}` : ''}
              </span>
              {d.fichier ? (
                <Button variant="ghost" onClick={() => api.openFile(`${base}/clients/${mandateId}/coffre/${d.id}/fichier`).catch(() => window.alert(t('firm.files.openFailed')))}>
                  {t('firm.files.open')}
                </Button>
              ) : (
                <span className="inv-muted">{t('firm.files.noFile')}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// C6: the firm invites a client by e-mail; nothing is readable before the client gives the mandate itself.
function Invitations({ base, act }) {
  const { t, i18n } = useTranslation();
  const list = useApi(`${base}/invitations`);
  const [form, setForm] = useState({ email: '', entityName: '', contactName: '', mission: '' });
  const items = list.data?.invitations ?? [];
  const send = async (event) => {
    event.preventDefault();
    const done = await act(() => api.post(`${base}/invitations`, { email: form.email.trim(), entityName: form.entityName.trim(), mission: form.mission.trim(), ...(form.contactName.trim() ? { contactName: form.contactName.trim() } : {}) }), 'firm.files.invited');
    if (done) {
      setForm({ email: '', entityName: '', contactName: '', mission: '' });
      list.reload();
    }
  };
  return (
    <form className="business-form" onSubmit={send} id="firm-invite">
      <h3 className="pilot-subtitle">{t('firm.files.inviteTitle')}</h3>
      <p className="inv-muted inv-note">{t('firm.files.inviteHint')}</p>
      <div className="firm-row">
        <label>
          {fieldLabel(t('firm.files.inviteEmail'))}
          <input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} required maxLength={254} />
        </label>
        <label>
          {fieldLabel(t('firm.files.inviteEntity'))}
          <input value={form.entityName} onChange={(e) => setForm((f) => ({ ...f, entityName: e.target.value }))} required maxLength={160} />
        </label>
        <label>
          {fieldLabel(t('firm.files.inviteContact'))}
          <input value={form.contactName} onChange={(e) => setForm((f) => ({ ...f, contactName: e.target.value }))} maxLength={120} />
        </label>
      </div>
      <label>
        {fieldLabel(t('firm.files.inviteMission'))}
        <input value={form.mission} onChange={(e) => setForm((f) => ({ ...f, mission: e.target.value }))} required maxLength={240} placeholder={t('firm.purposeExample')} />
      </label>
      <Button type="submit" variant="primary" disabled={!form.email.trim() || !form.entityName.trim() || !form.mission.trim()}>
        {t('firm.files.invite')}
      </Button>
      {items.length > 0 && (
        <ul className="trade-pieces">
          {items.map((i) => (
            <li key={i.id} data-firm-invitation={i.id}>
              <span>
                <strong>{i.entite}</strong> · {i.email} · {formatDate(i18n.language, i.le)}
              </span>
              <span className="business-document-state">{t(`firm.files.invitationStatus.${i.statut}`)}</span>
              {i.statut === 'pending' && (
                <Button type="button" variant="ghost" onClick={async () => (await act(() => api.delete(`${base}/invitations/${i.id}`), 'firm.files.invitationCancelled')) && list.reload()}>
                  {t('firm.files.cancelInvitation')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

// ---- ECR-0131 ----
function Anomalies({ base, p, clients, client, setClient, act }) {
  const { t, i18n } = useTranslation();
  const list = useApi(`${base}/anomalies${client ? `?mandateId=${client}` : ''}`);
  const [notes, setNotes] = useState({});
  const items = list.data?.anomalies ?? [];
  const currencyOf = (mandateId) => clients.find((c) => c.mandateId === mandateId)?.entreprise.currency ?? 'DZD';
  const after = (done) => done && list.reload();
  return (
    <>
      <ClientPicker clients={clients} client={client} setClient={setClient} allowAll />
      {client && (
        <Button variant="primary" onClick={async () => after(await act(() => api.post(`${base}/clients/${client}/controles`), 'firm.controlsDone'))}>
          {t('firm.runControls')}
        </Button>
      )}
      <p className="inv-muted inv-note">{t('firm.controlsHint')}</p>
      {items.length === 0 ? (
        <p className="business-empty">{t('firm.noAnomaly')}</p>
      ) : (
        <ul className="business-documents">
          {items.map((a) => (
            <li key={a.id} className="business-document">
              <div className="business-document-head">
                <strong>{a.label}</strong>
                <span>{nameOf(a.mandate.business)}</span>
                <span className="inv-muted">
                  {t(`firm.sources.${a.source}`)}
                  {a.period ? ` · ${a.period}` : ''}
                  {a.amount !== null ? ` · ${formatAmount(i18n.language, a.amount, currencyOf(a.mandateId))}` : ''}
                </span>
                <span className="business-document-state">{t(`firm.anomalyStatus.${a.status}`)}</span>
              </div>
              {a.status === 'closed' ? (
                <p className="inv-note inv-muted">{t('firm.closedNote', { note: a.closedNote })}</p>
              ) : (
                <div className="firm-row">
                  <label>
                    {fieldLabel(t('firm.assignTo'))}
                    <select value={a.assignedMemberId ?? ''} disabled={p.moi.role !== 'manager'} onChange={async (e) => e.target.value && after(await act(() => api.put(`${base}/anomalies/${a.id}/affectation`, { memberId: e.target.value }), 'firm.saved'))}>
                      <option value="">{t('firm.unassigned')}</option>
                      {p.membres.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nom || m.email}
                        </option>
                      ))}
                    </select>
                  </label>
                  {p.moi.role !== 'manager' && a.assignedMemberId !== p.moi.id && (
                    <Button variant="ghost" onClick={async () => after(await act(() => api.put(`${base}/anomalies/${a.id}/affectation`, { memberId: p.moi.id }), 'firm.saved'))}>
                      {t('firm.takeIt')}
                    </Button>
                  )}
                  <label>
                    {fieldLabel(t('firm.closeNote'))}
                    <input value={notes[a.id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [a.id]: e.target.value }))} maxLength={2000} />
                  </label>
                  <Button variant="secondary" disabled={(notes[a.id] ?? '').trim().length < 3} onClick={async () => after(await act(() => api.put(`${base}/anomalies/${a.id}/cloture`, { note: notes[a.id].trim() }), 'firm.anomalyClosed'))}>
                    {t('firm.close')}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// ---- ECR-0132 ----
const FIGURES = ['tresorerie', 'encaissements', 'decaissements', 'creances', 'dettes', 'echu', 'bfr', 'resultatComptable'];
function Review({ base, clients, client, setClient, act, lead }) {
  const { t, i18n } = useTranslation();
  const view = useApi(client ? `${base}/clients/${client}/revue` : null);
  const [form, setForm] = useState({ period: thisMonth(), note: '' });
  const usable = clients.filter((c) => c.portee.finance);
  const v = view.data;
  const money = (value) => (value === null || value === undefined ? t('firm.notComputed') : formatAmount(i18n.language, value, v.chiffres.devise));
  return (
    <>
      <ClientPicker clients={clients} client={usable.some((c) => c.mandateId === client) ? client : ''} setClient={setClient} scope="finance" />
      {!client || !usable.some((c) => c.mandateId === client) ? (
        <p className="business-empty">{t('firm.chooseFinanceClient')}</p>
      ) : !v ? (
        <LoadingState />
      ) : (
        <>
          <p className="inv-muted inv-note">{t('firm.readAt', { date: formatDate(i18n.language, v.chiffres.luLe) })}</p>
          {v.chiffres.provisoire && <p className="inv-muted inv-note">{t('firm.provisional')}</p>}
          <dl className="firm-figures">
            {FIGURES.map((k) => (
              <div key={k}>
                <dt>{t(`firm.figures.${k}`)}</dt>
                <dd>{money(v.chiffres[k])}</dd>
              </div>
            ))}
          </dl>
          <form
            className="business-form"
            onSubmit={async (event) => {
              event.preventDefault();
              if (await act(() => api.post(`${base}/clients/${client}/revues`, { period: form.period, note: form.note.trim() }), 'firm.reviewPrepared')) {
                setForm((f) => ({ ...f, note: '' }));
                view.reload();
              }
            }}
          >
            <h3 className="pilot-subtitle">{t('firm.newReview')}</h3>
            <label>
              {fieldLabel(t('firm.period'))}
              <input type="month" value={form.period} onChange={(e) => setForm((f) => ({ ...f, period: e.target.value }))} required />
            </label>
            <label>
              {fieldLabel(t('firm.reviewNote'))}
              <textarea className="inv-preview" rows={4} value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} maxLength={5000} required minLength={3} />
            </label>
            <Button type="submit" variant="primary">
              {t('firm.prepareReview')}
            </Button>
          </form>
          <h3 className="pilot-subtitle">{t('firm.reviewsTitle')}</h3>
          {v.revues.length === 0 ? (
            <p className="business-empty">{t('firm.noReview')}</p>
          ) : (
            <ul className="business-documents">
              {v.revues.map((r) => (
                <li key={r.id} className="business-document">
                  <div className="business-document-head">
                    <strong>{r.period}</strong>
                    <span className="inv-muted">{formatDate(i18n.language, r.createdAt)}</span>
                    <span className="business-document-state">{t(`firm.reviewStatus.${r.status}`)}</span>
                  </div>
                  <p className="forum-body">{r.note}</p>
                  {r.status === 'draft' && lead && (
                    <Button variant="secondary" onClick={async () => (await act(() => api.post(`${base}/revues/${r.id}/validation`), 'firm.reviewValidated')) && view.reload()}>
                      {t('firm.validateReview')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="inv-muted inv-note">{t('firm.fourEyes')}</p>
        </>
      )}
    </>
  );
}

// ---- ECR-0133 ----
const PASSPORT_ITEMS = ['activity', 'receivables', 'clients', 'books', 'quality'];
function Financing({ base, clients, client, setClient, act }) {
  const { t, i18n } = useTranslation();
  const usable = clients.filter((c) => c.portee.financing);
  const chosen = usable.some((c) => c.mandateId === client) ? client : '';
  const list = useApi(chosen ? `${base}/clients/${chosen}/passeports` : null);
  const year = new Date().getFullYear();
  const [form, setForm] = useState({ from: `${year}-01-01`, to: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), items: ['activity', 'receivables'] });
  const toggle = (item) => setForm((f) => ({ ...f, items: f.items.includes(item) ? f.items.filter((i) => i !== item) : [...f.items, item] }));
  return (
    <>
      <ClientPicker clients={clients} client={chosen} setClient={setClient} scope="financing" />
      <p className="inv-muted inv-note">{t('firm.financingIntro')}</p>
      {chosen && (
        <>
          <form
            className="business-form"
            onSubmit={async (event) => {
              event.preventDefault();
              if (form.items.length && (await act(() => api.post(`${base}/clients/${chosen}/passeports`, form), 'firm.passportPrepared'))) list.reload();
            }}
          >
            <div className="firm-row">
              <label>
                {fieldLabel(t('firm.from'))}
                <DateInput value={form.from} onChange={(e) => setForm((f) => ({ ...f, from: e.target.value }))} required />
              </label>
              <label>
                {fieldLabel(t('firm.to'))}
                <DateInput value={form.to} onChange={(e) => setForm((f) => ({ ...f, to: e.target.value }))} required />
              </label>
            </div>
            <fieldset className="firm-items">
              <legend>{fieldLabel(t('firm.passportItems'))}</legend>
              {PASSPORT_ITEMS.map((item) => (
                <label key={item} className="checkbox-row">
                  <input type="checkbox" checked={form.items.includes(item)} onChange={() => toggle(item)} /> {fieldLabel(t(`firm.passportItem.${item}`))}
                </label>
              ))}
            </fieldset>
            <Button type="submit" variant="primary" disabled={!form.items.length}>
              {t('firm.preparePassport')}
            </Button>
          </form>
          <ClientPilotProgress base={base} mandateId={chosen} />
          <ClientNeedMeasures base={base} mandateId={chosen} currency={usable.find((c) => c.mandateId === chosen)?.entreprise?.currency} />
          {(list.data?.passeports ?? []).length > 0 && (
            <ul className="business-documents">
              {list.data.passeports.map((pp) => (
                <li key={pp.id} className="business-document">
                  <div className="business-document-head">
                    <strong>{t('firm.passportNumber', { n: pp.number })}</strong>
                    <span className="inv-muted">
                      {formatDate(i18n.language, pp.periodFrom)} → {formatDate(i18n.language, pp.periodTo)}
                    </span>
                    <span className="business-document-state">{t(`firm.passportStatus.${pp.status}`, { defaultValue: pp.status })}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

// IND-0822, IND-0844 (2026-12-24): the progress of the client's action plan, read only.
function ClientPilotProgress({ base, mandateId }) {
  const { t, i18n } = useTranslation();
  const state = useApi(`${base}/clients/${mandateId}/progression-pilotage`, { keep: true });
  const p = state.data?.progressionPilotage;
  if (!p) return null;
  return (
    <section data-pilot-progress={p.taux === null ? 'none' : 'some'}>
      <h3>{t('firm.pilotProgress.title')}</h3>
      <p><strong>{p.taux === null ? t('firm.pilotProgress.none') : formatRatio(i18n.language, p.taux)}</strong></p>
      {p.taux !== null && <p className="inv-muted">{t('firm.pilotProgress.count', { done: p.terminees, total: p.total })}</p>}
    </section>
  );
}

// R60-22 (MES-0209, MES-0210): the client's own-contribution share and amount left to finance, from what the firm types.
function ClientNeedMeasures({ base, mandateId, currency }) {
  const { t, i18n } = useTranslation();
  const [form, setForm] = useState({ contribution: '', subsidy: '', obtained: false });
  const contribution = form.contribution.trim() ? toMinorUnits(form.contribution, currency) : null;
  const subsidy = form.subsidy.trim() ? toMinorUnits(form.subsidy, currency) : null;
  const params = new URLSearchParams();
  if (contribution !== null) params.set('apport', String(contribution));
  if (subsidy !== null) params.set('subvention', String(subsidy));
  if (form.obtained) params.set('subventionObtenue', 'true');
  const query = params.toString();
  const need = useApi(`${base}/clients/${mandateId}/besoin-financement${query ? `?${query}` : ''}`, { keep: true });
  const m = need.data?.mesures;
  const money = (v) => formatAmount(i18n.language, v, need.data?.devise ?? currency);
  const set = (field) => (event) => setForm((p) => ({ ...p, [field]: event.target.value }));
  return (
    <section>
      <h3>{t('firm.financingNeed.title')}</h3>
      <div className="inv-line">
        <label>
          {fieldLabel(t('firm.financingNeed.contribution', { currency }))}
          <input inputMode="decimal" value={form.contribution} onChange={set('contribution')} />
        </label>
        <label>
          {fieldLabel(t('firm.financingNeed.subsidy', { currency }))}
          <input inputMode="decimal" value={form.subsidy} onChange={set('subsidy')} />
        </label>
        <label>
          <input type="checkbox" checked={form.obtained} onChange={(e) => setForm((p) => ({ ...p, obtained: e.target.checked }))} /> {t('firm.financingNeed.obtained')}
        </label>
      </div>
      {m && (
        <ul className="prod-kpis" data-measures="financing">
          {[
            ['apportRelatif', 'kpiApport', (v) => formatRatio(i18n.language, v)],
            ['besoinAFinancer', 'kpiToFinance', money],
          ].map(([key, label, show]) => (
            <li key={key} data-measure={key}>
              <span>{t(`business.need.measures.${label}`)}</span>
              <strong className={m[key].resultat === null ? 'fin-figure-unknown' : undefined}>{m[key].resultat === null ? t('business.need.notComputed') : show(m[key].resultat)}</strong>
              {m[key].resultat === null && m[key].raison && <small>{t(`business.need.measures.reasons.${m[key].raison}`)}</small>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---- PRT-030: journal ----
function Journal({ base, clients, client, setClient }) {
  const { t, i18n } = useTranslation();
  const list = useApi(`${base}/journal${client ? `?mandateId=${client}` : ''}`);
  const byBusiness = new Map(clients.map((c) => [c.entreprise.id, nameOf(c.entreprise)]));
  const lines = list.data?.journal ?? [];
  return (
    <>
      <ClientPicker clients={clients} client={client} setClient={setClient} allowAll />
      {lines.length === 0 ? (
        <p className="business-empty">{t('firm.noJournal')}</p>
      ) : (
        <ul className="business-documents">
          {lines.map((line) => (
            <li key={line.id} className="business-document">
              <div className="business-document-head">
                <span className="inv-muted">{formatDate(i18n.language, line.createdAt)}</span>
                <strong>{t(`firm.actions.${line.action}`, { defaultValue: line.action })}</strong>
                <span>{byBusiness.get(line.businessId) ?? ''}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// ---- DRT-021: the firm's people ----
// 2026-12-12: the manager adds a collaborator by the e-mail of their FINCLUDIA
// account (the cabinet space opens for them) and removes one; the firm always
// keeps a manager (the server says so).
function Team({ base, p, act, run }) {
  const { t } = useTranslation();
  const isManager = p.moi.role === 'manager';
  const [form, setForm] = useState({ email: '', role: 'member' });
  const add = async (event) => {
    event.preventDefault();
    if (!form.email.trim()) return;
    const done = await act(() => api.post(`${base}/membres`, { email: form.email.trim(), role: form.role }), 'firm.memberAdded');
    if (done) setForm({ email: '', role: 'member' });
  };
  const remove = (m) => {
    if (!window.confirm(t('firm.removeConfirm', { name: m.nom || m.email }))) return;
    act(() => api.delete(`${base}/membres/${m.id}`), 'firm.memberRemoved');
  };
  return (
    <>
      <p className="inv-muted inv-note">{t('firm.teamIntro')}</p>
      <MyQuality base={base} p={p} act={act} />
      {/* complement 3: the firm may require two-factor sign-in of all its members. */}
      <div className="trade-details" id="firm-mfa">
        <p className="inv-muted">{p.cabinet.exigeMfa ? t('firm.mfa.required') : t('firm.mfa.notRequired')}</p>
        {isManager && (
          <label className="business-check">
            <input id="firm-mfa-toggle" type="checkbox" checked={Boolean(p.cabinet.exigeMfa)} onChange={(e) => act(() => api.put(`${base}/securite`, { requireMfa: e.target.checked }), 'firm.saved')} />
            {fieldLabel(t('firm.mfa.toggle'))}
          </label>
        )}
      </div>
      <FirmApi base={base} isManager={isManager} run={run} />
      {isManager && (
        <form className="business-form" onSubmit={add} aria-labelledby="firm-add-member">
          <h4 id="firm-add-member">{t('firm.addMember')}</h4>
          <p className="inv-muted">{t('firm.addMemberHint')}</p>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('firm.memberEmail'))}
              <input id="firm-member-email" type="email" autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </label>
            <label>
              {t('firm.memberRole')}
              <select id="firm-member-role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {t(`firm.roles.${r}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Button type="submit" variant="primary" disabled={!form.email.trim()}>
            <UserPlus size={16} aria-hidden="true" /> {t('firm.addMemberSubmit')}
          </Button>
        </form>
      )}
      <ul className="business-documents">
        {p.membres.map((m) => (
          <li key={m.id} className="business-document">
            <div className="business-document-head">
              <strong>{m.nom || m.email}</strong>
              <span className="inv-muted">{m.email}</span>
              <span className="inv-badge" data-mfa={m.mfa ? 'on' : 'off'}>{m.mfa ? t('firm.mfa.memberOn') : t('firm.mfa.memberOff')}</span>
              {m.qualite && <span className="inv-badge" data-quality={m.qualite}>{t(m.qualiteVerifiee ? 'firm.quality.badgeVerified' : 'firm.quality.badgePending', { quality: t(`firm.quality.kinds.${m.qualite}`) })}</span>}
              {isManager ? (
                <>
                  <select aria-label={t('firm.roleOf', { name: m.nom || m.email })} value={m.role} onChange={(e) => act(() => api.put(`${base}/membres/${m.id}`, { role: e.target.value }), 'firm.saved')}>
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {t(`firm.roles.${r}`)}
                      </option>
                    ))}
                  </select>
                  {m.id !== p.moi.id && (
                    <Button variant="ghost" onClick={() => remove(m)} aria-label={t('firm.removeMember', { name: m.nom || m.email })}>
                      <UserMinus size={16} aria-hidden="true" />
                    </Button>
                  )}
                </>
              ) : (
                <span className="business-document-state">{t(`firm.roles.${m.role}`)}</span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

// C11 — « Fin de mission »: the dossier goes back to the client, the mandate ends, the firm keeps the hand-over record.
function EndEngagement({ base, mandateId, name, act }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [done, setDone] = useState(null);
  if (done)
    return (
      <p className="inv-note" role="status">
        {t('firm.handover.done', { counts: done.remise.contenu.pieces, value: done.remise.empreinte.slice(0, 16) })}
      </p>
    );
  if (!open)
    return (
      <Button type="button" variant="ghost" onClick={() => setOpen(true)}>
        {t('firm.handover.start')}
      </Button>
    );
  return (
    <div className="business-form">
      <p className="inv-note">{t('firm.handover.warning', { name })}</p>
      <label>
        {fieldLabel(t('firm.handover.note'))}
        <input maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <p className="inv-actions">
        <Button
          type="button"
          onClick={async () => {
            const ok = await act(async () => {
              const answer = await api.post(`${base}/clients/${mandateId}/fin-de-mission`, { note: note.trim() || null });
              setDone(answer);
            }, 'firm.handover.ended');
            if (!ok) setOpen(false);
          }}
        >
          {t('firm.handover.confirm')}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          {t('firm.handover.cancel')}
        </Button>
      </p>
    </div>
  );
}

// C9 — the diagnostic at the entry of a client: the regime declared against the one the firm confirms, then what the
// organisation already holds (opening balance, journals, assets, third parties, earlier returns, balance, doubles).
function EntryDiagnostic({ base, client, canConfirm, act }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const data = useApi(open ? `${base}/clients/${client.mandateId}/diagnostic` : null);
  const d = data.data?.diagnostic;
  const detail = (c) => {
    if (c.key === 'regime') return t('firm.diagnostic.regimeLine', { declared: c.declare ? t(`firm.regimes.${c.declare}`) : t('firm.diagnostic.none'), confirmed: c.confirme ? t(`firm.regimes.${c.confirme}`) : t('firm.diagnostic.none') });
    if (c.key === 'journaux') return c.liste.length ? c.liste.join(', ') : t('firm.diagnostic.none');
    if (c.key === 'declarationsAnterieures') return c.derniere ? t('firm.diagnostic.lastReturn', { count: c.nombre, name: c.derniere.obligation, period: c.derniere.periode }) : t('firm.diagnostic.noReturn');
    const n = c.ecritures ?? c.nombre ?? c.groupes ?? 0;
    return t('firm.diagnostic.count', { count: n });
  };
  return (
    <div className="firm-diagnostic">
      <Button type="button" variant="ghost" onClick={() => setOpen(!open)}>
        {t(open ? 'firm.diagnostic.hide' : 'firm.diagnostic.show')}
      </Button>
      {open && d && (
        <>
          <ul className="business-documents">
            {d.controles.map((c) => (
              <li key={c.key} data-status={c.statut}>
                <strong>{t(`firm.diagnostic.checks.${c.key}`)}</strong> — <span className={c.statut === 'ok' ? 'inv-muted' : 'inv-badge'}>{t(`firm.diagnostic.status.${c.statut}`)}</span> <span className="inv-muted">{detail(c)}</span>
              </li>
            ))}
          </ul>
          {canConfirm && <ProofRequirement base={base} mandateId={client.mandateId} act={act} />}
          {canConfirm && (
            <label>
              {fieldLabel(t('firm.diagnostic.confirmRegime'))}
              <select value={d.regime.confirme ?? ''} onChange={(e) => act(() => api.put(`${base}/clients/${client.mandateId}`, { confirmedRegime: e.target.value || null }).then(() => data.reload()), 'firm.saved')}>
                <option value="">{t('firm.diagnostic.notConfirmed')}</option>
                {['ifu', 'bnc', 'irg', 'reel'].map((r) => (
                  <option key={r} value={r}>
                    {t(`firm.regimes.${r}`)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      )}
    </div>
  );
}

// C5 — a validated piece is linked to the ledger entry it justifies (by the entry's number). An entry flagged « justificatif
// requis » blocks the closing until such a piece is linked (see the diagnostic block of the client).
function ProofLink({ base, piece, act, reload }) {
  const { t } = useTranslation();
  const [number, setNumber] = useState('');
  const linked = piece.entry?.number ?? null;
  const send = async (value) => reload(await act(() => api.post(`${base}/clients/${piece.mandateId}/justificatifs`, { pieceId: piece.id, number: value }), value ? 'firm.proof.linked' : 'firm.proof.unlinked'));
  if (linked)
    return (
      <p className="inv-note">
        {t('firm.proof.linkedTo', { number: linked })}{' '}
        <Button type="button" variant="ghost" onClick={() => send(null)}>
          {t('firm.proof.unlink')}
        </Button>
      </p>
    );
  return (
    <div className="firm-row">
      <label>
        {fieldLabel(t('firm.proof.entryNumber'))}
        <input value={number} onChange={(e) => setNumber(e.target.value)} maxLength={40} placeholder={t('firm.proof.entryExample')} />
      </label>
      <Button type="button" variant="ghost" disabled={!number.trim()} onClick={() => send(number.trim())}>
        {t('firm.proof.link')}
      </Button>
    </div>
  );
}

// C5 — « justificatif requis » on an entry: the closing stays blocked until a validated piece is linked to it.
function ProofRequirement({ base, mandateId, act }) {
  const { t } = useTranslation();
  const [number, setNumber] = useState('');
  const flag = (requis) => act(() => api.post(`${base}/clients/${mandateId}/justificatifs`, { number: number.trim(), requis }), requis ? 'firm.proof.required' : 'firm.proof.lifted');
  return (
    <div className="firm-row">
      <label>
        {fieldLabel(t('firm.proof.entryNumber'))}
        <input value={number} onChange={(e) => setNumber(e.target.value)} maxLength={40} placeholder={t('firm.proof.entryExample')} />
      </label>
      <Button type="button" variant="ghost" disabled={!number.trim()} onClick={() => flag(true)}>
        {t('firm.proof.require')}
      </Button>
      <Button type="button" variant="ghost" disabled={!number.trim()} onClick={() => flag(false)}>
        {t('firm.proof.lift')}
      </Button>
    </div>
  );
}
