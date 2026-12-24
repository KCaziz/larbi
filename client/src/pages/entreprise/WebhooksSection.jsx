import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Webhook } from 'lucide-react';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

/**
 * SRV-0005 / SRV-0166 (2026-12-24): the signed notifications the organisation sends to its own software. Each action of
 * the journal is an event; an address receives the events it asks for, signed, in order, tried again when it fails.
 */
export default function WebhooksSection() {
  const { t, i18n } = useTranslation();
  const list = useApi('/fin/entreprise/webhooks');
  const [url, setUrl] = useState('');
  const [actions, setActions] = useState('');
  const [secret, setSecret] = useState(null);
  const [error, setError] = useState(null);
  const data = list.data;
  const act = async (fn) => {
    setError(null);
    try {
      const out = await fn();
      list.reload();
      return out;
    } catch (err) {
      const reason = err?.details?.reason;
      setError(t(`business.webhooks.errors.${reason}`, { defaultValue: t(errorKey(err)) }));
      return null;
    }
  };
  return (
    <section aria-labelledby="org-webhooks" className="org-journal">
      <h2 id="org-webhooks">
        <Webhook size={18} aria-hidden="true" /> {t('business.webhooks.title')}
      </h2>
      <p className="fin-hint">{t('business.webhooks.intro', { max: data?.essaisMax ?? 8 })}</p>
      <form
        className="business-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const list = actions.split(',').map((a) => a.trim()).filter(Boolean);
          const out = await act(() => api.post('/fin/entreprise/webhooks', { url: url.trim(), ...(list.length ? { actions: list } : {}) }));
          if (out) {
            setSecret(out.secret);
            setUrl('');
            setActions('');
          }
        }}
      >
        <label>
          {fieldLabel(t('business.webhooks.url'))}
          <input type="url" required maxLength={500} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <label>
          {fieldLabel(t('business.webhooks.actions'))}
          <input maxLength={400} placeholder={t('business.webhooks.actionsPlaceholder')} value={actions} onChange={(e) => setActions(e.target.value)} />
        </label>
        <Button type="submit" variant="secondary">
          {t('business.webhooks.add')}
        </Button>
      </form>
      {secret && (
        <p className="business-document-warning" role="status">
          {t('business.webhooks.secretOnce')} <code>{secret}</code>
        </p>
      )}
      {error && <p className="business-document-warning">{error}</p>}
      {data && data.enAttente > 0 && <p className="inv-muted inv-note">{t('business.webhooks.waiting', { n: data.enAttente })}</p>}
      {(data?.webhooks ?? []).length === 0 ? (
        <p className="business-empty">{t('business.webhooks.empty')}</p>
      ) : (
        <ul className="trade-pieces">
          {data.webhooks.map((h) => (
            <li key={h.id}>
              <span>
                {h.url} — {h.actions.length ? h.actions.join(', ') : t('business.webhooks.allActions')}
              </span>
              <span className="business-document-state">{h.actif ? t('business.webhooks.active') : t('business.webhooks.revoked', { date: formatDate(i18n.language, h.retireLe) })}</span>
              {h.actif && (
                <Button type="button" variant="ghost" onClick={() => act(() => api.delete(`/fin/entreprise/webhooks/${h.id}`))}>
                  {t('business.webhooks.revoke')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {(data?.envois ?? []).length > 0 && (
        <>
          <h3 className="pilot-subtitle">{t('business.webhooks.deliveries')}</h3>
          <ul className="trade-pieces">
            {data.envois.map((d) => (
              <li key={d.id}>
                <span>{t('business.webhooks.delivery', { seq: d.seq, tries: d.essais })}</span>
                <span className="business-document-state">
                  {t(`business.webhooks.status.${d.statut}`)}
                  {d.erreur ? ` — ${d.erreur}` : ''}
                  {d.prochainEssai ? ` — ${t('business.webhooks.next', { date: formatDate(i18n.language, d.prochainEssai) })}` : ''}
                </span>
                {d.statut === 'abandoned' && (
                  <Button type="button" variant="ghost" onClick={() => act(() => api.post(`/fin/entreprise/webhooks/${d.webhookId}/envois/${d.id}/rejouer`, {}))}>
                    {t('business.webhooks.replay')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
