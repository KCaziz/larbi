import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileUp, MailPlus, MessageSquare, Paperclip, Send } from 'lucide-react';
import { api, ApiError, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { downloadCsv } from '../../lib/downloadCsv.js';

// 2026-12-20 — the client's files travel to its accounting firm (complement 3, « 02 Espace cabinet » §02-§06):
// a requested piece answered with its file, a piece deposited unprompted, the engagement letter, one thread per
// mandate, and the firm's invitations. Shared by the organisation's screen and the firm's space (the thread).

const PIECE_KINDS = ['invoice', 'receipt', 'bank', 'payroll', 'tax', 'other'];
const thisMonth = () => new Date().toISOString().slice(0, 7);

// A refused file says why (its type sniffed from its content, its size, a duplicate).
function fileErrorText(t, err) {
  const reason = err?.details?.reason ?? (err instanceof ApiError && err.status === 415 ? 'unsupportedFile' : err instanceof ApiError && err.status === 413 ? 'fileTooLarge' : null);
  if (reason === 'duplicatePiece') return t('firm.files.duplicate', { title: err.details.document?.titre ?? '' });
  return reason ? t(`firm.errors.${reason}`, { defaultValue: t(`vault.errors.${reason}`, { defaultValue: t(errorKey(err)) }) }) : t(errorKey(err));
}

/** Sends one file with its fields; a duplicate asks for a reason before it goes through. */
function useFileSend(onDone) {
  const { t } = useTranslation();
  const [state, setState] = useState({ busy: false, error: null, duplicate: false });
  const send = async (path, file, fields) => {
    setState({ busy: true, error: null, duplicate: false });
    try {
      await api.upload(path, file, { fields });
      setState({ busy: false, error: null, duplicate: false });
      onDone?.();
      return true;
    } catch (err) {
      setState({ busy: false, error: fileErrorText(t, err), duplicate: err?.details?.reason === 'duplicatePiece' });
      return false;
    }
  };
  return [state, send];
}

// C4 — what identifies the document itself: its reference, its amount and its date. Three of them given together let the platform
// recognise the same invoice rescanned. All optional; the amount is typed in dinars and sent in centimes.
const emptyIdentity = { reference: '', amount: '', documentDate: '' };
const identityFields = (identity) => ({
  ...(identity.reference.trim() ? { reference: identity.reference.trim() } : {}),
  ...(identity.amount !== '' && !Number.isNaN(Number(identity.amount)) ? { amount: Math.round(Number(identity.amount) * 100) } : {}),
  ...(identity.documentDate ? { documentDate: identity.documentDate } : {}),
});
function IdentityFields({ identity, onChange }) {
  const { t } = useTranslation();
  return (
    <div className="firm-row">
      <label>
        {fieldLabel(t('firm.files.reference'))}
        <input value={identity.reference} onChange={(e) => onChange({ ...identity, reference: e.target.value })} maxLength={80} />
      </label>
      <label>
        {fieldLabel(t('firm.files.amount'))}
        <input type="number" min="0" step="0.01" value={identity.amount} onChange={(e) => onChange({ ...identity, amount: e.target.value })} />
      </label>
      <label>
        {fieldLabel(t('firm.files.documentDate'))}
        <input type="date" value={identity.documentDate} onChange={(e) => onChange({ ...identity, documentDate: e.target.value })} />
      </label>
    </div>
  );
}

/** C1 — a requested piece answered WITH its file (and a word). */
export function PieceFileAnswer({ piece, onDone }) {
  const { t } = useTranslation();
  const [file, setFile] = useState(null);
  const [answer, setAnswer] = useState('');
  const [reason, setReason] = useState('');
  const [identity, setIdentity] = useState(emptyIdentity);
  const [state, send] = useFileSend(onDone);
  const go = () => send(`/fin/entreprise/cabinets/pieces/${piece.id}/fichier`, file, { ...identityFields(identity), ...(answer.trim() ? { answer: answer.trim() } : {}), ...(state.duplicate && reason.trim() ? { duplicateReason: reason.trim() } : {}) });
  return (
    <span className="firm-row" data-piece-file={piece.id}>
      <label>
        {fieldLabel(t('firm.files.file'))}
        <input type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <label>
        {fieldLabel(t('firm.files.word'))}
        <input value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={2000} />
      </label>
      <IdentityFields identity={identity} onChange={setIdentity} />
      {state.duplicate && (
        <label>
          {fieldLabel(t('firm.files.duplicateReason'))}
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
        </label>
      )}
      <Button variant="secondary" disabled={!file || state.busy || (state.duplicate && reason.trim().length < 3)} onClick={go}>
        <FileUp size={16} aria-hidden="true" /> {t('firm.files.send')}
      </Button>
      {state.error && (
        <span className="form-error" role="alert">
          {state.error}
        </span>
      )}
    </span>
  );
}

/** C2 — the client deposits its pieces of the month without waiting for a request. */
export function PieceDeposit({ mandate, onDone }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ period: thisMonth(), kind: 'invoice', label: '', reason: '' });
  const [file, setFile] = useState(null);
  const [identity, setIdentity] = useState(emptyIdentity);
  const [key, setKey] = useState(0);
  const [state, send] = useFileSend(() => {
    setIdentity(emptyIdentity);
    setForm((f) => ({ ...f, label: '', reason: '' }));
    setFile(null);
    setKey((k) => k + 1);
    onDone?.();
  });
  const go = (event) => {
    event.preventDefault();
    send(`/fin/entreprise/cabinets/mandats/${mandate.id}/pieces`, file, { period: form.period, kind: form.kind, label: form.label.trim(), ...identityFields(identity), ...(state.duplicate && form.reason.trim() ? { duplicateReason: form.reason.trim() } : {}) });
  };
  return (
    <form className="business-form" onSubmit={go} data-deposit={mandate.id}>
      <h3 className="pilot-subtitle">{t('firm.files.depositTitle')}</h3>
      <p className="inv-muted inv-note">{t('firm.files.depositHint')}</p>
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
      </div>
      <label>
        {fieldLabel(t('firm.files.pieceTitle'))}
        <input value={form.label} onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))} maxLength={200} required placeholder={t('firm.files.labelExample')} />
      </label>
      <label>
        {fieldLabel(t('firm.files.file'))}
        <input key={key} type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} required />
      </label>
      <IdentityFields identity={identity} onChange={setIdentity} />
      {state.duplicate && (
        <label>
          {fieldLabel(t('firm.files.duplicateReason'))}
          <input value={form.reason} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} maxLength={300} />
        </label>
      )}
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      <Button type="submit" variant="primary" disabled={!file || !form.label.trim() || state.busy || (state.duplicate && form.reason.trim().length < 3)}>
        <Paperclip size={16} aria-hidden="true" /> {t('firm.files.deposit')}
      </Button>
    </form>
  );
}

/** C13 — the signed engagement letter, kept in the vault as a contract. */
export function EngagementLetter({ mandate, canManage, onDone }) {
  const { t } = useTranslation();
  const [state, send] = useFileSend(onDone);
  return (
    <p className="firm-row" data-engagement={mandate.id}>
      <span>{t(mandate.engagementDocId ? 'firm.files.letterKept' : 'firm.files.letterNone')}</span>
      {mandate.engagementDocId && (
        <Button variant="ghost" onClick={() => api.openFile(`/fin/entreprise/coffre/${mandate.engagementDocId}/fichier`).catch(() => window.alert(t('firm.files.openFailed')))}>
          {t('firm.files.open')}
        </Button>
      )}
      {canManage && !mandate.revokedAt && (
        <label className="firm-file-button">
          {fieldLabel(t(mandate.engagementDocId ? 'firm.files.letterReplace' : 'firm.files.letterAdd'))}
          <input
            type="file"
            accept="application/pdf,image/*"
            disabled={state.busy}
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              if (chosen) send(`/fin/entreprise/cabinets/mandats/${mandate.id}/lettre-de-mission`, chosen, {});
            }}
          />
        </label>
      )}
      {state.error && (
        <span className="form-error" role="alert">
          {state.error}
        </span>
      )}
    </p>
  );
}

/** C7 — one thread per mandate; `side` is the one writing here (client or firm). */
export function Thread({ path, side, canWrite = true }) {
  const { t, i18n } = useTranslation();
  const data = useApi(path);
  const [body, setBody] = useState('');
  const [error, setError] = useState(null);
  const messages = data.data?.messages ?? [];
  const open = data.data?.ouvert !== false;
  const post = async (event) => {
    event.preventDefault();
    setError(null);
    try {
      await api.post(path, { body: body.trim() });
      setBody('');
      data.reload();
    } catch (err) {
      const reason = err?.details?.reason;
      setError(reason ? t(`firm.errors.${reason}`, { defaultValue: t(errorKey(err)) }) : t(errorKey(err)));
    }
  };
  return (
    <div className="firm-thread" data-thread={path}>
      <h3 className="pilot-subtitle">
        <MessageSquare size={16} aria-hidden="true" /> {t(side === 'firm' ? 'firm.files.threadTitleFirm' : 'firm.files.threadTitle')}
      </h3>
      {messages.length === 0 ? (
        <p className="business-empty">{t('firm.files.threadEmpty')}</p>
      ) : (
        <ul className="firm-messages">
          {messages.map((m) => (
            <li key={m.id} className={m.cote === side ? 'firm-message is-mine' : 'firm-message'} data-side={m.cote}>
              <span className="inv-muted">
                {t(`firm.files.from.${m.cote}`)} · {formatDate(i18n.language, m.le)}
              </span>
              <p className="forum-body">{m.texte}</p>
            </li>
          ))}
        </ul>
      )}
      {canWrite && open && (
        <form className="firm-row" onSubmit={post}>
          <label className="firm-message-input">
            {fieldLabel(t('firm.files.message'))}
            <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} rows={2} />
          </label>
          <Button type="submit" variant="secondary" disabled={!body.trim()}>
            <Send size={16} aria-hidden="true" /> {t('firm.files.sendMessage')}
          </Button>
        </form>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** C6 — the firms' invitations waiting for this person; accepting gives the mandate (scopes chosen here). */
export function FirmInvitations({ canManage, onDone }) {
  const { t, i18n } = useTranslation();
  const data = useApi('/fin/entreprise/cabinets/invitations');
  const [scopes, setScopes] = useState({});
  const [consent, setConsent] = useState({});
  const [error, setError] = useState(null);
  const list = data.data?.invitations ?? [];
  if (list.length === 0) return null;
  const answer = async (inv, step) => {
    setError(null);
    try {
      const s = scopes[inv.id] ?? { documents: true, finance: false };
      await api.post(`/fin/entreprise/cabinets/invitations/${inv.id}/${step}`, step === 'accepter' ? { documents: s.documents, finance: s.finance, financing: false, payroll: false, filing: false, consent: true } : {});
      data.reload();
      onDone?.();
    } catch (err) {
      const reason = err?.details?.reason;
      setError(reason ? t(`firm.errors.${reason}`, { defaultValue: t(errorKey(err)) }) : t(errorKey(err)));
    }
  };
  return (
    <div className="business-form" id="firm-invitations">
      <h3 className="pilot-subtitle">
        <MailPlus size={16} aria-hidden="true" /> {t('firm.files.invitationsTitle')}
      </h3>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <ul className="firm-invite-list">
        {list.map((inv) => {
          const s = scopes[inv.id] ?? { documents: true, finance: false };
          return (
            <li key={inv.id} data-invitation={inv.id} className="firm-invite-card">
              <div className="firm-invite-head">
                <span className="firm-invite-icon" aria-hidden="true">
                  <MailPlus size={16} />
                </span>
                <span className="firm-invite-who">
                  <strong>{inv.cabinet.name}</strong>
                  <span className="inv-muted">
                    {inv.mission} · {formatDate(i18n.language, inv.le)}
                  </span>
                </span>
              </div>
              {canManage ? (
                <>
                  <div className="firm-invite-scopes">
                    {['documents', 'finance'].map((k) => (
                      <label key={k} className={`firm-invite-chip${s[k] ? ' on' : ''}`}>
                        <input type="checkbox" checked={s[k]} onChange={(e) => setScopes((all) => ({ ...all, [inv.id]: { ...s, [k]: e.target.checked } }))} /> {t(`firm.scopes.${k}`)}
                      </label>
                    ))}
                  </div>
                  <div className="firm-invite-foot">
                    <label className="checkbox-row firm-invite-consent">
                      <input type="checkbox" checked={Boolean(consent[inv.id])} onChange={(e) => setConsent((c) => ({ ...c, [inv.id]: e.target.checked }))} /> {fieldLabel(t('firm.consent'))}
                    </label>
                    <span className="firm-invite-actions">
                      <Button variant="ghost" onClick={() => answer(inv, 'refuser')}>
                        {t('firm.files.decline')}
                      </Button>
                      <Button variant="primary" disabled={!consent[inv.id] || !(s.documents || s.finance)} onClick={() => answer(inv, 'accepter')}>
                        {t('firm.files.accept')}
                      </Button>
                    </span>
                  </div>
                </>
              ) : (
                <span className="inv-muted">{t('firm.files.holderAnswers')}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// C11 — the client's side: the dossiers its firms handed back at the end of an engagement.
export function HandoverList() {
  const { t, i18n } = useTranslation();
  const data = useApi('/fin/entreprise/cabinets/remises');
  const list = data.data?.remises ?? [];
  if (list.length === 0) return null;
  return (
    <div className="business-form" id="firm-handovers">
      <h3 className="pilot-subtitle">{t('firm.handover.listTitle')}</h3>
      <p className="inv-note">{t('firm.handover.listIntro')}</p>
      <ul className="business-documents">
        {list.map((r) => (
          <li key={r.id}>
            <strong>{r.cabinet}</strong>
            <span className="inv-muted">
              {' '}
              {t('firm.handover.line', { date: formatDate(i18n.language, r.le), pieces: r.contenu.pieces, messages: r.contenu.messages, closings: r.contenu.clotures })}
            </span>
            <p className="inv-note">{t('firm.handover.fingerprint', { value: r.empreinte.slice(0, 16) })}</p>
            <Button type="button" variant="ghost" onClick={() => downloadCsv(`/fin/entreprise/cabinets/remises/${r.id}`, `remise-dossier-${r.cabinet}.json`)}>
              {t('firm.handover.download')}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
