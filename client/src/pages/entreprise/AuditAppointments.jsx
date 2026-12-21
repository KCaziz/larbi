import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, X } from 'lucide-react';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt F2b (2026-12-22): the organisation appoints a statutory auditor for three financial years, with the date of the general
// meeting. Nothing is readable before the auditor accepts; the appointment is withdrawn at any time. The auditor's requests are answered
// here, and its conclusions and report are read here — never its working papers.
function Points({ id, run }) {
  const { t, i18n } = useTranslation();
  const list = useApi(`/fin/entreprise/commissaires/${id}/dossier`);
  const [answers, setAnswers] = useState({});
  const [files, setFiles] = useState({});
  const points = list.data?.points ?? [];
  if (points.length === 0) return <p className="inv-muted">{t('audit.owner.fileEmpty')}</p>;
  return (
    <ul className="business-list">
      {points.map((p) => (
        <li key={p.id}>
          <strong>{p.titre}</strong> · {t(`audit.kind.${p.type}`)} · {t(`audit.itemStatus.${p.statut}`)} · {formatDate(i18n.language, p.date)}
          {p.texte && <div>{p.texte}</div>}
          {p.fichier && (
            <Button variant="ghost" onClick={() => api.openFile(`/fin/entreprise/commissaires/${id}/dossier/${p.id}/fichier`).catch(() => window.alert(t('audit.space.openFailed')))}>
              {t('audit.space.dossier.file')}
            </Button>
          )}
          {p.reponse && <div className="inv-muted">{t('audit.space.dossier.answer')} : {p.reponse}</div>}
          {p.type === 'request' && p.statut === 'open' && (
            <form
              className="business-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const response = (answers[p.id] ?? '').trim();
                const ok = await run(async () => {
                  if (files[p.id]) await api.upload(`/fin/entreprise/commissaires/${id}/dossier/${p.id}/reponse`, files[p.id], { fields: { response } });
                  else await api.post(`/fin/entreprise/commissaires/${id}/dossier/${p.id}/reponse`, { response });
                }, 'audit.owner.done.answered');
                if (ok) list.reload();
              }}
            >
              <label>
                {fieldLabel(t('audit.owner.answer'))}
                <textarea className="audit-answer" value={answers[p.id] ?? ''} onChange={(e) => setAnswers((a) => ({ ...a, [p.id]: e.target.value }))} rows={2} maxLength={4000} />
              </label>
              <label>
                {fieldLabel(t('audit.owner.attach'))}
                <input className="audit-answer-file" type="file" accept="application/pdf,image/*" onChange={(e) => setFiles((f) => ({ ...f, [p.id]: e.target.files?.[0] ?? null }))} />
              </label>
              <Button type="submit" variant="primary" disabled={(answers[p.id] ?? '').trim().length < 2}>{t('audit.owner.send')}</Button>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function AuditAppointments({ canManage }) {
  const { t, i18n } = useTranslation();
  const data = useApi('/fin/entreprise/commissaires');
  const [form, setForm] = useState({ spaceId: '', assemblyAt: '' });
  const [key, setKey] = useState(newIdempotencyKey);
  const [reason, setReason] = useState({});
  const [revoking, setRevoking] = useState(null);
  const [shown, setShown] = useState(null);
  const [message, setMessage] = useState(null);
  const run = async (action, okKey) => {
    setMessage(null);
    try {
      await action();
      setMessage({ kind: 'ok', text: t(okKey) });
      data.reload();
      return true;
    } catch (err) {
      const why = err?.details?.reason;
      setMessage({ kind: 'error', text: why ? t(`audit.errors.${why}`, { defaultValue: t(errorKey(err)) }) : t(errorKey(err)) });
      return false;
    }
  };
  const rows = data.data?.nominations ?? [];
  const directory = data.data?.annuaire ?? [];
  const active = rows.some((n) => n.statut === 'proposed' || n.enVigueur);

  return (
    <section className="business-card" id="audit-owner" aria-labelledby="audit-owner-title">
      <h3 id="audit-owner-title">{t('audit.owner.title')}</h3>
      <p className="inv-muted">{t('audit.owner.intro')}</p>
      {message && <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">{message.text}</p>}
      {rows.length === 0 ? (
        <p className="inv-muted">{t('audit.owner.none')}</p>
      ) : (
        <ul className="business-list" id="audit-owner-list">
          {rows.map((n) => (
            <li key={n.id}>
              <strong>{n.commissaire?.name}</strong> · {t(`audit.owner.status.${n.statut}`)} · {t('audit.owner.assembly')} {formatDate(i18n.language, n.assemblee)}
              {n.enVigueur && <> · {t('audit.owner.period', { from: formatDate(i18n.language, n.debut), to: formatDate(i18n.language, n.fin) })}</>}
              {n.statut === 'proposed' && <div className="inv-muted">{t('audit.owner.waiting')}</div>}
              {n.motifRetrait && <div className="inv-muted">{n.motifRetrait}</div>}
              {['proposed', 'accepted'].includes(n.statut) && (
                <>
                  <Button variant="ghost" onClick={() => setShown(shown === n.id ? null : n.id)}>{t('audit.owner.file')}</Button>
                  {canManage && (
                    <Button variant="ghost" onClick={() => setRevoking(revoking === n.id ? null : n.id)}>
                      <X size={16} aria-hidden="true" /> {t('audit.owner.revoke')}
                    </Button>
                  )}
                </>
              )}
              {revoking === n.id && (
                <form
                  className="business-form-row"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await run(() => api.post(`/fin/entreprise/commissaires/${n.id}/retrait`, { reason: (reason[n.id] ?? '').trim() }), 'audit.owner.done.revoked')) setRevoking(null);
                  }}
                >
                  <label>
                    {fieldLabel(t('audit.owner.revokeReason'))}
                    <input id="audit-revoke-reason" value={reason[n.id] ?? ''} onChange={(e) => setReason((r) => ({ ...r, [n.id]: e.target.value }))} maxLength={240} required />
                  </label>
                  <Button type="submit" variant="primary" disabled={(reason[n.id] ?? '').trim().length < 3}>{t('audit.owner.confirmRevoke')}</Button>
                </form>
              )}
              {shown === n.id && n.statut === 'accepted' && <Points id={n.id} run={run} />}
            </li>
          ))}
        </ul>
      )}
      {canManage && !active && (
        <form
          className="business-form"
          id="audit-appoint-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run(() => api.post('/fin/entreprise/commissaires', { spaceId: form.spaceId, assemblyAt: form.assemblyAt }, { idempotencyKey: key }), 'audit.owner.done.appointed')) {
              setForm({ spaceId: '', assemblyAt: '' });
              setKey(newIdempotencyKey());
            }
          }}
        >
          {directory.length === 0 ? (
            <p className="inv-muted">{t('audit.owner.noDirectory')}</p>
          ) : (
            <>
              <div className="business-form-row">
                <label>
                  {fieldLabel(t('audit.owner.auditor'))}
                  <select id="audit-space-choice" value={form.spaceId} onChange={(e) => setForm((f) => ({ ...f, spaceId: e.target.value }))} required>
                    <option value="">—</option>
                    {directory.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
                <label>
                  {fieldLabel(t('audit.owner.assembly'))}
                  <DateInput value={form.assemblyAt} onChange={(e) => setForm((f) => ({ ...f, assemblyAt: e.target.value }))} />
                </label>
              </div>
              <p className="inv-muted">{t('audit.owner.years')}</p>
              <Button type="submit" variant="primary" disabled={!form.spaceId || !form.assemblyAt}>
                <Plus size={16} aria-hidden="true" /> {t('audit.owner.appoint')}
              </Button>
            </>
          )}
        </form>
      )}
    </section>
  );
}
