import { useParams } from 'react-router-dom';
import { ShieldCheck, ShieldX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../lib/useApi.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Section from '../../components/ui/Section.jsx';
import '../Pages.css';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';

// 2026-12-19: public — anyone holding a signature's identifier (printed under the signed document) checks who signed,
// when, how the signer confirmed it, and whether the content still matches what was signed.
export default function VerifySignaturePage() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  useDocumentMeta(t('seo.pages.verifySignature.title'), t('seo.pages.verifySignature.description'));
  const res = useApi(`/signatures/${encodeURIComponent(id)}`);
  const s = res.data;
  const when = (iso) => new Intl.DateTimeFormat(i18n.language === 'ar' ? 'ar-DZ' : i18n.language, { dateStyle: 'long', timeStyle: 'short' }).format(new Date(iso));
  return (
    <>
      <PageHeader icon={ShieldCheck} title={t('signatureVerify.title')} subtitle={t('signatureVerify.intro')} />
      <Section>
        {res.status === 'loading' && <LoadingState />}
        {res.status === 'error' && (res.error?.status === 404 ? <p className="form-error" id="signature-unknown">{t('signatureVerify.unknown')}</p> : <ErrorState onRetry={res.reload} />)}
        {s && (
          <div className="form-card" id="signature-result" data-valid={s.valide ? 'yes' : 'no'}>
            <p className={s.valide ? 'form-success' : 'form-error'}>
              {s.valide ? <ShieldCheck size={18} aria-hidden="true" /> : <ShieldX size={18} aria-hidden="true" />} {t(s.valide ? 'signatureVerify.valid' : 'signatureVerify.invalid')}
            </p>
            <dl>
              <dt>{t('signatureVerify.signer')}</dt>
              <dd>{s.signataire}</dd>
              <dt>{t('signatureVerify.organisation')}</dt>
              <dd>{s.organisation}</dd>
              <dt>{t('signatureVerify.date')}</dt>
              <dd>{when(s.signeLe)}</dd>
              <dt>{t('signatureVerify.object')}</dt>
              <dd>{t(`signatureVerify.objects.${s.objet}`)}</dd>
              <dt>{t('signatureVerify.confirmation')}</dt>
              <dd>{t(`business.signature.confirmations.${s.confirmation}`)}</dd>
              <dt>{t('signatureVerify.fingerprint')}</dt>
              <dd>
                <code dir="ltr">{s.empreinte}</code>
              </dd>
            </dl>
            <p className="inv-muted">{t('signatureVerify.level')}</p>
          </div>
        )}
      </Section>
    </>
  );
}
