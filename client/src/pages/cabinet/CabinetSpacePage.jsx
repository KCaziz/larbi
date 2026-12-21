import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookOpenCheck } from 'lucide-react';
import { errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import AccountingFirm from '../partner/AccountingFirm.jsx';
import AuditSpace from '../partner/AuditSpace.jsx';
import FirmRegWatch from '../partner/FirmRegWatch.jsx';
import { cabinetViewOfSlug } from './cabinetViews.js';
import '../entreprise/Business.css';

// 2026-12-12 (the client): the accounting firms' space — the firm created with
// the account (« Comptable / expert-comptable »), or the one its manager added
// this account to. The sidebar chooses the screen; the server checks every
// mandate on every request, as in the partners' portal (R23).
export default function CabinetSpacePage() {
  const { t } = useTranslation();
  const { vue } = useParams();
  const view = cabinetViewOfSlug(vue);
  const spaces = useApi('/fin/partenaire/espaces');
  const [chosen, setChosen] = useState(null);
  const [message, setMessage] = useState(null);
  useDocumentMeta(t('workspaces.cabinet.title'), t('workspaces.cabinet.intro'));
  if (!view) return <Navigate to="/cabinet" replace />;
  // F2: the statutory auditors' space sits beside the firms (a person may belong to both).
  const firms = (spaces.data?.espaces ?? []).filter((space) => space.kind === 'accounting' || space.kind === 'audit');
  const current = firms.find((space) => space.id === chosen) ?? firms[0] ?? null;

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
      <PageHeader icon={BookOpenCheck} title={t('workspaces.cabinet.title')} subtitle={t('workspaces.cabinet.intro')} maxWidth={1100} />
      <div className="business-page">
        {message && (
          <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
            {message.text}
          </p>
        )}
        {spaces.status === 'loading' && !spaces.data ? (
          <LoadingState />
        ) : !current ? (
          <section className="partner-none" aria-labelledby="cabinet-none-title">
            <h2 id="cabinet-none-title">{t('workspaces.cabinet.none')}</h2>
            <p>{t('workspaces.cabinet.noneHow')}</p>
          </section>
        ) : (
          <>
            {firms.length > 1 && (
              <div className="business-tabs" role="tablist" aria-label={t('workspaces.cabinet.firms')}>
                {firms.map((space) => (
                  <button key={space.id} type="button" role="tab" aria-selected={current.id === space.id} className={current.id === space.id ? 'business-tab is-on' : 'business-tab'} onClick={() => setChosen(space.id)}>
                    {space.name}
                  </button>
                ))}
              </div>
            )}
            {current.kind === 'audit' ? <AuditSpace key={current.id} spaceId={current.id} /> : view.key === 'watch' ? <FirmRegWatch key={`watch-${current.id}`} spaceId={current.id} run={run} /> : <AccountingFirm key={current.id} spaceId={current.id} run={run} view={view.key} />}
          </>
        )}
      </div>
    </>
  );
}
