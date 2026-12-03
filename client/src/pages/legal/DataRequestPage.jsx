import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../auth/useAuth.js';
import { formatDate } from '../../lib/format.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Section from '../../components/ui/Section.jsx';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';
import './DataRequest.css';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// R25-06 (2026-12-02): « Mes données » — the rights of the law 18-07
// (access, rectification, objection, erasure, withdrawal of consent), each one
// sent as a request kept with its date and its reference, and followed until
// it is answered.
const KINDS = ['acces', 'rectification', 'opposition', 'effacement', 'retrait', 'autre'];

export default function DataRequestPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  useDocumentMeta(t('dataRequest.title'), t('dataRequest.intro'));
  const mine = useApi(user ? '/donnees/demandes' : null);
  const [form, setForm] = useState({ name: user?.name ?? '', email: user?.email ?? '', kind: 'acces', message: '' });
  const [sent, setSent] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (key) => (event) => setForm((previous) => ({ ...previous, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const { request } = await api.post('/donnees/demandes', { name: form.name.trim(), email: form.email.trim(), kind: form.kind, message: form.message.trim() });
      setSent(request);
      setForm((previous) => ({ ...previous, message: '' }));
      if (user) mine.reload();
    } catch (err) {
      setError(t(errorKey(err, { 429: 'dataRequest.tooMany' })));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader icon={ShieldCheck} title={t('dataRequest.title')} subtitle={t('dataRequest.intro')} />
      <Section>
        <div className="data-request">
          <aside className="data-request-rights">
            <h2>{t('dataRequest.rightsTitle')}</h2>
            <ul>
              {KINDS.filter((kind) => kind !== 'autre').map((kind) => (
                <li key={kind}>
                  <strong>{t(`dataRequest.kinds.${kind}`)}</strong>
                  <span>{t(`dataRequest.kindHelp.${kind}`)}</span>
                </li>
              ))}
            </ul>
            <p className="data-request-law">{t('dataRequest.law')}</p>
          </aside>

          <div className="data-request-main">
            {sent ? (
              <div className="data-request-done" role="status">
                <CheckCircle2 size={28} aria-hidden="true" />
                <h2>{t('dataRequest.sentTitle')}</h2>
                <p>{t('dataRequest.sentBody', { reference: sent.reference, date: formatDate(i18n.language, sent.createdAt), email: sent.email })}</p>
                <Button type="button" variant="secondary" onClick={() => setSent(null)}>
                  {t('dataRequest.another')}
                </Button>
              </div>
            ) : (
              <form className="data-request-form" onSubmit={submit}>
                <h2>{t('dataRequest.formTitle')}</h2>
                <fieldset>
                  <legend>{fieldLabel(t('dataRequest.kindLabel'))}</legend>
                  <div className="data-request-kinds">
                    {KINDS.map((kind) => (
                      <label key={kind} className={form.kind === kind ? 'is-on' : ''}>
                        <input type="radio" name="kind" value={kind} checked={form.kind === kind} onChange={set('kind')} />
                        {fieldLabel(t(`dataRequest.kinds.${kind}`))}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label>
                  {fieldLabel(t('dataRequest.name'))}
                  <input value={form.name} onChange={set('name')} required minLength={2} maxLength={120} autoComplete="name" />
                </label>
                <label>
                  {fieldLabel(t('dataRequest.email'))}
                  <input type="email" value={form.email} onChange={set('email')} required maxLength={254} autoComplete="email" />
                </label>
                <label>
                  {fieldLabel(t('dataRequest.message'))}
                  <textarea value={form.message} onChange={set('message')} required minLength={10} maxLength={5000} rows={6} placeholder={t(`dataRequest.placeholders.${form.kind}`)} />
                </label>
                <p className="data-request-hint">{t('dataRequest.hint')}</p>
                {error && (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                )}
                <Button type="submit" disabled={busy}>
                  {t('dataRequest.send')}
                </Button>
              </form>
            )}

            {user && mine.data?.requests?.length > 0 && (
              <section className="data-request-history" aria-labelledby="data-request-history">
                <h2 id="data-request-history">{t('dataRequest.historyTitle')}</h2>
                <ul>
                  {mine.data.requests.map((request) => (
                    <li key={request.id}>
                      <div>
                        <strong>{request.reference}</strong> · {t(`dataRequest.kinds.${request.kind}`)} · {formatDate(i18n.language, request.createdAt)}
                      </div>
                      <span className={`data-request-status status-${request.status}`}>{t(`dataRequest.statuses.${request.status}`)}</span>
                      {request.answer && <p className="data-request-answer">{request.answer}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {!user && <Notice variant="info">{t('dataRequest.signedOut')}</Notice>}
          </div>
        </div>
      </Section>
    </>
  );
}
