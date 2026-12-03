import { useTranslation } from 'react-i18next';
import { CheckCircle2, ExternalLink, ShieldAlert, XCircle } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';

// R25 (2026-12-02): an accounting firm, regulatory validator (DRT-013): the
// rules submitted by FINCLUDIA, validated or rejected by its manager or its
// controller. Publishing stays with FINCLUDIA.
export default function FirmRegWatch({ spaceId, run }) {
  const { t, i18n } = useTranslation();
  const list = useApi(`/fin/partenaire/espaces/${spaceId}/veille`);
  if (list.status === 'loading' && !list.data) return <LoadingState />;
  if (!list.data) return null;
  const decide = async (rule, decision) => {
    if (decision === 'rejeter') {
      const reason = window.prompt(t('adminRegWatch.reasonPrompt'));
      if (!reason || reason.trim().length < 3) return;
      await run(() => api.post(`/fin/partenaire/espaces/${spaceId}/veille/${rule.id}/rejeter`, { reason: reason.trim() }), 'adminRegWatch.done.rejected');
    } else {
      await run(() => api.post(`/fin/partenaire/espaces/${spaceId}/veille/${rule.id}/approuver`, {}), 'adminRegWatch.done.approved');
    }
    list.reload();
  };
  return (
    <section className="cms-card" aria-labelledby="firm-watch">
      <h2 id="firm-watch">
        <ShieldAlert size={18} aria-hidden="true" /> {t('partnerPortal.regWatchTitle')}
      </h2>
      <p>{t(list.data.canValidate ? 'partnerPortal.regWatchIntro' : 'partnerPortal.regWatchReadOnly')}</p>
      {list.data.rules.length === 0 ? (
        <p className="business-empty">{t('partnerPortal.regWatchNone')}</p>
      ) : (
        <ul className="business-documents">
          {list.data.rules.map((rule) => (
            <li key={rule.id} className="business-document">
              <p className="inv-muted">
                {t(`regWatch.themes.${rule.theme}`)} · {rule.reference}
                {rule.article ? ` · ${rule.article}` : ''} · {rule.effectiveFrom ? formatDate(i18n.language, rule.effectiveFrom) : '—'}
              </p>
              <strong>{rule.title}</strong>
              <p>{rule.summary}</p>
              <div className="inv-actions">
                {rule.sourceUrl && (
                  <a className="btn btn-secondary" href={rule.sourceUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink size={15} aria-hidden="true" /> {t('regWatch.source')}
                  </a>
                )}
                {list.data.canValidate && (
                  <>
                    <Button type="button" onClick={() => decide(rule, 'approuver')}>
                      <CheckCircle2 size={16} aria-hidden="true" /> {t('adminRegWatch.approve')}
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => decide(rule, 'rejeter')}>
                      <XCircle size={16} aria-hidden="true" /> {t('adminRegWatch.reject')}
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
