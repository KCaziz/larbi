import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, errorKey } from '../../../lib/api.js';
import { useApi } from '../../../lib/useApi.js';
import { formatDate } from '../../../lib/format.js';
import Button from '../../../components/ui/Button.jsx';
import ErrorState from '../../../components/ui/ErrorState.jsx';
import LoadingState from '../../../components/ui/LoadingState.jsx';
import PageToolbar from '../../../components/cms/PageToolbar.jsx';
import '../../legal/DataRequest.css';
import { fieldLabel } from '../../../lib/fieldLabel.jsx';

// R25-06 (2026-12-02): the requests on personal data (loi 18-07), followed to
// their answer. Answering or refusing sends the answer by email to the person.
const STATUSES = ['', 'received', 'in_progress', 'answered', 'rejected'];

export default function DataRequestsAdminPage() {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState('');
  const list = useApi(`/admin/donnees/demandes?status=${status}`, { keep: true });
  const [drafts, setDrafts] = useState({});
  const [message, setMessage] = useState(null);
  if (list.status === 'loading' && !list.data) return <LoadingState />;
  if (list.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={list.reload} />;

  const update = async (request, next) => {
    setMessage(null);
    try {
      await api.patch(`/admin/donnees/demandes/${request.id}`, { status: next, answer: drafts[request.id] ?? request.answer ?? null });
      setMessage({ kind: 'ok', text: t('adminDataRequests.saved') });
      list.reload();
    } catch (err) {
      setMessage({ kind: 'error', text: err?.status === 422 ? t('adminDataRequests.answerRequired') : t(errorKey(err)) });
    }
  };

  return (
    <>
      <PageToolbar title={t('adminDataRequests.title')} subtitle={t('adminDataRequests.intro')} />
      <div className="data-request-history" style={{ marginBottom: 16 }}>
        <label>
          {fieldLabel(t('adminDataRequests.filter'))}{' '}
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUSES.map((key) => (
              <option key={key} value={key}>
                {key ? `${t(`dataRequest.statuses.${key}`)} (${list.data.counts[key] ?? 0})` : t('adminDataRequests.all')}
              </option>
            ))}
          </select>
        </label>
      </div>
      {message && (
        <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
          {message.text}
        </p>
      )}
      {list.data.requests.length === 0 ? (
        <p className="business-empty">{t('adminDataRequests.none')}</p>
      ) : (
        <div className="data-request-history">
          <ul>
            {list.data.requests.map((request) => (
              <li key={request.id}>
                <div>
                  <strong>{request.reference}</strong> · {t(`dataRequest.kinds.${request.kind}`)} · {formatDate(i18n.language, request.createdAt)} · {request.name} ({request.email})
                  {request.account ? ` · ${t('adminDataRequests.hasAccount')}` : ''}
                </div>
                <span className={`data-request-status status-${request.status}`}>{t(`dataRequest.statuses.${request.status}`)}</span>
                <p className="data-request-answer">{request.message}</p>
                <label>
                  {fieldLabel(t('adminDataRequests.answer'))}
                  <textarea rows={3} value={drafts[request.id] ?? request.answer ?? ''} onChange={(e) => setDrafts((d) => ({ ...d, [request.id]: e.target.value }))} maxLength={5000} />
                </label>
                <div className="inv-actions">
                  {request.status === 'received' && (
                    <Button type="button" variant="secondary" onClick={() => update(request, 'in_progress')}>
                      {t('adminDataRequests.take')}
                    </Button>
                  )}
                  <Button type="button" onClick={() => update(request, 'answered')}>
                    {t('adminDataRequests.answerSend')}
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => update(request, 'rejected')}>
                    {t('adminDataRequests.reject')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
