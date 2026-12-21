import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpenCheck, Plus, X } from 'lucide-react';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { EngagementLetter, FirmInvitations, HandoverList, PieceDeposit, PieceFileAnswer, Thread } from './FirmDossier.jsx';

// R23 (2026-11-30): the organisation and its accounting firm (PRT-001,
// DRT-020: « jamais d'accès sans mandat client »). The holder chooses a firm
// and gives it a mandate — scope, purpose, dates, explicit consent — and can
// revoke it at once. The firm's requests for documents are answered here, and
// its validated reviews are read here; its drafts stay the firm's own.
// complement 3, 02: payroll and filing are two scopes apart.
const SCOPES = ['documents', 'finance', 'financing', 'payroll', 'filing'];

export function FirmsSection({ canManage, canAnswer, currency = 'DZD' }) {
  const { t, i18n } = useTranslation();
  const data = useApi('/fin/entreprise/cabinets');
  const [form, setForm] = useState({ spaceId: '', documents: true, finance: false, financing: false, payroll: false, filing: false, purpose: '', startsAt: '', endsAt: '', consent: false });
  const [key, setKey] = useState(newIdempotencyKey);
  const [answers, setAnswers] = useState({});
  const [message, setMessage] = useState(null);
  const run = async (action, okKey) => {
    setMessage(null);
    try {
      await action();
      setMessage({ kind: 'ok', text: t(okKey) });
      data.reload();
      return true;
    } catch (err) {
      const reason = err?.details?.reason;
      setMessage({ kind: 'error', text: reason ? t(`firm.errors.${reason}`, { defaultValue: t(errorKey(err)) }) : t(errorKey(err)) });
      return false;
    }
  };
  const directory = data.data?.annuaire ?? [];
  const mandates = data.data?.mandats ?? [];

  const grant = async (event) => {
    event.preventDefault();
    const ok = await run(
      () =>
        api.post(
          '/fin/entreprise/cabinets/mandats',
          {
            spaceId: form.spaceId,
            documents: form.documents,
            finance: form.finance,
            financing: form.financing,
            payroll: form.payroll,
            filing: form.filing,
            purpose: form.purpose.trim(),
            ...(form.startsAt ? { startsAt: form.startsAt } : {}),
            ...(form.endsAt ? { endsAt: form.endsAt } : {}),
            consent: true,
          },
          { idempotencyKey: key },
        ),
      'firm.mandateGranted',
    );
    if (ok) {
      setForm({ spaceId: '', documents: true, finance: false, financing: false, payroll: false, filing: false, purpose: '', startsAt: '', endsAt: '', consent: false });
      setKey(newIdempotencyKey());
    }
  };

  return (
    <section aria-labelledby="org-firms">
      <h2 id="org-firms">
        <BookOpenCheck size={18} aria-hidden="true" /> {t('firm.orgTitle')}
      </h2>
      <p className="business-blocked-intro">{t('firm.orgIntro')}</p>
      {message && (
        <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
          {message.text}
        </p>
      )}

      <FirmInvitations canManage={canManage} onDone={data.reload} />
      {canManage && <HandoverList />}

      {mandates.length === 0 ? (
        <p className="business-empty">{t('firm.orgNone')}</p>
      ) : (
        <ul className="business-documents">
          {mandates.map((m) => (
            <li key={m.id} className="business-document">
              <div className="business-document-head">
                <strong>{m.space.name}</strong>
                <span className="inv-muted">
                  {formatDate(i18n.language, m.startsAt)}
                  {m.endsAt ? ` → ${formatDate(i18n.language, m.endsAt)}` : ''}
                </span>
                <span className="business-document-state">{t(m.revokedAt ? 'firm.mandateRevoked' : m.enVigueur ? 'firm.mandateInForce' : 'firm.mandateNotInForce')}</span>
              </div>
              <p className="inv-muted inv-note">
                {t('firm.scope')} : {SCOPES.filter((k) => m[k]).map((k) => t(`firm.scopes.${k}`)).join(' · ')} — {m.purpose}
              </p>
              {canManage && !m.revokedAt && (
                <Button variant="ghost" onClick={() => window.confirm(t('firm.revokeConfirm', { name: m.space.name })) && run(() => api.delete(`/fin/entreprise/cabinets/mandats/${m.id}`), 'firm.mandateRevokedOk')}>
                  <X size={16} aria-hidden="true" /> {t('firm.revoke')}
                </Button>
              )}
              <EngagementLetter mandate={m} canManage={canManage} onDone={data.reload} />

              {m.pieces.length > 0 && (
                <>
                  <h3 className="pilot-subtitle">{t('firm.orgPieces')}</h3>
                  <ul className="trade-pieces">
                    {m.pieces.map((piece) => (
                      <li key={piece.id}>
                        <span>
                          <strong>{piece.label}</strong> · {piece.period}
                          {piece.dueAt ? ` · ${t('firm.due', { date: formatDate(i18n.language, piece.dueAt) })}` : ''}
                        </span>
                        <span className="business-document-state">{t(`firm.pieceStatus.${piece.status}`)}</span>
                        {piece.origin === 'client' && <span className="inv-badge">{t('firm.files.depositedByClient')}</span>}
                        {piece.vaultDocId && (
                          <Button variant="ghost" onClick={() => api.openFile(`/fin/entreprise/cabinets/pieces/${piece.id}/fichier`).catch(() => window.alert(t('firm.files.openFailed')))}>
                            {t('firm.files.open')}
                          </Button>
                        )}
                        {piece.note && <span className="inv-muted">{t('firm.note', { note: piece.note })}</span>}
                        {canAnswer && ['requested', 'anomaly'].includes(piece.status) && !m.revokedAt && (
                          <>
                          {m.documents && m.enVigueur && <PieceFileAnswer piece={piece} onDone={data.reload} />}
                          <span className="firm-row">
                            <label>
                              {fieldLabel(t('firm.orgAnswer'))}
                              <input value={answers[piece.id] ?? ''} onChange={(e) => setAnswers((a) => ({ ...a, [piece.id]: e.target.value }))} maxLength={2000} />
                            </label>
                            <Button variant="secondary" disabled={!(answers[piece.id] ?? '').trim()} onClick={() => run(() => api.post(`/fin/entreprise/cabinets/pieces/${piece.id}/reponse`, { answer: answers[piece.id].trim() }), 'firm.pieceAnswered')}>
                              {t('firm.markProvided')}
                            </Button>
                          </span>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {canAnswer && m.documents && m.enVigueur && !m.revokedAt && <PieceDeposit mandate={m} onDone={data.reload} />}

              {m.anomalies.length > 0 && (
                <>
                  <h3 className="pilot-subtitle">{t('firm.orgAnomalies')}</h3>
                  <ul className="trade-pieces">
                    {m.anomalies.map((a) => (
                      <li key={a.id}>
                        <span>{a.label}</span>
                        {a.amount !== null && <span className="inv-muted">{formatAmount(i18n.language, a.amount, currency)}</span>}
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {m.reviews.length > 0 && (
                <>
                  <h3 className="pilot-subtitle">{t('firm.orgReviews')}</h3>
                  {m.reviews.map((r) => (
                    <div key={r.id}>
                      <p className="inv-muted inv-note">{t('firm.reviewOf', { period: r.period, date: formatDate(i18n.language, r.validatedAt) })}</p>
                      <p className="forum-body">{r.note}</p>
                    </div>
                  ))}
                </>
              )}
              <Thread path={`/fin/entreprise/cabinets/mandats/${m.id}/messages`} side="client" canWrite={canAnswer && !m.revokedAt} />
            </li>
          ))}
        </ul>
      )}

      {canManage && (
        <form className="business-form" onSubmit={grant}>
          <h3 className="pilot-subtitle">{t('firm.newMandate')}</h3>
          {directory.length === 0 ? (
            <p className="business-empty">{t('firm.noFirm')}</p>
          ) : (
            <>
              <label>
                {fieldLabel(t('firm.firm'))}
                <select value={form.spaceId} onChange={(e) => setForm((f) => ({ ...f, spaceId: e.target.value }))} required>
                  <option value="">{t('firm.chooseFirm')}</option>
                  {directory.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <fieldset className="firm-items">
                <legend>{fieldLabel(t('firm.scope'))}</legend>
                {SCOPES.map((k) => (
                  <label key={k} className="checkbox-row">
                    <input type="checkbox" checked={form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.checked }))} /> {fieldLabel(t(`firm.scopesLong.${k}`))}
                  </label>
                ))}
              </fieldset>
              <label>
                {fieldLabel(t('firm.purpose'))}
                <input value={form.purpose} onChange={(e) => setForm((f) => ({ ...f, purpose: e.target.value }))} maxLength={240} required placeholder={t('firm.purposeExample')} />
              </label>
              <div className="business-form-row">
                <label>
                  {fieldLabel(t('firm.startsAt'))}
                  <DateInput value={form.startsAt} onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))} />
                </label>
                <label>
                  {fieldLabel(t('firm.endsAt'))}
                  <DateInput value={form.endsAt} onChange={(e) => setForm((f) => ({ ...f, endsAt: e.target.value }))} />
                </label>
              </div>
              <label className="checkbox-row">
                <input type="checkbox" checked={form.consent} onChange={(e) => setForm((f) => ({ ...f, consent: e.target.checked }))} /> {fieldLabel(t('firm.consent'))}
              </label>
              <Button type="submit" variant="primary" disabled={!form.spaceId || !form.purpose.trim() || !form.consent || !SCOPES.some((k) => form[k])}>
                <Plus size={16} aria-hidden="true" /> {t('firm.grant')}
              </Button>
            </>
          )}
        </form>
      )}
    </section>
  );
}
